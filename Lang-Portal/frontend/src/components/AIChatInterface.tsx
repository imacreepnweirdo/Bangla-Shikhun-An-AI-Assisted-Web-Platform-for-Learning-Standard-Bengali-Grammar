import React, { useState, useRef, useEffect, useCallback } from 'react';
import apiClient from '@/lib/apiClient';
import API_CONFIG from '@/config/api';
import { Send, AlertCircle, RefreshCw, Trash2, BookOpen, Mic, MicOff, X } from 'lucide-react';
import { useVoiceChat } from '@/hooks/useVoiceChat';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

// ── Time-based Bengali greeting ──────────────────────────────────────────────
function getBengaliGreeting(): { greeting: string; subtitle: string } {
  const hour = new Date().getHours();
  let greeting: string;
  if (hour >= 5 && hour < 12) {
    greeting = 'শুভ সকাল! 🌅';
  } else if (hour >= 12 && hour < 15) {
    greeting = 'শুভ দুপুর! ☀️';
  } else if (hour >= 15 && hour < 18) {
    greeting = 'শুভ বিকেল! 🌤️';
  } else if (hour >= 18 && hour < 21) {
    greeting = 'শুভ সন্ধ্যা! 🌆';
  } else {
    greeting = 'শুভ রাত্রি! 🌙';
  }
  return {
    greeting,
    subtitle:
      'আমি আপনার বাংলা শেখার সহকারী। ইংরেজি বা বাংলায় যেকোনো প্রশ্ন করুন — ব্যাকরণ, শব্দভাণ্ডার, উচ্চারণ, বা কথোপকথন অনুশীলন করতে পারেন। আজ কীভাবে সাহায্য করতে পারি?',
  };
}

// ── Quick suggestion chips shown before first user message ───────────────────
const SUGGESTIONS = [
  'সন্ধি কী?',
  'কারক কাকে বলে?',
  'সমাস কত প্রকার?',
  'ক্রিয়ার কাল কীভাবে চেনা যায়?',
  'উপসর্গ ও অনুসর্গের পার্থক্য কী?',
];

// ── Simple markdown-lite renderer (bold, line breaks) ───────────────────────
function renderContent(text: string) {
  const lines = text.split('\n');
  return lines.map((line, li) => {
    // Bold: **text**
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <span key={li}>
        {parts.map((part, pi) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={pi}>{part.slice(2, -2)}</strong>
          ) : (
            <span key={pi}>{part}</span>
          )
        )}
        {li < lines.length - 1 && <br />}
      </span>
    );
  });
}

