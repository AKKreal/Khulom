import { type Ultimate, ULT_COOLDOWN, ULT_POWER } from '../core/fusion';
import { damageBonus } from '../core/mastery';
import { SKILLS, type SkillId } from '../core/skills';
import { ARENA, BOSS_WAVE, ENEMIES, type EnemyKind, PLAYER, WAVES } from './config';

/** กฎการต่อสู้ทั้งหมด ไม่พึ่ง Phaser จึงทดสอบใน Node และย้ายไปเซิร์ฟเวอร์ภายหลังได้ */

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  /** แรงผลักที่ค่อย ๆ หมด */
  kx: number;
  ky: number;
  stun: number;
  attackCd: number;
  /** กำลังง้างท่า ยังเดินไม่ได้ */
  busy: number;
  dash: { vx: number; vy: number; t: number; dmg: number; hit: boolean } | null;
  faceLeft: boolean;
  pattern: number;
  enraged: boolean;
  dead: boolean;
}

export type Shape =
  | { kind: 'circle'; x: number; y: number; r: number }
  | { kind: 'line'; x: number; y: number; angle: number; len: number; w: number };

export interface Telegraph {
  shape: Shape;
  t: number;
  dur: number;
  owner: number;
  fire: () => void;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
}

export type BattleEvent =
  | { k: 'hit'; x: number; y: number; dmg: number; crit: boolean; enemy: number; heavy: boolean }
  | { k: 'die'; x: number; y: number; kind: EnemyKind }
  | { k: 'hurt'; dmg: number }
  | { k: 'block'; dmg: number }
  | { k: 'heal'; amount: number }
  | { k: 'swing'; angle: number }
  | { k: 'arc'; x: number; y: number; angle: number; spread: number; r: number; ult: boolean }
  | { k: 'line'; x: number; y: number; angle: number; len: number; ult: boolean }
  | { k: 'nova'; x: number; y: number; r: number; tone: 'jade' | 'gold' | 'red'; ult: boolean }
  | { k: 'fall'; x: number; y: number; r: number; delay: number }
  | { k: 'cast'; skill: SkillId }
  | { k: 'ult' }
  | { k: 'enemySlam'; shape: Shape }
  | { k: 'wave'; n: number; boss: boolean }
  | { k: 'end'; win: boolean };

export interface BattleInput {
  mx: number;
  my: number;
}

export interface BattleSetup {
  loadout: SkillId[];
  ranks: Record<SkillId, number>;
  ult: Ultimate | null;
  rng?: () => number;
}

interface HitOptions {
  power: number;
  skill?: SkillId;
  ult?: boolean;
  knock?: number;
  stun?: number;
}

const BOSS_STUN_SCALE = 0.3;

export class Battle {
  readonly player = {
    x: ARENA.w / 2, y: ARENA.h * 0.65, r: PLAYER.r,
    hp: PLAYER.hp, maxHp: PLAYER.hp, mana: PLAYER.mana, maxMana: PLAYER.mana,
    facing: -Math.PI / 2, moving: false,
    shield: 0, shieldT: 0, shieldMax: 0, shieldPower: 0, shieldUlt: false,
    buff: 0, buffT: 0, invuln: 0, attackCd: 0,
    dash: null as null | { vx: number; vy: number; t: number },
    leap: null as null | { fx: number; fy: number; tx: number; ty: number; t: number; dur: number },
  };
  enemies: Enemy[] = [];
  telegraphs: Telegraph[] = [];
  projectiles: Projectile[] = [];
  time = 0;
  wave = 0;
  over: 'win' | 'lose' | null = null;
  readonly loadout: SkillId[];
  readonly ult: Ultimate | null;
  readonly cooldowns: number[];
  ultCd = 8;
  /** จำนวนครั้งที่สกิลโดนศัตรู ใช้เป็นแต้มความชำนาญ */
  readonly hits: Partial<Record<SkillId, number>> = {};

  private events: BattleEvent[] = [];
  private queue: { at: number; run: () => void }[] = [];
  private nextId = 1;
  private waveDelay = 1.2;
  private readonly ranks: Record<SkillId, number>;
  private readonly rng: () => number;

