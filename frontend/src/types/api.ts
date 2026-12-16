export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export type EnglishLevel = 'A2' | 'B1' | 'B2' | 'C1';
export type TargetLanguage = 'en' | 'ja' | 'es';
export type UserRole = 'user' | 'admin';

export interface LanguageOptionMeta {
  code: TargetLanguage;
  name: string;
  native: string;
  badge: string;
  desc: string;
  accent: string;
}

export const TARGET_LANGUAGES: LanguageOptionMeta[] = [
  {
    code: 'en',
    name: '英语',
    native: 'English',
    badge: 'EN',
    desc: '四六级 / 雅思托福 / 校园口语与表达',
    accent: 'bg-[#132E35]',
  },
  {
    code: 'ja',
    name: '日语',
    native: '日本語',
    badge: 'JA',
    desc: 'JLPT / 日常会话 / 敬语与场景开口',
    accent: 'bg-[#FF8A2B]',
  },
  {
    code: 'es',
    name: '西班牙语',
    native: 'Español',
    badge: 'ES',
    desc: 'DELE / 校园交流 / 热情高频表达',
    accent: 'bg-[#2A8579]',
  },
];

export function getLanguageMeta(code?: string | null): LanguageOptionMeta {
  const found = TARGET_LANGUAGES.find((l) => l.code === (code || '').toLowerCase());
  return found ?? TARGET_LANGUAGES[0];
}

export interface QuestionOption {
  key: string;
  text_zh: string;
  text_en?: string;
}

export interface AssessmentQuestion {
  id: string;
  order: number;
  scenario: string;
  prompt_zh?: string;
  prompt_en?: string;
  options: QuestionOption[];
}

export interface AssessmentQuestionsData {
  version: string;
  target_language?: TargetLanguage | string;
  language_name?: string;
  total_pool?: number;
  questions: AssessmentQuestion[];
}

export interface AnswerSubmission {
  question_id: string;
  selected_key: string;
}

export interface SubScores {
  vocab: number;
  comprehension: number;
  expression: number;
}

export interface MbtiDimensions {
  E_I: number;
  S_N: number;
  T_F: number;
  J_P: number;
}

export interface AssessmentResult {
  assessment_id: string;
  target_language?: TargetLanguage | string;
  english_level: EnglishLevel;
  english_score: number;
  sub_scores: SubScores;
  mbti_type: string;
  mbti_dimensions: MbtiDimensions;
  persona_title: string;
  persona_summary: string;
  ai_strategy_hint: string;
  created_at: string;
}

export interface UserBasic {
  id: number | string;
  username: string;
  nickname: string;
  role: UserRole;
}

export interface UserProfileFields {
  target_language?: TargetLanguage | string | null;
  grade?: string | null;
  major_category?: string | null;
  self_level?: string | null;
  interests?: string[] | null;
  learning_goal?: string | null;
  pain_points?: string[] | null;
  weekly_hours?: string | null;
}

export interface RegisterRequest {
  username: string;
  password: string;
  nickname?: string;
  assessment_id?: string | null;
  profile?: UserProfileFields;
}

export interface LoginRequest {
  username: string;
  password: string;
  assessment_id?: string | null;
}

export interface AuthResponseData {
  token: string;
  user: UserBasic;
  full_profile?: UserFullProfile;
}

export interface LatestAssessmentSummary {
  assessment_id: string;
  target_language?: TargetLanguage | string;
  english_level: EnglishLevel;
  english_score: number;
  mbti_type: string;
  persona_title: string;
  ai_strategy_hint: string;
}

export interface LearningSummary {
  oral_count: number;
  latest_oral_score: number | null;
  impromptu_count: number;
  latest_impromptu_score: number | null;
  latest_impromptu_topic: string | null;
  bookmarked_count: number;
  learning_count: number;
  mastered_count: number;
  weak_words: string[];
  recent_bookmarked: Array<{
    topic: string;
    content_en: string;
    content_zh: string;
  }>;
}

export interface UserFullProfile {
  user: UserBasic;
  latest_assessment: LatestAssessmentSummary | null;
  profile: UserProfileFields | null;
  learning_summary?: LearningSummary;
}

export interface AppliedProfile {
  target_language?: TargetLanguage | string;
  target_language_name?: string;
  english_level: string;
  mbti_type: string;
  learning_goal: string;
  interests?: string[];
  strategy_tags: string[];
  linked_sources?: string[];
  finish_reason?: string;
  truncate_reason?: string;
}

export interface ChatMessage {
  id: number | string;
  role: 'user' | 'assistant';
  content: string;
  applied_profile?: AppliedProfile | null;
  created_at: string;
}

export interface ChatReplyData {
  message_id: number | string;
  reply: string;
  applied_profile: AppliedProfile;
  created_at: string;
  source?: string;
}

