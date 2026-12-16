import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { apiClient, getPendingAssessmentId } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import {
  getLanguageMeta,
  PROFILE_OPTIONS,
  type AssessmentResult,
} from '../types/api';

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'login' ? 'login' : 'register';
  const redirectTarget = searchParams.get('redirect') || '/assistant';

  const navigate = useNavigate();
  const { profile, loading: authLoading, setSessionProfile, refreshProfile } = useAuth();

  const [mode, setMode] = useState<'register' | 'login'>(initialMode);

  useEffect(() => {
    setMode(searchParams.get('mode') === 'login' ? 'login' : 'register');
    setError(null);
  }, [searchParams]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');

  // Optional Personal Features (Interests, English level, goals, pain points — all skippable)
  const [showFeatures, setShowFeatures] = useState(true);
  const [selfLevel, setSelfLevel] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [learningGoal, setLearningGoal] = useState('');
  const [painPoints, setPainPoints] = useState<string[]>([]);
  const [grade, setGrade] = useState('');
  const [majorCategory, setMajorCategory] = useState('');
  const [weeklyHours, setWeeklyHours] = useState('');

  const [pendingId] = useState<string | null>(() => getPendingAssessmentId());
  const [pendingAssessment, setPendingAssessment] = useState<AssessmentResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingId) return;
    let active = true;
    apiClient
      .getAssessment(pendingId)
      .then((res) => {
        if (active) setPendingAssessment(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pendingId]);

  const toggleItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    item: string,
  ) => {
    setter((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let authRes;
      if (mode === 'register') {
        authRes = await apiClient.register({
          username: username.trim(),
          password,
          nickname: nickname.trim() || undefined,
          assessment_id: pendingId,
          profile: showFeatures
            ? {
                self_level: selfLevel || null,
                interests: interests.length > 0 ? interests : null,
                learning_goal: learningGoal || null,
                pain_points: painPoints.length > 0 ? painPoints : null,
                grade: grade || null,
                major_category: majorCategory || null,
                weekly_hours: weeklyHours || null,
              }
            : undefined,
        });
      } else {
        authRes = await apiClient.login({
          username: username.trim(),
          password,
          assessment_id: pendingId,
        });
      }

      if (authRes.full_profile) {
        setSessionProfile(authRes.full_profile);
      } else {
        const loaded = await refreshProfile(authRes.token);
        if (!loaded) {
          throw new Error('登录状态同步失败，请再试一次');
        }
      }
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '认证失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#2B4570]" />
      </div>
    );
  }

  if (profile) {
    return <Navigate to="/assistant" replace />;
  }

  return (
    <main className="flex-1 px-4 pb-10 pt-2">
      {pendingAssessment && (
        <div className="mb-3.5 flex items-center gap-2 rounded-2xl border border-[#1D7A6E]/20 bg-[#1D7A6E]/[0.08] px-3.5 py-2.5 text-xs text-[#16202E]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1D7A6E]" />
          <span>
            将自动绑定你的{getLanguageMeta(pendingAssessment.target_language).name}测评结果{' '}
            <strong className="font-code text-[#294678]">
              {pendingAssessment.english_level} · {pendingAssessment.mbti_type}
            </strong>
          </span>
        </div>
      )}

      <section className="animate-fade-up rounded-[24px] border border-[#16202E]/[0.08] bg-white p-5 shadow-lg shadow-[#16202E]/[0.04]">
        <div className="grid grid-cols-2 rounded-2xl bg-[#F3EFE6] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition-all cursor-pointer ${
              mode === 'register' ? 'bg-white text-[#16202E] shadow-xs' : 'text-[#5A6577]'
            }`}
          >
            注册保存档案
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition-all cursor-pointer ${
              mode === 'login' ? 'bg-white text-[#16202E] shadow-xs' : 'text-[#5A6577]'
            }`}
          >
            已有账号登录
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#16202E]">账号 / 邮箱</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6577]" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3位以上字母/数字/邮箱"
                className="w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5]/70 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#2B4570] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#16202E]">密码</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6577]" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 6 位字符"
                className="w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5]/70 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-[#2B4570] focus:bg-white"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#16202E]">
                昵称 <span className="font-normal text-[#5A6577]">（选填）</span>
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="如：小满"
                className="w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5]/70 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4570] focus:bg-white"
              />
            </div>
          )}

          {/* Optional Personal Features for Personalized AI */}
          {mode === 'register' && (
            <div className="rounded-2xl border border-[#2B4570]/12 bg-[#FAF9F5] p-3.5">
              <button
                type="button"
                onClick={() => setShowFeatures((v) => !v)}
                className="flex w-full items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#2B4570]" />
                  <span className="text-xs font-bold text-[#16202E]">
                    补充个人特征（选填，让 AI 更懂你）
                  </span>
                </div>
                {showFeatures ? (
                  <ChevronUp className="h-4 w-4 text-[#5A6577]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#5A6577]" />
                )}
              </button>

              {showFeatures && (
                <div className="mt-3.5 space-y-3.5 border-t border-[#16202E]/[0.07] pt-3.5">
                  {/* Interests */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[#5A6577]">
                      兴趣爱好（多选，AI 将用你喜欢的话题造例句）
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {PROFILE_OPTIONS.interests.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(setInterests, item)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                            interests.includes(item)
                              ? 'border-[#C4663A] bg-[#C4663A] text-white'
                              : 'border-[#16202E]/12 bg-white text-[#5A6577]'
                          }`}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Self-assessed English Level */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[#5A6577]">
                      当前外语水平自评
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {PROFILE_OPTIONS.selfLevels.map((lv) => (
                        <button
                          key={lv}
                          type="button"
                          onClick={() => setSelfLevel(selfLevel === lv ? '' : lv)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                            selfLevel === lv
                              ? 'border-[#2B4570] bg-[#2B4570] text-white'
                              : 'border-[#16202E]/12 bg-white text-[#5A6577]'
                          }`}
                        >
                          {lv}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Learning Goal */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[#5A6577]">学习目标</p>
                    <div className="flex flex-wrap gap-1.5">
                      {PROFILE_OPTIONS.goals.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setLearningGoal(learningGoal === g ? '' : g)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                            learningGoal === g
                              ? 'border-[#2B4570] bg-[#2B4570] text-white'
                              : 'border-[#16202E]/12 bg-white text-[#5A6577]'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Pain Points */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[#5A6577]">
                      常见痛点（多选）
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {PROFILE_OPTIONS.painPoints.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => toggleItem(setPainPoints, p)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                            painPoints.includes(p)
                              ? 'border-[#1D7A6E] bg-[#1D7A6E] text-white'
                              : 'border-[#16202E]/12 bg-white text-[#5A6577]'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Grade & Major */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="rounded-xl border border-[#16202E]/12 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#2B4570]"
                    >
                      <option value="">年级（选填）</option>
                      {PROFILE_OPTIONS.grades.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <select
                      value={majorCategory}
                      onChange={(e) => setMajorCategory(e.target.value)}
                      className="rounded-xl border border-[#16202E]/12 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#2B4570]"
                    >
                      <option value="">专业大类（选填）</option>
                      {PROFILE_OPTIONS.majors.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Weekly Hours */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {PROFILE_OPTIONS.weeklyHours.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setWeeklyHours(weeklyHours === h ? '' : h)}
                        className={`rounded-lg border py-1.5 text-[11px] font-medium cursor-pointer ${
                          weeklyHours === h
                            ? 'border-[#2B4570] bg-[#2B4570]/10 text-[#2B4570]'
                            : 'border-[#16202E]/12 bg-white text-[#5A6577]'
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#C4663A]/10 px-3 py-2 text-xs text-[#9E4E28]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-3.5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>{mode === 'register' ? '完成注册 · 进入 AI 伴学' : '登录并进入'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-4 space-y-2 border-t border-[#16202E]/[0.06] pt-3.5 text-[11px] text-[#5A6577]">
          <p className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1D7A6E]" />
            <span>个人特征全部可选填，登录后可随时修改或一键清空。</span>
          </p>
          {!pendingAssessment && (
            <p>
              还没测过？{' '}
              <Link to="/quiz" className="font-semibold text-[#2B4570] underline">
                先免登录测一下 →
              </Link>
            </p>
          )}
        </div>
      </section>
    </main>
  );
};