  constructor(setup: BattleSetup) {
    this.loadout = [...setup.loadout];
    this.cooldowns = this.loadout.map(() => 0);
    this.ranks = setup.ranks;
    this.ult = setup.ult;
    this.rng = setup.rng ?? Math.random;
  }

  drainEvents(): BattleEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  get ultCooldown(): number {
    return ULT_COOLDOWN * (this.ult?.perks.includes('haste') ? 0.85 : 1);
  }

  step(dt: number, input: BattleInput): void {
    if (this.over) return;
    this.time += dt;
    this.runQueue();
    this.stepPlayer(dt, input);
    for (const e of this.enemies) this.stepEnemy(e, dt);
    this.stepTelegraphs(dt);
    this.stepProjectiles(dt);
    this.separate();
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.stepWaves(dt);
  }

  canCast(slot: number): boolean {
    const id = this.loadout[slot];
    return !!id && !this.over && this.cooldowns[slot]! <= 0 && this.player.mana >= SKILLS[id].mana
      && !this.player.dash && !this.player.leap;
  }

  cast(slot: number): boolean {
    if (!this.canCast(slot)) return false;
    const id = this.loadout[slot]!;
    const def = SKILLS[id];
    this.cooldowns[slot] = def.cooldown;
    this.player.mana -= def.mana;
    this.emit({ k: 'cast', skill: id });
    this.castSkill(id);
    return true;
  }

  canUlt(): boolean {
    return !!this.ult && !this.over && this.ultCd <= 0 && !this.player.leap;
  }

  castUlt(): boolean {
    if (!this.canUlt()) return false;
    const ult = this.ult!;
    this.ultCd = this.ultCooldown;
    this.player.invuln = Math.max(this.player.invuln, 0.9);
    this.emit({ k: 'ult' });
    if (ult.perks.includes('shield')) this.gainShield(100, 6, 0, true);
    this.ultPart(ult.a);
    this.after(0.55, () => this.ultPart(ult.b));
    return true;
  }

  // ---------- ผู้เล่น ----------

