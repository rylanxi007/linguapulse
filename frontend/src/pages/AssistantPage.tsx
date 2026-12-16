import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Globe2,
  Loader2,
  Play,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { InPageQuizModal } from '../components/InPageQuizModal';
import { MarkdownMessage } from '../components/MarkdownMessage';
import {
  getLanguageMeta,
  PROFILE_OPTIONS,
  TARGET_LANGUAGES,
  type ChatMessage,
  type TargetLanguage,
} from '../types/api';

function getQuickPrompts(lang: TargetLanguage): string[] {
  if (lang === 'ja') {
    return [
      '结合我的兴趣和日语水平，设计一段 3 轮校园/咖啡馆情景对话',
      '按我的等级和性格，给我一份轻松可坚持的 7 天日语开口计划',
      '帮我把「人前で日本語を話すのが怖いです」改得更自然地道',
      '针对我的学习痛点，给我 3 个今天就能开口练日语的小技巧',
    ];
  }
  if (lang === 'es') {
    return [
      '结合我的兴趣和西班牙语水平，设计一段 3 轮校园情景对话',
      '按我的等级和性格，给我一份轻松可坚持的 7 天西语开口计划',
      '帮我把 "Tengo miedo de hablar español en público" 改得更地道',
      '针对我的学习痛点，给我 3 个今天就能开口练西语的小技巧',
    ];
  }
  return [
    '结合我的兴趣爱好和英语水平，设计一段 3 轮校园情景对话',
    '按我的英语等级和性格，给我一个轻松可坚持的 7 天计划',
    '帮我把 "I am afraid of speaking English in public" 改得更地道',
    '针对我的主要痛点，给我 3 个今天就能开口练的微技巧',
  ];
}

interface StreamingChatMessage extends ChatMessage {
  isStreaming?: boolean;
  truncateReason?: string;
}

