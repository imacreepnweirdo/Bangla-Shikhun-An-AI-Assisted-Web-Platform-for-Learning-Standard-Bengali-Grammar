"""
rag.py — Bengali Grammar RAG (Retrieval-Augmented Generation) Module
=====================================================================
Architecture:
  1. GrammarDocumentLoader  — loads from grammar JSON + seed files
  2. LexicalIndex           — fast keyword search (always available)
  3. BanglaBERTIndex        — semantic search (optional, requires torch)
  4. RAGRetriever           — combines both indices, returns ranked docs
  5. ContextBuilder         — formats docs into a Gemini-ready prompt

Usage:
    from rag import RAGRetriever, ContextBuilder
    retriever = RAGRetriever(data_dir="seed", grammar_json="Bangla_Grammar_dataset/grammar_dataset_corrected.json")
    retriever.load()
    docs = retriever.search("সন্ধি কী?", top_k=4)
    context = ContextBuilder.build(docs)
    # Pass context to Gemini prompt
"""

from __future__ import annotations

import json
import logging
import math
import os
import re
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)

# ── Optional: BanglaBERT / torch ─────────────────────────────────────────────
try:
    import torch
    from transformers import AutoModel, AutoTokenizer
    _TORCH_AVAILABLE = True
except ImportError:
    torch = None  # type: ignore
    AutoModel = None  # type: ignore
    AutoTokenizer = None  # type: ignore
    _TORCH_AVAILABLE = False


# ─────────────────────────────────────────────────────────────────────────────
# Data model
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class GrammarDocument:
    """A single retrievable chunk from the Bengali grammar corpus."""
    doc_id: str
    text: str                        # The actual content
    topic: str                       # Grammar topic (e.g., "সন্ধি")
    source: str                      # File it came from
    doc_type: str = "explanation"    # "explanation" | "mcq" | "rule" | "example"
    tags: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "doc_id": self.doc_id,
            "text": self.text,
            "topic": self.topic,
            "source": self.source,
            "doc_type": self.doc_type,
            "tags": self.tags,
        }


@dataclass
class RetrievedDoc:
    """A document returned by the retriever with a relevance score."""
    document: GrammarDocument
    score: float
    method: str = "lexical"   # "lexical" | "semantic" | "hybrid"


# ─────────────────────────────────────────────────────────────────────────────
# Document Loader
# ─────────────────────────────────────────────────────────────────────────────

