import Phaser from 'phaser';
import { type Battle, type BattleEvent, type Enemy, type Shape } from '../sim/battle';
import { ARENA } from '../sim/config';
import { ART, type ArtKey, loadArt } from './art';
import { Fx, crescent, polygon } from './fx';
import type { Sound } from './sound';

const TONES = { jade: 0x7df0cd, gold: 0xffd775, red: 0xff7a5c };
const STEP = 1 / 60;
const FONT = '"Chakra Petch", sans-serif';

interface EnemyView {
  body: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  flash: number;
}

export interface SceneHooks {
  sound: Sound;
  input: () => { mx: number; my: number };
  onEvent: (e: BattleEvent) => void;
  onFrame: () => void;
  onReady: () => void;
}

/** วาดผลของ Battle อย่างเดียว ไม่มีกฎการต่อสู้อยู่ในไฟล์นี้ */
export class BattleScene extends Phaser.Scene {
  battle: Battle | null = null;
  paused = false;

  private acc = 0;
  private clock = 0;
  private freeze = 0;
  private swing = 1;
  private swingAngle = 0;
  private swingSide = 1;
  private hero!: Phaser.GameObjects.Image;
  private sword!: Phaser.GameObjects.Image;
  private heroShadow!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.Graphics;
  private air!: Phaser.GameObjects.Graphics;
  private bars!: Phaser.GameObjects.Graphics;
  private fx!: Fx;
  private views = new Map<number, EnemyView>();
  private numbers: Phaser.GameObjects.Text[] = [];
  private nextNumber = 0;

  constructor(private readonly hooks: SceneHooks) {
    super('battle');
  }

  create(): void {
    void this.build();
  }