  private stepPlayer(dt: number, input: BattleInput): void {
    const p = this.player;
    p.mana = Math.min(p.maxMana, p.mana + PLAYER.manaRegen * dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    this.ultCd = Math.max(0, this.ultCd - dt);
    for (let i = 0; i < this.cooldowns.length; i++) this.cooldowns[i] = Math.max(0, this.cooldowns[i]! - dt);
    if (p.buffT > 0 && (p.buffT -= dt) <= 0) p.buff = 0;
    if (p.shieldT > 0 && (p.shieldT -= dt) <= 0) this.popShield();

    if (p.leap) {
      p.leap.t += dt;
      const k = Math.min(1, p.leap.t / p.leap.dur);
      p.x = p.leap.fx + (p.leap.tx - p.leap.fx) * k;
      p.y = p.leap.fy + (p.leap.ty - p.leap.fy) * k;
      if (k >= 1) p.leap = null;
      return;
    }
    if (p.dash) {
      p.x += p.dash.vx * dt;
      p.y += p.dash.vy * dt;
      if ((p.dash.t -= dt) <= 0) p.dash = null;
      this.clamp(p);
      return;
    }
    const len = Math.hypot(input.mx, input.my);
    p.moving = len > 0.12;
    if (p.moving) {
      const k = Math.min(1, len) / len;
      p.x += input.mx * k * PLAYER.speed * dt;
      p.y += input.my * k * PLAYER.speed * dt;
      p.facing = Math.atan2(input.my, input.mx);
      this.clamp(p);
    }
    if (p.attackCd <= 0) {
      const target = this.nearest(p.x, p.y, PLAYER.attackRange);
      if (target) {
        const angle = Math.atan2(target.y - p.y, target.x - p.x);
        p.facing = angle;
        p.attackCd = PLAYER.attackCd;
        this.emit({ k: 'swing', angle });
        const n = this.hitArc(angle, PLAYER.attackSpread, PLAYER.attackRange, { power: 1, knock: 60 });
        p.mana = Math.min(p.maxMana, p.mana + n * PLAYER.manaPerHit);
      }
    }
  }

  /** ทิศที่สกิลจะเล็ง: ศัตรูใกล้สุดในระยะ ไม่มีก็ใช้ทิศที่หันอยู่ */
  private aim(range: number): number {
    const p = this.player;
    const t = this.nearest(p.x, p.y, range);
    return t ? Math.atan2(t.y - p.y, t.x - p.x) : p.facing;
  }

  private castSkill(id: SkillId): void {
    const p = this.player;
    const power = SKILLS[id].power;
    switch (id) {
      case 'slash': {
        const angle = this.aim(230);
        p.facing = angle;
        this.emit({ k: 'arc', x: p.x, y: p.y, angle, spread: 2.9, r: 165, ult: false });
        this.hitArc(angle, 2.9, 165, { power, skill: id, knock: 260 });
        break;
      }
      case 'thrust': {
        const angle = this.aim(320);
        const len = 250;
        const dur = 0.16;
        p.facing = angle;
        p.dash = { vx: (Math.cos(angle) * len) / dur, vy: (Math.sin(angle) * len) / dur, t: dur };
        p.invuln = Math.max(p.invuln, dur + 0.15);
        this.emit({ k: 'line', x: p.x, y: p.y, angle, len: len + 40, ult: false });
        this.hitLine(p.x, p.y, angle, len + 40, 44, { power, skill: id, knock: 80 });
        break;
      }
      case 'shield':
        this.gainShield(PLAYER.shield * damageBonus(this.ranks.shield), 4, power, false);
        this.emit({ k: 'nova', x: p.x, y: p.y, r: 80, tone: 'jade', ult: false });
        break;
      case 'leap': {
        const t = this.nearest(p.x, p.y, 320);
        const angle = t ? Math.atan2(t.y - p.y, t.x - p.x) : p.facing;
        const dist = t ? Math.max(0, Math.hypot(t.x - p.x, t.y - p.y) - t.r) : 200;
        const to = { x: p.x + Math.cos(angle) * dist, y: p.y + Math.sin(angle) * dist, r: p.r };
        this.clamp(to);
        p.facing = angle;
        p.leap = { fx: p.x, fy: p.y, tx: to.x, ty: to.y, t: 0, dur: 0.42 };
        p.invuln = Math.max(p.invuln, 0.6);
        this.after(0.42, () => {
          this.emit({ k: 'nova', x: to.x, y: to.y, r: 140, tone: 'gold', ult: false });
          this.hitCircle(to.x, to.y, 140, { power, skill: id, knock: 140, stun: 0.6 });
        });
        break;
      }
      case 'warcry':
        this.setBuff(0.3, 6);
        this.emit({ k: 'nova', x: p.x, y: p.y, r: 210, tone: 'red', ult: false });
        this.hitCircle(p.x, p.y, 210, { power, skill: id, knock: 340 });
        break;
    }
  }

  /** ชิ้นส่วนของอัลติเมต คู่สกิลใดก็ได้ต่อกันได้โดยไม่ต้องเขียนทีละคู่ */
  private ultPart(id: SkillId): void {
    const p = this.player;
    const power = SKILLS[id].power * ULT_POWER;
    switch (id) {
      case 'slash':
        for (let i = 0; i < 3; i++) {
          this.after(i * 0.16, () => {
            const r = 170 + i * 55;
            this.emit({ k: 'arc', x: p.x, y: p.y, angle: i * 2.1, spread: Math.PI * 2, r, ult: true });
            this.hitCircle(p.x, p.y, r, { power: power * 0.5, ult: true, knock: 90 });
          });
        }
        break;
      case 'thrust':
        for (let i = 0; i < 8; i++) {
          const angle = p.facing + (i * Math.PI) / 4;
          this.emit({ k: 'line', x: p.x, y: p.y, angle, len: 430, ult: true });
        }
        this.hitCircle(p.x, p.y, 120, { power, ult: true, knock: 120 });
        for (const e of [...this.enemies]) {
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d - e.r <= 120 || d - e.r > 430) continue;
          const off = nearestRayOffset(Math.atan2(e.y - p.y, e.x - p.x) - p.facing);
          if (d * Math.sin(off) <= 34 + e.r) this.damage(e, { power, ult: true, knock: 120 });
        }
        break;
      case 'shield':
        this.gainShield(260, 6, SKILLS.shield.power, true);
        this.emit({ k: 'nova', x: p.x, y: p.y, r: 260, tone: 'jade', ult: true });
        this.hitCircle(p.x, p.y, 260, { power, ult: true, knock: 320 });
        break;
      case 'leap': {
        const targets = [...this.enemies]
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
          .slice(0, 5);
        for (let i = 0; i < 5; i++) {
          const t = targets.length ? targets[i % targets.length]! : null;
          const spread = i < targets.length ? 0 : 60;
          const x = (t?.x ?? p.x + Math.cos(i * 1.26) * 150) + (this.rng() - 0.5) * spread;
          const y = (t?.y ?? p.y + Math.sin(i * 1.26) * 150) + (this.rng() - 0.5) * spread;
          const delay = 0.25 + i * 0.1;
          this.emit({ k: 'fall', x, y, r: 125, delay });
          this.after(delay, () => {
            this.emit({ k: 'nova', x, y, r: 125, tone: 'gold', ult: true });
            this.hitCircle(x, y, 125, { power: power * 0.55, ult: true, stun: 0.4 });
          });
        }
        break;
      }
      case 'warcry':
        this.setBuff(0.5, 8);
        this.emit({ k: 'nova', x: p.x, y: p.y, r: 330, tone: 'red', ult: true });
        this.hitCircle(p.x, p.y, 330, { power, ult: true, knock: 160, stun: 1.6 });
        break;
    }
  }

