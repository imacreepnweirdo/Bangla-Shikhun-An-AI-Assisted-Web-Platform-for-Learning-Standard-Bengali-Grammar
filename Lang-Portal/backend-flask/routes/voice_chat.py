"""
routes/voice_chat.py — browser-facing WebSocket endpoint for real-time voice
chat, proxied to the Gemini Live API via lib/live_voice_bridge.VoiceSession.

Architecture: the Flask backend holds the real GEMINI_API_KEY and opens the
Live API session itself; the browser only ever talks to this endpoint over
its own WebSocket (flask-sock, works with the existing threaded werkzeug dev
server — no ASGI needed). See C:\\Users\\Dell\\.claude\\plans for the full
design writeup.
"""
from __future__ import annotations

import json
import logging
import queue
import threading

from flask import request
from flask_sock import Sock

from lib.auth import get_current_user_from_token
from lib.live_voice_bridge import SHUTDOWN, VoiceSession
from routes.ai_chat import DEFAULT_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

sock = Sock()


def _check_origin(app) -> bool:
    """flask-cors does not cover WebSocket upgrades, so the Origin header is
    checked explicitly here against the same allowlist HTTP CORS uses."""
    origin = request.headers.get("Origin")
    if not origin:
        # Non-browser clients (curl, tests) send no Origin — allow.
        return True
    try:
        from app import get_allowed_origins
        allowed = get_allowed_origins(app)
    except Exception:
        return True
    return origin in allowed


def load(app):
    sock.init_app(app)

    @sock.route("/ws/voice-chat")
    def voice_chat_ws(ws):
        if not _check_origin(app):
            ws.send(json.dumps({"type": "error", "message": "origin not allowed"}))
            ws.close()
            return

        token = request.args.get("token")
        user = get_current_user_from_token(app, token)
        if user is None:
            ws.send(json.dumps({"type": "error", "message": "unauthorized"}))
            ws.close()
            return

        # First frame from the browser must be the start control message.
        try:
            raw = ws.receive(timeout=10)
        except Exception:
            raw = None
        if raw is None:
            ws.close()
            return
        try:
            start_msg = json.loads(raw)
        except (TypeError, ValueError):
            ws.send(json.dumps({"type": "error", "message": "expected JSON start message"}))
            ws.close()
            return
        if start_msg.get("type") != "start":
            ws.send(json.dumps({"type": "error", "message": "first message must be type=start"}))
            ws.close()
            return

        voice_name = start_msg.get("voice") or app.config.get("GEMINI_LIVE_VOICE", "Puck")
        seed_history = start_msg.get("seed_history") or []

        # Extract plain config values now — nothing request/app-context-bound
        # may be passed into VoiceSession's background thread.
        api_key = app.config.get("GEMINI_API_KEY")
        model = app.config.get("GEMINI_LIVE_MODEL")
        system_prompt = app.config.get("GEMINI_LIVE_SYSTEM_PROMPT") or DEFAULT_SYSTEM_PROMPT

        if not api_key:
            ws.send(json.dumps({"type": "error", "message": "Gemini API key is not configured."}))
            ws.close()
            return

        inbound_q: "queue.Queue" = queue.Queue()
        outbound_q: "queue.Queue" = queue.Queue()

        session = VoiceSession(
            api_key=api_key,
            model=model,
            voice_name=voice_name,
            system_prompt=system_prompt,
            seed_history=seed_history,
            inbound_q=inbound_q,
            outbound_q=outbound_q,
        )
        session.start()
        ws.send(json.dumps({"type": "status", "state": "listening"}))

        def _drain_outbound():
            while True:
                msg = outbound_q.get()
                try:
                    if msg.get("type") == "audio":
                        ws.send(msg["data"])
                    else:
                        ws.send(json.dumps({k: v for k, v in msg.items() if k != "data"}))
                except Exception:
                    return
                if msg.get("type") == "closed":
                    return

        sender_thread = threading.Thread(target=_drain_outbound, daemon=True)
        sender_thread.start()

        try:
            while True:
                msg = ws.receive()
                if msg is None:
                    break
                if isinstance(msg, (bytes, bytearray)):
                    inbound_q.put({"type": "audio", "data": bytes(msg)})
                else:
                    try:
                        parsed = json.loads(msg)
                    except (TypeError, ValueError):
                        continue
                    if parsed.get("type") == "end":
                        inbound_q.put({"type": "end"})
                        break
        except Exception:
            logger.exception("[voice_chat] browser WS receive loop ended with an error")
        finally:
            inbound_q.put(SHUTDOWN)
            sender_thread.join(timeout=2)
            try:
                ws.close()
            except Exception:
                pass