export const ChatInterface: React.FC = () => {
  const { greeting, subtitle } = getBengaliGreeting();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: `${greeting}\n\n${subtitle}`,
      timestamp: new Date(),
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serviceHealth, setServiceHealth] = useState<'checking' | 'healthy' | 'unhealthy'>('checking');
  const [geminiKeySet, setGeminiKeySet] = useState(false);
  const [hasUserSentMessage, setHasUserSentMessage] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef<Message[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Streams one incoming transcript chunk at a time (from the Gemini Live
  // voice session) into the chat. `isNewTurn` marks the first chunk of a
  // turn — only then do we start a new bubble; every later chunk for that
  // same turn grows the existing bubble instead of creating another one.
  const handleTranscriptDelta = useCallback((role: 'user' | 'model', text: string, isNewTurn: boolean) => {
    if (role === 'user') setHasUserSentMessage(true);
    setMessages((prev) => {
      if (isNewTurn) {
        return [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            role: role === 'model' ? 'assistant' : 'user',
            content: text,
            timestamp: new Date(),
          },
        ];
      }
      const last = prev[prev.length - 1];
      if (!last) return prev;
      return [
        ...prev.slice(0, -1),
        { ...last, content: last.content + text },
      ];
    });
  }, []);

  const getSeedHistory = useCallback(
    () => messagesRef.current.map((m) => ({ role: (m.role === 'assistant' ? 'model' : 'user') as 'model' | 'user', text: m.content })),
    []
  );

  const { state: voiceState, error: voiceError, start: startVoice, stop: stopVoice } = useVoiceChat({
    onTranscriptDelta: handleTranscriptDelta,
    getSeedHistory,
  });
  const [dismissedVoiceError, setDismissedVoiceError] = useState<string | null>(null);
  const visibleVoiceError = voiceError && voiceError !== dismissedVoiceError ? voiceError : null;

  const voiceActive = voiceState !== 'idle' && voiceState !== 'error';

  const handleMicToggle = () => {
    if (voiceActive) {
      stopVoice();
    } else {
      startVoice();
    }
  };

  const PROVIDER = 'gemini';
  const MODEL = 'gemini-2.5-flash';

  useEffect(() => {
    checkServiceHealth();
    loadGeminiKeyStatus();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadGeminiKeyStatus = async () => {
    try {
      const resp = await apiClient.get(API_CONFIG.ENDPOINTS.AI_KEYS);
      setGeminiKeySet(Boolean(resp.data?.has_api_key || resp.data?.has_access_token));
    } catch {
      setGeminiKeySet(false);
    }
  };

  const checkServiceHealth = async () => {
    try {
      const response = await apiClient.get('/api/ai/health');
      if (response.data && (response.data.status === 'healthy' || response.data.status === 'ok')) {
        setServiceHealth('healthy');
        setError(null);
      } else {
        setServiceHealth('unhealthy');
      }
    } catch {
      setServiceHealth('unhealthy');
    }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return;

    setHasUserSentMessage(true);

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setLoading(true);
    setError(null);

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const chatMessages = messages
      .concat(userMessage)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const response = await apiClient.post(API_CONFIG.ENDPOINTS.AI_CHAT, {
        query: text,
        provider: PROVIDER,
        model: MODEL,
        messages: chatMessages,
        stream: false,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content:
            response.data.response ||
            response.data.message ||
            response.data.content ||
            'কোনো উত্তর পাওয়া যায়নি।',
          timestamp: new Date(),
        },
      ]);
    } catch (err: any) {
      const msg =
        err.response?.data?.error ||
        err.message ||
        'উত্তর পেতে সমস্যা হয়েছে। আবার চেষ্টা করুন।';
      setError(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: `দুঃখিত, একটি ত্রুটি হয়েছে: ${msg}`,
          timestamp: new Date(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = () => sendMessage(inputValue);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
  };

  const handleClearChat = () => {
    const { greeting: g, subtitle: s } = getBengaliGreeting();
    setMessages([
      {
        id: Date.now().toString(),
        role: 'assistant',
        content: `${g}\n\n${s}`,
        timestamp: new Date(),
      },
    ]);
    setHasUserSentMessage(false);
    setError(null);
  };

  const statusVariant: 'success' | 'error' | 'warning' =
    serviceHealth === 'healthy' ? 'success' : serviceHealth === 'unhealthy' ? 'error' : 'warning';

  const statusDotColor =
    serviceHealth === 'healthy'
      ? 'bg-emerald-500'
      : serviceHealth === 'unhealthy'
      ? 'bg-red-500'
      : 'bg-amber-500';

  const statusLabel =
    serviceHealth === 'healthy'
      ? 'Online'
      : serviceHealth === 'unhealthy'
      ? 'Offline'
      : 'Connecting…';

  const voiceStatusLabel: Record<string, string> = {
    connecting: 'সংযোগ হচ্ছে…',
    listening: 'শুনছি…',
    thinking: 'ভাবছি…',
    speaking: 'বলছি…',
  };

  return (
    // h-[calc(100vh-7.5rem)] accounts for MainLayout's page padding (p-6
    // md:p-8) plus the Breadcrumb bar above this component — without it,
    // h-screen here would overflow the padded page and force the whole
    // page (not just the message list) to scroll, cutting off the input
    // bar. overflow-hidden keeps scrolling contained to the message list.
    <div className="flex flex-col h-[calc(100vh-7.5rem)] min-h-[420px] bg-gradient-to-b from-green-50 to-white rounded-2xl border border-green-100 shadow-sm overflow-hidden">

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 bg-gradient-to-r from-green-700 to-emerald-600 px-4 sm:px-6 py-3 sm:py-4 shadow-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
            <BookOpen size={20} className="text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-white leading-tight truncate">বাংলা AI শিক্ষক</h1>
            <p className="text-xs text-green-100 mt-0.5 truncate">Powered by Gemini 2.5 · RAG-enhanced grammar corpus</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <Badge variant={statusVariant} className="hidden sm:inline-flex items-center gap-1.5 bg-white/10 !text-white">
            <span className={`w-2 h-2 rounded-full ${statusDotColor}`} />
            {statusLabel}
          </Badge>
          <Button
            variant="ghost"
            size="icon"
            onClick={checkServiceHealth}
            className="h-9 w-9 text-white/70 hover:text-white hover:bg-white/10"
            title="Refresh connection"
          >
            <RefreshCw size={15} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleClearChat}
            className="h-9 w-9 text-white/70 hover:text-white hover:bg-white/10"
            title="Clear chat"
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </div>

      {/* ── Key warning ─────────────────────────────────────────────────────── */}
      {!geminiKeySet && (
        <div className="flex-shrink-0 mx-4 mt-3 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2">
          <AlertCircle size={15} className="text-amber-500 flex-shrink-0" />
          <p className="text-xs text-amber-800">
            Gemini API key is not configured.{' '}
            Add it to <code className="font-mono bg-amber-100 px-1 rounded">gemini_keys.json</code>.
          </p>
        </div>
      )}

      {/* ── Messages (the only internally-scrolling region) ───────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-5 space-y-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex items-end gap-2 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {/* Avatar — left side for AI */}
            {message.role === 'assistant' && (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-600 to-emerald-500 flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0 shadow-sm">
                বাং
              </div>
            )}

            <div className="flex flex-col gap-1 max-w-[85%] sm:max-w-[72%]">
              {message.role === 'assistant' ? (
                <Card className="px-4 py-3 !rounded-2xl rounded-bl-sm text-sm leading-[1.7] text-gray-800 bengali-text">
                  {renderContent(message.content)}
                </Card>
              ) : (
                <div className="px-4 py-3 rounded-2xl rounded-br-sm text-sm leading-[1.7] bg-green-600 text-white shadow-sm bengali-text">
                  {renderContent(message.content)}
                </div>
              )}
              <span
                className={`text-[11px] text-gray-400 ${
                  message.role === 'user' ? 'text-right' : 'text-left'
                } px-1`}
              >
                {message.timestamp.toLocaleTimeString('bn-BD', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>

            {/* Avatar — right side for user */}
            {message.role === 'user' && (
              <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 text-[11px] font-bold flex-shrink-0 shadow-sm">
                আপ
              </div>
            )}
          </div>
        ))}

        {/* Thinking indicator */}
        {loading && (
          <div className="flex items-end gap-2 justify-start">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-600 to-emerald-500 flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0 shadow-sm">
              বাং
            </div>
            <Card className="!rounded-2xl rounded-bl-sm px-4 py-3">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-green-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 bg-green-400 rounded-full animate-bounce" style={{ animationDelay: '160ms' }} />
                <span className="w-2 h-2 bg-green-400 rounded-full animate-bounce" style={{ animationDelay: '320ms' }} />
                <span className="text-xs text-gray-400 ml-1">ভাবছি…</span>
              </div>
            </Card>
          </div>
        )}

        {/* Suggestion chips — shown only before first user message */}
        {!hasUserSentMessage && !loading && (
          <div className="pt-2">
            <p className="text-xs text-gray-400 text-center mb-3">জিজ্ঞাসা করে দেখুন…</p>
            <div className="flex flex-wrap gap-2 justify-center">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="px-3 py-1.5 text-xs bg-white border border-green-200 text-green-700 rounded-full hover:bg-green-50 hover:border-green-400 transition-colors shadow-sm"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── Alerts + voice status, just above the composer ─────────────────────── */}
      {error && (
        <div className="flex-shrink-0 mx-3 sm:mx-4 mb-2 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
          <AlertCircle size={15} className="text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-red-700">{error}</p>
        </div>
      )}
      {visibleVoiceError && (
        <div className="flex-shrink-0 mx-3 sm:mx-4 mb-2 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
          <AlertCircle size={15} className="text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-red-700 flex-1">{visibleVoiceError}</p>
          <button
            onClick={() => setDismissedVoiceError(visibleVoiceError)}
            className="text-red-400 hover:text-red-600 flex-shrink-0"
            title="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {voiceActive && (
        <div className="flex-shrink-0 mx-3 sm:mx-4 mb-2 px-4 py-1.5 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <p className="text-xs text-green-700">{voiceStatusLabel[voiceState] || voiceState}</p>
        </div>
      )}

      {/* ── Composer — mic, text input, and send grouped like a messaging app ─── */}
      <div className="flex-shrink-0 bg-white border-t border-gray-200 px-3 sm:px-4 py-3">
        <div className="flex items-end gap-2 bg-gray-50 border border-gray-300 rounded-2xl px-2 py-1.5 focus-within:border-green-500 focus-within:ring-2 focus-within:ring-green-100 transition-colors">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleMicToggle}
            className={`h-11 w-11 flex-shrink-0 rounded-full ${
              voiceActive
                ? 'bg-green-600 text-white hover:bg-green-700 animate-pulse'
                : 'text-green-700 hover:text-green-800 hover:bg-green-100'
            }`}
            title={voiceActive ? 'ভয়েস চ্যাট বন্ধ করুন' : 'ভয়েস চ্যাট শুরু করুন'}
          >
            {voiceActive ? <Mic size={19} /> : <MicOff size={19} />}
          </Button>
          <textarea
            ref={textareaRef}
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="আপনার বার্তা লিখুন..."
            disabled={loading || voiceActive}
            rows={1}
            className="flex-1 resize-none bg-transparent px-2 py-2 text-sm text-gray-800 placeholder:text-gray-400 leading-relaxed focus:outline-none disabled:opacity-50 transition-colors bengali-text"
            style={{ minHeight: '44px', maxHeight: '160px' }}
          />
          <Button
            type="button"
            size="icon"
            onClick={handleSendMessage}
            disabled={loading || voiceActive || !inputValue.trim()}
            className="h-11 w-11 flex-shrink-0 rounded-full bg-green-600 hover:bg-green-700 disabled:bg-gray-200 text-white"
            title="পাঠান (Enter)"
          >
            <Send size={18} />
          </Button>
        </div>
        <p className="text-[11px] text-gray-400 mt-1.5 text-center">
          Enter — পাঠাতে · Shift+Enter — নতুন লাইন
        </p>
      </div>
    </div>
  );
};

export default ChatInterface;