  private setBuff(amount: number, dur: number): void {
    const p = this.player;
    p.buff = Math.max(p.buff, amount);
    p.buffT = Math.max(p.buffT, dur);
  }

  private gainShield(amount: number, dur: number, power: number, ult: boolean): void {
    const p = this.player;
    p.shield = Math.max(p.shield, 0) + amount;
    p.shieldMax = p.shield;
    p.shieldT = Math.max(p.shieldT, dur);
    if (power > 0) {
      p.shieldPower = power;
      p.shieldUlt = ult;
    }
  }

  private popShield(): void {
    const p = this.player;
    const { shieldPower: power, shieldUlt: ult } = p;
    p.shield = p.shieldT = p.shieldMax = p.shieldPower = 0;
    if (power <= 0) return;
    const r = ult ? 220 : 150;
    this.emit({ k: 'nova', x: p.x, y: p.y, r, tone: 'jade', ult });
    this.hitCircle(p.x, p.y, r, ult ? { power, ult, knock: 220 } : { power, skill: 'shield', knock: 220 });
  }

  hurtPlayer(dmg: number): void {
    const p = this.player;
    if (p.invuln > 0 || this.over) return;
    if (p.shield > 0) {
      const taken = Math.min(p.shield, dmg);
      p.shield -= taken;
      dmg -= taken;
      this.emit({ k: 'block', dmg: Math.round(taken) });
      if (p.shield <= 0) this.popShield();
    }
    if (dmg <= 0) return;
    p.hp -= dmg;
    p.invuln = 0.35;
    this.emit({ k: 'hurt', dmg: Math.round(dmg) });
    if (p.hp <= 0) {
      p.hp = 0;
      this.finish('lose');
    }
  }

  private heal(amount: number): void {
    const p = this.player;
    const gain = Math.min(p.maxHp - p.hp, amount);
    if (gain < 1) return;
    p.hp += gain;
    this.emit({ k: 'heal', amount: Math.round(gain) });
  }

  // ---------- การโดน ----------

