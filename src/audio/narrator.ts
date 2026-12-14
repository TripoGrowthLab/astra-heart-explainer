export type NarrationLang = "en" | "zh";

export interface NarratorCallbacks {
  onStateChange: (speaking: boolean, activePartId: string | null) => void;
  onFinished?: (partId: string) => void;
}

export class VoiceNarrator {
  private muted = false;
  private lang: NarrationLang = "en";
  private activePartId: string | null = null;
  private callbacks: NarratorCallbacks;
  private fallbackTimer: number | null = null;

  constructor(callbacks: NarratorCallbacks) {
    this.callbacks = callbacks;
  }

  public isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stop();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setLang(lang: NarrationLang): void {
    this.lang = lang;
  }

  public getLang(): NarrationLang {
    return this.lang;
  }

  public stop(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.activePartId = null;
    this.callbacks.onStateChange(false, null);
  }

  public speak(partId: string, textEn: string, textZh: string, onEndOnce?: () => void): void {
    this.stop();
    const text = this.lang === "en" ? textEn : textZh;

    if (this.muted || !this.isSupported()) {
      // Even when muted or unsupported (e.g. headless browser), support timed Auto-Tour progression
      if (onEndOnce) {
        this.activePartId = partId;
        this.callbacks.onStateChange(false, partId);
        this.fallbackTimer = window.setTimeout(() => {
          this.fallbackTimer = null;
          onEndOnce();
        }, 4200);
      }
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.lang === "en" ? "en-US" : "zh-CN";
    utterance.rate = this.lang === "en" ? 1.02 : 1.08;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      this.lang === "en"
        ? voices.find((v) => /Samantha|Daniel|Google US English|Alex|Aaron/i.test(v.name) && /en/i.test(v.lang)) ??
          voices.find((v) => v.lang.toLowerCase().startsWith("en"))
        : voices.find((v) => /Tingting|Meijia|Google 普通话|Sinji/i.test(v.name) && /zh/i.test(v.lang)) ??
          voices.find((v) => v.lang.toLowerCase().startsWith("zh"));
    if (preferred) utterance.voice = preferred;

    this.activePartId = partId;
    this.callbacks.onStateChange(true, partId);

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      if (this.activePartId === partId) {
        this.activePartId = null;
        this.callbacks.onStateChange(false, null);
      }
      this.callbacks.onFinished?.(partId);
      onEndOnce?.();
    };

    utterance.onend = done;
    utterance.onerror = done;

    window.speechSynthesis.speak(utterance);
  }
}
