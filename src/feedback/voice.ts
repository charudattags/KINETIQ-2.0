import type { FaultCode } from '../sdk/types';

/**
 * Browser SpeechSynthesis wrapper with per-fault and global cooldowns.
 * Safely no-ops in headless Node environments.
 */
export class VoiceCoach {
  private enabled = true;
  private lastVoiceAt = 0;
  private voiceByCode = new Map<FaultCode, number>();

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.cancel();
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  speak(text: string, code: FaultCode, nowMs = Date.now()): void {
    if (!this.enabled) return;
    if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return;
    if (nowMs - this.lastVoiceAt < 2400) return;
    const last = this.voiceByCode.get(code) ?? 0;
    if (nowMs - last < 3600) return;
    if (speechSynthesis.speaking) return;

    this.voiceByCode.set(code, nowMs);
    this.lastVoiceAt = nowMs;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.03;
    utterance.pitch = 0.96;
    utterance.volume = 0.95;
    speechSynthesis.speak(utterance);
  }

  cancel(): void {
    if (typeof speechSynthesis !== 'undefined') {
      speechSynthesis.cancel();
    }
  }

  reset(): void {
    this.lastVoiceAt = 0;
    this.voiceByCode.clear();
    this.cancel();
  }
}
