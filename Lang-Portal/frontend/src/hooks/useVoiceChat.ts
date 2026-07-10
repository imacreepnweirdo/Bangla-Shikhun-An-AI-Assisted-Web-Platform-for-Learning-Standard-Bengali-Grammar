import { useCallback, useRef, useState } from 'react';
import { getAccessToken } from '@/lib/apiClient';

export type VoiceState = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'error';

export interface SeedTurn {
  role: 'user' | 'model';
  text: string;
}

interface UseVoiceChatOptions {
  // Called for every incremental chunk of a turn's transcript. `isNewTurn`
  // is true only for the first delta after a transcript_start — the caller
  // should start a new message bubble then, and append text to the same
  // bubble for every subsequent delta of that turn.
  onTranscriptDelta: (role: 'user' | 'model', text: string, isNewTurn: boolean) => void;
  getSeedHistory: () => SeedTurn[];
}

const OUTPUT_SAMPLE_RATE = 24000;

export function useVoiceChat({ onTranscriptDelta, getSeedHistory }: UseVoiceChatOptions) {
  const [state, setState] = useState<VoiceState>('idle');
  const [error, setError] = useState<string | null>(null);
  // Tracks whether the next transcript_delta for a role starts a new bubble
  // (set by transcript_start) or continues the one already in progress.
  const isNewTurnRef = useRef<Record<'user' | 'model', boolean>>({ user: true, model: true });

  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Gapless playback scheduling: each incoming chunk is scheduled back-to-back
  // against this cursor; on interruption every pending source is stopped and
  // the cursor resets to "now".
  const nextStartTimeRef = useRef(0);
  const scheduledSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const teardown = useCallback((nextState: VoiceState, message?: string) => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    workletNodeRef.current?.disconnect();
    workletNodeRef.current = null;

    sourceNodeRef.current?.disconnect();
    sourceNodeRef.current = null;

    scheduledSourcesRef.current.forEach((s) => {
      try {
        s.stop(0);
      } catch {
        // already stopped/finished
      }
    });
    scheduledSourcesRef.current = [];

    if (wsRef.current) {
      wsRef.current.onmessage = null;
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    audioContextRef.current?.close().catch(() => {});
    audioContextRef.current = null;

    setState(nextState);
    if (message) setError(message);
  }, []);

  const playChunk = useCallback((data: ArrayBuffer) => {
    const ctx = audioContextRef.current;
    if (!ctx) return;

    const int16 = new Int16Array(data);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / (int16[i] < 0 ? 0x8000 : 0x7fff);
    }

    const buffer = ctx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
    buffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(nextStartTimeRef.current, ctx.currentTime);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    scheduledSourcesRef.current.push(source);
    source.onended = () => {
      scheduledSourcesRef.current = scheduledSourcesRef.current.filter((s) => s !== source);
    };
  }, []);

  const flushPlayback = useCallback(() => {
    scheduledSourcesRef.current.forEach((s) => {
      try {
        s.stop(0);
      } catch {
        // already stopped/finished
      }
    });
    scheduledSourcesRef.current = [];
    if (audioContextRef.current) {
      nextStartTimeRef.current = audioContextRef.current.currentTime;
    }
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setState('connecting');
    isNewTurnRef.current = { user: true, model: true };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      setState('error');
      setError('Microphone permission was denied.');
      return;
    }
    streamRef.current = stream;

    const ctx = new AudioContext();
    audioContextRef.current = ctx;
    nextStartTimeRef.current = 0;

    try {
      await ctx.audioWorklet.addModule('/worklets/pcm-downsampler-processor.js');
    } catch {
      teardown('error', 'Could not load the audio processor.');
      return;
    }

    const source = ctx.createMediaStreamSource(stream);
    sourceNodeRef.current = source;
    const workletNode = new AudioWorkletNode(ctx, 'pcm-downsampler-processor');
    workletNodeRef.current = workletNode;
    source.connect(workletNode);

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const token = getAccessToken() ?? '';
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws/voice-chat?token=${encodeURIComponent(token)}`);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'start',
          seed_history: getSeedHistory(),
        })
      );
      workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(event.data);
        }
      };
    };

    ws.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) {
        setState('speaking');
        playChunk(event.data);
        return;
      }
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case 'status':
            setState(msg.state);
            break;
          case 'transcript_start':
            isNewTurnRef.current[msg.role as 'user' | 'model'] = true;
            break;
          case 'transcript_delta':
            onTranscriptDelta(msg.role, msg.text, isNewTurnRef.current[msg.role as 'user' | 'model']);
            isNewTurnRef.current[msg.role as 'user' | 'model'] = false;
            break;
          case 'transcript_end':
            isNewTurnRef.current[msg.role as 'user' | 'model'] = true;
            if (msg.role === 'model') setState('listening');
            break;
          case 'interrupted':
            flushPlayback();
            setState('listening');
            break;
          case 'closing':
            break;
          case 'error':
            teardown('error', msg.message || 'Voice session error.');
            break;
          case 'closed':
            teardown('idle');
            break;
          default:
            break;
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      teardown('error', 'Voice connection failed.');
    };

    ws.onclose = () => {
      if (audioContextRef.current) {
        teardown('idle');
      }
    };
  }, [flushPlayback, getSeedHistory, onTranscriptDelta, playChunk, teardown]);

  const stop = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'end' }));
    }
    teardown('idle');
  }, [teardown]);

  return { state, error, start, stop };
}
