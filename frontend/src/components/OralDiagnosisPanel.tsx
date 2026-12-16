import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  History,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import { speakEnglish } from '../utils/speech';
import { convertAudioBlobToWav16k } from '../utils/wavRecorder';
import type {
  OralDiagnosisRecordItem,
  OralPassageItem,
  OralWordDetail,
} from '../types/api';

type Stage = 'ready' | 'recording' | 'confirm' | 'evaluating' | 'report';

export const OralDiagnosisPanel: React.FC = () => {
  const [viewHistory, setViewHistory] = useState(false);
  const [soeConfigured, setSoeConfigured] = useState<boolean | null>(null);
  const [passages, setPassages] = useState<OralPassageItem[]>([]);
  const [passageIdx, setPassageIdx] = useState(0);
  const [customMode, setCustomMode] = useState(false);
  const [customText, setCustomText] = useState('');
  const [loading, setLoading] = useState(true);

  // Recording state
  const [stage, setStage] = useState<Stage>('ready');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [rawAudioBlob, setRawAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Report & history
  const [report, setReport] = useState<OralDiagnosisRecordItem | null>(null);
  const [selectedWord, setSelectedWord] = useState<OralWordDetail | null>(null);
  const [history, setHistory] = useState<OralDiagnosisRecordItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopHardware = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .getOralPassages()
      .then((res) => {
        if (active) {
          setSoeConfigured(res.soe_configured);
          setPassages(res.passages);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : '加载朗读段落失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stopHardware();
    };
  }, [stopHardware]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    if (!viewHistory) return;
    setLoadingHistory(true);
    apiClient
      .getOralHistory(20)
      .then((res) => setHistory(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : '加载诊断记录失败'))
      .finally(() => setLoadingHistory(false));
  }, [viewHistory]);

  const activePassage = passages[passageIdx] ?? null;
  const activeRefText = customMode ? customText.trim() : activePassage?.ref_text ?? '';
  const activeTitle = customMode ? '自定义段落口语自评' : activePassage?.title ?? '口语朗读自评';

  const resetAudio = () => {
    stopHardware();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setRawAudioBlob(null);
    setElapsedSec(0);
    setStage('ready');
    setError(null);
  };

  const startRecording = async () => {
    if (!activeRefText || activeRefText.length < 2) {
      setError('请先选择或输入需要朗读的英文内容');
      return;
    }
    setError(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setRawAudioBlob(null);
    setElapsedSec(0);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('当前浏览器不支持麦克风录音，你可以点击下方“上传录音文件”进行评测');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          setRawAudioBlob(blob);
          setAudioUrl(URL.createObjectURL(blob));
          setStage('confirm');
        } else {
          setStage('ready');
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      setStage('recording');

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSec(secs);
        if (secs >= 55) {
          stopHardware();
        }
      }, 250);
    } catch {
      setError('未获得麦克风权限，请允许浏览器访问麦克风或直接上传本地录音文件');
    }
  };

  const handleStopRecording = () => {
    stopHardware();
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setRawAudioBlob(file);
    setAudioUrl(URL.createObjectURL(file));
    setStage('confirm');
    e.target.value = '';
  };

  const handleSubmitSOE = async () => {
    if (!rawAudioBlob) {
      setError('请先录制或选择一段英文朗读音频');
      return;
    }
    if (!activeRefText || activeRefText.length < 2) {
      setError('参考英文内容不能为空');
      return;
    }
    setError(null);
    setStage('evaluating');
    setSelectedWord(null);
    try {
      // 浏览器端自动重采样编码为腾讯 SOE 严格要求的 16kHz / 16bit / 单声道 PCM WAV
      const wav16k = await convertAudioBlobToWav16k(rawAudioBlob);
      const wordCount = activeRefText.split(/\s+/).filter(Boolean).length;
      const evalMode = wordCount <= 12 ? 1 : 2; // <=12词用句子模式，更长用段落模式
      const res = await apiClient.evaluateOralRecording({
        audioWav: wav16k,
        refText: activeRefText,
        passageTitle: activeTitle,
        evalMode,
      });
      setReport(res);
      setStage('report');
    } catch (err) {
      setError(err instanceof Error ? err.message : '腾讯云口语评测失败');
      setStage('confirm');
    }
  };

  const wordColorClass = (w: OralWordDetail) => {
    if (w.match_tag === 2) {
      return 'bg-[#16202E]/[0.06] text-[#5A6577] line-through decoration-[#C4663A]';
    }
    if (w.match_tag === 1) {
      return 'bg-[#C4663A]/15 text-[#9E4E28]';
    }
    if (w.accuracy >= 80) {
      return 'bg-[#1D7A6E]/12 text-[#165E55]';
    }
    if (w.accuracy >= 60) {
      return 'bg-amber-500/15 text-amber-800';
    }
    return 'bg-[#C4663A]/18 text-[#9E4E28] font-semibold';
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-[#2B4570]" />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* Sub-header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-[2px] w-3.5 rounded-full bg-[#132E35]" />
          <span className="text-xs font-semibold text-[#132E35]">朗读跟读</span>
        </div>
        <button
          type="button"
          onClick={() => setViewHistory((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#7F8C99] transition-colors hover:text-[#132E35] cursor-pointer"
        >
          <History className="h-3.5 w-3.5" />
          <span>{viewHistory ? '返回自评' : '诊断记录'}</span>
        </button>
      </div>

      {soeConfigured === false && (
        <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[#C4663A]/30 bg-[#C4663A]/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-[#9E4E28]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            腾讯云口语评测（SOE）密钥暂未配置，请联系管理员在后台完成 SecretId / SecretKey 配置后即可发起真实声学诊断。
          </span>
        </div>
      )}

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#C4663A]/30 bg-[#C4663A]/10 px-3 py-2 text-xs text-[#9E4E28]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ==================== 诊断历史记录 ==================== */}
      {viewHistory ? (
        <div className="mt-3.5 flex-1 space-y-3">
          {loadingHistory ? (
            <div className="flex justify-center py-14">
              <Loader2 className="h-6 w-6 animate-spin text-[#2B4570]" />
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#16202E]/15 bg-white py-12 text-center text-xs text-[#5A6577]">
              暂无口语录音诊断记录，快去朗读一段试试吧！
            </div>
          ) : (
            history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setReport(item);
                  setSelectedWord(null);
                  setStage('report');
                  setViewHistory(false);
                }}
                className="w-full rounded-2xl border border-[#16202E]/[0.08] bg-white p-4 text-left shadow-2xs hover:border-[#2B4570]/35 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#16202E]">{item.passage_title}</span>
                  <span className="font-code rounded-lg bg-[#2B4570]/10 px-2 py-0.5 text-xs font-bold text-[#2B4570]">
                    {item.suggested_score} 分
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 font-code text-[10px] text-[#5A6577]">
                  <span>发音 {item.pron_accuracy}</span>
                  <span>·</span>
                  <span>停顿 {item.pause_score}</span>
                  <span>·</span>
                  <span>流利 {item.pron_fluency}</span>
                  <span>·</span>
                  <span>完整 {item.pron_completion}</span>
                </div>
                <p className="mt-1.5 text-[10px] text-[#5A6577]/75">
                  {new Date(item.created_at).toLocaleString()}
                </p>
              </button>
            ))
          )}
        </div>
      ) : stage === 'evaluating' ? (
        <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
          <Sparkles className="h-8 w-8 animate-pulse text-[#FF8A2B]" />
          <p className="mt-3 text-sm font-bold text-[#132E35]">正在生成口语诊断报告</p>
          <p className="mt-1 text-xs text-[#7F8C99]">
            正在分析逐词发音准确度、停顿节奏与流利度...
          </p>
        </div>
      ) : stage === 'report' && report ? (
        /* ==================== 发音/停顿/流利度诊断报告 ==================== */
        <div className="animate-fade-up mt-3.5 space-y-3.5">
          {/* Top Score Banner */}
          <div className="rounded-[26px] bg-[#132E35] p-5 text-white shadow-[0_12px_30px_-12px_rgba(19,46,53,0.3)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-code text-[10px] tracking-widest text-white/65 uppercase">
                  ORAL DIAGNOSIS
                </span>
                <h2 className="font-editorial mt-1 text-lg font-semibold">{report.passage_title}</h2>
                <p className="mt-1 font-code text-[11px] text-white/75">
                  时长 {(report.duration_ms / 1000).toFixed(1)}s · 语速{' '}
                  {report.pause_analysis?.wpm ?? 0} WPM
                </p>
              </div>
              <div className="rounded-2xl bg-[#FF8A2B] px-3.5 py-2 text-center shadow-sm">
                <div className="font-code text-2xl font-bold leading-none text-white">
                  {report.suggested_score}
                </div>
                <div className="mt-1 text-[10px] text-white/90">综合分</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2">
              {[
                { k: '发音准确', v: report.pron_accuracy },
                { k: '停顿节奏', v: report.pause_score },
                { k: '流利度', v: report.pron_fluency },
                { k: '完整度', v: report.pron_completion },
              ].map((m) => (
                <div key={m.k} className="rounded-xl bg-white/12 py-2 text-center">
                  <div className="font-code text-sm font-bold">{m.v}</div>
                  <div className="text-[10px] text-white/75">{m.k}</div>
                </div>
              ))}
            </div>
          </div>

          {audioUrl && (
            <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-3">
              <p className="mb-1 text-[11px] font-semibold text-[#5A6577]">本次录音回放：</p>
              <audio controls src={audioUrl} className="h-9 w-full" />
            </div>
          )}

          {/* Word-by-word Pronunciation Heatmap */}
          {report.words_detail.length > 0 && (
            <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#16202E]">逐词发音染色图（点击单词查音素）</h3>
                <div className="flex items-center gap-2 text-[10px] text-[#5A6577]">
                  <span className="text-[#165E55]">● 优</span>
                  <span className="text-amber-700">● 良</span>
                  <span className="text-[#9E4E28]">● 需纠音</span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {report.words_detail.map((w, idx) => (
                  <button
                    key={`${w.word}-${idx}`}
                    type="button"
                    onClick={() => setSelectedWord(w)}
                    className={`rounded-lg px-2 py-1 text-xs transition-all cursor-pointer ${wordColorClass(w)} ${
                      selectedWord === w ? 'ring-2 ring-[#2B4570]' : ''
                    }`}
                  >
                    {w.word}
                  </button>
                ))}
              </div>

              {selectedWord && (
                <div className="animate-fade-up mt-3 rounded-xl border border-[#2B4570]/20 bg-[#FAF9F5] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <strong className="text-sm text-[#16202E]">{selectedWord.word}</strong>
                      <span className="font-code rounded bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#2B4570]">
                        {selectedWord.match_tag === 2
                          ? '漏读'
                          : selectedWord.match_tag === 1
                            ? '多读'
                            : `准确度 ${selectedWord.accuracy}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakEnglish(selectedWord.word)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#2B4570]/10 px-2.5 py-1 text-[11px] font-semibold text-[#2B4570] cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>听标准读音</span>
                    </button>
                  </div>

                  {selectedWord.phones.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedWord.phones.map((p, i) => (
                        <span
                          key={`${p.phone}-${i}`}
                          className={`font-code rounded px-1.5 py-0.5 text-[10px] ${
                            p.accuracy < 70
                              ? 'bg-[#C4663A]/15 font-semibold text-[#9E4E28]'
                              : 'bg-white text-[#5A6577]'
                          }`}
                        >
                          /{p.phone}/ {p.accuracy}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Acoustic Pause Diagnosis */}
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#16202E]">停顿与节奏诊断</h3>
              <span className="font-code text-[11px] text-[#5A6577]">
                异常停顿 {report.pause_analysis?.unnatural_pause_count ?? 0} 处 · 最长{' '}
                {((report.pause_analysis?.max_pause_ms ?? 0) / 1000).toFixed(1)}s
              </span>
            </div>
            {report.pause_analysis?.pauses && report.pause_analysis.pauses.length > 0 ? (
              <div className="mt-2.5 space-y-1.5">
                {report.pause_analysis.pauses.map((p, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl bg-[#FAF9F5] px-3 py-2 text-[11px]"
                  >
                    <span className="text-[#16202E]">
                      “{p.after_word}” <span className="mx-1 font-code text-[10px] font-semibold text-[#C4663A]">/ 停顿 /</span> “{p.before_word}”
                    </span>
                    <span
                      className={`font-code font-semibold ${
                        p.severity === 'long' ? 'text-[#C4663A]' : 'text-amber-700'
                      }`}
                    >
                      {(p.gap_ms / 1000).toFixed(2)}s
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-[#165E55]">
                未检测到明显的词间异常长停顿，整体换气与节奏较为顺畅。
              </p>
            )}
          </div>

          {/* Problem Summary & Improvement Guide */}
          <div className="rounded-2xl border border-[#16202E]/[0.08] bg-white p-4 text-xs space-y-3">
            <div>
              <h3 className="font-bold text-[#16202E]">问题汇总</h3>
              <ul className="mt-1.5 space-y-1 text-[#5A6577]">
                {report.issue_summary.map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    • {line}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t border-[#16202E]/[0.06] pt-3">
              <h3 className="font-bold text-[#165E55]">针对性改进指引</h3>
              <ul className="mt-1.5 space-y-1.5 text-[#16202E]">
                {report.improvement_guide.map((line, i) => (
                  <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D7A6E]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={resetAudio}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-3.5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>重新录制或换一段朗读</span>
          </button>
        </div>
      ) : (
        /* ==================== 朗读选材与录音区 ==================== */
        <div className="animate-fade-up mt-3.5 flex flex-1 flex-col justify-between space-y-4">
          <div className="echo-card p-5">
            {/* Passage Selector / Custom Toggle */}
            <div className="flex items-center justify-between gap-2">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
                {passages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={stage === 'recording'}
                    onClick={() => {
                      setCustomMode(false);
                      setPassageIdx(idx);
                      if (stage === 'confirm') resetAudio();
                    }}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      !customMode && passageIdx === idx
                        ? 'bg-[#132E35] text-white'
                        : 'bg-[#F2F4F7] text-[#7F8C99] hover:text-[#132E35]'
                    }`}
                  >
                    段落 {idx + 1} · {p.level}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={stage === 'recording'}
                onClick={() => setCustomMode((v) => !v)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  customMode
                    ? 'bg-[#FF8A2B] text-white'
                    : 'bg-[#F2F4F7] text-[#7F8C99] hover:text-[#132E35]'
                }`}
              >
                <Edit3 className="h-3 w-3" />
                <span>自定</span>
              </button>
            </div>

            {customMode ? (
              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-semibold text-[#132E35]">
                  输入或粘贴你想朗读自评的外语句子或段落：
                </label>
                <textarea
                  rows={4}
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  placeholder="例如：Practicing English aloud every day helps me speak more smoothly and confidently."
                  className="w-full rounded-2xl border border-[#132E35]/10 bg-[#F6F7F9] p-3.5 text-xs leading-relaxed outline-none focus:border-[#FF8A2B] focus:bg-white"
                />
              </div>
            ) : activePassage ? (
              <div className="mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-editorial text-[17px] font-semibold text-[#132E35]">
                    {activePassage.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => speakEnglish(activePassage.ref_text)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFF3E8] px-3 py-1.5 text-[11px] font-semibold text-[#E06F12] transition-colors hover:bg-[#FFE6D0] cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>听示范</span>
                  </button>
                </div>

                <p className="mt-3 rounded-2xl bg-[#F6F7F9] p-4 text-[14px] leading-[1.75] text-[#132E35]">
                  {activePassage.ref_text}
                </p>
                <div className="mt-3 flex items-center gap-2 border-l-[3px] border-[#F2B950] pl-2.5 text-[11.5px] text-[#7F8C99]">
                  <span>发音要点：{activePassage.focus_tip}</span>
                </div>
              </div>
            ) : null}

            {/* Recorded Audio Preview (Confirm Stage) */}
            {stage === 'confirm' && audioUrl && (
              <div className="mt-4 rounded-2xl bg-[#FFF3E8] p-3">
                <p className="mb-1.5 text-[11px] font-semibold text-[#C6610C]">
                  录音已完成，可先回听确认再提交诊断：
                </p>
                <audio controls src={audioUrl} className="h-9 w-full" />
              </div>
            )}
          </div>

          {/* Bottom Controls */}
          <div className="space-y-2.5">
            {stage === 'ready' && (
              <>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-4 text-sm font-semibold text-white shadow-[0_12px_26px_-8px_rgba(255,138,43,0.52)] hover:bg-[#ED7B1D] active:scale-[0.985] cursor-pointer"
                >
                  <Mic className="h-4 w-4 text-white" />
                  <span>开始朗读录音</span>
                </button>
                <div className="flex justify-center pt-0.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#7F8C99] hover:text-[#132E35] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>或上传本地录音文件自评</span>
                  </button>
                </div>
              </>
            )}

            {stage === 'recording' && (
              <div className="space-y-3 text-center">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF3E8] px-4 py-1.5 text-xs font-semibold text-[#E06F12]">
                  <span className="h-2 w-2 animate-ping rounded-full bg-[#FF8A2B]" />
                  <span className="font-code">正在录音 {elapsedSec}s / 55s</span>
                </div>
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#132E35] py-4 text-sm font-semibold text-white shadow-md active:scale-[0.98] cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-white" />
                  <span>完成朗读</span>
                </button>
              </div>
            )}

            {stage === 'confirm' && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={resetAudio}
                  className="rounded-full bg-white py-3.5 text-xs font-semibold text-[#7F8C99] shadow-2xs ring-1 ring-[#132E35]/[0.08] cursor-pointer"
                >
                  重新录制
                </button>
                <button
                  type="button"
                  onClick={() => void handleSubmitSOE()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF8A2B] py-3.5 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>提交口语诊断</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
