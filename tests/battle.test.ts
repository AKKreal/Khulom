import { describe, expect, it } from 'vitest';
import { PERK_IDS, type Ultimate } from '../src/core/fusion';
import { SKILL_IDS, type SkillId } from '../src/core/skills';
import { Battle } from '../src/sim/battle';
import { runBot, seeded } from './bot';

const ranks = { slash: 0, thrust: 0, shield: 0, leap: 0, warcry: 0 };
const still = { mx: 0, my: 0 };
const wins = (runs: Battle[]) => runs.filter((b) => b.over === 'win').length;
const many = (n: number, o: Omit<Parameters<typeof runBot>[0], 'seed'>) =>
  Array.from({ length: n }, (_, seed) => runBot({ seed, ...o }));

function arena(loadout: SkillId[], ult: Ultimate | null = null): Battle {
  const b = new Battle({ loadout, ranks, ult, rng: seeded(1) });
  b.wave = 1;
  return b;
}
function run(b: Battle, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 60) b.step(1 / 60, still);
}

describe('สมดุลด่าน 1', () => {
  it('หลบและใช้สกิลได้เปรียบกว่ายืนตีเฉย ๆ', () => {
    const skilled = wins(many(20, { loadout: ['shield', 'warcry', 'slash'] }));
    const lazy = wins(many(20, { loadout: ['shield', 'warcry', 'slash'], dodge: false, skills: false }));
    expect(skilled).toBeGreaterThanOrEqual(12);
    expect(lazy).toBeLessThanOrEqual(2);
  });

  it('อัลติเมตช่วยให้ผ่านง่ายขึ้น และทุกด่านจบ', () => {
    const ult: Ultimate = { id: 1, a: 'slash', b: 'thrust', perks: [] };
    const base = many(20, { loadout: ['shield', 'leap', 'warcry'] });
    const boosted = many(20, { loadout: ['shield', 'leap', 'warcry'], ult });
    expect(wins(boosted)).toBeGreaterThanOrEqual(wins(base));
    for (const b of [...base, ...boosted]) expect(b.over).not.toBeNull();
  });
});

describe('สกิล', () => {
  it.each(SKILL_IDS)('%s โดนศัตรูใกล้ตัวและได้แต้มความชำนาญ', (id) => {
    const b = arena([id]);
    const e = b.spawn('brute');
    Object.assign(e, { x: b.player.x + 80, y: b.player.y, stun: 20 });
    expect(b.cast(0)).toBe(true);
    expect(b.canCast(0)).toBe(false);
    run(b, 5);
    expect(b.hits[id]).toBeGreaterThanOrEqual(1);
  });

  it('โล่รับดาเมจก่อนเลือด', () => {
    const b = arena(['shield']);
    b.cast(0);
    b.hurtPlayer(100);
    expect(b.player.hp).toBe(b.player.maxHp);
    b.hurtPlayer(100);
    expect(b.player.hp).toBe(b.player.maxHp - 80);
  });
});

describe('อัลติเมต', () => {
  const pairs = SKILL_IDS.flatMap((a, i) => SKILL_IDS.slice(i + 1).map((b) => [a, b] as const));
  it.each(pairs)('%s + %s ทำดาเมจ และไม่ได้แต้มความชำนาญของสกิลที่หายไป', (a, b) => {
    const battle = arena(['slash'], { id: 1, a, b, perks: [...PERK_IDS].slice(0, 3) });
    battle.ultCd = 0;
    const boss = battle.spawn('boss');
    Object.assign(boss, { x: battle.player.x + 100, y: battle.player.y, stun: 20 });
    battle.player.attackCd = 99;
    expect(battle.castUlt()).toBe(true);
    run(battle, 2);
    expect(boss.hp).toBeLessThan(boss.maxHp - 60);
    expect(battle.hits).toEqual({});
    expect(battle.canUlt()).toBe(false);
  });
});
