import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import apiClient from '@/lib/apiClient';
import {
  Check, X, Edit, Sparkles, Clock, FileText, AlertCircle,
  Loader2, RefreshCw, Plus, List, ChevronRight, PenLine, CheckCircle2,
} from 'lucide-react';

interface PendingItem {
  id: number;
  item_type: string;
  question: string;
  payload: any;
  level: number;
  topic_id: number;
  lesson_id: number | null;
  difficulty: string;
  duplicate_of: number | null;
  validation_notes: string[];
  generation_batch_id: number | null;
  created_at: string;
  source: string;
  batch: {
    batch_id: number;
    requested_by: number;
    track_id: number | null;
    unit_id: number | null;
    model: string;
    prompt: string;
    target_level: number;
    target_count: number;
    status: string;
    counts: any;
  } | null;
}

interface GenerationBatch {
  id: number;
  requested_by: {
    id: number;
    name: string;
    email: string;
  };
  track_id: number | null;
  unit_id: number | null;
  topic_id: number | null;
  item_type: string;
  target_level: number;
  target_count: number;
  model: string;
  prompt: string;
  raw_response: string;
  status: string;
  counts: any;
  created_at: string;
  completed_at: string | null;
}

interface LessonOption {
  id: number;
  title: string;
  level: number;
  topic_id: number;
}

// Shape returned by GET /api/admin/practice-items (routes/admin_practice.py)
interface BrowserItem {
  id: number;
  item_type: string;
  topic_id: number | null;
  lesson_id: number | null;
  level: number;
  question: string;
  payload: any;
  source: string;
  status: string;
  difficulty: string | null;
  review_notes: string | null;
  created_at: string;
  published_at: string | null;
}

const ITEM_TYPES = ['mcq', 'fill', 'tf', 'error', 'tapword'] as const;
type ItemType = typeof ITEM_TYPES[number];

const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  mcq: 'MCQ (বহুনির্বাচনী)',
  fill: 'শূন্যস্থান পূরণ',
  tf: 'সত্য/মিথ্যা',
  error: 'ভুল সংশোধন',
  tapword: 'শব্দ নির্বাচন',
};

const BENGALI_RE = /[ঀ-৿]/;

