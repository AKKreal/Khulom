import type Phaser from 'phaser';

type Draw = (g: Phaser.GameObjects.Graphics, k: number) => void;

/** เอฟเฟกต์สั้น ๆ วาดรวมใน Graphics ตัวเดียว จึงเบาบนมือถือ */
export class Fx {
  private items: { t: number; delay: number; dur: number; draw: Draw }[] = [];
  private bits: { x: number; y: number; vx: number; vy: number; t: number; dur: number; size: number; color: number }[] = [];

  constructor(private readonly g: Phaser.GameObjects.Graphics) {}

  add(dur: number, draw: Draw, delay = 0): void {
    this.items.push({ t: 0, delay, dur, draw });
  }

  burst(x: number, y: number, color: number, count: number, speed: number, size = 5): void {
    for (let i = 0; i < count && this.bits.length < 220; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, dur: 0.3 + Math.random() * 0.3, size: size * (0.6 + Math.random() * 0.8), color });
    }
  }

  clear(): void {
    this.items = [];
    this.bits = [];
    this.g.clear();
  }

  update(dt: number): void {
    const g = this.g;
    g.clear();
    for (const it of this.items) {
      if (it.delay > 0) it.delay -= dt;
      else it.draw(g, Math.min(1, (it.t += dt) / it.dur));
    }
    this.items = this.items.filter((it) => it.t < it.dur);
    for (const b of this.bits) {
      b.t += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.exp(-4 * dt);
      b.vy *= Math.exp(-4 * dt);
      const s = b.size * (1 - b.t / b.dur);
      if (s > 0) g.fillStyle(b.color, 1).fillCircle(b.x, b.y, s);
    }
    this.bits = this.bits.filter((b) => b.t < b.dur);
  }
}

/** fillPoints ใช้แค่ x,y แต่ชนิดข้อมูลของ Phaser ขอ Vector2 */
export function polygon(g: Phaser.GameObjects.Graphics, pts: { x: number; y: number }[]): void {
  g.fillPoints(pts as Phaser.Math.Vector2[], true);
}

/** ใบมีดรูปจันทร์เสี้ยว */
export function crescent(
  g: Phaser.GameObjects.Graphics, x: number, y: number, angle: number, spread: number, r: number, width: number, color: number, alpha: number,
): void {
  const steps = Math.max(8, Math.ceil(spread * 9));
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = angle - spread / 2 + (spread * i) / steps;
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
  }
  for (let i = steps; i >= 0; i--) {
    const a = angle - spread / 2 + (spread * i) / steps;
    const rr = r - width * Math.sin((Math.PI * i) / steps);
    pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
  }
  polygon(g.fillStyle(color, alpha), pts);
}
