from __future__ import annotations

import json
import logging
import os
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import requests
from flask import Response, current_app, jsonify, request, stream_with_context

try:
    import torch
    from transformers import AutoModel, AutoTokenizer
except ImportError as exc:
    torch = None
    AutoModel = None
    AutoTokenizer = None
    AI_IMPORT_ERROR = exc
else:
    AI_IMPORT_ERROR = None


logger = logging.getLogger(__name__)

DEFAULT_BANGLABERT_MODEL = "csebuetnlp/banglabert"
DEFAULT_TOP_K = 3
_OLLAMA_CONNECT_TIMEOUT = int(os.getenv("OLLAMA_CONNECT_TIMEOUT", "10"))
_OLLAMA_READ_TIMEOUT = int(os.getenv("OLLAMA_READ_TIMEOUT", "600"))
DEFAULT_TIMEOUT = (_OLLAMA_CONNECT_TIMEOUT, _OLLAMA_READ_TIMEOUT)
DEFAULT_GEMINI_API_URL = os.getenv("GEMINI_API_URL", "https://generativelanguage.googleapis.com/v1beta")
DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
DEFAULT_GEMINI_MAX_OUTPUT_TOKENS = int(os.getenv("GEMINI_MAX_OUTPUT_TOKENS", "2048"))
DEFAULT_GEMINI_ACCESS_TOKEN = os.getenv("GEMINI_ACCESS_TOKEN", "")
DEFAULT_GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
DEFAULT_USE_EMBEDDINGS = False
DEFAULT_SYSTEM_PROMPT = (
    "তুমি একজন সহায়ক বাংলা ভাষা শিক্ষক। "
    "প্রদত্ত প্রসঙ্গ থেকে উত্তর দাও। "
    "যদি প্রসঙ্গে উত্তর না পাও, তা স্পষ্টভাবে বলো এবং অনুমানভিত্তিক ভুল তথ্য দিও না। "
    "উত্তর সংক্ষিপ্ত, পরিষ্কার এবং বাংলা ভাষায় দাও।"
)


@dataclass
class RetrievedDocument:
    text: str
    metadata: dict[str, Any]
    score: float


class BanglaBERTEmbedder:
    def __init__(self, model_name_or_path: str):
        self.model_name_or_path = model_name_or_path
        self.device = None
        if torch is not None:
            self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.tokenizer = None
        self.model = None
        self._lock = threading.Lock()

    def load(self):
        if torch is None or AutoTokenizer is None or AutoModel is None:
            raise RuntimeError(f"AI dependencies are unavailable: {AI_IMPORT_ERROR}")

        if self.model is not None and self.tokenizer is not None:
            return

        with self._lock:
            if self.model is not None and self.tokenizer is not None:
                return

            local_only = os.path.isdir(self.model_name_or_path)
            logger.info("[AI Chat] Loading BanglaBERT embedder from %s", self.model_name_or_path)
            self.tokenizer = AutoTokenizer.from_pretrained(
                self.model_name_or_path,
                use_fast=True,
                local_files_only=local_only,
            )
            self.model = AutoModel.from_pretrained(
                self.model_name_or_path,
                local_files_only=local_only,
            )
            self.model.to(self.device)
            self.model.eval()
            logger.info("[AI Chat] BanglaBERT embedder ready on %s", self.device)

    def encode(self, texts: list[str]) -> torch.Tensor:
        self.load()
        cleaned = [text.strip() if text else "" for text in texts]
        inputs = self.tokenizer(
            cleaned,
            return_tensors="pt",
            truncation=True,
            padding=True,
            max_length=256,
        )
        inputs = {key: value.to(self.device) for key, value in inputs.items()}

        with torch.no_grad():
            outputs = self.model(**inputs)
            embeddings = self._mean_pool(outputs.last_hidden_state, inputs["attention_mask"])
            embeddings = torch.nn.functional.normalize(embeddings, p=2, dim=1)

        return embeddings.cpu()

    @staticmethod
    def _mean_pool(last_hidden_state: torch.Tensor, attention_mask: torch.Tensor) -> torch.Tensor:
        mask = attention_mask.unsqueeze(-1).expand(last_hidden_state.size()).float()
        masked_embeddings = last_hidden_state * mask
        summed = masked_embeddings.sum(dim=1)
        counts = mask.sum(dim=1).clamp(min=1e-9)
        return summed / counts