export interface ChatHistoryData {
  messages: ChatMessage[];
}

export interface AdminStatsData {
  overview: {
    registered_users: number;
    total_chat_turns: number;
    completed_profiles_count: number;
    total_assessments: number;
    llm_configured: boolean;
    llm_model: string | null;
  };
  language_distribution?: Array<{
    language: string;
    name: string;
    users: number;
    assessments: number;
  }>;
  english_level_distribution: Array<{ level: string; count: number }>;
  mbti_distribution: Array<{ mbti: string; count: number }>;
  level_by_ie_cross: Array<{ level: string; I: number; E: number }>;
  pain_points_rank: Array<{ name: string; count: number }>;
  interests_rank?: Array<{ name: string; count: number }>;
}

export interface AdminUserItem {
  user_id: number | string;
  username: string;
  nickname: string;
  target_language?: TargetLanguage | string;
  target_language_name?: string;
  english_level: string | null;
  english_score: number | null;
  mbti_type: string | null;
  persona_title?: string | null;
  grade: string | null;
  major_category: string | null;
  self_level: string | null;
  interests: string[];
  learning_goal: string | null;
  pain_points: string[];
  chat_count: number;
  created_at: string;
}

export interface AdminUserDetailData {
  user: UserBasic & { created_at: string };
  profile: UserProfileFields;
  latest_assessment: LatestAssessmentSummary | null;
  learning_summary?: LearningSummary;
  recent_messages: Array<{
    id: number;
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
  }>;
}

export interface AdminLLMConfig {
  configured: boolean;
  ai_mode: string;
  base_url: string;
  model: string;
  api_key_masked: string;
  has_api_key: boolean;
  temperature: number;
  max_tokens: number;
  history_messages: number;
  timeout: number;
  system_prompt_extra: string;
}

export interface AdminLLMConfigUpdate {
  base_url?: string;
  api_key?: string;
  clear_api_key?: boolean;
  model?: string;
  temperature?: number;
  max_tokens?: number;
  history_messages?: number;
  timeout?: number;
  system_prompt_extra?: string;
}

export interface AdminLLMTestResult {
  ok: boolean;
  model: string;
  latency_ms: number;
  reply_preview: string;
}

export interface AdminAssessmentsData {
  total: number;
  page: number;
  page_size: number;
  question_bank: {
    version: string;
    preview_lang?: string;
    total_pool: number;
    questions: Array<{ id: string; scenario: string; prompt_zh: string }>;
  };
  items: Array<{
    assessment_id: string;
    user_id: number | null;
    username: string | null;
    nickname: string;
    target_language?: string;
    target_language_name?: string;
    english_level: string;
    english_score: number;
    mbti_type: string;
    persona_title: string;
    created_at: string;
  }>;
}

export interface AdminUsersData {
  total: number;
  page: number;
  page_size: number;
  items: AdminUserItem[];
}

export interface AdminUsersQuery {
  page?: number;
  page_size?: number;
  target_language?: string;
  english_level?: string;
  mbti_type?: string;
  learning_goal?: string;
  interest?: string;
  keyword?: string;
}

export interface HealthData {
  status: string;
  ai_mode: 'llm' | 'unconfigured' | string;
  soe_configured?: boolean;
  llm_model?: string | null;
}

// ==================== 腾讯云智聆口语自评诊断（SOE） ====================
export interface OralPassageItem {
  id: string;
  title: string;
  level: string;
  focus_tip: string;
  ref_text: string;
}

export interface OralPassagesData {
  soe_configured: boolean;
  passages: OralPassageItem[];
}

export interface OralPauseItem {
  after_word: string;
  before_word: string;
  gap_ms: number;
  severity: 'medium' | 'long';
}

export interface OralWordDetail {
  word: string;
  accuracy: number;
  fluency: number;
  match_tag: number; // 0正常 1多读 2漏读 3错读
  begin_ms: number;
  end_ms: number;
  phones: Array<{ phone: string; accuracy: number }>;
  weak_phones: string[];
}

export interface OralDiagnosisRecordItem {
  id: number;
  passage_title: string;
  ref_text: string;
  eval_mode: number;
  duration_ms: number;
  suggested_score: number;
  pron_accuracy: number;
  pron_fluency: number;
  pron_completion: number;
  pause_score: number;
  pause_analysis: {
    unnatural_pause_count: number;
    max_pause_ms: number;
    wpm: number;
    pauses: OralPauseItem[];
  };
  words_detail: OralWordDetail[];
  issue_summary: string[];
  improvement_guide: string[];
  auto_saved_mistakes?: number;
  created_at: string;
}