class GrammarDocumentLoader:
    """
    Loads grammar documents from:
      - grammar_dataset_corrected.json   (primary OCR-cleaned corpus, 334 entries)
      - shondhi_rules_data.json          (Sandhi rules)
      - shomas_rules.json                (Samas/compound word rules)
      - grammar_lessons_corrected.json   (lesson data)
      - data_adjectives.json             (adjective examples)
      - data_bangla_basic.json           (basic vocabulary)
      - data_bangla_conversational.json  (conversational phrases)
    """

    # Map JSON topics (instructions) → canonical grammar topic labels
    TOPIC_MAP: dict[str, str] = {
        "বাংলা ভাষা কী": "ভাষা পরিচয়",
        "ধ্বনির শ্রেণি": "ধ্বনিতত্ত্ব",
        "ব্যাকরণের বিভিন্ন শাখা": "ব্যাকরণ পরিচয়",
        "শব্দের শ্রেণি": "শব্দ ও পদ",
        "বিভক্তি": "বিভক্তি ও কারক",
        "বিশেষ্য পদ": "বিশেষ্য",
        "সন্ধি": "সন্ধি",
        "বর্ণমালা": "ধ্বনি ও বর্ণ",
        "সর্বনাম পদ": "সর্বনাম",
        "বিশেষণ পদ": "বিশেষণ",
        "ক্রিয়া পদ": "ক্রিয়া",
        "বাক্যের গঠন": "বাক্য",
        "কারক": "বিভক্তি ও কারক",
        "বিপরীত শব্দ": "শব্দভাণ্ডার",
        "বাংলা ভাষার বিভিন্ন রীতি": "ভাষার রীতি",
        "অনুচ্ছেদের মূল": "সাধারণ",
        "পরিচ্ছেদের মূল": "সাধারণ",
    }

    def __init__(
        self,
        seed_dir: str | Path,
        grammar_json_path: Optional[str | Path] = None,
    ):
        self.seed_dir = Path(seed_dir)
        self.grammar_json_path = Path(grammar_json_path) if grammar_json_path else None
        self._docs: list[GrammarDocument] = []

    def load(self) -> list[GrammarDocument]:
        if self._docs:
            return self._docs

        docs: list[GrammarDocument] = []

        # 1. Primary grammar corpus (OCR-cleaned, 334 entries)
        if self.grammar_json_path and self.grammar_json_path.exists():
            docs.extend(self._load_grammar_corpus(self.grammar_json_path))
            logger.info("[RAG] Loaded %d docs from grammar corpus", len(docs))

        prev = len(docs)

        # 2. Seed files
        seed_loaders = [
            ("shondhi_rules_data.json",         self._load_sandhi_rules),
            ("shomas_rules.json",               self._load_samas_rules),
            ("grammar_lessons_corrected.json",  self._load_grammar_lessons),
            ("data_adjectives.json",            self._load_flat_json),
            ("data_bangla_basic.json",          self._load_flat_json),
            ("data_bangla_conversational.json", self._load_flat_json),
        ]

        for filename, loader_fn in seed_loaders:
            path = self.seed_dir / filename
            if path.exists():
                try:
                    new_docs = loader_fn(path)
                    docs.extend(new_docs)
                    logger.info("[RAG] +%d docs from %s", len(new_docs), filename)
                except Exception as exc:
                    logger.warning("[RAG] Failed to load %s: %s", filename, exc)

        logger.info("[RAG] Total documents loaded: %d", len(docs))
        self._docs = docs
        return docs

    # ── Loaders ──────────────────────────────────────────────────────────────

    def _load_grammar_corpus(self, path: Path) -> list[GrammarDocument]:
        """Load from grammar_dataset_corrected.json (instruction/input/output format)."""
        docs: list[GrammarDocument] = []
        with path.open("r", encoding="utf-8") as f:
            entries = json.load(f)

        for i, entry in enumerate(entries):
            instruction = entry.get("instruction", "").strip()
            output = entry.get("output", "").strip()
            if not output:
                continue

            topic = self._resolve_topic(instruction)
            doc_type = "mcq" if self._looks_like_mcq(output) else "explanation"

            # Split long outputs into chunks (max ~800 chars) to improve retrieval
            chunks = self._chunk_text(output, max_chars=800)
            for j, chunk in enumerate(chunks):
                docs.append(GrammarDocument(
                    doc_id=f"corpus_{i}_{j}",
                    text=f"{instruction}\n{chunk}",
                    topic=topic,
                    source="grammar_corpus",
                    doc_type=doc_type,
                    tags=[topic, doc_type],
                ))

        return docs

    def _load_sandhi_rules(self, path: Path) -> list[GrammarDocument]:
        """Load Sandhi rules from shondhi_rules_data.json."""
        docs: list[GrammarDocument] = []
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)

        def walk(node: Any, trail: list[str]):
            if isinstance(node, dict):
                parts = [f"{k}: {v}" for k, v in node.items() if not isinstance(v, (dict, list))]
                text = " | ".join(trail + parts)
                if len(text) > 30:
                    docs.append(GrammarDocument(
                        doc_id=f"sandhi_{len(docs)}",
                        text=text,
                        topic="সন্ধি",
                        source="shondhi_rules_data.json",
                        doc_type="rule",
                        tags=["সন্ধি", "নিয়ম"],
                    ))
                for k, v in node.items():
                    if isinstance(v, (dict, list)):
                        walk(v, trail + [str(k)])
            elif isinstance(node, list):
                for item in node:
                    walk(item, trail)

        walk(data, ["সন্ধি নিয়ম"])
        return docs

    def _load_samas_rules(self, path: Path) -> list[GrammarDocument]:
        """Load Samas/compound-word rules from shomas_rules.json."""
        docs: list[GrammarDocument] = []
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)

        def walk(node: Any, trail: list[str]):
            if isinstance(node, dict):
                parts = [f"{k}: {v}" for k, v in node.items() if not isinstance(v, (dict, list))]
                text = " | ".join(trail + parts)
                if len(text) > 30:
                    docs.append(GrammarDocument(
                        doc_id=f"samas_{len(docs)}",
                        text=text,
                        topic="সমাস",
                        source="shomas_rules.json",
                        doc_type="rule",
                        tags=["সমাস", "নিয়ম"],
                    ))
                for k, v in node.items():
                    if isinstance(v, (dict, list)):
                        walk(v, trail + [str(k)])
            elif isinstance(node, list):
                for item in node:
                    walk(item, trail)

        walk(data, ["সমাস নিয়ম"])
        return docs

    def _load_grammar_lessons(self, path: Path) -> list[GrammarDocument]:
        """Load from grammar_lessons_corrected.json."""
        docs: list[GrammarDocument] = []
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)

        lessons = data if isinstance(data, list) else data.get("lessons", [])
        for lesson in lessons:
            title = lesson.get("title", lesson.get("name", ""))
            content = lesson.get("content", lesson.get("explanation", lesson.get("text", "")))
            if not content:
                # Try flattening dict
                content = json.dumps(lesson, ensure_ascii=False)
            topic = self._resolve_topic(title)
            for j, chunk in enumerate(self._chunk_text(str(content), max_chars=700)):
                docs.append(GrammarDocument(
                    doc_id=f"lesson_{len(docs)}_{j}",
                    text=f"{title}\n{chunk}" if title else chunk,
                    topic=topic,
                    source="grammar_lessons_corrected.json",
                    doc_type="explanation",
                    tags=[topic, "পাঠ"],
                ))
        return docs

    def _load_flat_json(self, path: Path) -> list[GrammarDocument]:
        """Generic flat JSON loader for simple word/phrase lists."""
        docs: list[GrammarDocument] = []
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)

        items = data if isinstance(data, list) else []
        for i, item in enumerate(items):
            if isinstance(item, dict):
                text = " | ".join(f"{k}: {v}" for k, v in item.items() if isinstance(v, str))
            else:
                text = str(item)
            if len(text) < 10:
                continue
            docs.append(GrammarDocument(
                doc_id=f"{path.stem}_{i}",
                text=text,
                topic="শব্দভাণ্ডার",
                source=path.name,
                doc_type="example",
                tags=["শব্দ", "উদাহরণ"],
            ))
        return docs

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _resolve_topic(self, text: str) -> str:
        for key, topic in self.TOPIC_MAP.items():
            if key in text:
                return topic
        return "সাধারণ"

    @staticmethod
    def _looks_like_mcq(text: str) -> bool:
        return any(marker in text for marker in ["ক.", "খ.", "গ.", "ঘ."])

    @staticmethod
    def _chunk_text(text: str, max_chars: int = 800) -> list[str]:
        """Split text into chunks at sentence/paragraph boundaries."""
        if len(text) <= max_chars:
            return [text]

        # Try to split on Bengali sentence endings or newlines
        separators = ["\n\n", "।\n", "।", "\n"]
        for sep in separators:
            parts = text.split(sep)
            if len(parts) > 1:
                chunks, current = [], ""
                for part in parts:
                    if len(current) + len(part) + len(sep) <= max_chars:
                        current += (sep if current else "") + part
                    else:
                        if current:
                            chunks.append(current.strip())
                        current = part
                if current:
                    chunks.append(current.strip())
                return [c for c in chunks if len(c) > 20]

        # Hard cut
        return [text[i:i + max_chars] for i in range(0, len(text), max_chars)]