export const AssistantPage: React.FC = () => {
  const { profile, loading: authLoading, refreshProfile } = useAuth();
  const [messages, setMessages] = useState<StreamingChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileExpanded, setProfileExpanded] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);

  // Edit Modal State
  const [editOpen, setEditOpen] = useState(false);
  const [editNickname, setEditNickname] = useState('');
  const [editTargetLang, setEditTargetLang] = useState<TargetLanguage>('en');
  const [editSelfLevel, setEditSelfLevel] = useState('');
  const [editInterests, setEditInterests] = useState<string[]>([]);
  const [editGoal, setEditGoal] = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editMajor, setEditMajor] = useState('');
  const [editPainPoints, setEditPainPoints] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const needsInstantScrollRef = useRef<boolean>(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    apiClient
      .health()
      .then((h) => setAiConfigured(h.ai_mode === 'llm'))
      .catch(() => setAiConfigured(false));
  }, []);

  // 每次回到 AI 助手页时静默同步最新全站学习足迹（即兴练 / 录音诊断 / 素材库收藏）
  useEffect(() => {
    if (!profile) return;
    void refreshProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    needsInstantScrollRef.current = true;
    setLoadingHistory(true);
    apiClient
      .getChatHistory(30)
      .then((data) => {
        if (active) {
          setMessages(
            data.messages.map((m) => ({
              ...m,
              truncateReason: m.applied_profile?.truncate_reason || undefined,
            })),
          );
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : '加载对话记录失败');
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [profile]);

  // 首次打开直接瞬时定位到最后一条，流式输出期间紧贴底部，绝不从第一句慢慢往下滚
  useLayoutEffect(() => {
    const el = chatScrollRef.current;
    if (!el || loadingHistory) return;
    if (needsInstantScrollRef.current) {
      el.scrollTop = el.scrollHeight;
      needsInstantScrollRef.current = false;
      return;
    }
    el.scrollTop = el.scrollHeight;
  }, [messages, loadingHistory, sending]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const currentLangCode = (
    profile?.profile?.target_language ||
    profile?.latest_assessment?.target_language ||
    'en'
  ) as TargetLanguage;
  const langMeta = getLanguageMeta(currentLangCode);

  const openEditDrawer = () => {
    if (!profile) return;
    setEditNickname(profile.user.nickname || '');
    setEditTargetLang(langMeta.code);
    setEditSelfLevel(profile.profile?.self_level || '');
    setEditInterests(profile.profile?.interests ?? []);
    setEditGoal(profile.profile?.learning_goal || '');
    setEditGrade(profile.profile?.grade || '');
    setEditMajor(profile.profile?.major_category || '');
    setEditPainPoints(profile.profile?.pain_points ?? []);
    setEditOpen(true);
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    setError(null);
    try {
      await apiClient.updateProfile({
        nickname: editNickname.trim() || undefined,
        profile: {
          target_language: editTargetLang,
          self_level: editSelfLevel || null,
          interests: editInterests,
          grade: editGrade || null,
          major_category: editMajor || null,
          learning_goal: editGoal || null,
          pain_points: editPainPoints,
        },
      });
      await refreshProfile();
      setEditOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新资料失败');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleClearProfileData = async () => {
    if (!window.confirm('确定清空你的个人特征资料吗？（基础账号与测评记录保留）')) return;
    setSavingProfile(true);
    try {
      await apiClient.deleteProfile();
      await refreshProfile();
      setEditOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '清空失败');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setSending(false);
    setMessages((prev) =>
      prev.map((m) =>
        m.isStreaming
          ? { ...m, isStreaming: false, truncateReason: '你已手动停止生成' }
          : m,
      ),
    );
  };

  const handleSend = async (customText?: string) => {
    const content = (customText ?? input).trim();
    if (!content || sending) return;
    setError(null);
    setInput('');

    const nowTs = Date.now();
    const tempUserId = `user-${nowTs}`;
    const tempAiId = `ai-stream-${nowTs}`;

    const optimisticUserMsg: StreamingChatMessage = {
      id: tempUserId,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };
    const streamingAiMsg: StreamingChatMessage = {
      id: tempAiId,
      role: 'assistant',
      content: '',
      isStreaming: true,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUserMsg, streamingAiMsg]);
    setSending(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let receivedAnyChunk = false;

    try {
      await apiClient.streamChat(
        content,
        {
          onMeta: ({ applied_profile }) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAiId ? { ...m, applied_profile } : m,
              ),
            );
          },
          onDelta: (chunk) => {
            receivedAnyChunk = true;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAiId ? { ...m, content: m.content + chunk } : m,
              ),
            );
          },
          onDone: (donePayload) => {
            const reason =
              donePayload.truncate_reason ||
              donePayload.applied_profile?.truncate_reason ||
              undefined;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAiId
                  ? {
                      ...m,
                      id: donePayload.message_id || tempAiId,
                      content: donePayload.reply || m.content,
                      applied_profile: donePayload.applied_profile || m.applied_profile,
                      created_at: donePayload.created_at || m.created_at,
                      isStreaming: false,
                      truncateReason: reason,
                    }
                  : m,
              ),
            );
          },
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        const errMsg = err instanceof Error ? err.message : 'AI 回复失败';
        if (!receivedAnyChunk) {
          setMessages((prev) =>
            prev.filter((m) => m.id !== tempUserId && m.id !== tempAiId),
          );
          setInput(content);
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAiId
                ? {
                    ...m,
                    isStreaming: false,
                    truncateReason: `输出中断：${errMsg}`,
                  }
                : m,
            ),
          );
        }
        setError(errMsg);
      }
    } finally {
      abortControllerRef.current = null;
      setSending(false);
    }
  };

  const handleCopyMessage = async (msg: StreamingChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  if (authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#00A896]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
        <div className="w-full rounded-[28px] bg-white p-6 shadow-[0_14px_40px_-14px_rgba(20,30,48,0.12)] ring-1 ring-[#141E30]/[0.06]">
          <img
            src="/logo.jpg"
            alt="语脉 LinguaPulse Logo"
            className="mx-auto h-14 w-14 rounded-2xl object-cover shadow-md ring-1 ring-[#141E30]/[0.06]"
          />
          <h1 className="mt-4 text-lg font-bold text-[#141E30]">登录后开启专属 AI 伴学</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5A6577]">
            AI 会自动读取你的外语语种、能力等级、MBTI 学习人格与兴趣特征，按你的节奏流式陪练。
          </p>
          <div className="mt-5 space-y-2.5">
            <Link
              to="/"
              className="block w-full rounded-2xl bg-[#141E30] py-3 text-sm font-semibold text-white shadow-md hover:bg-[#1E2C45]"
            >
              先做 2 分钟外语趣味测评
            </Link>
            <Link
              to="/auth?mode=login&redirect=/assistant"
              className="block w-full rounded-2xl bg-[#F7F6F2] py-3 text-xs font-semibold text-[#141E30] ring-1 ring-[#141E30]/[0.07]"
            >
              已有账号直接登录
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const assessment = profile.latest_assessment;
  const userInfo = profile.profile;
  const learningSummary = profile.learning_summary;
  const quickPrompts = getQuickPrompts(langMeta.code);
  const hour = new Date().getHours();
  const greetingEn =
    hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.';
  const greetingZh =
    hour < 12 ? '上午好' : hour < 18 ? '下午好' : '晚上好';

  const contextQuickChips = [
    {
      label: '复盘我的练题短板',
      prompt: `请结合我的个人画像，以及我最近在「即兴练」中的录音诊断和计时即兴表达记录，帮我精准复盘当前最大的短板，并给出 3 条可立刻照做的针对性改进建议。`,
    },
    {
      label:
        learningSummary && learningSummary.bookmarked_count > 0
          ? `用收藏素材练对话 (${learningSummary.bookmarked_count})`
          : '用收藏素材练对话',
      prompt: `请读取我在「表达素材库」里收藏或标记为不够熟的句型，结合我的兴趣爱好，把它们自然融入一段 3 轮${langMeta.name}情景对话里带我练习。`,
    },
    {
      label: '定制本周突破计划',
      prompt: `请综合我的${langMeta.name}测评等级、MBTI人格、个人目标、最近练题表现和素材库进度，为我制定一份本周轻松可落地的突破计划。`,
    },
  ];

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Top EchoLingo White Profile Card */}
      <div className="shrink-0 px-4 pb-2 pt-0.5">
        <div className="rounded-[22px] bg-white px-4 py-2.5 shadow-[0_6px_22px_-10px_rgba(19,46,53,0.09)]">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setProfileExpanded((v) => !v)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
            >
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full ${langMeta.accent} px-2.5 py-0.5 text-[10px] font-semibold text-white`}
              >
                <Globe2 className="h-2.5 w-2.5" />
                <span>{langMeta.name}</span>
              </span>

              <div className="flex min-w-0 items-center gap-1.5 truncate text-xs">
                {assessment ? (
                  <span className="font-code font-bold text-[#132E35]">
                    {assessment.english_level} · {assessment.mbti_type}
                  </span>
                ) : (
                  <span className="font-medium text-[#FF8A2B]">未测评</span>
                )}
                {userInfo?.learning_goal && (
                  <span className="truncate text-[#7F8C99]">· {userInfo.learning_goal}</span>
                )}
              </div>

              {profileExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#7F8C99]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7F8C99]" />
              )}
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              {!assessment && (
                <button
                  type="button"
                  onClick={() => setQuizModalOpen(true)}
                  className="rounded-full bg-[#FF8A2B] px-2.5 py-1 text-[10.5px] font-semibold text-white shadow-xs cursor-pointer"
                >
                  去测评
                </button>
              )}
              <button
                type="button"
                onClick={openEditDrawer}
                className="inline-flex items-center gap-1 rounded-full bg-[#F2F4F7] px-2.5 py-1 text-[11px] font-semibold text-[#132E35] transition-colors hover:bg-[#FFF3E8] hover:text-[#E06F12] cursor-pointer"
              >
                <Edit3 className="h-3 w-3 text-[#FF8A2B]" />
                <span>画像</span>
              </button>
            </div>
          </div>

          {profileExpanded && (
            <div className="animate-fade-up mt-2.5 space-y-2 border-t border-[#141E30]/[0.06] pt-2.5 text-[11px] text-[#5A6577]">
              {assessment ? (
                <p className="rounded-xl bg-[#E6F7F5] px-3 py-2 leading-relaxed text-[#006B60]">
                  <strong>{assessment.persona_title}</strong>：{assessment.ai_strategy_hint}
                </p>
              ) : (
                <div className="flex items-center justify-between rounded-xl bg-[#EBF5FF] px-3 py-2">
                  <span className="text-[#141E30]">尚未完成外语人格测评，可直接在当前页测一测</span>
                  <button
                    type="button"
                    onClick={() => setQuizModalOpen(true)}
                    className="shrink-0 font-semibold text-[#2577C8] underline cursor-pointer"
                  >
                    立即测评
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {userInfo?.self_level && (
                  <span className="rounded-full bg-[#F7F6F2] px-2.5 py-0.5 text-[10.5px] font-medium text-[#141E30]">
                    自评：{userInfo.self_level}
                  </span>
                )}
                {userInfo?.interests?.map((i) => (
                  <span
                    key={i}
                    className="rounded-full bg-[#FFF6DE] px-2.5 py-0.5 text-[10.5px] font-medium text-[#9A6700]"
                  >
                    #{i}
                  </span>
                ))}
                {userInfo?.pain_points?.map((p) => (
                  <span
                    key={p}
                    className="rounded-full bg-[#FDEBF0] px-2.5 py-0.5 text-[10.5px] text-[#C62851]"
                  >
                    {p}
                  </span>
                ))}
              </div>

              {/* 全站实时联动数据面板 */}
              {learningSummary && (
                <div className="rounded-2xl bg-[#F6F7F9] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold text-[#7F8C99]">
                    <span>AI 已实时连通全站学习数据</span>
                    <span>对话自动结合引用</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Link
                      to="/impromptu"
                      className="rounded-xl bg-white px-2.5 py-2 text-center shadow-2xs transition-colors hover:bg-[#FFF3E8]"
                    >
                      <div className="font-code text-xs font-bold text-[#132E35]">
                        {learningSummary.oral_count} 次
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#7F8C99]">
                        录音诊断
                        {learningSummary.latest_oral_score !== null
                          ? ` · ${learningSummary.latest_oral_score}分`
                          : ''}
                      </div>
                    </Link>
                    <Link
                      to="/impromptu"
                      className="rounded-xl bg-white px-2.5 py-2 text-center shadow-2xs transition-colors hover:bg-[#FFF3E8]"
                    >
                      <div className="font-code text-xs font-bold text-[#132E35]">
                        {learningSummary.impromptu_count} 次
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#7F8C99]">
                        即兴表达
                        {learningSummary.latest_impromptu_score !== null
                          ? ` · ${learningSummary.latest_impromptu_score}分`
                          : ''}
                      </div>
                    </Link>
                    <Link
                      to="/library"
                      className="rounded-xl bg-white px-2.5 py-2 text-center shadow-2xs transition-colors hover:bg-[#FFF3E8]"
                    >
                      <div className="font-code text-xs font-bold text-[#132E35]">
                        {learningSummary.bookmarked_count} 条
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#7F8C99]">
                        素材收藏
                        {learningSummary.mastered_count > 0
                          ? ` · 掌握${learningSummary.mastered_count}`
                          : ''}
                      </div>
                    </Link>
                  </div>
                  {learningSummary.weak_words.length > 0 && (
                    <p className="mt-2 text-[10.5px] text-[#7F8C99]">
                      近期发音待强化：
                      <span className="font-medium text-[#132E35]">
                        {learningSummary.weak_words.join('、')}
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Honest LLM Configuration Banner */}
        {aiConfigured === false && (
          <div className="mt-2 flex items-start gap-2 rounded-2xl bg-[#FDEBF0] px-3.5 py-2 text-[11px] leading-relaxed text-[#C62851] ring-1 ring-[#EB3E69]/25">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>AI 伴学服务待接入大模型配置，请联系管理员完成配置后使用。</span>
          </div>
        )}
      </div>

      {/* Airy Borderless Chat Stream */}
      <div
        ref={chatScrollRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-1"
      >
        {loadingHistory ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#00A896]" />
          </div>
        ) : messages.length === 0 ? (
          <div className="animate-fade-up pt-3 pb-3">
            {/* EchoLingo Editorial Greeting */}
            <div className="mb-5 px-1">
              <h2 className="font-editorial text-[32px] font-semibold leading-tight tracking-tight text-[#132E35]">
                {greetingEn}
              </h2>
              <p className="mt-1 text-xs text-[#7F8C99]">
                {greetingZh}，{profile.user.nickname}，继续一点点进步（当前：{langMeta.name}伴学）。
              </p>
            </div>

            <div className="mb-2.5 flex items-center gap-2 px-1">
              <span className="h-[2px] w-3.5 rounded-full bg-[#132E35]" />
              <span className="text-xs font-semibold text-[#132E35]">推荐开口话题</span>
            </div>

            <div className="space-y-2.5">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleSend(q)}
                  className="group echo-card flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-all hover:bg-[#FFFDFB] active:scale-[0.985] cursor-pointer"
                >
                  <span className="border-l-[3px] border-[#F2B950] pl-3 text-xs leading-relaxed text-[#132E35]">
                    {q}
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FF8A2B] text-white shadow-xs transition-transform group-hover:translate-x-0.5">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            if (isUser) {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[84%] rounded-[22px] rounded-tr-[6px] bg-[#132E35] px-4 py-2.5 text-[13.5px] leading-[1.65] text-white shadow-[0_8px_20px_-10px_rgba(19,46,53,0.35)] whitespace-pre-wrap break-words">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const isCopied = copiedId === msg.id;
            const msgLangName = msg.applied_profile?.target_language_name || langMeta.name;
            const truncateReason = msg.truncateReason || msg.applied_profile?.truncate_reason;

            return (
              <div key={msg.id} className="flex flex-col items-start">
                <div className="w-full max-w-[96%] rounded-[22px] rounded-tl-[6px] bg-white px-4 py-3.5 shadow-[0_8px_28px_-12px_rgba(20,30,48,0.09)] ring-1 ring-[#141E30]/[0.06]">
                  {/* Refined AI Header with Brand Logo */}
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <img
                        src="/logo.jpg"
                        alt="语脉 AI"
                        className="h-5 w-5 rounded-md object-cover ring-1 ring-[#141E30]/[0.06]"
                      />
                      <span className="text-[11px] font-bold tracking-tight text-[#141E30]">
                        语脉 AI
                      </span>
                      <span className="text-[10px] text-[#5A6577]/75">· {msgLangName}陪练</span>
                    </div>

                    {!msg.isStreaming && msg.content && (
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(msg)}
                        title="复制内容"
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-[#5A6577] transition-colors hover:bg-[#F7F6F2] hover:text-[#141E30] cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3 text-[#00A896]" />
                            <span className="text-[#00A896]">已复制</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>复制</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Rich Formatted Markdown + Live Typewriter */}
                  <MarkdownMessage content={msg.content} isStreaming={msg.isStreaming} />

                  {/* Explicit Truncation Reason Banner + One-Click Continue */}
                  {!msg.isStreaming && truncateReason && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#FFF6DE] px-3 py-2 text-[11px] text-[#8F5F00] ring-1 ring-[#E6A21E]/30">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D48C0A]" />
                        <span className="leading-snug">{truncateReason}</span>
                      </div>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => void handleSend('请接着上一条被截断的位置继续补充完整')}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6A21E] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#CE8E14] disabled:opacity-40 cursor-pointer"
                      >
                        <Play className="h-2.5 w-2.5 fill-white" />
                        <span>继续生成</span>
                      </button>
                    </div>
                  )}

                  {/* Subtle Applied Profile Footer */}
                  {!msg.isStreaming && msg.applied_profile && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#132E35]/[0.06] pt-2.5">
                      <span className="font-code rounded-md bg-[#FFF3E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#D66A12]">
                        {msg.applied_profile.english_level} · {msg.applied_profile.mbti_type}
                      </span>
                      {(msg.applied_profile.strategy_tags ?? []).slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            tag.startsWith('已联动')
                              ? 'bg-[#E9F6F4] text-[#1F6C62]'
                              : 'bg-[#F2F4F7] text-[#5C6B77]'
                          }`}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Error Strip */}
      {error && (
        <div className="mx-4 mb-2 rounded-2xl bg-[#FDEBF0] px-3.5 py-2 text-[11px] text-[#C62851] ring-1 ring-[#EB3E69]/25">
          {error}
        </div>
      )}

      {/* Floating Frosted Pill Composer (spaced cleanly above floating bottom dock) */}
      <div className="shrink-0 px-4 pb-[84px] pt-1">
        {/* 全站联动一键场景指令条 */}
        {!sending && (
          <div className="no-scrollbar mb-2 flex items-center gap-1.5 overflow-x-auto">
            {contextQuickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => void handleSend(chip.prompt)}
                className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-[#132E35] shadow-[0_2px_10px_-4px_rgba(19,46,53,0.1)] ring-1 ring-[#132E35]/[0.06] transition-colors hover:bg-[#FFF3E8] hover:text-[#D66A12] active:scale-95 cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-end gap-2 rounded-[26px] bg-white p-1.5 pl-4 shadow-[0_10px_28px_-8px_rgba(20,30,48,0.12)] ring-1 ring-[#141E30]/[0.08] transition-all focus-within:ring-[#3B9EE3]/60"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={`发一句${langMeta.name}或语言学习问题...`}
            className="max-h-24 flex-1 resize-none bg-transparent py-2 text-[13px] leading-snug text-[#141E30] placeholder:text-[#5A6577]/65 outline-none"
          />

          {sending ? (
            <button
              type="button"
              onClick={handleStopStreaming}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#132E35] text-white shadow-sm transition-transform active:scale-95 cursor-pointer"
              aria-label="停止生成"
              title="停止生成"
            >
              <Square className="h-3 w-3 fill-white" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF8A2B] text-white shadow-[0_6px_16px_-4px_rgba(255,138,43,0.55)] transition-all hover:bg-[#ED7B1D] active:scale-95 disabled:opacity-30 cursor-pointer"
              aria-label="发送"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          )}
        </form>
      </div>

      {/* Edit & Privacy Delete Sheet */}
      {editOpen && (
        <div
          onClick={() => setEditOpen(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#141E30]/45 p-3 backdrop-blur-sm sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up max-h-[85vh] w-full max-w-[410px] overflow-y-auto rounded-[28px] bg-white p-5 shadow-2xl ring-1 ring-[#141E30]/[0.06]"
          >
            <div className="flex items-center justify-between border-b border-[#141E30]/[0.06] pb-3">
              <h3 className="text-sm font-bold text-[#141E30]">管理我的外语学习画像</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-full p-1 text-[#5A6577] hover:bg-[#F7F6F2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {/* Target Language Selector */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-[#5A6577]">目标学习语种</p>
                <div className="grid grid-cols-3 gap-2">
                  {TARGET_LANGUAGES.map((l) => {
                    const active = editTargetLang === l.code;
                    return (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => setEditTargetLang(l.code)}
                        className={`rounded-xl py-2 text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? `${l.accent} text-white shadow-xs`
                            : 'bg-[#F7F6F2] text-[#5A6577] ring-1 ring-[#141E30]/[0.06]'
                        }`}
                      >
                        {l.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                value={editNickname}
                onChange={(e) => setEditNickname(e.target.value)}
                placeholder="展示昵称"
                className="w-full rounded-xl bg-[#F7F6F2] px-3 py-2.5 text-xs text-[#141E30] ring-1 ring-[#141E30]/[0.06] outline-none focus:bg-white focus:ring-[#3B9EE3]"
              />

              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-[#5A6577]">兴趣爱好</p>
                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_OPTIONS.interests.map((item) => {
                    const active = editInterests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setEditInterests((prev) =>
                            prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#E6A21E] text-white'
                            : 'bg-[#F7F6F2] text-[#5A6577] ring-1 ring-[#141E30]/[0.06]'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <select
                value={editSelfLevel}
                onChange={(e) => setEditSelfLevel(e.target.value)}
                className="w-full rounded-xl bg-[#F7F6F2] px-3 py-2.5 text-xs ring-1 ring-[#141E30]/[0.06]"
              >
                <option value="">自评外语水平（选填）</option>
                {PROFILE_OPTIONS.selfLevels.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={editGrade}
                  onChange={(e) => setEditGrade(e.target.value)}
                  className="rounded-xl bg-[#F7F6F2] px-3 py-2.5 text-xs ring-1 ring-[#141E30]/[0.06]"
                >
                  <option value="">年级（选填）</option>
                  {PROFILE_OPTIONS.grades.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <select
                  value={editMajor}
                  onChange={(e) => setEditMajor(e.target.value)}
                  className="rounded-xl bg-[#F7F6F2] px-3 py-2.5 text-xs ring-1 ring-[#141E30]/[0.06]"
                >
                  <option value="">专业（选填）</option>
                  {PROFILE_OPTIONS.majors.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={editGoal}
                onChange={(e) => setEditGoal(e.target.value)}
                className="w-full rounded-xl bg-[#F7F6F2] px-3 py-2.5 text-xs ring-1 ring-[#141E30]/[0.06]"
              >
                <option value="">学习目标（通用）</option>
                {PROFILE_OPTIONS.goals.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-[#5A6577]">常见痛点</p>
                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_OPTIONS.painPoints.map((p) => {
                    const active = editPainPoints.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          setEditPainPoints((prev) =>
                            prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p],
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#EB3E69] text-white'
                            : 'bg-[#F7F6F2] text-[#5A6577] ring-1 ring-[#141E30]/[0.06]'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#141E30]/[0.06] pt-3.5">
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => void handleClearProfileData()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#EB3E69] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>清空个人特征</span>
              </button>
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => void handleSaveProfile()}
                className="rounded-full bg-[#141E30] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1E2C45] cursor-pointer"
              >
                {savingProfile ? '保存中...' : '保存修改'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Page Assessment Modal */}
      <InPageQuizModal
        open={quizModalOpen}
        initialLang={langMeta.code}
        onClose={() => setQuizModalOpen(false)}
        onCompleted={async () => {
          await refreshProfile();
        }}
      />
    </main>
  );
};
