'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Check,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  addManualVocabItem,
  db,
  deleteVocabItem,
  reviewVocabItem,
  type LocalVocabItem,
} from '@/lib/db';

type FilterTab = 'all' | 'due' | 'mastered';

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore unsupported browsers
  }
}

function MasteryRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 15;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
      <svg className="h-10 w-10 -rotate-90" viewBox="0 0 38 38" aria-hidden="true">
        <circle cx="19" cy="19" r={r} fill="none" stroke="#E2E8F0" strokeWidth="3.5" />
        <circle
          cx="19"
          cy="19"
          r={r}
          fill="none"
          stroke={clamped >= 80 ? '#10B981' : '#0284C7'}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 350ms ease-out' }}
        />
      </svg>
      <span className="absolute text-[9px] font-extrabold text-[#0F172A]">{clamped}%</span>
    </div>
  );
}

export default function VocabPage() {
  const [items, setItems] = useState<LocalVocabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowIso, setNowIso] = useState<string>(() => new Date().toISOString());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');

  // Flashcard Daily Review state
  const [reviewQueue, setReviewQueue] = useState<LocalVocabItem[]>([]);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewDone, setReviewDone] = useState(false);

  // Manual Add Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const loadVocab = useCallback(async () => {
    const all = await db.vocab_items.orderBy('created_at').reverse().toArray();
    setItems(all);
    setNowIso(new Date().toISOString());
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadVocab();
  }, [loadVocab]);

  const dueItems = useMemo(
    () => items.filter((item) => item.next_review_at <= nowIso),
    [items, nowIso]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'due' && item.next_review_at > nowIso) return false;
      if (filter === 'mastered' && item.mastery_pct < 80) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.meaning_id.toLowerCase().includes(q) ||
        item.example_sentence.toLowerCase().includes(q)
      );
    });
  }, [items, query, filter, nowIso]);

  function startDailyReview() {
    const pool = dueItems.length > 0 ? dueItems.slice(0, 15) : items.slice(0, 10);
    if (pool.length === 0) return;
    setReviewQueue(pool);
    setReviewIdx(0);
    setRevealed(false);
    setReviewDone(false);
  }

  async function handleReviewAnswer(remembered: boolean) {
    const current = reviewQueue[reviewIdx];
    if (!current) return;
    await reviewVocabItem(current.id, remembered);
    await loadVocab();

    if (reviewIdx + 1 >= reviewQueue.length) {
      setReviewDone(true);
    } else {
      setReviewIdx((i) => i + 1);
      setRevealed(false);
    }
  }

  async function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    if (!newWord.trim() || !newMeaning.trim()) {
      setAddError('Kata bahasa Inggris dan artinya wajib diisi.');
      return;
    }
    const ok = await addManualVocabItem({
      word: newWord,
      meaning_id: newMeaning,
      example_sentence: newExample,
    });
    if (!ok) {
      setAddError('Kata tersebut sudah ada di Vocab Bank.');
      return;
    }
    setNewWord('');
    setNewMeaning('');
    setNewExample('');
    setShowAddModal(false);
    await loadVocab();
  }

  async function handleDelete(id: string) {
    await deleteVocabItem(id);
    await loadVocab();
  }

  // MODE REVIEW FLASHCARD AKTIF
  if (reviewQueue.length > 0) {
    const current = reviewQueue[reviewIdx];
    const progressPct = reviewDone ? 100 : ((reviewIdx + 1) / reviewQueue.length) * 100;

    return (
      <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col justify-between pb-24 pt-2">
        <div>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setReviewQueue([])}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A]"
              aria-label="Tutup review"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="text-xs font-extrabold text-[#0369A1]">
              Daily Review {Math.min(reviewIdx + 1, reviewQueue.length)}/{reviewQueue.length}
            </span>
            <div className="w-9" />
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className="h-full rounded-full bg-[#0284C7] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {reviewDone ? (
          <div className="animate-bubble-pop my-auto rounded-3xl border border-[#BAE6FD] bg-white p-6 text-center shadow-sm">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7]">
              <Sparkles className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-xl font-extrabold text-[#0F172A]">Review Selesai!</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Jadwal Leitner SRS sudah diperbarui sesuai ingatanmu.
            </p>
            <button
              type="button"
              onClick={() => setReviewQueue([])}
              className="mt-5 w-full rounded-2xl bg-[#0284C7] py-3.5 text-sm font-extrabold text-white"
            >
              Kembali ke Vocab Bank
            </button>
          </div>
        ) : (
          <>
            <div
              key={current.id}
              onClick={() => !revealed && setRevealed(true)}
              className="animate-step-next my-auto flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center shadow-sm"
            >
              <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0369A1]">
                Ingat artinya?
              </span>

              <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F172A]">
                {current.word}
              </h2>
              {current.phonetic && (
                <p className="mt-1 text-sm text-slate-400">{current.phonetic}</p>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakEnglish(current.word);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-[#0369A1] border border-[#E2E8F0] active:scale-95 transition"
              >
                <Volume2 className="h-4 w-4" />
                Dengar Pelafalan
              </button>

              {revealed ? (
                <div className="animate-bubble-pop mt-5 w-full rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/60 p-4 text-left">
                  <p className="text-sm font-extrabold text-[#0F172A]">{current.meaning_id}</p>
                  {current.example_sentence && (
                    <div className="mt-2 flex items-start justify-between gap-2">
                      <p className="text-xs italic text-slate-600">
                        "{current.example_sentence}"
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakEnglish(current.example_sentence);
                        }}
                        className="shrink-0 rounded-full bg-white p-1.5 text-[#0284C7] shadow-xs"
                        aria-label="Putar contoh kalimat"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-6 text-xs font-medium text-slate-400">
                  Ketuk kartu untuk membuka arti & contoh
                </p>
              )}
            </div>

            <div className="mt-4">
              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="w-full rounded-2xl bg-[#0284C7] py-4 text-sm font-extrabold text-white shadow-md active:scale-[0.98] transition"
                >
                  Lihat Jawaban
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => void handleReviewAnswer(false)}
                    className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-white py-4 text-sm font-extrabold text-slate-700 active:scale-[0.98] transition"
                  >
                    <RotateCcw className="h-4 w-4 text-red-500" />
                    Lupa
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReviewAnswer(true)}
                    className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#0284C7] py-4 text-sm font-extrabold text-white shadow-md active:scale-[0.98] transition"
                  >
                    <Check className="h-4 w-4" />
                    Ingat!
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  // HALAMAN UTAMA VOCAB BANK
  return (
    <div className="flex flex-col gap-4 pb-24 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">Vocab Bank</h1>
          <p className="text-xs text-slate-500">{items.length} kosakata tersimpan lokal</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#0369A1] shadow-xs active:scale-95 transition"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah
        </button>
      </div>

      {/* Kartu Daily Review Leitner SRS */}
      <div className="rounded-3xl bg-[#0284C7] p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-50">
            Leitner SRS
          </span>
          <span className="text-xs font-bold text-sky-100">{dueItems.length} perlu diulang</span>
        </div>
        <h2 className="mt-2 text-lg font-extrabold">Daily Vocab Review</h2>
        <p className="mt-1 text-xs text-sky-100">
          {dueItems.length > 0
            ? `Ada ${dueItems.length} kosakata yang siap kamu ingat ulang hari ini.`
            : items.length > 0
              ? 'Semua kosakata terjadwal sudah di-review! Kamu tetap bisa latihan bebas.'
              : 'Selesaikan 1 sesi ngoceh dulu agar kosakata barumu otomatis terkumpul di sini.'}
        </p>
        <div className="mt-4">
          {items.length > 0 ? (
            <button
              type="button"
              onClick={startDailyReview}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#0284C7] shadow-xs active:scale-95 transition"
            >
              <BookOpen className="h-4 w-4" />
              {dueItems.length > 0 ? `Mulai Review (${dueItems.length})` : 'Latihan Flashcard'}
            </button>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#0284C7] shadow-xs"
            >
              Mulai Ngoceh di Tab Talk
            </Link>
          )}
        </div>
      </div>

      {/* Pencarian & Filter */}
      {items.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kata bahasa Inggris atau artinya..."
              className="w-full rounded-2xl border border-[#E2E8F0] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          <div className="flex gap-2">
            {(
              [
                ['all', `Semua (${items.length})`],
                ['due', `Perlu Review (${dueItems.length})`],
                ['mastered', 'Dikuasai'],
              ] as Array<[FilterTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  filter === key
                    ? 'bg-[#0284C7] text-white'
                    : 'border border-[#E2E8F0] bg-white text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Daftar Kosakata */}
      {loading ? (
        <p className="py-8 text-center text-xs text-slate-400">Memuat Vocab Bank...</p>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center">
          <p className="text-sm font-bold text-[#0F172A]">
            {items.length === 0 ? 'Belum ada kosakata tersimpan' : 'Tidak ada kata yang cocok'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {items.length === 0
              ? 'Kosakata otomatis masuk setiap selesai sesi, atau tambahkan manual lewat tombol + Tambah.'
              : 'Coba ubah kata kunci pencarian atau filter di atas.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="flex items-start gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
            >
              <MasteryRing pct={item.mastery_pct} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-base font-extrabold text-[#0F172A]">{item.word}</p>
                  {item.phonetic && (
                    <span className="truncate text-xs text-slate-400">{item.phonetic}</span>
                  )}
                </div>
                <p className="mt-0.5 text-sm font-semibold text-[#0369A1]">{item.meaning_id}</p>
                {item.example_sentence && (
                  <p className="mt-1 text-xs italic text-slate-500">"{item.example_sentence}"</p>
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => speakEnglish(item.word)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7] active:scale-95 transition"
                  aria-label={`Dengarkan pelafalan ${item.word}`}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:text-red-500"
                  aria-label={`Hapus ${item.word}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tambah Kosakata Manual */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]">
          <form
            onSubmit={(e) => void handleAddManual(e)}
            className="w-full max-w-md rounded-t-3xl bg-white px-5 pb-8 pt-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">Tambah Kosakata</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              <input
                type="text"
                placeholder="Kata / frasa Inggris (mis. figure out)"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                className="w-full rounded-2xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
              />
              <input
                type="text"
                placeholder="Arti bahasa Indonesia (mis. mencari tahu / memecahkan)"
                value={newMeaning}
                onChange={(e) => setNewMeaning(e.target.value)}
                className="w-full rounded-2xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
              />
              <input
                type="text"
                placeholder="Contoh kalimat opsional"
                value={newExample}
                onChange={(e) => setNewExample(e.target.value)}
                className="w-full rounded-2xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
              />
              {addError && <p className="text-xs font-semibold text-red-600">{addError}</p>}
              <button
                type="submit"
                className="mt-1 w-full rounded-2xl bg-[#0284C7] py-3.5 text-sm font-extrabold text-white"
              >
                Simpan ke Vocab Bank
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