  private async build(): Promise<void> {
    await loadArt(this.textures);
    const shadow = document.createElement('canvas');
    shadow.width = 128;
    shadow.height = 64;
    const c = shadow.getContext('2d')!;
    c.scale(1, 0.5);
    const grad = c.createRadialGradient(64, 64, 10, 64, 64, 64);
    grad.addColorStop(0, 'rgba(6,24,28,.6)');
    grad.addColorStop(1, 'rgba(6,24,28,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
    this.textures.addCanvas('shadow', shadow);

    this.cameras.main.setBackgroundColor('#0c2c36');
    this.add.image(ARENA.w / 2, ARENA.h / 2, 'floor').setDisplaySize(ART.floor.w, ART.floor.h).setDepth(-10);
    this.ground = this.add.graphics().setDepth(-5);
    this.air = this.add.graphics().setDepth(4000);
    this.bars = this.add.graphics().setDepth(4500);
    this.fx = new Fx(this.add.graphics().setDepth(4100).setBlendMode(Phaser.BlendModes.ADD));
    this.heroShadow = this.add.image(0, 0, 'shadow').setDisplaySize(62, 30).setDepth(-1);
    this.hero = this.sprite('hero');
    this.sword = this.sprite('sword').setOrigin(0.1, 0.5);
    for (let i = 0; i < 28; i++) {
      this.numbers.push(this.add.text(0, 0, '', {
        fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#fff', stroke: '#10292f', strokeThickness: 6, resolution: 2,
      }).setOrigin(0.5).setDepth(5000).setVisible(false));
    }
    this.start(null);
    this.hooks.onReady();
  }

  /** เริ่มด่านใหม่ หรือส่ง null เพื่อแสดงฉากหน้าเมนู */
  start(battle: Battle | null): void {
    this.battle = battle;
    this.paused = false;
    this.acc = this.freeze = 0;
    this.swing = 1;
    for (const v of this.views.values()) this.dropView(v);
    this.views.clear();
    this.fx.clear();
    for (const n of this.numbers) {
      this.tweens.killTweensOf(n);
      n.setVisible(false);
    }
    this.follow(true);
  }

  override update(_time: number, delta: number): void {
    if (!this.hero) return;
    const dt = Math.min(0.05, delta / 1000);
    if (!this.paused) this.advance(dt);
    this.hooks.onFrame();
  }

  /** เดินเกม dt วินาทีแล้ววาด แยกไว้ให้การทดสอบเร่งเวลาได้ */
  advance(dt: number): void {
    this.clock += dt;
    const b = this.battle;
    if (b) {
      if (this.freeze > 0) this.freeze -= dt;
      else {
        this.acc += dt;
        while (this.acc >= STEP) {
          this.acc -= STEP;
          b.step(STEP, this.hooks.input());
          for (const e of b.drainEvents()) this.show(e);
        }
      }
    }
    this.swing = Math.min(1, this.swing + dt / 0.2);
    this.drawHero();
    this.drawEnemies(dt);
    this.drawGround();
    this.fx.update(dt);
    this.follow(false);
  }

  private sprite(key: ArtKey): Phaser.GameObjects.Image {
    const a = ART[key];
    return this.add.image(0, 0, key).setDisplaySize(a.w, a.h).setOrigin(0.5, a.foot);
  }

  // ---------- กล้อง ----------

  private follow(snap: boolean): void {
    const cam = this.cameras.main;
    const dpr = this.game.registry.get('dpr') as number;
    const w = cam.width / dpr;
    const h = cam.height / dpr;
    const view = this.battle ? 560 : 330;
    const zoom = Phaser.Math.Clamp(Math.min(w, h) / view, 0.5, 2.4);
    cam.setZoom(zoom * dpr);
    const p = this.battle?.player ?? { x: ARENA.w / 2 + Math.sin(this.clock * 0.4) * 8, y: ARENA.h / 2 };
    // เลื่อนกล้องไปทางบอสเล็กน้อย ให้เห็นบอสและท่าโจมตีบนจอเตี้ย
    const boss = this.battle?.enemies.find((e) => e.kind === 'boss');
    const lead = (d: number, max: number) => Phaser.Math.Clamp(d * 0.4, -max, max);
    const tx = p.x + (boss ? lead(boss.x - p.x, (w / zoom) * 0.22) : 0);
    const ty = p.y - 20 + (boss ? lead(boss.y - p.y, (h / zoom) * 0.22) : 0);
    const k = snap || !this.battle ? 1 : 0.1;
    const cx = cam.scrollX + cam.width / 2;
    const cy = cam.scrollY + cam.height / 2;
    cam.centerOn(cx + (tx - cx) * k, cy + (ty - cy) * k);
  }

  // ---------- ตัวละคร ----------

  private drawHero(): void {
    const p = this.battle?.player;
    const x = p?.x ?? ARENA.w / 2;
    const y = p?.y ?? ARENA.h / 2;
    const facing = p?.facing ?? 0.3;
    const leap = p?.leap ? Math.sin(Math.min(1, p.leap.t / p.leap.dur) * Math.PI) * 90 : 0;
    const run = p?.moving ? Math.abs(Math.sin(this.clock * 13)) : 0;
    const breathe = Math.sin(this.clock * 3) * 0.02;
    const down = this.battle?.over === 'lose';
    const left = Math.cos(facing) < 0;
    const a = ART.hero;
    this.heroShadow.setPosition(x, y + 4).setAlpha(1 - leap / 160);
    this.hero.setPosition(x, y + 8 - run * 6 - leap).setFlipX(left).setDepth(y)
      .setDisplaySize(a.w * (1 - breathe), a.h * (1 + breathe + run * 0.04))
      .setRotation(down ? (left ? -1.4 : 1.4) : p?.moving ? (left ? -0.07 : 0.07) : 0)
      .setAlpha(p && p.invuln > 0 && !p.dash && !p.leap && !down ? 0.72 : 1);
    const k = 1 - (1 - this.swing) ** 3;
    const rest = left ? Math.PI - 0.75 : 0.75;
    const rot = this.swing < 1 ? this.swingAngle + (k - 0.5) * 2.9 * this.swingSide : rest;
    this.sword.setPosition(x + Math.cos(rot) * 14, y - 14 - run * 6 - leap + Math.sin(rot) * 10)
      .setRotation(rot).setDepth(y + (Math.sin(rot) >= -0.2 ? 1 : -1)).setVisible(!down);

    const g = this.air;
    g.clear();
    if (p && p.shield > 0) {
      g.fillStyle(TONES.jade, 0.16).fillCircle(x, y - 24, 52);
      g.lineStyle(4, TONES.jade, 0.4 + 0.6 * (p.shield / p.shieldMax)).strokeCircle(x, y - 24, 52);
    }
    if (p && p.buffT > 0) {
      const r = 34 + Math.sin(this.clock * 9) * 3;
      g.lineStyle(3, TONES.red, 0.8).strokeEllipse(x, y + 4, r * 2, r);
    }
    for (const b of this.battle?.projectiles ?? []) {
      g.fillStyle(0x3b1d6e, 1).fillCircle(b.x, b.y - 14, b.r + 4);
      g.fillStyle(0xe0c8ff, 1).fillCircle(b.x, b.y - 14, b.r - 2);
    }
  }

  private drawEnemies(dt: number): void {
    const alive = new Set<number>();
    this.bars.clear();
    for (const e of this.battle?.enemies ?? []) {
      alive.add(e.id);
      let v = this.views.get(e.id);
      if (!v) {
        v = { body: this.sprite(e.kind), shadow: this.add.image(0, 0, 'shadow').setDepth(-1).setDisplaySize(e.r * 3.1, e.r * 1.5), flash: 0 };
        this.views.set(e.id, v);
      }
      this.drawEnemy(e, v, dt);
    }
    for (const [id, v] of this.views) {
      if (alive.has(id)) continue;
      this.dropView(v);
      this.views.delete(id);
    }
  }

  private drawEnemy(e: Enemy, v: EnemyView, dt: number): void {
    const a = ART[e.kind];
    const float = e.kind === 'spirit' ? 14 + Math.sin(this.clock * 4 + e.id) * 5 : 0;
    const bob = Math.sin(this.clock * (e.kind === 'boss' ? 3 : 8) + e.id) * 0.035;
    const squash = e.busy > 0 ? 0.1 : 0;
    v.flash = Math.max(0, v.flash - dt);
    v.shadow.setPosition(e.x, e.y + e.r * 0.45);
    v.body.setPosition(e.x + (e.stun > 0 ? Math.sin(this.clock * 40) * 2 : 0), e.y + e.r * 0.6 - float)
      .setDepth(e.y).setFlipX(e.faceLeft)
      .setDisplaySize(a.w * (1 + squash - bob), a.h * (1 - squash + bob));
    if (v.flash > 0) v.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (e.kind === 'boss' && e.enraged) v.body.setTint(0xffb090).setTintMode(Phaser.TintModes.MULTIPLY);
    else v.body.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    if (e.kind !== 'boss' && e.hp < e.maxHp) {
      const w = e.r * 2;
      const y = e.y + e.r * 0.6 - a.h * a.foot - float - 8;
      this.bars.fillStyle(0x10292f, 0.85).fillRect(e.x - w / 2 - 2, y - 2, w + 4, 9);
      this.bars.fillStyle(0xff7a5c, 1).fillRect(e.x - w / 2, y, w * Math.max(0, e.hp / e.maxHp), 5);
    }
  }

  private dropView(v: EnemyView): void {
    v.body.destroy();
    v.shadow.destroy();
  }

  // ---------- พื้นและคำเตือน ----------

  private drawGround(): void {
    const g = this.ground;
    g.clear();
    for (const t of this.battle?.telegraphs ?? []) {
      const k = Math.min(1, t.t / t.dur);
      this.paintShape(g, t.shape, 0xff4b3a, 0.24, 1);
      this.paintShape(g, t.shape, 0xff4b3a, 0.38, k);
      if (t.shape.kind === 'circle') g.lineStyle(4, 0xffd0a8, 0.95).strokeCircle(t.shape.x, t.shape.y, t.shape.r);
    }
  }

  private paintShape(g: Phaser.GameObjects.Graphics, s: Shape, color: number, alpha: number, k: number): void {
    g.fillStyle(color, alpha);
    if (s.kind === 'circle') {
      g.fillCircle(s.x, s.y, s.r * k);
      return;
    }
    const c = Math.cos(s.angle);
    const n = Math.sin(s.angle);
    const l = s.len * k;
    const w = s.w / 2;
    polygon(g, [
      { x: s.x - n * w, y: s.y + c * w }, { x: s.x + c * l - n * w, y: s.y + n * l + c * w },
      { x: s.x + c * l + n * w, y: s.y + n * l - c * w }, { x: s.x + n * w, y: s.y - c * w },
    ]);
  }

  // ---------- เหตุการณ์จากการต่อสู้ ----------

  private show(e: BattleEvent): void {
    const { sound } = this.hooks;
    const cam = this.cameras.main;
    switch (e.k) {
      case 'swing':
        this.swing = 0;
        this.swingAngle = e.angle;
        this.swingSide *= -1;
        sound.swing();
        break;
      case 'arc': {
        this.swing = 0;
        this.swingAngle = e.angle;
        const color = e.ult ? 0xffe39a : TONES.jade;
        this.fx.add(e.ult ? 0.34 : 0.24, (g, k) => {
          const a = e.angle + (e.ult ? k * 3 : (k - 0.5) * 0.7);
          crescent(g, e.x, e.y - 12, a, Math.min(e.spread, 5.6) * (0.5 + k * 0.5), e.r * (0.75 + k * 0.25), 58 * (1 - k), color, 0.9 * (1 - k * k));
        });
        break;
      }
      case 'line': {
        const color = e.ult ? 0xffe39a : TONES.jade;
        this.fx.add(e.ult ? 0.45 : 0.28, (g, k) => {
          const w = (e.ult ? 26 : 32) * (1 - k);
          const c = Math.cos(e.angle);
          const n = Math.sin(e.angle);
          const len = e.len * Math.min(1, k * 4);
          const y = e.y - 14;
          polygon(g.fillStyle(color, 0.85), [
            { x: e.x, y }, { x: e.x + c * len * 0.6 - n * w, y: y + n * len * 0.6 + c * w },
            { x: e.x + c * len, y: y + n * len }, { x: e.x + c * len * 0.6 + n * w, y: y + n * len * 0.6 - c * w },
          ]);
        });
        break;
      }
      case 'nova': {
        const color = TONES[e.tone];
        this.fx.add(e.ult ? 0.5 : 0.36, (g, k) => {
          const r = e.r * (1 - (1 - k) ** 3);
          g.fillStyle(color, 0.28 * (1 - k)).fillCircle(e.x, e.y, r);
          g.lineStyle(14 * (1 - k) + 1, color, 1 - k).strokeCircle(e.x, e.y, r);
        });
        this.fx.burst(e.x, e.y, color, e.ult ? 22 : 12, 340, 6);
        cam.shake(e.ult ? 180 : 100, e.ult ? 0.008 : 0.004);
        sound.boom();
        break;
      }
      case 'fall':
        this.fx.add(e.delay, (g, k) => {
          const y = e.y - 420 * (1 - k * k);
          g.lineStyle(3, TONES.gold, 0.7).strokeCircle(e.x, e.y, e.r * k);
          polygon(g.fillStyle(TONES.gold, 0.95), [{ x: e.x - 17, y: y - 150 }, { x: e.x + 17, y: y - 150 }, { x: e.x + 14, y: y - 34 }, { x: e.x, y }, { x: e.x - 14, y: y - 34 }]);
        });
        break;
      case 'cast':
        sound.cast();
        break;
      case 'ult':
        this.freeze = 0.16;
        cam.flash(220, 255, 226, 150);
        sound.ult();
        break;
      case 'hit': {
        const v = this.views.get(e.enemy);
        if (v) v.flash = 0.07;
        this.fx.burst(e.x, e.y + 14, e.crit ? TONES.gold : 0xffffff, e.heavy ? 6 : 3, 220, 4);
        this.number(e.x, e.y - 24, String(e.dmg), e.crit ? '#ffe07a' : e.heavy ? '#b8ffe9' : '#ffffff', e.crit ? 1.35 : e.heavy ? 1.1 : 0.85);
        if (e.heavy) this.freeze = Math.max(this.freeze, 0.035);
        sound.hit(e.heavy);
        break;
      }
      case 'die':
        this.fx.burst(e.x, e.y - 10, e.kind === 'spirit' ? 0xc6a8ff : 0xffa45c, e.kind === 'boss' ? 60 : 14, e.kind === 'boss' ? 520 : 260, e.kind === 'boss' ? 11 : 7);
        if (e.kind === 'boss') cam.shake(500, 0.014);
        break;
      case 'hurt': {
        const p = this.battle!.player;
        this.number(p.x, p.y - 74, `−${e.dmg}`, '#ff8d7a', 1);
        cam.shake(130, 0.007);
        sound.hurt();
        break;
      }
      case 'block':
        sound.block();
        break;
      case 'heal': {
        const p = this.battle!.player;
        this.number(p.x, p.y - 74, `+${e.amount}`, '#8dffb0', 0.9);
        break;
      }
      case 'enemySlam': {
        const s = e.shape;
        this.fx.add(0.25, (g, k) => this.paintShape(g, s, 0xff8a5c, 0.6 * (1 - k), 1));
        break;
      }
      case 'wave':
        sound.wave();
        break;
      case 'end':
        if (e.win) sound.win();
        else sound.lose();
        break;
    }
    this.hooks.onEvent(e);
  }

  private number(x: number, y: number, text: string, color: string, scale: number): void {
    const n = this.numbers[this.nextNumber]!;
    this.nextNumber = (this.nextNumber + 1) % this.numbers.length;
    this.tweens.killTweensOf(n);
    n.setText(text).setColor(color).setPosition(x + (Math.random() - 0.5) * 26, y).setScale(scale * 1.35).setAlpha(1).setVisible(true);
    this.tweens.add({ targets: n, y: y - 46, scale, duration: 180, ease: 'Quad.out' });
    this.tweens.add({ targets: n, alpha: 0, delay: 420, duration: 260, onComplete: () => n.setVisible(false) });
  }
}
