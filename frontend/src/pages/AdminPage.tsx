import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  MessageSquareText,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import {
  getLanguageMeta,
  PROFILE_OPTIONS,
  TARGET_LANGUAGES,
  type AdminAssessmentsData,
  type AdminContentData,
  type AdminLLMConfig,
  type AdminLLMTestResult,
  type AdminSOEConfig,
  type AdminSOETestResult,
  type AdminStatsData,
  type AdminUserDetailData,
  type AdminUsersData,
  type AdminUsersQuery,
  type TargetLanguage,
} from '../types/api';

type AdminTab = 'users' | 'llm' | 'content' | 'assessments';

const LLM_PRESETS = [
  {
    name: 'DeepSeek',
    base_url: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    name: '通义千问 Qwen',
    base_url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  {
    name: '硅基流动 SiliconFlow',
    base_url: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
  },
  {
    name: 'OpenAI',
    base_url: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    name: '智谱 GLM',
    base_url: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
  },
];

export const AdminPage: React.FC = () => {
  const { profile, loading: authLoading, refreshProfile } = useAuth();
  const isAdmin = profile?.user.role === 'admin';

  // Dedicated Admin Login State
  const [adminUser, setAdminUser] = useState('admin');
  const [adminPass, setAdminPass] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginErr, setLoginErr] = useState<string | null>(null);

  // Active Tab
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Stats + Users
  const [stats, setStats] = useState<AdminStatsData | null>(null);
  const [usersData, setUsersData] = useState<AdminUsersData | null>(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [targetLanguage, setTargetLanguage] = useState('');
  const [englishLevel, setEnglishLevel] = useState('');
  const [mbtiType, setMbtiType] = useState('');
  const [learningGoal, setLearningGoal] = useState('');
  const [interest, setInterest] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);

  // User Detail Drawer
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [userDetail, setUserDetail] = useState<AdminUserDetailData | null>(null);

  // LLM Config State
  const [llmConfig, setLlmConfig] = useState<AdminLLMConfig | null>(null);
  const [llmBaseUrl, setLlmBaseUrl] = useState('');
  const [llmApiKeyInput, setLlmApiKeyInput] = useState('');
  const [llmModel, setLlmModel] = useState('');
  const [llmTemp, setLlmTemp] = useState(0.7);
  const [llmMaxTokens, setLlmMaxTokens] = useState(2048);
  const [llmHistory, setLlmHistory] = useState(8);
  const [llmTimeout, setLlmTimeout] = useState(30);
  const [llmPromptExtra, setLlmPromptExtra] = useState('');
  const [llmSaving, setLlmSaving] = useState(false);
  const [llmTesting, setLlmTesting] = useState(false);
  const [llmTestResult, setLlmTestResult] = useState<AdminLLMTestResult | null>(null);

  // Tencent SOE Config State
  const [soeConfig, setSoeConfig] = useState<AdminSOEConfig | null>(null);
  const [soeSecretIdInput, setSoeSecretIdInput] = useState('');
  const [soeSecretKeyInput, setSoeSecretKeyInput] = useState('');
  const [soeAppId, setSoeAppId] = useState('');
  const [soeRegion, setSoeRegion] = useState('ap-guangzhou');
  const [soeScoreCoeff, setSoeScoreCoeff] = useState(2.0);
  const [soeSaving, setSoeSaving] = useState(false);
  const [soeTesting, setSoeTesting] = useState(false);
  const [soeTestResult, setSoeTestResult] = useState<AdminSOETestResult | null>(null);

  // Assessments Secondary Tab
  const [assessmentsData, setAssessmentsData] = useState<AdminAssessmentsData | null>(null);
  const [assessPage, setAssessPage] = useState(1);
  const [assessLangFilter, setAssessLangFilter] = useState('');
  const [previewLang, setPreviewLang] = useState<TargetLanguage>('en');

  // Content (Materials & Impromptu Topics) Management Tab
  const [contentData, setContentData] = useState<AdminContentData | null>(null);
  const [contentLangFilter, setContentLangFilter] = useState('');
  const [newMatLang, setNewMatLang] = useState<TargetLanguage>('en');
  const [newMatTopic, setNewMatTopic] = useState('课堂展示');
  const [newMatCat, setNewMatCat] = useState('课堂句式');
  const [newMatLevel, setNewMatLevel] = useState('B1');
  const [newMatEn, setNewMatEn] = useState('');
  const [newMatZh, setNewMatZh] = useState('');
  const [newTopicLang, setNewTopicLang] = useState<TargetLanguage>('en');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicPrompt, setNewTopicPrompt] = useState('');
  const [newTopicScene, setNewTopicScene] = useState('校园日常');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const currentQuery = useCallback(
    (): AdminUsersQuery => ({
      page,
      page_size: 10,
      target_language: targetLanguage || undefined,
      english_level: englishLevel || undefined,
      mbti_type: mbtiType.trim() || undefined,
      learning_goal: learningGoal || undefined,
      interest: interest || undefined,
      keyword: keyword.trim() || undefined,
    }),
    [page, targetLanguage, englishLevel, mbtiType, learningGoal, interest, keyword],
  );

  const loadOverviewAndUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    setGlobalError(null);
    try {
      const [s, u] = await Promise.all([
        apiClient.getAdminStats(),
        apiClient.getAdminUsers(currentQuery()),
      ]);
      setStats(s);
      setUsersData(u);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '加载后台数据失败');
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin, currentQuery]);

  const loadLLMConfig = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [cfg, soe] = await Promise.all([
        apiClient.getAdminLLMConfig(),
        apiClient.getAdminSOEConfig(),
      ]);
      setLlmConfig(cfg);
      setLlmBaseUrl(cfg.base_url);
      setLlmModel(cfg.model);
      setLlmTemp(cfg.temperature);
      setLlmMaxTokens(cfg.max_tokens);
      setLlmHistory(cfg.history_messages);
      setLlmTimeout(cfg.timeout);
      setLlmPromptExtra(cfg.system_prompt_extra);
      setLlmApiKeyInput('');

      setSoeConfig(soe);
      setSoeAppId(soe.soe_app_id);
      setSoeRegion(soe.region);
      setSoeScoreCoeff(soe.score_coeff);
      setSoeSecretIdInput('');
      setSoeSecretKeyInput('');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '加载 AI / 语音配置失败');
    }
  }, [isAdmin]);

  const loadAssessments = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const data = await apiClient.getAdminAssessments(
        assessPage,
        10,
        assessLangFilter || undefined,
        previewLang,
      );
      setAssessmentsData(data);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '加载测评记录失败');
    }
  }, [isAdmin, assessPage, assessLangFilter, previewLang]);

  const loadContent = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const data = await apiClient.getAdminContent(contentLangFilter || undefined);
      setContentData(data);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '加载素材与话题库失败');
    }
  }, [isAdmin, contentLangFilter]);

  useEffect(() => {
    void loadOverviewAndUsers();
  }, [loadOverviewAndUsers]);

  useEffect(() => {
    if (isAdmin) void loadLLMConfig();
  }, [isAdmin, loadLLMConfig]);

  useEffect(() => {
    if (isAdmin && activeTab === 'assessments') void loadAssessments();
    if (isAdmin && activeTab === 'content') void loadContent();
  }, [isAdmin, activeTab, loadAssessments, loadContent]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr(null);
    setLoginBusy(true);
    try {
      const res = await apiClient.login({ username: adminUser.trim(), password: adminPass });
      if (res.user.role !== 'admin') {
        setLoginErr('该账号不是管理员账号，无法进入后台');
        return;
      }
      await refreshProfile();
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : '登录失败');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleSaveLLM = async (e: React.FormEvent) => {
    e.preventDefault();
    setLlmSaving(true);
    setGlobalError(null);
    setLlmTestResult(null);
    try {
      const updated = await apiClient.updateAdminLLMConfig({
        base_url: llmBaseUrl.trim(),
        api_key: llmApiKeyInput.trim() || undefined,
        model: llmModel.trim(),
        temperature: llmTemp,
        max_tokens: llmMaxTokens,
        history_messages: llmHistory,
        timeout: llmTimeout,
        system_prompt_extra: llmPromptExtra,
      });
      setLlmConfig(updated);
      setLlmApiKeyInput('');
      await loadOverviewAndUsers();
      showToast('大模型配置已保存并立即生效（无需重启服务）');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '保存大模型配置失败');
    } finally {
      setLlmSaving(false);
    }
  };

  const handleClearApiKey = async () => {
    if (!window.confirm('确定清空当前保存的大模型 API Key 吗？')) return;
    setLlmSaving(true);
    setGlobalError(null);
    try {
      const updated = await apiClient.updateAdminLLMConfig({ clear_api_key: true });
      setLlmConfig(updated);
      setLlmTestResult(null);
      await loadOverviewAndUsers();
      showToast('已清空 API Key');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '清空失败');
    } finally {
      setLlmSaving(false);
    }
  };

  const handleTestLLM = async () => {
    setLlmTesting(true);
    setGlobalError(null);
    setLlmTestResult(null);
    try {
      const res = await apiClient.testAdminLLMConfig();
      setLlmTestResult(res);
      showToast(`连通测试成功（耗时 ${res.latency_ms} ms）`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '连通测试失败');
    } finally {
      setLlmTesting(false);
    }
  };

  const handleSaveSOE = async (e: React.FormEvent) => {
    e.preventDefault();
    setSoeSaving(true);
    setGlobalError(null);
    setSoeTestResult(null);
    try {
      const updated = await apiClient.updateAdminSOEConfig({
        secret_id: soeSecretIdInput.trim() || undefined,
        secret_key: soeSecretKeyInput.trim() || undefined,
        soe_app_id: soeAppId.trim(),
        region: soeRegion.trim() || 'ap-guangzhou',
        score_coeff: soeScoreCoeff,
      });
      setSoeConfig(updated);
      setSoeSecretIdInput('');
      setSoeSecretKeyInput('');
      showToast('腾讯云口语评测（SOE）配置已保存并立即生效');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '保存腾讯 SOE 配置失败');
    } finally {
      setSoeSaving(false);
    }
  };

  const handleClearSOEKeys = async () => {
    if (!window.confirm('确定清空当前保存的腾讯云 SecretId / SecretKey 吗？')) return;
    setSoeSaving(true);
    try {
      const updated = await apiClient.updateAdminSOEConfig({ clear_keys: true });
      setSoeConfig(updated);
      setSoeTestResult(null);
      showToast('已清空腾讯云 SOE 密钥');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '清空失败');
    } finally {
      setSoeSaving(false);
    }
  };

  const handleTestSOE = async () => {
    setSoeTesting(true);
    setGlobalError(null);
    setSoeTestResult(null);
    try {
      const res = await apiClient.testAdminSOEConfig();
      setSoeTestResult(res);
      showToast(`腾讯云 SOE 连通测试成功（耗时 ${res.latency_ms} ms）`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '腾讯云 SOE 连通失败');
    } finally {
      setSoeTesting(false);
    }
  };

  const handleOpenUserDetail = async (userId: number | string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setUserDetail(null);
    try {
      const data = await apiClient.getAdminUserDetail(userId);
      setUserDetail(data);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '获取用户详情失败');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleResetPassword = async (userId: number | string, username: string) => {
    const newPwd = window.prompt(`为用户 @${username} 设置新密码（至少 6 位）：`);
    if (!newPwd) return;
    if (newPwd.length < 6) {
      setGlobalError('新密码至少需要 6 位');
      return;
    }
    try {
      await apiClient.resetAdminUserPassword(userId, newPwd);
      showToast(`已重置 @${username} 的登录密码`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '重置密码失败');
    }
  };

  const handleDeleteUser = async (userId: number | string, username: string) => {
    if (!window.confirm(`确定删除用户 @${username} 及其画像和对话记录吗？此操作不可恢复。`)) {
      return;
    }
    try {
      await apiClient.deleteAdminUser(userId);
      if (userDetail?.user.id === userId) setDetailOpen(false);
      await loadOverviewAndUsers();
      showToast(`已删除用户 @${username}`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '删除用户失败');
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await apiClient.exportAdminCsv(currentQuery());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `LinguaPulse_语脉_用户数据_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '导出 CSV 失败');
    } finally {
      setExporting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#2B4570]" />
      </div>
    );
  }

  // Independent Admin Login Gate (Completely isolated from C-end /auth)
  if (!isAdmin) {
    return (
      <main className="mx-auto flex min-h-[78vh] max-w-md items-center px-4">
        <div className="w-full rounded-[24px] border border-[#16202E]/[0.08] bg-white p-8 shadow-xl shadow-[#16202E]/[0.05]">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#16202E] text-white">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#16202E]">语脉 · 管理员登录</h1>
          <p className="mt-1 text-xs text-[#5A6577]">
            独立后台入口：配置大模型 API、管理用户账号与真实对话记录
          </p>

          <form onSubmit={(e) => void handleAdminLogin(e)} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#16202E]">管理员账号</label>
              <input
                type="text"
                required
                value={adminUser}
                onChange={(e) => setAdminUser(e.target.value)}
                className="w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4570] focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#16202E]">密码</label>
              <input
                type="password"
                required
                value={adminPass}
                onChange={(e) => setAdminPass(e.target.value)}
                placeholder="请输入管理员密码"
                className="w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4570] focus:bg-white"
              />
            </div>

            {loginErr && (
              <div className="rounded-xl bg-[#C4663A]/10 px-3 py-2 text-xs text-[#9E4E28]">
                {loginErr}
              </div>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16202E] py-3 text-sm font-semibold text-white hover:bg-[#2B4570] disabled:opacity-60 cursor-pointer"
            >
              {loginBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : '登录管理后台'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const totalPages = usersData ? Math.max(1, Math.ceil(usersData.total / usersData.page_size)) : 1;

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
      {/* Operational KPI Strip — Focused on Users, AI Usage & Model Health */}
      {stats && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A6577]">真实注册用户</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2B4570]/10 text-[#2B4570]">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="font-code text-2xl font-bold text-[#16202E]">
                {stats.overview.registered_users}
              </span>
              <span className="text-xs text-[#5A6577]">位</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A6577]">AI 累计对话轮次</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1D7A6E]/10 text-[#1D7A6E]">
                <MessageSquareText className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="font-code text-2xl font-bold text-[#16202E]">
                {stats.overview.total_chat_turns}
              </span>
              <span className="text-xs text-[#5A6577]">轮真实对话</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A6577]">已完善特征画像</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C4663A]/10 text-[#C4663A]">
                <UserCheck className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="font-code text-2xl font-bold text-[#16202E]">
                {stats.overview.completed_profiles_count}
              </span>
              <span className="text-xs text-[#5A6577]">份</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('llm')}
            className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 text-left shadow-2xs transition-colors hover:border-[#2B4570]/40 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A6577]">大模型接入状态</span>
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                  stats.overview.llm_configured
                    ? 'bg-[#1D7A6E]/12 text-[#1D7A6E]'
                    : 'bg-[#C4663A]/12 text-[#C4663A]'
                }`}
              >
                <Cpu className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  stats.overview.llm_configured ? 'bg-[#1D7A6E]' : 'bg-[#C4663A]'
                }`}
              />
              <span className="truncate text-sm font-bold text-[#16202E]">
                {stats.overview.llm_configured
                  ? stats.overview.llm_model || '已配置'
                  : '未配置（点此配置）'}
              </span>
            </div>
          </button>
        </section>
      )}

      {/* Workspace Tabs */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#16202E]/[0.08] pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'users' as AdminTab, label: '用户与对话管理', icon: Users },
            { id: 'llm' as AdminTab, label: 'AI 与腾讯口语配置', icon: Bot },
            { id: 'content' as AdminTab, label: '素材与话题库', icon: Layers },
            { id: 'assessments' as AdminTab, label: '测评记录与题库', icon: BookOpen },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === id
                  ? 'bg-[#16202E] text-white shadow-xs'
                  : 'bg-white text-[#5A6577] border border-[#16202E]/10 hover:text-[#16202E]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            void loadOverviewAndUsers();
            if (activeTab === 'llm') void loadLLMConfig();
            if (activeTab === 'assessments') void loadAssessments();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#16202E]/12 bg-white px-3.5 py-2 text-xs font-medium text-[#16202E] hover:bg-[#FAF9F5] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
          <span>刷新</span>
        </button>
      </div>

      {/* Global Alerts */}
      {toast && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#1D7A6E]/30 bg-[#1D7A6E]/10 px-4 py-2.5 text-xs font-medium text-[#165E55]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {globalError && (
        <div className="mt-4 flex items-center justify-between rounded-xl border border-[#C4663A]/30 bg-[#C4663A]/10 px-4 py-2.5 text-xs text-[#9E4E28]">
          <span>{globalError}</span>
          <button type="button" onClick={() => setGlobalError(null)} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ==================== TAB 1: 用户与对话管理 ==================== */}
      {activeTab === 'users' && (
        <section className="mt-5 rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#16202E]">注册用户账号与画像列表</h2>
              {usersData && (
                <span className="font-code rounded-full bg-[#F3EFE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6577]">
                  共 {usersData.total} 位
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D7A6E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#165E55] disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exporting ? '导出中...' : '导出用户 CSV'}</span>
            </button>
          </div>

          {/* Filters */}
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6577]" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setPage(1);
                }}
                placeholder="搜索账号 / 昵称 / 语种 / 兴趣..."
                className="w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] py-2 pl-8 pr-3 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
              />
            </div>

            <select
              value={targetLanguage}
              onChange={(e) => {
                setTargetLanguage(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
            >
              <option value="">全部外语语种</option>
              {TARGET_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}（{l.native}）
                </option>
              ))}
            </select>

            <select
              value={englishLevel}
              onChange={(e) => {
                setEnglishLevel(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
            >
              <option value="">全部外语等级</option>
              {['A2', 'B1', 'B2', 'C1'].map((lv) => (
                <option key={lv} value={lv}>
                  CEFR {lv}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={mbtiType}
              onChange={(e) => {
                setMbtiType(e.target.value);
                setPage(1);
              }}
              placeholder="MBTI 筛选 (如 INFP 或 I)"
              className="rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
            />

            <select
              value={interest}
              onChange={(e) => {
                setInterest(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
            >
              <option value="">全部兴趣爱好</option>
              {PROFILE_OPTIONS.interests.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <select
              value={learningGoal}
              onChange={(e) => {
                setLearningGoal(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
            >
              <option value="">全部学习目标</option>
              {PROFILE_OPTIONS.goals.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#16202E]/[0.08] text-[11px] font-semibold text-[#5A6577]">
                  <th className="py-3 pr-3">用户账号</th>
                  <th className="px-3 py-3">目标语种</th>
                  <th className="px-3 py-3">等级 / MBTI</th>
                  <th className="px-3 py-3">兴趣爱好</th>
                  <th className="px-3 py-3">学习目标 / 自评</th>
                  <th className="px-3 py-3">AI 对话</th>
                  <th className="pl-3 py-3 text-right">管理操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#16202E]/[0.05]">
                {usersData?.items.length ? (
                  usersData.items.map((item) => {
                    const lm = getLanguageMeta(item.target_language);
                    return (
                    <tr key={item.user_id} className="hover:bg-[#FAF9F5]/80">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#16202E]">{item.nickname}</div>
                        <div className="font-code text-[10px] text-[#5A6577]">@{item.username}</div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white ${lm.accent}`}
                        >
                          {item.target_language_name || lm.name}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5">
                          {item.english_level ? (
                            <span className="font-code rounded bg-[#2B4570]/10 px-2 py-0.5 font-semibold text-[#2B4570]">
                              {item.english_level}
                            </span>
                          ) : (
                            <span className="text-[#5A6577]/60">未测</span>
                          )}
                          {item.mbti_type && (
                            <span className="font-code rounded bg-[#C4663A]/12 px-2 py-0.5 font-semibold text-[#A44F27]">
                              {item.mbti_type}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex max-w-[200px] flex-wrap gap-1">
                          {item.interests.length > 0 ? (
                            item.interests.map((i) => (
                              <span
                                key={i}
                                className="rounded-full bg-[#C4663A]/10 px-2 py-0.5 text-[10px] text-[#9E4E28]"
                              >
                                {i}
                              </span>
                            ))
                          ) : (
                            <span className="text-[#5A6577]/60">-</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-[#16202E]">
                          {item.learning_goal || '-'}
                        </div>
                        {item.self_level && (
                          <div className="text-[10px] text-[#5A6577]">{item.self_level}</div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className="font-code rounded-md bg-[#1D7A6E]/10 px-2 py-0.5 font-semibold text-[#165E55]">
                          {item.chat_count} 轮
                        </span>
                      </td>
                      <td className="pl-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenUserDetail(item.user_id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#16202E]/10 bg-white px-2.5 py-1 text-[11px] font-medium text-[#16202E] hover:border-[#2B4570]/40 cursor-pointer"
                          >
                            <Eye className="h-3 w-3 text-[#2B4570]" />
                            <span>详情/对话</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResetPassword(item.user_id, item.username)}
                            title="重置密码"
                            className="rounded-lg border border-[#16202E]/10 bg-white p-1.5 text-[#5A6577] hover:text-[#2B4570] cursor-pointer"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(item.user_id, item.username)}
                            title="删除用户"
                            className="rounded-lg border border-[#16202E]/10 bg-white p-1.5 text-[#5A6577] hover:border-[#C4663A]/40 hover:text-[#C4663A] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-xs text-[#5A6577]">
                      {loadingUsers ? '正在加载真实用户...' : '暂无匹配的用户注册记录'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#16202E]/[0.06] pt-3.5 text-xs text-[#5A6577]">
            <span>
              第 {page} / {totalPages} 页
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#16202E]/12 px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                上一页
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-[#16202E]/12 px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                下一页
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ==================== TAB 2: 大模型与 AI 配置 ==================== */}
      {activeTab === 'llm' && (
        <section className="mt-5 grid gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-6 shadow-2xs lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#16202E]">大模型 API 在线配置（测评 & 伴学共用）</h2>
                <p className="mt-0.5 text-xs text-[#5A6577]">
                  本配置同时驱动<strong>「AI 智能测评诊断」</strong>与<strong>「AI 个性化伴学对话」</strong>，保存后实时生效，无需重启后端
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  llmConfig?.configured
                    ? 'bg-[#1D7A6E]/12 text-[#165E55]'
                    : 'bg-[#C4663A]/12 text-[#9E4E28]'
                }`}
              >
                {llmConfig?.configured ? '已接入可用' : '待配置 Key'}
              </span>
            </div>

            {/* Quick Presets */}
            <div className="mt-5">
              <p className="mb-2 text-[11px] font-semibold text-[#5A6577]">常用平台一键填充：</p>
              <div className="flex flex-wrap gap-2">
                {LLM_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setLlmBaseUrl(preset.base_url);
                      setLlmModel(preset.model);
                    }}
                    className="rounded-full border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-1 text-xs font-medium text-[#16202E] hover:border-[#2B4570] hover:bg-white cursor-pointer"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={(e) => void handleSaveLLM(e)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#16202E]">
                    API Base URL
                  </label>
                  <input
                    type="url"
                    required
                    value={llmBaseUrl}
                    onChange={(e) => setLlmBaseUrl(e.target.value)}
                    placeholder="https://api.deepseek.com/v1"
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3.5 py-2.5 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#16202E]">
                    模型名称（Model）
                  </label>
                  <input
                    type="text"
                    required
                    value={llmModel}
                    onChange={(e) => setLlmModel(e.target.value)}
                    placeholder="deepseek-chat / qwen-plus / gpt-4o-mini"
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3.5 py-2.5 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#16202E]">API Key</label>
                  {llmConfig?.has_api_key && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-code text-[#1D7A6E]">
                        当前已存：{llmConfig.api_key_masked}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleClearApiKey()}
                        className="text-[#C4663A] hover:underline cursor-pointer"
                      >
                        清空 Key
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="password"
                  value={llmApiKeyInput}
                  onChange={(e) => setLlmApiKeyInput(e.target.value)}
                  placeholder={
                    llmConfig?.has_api_key
                      ? '留空则保留当前已存 Key，填入新 Key 则覆盖'
                      : '请输入 sk-... 大模型 API Key'
                  }
                  className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3.5 py-2.5 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A6577]">
                    Temperature ({llmTemp})
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    value={llmTemp}
                    onChange={(e) => setLlmTemp(Number(e.target.value))}
                    className="mt-2 w-full accent-[#2B4570]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A6577]">
                    最大输出 Tokens
                  </label>
                  <input
                    type="number"
                    min={128}
                    max={4096}
                    value={llmMaxTokens}
                    onChange={(e) => setLlmMaxTokens(Number(e.target.value))}
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A6577]">
                    上下文记忆消息数
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={llmHistory}
                    onChange={(e) => setLlmHistory(Number(e.target.value))}
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A6577]">
                    请求超时 (秒)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={llmTimeout}
                    onChange={(e) => setLlmTimeout(Number(e.target.value))}
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#16202E]">
                  全局补充系统提示词（可选，追加在用户画像 Prompt 之后）
                </label>
                <textarea
                  rows={3}
                  value={llmPromptExtra}
                  onChange={(e) => setLlmPromptExtra(e.target.value)}
                  placeholder="例如：每次回复末尾用用户所选的目标外语提出 1 个轻松追问，鼓励开口练习..."
                  className="w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] p-3 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={llmSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16202E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2B4570] disabled:opacity-60 cursor-pointer"
                >
                  {llmSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>保存配置（立即生效）</span>
                </button>

                <button
                  type="button"
                  disabled={llmTesting || !llmConfig?.configured}
                  onClick={() => void handleTestLLM()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D7A6E]/35 bg-[#1D7A6E]/10 px-5 py-2.5 text-xs font-semibold text-[#165E55] hover:bg-[#1D7A6E]/15 disabled:opacity-45 cursor-pointer"
                >
                  {llmTesting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>测试大模型连通性</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right Panel: Live Test Diagnostics & Prompt Injection Explanation */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#2B4570]" />
                <h3 className="text-sm font-bold text-[#16202E]">连通性测试结果</h3>
              </div>

              {llmTestResult ? (
                <div className="mt-3 space-y-2.5 rounded-xl bg-[#1D7A6E]/[0.07] p-3.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-[#165E55]">
                    <span>大模型连接成功</span>
                    <span className="font-code">{llmTestResult.latency_ms} ms</span>
                  </div>
                  <p className="font-code text-[11px] text-[#5A6577]">
                    Model: {llmTestResult.model}
                  </p>
                  <p className="rounded-lg bg-white p-2.5 text-[#16202E]">
                    “{llmTestResult.reply_preview}”
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-[#5A6577]">
                  保存大模型 Key 后点击「测试大模型连通性」，将向配置的网关发送真实探针请求。
                </p>
              )}

              {soeTestResult && (
                <div className="mt-3 space-y-1.5 rounded-xl bg-[#2B4570]/[0.07] p-3.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-[#2B4570]">
                    <span>腾讯智聆 SOE 连接成功</span>
                    <span className="font-code">{soeTestResult.latency_ms} ms</span>
                  </div>
                  <p className="font-code text-[10px] text-[#5A6577]">
                    Region: {soeTestResult.region} · Session: {soeTestResult.session_id}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-[#16202E]">个性化上下文注入说明</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5A6577]">
                大模型配置同时服务「AI 测评诊断」「AI 伴学」「即兴表达评价」；腾讯智聆 SOE 专门负责「口语录音自评诊断」的声学发音、停顿与流利度打分。
              </p>
            </div>
          </aside>

          {/* ==================== 腾讯云智聆口语评测（SOE）在线配置 ==================== */}
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-6 shadow-2xs lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#16202E]">
                  腾讯云智聆口语评测（SOE）在线配置
                </h2>
                <p className="mt-0.5 text-xs text-[#5A6577]">
                  对接新版 <code className="font-code">wss://soe.cloud.tencent.com/soe/api/{'{AppID}'}</code>（未填 AppID 自动查询），同时驱动「录音自评诊断」与「计时即兴表达语音转写」
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  soeConfig?.configured
                    ? 'bg-[#1D7A6E]/12 text-[#165E55]'
                    : 'bg-[#C4663A]/12 text-[#9E4E28]'
                }`}
              >
                {soeConfig?.configured ? '已配置可用' : '待配置密钥'}
              </span>
            </div>

            <form onSubmit={(e) => void handleSaveSOE(e)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#16202E]">
                      腾讯云 SecretId
                    </label>
                    {soeConfig?.has_secret_id && (
                      <span className="font-code text-[10px] text-[#1D7A6E]">
                        已存：{soeConfig.secret_id_masked}
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={soeSecretIdInput}
                    onChange={(e) => setSoeSecretIdInput(e.target.value)}
                    placeholder={soeConfig?.has_secret_id ? '留空保留当前 SecretId' : '输入 AKID...'}
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3.5 py-2.5 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#16202E]">
                      腾讯云 SecretKey
                    </label>
                    {soeConfig?.has_secret_key && (
                      <button
                        type="button"
                        onClick={() => void handleClearSOEKeys()}
                        className="text-[11px] text-[#C4663A] hover:underline cursor-pointer"
                      >
                        清空密钥
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    value={soeSecretKeyInput}
                    onChange={(e) => setSoeSecretKeyInput(e.target.value)}
                    placeholder={
                      soeConfig?.has_secret_key ? '留空保留当前 SecretKey' : '输入 SecretKey'
                    }
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3.5 py-2.5 text-xs outline-none focus:border-[#2B4570] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A6577]">
                    地域（Region）
                  </label>
                  <select
                    value={soeRegion}
                    onChange={(e) => setSoeRegion(e.target.value)}
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
                  >
                    <option value="ap-guangzhou">ap-guangzhou（广州）</option>
                    <option value="ap-shanghai">ap-shanghai（上海）</option>
                    <option value="ap-beijing">ap-beijing（北京）</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A6577]">
                    评价苛刻指数 ScoreCoeff ({soeScoreCoeff.toFixed(1)})
                  </label>
                  <input
                    type="range"
                    min={1.0}
                    max={4.0}
                    step={0.5}
                    value={soeScoreCoeff}
                    onChange={(e) => setSoeScoreCoeff(Number(e.target.value))}
                    className="mt-2 w-full accent-[#2B4570]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A6577]">
                    SoeAppId（可选，默认留空）
                  </label>
                  <input
                    type="text"
                    value={soeAppId}
                    onChange={(e) => setSoeAppId(e.target.value)}
                    placeholder="默认应用可留空"
                    className="font-code w-full rounded-xl border border-[#16202E]/12 bg-[#FAF9F5] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={soeSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16202E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2B4570] disabled:opacity-60 cursor-pointer"
                >
                  {soeSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>保存腾讯 SOE 配置</span>
                </button>

                <button
                  type="button"
                  disabled={soeTesting || !soeConfig?.configured}
                  onClick={() => void handleTestSOE()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B4570]/35 bg-[#2B4570]/10 px-5 py-2.5 text-xs font-semibold text-[#2B4570] hover:bg-[#2B4570]/15 disabled:opacity-45 cursor-pointer"
                >
                  {soeTesting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>测试腾讯 SOE 连通性</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* ==================== TAB 3: 素材与即兴话题库管理 ==================== */}
      {activeTab === 'content' && (
        <section className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#16202E]/[0.08] bg-white px-4 py-3 shadow-2xs">
            <span className="text-xs font-semibold text-[#16202E]">按语种筛选素材与即兴话题：</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setContentLangFilter('')}
                className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                  contentLangFilter === ''
                    ? 'bg-[#132E35] text-white'
                    : 'bg-[#F2F4F7] text-[#5A6577]'
                }`}
              >
                全部语种
              </button>
              {TARGET_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setContentLangFilter(l.code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                    contentLangFilter === l.code
                      ? `${l.accent} text-white`
                      : 'bg-[#F2F4F7] text-[#5A6577]'
                  }`}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
          {/* Materials Manager */}
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-bold text-[#16202E]">
              多语种表达素材库管理（当前 {contentData?.stats.materials_count ?? 0} 条）
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newMatEn.trim() || !newMatZh.trim()) return;
                try {
                  await apiClient.adminCreateMaterial({
                    target_language: newMatLang,
                    topic: newMatTopic,
                    category: newMatCat,
                    level: newMatLevel,
                    content_en: newMatEn.trim(),
                    content_zh: newMatZh.trim(),
                  });
                  setNewMatEn('');
                  setNewMatZh('');
                  await loadContent();
                  showToast('已新增表达素材');
                } catch (err) {
                  setGlobalError(err instanceof Error ? err.message : '新增素材失败');
                }
              }}
              className="mt-3 space-y-2.5 rounded-xl bg-[#FAF9F5] p-3.5"
            >
              <div className="grid grid-cols-4 gap-2">
                <select
                  value={newMatLang}
                  onChange={(e) => setNewMatLang(e.target.value as TargetLanguage)}
                  className="rounded-lg border border-[#16202E]/12 bg-white px-2 py-1.5 text-xs font-semibold"
                >
                  {TARGET_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <input
                  value={newMatTopic}
                  onChange={(e) => setNewMatTopic(e.target.value)}
                  placeholder="话题"
                  className="rounded-lg border border-[#16202E]/12 bg-white px-2.5 py-1.5 text-xs"
                />
                <select
                  value={newMatCat}
                  onChange={(e) => setNewMatCat(e.target.value)}
                  className="rounded-lg border border-[#16202E]/12 bg-white px-2 py-1.5 text-xs"
                >
                  {['课堂句式', '过渡句', '观点句型', '同义替换'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={newMatLevel}
                  onChange={(e) => setNewMatLevel(e.target.value)}
                  className="rounded-lg border border-[#16202E]/12 bg-white px-2 py-1.5 text-xs"
                >
                  {['A2', 'B1', 'B2', 'C1'].map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={newMatEn}
                onChange={(e) => setNewMatEn(e.target.value)}
                placeholder="目标外语地道表达（英语 / 日语 / 西班牙语）..."
                className="w-full rounded-lg border border-[#16202E]/12 bg-white px-3 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <input
                  value={newMatZh}
                  onChange={(e) => setNewMatZh(e.target.value)}
                  placeholder="中文释义..."
                  className="flex-1 rounded-lg border border-[#16202E]/12 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#16202E] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>新增</span>
                </button>
              </div>
            </form>

            <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {contentData?.materials.map((m) => {
                const lm = getLanguageMeta(m.target_language);
                return (
                <div
                  key={m.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[#16202E]/[0.06] bg-[#FAF9F5]/60 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] text-[#5A6577]">
                      <span className={`rounded px-1.5 py-0.5 font-semibold text-white ${lm.accent}`}>
                        {lm.name}
                      </span>
                      <span className="font-semibold text-[#2B4570]">{m.topic}</span>
                      <span>·</span>
                      <span>{m.category}</span>
                      <span>·</span>
                      <span className="font-code">{m.level}</span>
                    </div>
                    <p className="mt-1 font-semibold text-[#16202E]">{m.content_en}</p>
                    <p className="text-[11px] text-[#5A6577]">{m.content_zh}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.adminDeleteMaterial(m.id);
                      await loadContent();
                      showToast('已删除素材');
                    }}
                    className="shrink-0 p-1 text-[#5A6577] hover:text-[#C4663A] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                );
              })}
            </div>
          </div>

          {/* Impromptu Topics Manager */}
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-bold text-[#16202E]">
              即兴表达话题池（当前 {contentData?.stats.topics_count ?? 0} 题 · 累计完成{' '}
              {contentData?.stats.impromptu_records_count ?? 0} 次）
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newTopicTitle.trim() || !newTopicPrompt.trim()) return;
                try {
                  await apiClient.adminCreateTopic({
                    target_language: newTopicLang,
                    title_zh: newTopicTitle.trim(),
                    prompt_en: newTopicPrompt.trim(),
                    scene_tag: newTopicScene.trim() || '校园日常',
                    level: 'B1',
                  });
                  setNewTopicTitle('');
                  setNewTopicPrompt('');
                  await loadContent();
                  showToast('已新增即兴话题');
                } catch (err) {
                  setGlobalError(err instanceof Error ? err.message : '新增话题失败');
                }
              }}
              className="mt-3 space-y-2.5 rounded-xl bg-[#FAF9F5] p-3.5"
            >
              <div className="grid grid-cols-4 gap-2">
                <select
                  value={newTopicLang}
                  onChange={(e) => setNewTopicLang(e.target.value as TargetLanguage)}
                  className="rounded-lg border border-[#16202E]/12 bg-white px-2 py-1.5 text-xs font-semibold"
                >
                  {TARGET_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <input
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  placeholder="中文话题标题..."
                  className="col-span-2 rounded-lg border border-[#16202E]/12 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  value={newTopicScene}
                  onChange={(e) => setNewTopicScene(e.target.value)}
                  placeholder="场景标签"
                  className="rounded-lg border border-[#16202E]/12 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  value={newTopicPrompt}
                  onChange={(e) => setNewTopicPrompt(e.target.value)}
                  placeholder="目标外语题目描述..."
                  className="flex-1 rounded-lg border border-[#16202E]/12 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#16202E] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>新增</span>
                </button>
              </div>
            </form>

            <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {contentData?.topics.map((t) => {
                const lm = getLanguageMeta(t.target_language);
                return (
                <div
                  key={t.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[#16202E]/[0.06] bg-[#FAF9F5]/60 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] text-[#5A6577]">
                      <span className={`rounded px-1.5 py-0.5 font-semibold text-white ${lm.accent}`}>
                        {lm.name}
                      </span>
                      <span className="font-semibold text-[#1D7A6E]">{t.scene_tag}</span>
                      <span>·</span>
                      <span className="font-code">{t.level}</span>
                    </div>
                    <p className="mt-1 font-semibold text-[#16202E]">{t.title_zh}</p>
                    <p className="text-[11px] text-[#5A6577]">{t.prompt_en}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.adminDeleteTopic(t.id);
                      await loadContent();
                      showToast('已删除话题');
                    }}
                    className="shrink-0 p-1 text-[#5A6577] hover:text-[#C4663A] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                );
              })}
            </div>
          </div>
          </div>
        </section>
      )}

      {/* ==================== TAB 4: 测评记录与题库（多语种维度） ==================== */}
      {activeTab === 'assessments' && (
        <section className="mt-5 space-y-5">
          {stats && (
            <div className="grid gap-5 lg:grid-cols-3">
              {/* Language Distribution Chart */}
              <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
                <h2 className="text-sm font-bold text-[#16202E]">各语种用户与测评分布</h2>
                {stats.language_distribution && stats.language_distribution.length > 0 ? (
                  <div className="mt-4 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.language_distribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DA" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#5A6577' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5A6577' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="users" name="注册用户" fill="#132E35" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="assessments" name="测评次数" fill="#FF8A2B" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-56 items-center justify-center text-xs text-[#5A6577]">
                    暂无语种分布数据
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
                <h2 className="text-sm font-bold text-[#16202E]">外语等级 × 内外向维度（I / E）</h2>
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.level_by_ie_cross}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DA" vertical={false} />
                      <XAxis dataKey="level" tick={{ fontSize: 12, fill: '#5A6577' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5A6577' }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="I" name="内向型 (I)" fill="#132E35" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="E" name="外向型 (E)" fill="#2A8579" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
                <h2 className="text-sm font-bold text-[#16202E]">用户兴趣爱好分布</h2>
                {stats.interests_rank && stats.interests_rank.length > 0 ? (
                  <div className="mt-4 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stats.interests_rank}
                        layout="vertical"
                        margin={{ left: 12, right: 16 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DA" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="name" width={76} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" name="人数" fill="#FF8A2B" radius={[0, 6, 6, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-56 items-center justify-center text-xs text-[#5A6577]">
                    暂无兴趣爱好统计数据
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Real Assessment Records */}
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-bold text-[#16202E]">
                  真实外语测评记录（共 {assessmentsData?.total ?? 0} 条）
                </h2>
                <select
                  value={assessLangFilter}
                  onChange={(e) => {
                    setAssessLangFilter(e.target.value);
                    setAssessPage(1);
                  }}
                  className="rounded-lg border border-[#16202E]/12 bg-[#FAF9F5] px-2.5 py-1 text-xs"
                >
                  <option value="">全部语种</option>
                  {TARGET_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <span className="font-code text-[11px] text-[#5A6577]">
                当前题库：{assessmentsData?.question_bank.version || 'v2'}（
                {assessmentsData?.question_bank.total_pool || 16} 题随机抽 8）
              </span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#16202E]/[0.08] text-[11px] text-[#5A6577]">
                    <th className="py-2.5 pr-3">归属用户</th>
                    <th className="px-3 py-2.5">测评语种</th>
                    <th className="px-3 py-2.5">等级 / 得分</th>
                    <th className="px-3 py-2.5">MBTI / 人格称号</th>
                    <th className="pl-3 py-2.5 text-right">测评时间</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#16202E]/[0.05]">
                  {assessmentsData?.items.length ? (
                    assessmentsData.items.map((r) => {
                      const lm = getLanguageMeta(r.target_language);
                      return (
                      <tr key={r.assessment_id}>
                        <td className="py-2.5 pr-3 font-medium text-[#16202E]">
                          {r.nickname}{' '}
                          {r.username && (
                            <span className="font-code text-[10px] text-[#5A6577]">
                              @{r.username}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold text-white ${lm.accent}`}>
                            {r.target_language_name || lm.name}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-code">
                          {r.english_level} ({r.english_score})
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-code mr-1.5 font-semibold text-[#A44F27]">
                            {r.mbti_type}
                          </span>
                          <span className="text-[#5A6577]">{r.persona_title}</span>
                        </td>
                        <td className="pl-3 py-2.5 text-right font-code text-[11px] text-[#5A6577]">
                          {new Date(r.created_at).toLocaleString()}
                        </td>
                      </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#5A6577]">
                        暂无测评记录
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {assessmentsData && assessmentsData.total > 10 && (
              <div className="mt-3 flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  disabled={assessPage <= 1}
                  onClick={() => setAssessPage((p) => p - 1)}
                  className="rounded-lg border px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  上一页
                </button>
                <button
                  type="button"
                  disabled={assessPage * 10 >= assessmentsData.total}
                  onClick={() => setAssessPage((p) => p + 1)}
                  className="rounded-lg border px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  下一页
                </button>
              </div>
            )}
          </div>

          {/* 16-Question Bank Multi-Language Preview */}
          {assessmentsData?.question_bank && (
            <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#16202E]">
                  多语种随机题库预览（{assessmentsData.question_bank.total_pool} 题）
                </h2>
                <div className="flex items-center gap-1.5">
                  {TARGET_LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setPreviewLang(l.code)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                        previewLang === l.code
                          ? `${l.accent} text-white`
                          : 'bg-[#F2F4F7] text-[#5A6577]'
                      }`}
                    >
                      {l.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {assessmentsData.question_bank.questions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#16202E]/[0.06] bg-[#FAF9F5] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-[#16202E]">
                      <span>{q.scenario}</span>
                      <span className="font-code text-[10px] text-[#5A6577]">{q.id}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[#5A6577]">{q.prompt_zh}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== User Detail & Chat History Drawer ==================== */}
      {detailOpen && (
        <div
          onClick={() => setDetailOpen(false)}
          className="fixed inset-0 z-50 flex justify-end bg-[#16202E]/40 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#16202E]/[0.08] px-6 py-4">
              <h3 className="text-base font-bold text-[#16202E]">用户档案与真实对话详情</h3>
              <button
                type="button"
                onClick={() => setDetailOpen(false)}
                className="rounded-lg p-1.5 text-[#5A6577] hover:bg-[#FAF9F5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {detailLoading || !userDetail ? (
                <div className="flex h-40 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#2B4570]" />
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-[#FAF9F5] p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#16202E]">
                          {userDetail.user.nickname}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold text-white ${
                            getLanguageMeta(userDetail.profile.target_language).accent
                          }`}
                        >
                          {getLanguageMeta(userDetail.profile.target_language).name}
                        </span>
                      </div>
                      <span className="font-code text-[#5A6577]">@{userDetail.user.username}</span>
                    </div>
                    {userDetail.learning_summary && (
                      <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                        <div className="rounded-xl bg-white py-1.5">
                          <div className="font-code font-bold text-[#16202E]">
                            {userDetail.learning_summary.oral_count} 次
                          </div>
                          <div className="text-[10px] text-[#5A6577]">录音诊断</div>
                        </div>
                        <div className="rounded-xl bg-white py-1.5">
                          <div className="font-code font-bold text-[#16202E]">
                            {userDetail.learning_summary.impromptu_count} 次
                          </div>
                          <div className="text-[10px] text-[#5A6577]">即兴表达</div>
                        </div>
                        <div className="rounded-xl bg-white py-1.5">
                          <div className="font-code font-bold text-[#16202E]">
                            {userDetail.learning_summary.bookmarked_count} 条
                          </div>
                          <div className="text-[10px] text-[#5A6577]">素材收藏</div>
                        </div>
                      </div>
                    )}
                    {userDetail.latest_assessment && (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="font-code rounded bg-[#2B4570] px-2 py-0.5 font-semibold text-white">
                          {userDetail.latest_assessment.english_level} (
                          {userDetail.latest_assessment.english_score})
                        </span>
                        <span className="font-code rounded bg-[#C4663A]/15 px-2 py-0.5 font-semibold text-[#A44F27]">
                          {userDetail.latest_assessment.mbti_type} ·{' '}
                          {userDetail.latest_assessment.persona_title}
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-2 text-[11px] text-[#5A6577]">
                      <div>自评水平：{userDetail.profile.self_level || '未填'}</div>
                      <div>学习目标：{userDetail.profile.learning_goal || '未填'}</div>
                      <div>年级：{userDetail.profile.grade || '未填'}</div>
                      <div>专业：{userDetail.profile.major_category || '未填'}</div>
                    </div>
                    {userDetail.profile.interests && userDetail.profile.interests.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {userDetail.profile.interests.map((i) => (
                          <span
                            key={i}
                            className="rounded-full bg-[#C4663A]/12 px-2 py-0.5 text-[10px] text-[#9E4E28]"
                          >
                            #{i}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-3 text-xs font-bold text-[#16202E]">
                      最近真实 AI 对话记录（{userDetail.recent_messages.length} 条）
                    </h4>
                    {userDetail.recent_messages.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#16202E]/15 py-6 text-center text-xs text-[#5A6577]">
                        该用户尚未发起过 AI 对话
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {userDetail.recent_messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-xl p-3 text-xs leading-relaxed whitespace-pre-wrap ${
                              m.role === 'user'
                                ? 'bg-[#16202E] text-white'
                                : 'border border-[#16202E]/10 bg-[#FAF9F5] text-[#16202E]'
                            }`}
                          >
                            <div className="mb-1 text-[10px] opacity-65">
                              {m.role === 'user' ? '用户提问' : '语脉 AI 回复'} ·{' '}
                              {new Date(m.created_at).toLocaleString()}
                            </div>
                            {m.content}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
