import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Globe2, Loader2, Shuffle, Sparkles, X } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import {
  getLanguageMeta,
  TARGET_LANGUAGES,
  type AssessmentQuestion,
  type AssessmentResult,
  type TargetLanguage,
} from '../types/api';

interface InPageQuizModalProps {
  open: boolean;
  initialLang?: TargetLanguage;
  onClose: () => void;
  onCompleted: (result: AssessmentResult) => Promise<void> | void;
}

export const InPageQuizModal: React.FC<InPageQuizModalProps> = ({
  open,
  initialLang = 'en',
  onClose,
  onCompleted,
}) => {
  const [targetLang, setTargetLang] = useState<TargetLanguage>(initialLang);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [totalPool, setTotalPool] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const langMeta = getLanguageMeta(targetLang);

  const loadQuestions = useCallback(async (lang: TargetLanguage) => {
    setLoading(true);
    setError(null);
    setResult(null);
    setCurrentIdx(0);
    setAnswers({});
    try {
      const data = await apiClient.getQuestions(lang);
      setQuestions(data.questions);
      setTotalPool(data.total_pool);
    } catch (err) {
      setError(err instanceof Error ? err.message : '题库加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadQuestions(targetLang);
    }
  }, [open, targetLang, loadQuestions]);

  if (!open) return null;

  const total = questions.length;
  const currentQuestion = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const selectedKey = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isLast = total > 0 && currentIdx === total - 1;

  const handleSelectOption = (questionId: string, optionKey: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionKey }));
    if (currentIdx < total - 1) {
      window.setTimeout(() => {
        setCurrentIdx((idx) => Math.min(idx + 1, total - 1));
      }, 220);
    }
  };

  const handleSubmit = async () => {
    if (answeredCount < total) return;
    setError(null);
    setSubmitting(true);
    try {
      const payload = questions.map((q) => ({
        question_id: q.id,
        selected_key: answers[q.id],
      }));
      const res = await apiClient.submitAssessment(payload, targetLang);
      setResult(res);
      await onCompleted(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#131D2E]/45 p-3 backdrop-blur-sm sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-up flex max-h-[88vh] w-full max-w-[420px] flex-col overflow-hidden rounded-[28px] bg-[#F6F4EF] shadow-2xl ring-1 ring-[#16202E]/[0.06]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#16202E]/[0.06] bg-white/95 px-5 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#294678]" />
            <h3 className="text-sm font-bold text-[#131D2E]">外语学习人格快速测评</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭测评弹窗"
            className="rounded-full p-1 text-[#5A6577] hover:bg-[#16202E]/[0.06] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* Language Switcher Bar */}
          {!result && !submitting && (
            <div className="mb-3.5 flex items-center justify-between">
              <div className="inline-flex items-center gap-1 rounded-full bg-white p-1 shadow-2xs ring-1 ring-[#16202E]/[0.06]">
                {TARGET_LANGUAGES.map((l) => {
                  const active = l.code === targetLang;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setTargetLang(l.code)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                        active ? 'bg-[#131D2E] text-white' : 'text-[#5A6577] hover:text-[#131D2E]'
                      }`}
                    >
                      {active && <Globe2 className="h-3 w-3 text-[#9DF1E4]" />}
                      <span>{l.name}</span>
                    </button>
                  );
                })}
              </div>
              <span className="font-code text-[11px] font-semibold text-[#5A6577]">
                {langMeta.badge}
              </span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-[#294678]" />
              <p className="mt-2.5 text-xs text-[#5A6577]">
                正在随机抽取{langMeta.name}校园情景题...
              </p>
            </div>
          ) : submitting ? (
            <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
              <Sparkles className="h-7 w-7 animate-pulse text-[#294678]" />
              <p className="mt-3 text-sm font-bold text-[#131D2E]">语脉 AI 正在实时解读你的作答</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A6577]">
                正在为你定制专属{langMeta.name}人格称号、分析摘要与伴学策略，完成后自动同步...
              </p>
            </div>
          ) : result ? (
            <div className="animate-fade-up space-y-4">
              <div className="rounded-[24px] bg-[#00A896] p-5 text-white shadow-lg">
                <p className="font-code text-[10px] tracking-[0.18em] text-white/75 uppercase">
                  已同步 · {getLanguageMeta(result.target_language || targetLang).name}伴学画像
                </p>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="font-editorial text-3xl font-semibold">
                    {result.english_level}
                  </span>
                  <span className="text-white/40">×</span>
                  <span className="font-code rounded-lg bg-white/18 px-2.5 py-0.5 text-base font-semibold">
                    {result.mbti_type}
                  </span>
                  <span className="ml-auto font-code text-sm text-white/90">
                    {result.english_score} 分
                  </span>
                </div>
                <h4 className="mt-2 text-base font-bold">{result.persona_title}</h4>
              </div>

              <div className="rounded-2xl bg-white p-4 text-xs leading-relaxed text-[#131D2E] ring-1 ring-[#16202E]/[0.05]">
                <p>{result.persona_summary}</p>
                <div className="mt-2.5 rounded-xl bg-[#1B7D71]/[0.08] px-3 py-2 text-[11px] text-[#145C54]">
                  <strong>AI 已启用策略：</strong>
                  {result.ai_strategy_hint}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl bg-[#141E30] py-3.5 text-sm font-semibold text-white shadow-md hover:bg-[#1E2C45] cursor-pointer"
              >
                完成并返回 AI 对话
              </button>
            </div>
          ) : currentQuestion ? (
            <div>
              {/* Progress */}
              <div className="flex items-center gap-1.5">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`h-1 flex-1 rounded-full transition-all ${
                      idx < currentIdx
                        ? 'bg-[#1B7D71]'
                        : idx === currentIdx
                          ? 'bg-[#294678]'
                          : 'bg-[#131D2E]/10'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] text-[#5A6577]">
                <span className="font-code font-semibold text-[#131D2E]">
                  Q{currentIdx + 1} / {total}
                </span>
                {currentIdx === 0 && answeredCount === 0 ? (
                  <button
                    type="button"
                    onClick={() => void loadQuestions(targetLang)}
                    className="inline-flex items-center gap-1 font-medium text-[#294678] cursor-pointer"
                  >
                    <Shuffle className="h-3 w-3" />
                    <span>换一组{totalPool ? `（${totalPool}选${total}）` : ''}</span>
                  </button>
                ) : (
                  <span>按直觉选择即可</span>
                )}
              </div>

              <div key={currentQuestion.id} className="animate-fade-up mt-3.5">
                <div className="inline-flex rounded-xl bg-white px-2.5 py-1 text-xs font-semibold text-[#131D2E] ring-1 ring-[#16202E]/[0.05]">
                  {currentQuestion.scenario}
                </div>
                <p className="mt-2.5 text-[15px] font-bold leading-relaxed text-[#131D2E]">
                  {currentQuestion.prompt_zh?.trim() || currentQuestion.prompt_en?.trim()}
                </p>

                <div className="mt-4 space-y-2">
                  {currentQuestion.options.map((opt) => {
                    const active = selectedKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectOption(currentQuestion.id, opt.key)}
                        className={`flex w-full items-start gap-2.5 rounded-2xl p-3 text-left transition-all active:scale-[0.985] cursor-pointer ${
                          active
                            ? 'bg-[#294678]/[0.08] ring-2 ring-[#294678]'
                            : 'bg-white ring-1 ring-[#16202E]/[0.06] hover:ring-[#294678]/30'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-code text-[11px] font-semibold ${
                            active ? 'bg-[#294678] text-white' : 'bg-[#F3EFE7] text-[#5A6577]'
                          }`}
                        >
                          {active ? <Check className="h-3 w-3" /> : opt.key}
                        </span>
                        <span className="text-xs font-medium leading-relaxed text-[#131D2E]">
                          {opt.text_zh?.trim() || opt.text_en?.trim()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <p className="mt-3 rounded-xl bg-[#C96A3B]/10 px-3 py-2 text-xs text-[#9E4E28]">
                  {error}
                </p>
              )}

              <div className="mt-5 flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#5A6577] ring-1 ring-[#16202E]/[0.06] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>上一题</span>
                </button>

                {isLast && (
                  <button
                    type="button"
                    disabled={answeredCount < total}
                    onClick={() => void handleSubmit()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#00A896] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#008F80] disabled:opacity-35 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#9DF1E4]" />
                    <span>提交并同步到 AI</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-[#C96A3B]">
              {error || '题库加载异常'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