class BengaliDocumentStore:
    def __init__(self, seed_dir: str | Path, embedder: BanglaBERTEmbedder, use_embeddings: bool = DEFAULT_USE_EMBEDDINGS):
        self.seed_dir = Path(seed_dir)
        self.embedder = embedder
        self.use_embeddings = use_embeddings
        self.documents: list[dict[str, Any]] = []
        self.document_embeddings: torch.Tensor | None = None
        self._embedding_error: str | None = None
        self._lock = threading.Lock()

    def load(self):
        if self.documents:
            return

        with self._lock:
            if self.documents:
                return

            seed_files = [
                "shondhi_rules_data.json",
                "shomas_rules.json",
                "data_bangla_basic.json",
                "data_adjectives.json",
                "study_activities.json",
            ]

            for filename in seed_files:
                path = self.seed_dir / filename
                if not path.exists():
                    continue
                try:
                    with path.open("r", encoding="utf-8") as file_obj:
                        payload = json.load(file_obj)
                    self.documents.extend(self._flatten_payload(payload, filename))
                except Exception as exc:
                    logger.warning("[AI Chat] Failed to load %s: %s", path, exc)

            logger.info("[AI Chat] Loaded %s retrieval documents", len(self.documents))

    def search(self, query: str, top_k: int = DEFAULT_TOP_K) -> list[RetrievedDocument]:
        self.load()
        if not self.documents:
            return []

        if not self.use_embeddings:
            return self._lexical_search(query, top_k=top_k)

        try:
            query_embedding = self.embedder.encode([query])[0]
            doc_embeddings = self._ensure_embeddings()
            similarities = torch.matmul(doc_embeddings, query_embedding)
            top_count = min(top_k, len(self.documents))
            scores, indices = torch.topk(similarities, k=top_count)
            results = []
            for score, index in zip(scores.tolist(), indices.tolist()):
                doc = self.documents[index]
                results.append(
                    RetrievedDocument(
                        text=doc["text"],
                        metadata=doc["metadata"],
                        score=float(score),
                    )
                )
            return results
        except Exception as exc:
            self._embedding_error = str(exc)
            logger.warning("[AI Chat] Embedding search failed, using lexical fallback: %s", exc)
            return self._lexical_search(query, top_k=top_k)

    def _ensure_embeddings(self) -> torch.Tensor:
        if self.document_embeddings is not None:
            return self.document_embeddings

        with self._lock:
            if self.document_embeddings is not None:
                return self.document_embeddings

            texts = [doc["text"] for doc in self.documents]
            self.document_embeddings = self.embedder.encode(texts)
            return self.document_embeddings

    def _lexical_search(self, query: str, top_k: int) -> list[RetrievedDocument]:
        query_terms = {term for term in self._tokenize(query) if term}
        scored_docs: list[RetrievedDocument] = []

        for doc in self.documents:
            doc_terms = {term for term in self._tokenize(doc["text"]) if term}
            overlap = len(query_terms & doc_terms)
            substring_bonus = 2 if query and query.lower() in doc["text"].lower() else 0
            score = float(overlap + substring_bonus)
            if score <= 0:
                continue
            scored_docs.append(
                RetrievedDocument(
                    text=doc["text"],
                    metadata=doc["metadata"],
                    score=score,
                )
            )

        scored_docs.sort(key=lambda item: item.score, reverse=True)
        return scored_docs[:top_k]

    @staticmethod
    def _tokenize(text: str) -> list[str]:
        normalized = (
            text.replace("\n", " ")
            .replace(":", " ")
            .replace("=", " ")
            .replace(",", " ")
            .replace("।", " ")
            .replace("-", " ")
        )
        return [part.strip().lower() for part in normalized.split() if part.strip()]

    def _flatten_payload(self, payload: Any, source_name: str) -> list[dict[str, Any]]:
        docs: list[dict[str, Any]] = []

        def walk(node: Any, trail: list[str]):
            if isinstance(node, dict):
                scalar_parts: list[str] = []
                for key, value in node.items():
                    if isinstance(value, (dict, list)):
                        walk(value, trail + [str(key)])
                    else:
                        scalar_parts.append(f"{key}: {value}")
                if scalar_parts:
                    docs.append(
                        {
                            "text": self._truncate_text(" | ".join([source_name, *trail, " ; ".join(scalar_parts)]), 900),
                            "metadata": {"source": source_name, "path": " > ".join(trail)},
                        }
                    )
            elif isinstance(node, list):
                string_items = [str(item) for item in node if not isinstance(item, (dict, list))]
                if string_items:
                    docs.append(
                        {
                            "text": self._truncate_text(" | ".join([source_name, *trail, " ; ".join(string_items)]), 900),
                            "metadata": {"source": source_name, "path": " > ".join(trail)},
                        }
                    )
                for idx, item in enumerate(node):
                    if isinstance(item, (dict, list)):
                        walk(item, trail + [f"item_{idx}"])
            else:
                docs.append(
                    {
                        "text": self._truncate_text(" | ".join([source_name, *trail, str(node)]), 900),
                        "metadata": {"source": source_name, "path": " > ".join(trail)},
                    }
                )

        walk(payload, [])
        return docs

    @staticmethod
    def _truncate_text(text: str, max_chars: int) -> str:
        if len(text) <= max_chars:
            return text
        return text[: max_chars - 3].rstrip() + "..."