export default function AdminReview() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'queue' | 'generate' | 'batches' | 'author' | 'items'>('queue');
  const [queue, setQueue] = useState<PendingItem[]>([]);
  const [batches, setBatches] = useState<GenerationBatch[]>([]);
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<PendingItem | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({ question: '', payload: {} });
  const [rejectReason, setRejectReason] = useState('');

  // Generate form state (lesson_id is the preferred target — topic derived server-side)
  const [genForm, setGenForm] = useState({
    lesson_id: null as number | null,
    topic_id: 1,
    item_type: 'mcq',
    level: 2,
    count: 2,
    track_id: null as number | null,
    unit_id: null as number | null,
    model: 'gemini-2.5-flash',
  });
  const [genLoading, setGenLoading] = useState(false);
  const [genResult, setGenResult] = useState<any>(null);

  // Author Item form state (Phase 8)
  const [authorForm, setAuthorForm] = useState({
    lesson_id: 0,
    item_type: 'mcq' as ItemType,
    level: 1,
    difficulty: '',
    question: '',
    opts: ['', '', '', ''],
    correct: '',
    explanation: '',
    answer: '',
    hint: '',
    isTrue: true,
    errorWord: '',
    correctWord: '',
    blanks: '',
  });
  const [authorSubmitting, setAuthorSubmitting] = useState(false);
  const [authorResult, setAuthorResult] = useState<{ ok: boolean; message: string; notes?: string[] } | null>(null);

  // Live validation mirroring lib/pipeline/validator.py.
  const authorErrors = useMemo(() => {
    const errors: string[] = [];
    const f = authorForm;
    if (!f.lesson_id) errors.push('একটি পাঠ নির্বাচন করুন।');
    if (!f.question.trim()) errors.push('প্রশ্ন লিখুন।');
    else if (!BENGALI_RE.test(f.question)) errors.push('প্রশ্নে বাংলা লিপি থাকতে হবে।');
    if (!(f.level >= 1 && f.level <= 5)) errors.push('স্তর ১-৫ এর মধ্যে হতে হবে।');
    if (f.item_type === 'mcq') {
      const opts = f.opts.map(o => o.trim());
      if (opts.some(o => !o)) errors.push('চারটি অপশনই পূরণ করুন।');
      if (!f.correct || !opts.includes(f.correct.trim())) errors.push('সঠিক উত্তরটি অপশনগুলোর একটি হতে হবে।');
      if (!f.explanation.trim()) errors.push('ব্যাখ্যা লিখুন।');
    } else if (f.item_type === 'fill') {
      if (!f.answer.trim()) errors.push('উত্তর লিখুন।');
    } else if (f.item_type === 'tf') {
      if (!f.explanation.trim()) errors.push('ব্যাখ্যা লিখুন।');
    } else if (f.item_type === 'error') {
      if (!f.errorWord.trim() || !f.correctWord.trim()) errors.push('ভুল শব্দ এবং সঠিক শব্দ দুটিই লিখুন।');
      if (!f.explanation.trim()) errors.push('ব্যাখ্যা লিখুন।');
    } else if (f.item_type === 'tapword') {
      if (!f.blanks.trim()) errors.push('অন্তত একটি বিকল্প শব্দ দিন (কমা দিয়ে আলাদা)।');
      if (!f.answer.trim()) errors.push('উত্তর লিখুন।');
    }
    return errors;
  }, [authorForm]);

  const buildAuthorPayload = () => {
    const f = authorForm;
    if (f.item_type === 'mcq') {
      return { opts: f.opts.map(o => o.trim()), correct: f.correct.trim(), explanation: f.explanation.trim() };
    }
    if (f.item_type === 'fill') {
      return { answer: f.answer.trim(), hint: f.hint.trim() || undefined };
    }
    if (f.item_type === 'tf') {
      return { isTrue: f.isTrue, explanation: f.explanation.trim() };
    }
    if (f.item_type === 'error') {
      return { errorWord: f.errorWord.trim(), correctWord: f.correctWord.trim(), explanation: f.explanation.trim() };
    }
    // tapword
    return { blanks: f.blanks.split(',').map(b => b.trim()).filter(Boolean), answer: f.answer.trim() };
  };

  const submitAuthor = async (saveDraft: boolean) => {
    if (authorErrors.length > 0) return;
    setAuthorSubmitting(true);
    setAuthorResult(null);
    try {
      const { data } = await apiClient.post('/api/admin/practice-items', {
        lesson_id: authorForm.lesson_id,
        item_type: authorForm.item_type,
        level: authorForm.level,
        difficulty: authorForm.difficulty || undefined,
        question: authorForm.question.trim(),
        payload: buildAuthorPayload(),
        save_draft: saveDraft,
      });
      const item = data.item;
      setAuthorResult({
        ok: true,
        message: `আইটেম #${item.id} ${item.status === 'published' ? 'প্রকাশিত হয়েছে' : 'খসড়া হিসেবে সংরক্ষিত হয়েছে'} (source: ${item.source})`,
      });
      // Keep lesson/type/level; clear the content fields for the next item.
      setAuthorForm(prev => ({
        ...prev, question: '', opts: ['', '', '', ''], correct: '', explanation: '',
        answer: '', hint: '', errorWord: '', correctWord: '', blanks: '',
      }));
    } catch (err: any) {
      const resp = err?.response?.data;
      setAuthorResult({
        ok: false,
        message: resp?.error === 'validation_failed' ? 'যাচাইকরণ ব্যর্থ হয়েছে:' : (resp?.error || 'সংরক্ষণ ব্যর্থ হয়েছে'),
        notes: resp?.notes,
      });
    } finally {
      setAuthorSubmitting(false);
    }
  };

  const onAuthorLessonChange = (lessonId: number) => {
    const lesson = lessons.find(l => l.id === lessonId);
    setAuthorForm(prev => ({
      ...prev,
      lesson_id: lessonId,
      // Level drives track gating — default from the chosen lesson, keep editable.
      level: lesson ? lesson.level : prev.level,
    }));
  };

  // Item browser state (edit/archive any existing item via PATCH)
  const [itemsList, setItemsList] = useState<BrowserItem[]>([]);
  const [itemsTotal, setItemsTotal] = useState(0);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemsFilters, setItemsFilters] = useState({ status: '', source: '', lesson_id: '', q: '' });
  const [browserEdit, setBrowserEdit] = useState<BrowserItem | null>(null);
  // Payload edited as text and parsed on save — parsing on keystroke breaks typing.
  const [browserForm, setBrowserForm] = useState({ question: '', payloadText: '', level: 1, difficulty: '', status: '' });
  const [browserError, setBrowserError] = useState<{ message: string; notes?: string[] } | null>(null);

  const loadItems = async (filters = itemsFilters) => {
    setItemsLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.source) params.set('source', filters.source);
      if (filters.lesson_id) params.set('lesson_id', filters.lesson_id);
      if (filters.q.trim()) params.set('q', filters.q.trim());
      const { data } = await apiClient.get(`/api/admin/practice-items?${params}`);
      setItemsList(data.items || []);
      setItemsTotal(data.total ?? 0);
    } catch (err) {
      console.error('Failed to load items:', err);
    } finally {
      setItemsLoading(false);
    }
  };

  const openBrowserEdit = (item: BrowserItem) => {
    setBrowserEdit(item);
    setBrowserError(null);
    setBrowserForm({
      question: item.question,
      payloadText: JSON.stringify(item.payload ?? {}, null, 2),
      level: item.level,
      difficulty: item.difficulty || '',
      status: item.status,
    });
  };

  const saveBrowserEdit = async () => {
    if (!browserEdit) return;
    let payload: any;
    try {
      payload = JSON.parse(browserForm.payloadText);
    } catch {
      setBrowserError({ message: 'পেলোড বৈধ JSON নয়।' });
      return;
    }
    setActionLoading(browserEdit.id);
    setBrowserError(null);
    try {
      await apiClient.patch(`/api/admin/practice-items/${browserEdit.id}`, {
        question: browserForm.question,
        payload,
        level: browserForm.level,
        difficulty: browserForm.difficulty || '',
        status: browserForm.status,
        review_notes: 'Edited via admin item browser',
      });
      setBrowserEdit(null);
      await loadItems();
    } catch (err: any) {
      const resp = err?.response?.data;
      setBrowserError({
        message: resp?.error === 'validation_failed' ? 'যাচাইকরণ ব্যর্থ:' : (resp?.error || 'সংরক্ষণ ব্যর্থ হয়েছে'),
        notes: resp?.notes,
      });
    } finally {
      setActionLoading(null);
    }
  };

  const setItemStatus = async (item: BrowserItem, status: 'archived' | 'published') => {
    setActionLoading(item.id);
    try {
      await apiClient.patch(`/api/admin/practice-items/${item.id}`, {
        status,
        review_notes: status === 'archived' ? 'Archived via admin item browser' : 'Republished via admin item browser',
      });
      await loadItems();
    } catch (err) {
      console.error('Failed to change status:', err);
    } finally {
      setActionLoading(null);
    }
  };

  useEffect(() => {
    loadQueue();
    loadLessons();
  }, []);

  // NOTE: this page previously read localStorage 'accessToken', which nothing
  // ever writes — all requests silently failed auth. It now uses the shared
  // apiClient (in-memory token + refresh + Vite proxy) like the rest of the app.
  const loadQueue = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get('/api/admin/review/queue');
      setQueue(data.items || []);
    } catch (err) {
      console.error('Failed to load queue:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadBatches = async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get('/api/admin/generation-batches');
      setBatches(data.batches || []);
    } catch (err) {
      console.error('Failed to load batches:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadLessons = async () => {
    try {
      const { data } = await apiClient.get('/api/lessons');
      const list = Array.isArray(data) ? data : data.lessons || [];
      setLessons(list.map((l: any) => ({ id: l.id, title: l.title, level: l.level, topic_id: l.topic_id })));
    } catch (err) {
      console.error('Failed to load lessons:', err);
    }
  };

  const handleApprove = async (itemId: number) => {
    setActionLoading(itemId);
    try {
      await apiClient.post(`/api/admin/review/${itemId}`, {
        action: 'approve', reason: 'Approved via admin UI',
      });
      await loadQueue();
      setSelectedItem(null);
    } catch (err) {
      console.error('Failed to approve:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (itemId: number) => {
    if (!rejectReason.trim()) {
      alert('প্রত্যাখ্যানের কারণ লিখুন');
      return;
    }
    setActionLoading(itemId);
    try {
      await apiClient.post(`/api/admin/review/${itemId}`, {
        action: 'reject', reason: rejectReason,
      });
      await loadQueue();
      setSelectedItem(null);
      setRejectReason('');
    } catch (err) {
      console.error('Failed to reject:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleEditSave = async (itemId: number) => {
    setActionLoading(itemId);
    try {
      await apiClient.post(`/api/admin/review/${itemId}`, {
        action: 'edit',
        edits: { question: editForm.question, payload: editForm.payload },
        publish: true,
        reason: 'Edited via admin UI',
      });
      await loadQueue();
      setSelectedItem(null);
      setEditMode(false);
    } catch (err) {
      console.error('Failed to edit:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleGenerate = async () => {
    setGenLoading(true);
    setGenResult(null);
    try {
      const body: Record<string, unknown> = { ...genForm };
      if (!body.lesson_id) delete body.lesson_id;
      const { data } = await apiClient.post('/api/generate/practice', body);
      setGenResult(data);
      if (data.status === 'completed') {
        await loadQueue();
      }
    } catch (err: any) {
      console.error('Failed to generate:', err);
      setGenResult(err?.response?.data || { error: 'Generation failed' });
    } finally {
      setGenLoading(false);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('bn-BD');
    } catch {
      return iso;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/admin/dashboard')}
              className="text-slate-400 hover:text-white transition-colors"
            >
              <ChevronRight size={20} className="rotate-180" />
            </button>
            <div>
              <h1 className="font-bold leading-tight">অ্যাডমিন রিভিউ</h1>
              <p className="text-[11px] text-slate-400 leading-tight">AI উৎপন্ন কন্টেন্ট পর্যালোচনা</p>
            </div>
          </div>
          <div className="text-sm text-slate-300">{user?.name}</div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => { setActiveTab('queue'); loadQueue(); }}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'queue'
                ? 'bg-bengal-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            <List size={16} className="inline mr-2" />
            রিভিউ সারি
          </button>
          <button
            onClick={() => setActiveTab('generate')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'generate'
                ? 'bg-bengal-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Plus size={16} className="inline mr-2" />
            অনুশীলন তৈরি করুন
          </button>
          <button
            onClick={() => { setActiveTab('batches'); loadBatches(); }}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'batches'
                ? 'bg-bengal-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            <RefreshCw size={16} className="inline mr-2" />
            ব্যাচ অডিট
          </button>
          <button
            onClick={() => setActiveTab('author')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'author'
                ? 'bg-bengal-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            <PenLine size={16} className="inline mr-2" />
            আইটেম তৈরি করুন
          </button>
          <button
            onClick={() => { setActiveTab('items'); loadItems(); }}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'items'
                ? 'bg-bengal-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            <FileText size={16} className="inline mr-2" />
            আইটেম তালিকা
          </button>
        </div>

        {/* Queue Tab */}
        {activeTab === 'queue' && (
          <div className="space-y-6">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="animate-spin text-gray-400" size={32} />
              </div>
            ) : queue.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
                <FileText size={48} className="mx-auto text-gray-300 mb-4" />
                <p className="text-gray-500">কোনো মুলতুবি আইটেম নেই</p>
              </div>
            ) : (
              <div className="space-y-4">
                {queue.map(item => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 hover:border-bengal-200 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-xs font-medium">
                            {item.item_type}
                          </span>
                          <span className="px-2 py-0.5 bg-purple-50 text-purple-600 rounded text-xs font-medium">
                            স্তর {item.level}
                          </span>
                          {item.duplicate_of && (
                            <span className="px-2 py-0.5 bg-orange-50 text-orange-600 rounded text-xs font-medium">
                              <AlertCircle size={12} className="inline mr-1" />
                              নকল
                            </span>
                          )}
                        </div>
                        <p className="text-lg font-medium text-gray-900 mb-3">{item.question}</p>
                        {item.payload && (
                          <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-600 mb-3">
                            <pre className="whitespace-pre-wrap font-sans">{JSON.stringify(item.payload, null, 2)}</pre>
                          </div>
                        )}
                        {item.validation_notes && item.validation_notes.length > 0 && (
                          <div className="flex items-start gap-2 text-sm text-orange-600 mb-3">
                            <AlertCircle size={16} className="shrink-0 mt-0.5" />
                            <ul className="list-disc list-inside">
                              {item.validation_notes.map((note, i) => (
                                <li key={i}>{note}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div className="flex items-center gap-4 text-xs text-gray-400">
                          <span><Clock size={12} className="inline mr-1" />{formatDate(item.created_at)}</span>
                          <span>ব্যাচ #{item.generation_batch_id}</span>
                        </div>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button
                          onClick={() => handleApprove(item.id)}
                          disabled={actionLoading === item.id}
                          className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition-colors disabled:opacity-50"
                          title="অনুমোদন করুন"
                        >
                          {actionLoading === item.id ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                        </button>
                        <button
                          onClick={() => {
                            setSelectedItem(item);
                            setEditForm({ question: item.question, payload: item.payload });
                            setEditMode(true);
                          }}
                          className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
                          title="সম্পাদনা করুন"
                        >
                          <Edit size={18} />
                        </button>
                        <button
                          onClick={() => {
                            setSelectedItem(item);
                            setEditMode(false);
                          }}
                          className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                          title="প্রত্যাখ্যান করুন"
                        >
                          <X size={18} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Generate Tab */}
        {activeTab === 'generate' && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="font-bold text-gray-900 mb-6 flex items-center gap-2">
              <Sparkles size={20} className="text-bengal-600" />
              AI দিয়ে অনুশীলন তৈরি করুন
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">লক্ষ্য পাঠ (টপিক স্বয়ংক্রিয়)</label>
                <select
                  value={genForm.lesson_id ?? ''}
                  onChange={e => {
                    const lessonId = e.target.value ? parseInt(e.target.value) : null;
                    const lesson = lessons.find(l => l.id === lessonId);
                    setGenForm({
                      ...genForm,
                      lesson_id: lessonId,
                      level: lesson ? lesson.level : genForm.level,
                    });
                  }}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                >
                  <option value="">— টপিক ID ব্যবহার করুন —</option>
                  {lessons.map(l => (
                    <option key={l.id} value={l.id}>#{l.id} · {l.title} (স্তর {l.level})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">টপিক ID (পাঠ নির্বাচিত হলে উপেক্ষিত)</label>
                <input
                  type="number"
                  value={genForm.topic_id}
                  disabled={!!genForm.lesson_id}
                  onChange={e => setGenForm({ ...genForm, topic_id: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg disabled:bg-gray-50 disabled:text-gray-400"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">আইটেম ধরন</label>
                <select
                  value={genForm.item_type}
                  onChange={e => setGenForm({ ...genForm, item_type: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                >
                  {ITEM_TYPES.map(t => (
                    <option key={t} value={t}>{ITEM_TYPE_LABELS[t]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">স্তর (১-৫)</label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={genForm.level}
                  onChange={e => setGenForm({ ...genForm, level: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">সংখ্যা</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={genForm.count}
                  onChange={e => setGenForm({ ...genForm, count: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                />
              </div>
            </div>
            <button
              onClick={handleGenerate}
              disabled={genLoading}
              className="w-full bg-bengal-600 text-white py-3 rounded-lg font-medium hover:bg-bengal-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {genLoading ? <Loader2 className="animate-spin" /> : <Sparkles size={18} />}
              তৈরি করুন
            </button>
            {genResult && (
              <div className={`mt-4 p-4 rounded-lg ${genResult.status === 'completed' ? 'bg-green-50 text-green-800' : genResult.status === 'unavailable' ? 'bg-orange-50 text-orange-800' : 'bg-red-50 text-red-800'}`}>
                <pre className="text-sm">{JSON.stringify(genResult, null, 2)}</pre>
              </div>
            )}
          </div>
        )}

        {/* Batches Tab */}
        {activeTab === 'batches' && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="font-bold text-gray-900">জেনারেশন ব্যাচ অডিট</h2>
            </div>
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="animate-spin text-gray-400" size={32} />
              </div>
            ) : batches.length === 0 ? (
              <div className="px-6 py-12 text-center text-gray-400">
                কোনো ব্যাচ নেই
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-50">
                      <th className="px-6 py-3 font-medium">ID</th>
                      <th className="px-6 py-3 font-medium">অনুরোধকারী</th>
                      <th className="px-6 py-3 font-medium">ধরন</th>
                      <th className="px-6 py-3 font-medium">স্তর</th>
                      <th className="px-6 py-3 font-medium">সংখ্যা</th>
                      <th className="px-6 py-3 font-medium">স্থিতি</th>
                      <th className="px-6 py-3 font-medium">তৈরি</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batches.map(batch => (
                      <tr key={batch.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                        <td className="px-6 py-3 font-medium">{batch.id}</td>
                        <td className="px-6 py-3">{batch.requested_by?.name || '—'}</td>
                        <td className="px-6 py-3">{batch.item_type}</td>
                        <td className="px-6 py-3">{batch.target_level}</td>
                        <td className="px-6 py-3">{batch.target_count}</td>
                        <td className="px-6 py-3">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            batch.status === 'completed' ? 'bg-green-50 text-green-600' :
                            batch.status === 'running' ? 'bg-blue-50 text-blue-600' :
                            'bg-gray-50 text-gray-600'
                          }`}>
                            {batch.status}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-gray-500">{formatDate(batch.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Author Item Tab (Phase 8) — human experts create practice items;
            authored content publishes immediately and skips the review queue. */}
        {activeTab === 'author' && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="font-bold text-gray-900 mb-1 flex items-center gap-2">
              <PenLine size={20} className="text-bengal-600" />
              নতুন অনুশীলনী আইটেম তৈরি করুন
            </h2>
            <p className="text-sm text-gray-500 mb-6">
              মানব-রচিত আইটেম সরাসরি প্রকাশিত হয় (source: authored) — রিভিউ সারিতে যায় না।
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">পাঠ *</label>
                <select
                  value={authorForm.lesson_id || ''}
                  onChange={e => onAuthorLessonChange(e.target.value ? parseInt(e.target.value) : 0)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                >
                  <option value="">— পাঠ নির্বাচন করুন —</option>
                  {lessons.map(l => (
                    <option key={l.id} value={l.id}>#{l.id} · {l.title} (স্তর {l.level})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">প্রশ্নের ধরন *</label>
                <select
                  value={authorForm.item_type}
                  onChange={e => setAuthorForm({ ...authorForm, item_type: e.target.value as ItemType })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                >
                  {ITEM_TYPES.map(t => (
                    <option key={t} value={t}>{ITEM_TYPE_LABELS[t]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">স্তর (১-৫, পাঠ থেকে পূর্বনির্ধারিত) *</label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={authorForm.level}
                  onChange={e => setAuthorForm({ ...authorForm, level: parseInt(e.target.value) || 1 })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">কঠিনতা (ঐচ্ছিক)</label>
                <select
                  value={authorForm.difficulty}
                  onChange={e => setAuthorForm({ ...authorForm, difficulty: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                >
                  <option value="">— নির্ধারিত নয় —</option>
                  <option value="easy">সহজ</option>
                  <option value="medium">মাঝারি</option>
                  <option value="hard">কঠিন</option>
                </select>
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {authorForm.item_type === 'tf' ? 'উক্তি *'
                  : authorForm.item_type === 'error' ? 'ভুলযুক্ত বাক্য *'
                  : authorForm.item_type === 'fill' || authorForm.item_type === 'tapword' ? 'বাক্য (শূন্যস্থান ___ দিয়ে) *'
                  : 'প্রশ্ন *'}
              </label>
              <textarea
                value={authorForm.question}
                onChange={e => setAuthorForm({ ...authorForm, question: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg h-20"
                placeholder="বাংলায় লিখুন…"
              />
            </div>

            {/* Type-specific fields */}
            {authorForm.item_type === 'mcq' && (
              <div className="space-y-3 mb-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {authorForm.opts.map((opt, i) => (
                    <div key={i}>
                      <label className="block text-sm font-medium text-gray-700 mb-1">অপশন {['ক', 'খ', 'গ', 'ঘ'][i]} *</label>
                      <input
                        value={opt}
                        onChange={e => {
                          const opts = [...authorForm.opts];
                          opts[i] = e.target.value;
                          // Keep the chosen answer in sync if its option text changed.
                          const correct = authorForm.correct === opt ? e.target.value : authorForm.correct;
                          setAuthorForm({ ...authorForm, opts, correct });
                        }}
                        className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">সঠিক উত্তর *</label>
                  <select
                    value={authorForm.correct}
                    onChange={e => setAuthorForm({ ...authorForm, correct: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  >
                    <option value="">— অপশন থেকে বাছুন —</option>
                    {authorForm.opts.filter(o => o.trim()).map((o, i) => (
                      <option key={i} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {authorForm.item_type === 'fill' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">উত্তর *</label>
                  <input
                    value={authorForm.answer}
                    onChange={e => setAuthorForm({ ...authorForm, answer: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ইঙ্গিত (ঐচ্ছিক)</label>
                  <input
                    value={authorForm.hint}
                    onChange={e => setAuthorForm({ ...authorForm, hint: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  />
                </div>
              </div>
            )}

            {authorForm.item_type === 'tf' && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">সঠিক উত্তর *</label>
                <div className="flex gap-3">
                  <button
                    onClick={() => setAuthorForm({ ...authorForm, isTrue: true })}
                    className={`px-4 py-2 rounded-lg border font-medium ${authorForm.isTrue ? 'bg-green-50 border-green-400 text-green-700' : 'border-gray-200 text-gray-500'}`}
                  >
                    সত্য
                  </button>
                  <button
                    onClick={() => setAuthorForm({ ...authorForm, isTrue: false })}
                    className={`px-4 py-2 rounded-lg border font-medium ${!authorForm.isTrue ? 'bg-red-50 border-red-400 text-red-700' : 'border-gray-200 text-gray-500'}`}
                  >
                    মিথ্যা
                  </button>
                </div>
              </div>
            )}

            {authorForm.item_type === 'error' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ভুল শব্দ *</label>
                  <input
                    value={authorForm.errorWord}
                    onChange={e => setAuthorForm({ ...authorForm, errorWord: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">সঠিক শব্দ *</label>
                  <input
                    value={authorForm.correctWord}
                    onChange={e => setAuthorForm({ ...authorForm, correctWord: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  />
                </div>
              </div>
            )}

            {authorForm.item_type === 'tapword' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">বিকল্প শব্দসমূহ (কমা দিয়ে) *</label>
                  <input
                    value={authorForm.blanks}
                    onChange={e => setAuthorForm({ ...authorForm, blanks: e.target.value })}
                    placeholder="স্কুলে, বাজারে, বাড়িতে"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">উত্তর *</label>
                  <input
                    value={authorForm.answer}
                    onChange={e => setAuthorForm({ ...authorForm, answer: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  />
                </div>
              </div>
            )}

            {(authorForm.item_type === 'mcq' || authorForm.item_type === 'tf' || authorForm.item_type === 'error') && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">ব্যাখ্যা *</label>
                <textarea
                  value={authorForm.explanation}
                  onChange={e => setAuthorForm({ ...authorForm, explanation: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg h-16"
                />
              </div>
            )}

            {/* Live validation */}
            {authorErrors.length > 0 && (
              <div className="mb-4 flex items-start gap-2 text-sm text-orange-600 bg-orange-50 rounded-lg p-3">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <ul className="list-disc list-inside">
                  {authorErrors.map((err, i) => <li key={i}>{err}</li>)}
                </ul>
              </div>
            )}

            {authorResult && (
              <div className={`mb-4 flex items-start gap-2 text-sm rounded-lg p-3 ${authorResult.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                {authorResult.ok ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> : <AlertCircle size={16} className="shrink-0 mt-0.5" />}
                <div>
                  <p className="font-medium">{authorResult.message}</p>
                  {authorResult.notes && (
                    <ul className="list-disc list-inside mt-1">
                      {authorResult.notes.map((note, i) => <li key={i}>{note}</li>)}
                    </ul>
                  )}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => submitAuthor(false)}
                disabled={authorSubmitting || authorErrors.length > 0}
                className="flex-1 bg-bengal-600 text-white py-3 rounded-lg font-medium hover:bg-bengal-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {authorSubmitting ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}
                প্রকাশ করুন
              </button>
              <button
                onClick={() => submitAuthor(true)}
                disabled={authorSubmitting || authorErrors.length > 0}
                className="px-6 py-3 border border-gray-200 rounded-lg font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                খসড়া সংরক্ষণ
              </button>
            </div>
          </div>
        )}

        {/* Items Browser Tab — edit or archive any existing item via PATCH */}
        {activeTab === 'items' && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
              <h2 className="font-bold text-gray-900 mr-auto">আইটেম তালিকা ({itemsTotal})</h2>
              <select
                value={itemsFilters.status}
                onChange={e => { const f = { ...itemsFilters, status: e.target.value }; setItemsFilters(f); loadItems(f); }}
                className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm"
              >
                <option value="">সব স্থিতি</option>
                <option value="published">প্রকাশিত</option>
                <option value="draft">খসড়া</option>
                <option value="pending_review">মুলতুবি</option>
                <option value="rejected">প্রত্যাখ্যাত</option>
                <option value="archived">আর্কাইভড</option>
              </select>
              <select
                value={itemsFilters.source}
                onChange={e => { const f = { ...itemsFilters, source: e.target.value }; setItemsFilters(f); loadItems(f); }}
                className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm"
              >
                <option value="">সব উৎস</option>
                <option value="seed">seed</option>
                <option value="authored">authored</option>
                <option value="ai_generated">ai_generated</option>
              </select>
              <select
                value={itemsFilters.lesson_id}
                onChange={e => { const f = { ...itemsFilters, lesson_id: e.target.value }; setItemsFilters(f); loadItems(f); }}
                className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm max-w-[220px]"
              >
                <option value="">সব পাঠ</option>
                {lessons.map(l => (
                  <option key={l.id} value={l.id}>#{l.id} · {l.title}</option>
                ))}
              </select>
              <input
                value={itemsFilters.q}
                onChange={e => setItemsFilters({ ...itemsFilters, q: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter') loadItems(); }}
                placeholder="প্রশ্ন খুঁজুন…"
                className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm w-44"
              />
              <button
                onClick={() => loadItems()}
                className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-100"
                title="রিফ্রেশ"
              >
                <RefreshCw size={16} />
              </button>
            </div>
            {itemsLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="animate-spin text-gray-400" size={32} />
              </div>
            ) : itemsList.length === 0 ? (
              <div className="px-6 py-12 text-center text-gray-400">কোনো আইটেম পাওয়া যায়নি</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-50">
                      <th className="px-4 py-3 font-medium">ID</th>
                      <th className="px-4 py-3 font-medium">প্রশ্ন</th>
                      <th className="px-4 py-3 font-medium">ধরন</th>
                      <th className="px-4 py-3 font-medium">পাঠ</th>
                      <th className="px-4 py-3 font-medium">স্তর</th>
                      <th className="px-4 py-3 font-medium">উৎস</th>
                      <th className="px-4 py-3 font-medium">স্থিতি</th>
                      <th className="px-4 py-3 font-medium">ক্রিয়া</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemsList.map(item => (
                      <tr key={item.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60">
                        <td className="px-4 py-3 font-medium">{item.id}</td>
                        <td className="px-4 py-3 max-w-[320px] truncate" title={item.question}>{item.question}</td>
                        <td className="px-4 py-3">{item.item_type}</td>
                        <td className="px-4 py-3">{item.lesson_id ?? '—'}</td>
                        <td className="px-4 py-3">{item.level}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            item.source === 'ai_generated' ? 'bg-purple-50 text-purple-600' :
                            item.source === 'authored' ? 'bg-blue-50 text-blue-600' :
                            'bg-gray-50 text-gray-600'
                          }`}>{item.source}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            item.status === 'published' ? 'bg-green-50 text-green-600' :
                            item.status === 'pending_review' ? 'bg-orange-50 text-orange-600' :
                            item.status === 'archived' ? 'bg-gray-100 text-gray-500' :
                            'bg-gray-50 text-gray-600'
                          }`}>{item.status}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1.5">
                            <button
                              onClick={() => openBrowserEdit(item)}
                              className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
                              title="সম্পাদনা করুন"
                            >
                              <Edit size={15} />
                            </button>
                            {item.status !== 'archived' ? (
                              <button
                                onClick={() => setItemStatus(item, 'archived')}
                                disabled={actionLoading === item.id}
                                className="p-1.5 bg-gray-50 text-gray-500 rounded-lg hover:bg-gray-100 disabled:opacity-50"
                                title="আর্কাইভ করুন"
                              >
                                {actionLoading === item.id ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />}
                              </button>
                            ) : (
                              <button
                                onClick={() => setItemStatus(item, 'published')}
                                disabled={actionLoading === item.id}
                                className="p-1.5 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 disabled:opacity-50"
                                title="পুনঃপ্রকাশ করুন"
                              >
                                {actionLoading === item.id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Review Modal */}
      {selectedItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-bold text-gray-900">
                {editMode ? 'আইটেম সম্পাদনা করুন' : 'প্রত্যাখ্যান করুন'}
              </h3>
              <button
                onClick={() => { setSelectedItem(null); setEditMode(false); setRejectReason(''); }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6">
              {editMode ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">প্রশ্ন</label>
                    <textarea
                      value={editForm.question}
                      onChange={e => setEditForm({ ...editForm, question: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg h-24"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">পেলোড (JSON)</label>
                    <textarea
                      value={JSON.stringify(editForm.payload, null, 2)}
                      onChange={e => {
                        setEditForm({ ...editForm, payload: JSON.parse(e.target.value) });
                      }}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg h-32 font-mono text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEditSave(selectedItem.id)}
                      disabled={actionLoading === selectedItem.id}
                      className="flex-1 bg-bengal-600 text-white py-2 rounded-lg font-medium hover:bg-bengal-700 transition-colors disabled:opacity-50"
                    >
                      {actionLoading === selectedItem.id ? <Loader2 className="animate-spin mx-auto" /> : 'সংরক্ষণ এবং প্রকাশ করুন'}
                    </button>
                    <button
                      onClick={() => setEditMode(false)}
                      className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">প্রত্যাখ্যানের কারণ</label>
                    <textarea
                      value={rejectReason}
                      onChange={e => setRejectReason(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg h-24"
                      placeholder="কেন এই আইটেমটি প্রত্যাখ্যান করছেন?"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleReject(selectedItem.id)}
                      disabled={actionLoading === selectedItem.id}
                      className="flex-1 bg-red-600 text-white py-2 rounded-lg font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
                    >
                      {actionLoading === selectedItem.id ? <Loader2 className="animate-spin mx-auto" /> : 'প্রত্যাখ্যান করুন'}
                    </button>
                    <button
                      onClick={() => setSelectedItem(null)}
                      className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Item Browser Edit Modal */}
      {browserEdit && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-bold text-gray-900">
                আইটেম #{browserEdit.id} সম্পাদনা
                <span className="ml-2 text-xs font-medium text-gray-400">({browserEdit.source} · {browserEdit.item_type})</span>
              </h3>
              <button onClick={() => setBrowserEdit(null)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {browserEdit.source === 'ai_generated' && browserEdit.status !== 'published' && (
                <p className="text-xs bg-purple-50 text-purple-700 rounded-lg p-2">
                  AI-উৎপন্ন আইটেম প্রকাশ করলে তা বিশেষজ্ঞ অনুমোদন হিসেবে গণ্য হবে (উৎস অপরিবর্তিত থাকবে, অডিট রেকর্ড হবে)।
                </p>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">প্রশ্ন</label>
                <textarea
                  value={browserForm.question}
                  onChange={e => setBrowserForm({ ...browserForm, question: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg h-20"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">পেলোড (JSON)</label>
                <textarea
                  value={browserForm.payloadText}
                  onChange={e => setBrowserForm({ ...browserForm, payloadText: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg h-36 font-mono text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">স্তর</label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={browserForm.level}
                    onChange={e => setBrowserForm({ ...browserForm, level: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">কঠিনতা</label>
                  <select
                    value={browserForm.difficulty}
                    onChange={e => setBrowserForm({ ...browserForm, difficulty: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  >
                    <option value="">—</option>
                    <option value="easy">সহজ</option>
                    <option value="medium">মাঝারি</option>
                    <option value="hard">কঠিন</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">স্থিতি</label>
                  <select
                    value={browserForm.status}
                    onChange={e => setBrowserForm({ ...browserForm, status: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg"
                  >
                    <option value="published">প্রকাশিত</option>
                    <option value="draft">খসড়া</option>
                    <option value="archived">আর্কাইভড</option>
                    {browserEdit.status === 'pending_review' && <option value="pending_review">মুলতুবি</option>}
                    {browserEdit.status === 'rejected' && <option value="rejected">প্রত্যাখ্যাত</option>}
                  </select>
                </div>
              </div>
              {browserError && (
                <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 rounded-lg p-3">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">{browserError.message}</p>
                    {browserError.notes && (
                      <ul className="list-disc list-inside mt-1">
                        {browserError.notes.map((note, i) => <li key={i}>{note}</li>)}
                      </ul>
                    )}
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <button
                  onClick={saveBrowserEdit}
                  disabled={actionLoading === browserEdit.id}
                  className="flex-1 bg-bengal-600 text-white py-2 rounded-lg font-medium hover:bg-bengal-700 transition-colors disabled:opacity-50"
                >
                  {actionLoading === browserEdit.id ? <Loader2 className="animate-spin mx-auto" /> : 'সংরক্ষণ করুন'}
                </button>
                <button
                  onClick={() => setBrowserEdit(null)}
                  className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50"
                >
                  বাতিল
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
