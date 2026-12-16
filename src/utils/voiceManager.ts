export interface VoiceSettings {
  rate: number;
  pitch: number;
  volume: number;
  preferredLang: string;
  soundEffectsEnabled: boolean;
  continuousMode: boolean;
}

const STORAGE_KEY = 'kanz_yemen_voice_settings_v1';
const DEFAULT_SETTINGS: VoiceSettings = {
  rate: 1,
  pitch: 1,
  volume: 1,
  preferredLang: 'ar-YE',
  soundEffectsEnabled: true,
  continuousMode: true,
};

export class VoiceManager {
  private settings = this.loadSettings();
  private cancelled = false;
  private audioContext: AudioContext | null = null;

  public loadSettings(): VoiceSettings {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<VoiceSettings>;
      return { ...DEFAULT_SETTINGS, ...saved };
    } catch { return { ...DEFAULT_SETTINGS }; }
  }

  public saveSettings(update: Partial<VoiceSettings>): VoiceSettings {
    this.settings = { ...this.settings, ...update };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings)); } catch { /* storage is optional */ }
    return this.getSettings();
  }

  public getSettings(): VoiceSettings { return { ...this.settings }; }

  public playChime(type: 'welcome' | 'listen_start' | 'listen_end' = 'listen_start'): void {
    if (!this.settings.soundEffectsEnabled || typeof window === 'undefined') return;
    try {
      const Context = window.AudioContext;
      if (!Context) return;
      this.audioContext ||= new Context();
      const now = this.audioContext.currentTime;
      const oscillator = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      const startHz = type === 'listen_end' ? 620 : type === 'welcome' ? 440 : 520;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(startHz, now);
      oscillator.frequency.exponentialRampToValueAtTime(type === 'listen_end' ? 420 : 660, now + 0.16);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      oscillator.connect(gain);
      gain.connect(this.audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.21);
    } catch { /* sound effects are optional */ }
  }

  public stop(): void {
    this.cancelled = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  public async speak(text: string, callbacks?: { onStart?: () => void; onEnd?: () => void }): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
    this.stop();
    this.cancelled = false;
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find((candidate) => candidate.lang.toLowerCase() === this.settings.preferredLang.toLowerCase())
      || voices.find((candidate) => candidate.lang.toLowerCase().startsWith('ar'));
    const chunks = text.match(/[^.!؟،؛\n]+[.!؟،؛]?/g)?.map((chunk) => chunk.trim()).filter(Boolean) || [text];
    callbacks?.onStart?.();
    for (const chunk of chunks) {
      if (this.cancelled) break;
      await new Promise<void>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.lang = voice?.lang || this.settings.preferredLang;
        utterance.voice = voice || null;
        utterance.rate = this.settings.rate;
        utterance.pitch = this.settings.pitch;
        utterance.volume = this.settings.volume;
        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        window.speechSynthesis.speak(utterance);
      });
    }
    if (!this.cancelled) callbacks?.onEnd?.();
  }
}