class BengaliRAGChatService:
    def __init__(self, app):
        model_name = app.config.get("BANGLABERT_MODEL_PATH") or os.getenv(
            "BANGLABERT_MODEL_PATH",
            DEFAULT_BANGLABERT_MODEL,
        )
        seed_dir = app.config.get("SEED_DIR", os.path.join(app.root_path, "seed"))
        use_embeddings = str(os.getenv("AI_CHAT_USE_EMBEDDINGS", str(DEFAULT_USE_EMBEDDINGS))).lower() in {"1", "true", "yes", "on"}
        self.embedder = BanglaBERTEmbedder(model_name)
        self.document_store = BengaliDocumentStore(
            seed_dir=seed_dir,
            embedder=self.embedder,
            use_embeddings=use_embeddings,
        )
        self.system_prompt = app.config.get("AI_CHAT_SYSTEM_PROMPT", DEFAULT_SYSTEM_PROMPT)
        self.default_top_k = app.config.get("AI_CHAT_TOP_K", DEFAULT_TOP_K)

    def warmup(self, app=None):
        self.document_store.load()
        try:
            from rag import get_retriever
            get_retriever(app)
            logger.info("[AI Chat] RAG retriever warmed up successfully")
        except Exception as exc:
            logger.warning("[AI Chat] RAG retriever warmup skipped: %s", exc)

    def _retrieve_with_rag(self, query: str, top_k: int, messages: list) -> tuple:
        """Try RAG pipeline first; returns (prompt_str, retrieved_docs_json)."""
        from rag import get_retriever, ContextBuilder
        retriever = get_retriever(current_app._get_current_object())
        rag_results = retriever.search(query, top_k=top_k)
        prompt = ContextBuilder.build_prompt(query, rag_results, conversation_history=messages)
        retrieved_docs_json = [
            {"text": r.document.text, "metadata": r.document.to_dict(), "score": r.score}
            for r in rag_results
        ]
        return prompt, retrieved_docs_json

    def answer(self, payload: dict[str, Any]):
        messages = payload.get("messages") or []
        stream = bool(payload.get("stream", False))
        query = self._extract_query(payload, messages)
        if not query:
            raise ValueError("A non-empty user query is required.")

        top_k = int(payload.get("top_k") or self.default_top_k)

        # Try RAG pipeline first; fall back to legacy document store on error
        try:
            prompt, retrieved_docs = self._retrieve_with_rag(query, top_k, messages)
            logger.info("[AI Chat] RAG pipeline used, %d docs retrieved", len(retrieved_docs))
        except Exception as exc:
            logger.warning("[AI Chat] RAG pipeline failed, falling back to legacy store: %s", exc)
            legacy_docs = self.document_store.search(query, top_k=top_k)
            prompt = self._build_prompt(query, legacy_docs, messages)
            retrieved_docs = legacy_docs

        # Default provider: read from app config (set DEFAULT_AI_PROVIDER=gemini in .env)
        _default_provider = str(current_app.config.get("DEFAULT_AI_PROVIDER", "gemini")).lower()
        provider = str(payload.get("provider") or _default_provider).lower()
        model = payload.get("model")
        temperature = payload.get("temperature", 0.2)
        num_predict = int(payload.get("num_predict", 192))

        if provider == "gemini":
            return self._complete_gemini(
                prompt=prompt,
                model=model or current_app.config.get("GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
                temperature=temperature,
                retrieved_docs=retrieved_docs,
            )

        ollama_payload = {
            "model": self._resolve_model_name(model or current_app.config.get("LLM_MODEL", "llama3.2:1b")),
            "prompt": prompt,
            "stream": stream,
            "options": {
                "temperature": temperature,
                "num_predict": num_predict,
            },
        }

        if stream:
            return self._stream_ollama(ollama_payload, retrieved_docs)
        return self._complete_ollama(ollama_payload, retrieved_docs)

    def _resolve_model_name(self, configured_model: str) -> str:
        tags_url = current_app.config["OLLAMA_API_URL"].replace("/api/generate", "/api/tags")
        try:
            response = requests.get(tags_url, timeout=(3, 10))
            response.raise_for_status()
            models = response.json().get("models", [])
            names = [model.get("name") for model in models if model.get("name")]
            if configured_model in names:
                return configured_model

            configured_prefix = configured_model.split(":")[0]
            for name in names:
                if name.split(":")[0] == configured_prefix:
                    logger.warning(
                        "[AI Chat] Configured Ollama model %s not installed, falling back to %s",
                        configured_model,
                        name,
                    )
                    return name

            if names:
                logger.warning(
                    "[AI Chat] Configured Ollama model %s not installed, falling back to first available %s",
                    configured_model,
                    names[0],
                )
                return names[0]
        except requests.RequestException as exc:
            logger.warning("[AI Chat] Could not inspect Ollama tags, using configured model %s: %s", configured_model, exc)

        return configured_model

    def _extract_query(self, payload: dict[str, Any], messages: list[dict[str, Any]]) -> str:
        if payload.get("query"):
            return str(payload["query"]).strip()

        for message in reversed(messages):
            if message.get("role") == "user" and message.get("content"):
                return str(message["content"]).strip()
        return ""

    def _build_prompt(
        self,
        query: str,
        retrieved_docs: list[RetrievedDocument],
        messages: list[dict[str, Any]],
    ) -> str:
        context_blocks = []
        for idx, doc in enumerate(retrieved_docs, start=1):
            context_blocks.append(
                f"[প্রসঙ্গ {idx}] উৎস: {doc.metadata.get('source', 'unknown')} | "
                f"পথ: {doc.metadata.get('path', '')}\n{self._trim_context(doc.text)}"
            )

        history_lines = []
        for message in messages[-6:]:
            role = "User" if message.get("role") == "user" else "Assistant"
            content = str(message.get("content", "")).strip()
            if content:
                history_lines.append(f"{role}: {content}")

        context_text = "\n\n".join(context_blocks) if context_blocks else "কোনো প্রাসঙ্গিক দলিল পাওয়া যায়নি।"
        history_text = "\n".join(history_lines) if history_lines else "No prior conversation."

        return (
            f"{self.system_prompt}\n\n"
            f"কথোপকথনের ইতিহাস:\n{history_text}\n\n"
            f"উদ্ধারকৃত প্রসঙ্গ:\n{context_text}\n\n"
            f"ব্যবহারকারীর প্রশ্ন:\n{query}\n\n"
            "৩-৬টি বাক্যে উত্তর দাও। উত্তরটি সরাসরি লেখো; ‘সঠিক উত্তর:’ বা অনুরূপ লেবেল ব্যবহার করো না।"
        )

    @staticmethod
    def _normalize_gemini_model(model_name: str) -> str:
        normalized = str(model_name or "").strip()
        if not normalized:
            return DEFAULT_GEMINI_MODEL

        if normalized.endswith(":generateText"):
            normalized = normalized[: -len(":generateText")]
        normalized = normalized.removeprefix("models/").strip().lower()

        # Map to current Gemini models
        if normalized in {"bison", "text-bison", "text-bison-001"}:
            return "models/gemini-1.5-flash"  # Use current model instead of deprecated one
        if normalized in {"gemini-1.5-flash", "flash"}:
            return "models/gemini-1.5-flash"
        if normalized in {"gemini-1.5-pro", "pro"}:
            return "models/gemini-1.5-pro"
        if normalized == "gemini-2.5-pro":
            return "models/gemini-2.5-pro"

        return f"models/{normalized}"

    def _call_gemini_rest(self, model_name: str, prompt: str, temperature: float, max_tokens: int):
        api_base = current_app.config.get("GEMINI_API_URL", DEFAULT_GEMINI_API_URL).rstrip('/')
        # Use the correct endpoint format for Gemini 1.5 API
        url = f"{api_base}/{model_name}:generateContent"
        headers = {"Content-Type": "application/json"}

        access_token = current_app.config.get("GEMINI_ACCESS_TOKEN", DEFAULT_GEMINI_ACCESS_TOKEN)
        api_key = current_app.config.get("GEMINI_API_KEY", DEFAULT_GEMINI_API_KEY)
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"
        elif api_key:
            url = f"{url}?key={api_key}"

        # Updated payload format for Gemini 1.5 API
        payload = {
            "contents": [{
                "parts": [{
                    "text": prompt
                }]
            }],
            "generationConfig": {
                "temperature": float(temperature),
                "maxOutputTokens": int(max_tokens),
            }
        }

        start = time.time()
        response = requests.post(url, json=payload, headers=headers, timeout=DEFAULT_TIMEOUT)
        duration = time.time() - start
        logger.info("[AI Chat] Gemini REST call finished in %.2fs status=%s model=%s", duration, getattr(response, 'status_code', None), model_name)
        return response

    @staticmethod
    def _trim_context(text: str, max_chars: int = 600) -> str:
        if len(text) <= max_chars:
            return text
        return text[: max_chars - 3].rstrip() + "..."

    def _complete_ollama(self, ollama_payload: dict[str, Any], retrieved_docs: list[RetrievedDocument]):
        url = current_app.config["OLLAMA_API_URL"]
        logger.warning("[AI Chat] POST Ollama (complete) -> %s timeout=%s payload_bytes=%d", url, DEFAULT_TIMEOUT, len(json.dumps(ollama_payload)))
        start = time.time()
        try:
            response = requests.post(
                url,
                json=ollama_payload,
                timeout=DEFAULT_TIMEOUT,
            )
        except requests.RequestException as exc:
            duration = time.time() - start
            logger.error("[AI Chat] Ollama POST (complete) failed after %.2fs: %s", duration, exc)
            raise
        duration = time.time() - start
        logger.warning("[AI Chat] Ollama complete call finished in %.2fs status=%s", duration, getattr(response, 'status_code', None))
        if response.status_code >= 400:
            logger.error("[AI Chat] Ollama complete returned error: %s", response.text[:2000])
        response.raise_for_status()
        try:
            payload = response.json()
        except Exception:
            logger.warning("[AI Chat] Could not decode Ollama JSON response: %s", response.text[:1000])
            payload = {"response": str(response.text)}

        return {
            "status": "success",
            "response": payload.get("response", "").strip(),
            "retrieved_documents": [doc if isinstance(doc, dict) else doc.__dict__ for doc in retrieved_docs],
            "embedding_fallback": self.document_store._embedding_error,
        }

    def _stream_ollama(self, ollama_payload: dict[str, Any], retrieved_docs: list[RetrievedDocument]):
        url = current_app.config["OLLAMA_API_URL"]
        logger.warning("[AI Chat] POST Ollama (stream) -> %s timeout=%s payload_bytes=%d", url, DEFAULT_TIMEOUT, len(json.dumps(ollama_payload)))
        start = time.time()
        try:
            upstream = requests.post(
                url,
                json=ollama_payload,
                stream=True,
                timeout=DEFAULT_TIMEOUT,
            )
        except requests.RequestException as exc:
            duration = time.time() - start
            logger.error("[AI Chat] Ollama POST (stream) failed after %.2fs: %s", duration, exc)
            raise
        duration = time.time() - start
        logger.warning("[AI Chat] Ollama stream connected in %.2fs status=%s", duration, getattr(upstream, 'status_code', None))
        if upstream.status_code >= 400:
            logger.error("[AI Chat] Ollama stream returned error: %s", upstream.text[:2000])
        upstream.raise_for_status()

        def generate():
            for line in upstream.iter_lines(decode_unicode=True):
                if not line:
                    continue
                try:
                    chunk = json.loads(line)
                except json.JSONDecodeError:
                    continue
                yield json.dumps(
                    {
                        "response": chunk.get("response", ""),
                        "done": chunk.get("done", False),
                        "retrieved_documents": [doc if isinstance(doc, dict) else doc.__dict__ for doc in retrieved_docs],
                    },
                    ensure_ascii=False,
                ) + "\n"

        return Response(stream_with_context(generate()), mimetype="application/x-ndjson")

    def _complete_gemini(self, prompt: str, model: str, temperature: float, retrieved_docs: list[RetrievedDocument]):
        api_key = current_app.config.get("GEMINI_API_KEY", DEFAULT_GEMINI_API_KEY)
        raw_model = model or current_app.config.get("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)
        client_model = self._normalize_gemini_model(raw_model)
        max_tokens = int(current_app.config.get("GEMINI_MAX_OUTPUT_TOKENS", DEFAULT_GEMINI_MAX_OUTPUT_TOKENS))

        try:
            from lib.generative_client import generate_text_via_client

            logger.info("[AI Chat] Using google-ai-generative client for model=%s", client_model)
            text = generate_text_via_client(
                api_key=api_key,
                model=client_model,
                prompt=prompt,
                temperature=temperature,
                max_output_tokens=max_tokens,
            )
            return {
                "status": "success",
                "response": str(text).strip(),
                "retrieved_documents": [doc if isinstance(doc, dict) else doc.__dict__ for doc in retrieved_docs],
                "embedding_fallback": self.document_store._embedding_error,
                "provider": "gemini",
                "model": client_model,
            }
        except Exception:
            logger.exception("[AI Chat] Generative client failed, falling back to REST calls")

        response = self._call_gemini_rest(client_model, prompt, temperature, max_tokens)
        if response.status_code == 404 and client_model != "models/gemini-1.5-flash":
            logger.warning("[AI Chat] Gemini model %s not available; retrying with models/gemini-1.5-flash", client_model)
            client_model = "models/gemini-1.5-flash"
            response = self._call_gemini_rest(client_model, prompt, temperature, max_tokens)

        try:
            response.raise_for_status()
        except Exception:
            logger.exception("[AI Chat] Gemini REST call failed: %s", getattr(response, 'text', None))
            return {"status": "error", "error": "Failed to reach AI provider.", "details": getattr(response, 'text', '')}, 502

        try:
            payload = response.json()
        except Exception:
            logger.warning("[AI Chat] Could not decode Gemini JSON response: %s", response.text[:1000])
            payload = {"response": str(response.text)}

        response_text = ""
        # Handle new Gemini 1.5 API response format
        if "candidates" in payload:
            candidates = payload.get("candidates") or []
            if candidates:
                candidate = candidates[0]
                if isinstance(candidate, dict):
                    # New format: content -> parts -> text
                    if "content" in candidate and isinstance(candidate["content"], dict):
                        content = candidate["content"]
                        if "parts" in content and isinstance(content["parts"], list):
                            parts = content["parts"]
                            if parts and isinstance(parts[0], dict):
                                response_text = parts[0].get("text", "")
                    # Legacy format fallback
                    if not response_text:
                        response_text = candidate.get("content") or candidate.get("output") or ""
        elif "output" in payload and isinstance(payload["output"], str):
            response_text = payload["output"]
        else:
            response_text = payload.get("response", "")

        return {
            "status": "success",
            "response": str(response_text).strip(),
            "retrieved_documents": [doc if isinstance(doc, dict) else doc.__dict__ for doc in retrieved_docs],
            "embedding_fallback": self.document_store._embedding_error,
            "provider": "gemini",
            "model": client_model,
        }


def init_app(app):
    if getattr(app, "rag_chat_service", None) is None:
        app.rag_chat_service = BengaliRAGChatService(app)
        try:
            app.rag_chat_service.warmup(app)
        except Exception as exc:
            logger.warning("[AI Chat] Warmup failed, continuing with lazy loading: %s", exc)


def load(app):
    init_app(app)

    @app.route('/api/chat', methods=['POST'])
    @app.route('/api/ai/chat', methods=['POST'])
    def chat():
        try:
            payload = request.get_json(silent=True) or {}
            result = current_app.rag_chat_service.answer(payload)
            if isinstance(result, Response):
                return result
            if isinstance(result, tuple):
                first = result[0] if len(result) > 0 else None
                second = result[1] if len(result) > 1 else None
                if isinstance(first, Response):
                    return first if len(result) == 1 else (first, second)
                if isinstance(first, dict) and isinstance(second, int):
                    return jsonify(first), second
                if isinstance(first, dict) and second is None:
                    return jsonify(first)
            if isinstance(result, dict):
                return jsonify(result)
            return jsonify({"status": "error", "error": "Unexpected response type from chat service."}), 500
        except ValueError as exc:
            return jsonify({"status": "error", "error": str(exc)}), 400
        except requests.RequestException as exc:
            logger.error("[AI Chat] AI provider request failed: %s", exc)
            # Distinguish read timeouts so frontend can surface an appropriate error code
            if isinstance(exc, requests.exceptions.ReadTimeout):
                return jsonify({
                    "status": "error",
                    "error": "AI provider request timed out.",
                    "details": str(exc),
                }), 504
            return jsonify({
                "status": "error",
                "error": "Failed to reach AI provider.",
                "details": str(exc),
            }), 502
        except Exception as exc:
            logger.exception("[AI Chat] Unhandled chat error")
            return jsonify({
                "status": "error",
                "error": "AI chat failed.",
                "details": str(exc),
            }), 500

    @app.route('/api/sandhi/exercises', methods=['GET'])
    def get_exercises():
        try:
            file_path = os.path.join(os.getcwd(), 'seed', 'shondhi_rules_data.json')
            with open(file_path, 'r', encoding='utf-8') as file_obj:
                raw_data = json.load(file_obj)
            return jsonify({
                "exercises": raw_data,
                "status": "success"
            })
        except Exception as exc:
            return jsonify({"error": str(exc)}), 500

    @app.route('/api/sandhi/rules', methods=['GET'])
    def get_rules():
        try:
            file_path = os.path.join(os.getcwd(), 'seed', 'shomas_rules.json')
            with open(file_path, 'r', encoding='utf-8') as file_obj:
                rules_data = json.load(file_obj)
            return jsonify({
                "rules": rules_data,
                "status": "success"
            })
        except Exception as exc:
            return jsonify({"error": str(exc)}), 500