  private hitArc(angle: number, spread: number, range: number, o: HitOptions): number {
    const p = this.player;
    return this.hitWhere((e) => {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d - e.r > range) return false;
      const slack = Math.asin(Math.min(1, e.r / Math.max(d, 1)));
      return Math.abs(wrap(Math.atan2(e.y - p.y, e.x - p.x) - angle)) <= spread / 2 + slack;
    }, o);
  }

  private hitCircle(x: number, y: number, r: number, o: HitOptions): number {
    return this.hitWhere((e) => Math.hypot(e.x - x, e.y - y) <= r + e.r, o);
  }

  private hitLine(x: number, y: number, angle: number, len: number, w: number, o: HitOptions): number {
    return this.hitWhere((e) => inLine(e.x, e.y, e.r, { kind: 'line', x, y, angle, len, w }), o);
  }

  private hitWhere(test: (e: Enemy) => boolean, o: HitOptions): number {
    const targets = this.enemies.filter((e) => !e.dead && test(e));
    for (const e of targets) this.damage(e, o);
    return targets.length;
  }

  private damage(e: Enemy, o: HitOptions): void {
    if (e.dead) return;
    const p = this.player;
    const perks = o.ult ? (this.ult?.perks ?? []) : [];
    const crit = this.rng() < PLAYER.critChance;
    const critMult = PLAYER.critDamage + (perks.includes('crit') ? 0.1 : 0);
    const rank = o.skill ? damageBonus(this.ranks[o.skill]) : 1;
    const dmg = Math.round(
      PLAYER.attack * o.power * rank * (1 + p.buff) * (crit ? critMult : 1) * (0.94 + this.rng() * 0.12),
    );
    e.hp -= dmg;
    const boss = e.kind === 'boss';
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    const knock = (o.knock ?? 0) * (boss ? 0.08 : e.kind === 'brute' ? 0.4 : 1);
    e.kx += Math.cos(a) * knock * 3;
    e.ky += Math.sin(a) * knock * 3;
    const stun = Math.max(o.stun ?? 0, perks.includes('stun') ? 1 : 0);
    e.stun = Math.max(e.stun, stun * (boss ? BOSS_STUN_SCALE : 1));
    if (o.skill) this.hits[o.skill] = (this.hits[o.skill] ?? 0) + 1;
    if (perks.includes('lifesteal')) this.heal(dmg * 0.08);
    if (perks.includes('manasteal')) p.mana = Math.min(p.maxMana, p.mana + 4);
    this.emit({ k: 'hit', x: e.x, y: e.y - e.r, dmg, crit, enemy: e.id, heavy: !!(o.skill || o.ult) });
    if (e.hp <= 0) {
      e.dead = true;
      this.telegraphs = this.telegraphs.filter((t) => t.owner !== e.id);
      this.emit({ k: 'die', x: e.x, y: e.y, kind: e.kind });
      if (boss) this.finish('win');
    }
  }

  nearest(x: number, y: number, range: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = range;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.r;
      if (d <= bestD) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  // ---------- ศัตรู ----------

  private stepEnemy(e: Enemy, dt: number): void {
    if (e.dead || this.over) return;
    e.x += e.kx * dt;
    e.y += e.ky * dt;
    const decay = Math.exp(-8 * dt);
    e.kx *= decay;
    e.ky *= decay;
    this.clamp(e);
    if (e.stun > 0) {
      e.stun -= dt;
      if (e.kind !== 'boss' && e.busy > 0) {
        this.telegraphs = this.telegraphs.filter((t) => t.owner !== e.id);
        e.busy = 0;
      }
      if (e.kind !== 'boss') e.dash = null;
      return;
    }
    const p = this.player;
    if (e.dash) {
      e.x += e.dash.vx * dt;
      e.y += e.dash.vy * dt;
      this.clamp(e);
      if (!e.dash.hit && Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) {
        e.dash.hit = true;
        this.hurtPlayer(e.dash.dmg);
      }
      if ((e.dash.t -= dt) <= 0) e.dash = null;
      return;
    }
    e.attackCd -= dt;
    if (e.busy > 0) {
      e.busy -= dt;
      return;
    }
    const cfg = ENEMIES[e.kind];
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.faceLeft = dx < 0;

    if (e.kind === 'boss') {
      if (!e.enraged && e.hp < e.maxHp * 0.5) {
        e.enraged = true;
        for (let i = 0; i < 4; i++) this.spawn('imp');
        this.emit({ k: 'nova', x: e.x, y: e.y, r: 200, tone: 'red', ult: false });
      }
      if (e.attackCd <= 0) return this.bossAttack(e, d);
    } else if (e.attackCd <= 0 && d <= cfg.range + p.r) {
      return this.enemyAttack(e, Math.atan2(dy, dx));
    }

    let move = d > cfg.keep ? 1 : 0;
    if (e.kind === 'spirit' && d < cfg.keep * 0.65) move = -0.8;
    e.x += (dx / d) * cfg.speed * move * dt;
    e.y += (dy / d) * cfg.speed * move * dt;
    this.clamp(e);
  }

  private enemyAttack(e: Enemy, angle: number): void {
    const cfg = ENEMIES[e.kind];
    e.attackCd = cfg.attackCd * (0.85 + this.rng() * 0.3);
    if (e.kind === 'imp') {
      const shape: Shape = { kind: 'circle', x: e.x + Math.cos(angle) * 34, y: e.y + Math.sin(angle) * 34, r: 46 };
      this.telegraph(e, shape, 0.5, () => this.slam(shape, cfg.dmg));
    } else if (e.kind === 'spirit') {
      e.busy = 0.5;
      this.after(0.5, () => {
        if (!e.dead && e.stun <= 0) this.shoot(e.x, e.y, Math.atan2(this.player.y - e.y, this.player.x - e.x), 240, cfg.dmg);
      });
    } else {
      this.charge(e, angle, 330, 0.8, cfg.dmg);
    }
  }

  private bossAttack(e: Enemy, dist: number): void {
    const p = this.player;
    const haste = e.enraged ? 0.75 : 1;
    const dmg = ENEMIES.boss.dmg;
    e.attackCd = 2.5 * haste;
    const kind = e.pattern++ % 4;
    if (kind === 0 || (kind === 2 && dist < 200)) {
      const shape: Shape = { kind: 'circle', x: e.x, y: e.y, r: 190 };
      this.telegraph(e, shape, 1.05 * haste, () => this.slam(shape, dmg));
    } else if (kind === 1) {
      const rounds = e.enraged ? 3 : 2;
      e.busy = 0.6 + rounds * 0.35;
      for (let k = 0; k < rounds; k++) {
        this.after(0.6 + k * 0.35, () => {
          if (e.dead) return;
          for (let i = 0; i < 12; i++) this.shoot(e.x, e.y, ((i + k * 0.5) / 12) * Math.PI * 2, 190, dmg * 0.45);
        });
      }
    } else if (kind === 2) {
      this.charge(e, Math.atan2(p.y - e.y, p.x - e.x), 520, 0.9 * haste, dmg * 0.9);
    } else {
      for (let i = 0; i < (e.enraged ? 5 : 3); i++) {
        const shape: Shape = {
          kind: 'circle',
          x: p.x + (i === 0 ? 0 : (this.rng() - 0.5) * 320),
          y: p.y + (i === 0 ? 0 : (this.rng() - 0.5) * 320),
          r: 85,
        };
        this.telegraph(e, shape, 1.1 * haste + i * 0.12, () => this.slam(shape, dmg * 0.7));
      }
    }
  }

  private charge(e: Enemy, angle: number, len: number, windup: number, dmg: number): void {
    const shape: Shape = { kind: 'line', x: e.x, y: e.y, angle, len, w: e.r * 2 };
    this.telegraph(e, shape, windup, () => {
      const dur = 0.35;
      e.dash = { vx: (Math.cos(angle) * len) / dur, vy: (Math.sin(angle) * len) / dur, t: dur, dmg, hit: false };
    });
  }

  private telegraph(e: Enemy, shape: Shape, dur: number, fire: () => void): void {
    e.busy = Math.max(e.busy, dur + 0.15);
    this.telegraphs.push({ shape, t: 0, dur, owner: e.id, fire });
  }

  private slam(shape: Shape, dmg: number): void {
    this.emit({ k: 'enemySlam', shape });
    if (shapeHits(shape, this.player.x, this.player.y, this.player.r * 0.6)) this.hurtPlayer(dmg);
  }

  private shoot(x: number, y: number, angle: number, speed: number, dmg: number): void {
    this.projectiles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 11, dmg, life: 4 });
  }

  private stepTelegraphs(dt: number): void {
    const ready: Telegraph[] = [];
    for (const t of this.telegraphs) if ((t.t += dt) >= t.dur) ready.push(t);
    this.telegraphs = this.telegraphs.filter((t) => t.t < t.dur);
    for (const t of ready) if (!this.over) t.fire();
  }

  private stepProjectiles(dt: number): void {
    const p = this.player;
    for (const b of this.projectiles) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life > 0 && p.invuln <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r * 0.7) {
        b.life = 0;
        this.hurtPlayer(b.dmg);
      }
    }
    this.projectiles = this.projectiles.filter(
      (b) => b.life > 0 && b.x > -40 && b.y > -40 && b.x < ARENA.w + 40 && b.y < ARENA.h + 40,
    );
  }

  /** กันศัตรูซ้อนกันและซ้อนผู้เล่น */
  private separate(): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const over = a.r + b.r - d;
        if (over <= 0) continue;
        const share = b.r / (a.r + b.r);
        a.x -= (dx / d) * over * share;
        a.y -= (dy / d) * over * share;
        b.x += (dx / d) * over * (1 - share);
        b.y += (dy / d) * over * (1 - share);
      }
    }
  }

  // ---------- คลื่นศัตรู ----------

  private stepWaves(dt: number): void {
    if (this.enemies.length > 0 || this.over) return;
    if ((this.waveDelay -= dt) > 0) return;
    this.wave += 1;
    this.waveDelay = 1.6;
    if (this.wave > 1) this.heal(PLAYER.hp * PLAYER.waveHeal);
    const boss = this.wave === BOSS_WAVE;
    this.emit({ k: 'wave', n: this.wave, boss });
    if (boss) {
      this.spawn('boss');
      return;
    }
    for (const [kind, count] of WAVES[this.wave - 1]!) for (let i = 0; i < count; i++) this.spawn(kind);
  }

  spawn(kind: EnemyKind): Enemy {
    const cfg = ENEMIES[kind];
    const p = this.player;
    let x = ARENA.w / 2;
    let y = ARENA.h * 0.25;
    if (kind === 'boss') {
      if (Math.hypot(x - p.x, y - p.y) < 260) y = ARENA.h * 0.8;
    } else {
      for (let i = 0; i < 12; i++) {
        const a = this.rng() * Math.PI * 2;
        const d = 330 + this.rng() * 160;
        x = p.x + Math.cos(a) * d;
        y = p.y + Math.sin(a) * d;
        if (x > ARENA.pad && y > ARENA.pad && x < ARENA.w - ARENA.pad && y < ARENA.h - ARENA.pad) break;
      }
    }
    const e: Enemy = {
      id: this.nextId++, kind, x, y, r: cfg.r, hp: cfg.hp, maxHp: cfg.hp, kx: 0, ky: 0,
      stun: 0.5, attackCd: 0.6 + this.rng() * 1.2, busy: 0, dash: null, faceLeft: x > p.x,
      pattern: 0, enraged: false, dead: false,
    };
    this.clamp(e);
    this.enemies.push(e);
    return e;
  }

  private finish(result: 'win' | 'lose'): void {
    if (this.over) return;
    this.over = result;
    this.telegraphs = [];
    this.projectiles = [];
    this.emit({ k: 'end', win: result === 'win' });
  }

  private clamp(o: { x: number; y: number; r: number }): void {
    const m = ARENA.pad;
    o.x = Math.min(ARENA.w - m, Math.max(m, o.x));
    o.y = Math.min(ARENA.h - m, Math.max(m, o.y));
  }

  private after(delay: number, run: () => void): void {
    this.queue.push({ at: this.time + delay, run });
  }

  private runQueue(): void {
    const due = this.queue.filter((q) => q.at <= this.time);
    if (!due.length) return;
    this.queue = this.queue.filter((q) => q.at > this.time);
    for (const q of due) if (!this.over) q.run();
  }

  private emit(e: BattleEvent): void {
    this.events.push(e);
  }
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** มุมห่างจากแสงดาบที่ใกล้ที่สุดใน 8 ทิศ */
function nearestRayOffset(a: number): number {
  const step = Math.PI / 4;
  return Math.abs(a - Math.round(a / step) * step);
}

function inLine(x: number, y: number, r: number, s: Extract<Shape, { kind: 'line' }>): boolean {
  const dx = x - s.x;
  const dy = y - s.y;
  const along = dx * Math.cos(s.angle) + dy * Math.sin(s.angle);
  const across = Math.abs(-dx * Math.sin(s.angle) + dy * Math.cos(s.angle));
  return along >= -r && along <= s.len + r && across <= s.w / 2 + r;
}

export function shapeHits(s: Shape, x: number, y: number, r: number): boolean {
  return s.kind === 'circle' ? Math.hypot(x - s.x, y - s.y) <= s.r + r : inLine(x, y, r, s);
}
