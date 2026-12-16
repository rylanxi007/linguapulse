/**
 * 高清自然语音朗读工具：
 * 1. 优先调用后端 /api/tts/speak 播放真实 Neural MP3（兼容所有手机浏览器与桌面端，无需本地语音包）；
 * 2. 若网络或音频流异常，自动降级为修复后的浏览器原生 speechSynthesis 朗读。
 */

let currentAudio: HTMLAudioElement | null = null;
let currentPlayToken = 0;

export function stopSpeaking(): void {
  currentPlayToken += 1;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function speakWithBrowserFallback(cleaned: string, lang: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    const langTag = lang === 'ja' ? 'ja-JP' : lang === 'es' ? 'es-ES' : 'en-US';
    window.setTimeout(() => {
      try {
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.lang = langTag;
        utter.rate = 0.94;
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang.toLowerCase().startsWith(langTag.toLowerCase())) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(lang));
        if (preferred) utter.voice = preferred;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore
      }
    }, 60);
  } catch {
    // ignore
  }
}

export function speakEnglish(text: string, lang: 'en' | 'ja' | 'es' = 'en'): void {
  const cleaned = text.replace(/→/g, ', ').trim();
  if (!cleaned || typeof window === 'undefined') return;

  stopSpeaking();
  const playToken = currentPlayToken;

  const url = `/api/tts/speak?text=${encodeURIComponent(cleaned.slice(0, 580))}&lang=${encodeURIComponent(lang)}`;
  const audio = new Audio(url);
  currentAudio = audio;

  audio.onerror = () => {
    if (playToken !== currentPlayToken) return;
    speakWithBrowserFallback(cleaned, lang);
  };

  void audio.play().catch(() => {
    if (playToken !== currentPlayToken) return;
    speakWithBrowserFallback(cleaned, lang);
  });
}
