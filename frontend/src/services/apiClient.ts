import type {
  AdminAssessmentsData,
  AdminContentData,
  AdminLLMConfig,
  AdminLLMConfigUpdate,
  AdminLLMTestResult,
  AdminSOEConfig,
  AdminSOEConfigUpdate,
  AdminSOETestResult,
  AdminStatsData,
  AdminUserDetailData,
  AdminUsersData,
  AdminUsersQuery,
  AnswerSubmission,
  ApiResponse,
  AssessmentQuestionsData,
  AssessmentResult,
  AuthResponseData,
  ChatHistoryData,
  ChatReplyData,
  HealthData,
  ImpromptuRecordItem,
  ImpromptuTopicItem,
  LoginRequest,
  MasteryStatus,
  MaterialsListData,
  MistakeCategory,
  MistakesListData,
  MistakeStatus,
  OralDiagnosisRecordItem,
  OralPassagesData,
  RegisterRequest,
  TargetLanguage,
  UserFullProfile,
  UserMistakeItem,
  UserProfileFields,
} from '../types/api';

export interface StreamChatCallbacks {
  onMeta?: (meta: { applied_profile: import('../types/api').AppliedProfile }) => void;
  onDelta: (chunk: string) => void;
  onDone?: (payload: {
    message_id: number | string;
    reply: string;
    applied_profile: import('../types/api').AppliedProfile;
    created_at: string;
    finish_reason?: string;
    truncate_reason?: string;
  }) => void;
  onError?: (message: string) => void;
}

export const TOKEN_STORAGE_KEY = 'linguapulse_jwt_token';
export const PENDING_ASSESSMENT_KEY = 'linguapulse_pending_assessment_id';
export const LAST_ASSESSMENT_CACHE_KEY = 'linguapulse_last_assessment_cache';

export interface CachedAssessmentMeta {
  assessment_id: string;
  target_language?: string;
  english_level?: string;
  mbti_type?: string;
  persona_title?: string;
  created_at?: string;
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getPendingAssessmentId(): string | null {
  const id = localStorage.getItem(PENDING_ASSESSMENT_KEY);
  if (id && id.startsWith('mock-')) {
    localStorage.removeItem(PENDING_ASSESSMENT_KEY);
    return null;
  }
  return id;
}

export function setPendingAssessmentId(id: string | null) {
  if (id) {
    localStorage.setItem(PENDING_ASSESSMENT_KEY, id);
  } else {
    localStorage.removeItem(PENDING_ASSESSMENT_KEY);
  }
}

export function getCachedAssessment(): CachedAssessmentMeta | null {
  try {
    const raw = localStorage.getItem(LAST_ASSESSMENT_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CachedAssessmentMeta;
      if (parsed?.assessment_id) {
        if (parsed.assessment_id.startsWith('mock-')) {
          localStorage.removeItem(LAST_ASSESSMENT_CACHE_KEY);
        } else {
          return parsed;
        }
      }
    }
  } catch {
    // ignore malformed cache
  }
  const pendingId = getPendingAssessmentId();
  return pendingId ? { assessment_id: pendingId } : null;
}

export function setCachedAssessment(meta: CachedAssessmentMeta | null) {
  try {
    if (meta) {
      localStorage.setItem(LAST_ASSESSMENT_CACHE_KEY, JSON.stringify(meta));
    } else {
      localStorage.removeItem(LAST_ASSESSMENT_CACHE_KEY);
    }
  } catch {
    // ignore quota errors
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  tokenOverride?: string,
): Promise<T> {
  const token = tokenOverride ?? getAuthToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json; charset=utf-8');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new Error('无法连接到后端服务，请确认后端已启动在 8000 端口');
  }

  if (response.status === 401 && token && getAuthToken() === token) {
    setAuthToken(null);
  }

  const json = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!json) {
    throw new Error(`服务响应异常 (HTTP ${response.status})`);
  }
  if (json.code !== 0) {
    throw new Error(json.message || '请求失败');
  }
  return json.data;
}

