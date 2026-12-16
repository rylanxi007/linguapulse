import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import { speakEnglish } from '../utils/speech';
import type { ExpressionMaterialItem, MaterialsListData } from '../types/api';

const CATEGORIES = ['全部', '课堂句式', '过渡句', '观点句型', '同义替换'];

// EchoLingo 暖调纯色卡片主题（深松墨 / 暖橘橙 / 鼠尾草绿 / 静谧蓝 / 蜂蜜金）
const CARD_THEMES = [
  { bg: 'bg-[#132E35]', text: 'text-[#132E35]', softBg: 'bg-[#EEF3F4]', border: 'border-[#132E35]/20' },
  { bg: 'bg-[#FF8A2B]', text: 'text-[#E06F12]', softBg: 'bg-[#FFF3E8]', border: 'border-[#FF8A2B]/30' },
  { bg: 'bg-[#2A8579]', text: 'text-[#1F6C62]', softBg: 'bg-[#E9F6F4]', border: 'border-[#2A8579]/25' },
  { bg: 'bg-[#3D638C]', text: 'text-[#2D4F73]', softBg: 'bg-[#EDF3FA]', border: 'border-[#3D638C]/25' },
  { bg: 'bg-[#D9942A]', text: 'text-[#A8710C]', softBg: 'bg-[#FFF7E2]', border: 'border-[#D9942A]/30' },
];