# ─────────────────────────────────────────────────────────────────────────────
# Lexical Index (BM25-inspired, no dependencies)
# ─────────────────────────────────────────────────────────────────────────────

class LexicalIndex:
    """
    BM25-inspired lexical search over Bengali text.
    Handles both Bengali Unicode and ASCII terms.
    """

    def __init__(self, k1: float = 1.5, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self._docs: list[GrammarDocument] = []
        self._tokenized: list[list[str]] = []
        self._df: dict[str, int] = {}      # document frequency
        self._avgdl: float = 0.0

    def build(self, docs: list[GrammarDocument]) -> None:
        self._docs = docs
        self._tokenized = [self._tokenize(d.text + " " + d.topic) for d in docs]
        self._df = {}
        total_len = 0
        for tokens in self._tokenized:
            total_len += len(tokens)
            seen = set(tokens)
            for t in seen:
                self._df[t] = self._df.get(t, 0) + 1
        self._avgdl = total_len / max(len(docs), 1)

    def search(self, query: str, top_k: int = 5) -> list[RetrievedDoc]:
        if not self._docs:
            return []

        q_tokens = self._tokenize(query)
        n = len(self._docs)
        scores: list[float] = []

        for i, tokens in enumerate(self._tokenized):
            score = 0.0
            dl = len(tokens)
            tf_map: dict[str, int] = {}
            for t in tokens:
                tf_map[t] = tf_map.get(t, 0) + 1

            for qt in q_tokens:
                tf = tf_map.get(qt, 0)
                df = self._df.get(qt, 0)
                if df == 0:
                    continue
                idf = math.log((n - df + 0.5) / (df + 0.5) + 1)
                tf_norm = (tf * (self.k1 + 1)) / (
                    tf + self.k1 * (1 - self.b + self.b * dl / self._avgdl)
                )
                score += idf * tf_norm

            scores.append(score)

        # Add topic-match boost
        q_lower = query.lower()
        for i, doc in enumerate(self._docs):
            if doc.topic in query or any(tag in query for tag in doc.tags):
                scores[i] += 2.0
            # substring bonus
            if q_lower in doc.text.lower():
                scores[i] += 1.5

        ranked = sorted(range(n), key=lambda i: scores[i], reverse=True)
        results = []
        for idx in ranked[:top_k]:
            if scores[idx] > 0:
                results.append(RetrievedDoc(
                    document=self._docs[idx],
                    score=scores[idx],
                    method="lexical",
                ))
        return results

    @staticmethod
    def _tokenize(text: str) -> list[str]:
        """Tokenize Bengali + ASCII text into terms."""
        normalized = re.sub(r"[।,:;!?।\-\n\r]", " ", text)
        return [t.strip().lower() for t in normalized.split() if len(t.strip()) > 1]


# ─────────────────────────────────────────────────────────────────────────────
# BanglaBERT Semantic Index (optional)
# ─────────────────────────────────────────────────────────────────────────────

class BanglaBERTIndex:
    """
    Semantic similarity search using BanglaBERT embeddings.
    Falls back silently if torch/transformers are unavailable.
    """

    def __init__(self, model_path: str = "csebuetnlp/banglabert"):
        self.model_path = model_path
        self._tokenizer = None
        self._model = None
        self._embeddings = None   # shape: (N, hidden)
        self._docs: list[GrammarDocument] = []
        self._lock = threading.Lock()
        self._error: Optional[str] = None

    @property
    def available(self) -> bool:
        return _TORCH_AVAILABLE and self._error is None

    def load_model(self) -> bool:
        if not _TORCH_AVAILABLE:
            self._error = "torch/transformers not installed"
            return False
        if self._model is not None:
            return True
        with self._lock:
            if self._model is not None:
                return True
            try:
                local_only = os.path.isdir(self.model_path)
                logger.info("[RAG] Loading BanglaBERT from %s", self.model_path)
                self._tokenizer = AutoTokenizer.from_pretrained(
                    self.model_path, use_fast=True, local_files_only=local_only
                )
                self._model = AutoModel.from_pretrained(
                    self.model_path, local_files_only=local_only
                )
                self._model.eval()
                logger.info("[RAG] BanglaBERT ready")
                return True
            except Exception as exc:
                self._error = str(exc)
                logger.warning("[RAG] BanglaBERT load failed: %s", exc)
                return False

    def build(self, docs: list[GrammarDocument]) -> bool:
        """Pre-compute embeddings for all documents."""
        if not self.load_model():
            return False
        self._docs = docs
        try:
            texts = [d.text[:512] for d in docs]
            self._embeddings = self._encode_batch(texts, batch_size=32)
            logger.info("[RAG] BanglaBERT embeddings built: shape=%s", self._embeddings.shape)
            return True
        except Exception as exc:
            self._error = str(exc)
            logger.warning("[RAG] BanglaBERT embedding failed: %s", exc)
            return False

    def search(self, query: str, top_k: int = 5) -> list[RetrievedDoc]:
        if self._embeddings is None or not self._docs:
            return []
        try:
            q_emb = self._encode_batch([query[:512]], batch_size=1)[0]
            sims = torch.matmul(self._embeddings, q_emb)
            top = torch.topk(sims, k=min(top_k, len(self._docs)))
            results = []
            for score, idx in zip(top.values.tolist(), top.indices.tolist()):
                results.append(RetrievedDoc(
                    document=self._docs[idx],
                    score=float(score),
                    method="semantic",
                ))
            return results
        except Exception as exc:
            logger.warning("[RAG] BanglaBERT search failed: %s", exc)
            return []

    def _encode_batch(self, texts: list[str], batch_size: int = 16):
        """Encode texts and return mean-pooled normalized embeddings."""
        all_embeddings = []
        for i in range(0, len(texts), batch_size):
            batch = texts[i: i + batch_size]
            inputs = self._tokenizer(
                batch, return_tensors="pt", truncation=True,
                padding=True, max_length=256,
            )
            with torch.no_grad():
                outputs = self._model(**inputs)
                mask = inputs["attention_mask"].unsqueeze(-1).float()
                emb = (outputs.last_hidden_state * mask).sum(1) / mask.sum(1).clamp(min=1e-9)
                emb = torch.nn.functional.normalize(emb, p=2, dim=1)
                all_embeddings.append(emb)
        return torch.cat(all_embeddings, dim=0)


# ─────────────────────────────────────────────────────────────────────────────
# RAG Retriever
# ─────────────────────────────────────────────────────────────────────────────

class RAGRetriever:
    """
    Main retriever: combines lexical (always) + semantic (optional).
    Thread-safe, lazy-loading.
    """

    def __init__(
        self,
        seed_dir: str | Path = "seed",
        grammar_json_path: Optional[str | Path] = None,
        banglabert_model_path: str = "csebuetnlp/banglabert",
        use_semantic: bool = False,     # off by default — set True to enable BanglaBERT
    ):
        self.loader = GrammarDocumentLoader(
            seed_dir=seed_dir,
            grammar_json_path=grammar_json_path,
        )
        self.lexical = LexicalIndex()
        self.semantic = BanglaBERTIndex(banglabert_model_path) if use_semantic else None
        self._loaded = False
        self._lock = threading.Lock()

    def load(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            docs = self.loader.load()
            self.lexical.build(docs)
            if self.semantic:
                ok = self.semantic.build(docs)
                if not ok:
                    logger.warning("[RAG] Falling back to lexical-only mode")
                    self.semantic = None
            self._loaded = True
            logger.info("[RAG] RAGRetriever ready, %d docs indexed", len(docs))

    def search(self, query: str, top_k: int = 5) -> list[RetrievedDoc]:
        """Retrieve the most relevant grammar documents for a query."""
        if not self._loaded:
            self.load()

        if self.semantic:
            # Hybrid: merge lexical + semantic results
            lex_results = self.lexical.search(query, top_k=top_k * 2)
            sem_results = self.semantic.search(query, top_k=top_k * 2)
            return self._merge(lex_results, sem_results, top_k=top_k)
        else:
            return self.lexical.search(query, top_k=top_k)

    def search_by_topic(self, topic: str, top_k: int = 10) -> list[RetrievedDoc]:
        """Retrieve documents for a specific grammar topic (for lesson loading)."""
        if not self._loaded:
            self.load()
        all_docs = self.loader._docs
        topic_docs = [d for d in all_docs if d.topic == topic or topic in d.tags]
        return [
            RetrievedDoc(document=d, score=1.0, method="topic_filter")
            for d in topic_docs[:top_k]
        ]

    @staticmethod
    def _merge(
        lexical: list[RetrievedDoc],
        semantic: list[RetrievedDoc],
        top_k: int,
        lex_weight: float = 0.4,
        sem_weight: float = 0.6,
    ) -> list[RetrievedDoc]:
        """Reciprocal Rank Fusion with configurable weights."""
        scores: dict[str, float] = {}
        doc_map: dict[str, RetrievedDoc] = {}

        for rank, result in enumerate(lexical):
            did = result.document.doc_id
            scores[did] = scores.get(did, 0.0) + lex_weight / (rank + 60)
            doc_map[did] = result

        for rank, result in enumerate(semantic):
            did = result.document.doc_id
            scores[did] = scores.get(did, 0.0) + sem_weight / (rank + 60)
            if did not in doc_map:
                doc_map[did] = result

        ranked = sorted(scores.keys(), key=lambda d: scores[d], reverse=True)
        results = []
        for did in ranked[:top_k]:
            r = doc_map[did]
            results.append(RetrievedDoc(
                document=r.document,
                score=scores[did],
                method="hybrid",
            ))
        return results

    @property
    def doc_count(self) -> int:
        return len(self.loader._docs)

    @property
    def topics(self) -> list[str]:
        if not self._loaded:
            return []
        seen = {}
        for d in self.loader._docs:
            seen[d.topic] = seen.get(d.topic, 0) + 1
        return sorted(seen, key=lambda t: seen[t], reverse=True)


# ─────────────────────────────────────────────────────────────────────────────
# Context Builder — formats retrieved docs for Gemini
# ─────────────────────────────────────────────────────────────────────────────

class ContextBuilder:
    """
    Formats retrieved documents into a structured context block
    ready to be injected into a Gemini prompt.
    """

    SYSTEM_PROMPT = (
        "তুমি একজন বিশেষজ্ঞ বাংলা ভাষা শিক্ষক এবং ব্যাকরণ বিশেষজ্ঞ। "
        "তোমার কাজ হলো শিক্ষার্থীদের বাংলা ব্যাকরণ শেখাতে সাহায্য করা। "
        "প্রদত্ত প্রসঙ্গ থেকে সঠিক তথ্য ব্যবহার করে উত্তর দাও। "
        "উত্তর সহজ, স্পষ্ট ও উদাহরণসহ দাও। "
        "যদি প্রসঙ্গে পর্যাপ্ত তথ্য না থাকে, তোমার নিজের জ্ঞান থেকে সাহায্য করো "
        "কিন্তু স্পষ্ট করে বলো যে এটি তোমার সাধারণ জ্ঞান থেকে।"
    )

    @classmethod
    def build_prompt(
        cls,
        query: str,
        retrieved: list[RetrievedDoc],
        conversation_history: Optional[list[dict]] = None,
        mode: str = "tutor",   # "tutor" | "quiz_explain" | "lesson"
    ) -> str:
        """Build a complete Gemini-ready prompt."""
        context_block = cls._format_context(retrieved)
        history_block = cls._format_history(conversation_history or [])

        if mode == "quiz_explain":
            instruction = (
                "একটি ভুল উত্তর দেওয়া হয়েছে। সঠিক উত্তর ব্যাখ্যা করো এবং "
                "কেন ভুল হলো তা সহজভাবে বুঝিয়ে দাও। ৩-৪ বাক্যে উত্তর দাও।"
            )
        elif mode == "lesson":
            instruction = (
                "নিচের বিষয়বস্তু পড়ে একটি সংক্ষিপ্ত, সহজবোধ্য পাঠ তৈরি করো। "
                "উদাহরণ সহ ব্যাখ্যা করো এবং মূল নিয়মগুলো বুলেট পয়েন্টে দাও।"
            )
        else:  # tutor
            instruction = (
                "শিক্ষার্থীর প্রশ্নের উত্তর দাও। সহজ ভাষায়, উদাহরণসহ ব্যাখ্যা করো। "
                "যদি শিক্ষার্থী ভুল করে থাকে, ধৈর্যসহকারে সংশোধন করো। "
                "৩-৬ বাক্যে উত্তর দাও।"
            )

        return (
            f"{cls.SYSTEM_PROMPT}\n\n"
            f"### নির্দেশনা\n{instruction}\n\n"
            f"### কথোপকথনের ইতিহাস\n{history_block}\n\n"
            f"### প্রাসঙ্গিক ব্যাকরণ তথ্য\n{context_block}\n\n"
            f"### শিক্ষার্থীর প্রশ্ন\n{query}\n\n"
            "### উত্তর"
        )

    @classmethod
    def build_exercise_prompt(
        cls,
        topic: str,
        exercise_type: str,
        difficulty: str = "medium",
        context_docs: Optional[list[RetrievedDoc]] = None,
    ) -> str:
        """Build a prompt for Gemini to generate a new exercise."""
        context_block = cls._format_context(context_docs or [])

        type_instructions = {
            "mcq": (
                "একটি বহুনির্বাচনী প্রশ্ন (MCQ) তৈরি করো। "
                "প্রশ্নটি বাংলায় লিখবে। চারটি বিকল্প দেবে (ক, খ, গ, ঘ)। "
                "সঠিক উত্তর নির্দেশ করো এবং সংক্ষিপ্ত ব্যাখ্যা দাও।"
            ),
            "fill_blank": (
                "একটি শূন্যস্থান পূরণের প্রশ্ন তৈরি করো। "
                "বাক্যে একটি গুরুত্বপূর্ণ শব্দ বা ব্যাকরণিক রূপ বাদ দিয়ে ___ দিয়ে চিহ্নিত করো। "
                "সঠিক উত্তর এবং ব্যাখ্যা দাও।"
            ),
            "error_correction": (
                "একটি ভুল বাক্য তৈরি করো যাতে ব্যাকরণগত ভুল আছে। "
                "শিক্ষার্থীকে ভুল খুঁজে সংশোধন করতে বলো। "
                "সঠিক বাক্য এবং ব্যাখ্যা দাও।"
            ),
            "translation": (
                "একটি অনুবাদ প্রশ্ন তৈরি করো। "
                "ইংরেজি থেকে বাংলায় বা বাংলা থেকে ইংরেজিতে অনুবাদ করতে বলো। "
                "সঠিক অনুবাদ এবং ব্যাকরণিক ব্যাখ্যা দাও।"
            ),
            "sentence_construction": (
                "প্রদত্ত শব্দগুলো দিয়ে সঠিক বাক্য গঠন করার প্রশ্ন তৈরি করো। "
                "৪-৬টি শব্দ এলোমেলো ক্রমে দাও। সঠিক বাক্য এবং ব্যাখ্যা দাও।"
            ),
        }

        difficulty_note = {
            "easy": "সহজ স্তর: মৌলিক ধারণা পরীক্ষা করো।",
            "medium": "মাঝারি স্তর: ধারণার প্রয়োগ পরীক্ষা করো।",
            "hard": "কঠিন স্তর: জটিল নিয়ম ও ব্যতিক্রম পরীক্ষা করো।",
        }

        instr = type_instructions.get(exercise_type, type_instructions["mcq"])
        diff_note = difficulty_note.get(difficulty, difficulty_note["medium"])

        return (
            f"তুমি একজন বাংলা ব্যাকরণ শিক্ষক। বিষয়: **{topic}**\n\n"
            f"### প্রাসঙ্গিক তথ্য\n{context_block}\n\n"
            f"### নির্দেশনা\n{instr}\n"
            f"কঠিনতা: {diff_note}\n\n"
            "### আউটপুট ফরম্যাট (JSON)\n"
            "নিচের JSON ফরম্যাটে উত্তর দাও:\n"
            "{\n"
            f'  "type": "{exercise_type}",\n'
            f'  "topic": "{topic}",\n'
            '  "question": "প্রশ্নটি এখানে",\n'
            '  "options": ["ক. ...", "খ. ...", "গ. ...", "ঘ. ..."],\n'
            '  "correct_answer": "সঠিক উত্তর",\n'
            '  "explanation": "ব্যাখ্যা এখানে",\n'
            '  "difficulty": "' + difficulty + '"\n'
            "}"
        )

    @staticmethod
    def _format_context(docs: list[RetrievedDoc]) -> str:
        if not docs:
            return "কোনো প্রাসঙ্গিক তথ্য পাওয়া যায়নি। নিজের জ্ঞান থেকে উত্তর দাও।"
        blocks = []
        for i, r in enumerate(docs, 1):
            d = r.document
            blocks.append(
                f"[তথ্য {i}] বিষয়: {d.topic} | উৎস: {d.source}\n{d.text[:600]}"
            )
        return "\n\n".join(blocks)

    @staticmethod
    def _format_history(history: list[dict]) -> str:
        if not history:
            return "নতুন কথোপকথন।"
        lines = []
        for msg in history[-6:]:   # last 3 turns
            role = "শিক্ষার্থী" if msg.get("role") == "user" else "শিক্ষক"
            content = str(msg.get("content", "")).strip()
            if content:
                lines.append(f"{role}: {content}")
        return "\n".join(lines)


# ─────────────────────────────────────────────────────────────────────────────
# Flask integration helper
# ─────────────────────────────────────────────────────────────────────────────

_retriever_instance: Optional[RAGRetriever] = None
_retriever_lock = threading.Lock()


def get_retriever(app=None) -> RAGRetriever:
    """
    Get or create the singleton RAGRetriever.
    Call this from Flask app context or standalone.

    Example (Flask):
        from rag import get_retriever
        retriever = get_retriever(current_app._get_current_object())
        docs = retriever.search("সন্ধি কী?")
    """
    global _retriever_instance
    if _retriever_instance is not None:
        return _retriever_instance

    with _retriever_lock:
        if _retriever_instance is not None:
            return _retriever_instance

        if app is not None:
            _default_grammar_json = str(
                Path(__file__).resolve().parent.parent.parent
                / "Bangla_Grammar_dataset"
                / "grammar_dataset_corrected.json"
            )
            seed_dir = app.config.get(
                "SEED_DIR", str(Path(__file__).resolve().parent / "seed")
            )
            grammar_json = app.config.get("GRAMMAR_JSON_PATH", _default_grammar_json)
            use_semantic = str(app.config.get("AI_CHAT_USE_EMBEDDINGS", "false")).lower() in {"1", "true", "yes"}
            banglabert_path = app.config.get("BANGLABERT_MODEL_PATH", "csebuetnlp/banglabert")
        else:
            seed_dir = os.environ.get("SEED_DIR", "seed")
            grammar_json = os.environ.get("GRAMMAR_JSON_PATH", "")
            use_semantic = os.environ.get("AI_CHAT_USE_EMBEDDINGS", "false").lower() in {"1", "true"}
            banglabert_path = os.environ.get("BANGLABERT_MODEL_PATH", "csebuetnlp/banglabert")

        _retriever_instance = RAGRetriever(
            seed_dir=seed_dir,
            grammar_json_path=grammar_json or None,
            banglabert_model_path=banglabert_path,
            use_semantic=use_semantic,
        )

        try:
            _retriever_instance.load()
        except Exception as exc:
            logger.warning("[RAG] Lazy load deferred: %s", exc)

    return _retriever_instance


# ─────────────────────────────────────────────────────────────────────────────
# Quick sanity test (run: python rag.py)
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import sys

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    seed_dir = sys.argv[1] if len(sys.argv) > 1 else "seed"
    grammar_json = sys.argv[2] if len(sys.argv) > 2 else None

    retriever = RAGRetriever(
        seed_dir=seed_dir,
        grammar_json_path=grammar_json,
        use_semantic=False,
    )
    retriever.load()

    print(f"\n✅ Loaded {retriever.doc_count} documents")
    print(f"📚 Topics: {', '.join(retriever.topics[:10])}")

    test_queries = [
        "সন্ধি কী? উদাহরণ দাও।",
        "বিশেষ্য পদ কাকে বলে?",
        "বাংলা ভাষার রীতি কয়টি?",
        "ক্রিয়ার প্রকারভেদ",
    ]

    for q in test_queries:
        print(f"\n🔍 Query: {q}")
        results = retriever.search(q, top_k=3)
        for i, r in enumerate(results, 1):
            print(f"  {i}. [{r.document.topic}] score={r.score:.2f} — {r.document.text[:80]}...")