function buildQueryString(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const apiClient = {
  async health(): Promise<HealthData> {
    return request<HealthData>('/api/health');
  },

  async getQuestions(lang: TargetLanguage | string = 'en'): Promise<AssessmentQuestionsData> {
    const qs = buildQueryString({ lang });
    return request<AssessmentQuestionsData>(`/api/assessment/questions${qs}`);
  },

  async submitAssessment(
    answers: AnswerSubmission[],
    targetLanguage: TargetLanguage | string = 'en',
  ): Promise<AssessmentResult> {
    const result = await request<AssessmentResult>('/api/assessment/submit', {
      method: 'POST',
      body: JSON.stringify({ answers, target_language: targetLanguage }),
    });
    setPendingAssessmentId(result.assessment_id);
    setCachedAssessment({
      assessment_id: result.assessment_id,
      target_language: result.target_language || targetLanguage,
      english_level: result.english_level,
      mbti_type: result.mbti_type,
      persona_title: result.persona_title,
      created_at: result.created_at,
    });
    return result;
  },

  async getAssessment(id: string): Promise<AssessmentResult> {
    const result = await request<AssessmentResult>(`/api/assessment/${encodeURIComponent(id)}`);
    setCachedAssessment({
      assessment_id: result.assessment_id,
      target_language: result.target_language,
      english_level: result.english_level,
      mbti_type: result.mbti_type,
      persona_title: result.persona_title,
      created_at: result.created_at,
    });
    return result;
  },

  async register(payload: RegisterRequest): Promise<AuthResponseData> {
    const data = await request<AuthResponseData>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    if (payload.assessment_id) setPendingAssessmentId(null);
    return data;
  },

  async login(payload: LoginRequest): Promise<AuthResponseData> {
    const data = await request<AuthResponseData>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    if (payload.assessment_id) setPendingAssessmentId(null);
    return data;
  },

  async getProfile(tokenOverride?: string): Promise<UserFullProfile> {
    return request<UserFullProfile>('/api/user/profile', {}, tokenOverride);
  },

  async updateProfile(patch: {
    nickname?: string;
    profile?: UserProfileFields;
  }): Promise<UserFullProfile> {
    return request<UserFullProfile>('/api/user/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async deleteProfile(): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>('/api/user/profile', {
      method: 'DELETE',
    });
  },

  async getChatHistory(limit = 30): Promise<ChatHistoryData> {
    return request<ChatHistoryData>(`/api/ai/history?limit=${limit}`);
  },

  async sendChat(message: string): Promise<ChatReplyData> {
    return request<ChatReplyData>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },

  async streamChat(
    message: string,
    callbacks: StreamChatCallbacks,
    signal?: AbortSignal,
  ): Promise<void> {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      Accept: 'text/event-stream',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers,
        body: JSON.stringify({ message }),
        signal,
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      throw new Error('无法连接到后端流式服务，请确认后端已启动');
    }

    if (response.status === 401) {
      setAuthToken(null);
      throw new Error('登录状态已失效，请重新登录');
    }

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('text/event-stream')) {
      const errJson = (await response.json().catch(() => null)) as ApiResponse<unknown> | null;
      throw new Error(errJson?.message || `AI 流式请求失败 (HTTP ${response.status})`);
    }

    if (!response.body) {
      throw new Error('浏览器不支持流式响应读取');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let receivedDone = false;

    const processEventBlock = (block: string) => {
      const lines = block.split(/\r?\n/);
      let eventType = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (dataLines.length === 0) return;
      const rawData = dataLines.join('\n');
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(rawData) as Record<string, unknown>;
      } catch {
        return;
      }

      if (eventType === 'meta' && parsed.applied_profile) {
        callbacks.onMeta?.({
          applied_profile: parsed.applied_profile as import('../types/api').AppliedProfile,
        });
      } else if (eventType === 'delta' && typeof parsed.content === 'string') {
        callbacks.onDelta(parsed.content);
      } else if (eventType === 'done') {
        receivedDone = true;
        callbacks.onDone?.({
          message_id: (parsed.message_id as number | string) ?? `ai-${Date.now()}`,
          reply: typeof parsed.reply === 'string' ? parsed.reply : '',
          applied_profile: parsed.applied_profile as import('../types/api').AppliedProfile,
          created_at:
            typeof parsed.created_at === 'string'
              ? parsed.created_at
              : new Date().toISOString(),
          finish_reason:
            typeof parsed.finish_reason === 'string' ? parsed.finish_reason : undefined,
          truncate_reason:
            typeof parsed.truncate_reason === 'string' ? parsed.truncate_reason : undefined,
        });
      } else if (eventType === 'error') {
        const errMsg = typeof parsed.message === 'string' ? parsed.message : 'AI 回复中断';
        callbacks.onError?.(errMsg);
        throw new Error(errMsg);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (value) {
        buffer += decoder.decode(value, { stream: true });
        let sepIdx = buffer.indexOf('\n\n');
        while (sepIdx !== -1) {
          const block = buffer.slice(0, sepIdx).trim();
          buffer = buffer.slice(sepIdx + 2);
          if (block) processEventBlock(block);
          sepIdx = buffer.indexOf('\n\n');
        }
      }
      if (done) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          processEventBlock(buffer.trim());
        }
        break;
      }
    }

    if (!receivedDone) {
      callbacks.onDone?.({
        message_id: `ai-${Date.now()}`,
        reply: '',
        applied_profile: {
          english_level: 'B1',
          mbti_type: '未测',
          learning_goal: '综合提升',
          strategy_tags: [],
        },
        created_at: new Date().toISOString(),
      });
    }
  },

  async getAdminStats(): Promise<AdminStatsData> {
    return request<AdminStatsData>('/api/admin/stats');
  },

  async getAdminLLMConfig(): Promise<AdminLLMConfig> {
    return request<AdminLLMConfig>('/api/admin/llm-config');
  },

  async updateAdminLLMConfig(payload: AdminLLMConfigUpdate): Promise<AdminLLMConfig> {
    return request<AdminLLMConfig>('/api/admin/llm-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async testAdminLLMConfig(): Promise<AdminLLMTestResult> {
    return request<AdminLLMTestResult>('/api/admin/llm-config/test', {
      method: 'POST',
    });
  },

  async getAdminSOEConfig(): Promise<AdminSOEConfig> {
    return request<AdminSOEConfig>('/api/admin/soe-config');
  },

  async updateAdminSOEConfig(payload: AdminSOEConfigUpdate): Promise<AdminSOEConfig> {
    return request<AdminSOEConfig>('/api/admin/soe-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async testAdminSOEConfig(): Promise<AdminSOETestResult> {
    return request<AdminSOETestResult>('/api/admin/soe-config/test', {
      method: 'POST',
    });
  },

  // ==================== 口语录音自评诊断（腾讯智聆 SOE） ====================
  async getOralPassages(): Promise<OralPassagesData> {
    return request<OralPassagesData>('/api/oral/passages');
  },

  async evaluateOralRecording(payload: {
    audioWav: Blob;
    refText: string;
    passageTitle: string;
    evalMode?: number;
  }): Promise<OralDiagnosisRecordItem> {
    const form = new FormData();
    form.append('audio', payload.audioWav, 'recording.wav');
    form.append('ref_text', payload.refText);
    form.append('passage_title', payload.passageTitle);
    form.append('eval_mode', String(payload.evalMode ?? 2));

    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetch('/api/oral/evaluate', {
        method: 'POST',
        headers,
        body: form,
      });
    } catch {
      throw new Error('无法连接到后端服务，请确认后端已启动');
    }

    if (response.status === 401) {
      setAuthToken(null);
    }

    const json = (await response.json().catch(() => null)) as ApiResponse<OralDiagnosisRecordItem> | null;
    if (!json) throw new Error(`评测服务响应异常 (HTTP ${response.status})`);
    if (json.code !== 0) throw new Error(json.message || '口语评测失败');
    return json.data;
  },

  async getOralHistory(limit = 20): Promise<{ items: OralDiagnosisRecordItem[] }> {
    return request<{ items: OralDiagnosisRecordItem[] }>(`/api/oral/history?limit=${limit}`);
  },

  async getAdminUsers(query: AdminUsersQuery): Promise<AdminUsersData> {
    const qs = buildQueryString({
      page: query.page,
      page_size: query.page_size,
      target_language: query.target_language,
      english_level: query.english_level,
      mbti_type: query.mbti_type,
      learning_goal: query.learning_goal,
      interest: query.interest,
      keyword: query.keyword,
    });
    return request<AdminUsersData>(`/api/admin/users${qs}`);
  },

  async getAdminUserDetail(userId: number | string): Promise<AdminUserDetailData> {
    return request<AdminUserDetailData>(`/api/admin/users/${encodeURIComponent(String(userId))}`);
  },

  async resetAdminUserPassword(
    userId: number | string,
    newPassword: string,
  ): Promise<{ reset: boolean }> {
    return request<{ reset: boolean }>(
      `/api/admin/users/${encodeURIComponent(String(userId))}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ new_password: newPassword }),
      },
    );
  },

  async deleteAdminUser(userId: number | string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(
      `/api/admin/users/${encodeURIComponent(String(userId))}`,
      { method: 'DELETE' },
    );
  },

  async getAdminAssessments(
    page = 1,
    pageSize = 20,
    targetLanguage?: string,
    previewLang = 'en',
  ): Promise<AdminAssessmentsData> {
    const qs = buildQueryString({
      page,
      page_size: pageSize,
      target_language: targetLanguage,
      preview_lang: previewLang,
    });
    return request<AdminAssessmentsData>(`/api/admin/assessments${qs}`);
  },

  // ==================== 模块 3：表达素材库 ====================
  async getMaterials(params: {
    topic?: string;
    category?: string;
    level?: string;
    keyword?: string;
    bookmarked_only?: boolean;
  } = {}): Promise<MaterialsListData> {
    const qs = buildQueryString({
      topic: params.topic,
      category: params.category,
      level: params.level,
      keyword: params.keyword,
      bookmarked_only: params.bookmarked_only ? 'true' : undefined,
    });
    return request<MaterialsListData>(`/api/materials${qs}`);
  },

  async toggleMaterialBookmark(materialId: number): Promise<{
    material_id: number;
    bookmarked: boolean;
    mastery_status: MasteryStatus;
    review_count: number;
  }> {
    return request(`/api/materials/${materialId}/bookmark`, { method: 'POST' });
  },

  async updateMaterialMastery(
    materialId: number,
    mastery_status: MasteryStatus,
  ): Promise<{
    material_id: number;
    bookmarked: boolean;
    mastery_status: MasteryStatus;
    review_count: number;
  }> {
    return request(`/api/materials/${materialId}/mastery`, {
      method: 'PATCH',
      body: JSON.stringify({ mastery_status }),
    });
  },

  // ==================== 模块 4：计时即兴表达 ====================
  async drawImpromptuTopic(excludeId?: number, sceneTag?: string): Promise<ImpromptuTopicItem> {
    const qs = buildQueryString({ exclude_id: excludeId, scene_tag: sceneTag });
    return request<ImpromptuTopicItem>(`/api/impromptu/topic${qs}`);
  },

  async submitImpromptu(payload: {
    topic_id: number | null;
    topic_title: string;
    topic_prompt_en: string;
    time_limit_sec: number;
    duration_sec: number;
    transcript: string;
  }): Promise<ImpromptuRecordItem> {
    return request<ImpromptuRecordItem>('/api/impromptu/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async transcribeImpromptuAudio(payload: {
    audioWav: Blob;
    topicHint?: string;
    lang?: string;
  }): Promise<{
    transcript: string;
    engine: string;
    word_count: number;
    duration_ms: number;
    soe_scores?: {
      suggested_score: number;
      pron_accuracy: number;
      pron_fluency: number;
    } | null;
  }> {
    const form = new FormData();
    form.append('audio', payload.audioWav, 'impromptu.wav');
    if (payload.topicHint) form.append('topic_hint', payload.topicHint);
    if (payload.lang) form.append('lang', payload.lang);

    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetch('/api/impromptu/transcribe', {
        method: 'POST',
        headers,
        body: form,
      });
    } catch {
      throw new Error('无法连接到后端语音识别服务');
    }
    if (response.status === 401 && token && getAuthToken() === token) {
      setAuthToken(null);
    }
    const json = (await response.json().catch(() => null)) as ApiResponse<{
      transcript: string;
      engine: string;
      word_count: number;
      duration_ms: number;
      soe_scores?: {
        suggested_score: number;
        pron_accuracy: number;
        pron_fluency: number;
      } | null;
    }> | null;
    if (!json) throw new Error(`语音识别响应异常 (HTTP ${response.status})`);
    if (json.code !== 0) throw new Error(json.message || '腾讯云语音识别失败');
    return json.data;
  },

  async getImpromptuHistory(limit = 20): Promise<{ items: ImpromptuRecordItem[] }> {
    return request<{ items: ImpromptuRecordItem[] }>(`/api/impromptu/history?limit=${limit}`);
  },

  // ==================== 模块 5：错题 & 问题收藏本 ====================
  async getMistakes(params: {
    category?: string;
    status?: string;
    keyword?: string;
  } = {}): Promise<MistakesListData> {
    const qs = buildQueryString({
      category: params.category,
      status: params.status,
      keyword: params.keyword,
    });
    return request<MistakesListData>(`/api/mistakes${qs}`);
  },

  async createMistake(payload: {
    category: MistakeCategory;
    original_text: string;
    corrected_text: string;
    phonetic_tip?: string;
    explanation?: string;
    source_type?: 'impromptu' | 'assistant' | 'manual';
    source_label?: string;
  }): Promise<UserMistakeItem> {
    return request<UserMistakeItem>('/api/mistakes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateMistakeStatus(id: number, status: MistakeStatus): Promise<UserMistakeItem> {
    return request<UserMistakeItem>(`/api/mistakes/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async deleteMistake(id: number): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/api/mistakes/${id}`, { method: 'DELETE' });
  },

  // ==================== 后台内容管理 ====================
  async getAdminContent(targetLanguage?: string): Promise<AdminContentData> {
    const qs = buildQueryString({ target_language: targetLanguage });
    return request<AdminContentData>(`/api/admin/content${qs}`);
  },

  async adminCreateMaterial(payload: {
    target_language?: string;
    topic: string;
    category: string;
    level: string;
    content_en: string;
    content_zh: string;
    example_en?: string;
    synonyms?: string[];
    usage_note?: string;
  }): Promise<{ id: number }> {
    return request<{ id: number }>('/api/admin/materials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async adminDeleteMaterial(id: number): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/api/admin/materials/${id}`, { method: 'DELETE' });
  },

  async adminCreateTopic(payload: {
    target_language?: string;
    title_zh: string;
    prompt_en: string;
    scene_tag: string;
    level: string;
    keywords?: string[];
  }): Promise<{ id: number }> {
    return request<{ id: number }>('/api/admin/impromptu-topics', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async adminDeleteTopic(id: number): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/api/admin/impromptu-topics/${id}`, {
      method: 'DELETE',
    });
  },

  async exportAdminCsv(query: AdminUsersQuery): Promise<Blob> {
    const token = getAuthToken();
    const qs = buildQueryString({
      target_language: query.target_language,
      english_level: query.english_level,
      mbti_type: query.mbti_type,
      learning_goal: query.learning_goal,
      interest: query.interest,
      keyword: query.keyword,
    });
    const res = await fetch(`/api/admin/export${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('导出 CSV 失败，请确认管理员登录状态');
    return res.blob();
  },
};