export const LibraryPage: React.FC = () => {
  const { profile, loading: authLoading } = useAuth();
  const [data, setData] = useState<MaterialsListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState('全部');
  const [keyword, setKeyword] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  // Batch Selection & 3D Flip Tilted Flashcard Deck
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [reciteDeck, setReciteDeck] = useState<ExpressionMaterialItem[] | null>(null);
  const [reciteIdx, setReciteIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reciteDone, setReciteDone] = useState(false);
  const [reciteMasteredCount, setReciteMasteredCount] = useState(0);
  const swipeStartX = useRef<number | null>(null);

  const loadMaterials = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getMaterials({
        topic: topic || undefined,
        category: category === '全部' ? undefined : category,
        keyword: keyword.trim() || undefined,
        bookmarked_only: bookmarkedOnly,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载表达素材失败');
    } finally {
      setLoading(false);
    }
  }, [profile, topic, category, keyword, bookmarkedOnly]);

  useEffect(() => {
    void loadMaterials();
  }, [loadMaterials]);

  if (authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#00A896]" />
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/auth?mode=login&redirect=/library" replace />;
  }

  const handleToggleBookmark = async (id: number) => {
    try {
      const updated = await apiClient.toggleMaterialBookmark(id);
      setData((prev) => {
        if (!prev) return prev;
        const items = prev.items
          .map((item) =>
            item.id === id
              ? {
                  ...item,
                  bookmarked: updated.bookmarked,
                  mastery_status: updated.mastery_status,
                }
              : item,
          )
          .filter((item) => (!bookmarkedOnly ? true : item.bookmarked));
        const delta = updated.bookmarked ? 1 : -1;
        return {
          ...prev,
          stats: { ...prev.stats, bookmarked: Math.max(0, prev.stats.bookmarked + delta) },
          items,
        };
      });
      setReciteDeck((prev) =>
        prev
          ? prev.map((item) =>
              item.id === id
                ? {
                    ...item,
                    bookmarked: updated.bookmarked,
                    mastery_status: updated.mastery_status,
                  }
                : item,
            )
          : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '收藏操作失败');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const startRecitation = (customList?: ExpressionMaterialItem[]) => {
    const source = customList ?? data?.items ?? [];
    if (source.length === 0) {
      setError('当前列表没有可背诵的素材，请调整筛选条件');
      return;
    }
    setReciteDeck(source);
    setReciteIdx(0);
    setFlipped(false);
    setReciteDone(false);
    setReciteMasteredCount(0);
    setSelectMode(false);
  };

  const handleMarkRecite = async (status: 'learning' | 'mastered') => {
    if (!reciteDeck) return;
    const current = reciteDeck[reciteIdx];
    try {
      await apiClient.updateMaterialMastery(current.id, status);
      if (status === 'mastered') setReciteMasteredCount((c) => c + 1);
      if (reciteIdx + 1 >= reciteDeck.length) {
        setReciteDone(true);
        void loadMaterials();
      } else {
        setReciteIdx((i) => i + 1);
        setFlipped(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存背诵进度失败');
    }
  };

  const goDeckPrev = () => {
    if (!reciteDeck || reciteIdx <= 0) return;
    setReciteIdx((i) => i - 1);
    setFlipped(false);
  };

  const goDeckNext = () => {
    if (!reciteDeck || reciteIdx >= reciteDeck.length - 1) return;
    setReciteIdx((i) => i + 1);
    setFlipped(false);
  };

  const handleDeckTouchStart = (e: React.TouchEvent) => {
    swipeStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleDeckTouchEnd = (e: React.TouchEvent) => {
    const startX = swipeStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    if (startX !== null && endX !== null) {
      const delta = endX - startX;
      if (delta < -45) goDeckNext();
      else if (delta > 45) goDeckPrev();
    }
    swipeStartX.current = null;
  };

  const currentFlashcard = reciteDeck ? reciteDeck[reciteIdx] : null;
  const prevFlashcard = reciteDeck && reciteIdx > 0 ? reciteDeck[reciteIdx - 1] : null;
  const nextFlashcard =
    reciteDeck && reciteIdx < reciteDeck.length - 1 ? reciteDeck[reciteIdx + 1] : null;
  const currentTheme = CARD_THEMES[reciteIdx % CARD_THEMES.length];

  return (
    <main className="flex flex-1 flex-col px-4 pb-24 pt-1">
      {/* Compact Header & Batch Recite Bar */}
      <div className="flex items-center justify-between">
        <h1 className="font-editorial text-[22px] font-semibold tracking-tight text-[#132E35]">
          表达素材库
        </h1>

        <button
          type="button"
          onClick={() => {
            if (selectMode) {
              setSelectMode(false);
              setSelectedIds([]);
            } else {
              startRecitation();
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#FF8A2B] px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(255,138,43,0.48)] transition-colors hover:bg-[#ED7B1D] active:scale-95 cursor-pointer"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{selectMode ? '取消勾选' : '批量背诵'}</span>
        </button>
      </div>

      {/* Search & Bookmarked Filter */}
      <div className="mt-3.5 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6577]" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜句型、中文意思、同义替换..."
            className="w-full rounded-xl border border-[#141E30]/10 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-[#00A896]"
          />
        </div>

        <button
          type="button"
          onClick={() => setBookmarkedOnly((v) => !v)}
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            bookmarkedOnly
              ? 'border-[#E6A21E] bg-[#E6A21E] text-white'
              : 'border-[#141E30]/10 bg-white text-[#5A6577]'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${bookmarkedOnly ? 'fill-white' : ''}`} />
          <span>收藏</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectMode((v) => !v);
            setSelectedIds([]);
          }}
          className={`shrink-0 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
            selectMode
              ? 'border-[#3B9EE3] bg-[#EBF5FF] text-[#2577C8]'
              : 'border-[#141E30]/10 bg-white text-[#5A6577]'
          }`}
        >
          自选
        </button>
      </div>

      {/* 一级分类（场景话题） + 二级分类（表达类型） */}
      <div className="mt-3.5 rounded-[20px] bg-white px-3.5 pt-2.5 pb-2.5 shadow-[0_6px_20px_-10px_rgba(19,46,53,0.07)]">
        {/* Level 1: Primary Topic Underline Tabs */}
        <div className="no-scrollbar flex items-center gap-4 overflow-x-auto border-b border-[#132E35]/[0.07] pb-2">
          <button
            type="button"
            onClick={() => setTopic('')}
            className={`relative shrink-0 pb-1 text-[13px] transition-colors cursor-pointer ${
              topic === ''
                ? 'font-bold text-[#132E35]'
                : 'font-medium text-[#7F8C99] hover:text-[#132E35]'
            }`}
          >
            全部场景
            {topic === '' && (
              <span className="absolute inset-x-0 -bottom-[9px] h-[2.5px] rounded-full bg-[#FF8A2B]" />
            )}
          </button>
          {(data?.topics ?? []).map((t) => {
            const active = topic === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(active ? '' : t)}
                className={`relative shrink-0 pb-1 text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'font-bold text-[#132E35]'
                    : 'font-medium text-[#7F8C99] hover:text-[#132E35]'
                }`}
              >
                {t}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[9px] h-[2.5px] rounded-full bg-[#FF8A2B]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Level 2: Secondary Expression Type Sub-chips */}
        <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto">
          <span className="shrink-0 pr-1 text-[10.5px] font-medium text-[#9BA6B2]">类型</span>
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FFF3E8] font-semibold text-[#D66A12]'
                    : 'font-medium text-[#7F8C99] hover:bg-[#F2F4F7] hover:text-[#132E35]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Batch Selection Action Strip */}
      {selectMode && (
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-[#3B9EE3]/30 bg-[#EBF5FF] px-3.5 py-2 text-xs">
          <span className="font-medium text-[#141E30]">已勾选 {selectedIds.length} 条素材</span>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => {
              const picked = (data?.items ?? []).filter((m) => selectedIds.includes(m.id));
              startRecitation(picked);
            }}
            className="rounded-full bg-[#3B9EE3] px-3.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            背诵所选 ({selectedIds.length})
          </button>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl bg-[#FDEBF0] px-3 py-2 text-xs text-[#C62851]">
          {error}
        </div>
      )}

      {/* Materials List */}
      <div className="mt-3.5 flex-1 space-y-3">
        {loading ? (
          <div className="flex justify-center py-14">
            <Loader2 className="h-6 w-6 animate-spin text-[#00A896]" />
          </div>
        ) : data?.items.length ? (
          data.items.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <article
                key={item.id}
                onClick={selectMode ? () => toggleSelect(item.id) : undefined}
                className={`rounded-[22px] bg-white p-4 shadow-[0_6px_22px_-10px_rgba(20,30,48,0.08)] transition-all ${
                  selectMode ? 'cursor-pointer' : ''
                } ${
                  isSelected
                    ? 'ring-2 ring-[#3B9EE3]'
                    : 'ring-1 ring-[#141E30]/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectMode && (
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          isSelected
                            ? 'border-[#3B9EE3] bg-[#3B9EE3] text-white'
                            : 'border-[#141E30]/25 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </span>
                    )}
                    <span className="rounded-md bg-[#FFF6DE] px-2 py-0.5 text-[10px] font-semibold text-[#9A6700]">
                      {item.topic}
                    </span>
                    <span className="rounded-md bg-[#EBF5FF] px-2 py-0.5 text-[10px] font-semibold text-[#2577C8]">
                      {item.category}
                    </span>
                    <span className="font-code text-[10px] font-semibold text-[#5A6577]">
                      {item.level}
                    </span>
                    {item.mastery_status === 'mastered' && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#00A896]">
                        <CheckCircle2 className="h-3 w-3" />
                        已掌握
                      </span>
                    )}
                  </div>

                  {!selectMode && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.example_en || item.content_en)}
                        title="朗读表达"
                        className="rounded-full p-1.5 text-[#5A6577] hover:bg-[#EBF5FF] hover:text-[#2577C8] cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleBookmark(item.id)}
                        title={item.bookmarked ? '取消收藏' : '收藏'}
                        className="rounded-full p-1.5 text-[#5A6577] hover:bg-[#FFF6DE] cursor-pointer"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            item.bookmarked ? 'fill-[#E6A21E] text-[#E6A21E]' : ''
                          }`}
                        />
                      </button>
                    </div>
                  )}
                </div>

                <p className="mt-2.5 text-[14px] font-semibold leading-snug text-[#141E30]">
                  {item.content_en}
                </p>
                <p className="mt-1 text-xs text-[#5A6577]">{item.content_zh}</p>

                {item.example_en && (
                  <div className="mt-2.5 rounded-xl bg-[#F7F6F2] px-3 py-2 text-[11.5px] leading-relaxed text-[#141E30]">
                    <span className="font-code mr-1.5 text-[10px] font-semibold text-[#00A896]">
                      EX
                    </span>
                    {item.example_en}
                  </div>
                )}

                {item.synonyms.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-semibold text-[#5A6577]">可替换：</span>
                    {item.synonyms.map((s) => (
                      <span
                        key={s}
                        className="rounded-full bg-[#E6F7F5] px-2 py-0.5 text-[10px] font-medium text-[#007C6F]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}

                {item.usage_note && (
                  <p className="mt-2 text-[11px] leading-relaxed text-[#5A6577]">
                    <span className="font-semibold text-[#2577C8]">用法提示：</span>
                    {item.usage_note}
                  </p>
                )}
              </article>
            );
          })
        ) : (
          <div className="rounded-2xl border border-dashed border-[#141E30]/15 bg-white py-12 text-center text-xs text-[#5A6577]">
            {bookmarkedOnly ? '你还没有收藏表达素材，点星标即可加入收藏夹' : '暂无匹配的素材'}
          </div>
        )}
      </div>

      {/* ==================== 图二风格：真实 3D 翻面斜角堆叠抽卡背诵 ==================== */}
      {reciteDeck && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#EEF3FA]/92 backdrop-blur-xl sm:p-5">
          <div className="animate-fade-up relative flex h-full w-full max-w-[440px] flex-col justify-between overflow-hidden bg-[#F4F7FB] sm:h-[min(860px,calc(100vh-40px))] sm:rounded-[38px] sm:shadow-[0_28px_70px_-18px_rgba(20,30,48,0.22)] sm:ring-1 sm:ring-white">
            {/* Minimal Airy Top Bar */}
            <div className="relative z-20 flex items-center justify-between px-6 pt-5 pb-2">
              <div className="flex items-center gap-2.5">
                <span className="text-[17px] font-bold tracking-tight text-[#141E30]">
                  抽卡背诵
                </span>
                {!reciteDone && (
                  <span className="font-code rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6577] shadow-2xs ring-1 ring-[#141E30]/[0.06]">
                    {String(reciteIdx + 1).padStart(2, '0')} /{' '}
                    {String(reciteDeck.length).padStart(2, '0')}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setReciteDeck(null)}
                aria-label="退出抽卡背诵"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#141E30] shadow-[0_4px_14px_-4px_rgba(20,30,48,0.12)] ring-1 ring-[#141E30]/[0.06] transition-transform active:scale-95 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Center Stage: Tilted Peek-a-Boo Stacked Deck with Real 3D Flip */}
            {reciteDone ? (
              <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-[24px] bg-[#00A896] text-white shadow-[0_14px_30px_-10px_rgba(0,168,150,0.4)]">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#141E30]">本轮抽卡背诵完成</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#5A6577]">
                  共完成 {reciteDeck.length} 张表达卡片，本次标记已掌握 {reciteMasteredCount} 张。
                </p>
                <button
                  type="button"
                  onClick={() => setReciteDeck(null)}
                  className="mt-7 rounded-full bg-[#141E30] px-8 py-3.5 text-sm font-semibold text-white shadow-[0_12px_28px_-8px_rgba(20,30,48,0.35)] transition-transform active:scale-95 cursor-pointer"
                >
                  返回素材库
                </button>
              </div>
            ) : currentFlashcard ? (
              <>
                <div
                  onTouchStart={handleDeckTouchStart}
                  onTouchEnd={handleDeckTouchEnd}
                  className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-4 select-none"
                >
                  {/* Left Peeking Card */}
                  {prevFlashcard && (
                    <button
                      type="button"
                      onClick={goDeckPrev}
                      aria-label="上一张卡片"
                      className={`pointer-events-auto absolute left-0 top-1/2 z-0 h-[370px] w-[72%] -translate-x-[76%] -translate-y-1/2 -rotate-[8deg] overflow-hidden rounded-[28px] ${
                        CARD_THEMES[(reciteIdx - 1) % CARD_THEMES.length].bg
                      } p-5 text-left text-white/85 opacity-80 shadow-xl transition-all duration-500 hover:opacity-95 cursor-pointer`}
                    >
                      <div className="text-[11px] font-semibold text-white/75">
                        {prevFlashcard.topic}
                      </div>
                      <p className="mt-6 line-clamp-3 text-base font-bold text-white/90">
                        {prevFlashcard.content_zh}
                      </p>
                    </button>
                  )}

                  {/* Right Peeking Card */}
                  {nextFlashcard && (
                    <button
                      type="button"
                      onClick={goDeckNext}
                      aria-label="下一张卡片"
                      className={`pointer-events-auto absolute right-0 top-1/2 z-0 h-[370px] w-[72%] translate-x-[76%] -translate-y-1/2 rotate-[8deg] overflow-hidden rounded-[28px] ${
                        CARD_THEMES[(reciteIdx + 1) % CARD_THEMES.length].bg
                      } p-5 text-left text-white/85 opacity-80 shadow-xl transition-all duration-500 hover:opacity-95 cursor-pointer`}
                    >
                      <div className="text-[11px] font-semibold text-white/75">
                        {nextFlashcard.topic}
                      </div>
                      <p className="mt-6 line-clamp-3 text-base font-bold text-white/90">
                        {nextFlashcard.content_zh}
                      </p>
                    </button>
                  )}

                  {/* Active Main Card with Drop-in Entrance + Real 3D Y-Axis Flip */}
                  <div
                    key={currentFlashcard.id}
                    className={`animate-card-drop flip-perspective relative z-10 h-[435px] w-[80%] max-w-[334px] transition-transform duration-500 ${
                      flipped ? 'rotate-0 scale-[1.02]' : '-rotate-[2.2deg]'
                    }`}
                  >
                    <div
                      onClick={() => setFlipped((f) => !f)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') setFlipped((f) => !f);
                      }}
                      className={`flip-card-inner cursor-pointer ${flipped ? 'is-flipped' : ''}`}
                    >
                      {/* ===== CARD FRONT (中文提示面) ===== */}
                      <div
                        className={`flip-card-face flex flex-col justify-between overflow-hidden rounded-[32px] ${currentTheme.bg} p-6 text-white shadow-[0_26px_55px_-16px_rgba(20,30,48,0.36)] ring-1 ring-white/25`}
                      >
                        {/* Top Bar */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white ${currentTheme.text} shadow-sm`}
                            >
                              <Sparkles className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-white">
                                {currentFlashcard.topic}
                              </div>
                              <div className="truncate text-[10.5px] text-white/80">
                                {currentFlashcard.category} · CEFR {currentFlashcard.level}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFlipped(true);
                            }}
                            className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-bold text-[#141E30] shadow-sm transition-transform active:scale-95 cursor-pointer"
                          >
                            看表达
                          </button>
                        </div>

                        {/* Front Prompt */}
                        <div className="my-auto py-4">
                          <span className="inline-block rounded-full bg-white/18 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white">
                            中文语义提示
                          </span>
                          <p className="mt-3 text-[22px] font-bold leading-[1.45] tracking-tight text-white">
                            {currentFlashcard.content_zh}
                          </p>
                          <p className="mt-5 text-xs leading-relaxed text-white/80">
                            先尝试在心里组织这句外语表达，轻触卡片 3D 翻面核对地道说法，左右滑动可切卡
                          </p>
                        </div>

                        {/* Front Footer */}
                        <div className="flex items-center justify-between border-t border-white/20 pt-3 text-[10.5px] text-white/80">
                          <span>轻触卡片翻面</span>
                          <span className="font-code">
                            #{String(reciteIdx + 1).padStart(2, '0')}
                          </span>
                        </div>
                      </div>

                      {/* ===== CARD BACK (3D 翻面后的地道表达面) ===== */}
                      <div
                        className={`flip-card-face flip-card-back flex flex-col justify-between overflow-hidden rounded-[32px] bg-white p-6 text-[#141E30] shadow-[0_26px_55px_-16px_rgba(20,30,48,0.28)] ring-2 ${currentTheme.border}`}
                      >
                        {/* Back Top Bar */}
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-3 py-1 text-[10.5px] font-bold ${currentTheme.softBg} ${currentTheme.text}`}
                          >
                            {currentFlashcard.topic} · {currentFlashcard.category}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakEnglish(
                                currentFlashcard.example_en || currentFlashcard.content_en,
                              );
                            }}
                            className={`inline-flex items-center gap-1 rounded-full ${currentTheme.bg} px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-sm active:scale-95 cursor-pointer`}
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>听读音</span>
                          </button>
                        </div>

                        {/* Back Expression Body */}
                        <div className="my-auto space-y-3.5 py-3">
                          <div>
                            <p className="text-[11px] font-semibold text-[#5A6577]">
                              {currentFlashcard.content_zh}
                            </p>
                            <p className="mt-1.5 text-[19px] font-bold leading-snug text-[#141E30]">
                              {currentFlashcard.content_en}
                            </p>
                          </div>

                          {currentFlashcard.example_en && (
                            <div className="rounded-2xl bg-[#F7F6F2] p-3.5 text-xs leading-relaxed text-[#1E2B3D]">
                              <span className="font-code mr-1.5 text-[10px] font-bold text-[#00A896]">
                                EX
                              </span>
                              {currentFlashcard.example_en}
                            </div>
                          )}

                          {currentFlashcard.synonyms.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10.5px] font-semibold text-[#5A6577]">
                                同义替换：
                              </span>
                              {currentFlashcard.synonyms.slice(0, 3).map((s) => (
                                <span
                                  key={s}
                                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${currentTheme.softBg} ${currentTheme.text}`}
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Back Footer */}
                        <div className="flex items-center justify-between border-t border-[#141E30]/[0.07] pt-3 text-[10.5px] text-[#5A6577]">
                          <span>再次轻触翻回正面</span>
                          <span className="font-code">CEFR {currentFlashcard.level}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Floating Frosted Pill Dock */}
                <div className="relative z-20 flex flex-col items-center pb-7 pt-2">
                  <div className="flex items-center gap-1.5 rounded-full bg-white/95 p-1.5 backdrop-blur-2xl shadow-[0_14px_34px_-10px_rgba(20,30,48,0.18)] ring-1 ring-[#141E30]/[0.07]">
                    <button
                      type="button"
                      onClick={() => void handleToggleBookmark(currentFlashcard.id)}
                      className={`flex h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                        currentFlashcard.bookmarked
                          ? 'bg-[#FFF7E2] text-[#B87708]'
                          : 'text-[#5C6B77] hover:bg-[#132E35]/[0.05] hover:text-[#132E35]'
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          currentFlashcard.bookmarked ? 'fill-[#F2B950] text-[#E6A21E]' : ''
                        }`}
                      />
                      <span>{currentFlashcard.bookmarked ? '已收藏' : '放入收藏夹'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className="flex h-11 items-center gap-1.5 rounded-full bg-[#FFF3E8] px-5 text-xs font-bold text-[#E06F12] ring-[1.5px] ring-[#FF8A2B]/45 transition-transform active:scale-95 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#FF8A2B]" />
                      <span>{flipped ? '翻回正面' : '翻转卡片'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleMarkRecite('mastered')}
                      className="flex h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-[#2A8579] transition-all hover:bg-[#E9F6F4] active:scale-95 cursor-pointer"
                    >
                      <Check className="h-4 w-4" />
                      <span>已掌握</span>
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </main>
  );
};
