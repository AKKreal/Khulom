import type { Ultimate } from '../src/core/fusion';
import type { SkillId } from '../src/core/skills';
import { Battle, shapeHits } from '../src/sim/battle';
import { ARENA } from '../src/sim/config';

export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ผู้เล่นจำลอง: เข้าหาศัตรู ใช้สกิลเมื่อพร้อม และหลบวงแดงถ้า dodge เป็นจริง */
export function runBot(opts: {
  seed: number; loadout: SkillId[]; ult?: Ultimate | null; rank?: number; dodge?: boolean; skills?: boolean;
}): Battle {
  const r = opts.rank ?? 0;
  const b = new Battle({
    loadout: opts.loadout, ult: opts.ult ?? null, rng: seeded(opts.seed),
    ranks: { slash: r, thrust: r, shield: r, leap: r, warcry: r },
  });
  const dt = 1 / 60;
  while (!b.over && b.time < 600) {
    const p = b.player;
    let mx = 0;
    let my = 0;
    const target = b.nearest(p.x, p.y, 9999);
    if (target) {
      const d = Math.hypot(target.x - p.x, target.y - p.y) || 1;
      const want = d - target.r > 70 ? 1 : 0;
      mx = ((target.x - p.x) / d) * want;
      my = ((target.y - p.y) / d) * want;
    }
    const danger = opts.dodge === false ? undefined
      : b.telegraphs.find((t) => t.t > 0.25 && shapeHits(t.shape, p.x, p.y, p.r + 12));
    if (danger) {
      const s = danger.shape;
      let a = Math.atan2(p.y - s.y, p.x - s.x);
      if (s.kind === 'line') {
        const side = Math.sign(-(p.x - s.x) * Math.sin(s.angle) + (p.y - s.y) * Math.cos(s.angle)) || 1;
        a = s.angle + (side * Math.PI) / 2;
      }
      mx = Math.cos(a);
      my = Math.sin(a);
      if (p.x < 100 || p.x > ARENA.w - 100) mx = p.x < 100 ? 0.7 : -0.7;
      if (p.y < 100 || p.y > ARENA.h - 100) my = p.y < 100 ? 0.7 : -0.7;
    }
    if (opts.skills !== false && target) {
      for (let i = 0; i < 3; i++) if (Math.hypot(target.x - p.x, target.y - p.y) < 200) b.cast(i);
      if (b.enemies.length > 2 || target.kind === 'boss') b.castUlt();
    }
    b.step(dt, { mx, my });
    b.drainEvents();
    if (![p.x, p.y, p.hp, p.mana].every(Number.isFinite)) throw new Error('ค่าผู้เล่นผิดปกติ');
  }
  return b;
}
