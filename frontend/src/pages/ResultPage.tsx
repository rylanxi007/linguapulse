import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Globe2,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  apiClient,
  setCachedAssessment,
  setPendingAssessmentId,
} from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { getLanguageMeta, type AssessmentResult } from '../types/api';

const LEVEL_META: Record<string, { label: string; desc: string }> = {
  A2: { label: '基础蓄力期', desc: '日常核心句型初具雏形' },
  B1: { label: '独立进阶期', desc: '校园与日常话题可自然衔接' },
  B2: { label: '流利突破期', desc: '具备中长篇理解与观点表达力' },
  C1: { label: '高阶自如期', desc: '语感敏锐，胜任学术与深度思辨' },
};

function drawPosterToDataUrl(result: AssessmentResult): string {
  const langMeta = getLanguageMeta(result.target_language);
  const canvas = document.createElement('canvas');
  const w = 780;
  const h = 1040;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#F6F4EF';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, 280);
  grad.addColorStop(0, '#172845');
  grad.addColorStop(0.55, '#264373');
  grad.addColorStop(1, '#1B7D71');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 260);

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(`LINGUAPULSE · 语脉${langMeta.name}学习人格诊断卡`, 54, 68);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText(`${result.english_level}  ·  ${result.mbti_type}`, 54, 142);

  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(result.persona_title, 54, 202);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(580, 74, 146, 116);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 52px monospace';
  ctx.fillText(String(result.english_score), 618, 142);
  ctx.font = '500 16px sans-serif';
  ctx.fillText(`综合${langMeta.name}分`, 606, 174);

  ctx.fillStyle = '#131D2E';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`${langMeta.name}分项能力画像`, 54, 330);

  const bars = [
    { label: '词汇语感 Vocabulary', value: result.sub_scores.vocab, color: '#294678' },
    { label: '情景理解 Comprehension', value: result.sub_scores.comprehension, color: '#1B7D71' },
    { label: '自然表达 Expression', value: result.sub_scores.expression, color: '#C96A3B' },
  ];

  bars.forEach((b, i) => {
    const y = 376 + i * 68;
    ctx.fillStyle = '#5A6577';
    ctx.font = '500 18px sans-serif';
    ctx.fillText(b.label, 54, y);
    ctx.fillStyle = '#131D2E';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`${b.value}`, 690, y);

    ctx.fillStyle = '#E8E4DA';
    ctx.fillRect(54, y + 14, 672, 14);
    ctx.fillStyle = b.color;
    ctx.fillRect(54, y + 14, (672 * b.value) / 100, 14);
  });

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(54, 598, 672, 195);
  ctx.strokeStyle = 'rgba(22,32,46,0.08)';
  ctx.strokeRect(54, 598, 672, 195);

  ctx.fillStyle = '#294678';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('学习人格洞察', 82, 638);

  ctx.fillStyle = '#131D2E';
  ctx.font = '400 20px sans-serif';
  const chars = result.persona_summary.split('');
  let line = '';
  let lineY = 678;
  for (const ch of chars) {
    if (ctx.measureText(line + ch).width > 616) {
      ctx.fillText(line, 82, lineY);
      line = ch;
      lineY += 32;
    } else {
      line += ch;
    }
  }
  if (line) ctx.fillText(line, 82, lineY);

  ctx.fillStyle = '#EDF6F4';
  ctx.fillRect(54, 820, 672, 108);
  ctx.fillStyle = '#1B7D71';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('AI 推荐伴学策略', 82, 858);
  ctx.fillStyle = '#131D2E';
  ctx.font = '500 19px sans-serif';
  ctx.fillText(result.ai_strategy_hint.slice(0, 34), 82, 896);

  ctx.fillStyle = '#5A6577';
  ctx.font = '400 15px sans-serif';
  ctx.fillText(`语脉 · ${langMeta.name}学习人格诊断卡 · MBTI 仅作学习风格参考`, 54, 990);

  return canvas.toDataURL('image/png');
}

