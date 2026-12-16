import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  FileCheck2,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getCachedAssessment, type CachedAssessmentMeta } from '../services/apiClient';
import { getLanguageMeta, TARGET_LANGUAGES, type TargetLanguage } from '../types/api';

const PREVIEW_CARDS = [
  {
    lang: '英语 · English',
    level: 'B1',
    mbti: 'INFP',
    title: '共情型语境漫游者',
    quote: '心里想得比说出口更好听，需要低压力的开口空间。',
    tag: '英语情景陪练',
    accentBar: 'bg-[#FF8A2B]',
    badgeBg: 'bg-[#FFF3E8] text-[#E06F12]',
  },
  {
    lang: '日语 · 日本語',
    level: 'B2',
    mbti: 'INTJ',
    title: '结构派语境架构师',
    quote: '偏爱先理清敬语和句式逻辑，一开口就精准自然。',
    tag: '日语精准纠错',
    accentBar: 'bg-[#F2B950]',
    badgeBg: 'bg-[#FFF7E2] text-[#A8710C]',
  },
  {
    lang: '西班牙语 · Español',
    level: 'C1',
    mbti: 'ENFP',
    title: '灵感型跨界表达者',
    quote: '只要话题足够鲜活，节奏和语感就会自己流出来。',
    tag: '西语即兴对话',
    accentBar: 'bg-[#2A8579]',
    badgeBg: 'bg-[#E9F6F4] text-[#1F6C62]',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { profile, loading: authLoading } = useAuth();
  const [activeCard, setActiveCard] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [cachedRecord, setCachedRecord] = useState<CachedAssessmentMeta | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [langModalOpen, setLangModalOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const handleStartQuizClick = () => {
    const existing = getCachedAssessment();
    if (existing?.assessment_id) {
      setCachedRecord(existing);
      setConfirmModalOpen(true);
    } else {
      setLangModalOpen(true);
    }
  };

  const handleChooseLanguage = (lang: TargetLanguage) => {
    setLangModalOpen(false);
    navigate(`/quiz?lang=${lang}`);
  };

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveCard((prev) => (prev + 1) % PREVIEW_CARDS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const goNext = () => {
    setActiveCard((prev) => (prev + 1) % PREVIEW_CARDS.length);
  };

  const goPrev = () => {
    setActiveCard((prev) => (prev - 1 + PREVIEW_CARDS.length) % PREVIEW_CARDS.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    if (startX !== null && endX !== null) {
      const delta = endX - startX;
      if (delta < -35) goNext();
      else if (delta > 35) goPrev();
    }
    touchStartX.current = null;
    window.setTimeout(() => setIsPaused(false), 3000);
  };

  if (authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#FF8A2B]" />
      </div>
    );
  }

  // 已登录用户直接进入 AI 伴学主页
  if (profile) {
    return <Navigate to="/assistant" replace />;
  }

  return (
    <main className="flex flex-1 flex-col justify-between px-5 pb-6 pt-3">
      {/* EchoLingo-inspired Editorial Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#7F8C99] shadow-[0_2px_10px_-4px_rgba(19,46,53,0.08)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A2B]" />
          <span>外语学习人格测评 · 2 分钟</span>
        </div>

        <h1 className="font-editorial mt-4 text-[31px] font-semibold leading-[1.24] tracking-tight text-[#132E35]">
          测评你的<span className="text-[#FF8A2B]">外语</span>，
          <br />
          藏着哪种人格？
        </h1>

        <p className="mt-2.5 text-[13px] leading-relaxed text-[#7F8C99]">
          8 道校园真实情景 · 测出外语水平与 MBTI 学习人格，定制专属 AI 伴学。
        </p>
      </div>

      {/* EchoLingo Pure-White Soft Card Carousel */}
      <div className="my-5">
        <div
          className="relative w-full"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="echo-card overflow-hidden">
            <div
              className="flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{ transform: `translateX(-${activeCard * 100}%)` }}
            >
              {PREVIEW_CARDS.map((card, idx) => (
                <div
                  key={card.mbti}
                  onClick={goNext}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') goNext();
                  }}
                  aria-label={`预览 ${card.lang} ${card.level} ${card.mbti}，点击切换下一张`}
                  className="w-full shrink-0 p-6 select-none cursor-pointer"
                >
                  {/* EchoLingo Section Dash Row */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="h-[2px] w-3.5 rounded-full bg-[#132E35]" />
                      <span className="text-xs font-semibold text-[#132E35]">{card.lang}</span>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${card.badgeBg}`}>
                      {card.tag}
                    </span>
                  </div>

                  {/* Editorial Serif Score + MBTI */}
                  <div className="mt-5 flex items-baseline gap-2.5">
                    <span className="font-editorial text-[44px] font-semibold leading-none tracking-tight text-[#132E35]">
                      {card.level}
                    </span>
                    <span className="text-lg text-[#C5CDD6]">×</span>
                    <span className="font-code rounded-xl bg-[#F2F4F7] px-3 py-1 text-lg font-bold text-[#132E35]">
                      {card.mbti}
                    </span>
                  </div>

                  <h2 className="mt-3 text-[17px] font-bold tracking-tight text-[#132E35]">
                    {card.title}
                  </h2>

                  {/* Honey / Accent Left-Bar Quote (EchoLingo Signature) */}
                  <div className="mt-3 flex items-stretch gap-3">
                    <span className={`w-1 shrink-0 rounded-full ${card.accentBar}`} />
                    <p className="min-h-[38px] text-[12.5px] leading-relaxed text-[#7F8C99]">
                      {card.quote}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#132E35]/[0.06] pt-3.5 text-[11px] text-[#7F8C99]">
                    <span>测完生成专属外语诊断海报</span>
                    <span className="font-code text-[10.5px] text-[#9BA6B2]">
                      0{idx + 1} / 0{PREVIEW_CARDS.length}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* EchoLingo Centered Pagination Dots Below Card */}
          <div className="mt-3.5 flex items-center justify-center gap-1.5">
            {PREVIEW_CARDS.map((c, idx) => (
              <button
                key={c.mbti}
                type="button"
                aria-label={`查看第 ${idx + 1} 张预览卡`}
                onClick={() => setActiveCard(idx)}
                className={`h-1.5 rounded-full transition-all duration-400 cursor-pointer ${
                  idx === activeCard ? 'w-4 bg-[#FF8A2B]' : 'w-1.5 bg-[#D5DCE4]'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Primary Warm Tangerine Pill CTA */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={handleStartQuizClick}
          className="group flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-4 text-[15px] font-semibold text-white shadow-[0_12px_26px_-8px_rgba(255,138,43,0.52)] transition-all hover:bg-[#ED7B1D] active:scale-[0.985] cursor-pointer"
        >
          <span>立即开始外语测评</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>

        <p className="text-center text-xs text-[#7F8C99]">
          免登录即可出卡 ·{' '}
          <Link
            to="/auth?mode=login"
            className="font-semibold text-[#132E35] underline decoration-[#132E35]/25 underline-offset-4 hover:decoration-[#132E35]"
          >
            老用户直接登录
          </Link>
        </p>
      </div>

      {/* Minimalist Language Picker Modal */}
      {langModalOpen && (
        <div
          onClick={() => setLangModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#132E35]/40 p-4 backdrop-blur-xs sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up w-full max-w-[396px] rounded-[28px] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-[2px] w-3.5 rounded-full bg-[#FF8A2B]" />
                  <span className="text-[11px] font-semibold text-[#7F8C99]">选择语种</span>
                </div>
                <h2 className="font-editorial mt-2 text-[20px] font-semibold tracking-tight text-[#132E35]">
                  选择本次测评的外语
                </h2>
                <p className="mt-1 text-xs text-[#7F8C99]">
                  情景题目与后续 AI 伴学将自动切换为你选定的语种
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLangModalOpen(false)}
                aria-label="关闭语种选择"
                className="rounded-full p-1.5 text-[#7F8C99] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-2.5">
              {TARGET_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleChooseLanguage(lang.code)}
                  className="group flex w-full items-center justify-between gap-3 rounded-[20px] bg-[#F6F7F9] px-4 py-3.5 text-left transition-all hover:bg-[#FFF3E8] active:scale-[0.985] cursor-pointer"
                >
                  <div className="min-w-0 flex-1 border-l-[3px] border-[#F2B950] pl-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-bold tracking-tight text-[#132E35]">
                        {lang.name}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#7F8C99]">
                        {lang.native}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11.5px] text-[#7F8C99]">{lang.desc}</p>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#7F8C99] shadow-2xs transition-colors group-hover:bg-[#FF8A2B] group-hover:text-white">
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Local Cache Detection Modal */}
      {confirmModalOpen && cachedRecord && (
        <div
          onClick={() => setConfirmModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#132E35]/40 p-4 backdrop-blur-xs sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up w-full max-w-[390px] rounded-[28px] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF3E8] text-[#FF8A2B]">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <button
                type="button"
                onClick={() => setConfirmModalOpen(false)}
                aria-label="关闭弹窗"
                className="rounded-full p-1.5 text-[#7F8C99] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 className="mt-4 text-lg font-bold text-[#132E35]">已有测评，是否继续测试？</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#7F8C99]">
              检测到你本地已有
              {cachedRecord.target_language ? (
                <strong className="mx-0.5 text-[#132E35]">
                  {getLanguageMeta(cachedRecord.target_language).name}
                </strong>
              ) : (
                '外语'
              )}
              学习人格测评记录
              {cachedRecord.english_level && cachedRecord.mbti_type ? (
                <>
                  （
                  <strong className="font-code text-[#FF8A2B]">
                    {cachedRecord.english_level} · {cachedRecord.mbti_type}
                  </strong>
                  {cachedRecord.persona_title ? ` ${cachedRecord.persona_title}` : ''}）
                </>
              ) : null}
              。你可以直接查看结果并继续注册保存，或选择语种重新测评。
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmModalOpen(false);
                  setLangModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F2F4F7] py-3 text-sm font-semibold text-[#132E35] transition-colors hover:bg-[#E7EBEF] active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#7F8C99]" />
                <span>测试</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setConfirmModalOpen(false);
                  navigate(`/result/${cachedRecord.assessment_id}`);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF8A2B] py-3 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(255,138,43,0.45)] transition-all hover:bg-[#ED7B1D] active:scale-[0.98] cursor-pointer"
              >
                <span>查看结果</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
