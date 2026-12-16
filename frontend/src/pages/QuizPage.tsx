import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, Shuffle, Sparkles } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { getLanguageMeta, type AssessmentQuestion, type TargetLanguage } from '../types/api';

function parseLangParam(raw: string | null): TargetLanguage {
  if (raw === 'ja' || raw === 'es' || raw === 'en') return raw;
  return 'en';
}

export const QuizPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile, loading: authLoading } = useAuth();

  const targetLang = parseLangParam(searchParams.get('lang'));
  const langMeta = getLanguageMeta(targetLang);

  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [totalPool, setTotalPool] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const loadQuestions = useCallback(async (lang: TargetLanguage) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getQuestions(lang);
      setQuestions(data.questions);
      setTotalPool(data.total_pool);
      setCurrentIdx(0);
      setAnswers({});
    } catch (err) {
      setError(err instanceof Error ? err.message : '题库加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || profile) return;
    void loadQuestions(targetLang);
  }, [authLoading, profile, targetLang, loadQuestions]);

  if (authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#294678]" />
      </div>
    );
  }

  // 已登录老用户没有测评入口，直接跳转 AI 主界面
  if (profile) {
    return <Navigate to="/assistant" replace />;
  }

  const currentQuestion = questions[currentIdx];
  const total = questions.length;
  const answeredCount = Object.keys(answers).length;

  const handleSelectOption = (questionId: string, optionKey: string) => {
    const nextAnswers = { ...answers, [questionId]: optionKey };
    setAnswers(nextAnswers);
    if (currentIdx < total - 1) {
      window.setTimeout(() => {
        setCurrentIdx((idx) => Math.min(idx + 1, total - 1));
      }, 220);
    }
  };

  const handleSubmit = async () => {
    if (answeredCount < total) {
      setError('请先完成所有题目');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const payload = questions.map((q) => ({
        question_id: q.id,
        selected_key: answers[q.id],
      }));
      const result = await apiClient.submitAssessment(payload, targetLang);
      navigate(`/result/${result.assessment_id}`, { state: { result } });
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败，请重试');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-5 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#294678]" />
        <p className="mt-3 text-xs text-[#5A6577]">
          正在为你随机抽取{langMeta.name}校园情景题...
        </p>
      </div>
    );
  }

  if (submitting) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#FF8A2B] text-white shadow-[0_12px_28px_-6px_rgba(255,138,43,0.45)]">
          <Sparkles className="h-7 w-7 animate-pulse text-white" />
        </div>
        <h2 className="mt-4 text-base font-bold text-[#131D2E]">语脉 AI 正在深度分析你的作答</h2>
        <p className="mt-1.5 max-w-[265px] text-xs leading-relaxed text-[#5A6577]">
          正在结合你在 8 个{langMeta.name}情景中的真实选择，实时生成专属学习人格与伴学策略...
        </p>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-5 text-center">
        <p className="text-xs text-[#C96A3B]">{error || '暂无可用测评题目'}</p>
        <button
          type="button"
          onClick={() => void loadQuestions(targetLang)}
          className="mt-4 rounded-2xl bg-[#131D2E] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          重试
        </button>
      </div>
    );
  }

  const selectedKey = answers[currentQuestion.id];
  const isLast = currentIdx === total - 1;
  const stemText = currentQuestion.prompt_zh?.trim() || currentQuestion.prompt_en?.trim() || '';

  return (
    <main className="flex flex-1 flex-col justify-between px-5 pb-7 pt-2">
      <div>
        {/* Segmented Step Progress */}
        <div className="flex items-center gap-1.5">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                idx < currentIdx
                  ? 'bg-[#FF8A2B]'
                  : idx === currentIdx
                    ? 'bg-[#132E35]'
                    : 'bg-[#132E35]/10'
              }`}
            />
          ))}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#5A6577]">
          <span className="font-code font-semibold text-[#131D2E]">
            {String(currentIdx + 1).padStart(2, '0')}
            <span className="font-normal text-[#5A6577]"> / {String(total).padStart(2, '0')}</span>
          </span>

          {currentIdx === 0 && answeredCount === 0 ? (
            <button
              type="button"
              onClick={() => void loadQuestions(targetLang)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#294678] hover:opacity-80 cursor-pointer"
            >
              <Shuffle className="h-3 w-3" />
              <span>换一组情景{totalPool ? `（${totalPool} 选 ${total}）` : ''}</span>
            </button>
          ) : (
            <span>按第一直觉选择即可</span>
          )}
        </div>

        {/* Question Prompt */}
        <section key={currentQuestion.id} className="animate-fade-up mt-4">
          <div className="inline-flex items-center rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#131D2E] shadow-[0_2px_10px_-4px_rgba(19,29,46,0.08)] ring-1 ring-[#16202E]/[0.05]">
            {currentQuestion.scenario}
          </div>

          <h1 className="mt-3.5 text-[18px] font-bold leading-[1.52] text-[#131D2E]">
            {stemText}
          </h1>

          {/* Tactile Mobile Option Cards */}
          <div className="mt-5 space-y-2.5">
            {currentQuestion.options.map((opt) => {
              const active = selectedKey === opt.key;
              const primaryLabel = opt.text_zh?.trim() || opt.text_en?.trim() || '';
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectOption(currentQuestion.id, opt.key)}
                  className={`flex w-full items-start gap-3 rounded-[20px] p-4 text-left transition-all duration-200 active:scale-[0.985] cursor-pointer ${
                    active
                      ? 'bg-[#FFF3E8] ring-2 ring-[#FF8A2B] shadow-[0_8px_20px_-8px_rgba(255,138,43,0.22)]'
                      : 'bg-white shadow-[0_6px_18px_-8px_rgba(19,46,53,0.08)] hover:ring-1 hover:ring-[#FF8A2B]/40'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-code text-[11px] font-semibold transition-colors ${
                      active ? 'bg-[#FF8A2B] text-white' : 'bg-[#F2F4F7] text-[#7F8C99]'
                    }`}
                  >
                    {active ? <Check className="h-3 w-3" /> : opt.key}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium leading-relaxed text-[#131D2E]">
                      {primaryLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {error && (
          <p className="mt-3 rounded-2xl bg-[#C96A3B]/10 px-3.5 py-2 text-xs text-[#A44F27]">
            {error}
          </p>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="mt-6 flex items-center justify-between pt-2">
        <button
          type="button"
          disabled={currentIdx === 0}
          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#5A6577] ring-1 ring-[#16202E]/[0.06] disabled:opacity-30 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>上一题</span>
        </button>

        {isLast && (
          <button
            type="button"
            disabled={answeredCount < total}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FF8A2B] px-6 py-3 text-xs font-semibold text-white shadow-[0_10px_24px_-6px_rgba(255,138,43,0.5)] transition-all hover:bg-[#ED7B1D] active:scale-95 disabled:opacity-35 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#9DF1E4]" />
            <span>生成我的{langMeta.name}人格卡</span>
          </button>
        )}
      </div>
    </main>
  );
};
