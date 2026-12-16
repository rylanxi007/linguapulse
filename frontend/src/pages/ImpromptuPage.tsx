import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  History,
  Loader2,
  Mic,
  RefreshCw,
  Shuffle,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import { speakEnglish } from '../utils/speech';
import { convertAudioBlobToWav16k } from '../utils/wavRecorder';
import { OralDiagnosisPanel } from '../components/OralDiagnosisPanel';
import type { ImpromptuRecordItem, ImpromptuTopicItem } from '../types/api';

type Stage = 'ready' | 'recording' | 'transcribing' | 'confirm' | 'evaluating' | 'report';

const TIME_OPTIONS = [30, 60, 90];

export const ImpromptuPage: React.FC = () => {
  const { profile, loading: authLoading } = useAuth();
  const [practiceTab, setPracticeTab] = useState<'diagnosis' | 'impromptu'>('diagnosis');
  const [viewMode, setViewMode] = useState<'practice' | 'history'>('practice');

  const [topic, setTopic] = useState<ImpromptuTopicItem | null>(null);
  const [loadingTopic, setLoadingTopic] = useState(true);
  const [timeLimit, setTimeLimit] = useState(60);
  const [remaining, setRemaining] = useState(60);
  const [elapsed, setElapsed] = useState(0);
  const [stage, setStage] = useState<Stage>('ready');

  // Recording & Tencent SOE Free-Talk Transcription State
  const [finalTranscript, setFinalTranscript] = useState('');
  const [rawAudioBlob, setRawAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [soePreview, setSoePreview] = useState<{
    suggested_score: number;
    pron_accuracy: number;
    pron_fluency: number;
  } | null>(null);

  // Evaluation & History
  const [report, setReport] = useState<ImpromptuRecordItem | null>(null);
  const [history, setHistory] = useState<ImpromptuRecordItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refs
  const timerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const topicRef = useRef<ImpromptuTopicItem | null>(null);

  topicRef.current = topic;

  const stopHardware = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopHardware();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [stopHardware, audioUrl]);

  const drawTopic = useCallback(
    async (excludeId?: number) => {
      if (!profile) return;
      stopHardware();
      setLoadingTopic(true);
      setError(null);
      setReport(null);
      setFinalTranscript('');
      setRawAudioBlob(null);
      setSoePreview(null);
      setMicNote(null);
      setStage('ready');
      setRemaining(timeLimit);
      setElapsed(0);
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      try {
        const next = await apiClient.drawImpromptuTopic(excludeId);
        setTopic(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : '抽取即兴话题失败');
      } finally {
        setLoadingTopic(false);
      }
    },
    [profile, stopHardware, timeLimit, audioUrl],
  );

  const loadHistory = useCallback(async () => {
    if (!profile) return;
    setLoadingHistory(true);
    try {
      const res = await apiClient.getImpromptuHistory(20);
      setHistory(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载练习记录失败');
    } finally {
      setLoadingHistory(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile && !topic) {
      void drawTopic();
    }
  }, [profile, topic, drawTopic]);

  useEffect(() => {
    if (profile && viewMode === 'history') {
      void loadHistory();
    }
  }, [profile, viewMode, loadHistory]);

  const transcribeBlobWithTencent = useCallback(async (blob: Blob) => {
    setStage('transcribing');
    setError(null);
    setMicNote(null);
    try {
      const wav16k = await convertAudioBlobToWav16k(blob);
      const res = await apiClient.transcribeImpromptuAudio({
        audioWav: wav16k,
        topicHint: topicRef.current?.prompt_en || '',
      });
      setFinalTranscript(res.transcript || '');
      setSoePreview(res.soe_scores ?? null);
      if (!res.transcript) {
        setMicNote('未检测到清晰外语语音，请回听确认或直接补充你的表达内容');
      }
    } catch (err) {
      setMicNote(
        err instanceof Error
          ? `${err.message}（你仍可在下方直接核对或补充表达文本后提交评价）`
          : '语音转写暂不可用，可手动补充你的表达文本',
      );
    } finally {
      setStage('confirm');
    }
  }, []);

  if (authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#FF8A2B]" />
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/auth?mode=login&redirect=/impromptu" replace />;
  }

  const finishRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
        return; // onstop callback will automatically trigger Tencent transcription
      } catch {
        // fallback below
      }
    }
    stopHardware();
    setStage('confirm');
  };

  const startTimedSpeaking = async () => {
    setError(null);
    setMicNote(null);
    setFinalTranscript('');
    setRawAudioBlob(null);
    setSoePreview(null);
    setRemaining(timeLimit);
    setElapsed(0);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('当前浏览器不支持麦克风录音，请使用 HTTPS 或现代手机浏览器打开');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          setRawAudioBlob(blob);
          setAudioUrl(URL.createObjectURL(blob));
          void transcribeBlobWithTencent(blob);
        } else {
          setMicNote('未采集到有效录音片段，请重录或手动输入你的表达');
          setStage('confirm');
        }
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
    } catch {
      setError('未获取到麦克风权限，请允许浏览器访问麦克风后再开始即兴表达');
      return;
    }

    setStage('recording');
    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000);
      const left = Math.max(0, timeLimit - passed);
      setElapsed(Math.min(timeLimit, Math.max(1, passed)));
      setRemaining(left);
      if (left <= 0) {
        finishRecording();
      }
    }, 250);
  };

  const handleSubmitEvaluation = async () => {
    if (!topic) return;
    const text = finalTranscript.trim();
    if (text.length < 3) {
      setError('请确保有有效的外语表达文本后再提交评价');
      return;
    }
    setError(null);
    setStage('evaluating');
    try {
      const res = await apiClient.submitImpromptu({
        topic_id: topic.id,
        topic_title: topic.title_zh,
        topic_prompt_en: topic.prompt_en,
        time_limit_sec: timeLimit,
        duration_sec: Math.max(1, elapsed || timeLimit),
        transcript: text,
      });
      setReport(res);
      setStage('report');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 评价提交失败');
      setStage('confirm');
    }
  };

  const progressRatio = timeLimit > 0 ? remaining / timeLimit : 0;
  const circleCircumference = 2 * Math.PI * 52;
  const strokeOffset = circleCircumference * (1 - progressRatio);

  const issueCatLabel: Record<string, { label: string; color: string }> = {
    pronunciation: { label: '发音注意点', color: 'bg-[#FFF3E8] text-[#D66A12]' },
    grammar: { label: '句式语法', color: 'bg-[#EDF3FA] text-[#2D4F73]' },
    expression: { label: '地道表达', color: 'bg-[#E9F6F4] text-[#1F6C62]' },
  };

  return (
    <main className="flex flex-1 flex-col px-4 pb-24 pt-1">
      {/* Top Dual-Mode Switcher (Calm neutral track so bottom orange CTA stays focal) */}
      <div className="mb-4 grid grid-cols-2 rounded-full bg-[#ECEFF3] p-1">
        <button
          type="button"
          onClick={() => setPracticeTab('diagnosis')}
          className={`rounded-full py-2 text-xs font-semibold transition-all cursor-pointer ${
            practiceTab === 'diagnosis'
              ? 'bg-white text-[#132E35] shadow-[0_2px_8px_-2px_rgba(19,46,53,0.12)]'
              : 'text-[#7F8C99] hover:text-[#132E35]'
          }`}
        >
          录音自评诊断
        </button>
        <button
          type="button"
          onClick={() => setPracticeTab('impromptu')}
          className={`rounded-full py-2 text-xs font-semibold transition-all cursor-pointer ${
            practiceTab === 'impromptu'
              ? 'bg-white text-[#132E35] shadow-[0_2px_8px_-2px_rgba(19,46,53,0.12)]'
              : 'text-[#7F8C99] hover:text-[#132E35]'
          }`}
        >
          计时即兴表达
        </button>
      </div>

      {practiceTab === 'diagnosis' ? (
        <OralDiagnosisPanel />
      ) : (
        <>
          {/* Header + Mode Switch */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-[2px] w-3.5 rounded-full bg-[#132E35]" />
              <h1 className="text-xs font-semibold text-[#132E35]">计时即兴表达</h1>
            </div>

            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'practice' ? 'history' : 'practice'))}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#7F8C99] transition-colors hover:text-[#132E35] cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span>{viewMode === 'practice' ? '历史记录' : '返回挑战'}</span>
            </button>
          </div>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-2xl bg-[#FFF3E8] px-3.5 py-2.5 text-xs text-[#C85F0E]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ==================== 历史记录视图 ==================== */}
          {viewMode === 'history' ? (
            <div className="mt-4 flex-1 space-y-3">
              {loadingHistory ? (
                <div className="flex justify-center py-14">
                  <Loader2 className="h-6 w-6 animate-spin text-[#FF8A2B]" />
                </div>
              ) : history.length === 0 ? (
                <div className="echo-card py-12 text-center text-xs text-[#7F8C99]">
                  你还没有完成过计时即兴表达，快去随机抽一题试试吧！
                </div>
              ) : (
                history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setReport(item);
                      setStage('report');
                      setViewMode('practice');
                    }}
                    className="echo-card w-full p-4 text-left transition-all hover:ring-1 hover:ring-[#FF8A2B]/40 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#132E35]">{item.topic_title}</span>
                      <span className="font-code rounded-full bg-[#FFF3E8] px-2.5 py-0.5 text-xs font-bold text-[#D66A12]">
                        {item.overall_score} 分
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-[#7F8C99]">{item.summary}</p>
                    <div className="mt-2 flex items-center justify-between font-code text-[10px] text-[#9BA6B2]">
                      <span>
                        {item.duration_sec}s · {item.word_count} 词 ({item.wpm} WPM)
                      </span>
                      <span>{new Date(item.created_at).toLocaleDateString()}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            /* ==================== 挑战主流程 ==================== */
            <div className="mt-3.5 flex flex-1 flex-col">
              {loadingTopic ? (
                <div className="flex flex-1 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#FF8A2B]" />
                </div>
              ) : stage === 'ready' && topic ? (
                <div className="animate-fade-up flex flex-1 flex-col justify-between">
                  {/* Topic Card */}
                  <div className="echo-card p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-[#F2F4F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#132E35]">
                          {topic.scene_tag}
                        </span>
                        <span className="font-code rounded-full bg-[#FFF3E8] px-2.5 py-0.5 text-[10px] font-semibold text-[#D66A12]">
                          {topic.level}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void drawTopic(topic.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#7F8C99] hover:text-[#132E35] cursor-pointer"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        <span>换一题</span>
                      </button>
                    </div>

                    <h2 className="font-editorial mt-4 text-[19px] font-semibold leading-snug text-[#132E35]">
                      {topic.title_zh}
                    </h2>
                    <p className="mt-2.5 rounded-2xl bg-[#F6F7F9] p-3.5 text-xs leading-relaxed text-[#5C6B77]">
                      {topic.prompt_en}
                    </p>

                    {topic.keywords.length > 0 && (
                      <div className="mt-3.5">
                        <p className="mb-1.5 text-[10.5px] font-semibold text-[#7F8C99]">参考关键词：</p>
                        <div className="flex flex-wrap gap-1.5">
                          {topic.keywords.map((kw) => (
                            <span
                              key={kw}
                              className="rounded-full bg-[#E9F6F4] px-2.5 py-0.5 text-[11px] font-medium text-[#1F6C62]"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Time Limit Selector */}
                    <div className="mt-5 border-t border-[#132E35]/[0.06] pt-4">
                      <p className="mb-2 text-[11px] font-semibold text-[#7F8C99]">选择限时时长</p>
                      <div className="grid grid-cols-3 gap-2">
                        {TIME_OPTIONS.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => {
                              setTimeLimit(sec);
                              setRemaining(sec);
                            }}
                            className={`rounded-full py-2 font-code text-xs font-semibold transition-colors cursor-pointer ${
                              timeLimit === sec
                                ? 'bg-[#132E35] text-white'
                                : 'bg-[#F2F4F7] text-[#7F8C99] hover:text-[#132E35]'
                            }`}
                          >
                            {sec} 秒
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => void startTimedSpeaking()}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-4 text-sm font-semibold text-white shadow-[0_12px_26px_-8px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] active:scale-[0.985] cursor-pointer"
                    >
                      <Mic className="h-4 w-4 text-white" />
                      <span>开始 {timeLimit} 秒即兴口头表达</span>
                    </button>
                  </div>
                </div>
              ) : stage === 'recording' && topic ? (
                /* Recording Countdown Stage */
                <div className="animate-fade-up echo-card flex flex-1 flex-col items-center justify-between p-6 text-center">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF3E8] px-3.5 py-1 text-[11px] font-semibold text-[#E06F12]">
                      <span className="h-2 w-2 animate-ping rounded-full bg-[#FF8A2B]" />
                      正在录音中，请直接大声表达
                    </span>
                    <h2 className="font-editorial mt-3 text-[18px] font-semibold text-[#132E35]">
                      {topic.title_zh}
                    </h2>
                    <p className="mt-1 text-xs text-[#7F8C99]">{topic.prompt_en}</p>
                  </div>

                  {/* Circular SVG Countdown */}
                  <div className="relative my-5 flex h-36 w-36 items-center justify-center">
                    <svg className="-rotate-90 h-36 w-36" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke="#F2F4F7"
                        strokeWidth="8"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke={remaining <= 10 ? '#FF8A2B' : '#132E35'}
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={circleCircumference}
                        strokeDashoffset={strokeOffset}
                        className="transition-all duration-300"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-code text-3xl font-bold text-[#132E35]">{remaining}</span>
                      <span className="text-[10px] text-[#7F8C99]">剩余秒数</span>
                    </div>
                  </div>

                  <p className="text-xs text-[#7F8C99]">
                    录音结束后将自动通过腾讯云语音识别转为文字稿
                  </p>

                  <button
                    type="button"
                    onClick={finishRecording}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#132E35] py-4 text-sm font-semibold text-white shadow-md active:scale-[0.98] cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5 fill-white" />
                    <span>结束表达并自动识别</span>
                  </button>
                </div>
              ) : stage === 'transcribing' ? (
                <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-[#FF8A2B]" />
                  <p className="mt-3.5 text-sm font-bold text-[#132E35]">
                    正在通过腾讯云识别你的口头表达
                  </p>
                  <p className="mt-1 text-xs text-[#7F8C99]">
                    正在提取语音文字与声学表现，请稍候...
                  </p>
                </div>
              ) : stage === 'confirm' && topic ? (
                /* Pre-submit Confirm Stage (Playback + Tencent Recognized Text) */
                <div className="animate-fade-up echo-card space-y-4 p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#132E35]">核对本次口头输出</h2>
                    <span className="font-code text-xs font-semibold text-[#2A8579]">
                      用时 {elapsed}s
                    </span>
                  </div>

                  {audioUrl && (
                    <div className="rounded-2xl bg-[#F6F7F9] p-3">
                      <div className="mb-1.5 flex items-center justify-between">
                        <p className="text-[11px] font-semibold text-[#7F8C99]">回听原声录音</p>
                        {rawAudioBlob && (
                          <button
                            type="button"
                            onClick={() => void transcribeBlobWithTencent(rawAudioBlob)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E06F12] cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>重新识别</span>
                          </button>
                        )}
                      </div>
                      <audio controls src={audioUrl} className="h-9 w-full" />
                    </div>
                  )}

                  {soePreview && soePreview.suggested_score > 0 && (
                    <div className="flex items-center justify-between rounded-2xl bg-[#E9F6F4] px-3.5 py-2 text-[11px] text-[#1F6C62]">
                      <span className="font-semibold">语音声学参考</span>
                      <span className="font-code">
                        发音准确 {soePreview.pron_accuracy} · 流利 {soePreview.pron_fluency}
                      </span>
                    </div>
                  )}

                  {micNote && (
                    <p className="rounded-xl bg-[#FFF3E8] px-3 py-2 text-[11px] text-[#C85F0E]">
                      {micNote}
                    </p>
                  )}

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#132E35]">
                      识别转写稿（可微调后提交 AI 一次性评价）
                    </label>
                    <textarea
                      rows={5}
                      value={finalTranscript}
                      onChange={(e) => setFinalTranscript(e.target.value)}
                      placeholder="此处将自动填入腾讯云识别结果，你也可以手动修正或补充..."
                      className="w-full rounded-2xl border border-[#132E35]/10 bg-[#F6F7F9] p-3.5 text-xs leading-relaxed text-[#132E35] outline-none focus:border-[#FF8A2B] focus:bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStage('ready')}
                      className="rounded-full bg-[#F2F4F7] py-3 text-xs font-semibold text-[#7F8C99] cursor-pointer"
                    >
                      重录一次
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSubmitEvaluation()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF8A2B] py-3 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>生成 AI 一次性评价</span>
                    </button>
                  </div>
                </div>
              ) : stage === 'evaluating' ? (
                <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
                  <Sparkles className="h-8 w-8 animate-pulse text-[#FF8A2B]" />
                  <p className="mt-3 text-sm font-bold text-[#132E35]">语脉 AI 正在评阅你的即兴表达</p>
                  <p className="mt-1 text-xs text-[#7F8C99]">
                    正在评估四维表现、定位发音与句式提升点...
                  </p>
                </div>
              ) : stage === 'report' && report ? (
                /* One-Shot Structured AI Evaluation Report */
                <div className="animate-fade-up space-y-3.5">
                  <div className="rounded-[26px] bg-[#132E35] p-5 text-white shadow-[0_12px_30px_-12px_rgba(19,46,53,0.3)]">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-code text-[10px] tracking-widest text-white/65 uppercase">
                          IMPROMPTU EVALUATION
                        </span>
                        <h2 className="font-editorial mt-1.5 text-lg font-semibold">
                          {report.topic_title}
                        </h2>
                        <p className="mt-1 font-code text-[11px] text-white/75">
                          用时 {report.duration_sec}s · {report.word_count} 词 · {report.wpm} WPM
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#FF8A2B] px-3.5 py-2 text-center shadow-sm">
                        <div className="font-code text-2xl font-bold leading-none">
                          {report.overall_score}
                        </div>
                        <div className="mt-1 text-[10px] text-white/90">综合分</div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {[
                        { k: '流利度', v: report.scores.fluency },
                        { k: '词汇', v: report.scores.vocabulary },
                        { k: '语法', v: report.scores.grammar },
                        { k: '切题', v: report.scores.relevance },
                      ].map((d) => (
                        <div key={d.k} className="rounded-xl bg-white/12 py-2 text-center">
                          <div className="font-code text-sm font-bold">{d.v}</div>
                          <div className="text-[10px] text-white/75">{d.k}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Summary & Highlights */}
                  <div className="echo-card p-4 text-xs">
                    <p className="font-bold text-[#132E35]">AI 考官总评</p>
                    <p className="mt-1.5 leading-relaxed text-[#5C6B77]">{report.summary}</p>
                    {report.highlights.length > 0 && (
                      <div className="mt-3 space-y-1">
                        {report.highlights.map((h) => (
                          <p key={h} className="flex items-start gap-1.5 text-[11.5px] text-[#1F6C62]">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{h}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Issues List */}
                  {report.issues.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-bold text-[#132E35]">本次发现的发音与句式提升点</h3>
                      {report.issues.map((issue, idx) => {
                        const meta = issueCatLabel[issue.category] || issueCatLabel.grammar;
                        return (
                          <div key={idx} className="echo-card p-3.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${meta.color}`}
                              >
                                {meta.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => speakEnglish(issue.corrected_text)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E06F12] cursor-pointer"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                                <span>听读音</span>
                              </button>
                            </div>
                            <p className="mt-2 text-[#9E4E28] line-through">{issue.original_text}</p>
                            <p className="mt-1 font-semibold text-[#1F6C62]">
                              -&gt; {issue.corrected_text}
                            </p>
                            {issue.phonetic_tip && (
                              <p className="font-code mt-1 inline-block rounded bg-[#F6F7F9] px-2 py-0.5 text-[10px] text-[#132E35]">
                                音标/重音：{issue.phonetic_tip}
                              </p>
                            )}
                            {issue.explanation && (
                              <p className="mt-1.5 text-[11px] leading-relaxed text-[#7F8C99]">
                                {issue.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Upgraded Model Version */}
                  {report.upgraded_version && (
                    <div className="echo-card p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#132E35]">地道升级示范版</span>
                        <button
                          type="button"
                          onClick={() => speakEnglish(report.upgraded_version)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#FFF3E8] px-3 py-1 text-[11px] font-semibold text-[#E06F12] cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>朗读示范</span>
                        </button>
                      </div>
                      <p className="mt-2 leading-relaxed text-[#132E35]">
                        {report.upgraded_version}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => void drawTopic(topic?.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-3.5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] cursor-pointer"
                  >
                    <Shuffle className="h-4 w-4" />
                    <span>抽取下一道即兴话题</span>
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </>
      )}
    </main>
  );
};