export interface AdminSOEConfig {
  configured: boolean;
  secret_id_masked: string;
  has_secret_id: boolean;
  secret_key_masked: string;
  has_secret_key: boolean;
  soe_app_id: string;
  region: string;
  score_coeff: number;
}

export interface AdminSOEConfigUpdate {
  secret_id?: string;
  secret_key?: string;
  clear_keys?: boolean;
  soe_app_id?: string;
  region?: string;
  score_coeff?: number;
}

export interface AdminSOETestResult {
  ok: boolean;
  region: string;
  latency_ms: number;
  session_id: string;
  request_id: string;
}

// ==================== 模块 3：表达素材库 ====================
export type MaterialCategory = '课堂句式' | '过渡句' | '观点句型' | '同义替换';
export type MasteryStatus = 'new' | 'learning' | 'mastered';

export interface ExpressionMaterialItem {
  id: number;
  topic: string;
  category: MaterialCategory | string;
  level: EnglishLevel | string;
  content_en: string;
  content_zh: string;
  example_en: string;
  synonyms: string[];
  usage_note: string;
  bookmarked: boolean;
  mastery_status: MasteryStatus;
  review_count: number;
}

export interface MaterialsListData {
  topics: string[];
  categories: string[];
  stats: {
    total: number;
    bookmarked: number;
    mastered: number;
  };
  items: ExpressionMaterialItem[];
}

// ==================== 模块 4：计时即兴表达 ====================
export interface ImpromptuTopicItem {
  id: number;
  target_language?: string;
  title_zh: string;
  prompt_en: string;
  scene_tag: string;
  level: string;
  keywords: string[];
}

export interface ImpromptuIssue {
  category: 'pronunciation' | 'grammar' | 'expression';
  original_text: string;
  corrected_text: string;
  phonetic_tip: string;
  explanation: string;
}

export interface ImpromptuRecordItem {
  id: number;
  topic_id: number | null;
  topic_title: string;
  topic_prompt_en: string;
  time_limit_sec: number;
  duration_sec: number;
  transcript: string;
  word_count: number;
  wpm: number;
  overall_score: number;
  scores: {
    fluency: number;
    vocabulary: number;
    grammar: number;
    relevance: number;
  };
  summary: string;
  highlights: string[];
  issues: ImpromptuIssue[];
  upgraded_version: string;
  auto_saved_mistakes?: number;
  created_at: string;
}

// ==================== 模块 5：错题 & 问题收藏本 ====================
export type MistakeCategory = 'pronunciation' | 'grammar' | 'expression';
export type MistakeStatus = 'pending' | 'mastered';

export interface UserMistakeItem {
  id: number;
  source_type: 'impromptu' | 'assistant' | 'manual';
  source_label: string;
  category: MistakeCategory;
  original_text: string;
  corrected_text: string;
  phonetic_tip: string;
  explanation: string;
  status: MistakeStatus;
  review_count: number;
  created_at: string;
  last_reviewed_at: string | null;
}

export interface MistakesListData {
  stats: {
    total: number;
    pending: number;
    mastered: number;
    pronunciation: number;
    grammar: number;
    expression: number;
  };
  items: UserMistakeItem[];
}

export interface AdminContentData {
  stats: {
    materials_count: number;
    topics_count: number;
    impromptu_records_count: number;
    mistakes_count: number;
  };
  materials: Array<{
    id: number;
    target_language?: string;
    topic: string;
    category: string;
    level: string;
    content_en: string;
    content_zh: string;
    example_en: string;
    synonyms: string[];
    usage_note: string;
  }>;
  topics: ImpromptuTopicItem[];
}

export const PROFILE_OPTIONS = {
  selfLevels: [
    '零基础/起步',
    '四级 / JLPT N4-N3 / DELE A2',
    '六级 / JLPT N2 / DELE B1',
    '雅思托福 / JLPT N1 / DELE B2+',
    '日常流利进阶',
  ],
  interests: [
    '电影美剧',
    '音乐播客',
    '旅行美食',
    '科技数码',
    '游戏动漫',
    '阅读写作',
    '运动健身',
    '校园职场',
  ],
  goals: ['四六级', '考研外语', '雅思托福', 'JLPT日语考级', 'DELE西语考级', '日常口语', '职场/学术应用'],
  painPoints: [
    '不敢开口怕犯错',
    '背完单词就忘',
    '三分钟热度难坚持',
    '听力连读跟不上',
    '长难句/阅读慢',
    '写作只会套模板',
  ],
  grades: ['大一', '大二', '大三', '大四', '硕士研究生', '博士及其他'],
  majors: ['理工科', '文史哲', '经管法', '外语类', '医药生命', '艺术设计'],
  weeklyHours: ['<2小时', '2-5小时', '5-10小时', '>10小时'],
} as const;
