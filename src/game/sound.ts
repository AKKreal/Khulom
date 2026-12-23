/** เสียงชั่วคราวที่สังเคราะห์ในเบราว์เซอร์ ไม่มีไฟล์เสียง */
type Wave = OscillatorType;

export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private last: Record<string, number> = {};

  /** ต้องเรียกจากการแตะของผู้เล่น เบราว์เซอร์จึงยอมให้มีเสียง */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.gain.value = 0.35;
        const comp = this.ctx.createDynamicsCompressor();
        this.out.connect(comp).connect(this.ctx.destination);
      }
      void this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  swing(): void { this.noise('swing', 0.09, 2600, 900, 0.18); }
  hit(heavy: boolean): void {
    this.tone('hit', heavy ? 190 : 260, 70, 0.1, 'triangle', heavy ? 0.5 : 0.28);
    if (heavy) this.noise('hitn', 0.08, 1800, 300, 0.25);
  }
  cast(): void { this.tone('cast', 420, 880, 0.16, 'sine', 0.3); this.noise('castn', 0.2, 3200, 700, 0.2); }
  boom(): void { this.tone('boom', 130, 36, 0.4, 'sine', 0.8); this.noise('boomn', 0.3, 900, 120, 0.45); }
  hurt(): void { this.tone('hurt', 210, 90, 0.2, 'sawtooth', 0.3); }
  block(): void { this.tone('block', 900, 640, 0.12, 'triangle', 0.35); }
  ult(): void { [262, 392, 523, 784].forEach((f, i) => this.tone(`u${i}`, f, f * 1.01, 0.5, 'triangle', 0.3, i * 0.06)); this.boom(); }
  wave(): void { this.tone('wave', 392, 392, 0.35, 'sine', 0.35); this.tone('wave2', 523, 523, 0.5, 'sine', 0.3, 0.14); }
  win(): void { [523, 659, 784, 1047].forEach((f, i) => this.tone(`w${i}`, f, f, 0.5, 'triangle', 0.35, i * 0.12)); }
  lose(): void { [330, 262, 196].forEach((f, i) => this.tone(`l${i}`, f, f * 0.97, 0.5, 'triangle', 0.35, i * 0.18)); }
  ui(): void { this.tone('ui', 620, 740, 0.06, 'sine', 0.2); }

  private ready(key: string): boolean {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
    if (this.ctx.currentTime - (this.last[key] ?? -1) < 0.045) return false;
    this.last[key] = this.ctx.currentTime;
    return true;
  }

  private envelope(vol: number, at: number, dur: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    g.connect(this.out!);
    return g;
  }

  private tone(key: string, from: number, to: number, dur: number, type: Wave, vol: number, delay = 0): void {
    if (!this.ready(key)) return;
    const at = this.ctx!.currentTime + delay;
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    o.connect(this.envelope(vol, at, dur));
    o.start(at);
    o.stop(at + dur);
  }

  private noise(key: string, dur: number, from: number, to: number, vol: number): void {
    if (!this.ready(key)) return;
    const ctx = this.ctx!;
    const at = ctx.currentTime;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    src.connect(f).connect(this.envelope(vol, at, dur));
    src.start(at);
  }
}