export const ResultPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const stateResult = (location.state as { result?: AssessmentResult } | null)?.result ?? null;
  const [result, setResult] = useState<AssessmentResult | null>(stateResult);
  const [loading, setLoading] = useState(!stateResult);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (stateResult) {
      setPendingAssessmentId(stateResult.assessment_id);
      return;
    }
    if (!id) return;
    let active = true;
    (async () => {
      try {
        const data = await apiClient.getAssessment(id);
        if (active) {
          setResult(data);
          setPendingAssessmentId(data.assessment_id);
        }
      } catch (err) {
        if (active) {
          setCachedAssessment(null);
          setPendingAssessmentId(null);
          setError(err instanceof Error ? err.message : '报告加载失败');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, stateResult]);

  const handleSaveCard = () => {
    if (!result) return;
    const url = drawPosterToDataUrl(result);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `LinguaPulse-${result.target_language || 'en'}-${result.english_level}-${result.mbti_type}.png`;
    a.click();
  };

  const handleCopyText = async () => {
    if (!result) return;
    const langMeta = getLanguageMeta(result.target_language);
    const shareText = `我在「语脉」测出了【${langMeta.name} ${result.english_level} · ${result.mbti_type} ${result.persona_title}】（综合分 ${result.english_score}）！推荐伴学策略：${result.ai_strategy_hint}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-5">
        <Loader2 className="h-7 w-7 animate-spin text-[#294678]" />
        <p className="mt-3 text-xs text-[#5A6577]">正在读取你的诊断卡...</p>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-5 text-center">
        <p className="text-xs text-[#C96A3B]">{error || '未找到该测评结果'}</p>
        <Link
          to="/"
          className="mt-4 rounded-2xl bg-[#131D2E] px-5 py-2.5 text-xs font-semibold text-white"
        >
          返回选择语种测评
        </Link>
      </div>
    );
  }

  const langMeta = getLanguageMeta(result.target_language);
  const levelInfo = LEVEL_META[result.english_level] ?? {
    label: '进阶探索期',
    desc: '稳步提升中',
  };

  const mbtiAxes = [
    { left: 'E 外向', right: 'I 静思', pct: result.mbti_dimensions.E_I },
    { left: 'S 实用', right: 'N 语境', pct: result.mbti_dimensions.S_N },
    { left: 'T 逻辑', right: 'F 共情', pct: result.mbti_dimensions.T_F },
    { left: 'J 计划', right: 'P 自由', pct: result.mbti_dimensions.J_P },
  ];

  return (
    <main className="flex-1 px-4 pb-10 pt-2">
      {/* Collectible Mobile Poster Card */}
      <article className="animate-fade-up overflow-hidden rounded-[28px] bg-white shadow-[0_18px_45px_-16px_rgba(19,29,46,0.16)] ring-1 ring-[#16202E]/[0.06]">
        <div
          className={`relative ${langMeta.accent} p-5 text-white`}
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/12 blur-2xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-white/95 backdrop-blur-md">
                <Globe2 className="h-3 w-3 text-[#A5EFE4]" />
                <span>
                  {langMeta.name} · {langMeta.native}
                </span>
              </span>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-editorial text-4xl font-semibold leading-none">
                  {result.english_level}
                </span>
                <span className="text-white/40">×</span>
                <span className="font-code rounded-xl border border-white/15 bg-white/16 px-2.5 py-0.5 text-lg font-semibold backdrop-blur-md">
                  {result.mbti_type}
                </span>
              </div>
              <h1 className="mt-2.5 text-lg font-bold">{result.persona_title}</h1>
              <p className="mt-0.5 text-[11px] text-white/80">
                {levelInfo.label} · {levelInfo.desc}
              </p>
            </div>

            <div className="shrink-0 rounded-2xl border border-white/20 bg-white/14 px-3.5 py-2.5 text-center backdrop-blur-md">
              <div className="font-code text-2xl font-bold leading-none">
                {result.english_score}
              </div>
              <div className="mt-1 text-[10px] text-white/80">综合分</div>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {/* 3 Compact Capability Pills */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '词汇语感', val: result.sub_scores.vocab, color: 'bg-[#294678]' },
              { label: '情景理解', val: result.sub_scores.comprehension, color: 'bg-[#1B7D71]' },
              { label: '自然表达', val: result.sub_scores.expression, color: 'bg-[#C96A3B]' },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-[#F6F4EF] p-2.5 text-center">
                <div className="font-code text-base font-bold text-[#131D2E]">{s.val}</div>
                <div className="mt-0.5 text-[10px] text-[#5A6577]">{s.label}</div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#131D2E]/[0.08]">
                  <div className={`h-full rounded-full ${s.color}`} style={{ width: `${s.val}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Insight & Strategy */}
          <div className="rounded-2xl bg-[#F6F4EF] p-3.5">
            <p className="text-xs leading-relaxed text-[#131D2E]">{result.persona_summary}</p>
            <div className="mt-2.5 rounded-xl bg-[#1B7D71]/[0.09] px-3 py-2 text-[11px] text-[#145C54]">
              <strong>AI 适配策略：</strong>
              {result.ai_strategy_hint}
            </div>
          </div>

          {/* Compact 4-axis MBTI bars */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-1">
            {mbtiAxes.map((axis) => (
              <div key={axis.left}>
                <div className="mb-1 flex justify-between text-[10px] font-medium text-[#5A6577]">
                  <span className={axis.pct >= 50 ? 'text-[#294678]' : ''}>{axis.left}</span>
                  <span className={axis.pct < 50 ? 'text-[#1B7D71]' : ''}>{axis.right}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE4]">
                  <div
                    className="h-full rounded-full bg-[#FF8A2B]"
                    style={{ width: `${axis.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Share / Download Row */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleSaveCard}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#F6F4EF] py-2.5 text-xs font-semibold text-[#131D2E] ring-1 ring-[#16202E]/[0.06] active:scale-[0.98] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#294678]" />
              <span>保存海报图</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#F6F4EF] py-2.5 text-xs font-semibold text-[#131D2E] ring-1 ring-[#16202E]/[0.06] active:scale-[0.98] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#1B7D71]" />
                  <span className="text-[#1B7D71]">已复制</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#5A6577]" />
                  <span>复制文案</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>

      {/* Primary Next Step CTA */}
      <div className="mt-5 space-y-2.5">
        {profile ? (
          <button
            type="button"
            onClick={() => navigate('/assistant')}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-4 text-sm font-semibold text-white shadow-[0_12px_28px_-8px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] active:scale-[0.98] cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-white" />
            <span>开启我的 AI {langMeta.name}专属伴学</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => navigate('/auth?mode=register')}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF8A2B] py-4 text-sm font-semibold text-white shadow-[0_12px_28px_-8px_rgba(255,138,43,0.5)] hover:bg-[#ED7B1D] active:scale-[0.98] cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-white" />
              <span>保存档案 · 解锁 AI {langMeta.name}陪练</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <div className="flex items-center justify-center gap-4 text-xs text-[#5A6577]">
              <button
                type="button"
                onClick={() => navigate('/auth?mode=login')}
                className="font-semibold text-[#131D2E] hover:underline cursor-pointer"
              >
                已有账号绑定
              </button>
              <span className="text-[#131D2E]/20">|</span>
              <Link
                to={`/quiz?lang=${langMeta.code}`}
                className="inline-flex items-center gap-1 hover:text-[#294678]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>重测一次</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
};
