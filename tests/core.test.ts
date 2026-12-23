import { describe, expect, it } from 'vitest';
import { PERK_IDS, rollPerks, ultimateName } from '../src/core/fusion';
import { addPoints, materialsToNext, pointsToNext } from '../src/core/mastery';
import {
  applyMastery, claimBossDrops, equipSkill, fuse, fuseBlocker, grantTestKit, newProfile, rankUp,
} from '../src/core/profile';
import { SKILL_IDS } from '../src/core/skills';

describe('ความชำนาญ', () => {
  it('เริ่ม 250 แล้วเพิ่มเป็นสองเท่า รวม 255,750 แต้มและวัตถุดิบ 15 ชิ้น', () => {
    const ranks = [...Array(10).keys()];
    expect(ranks.map(pointsToNext).slice(0, 3)).toEqual([250, 500, 1000]);
    expect(ranks.reduce((s, r) => s + pointsToNext(r), 0)).toBe(255_750);
    expect(ranks.reduce((s, r) => s + materialsToNext(r), 0)).toBe(15);
  });

  it('แต้มหยุดที่เต็มขั้น และขึ้นขั้นต้องใช้วัตถุดิบบอส', () => {
    expect(addPoints({ rank: 0, points: 240 }, 50)).toEqual({ rank: 0, points: 250 });
    const p = newProfile();
    applyMastery(p, { slash: 999 });
    expect(rankUp(p, 'slash')).toBe(false);
    p.materials = 1;
    expect(rankUp(p, 'slash')).toBe(true);
    expect(p.mastery.slash).toEqual({ rank: 1, points: 0 });
    expect(p.materials).toBe(0);
  });
});

describe('การผสม', () => {
  it('ทุกคู่มีชื่อ และสลับลำดับแล้วได้ชื่อเดิม', () => {
    const names = new Set<string>();
    for (const a of SKILL_IDS) for (const b of SKILL_IDS) {
      if (a === b) continue;
      names.add(ultimateName(a, b));
      expect(ultimateName(a, b)).toBe(ultimateName(b, a));
    }
    expect(names.size).toBe(10);
  });

  it('ต้องขั้น 10 ทั้งคู่ แล้วสองสกิลกับหินหายไป', () => {
    const p = newProfile();
    p.stones.push({ id: 99, perks: ['stun'] });
    expect(fuseBlocker(p, 'slash', 'thrust', 99)).toContain('ขั้น 10');
    p.mastery.slash.rank = p.mastery.thrust.rank = 10;
    const ult = fuse(p, 'thrust', 'slash', 99);
    expect(ult).toMatchObject({ a: 'slash', b: 'thrust', perks: ['stun'] });
    expect(p.owned).toEqual(['shield', 'leap', 'warcry']);
    expect([...p.loadout].sort()).toEqual(['leap', 'shield', 'warcry']);
    expect(p.stones).toEqual([]);
    expect(p.equippedUlt).toBe(ult!.id);
  });

  it('ผสมต่อไม่ได้เมื่อจะเหลือไม่ถึง 3 สกิล', () => {
    const p = newProfile();
    grantTestKit(p, () => 0.5);
    fuse(p, 'slash', 'thrust', p.stones[0]!.id);
    expect(fuse(p, 'shield', 'leap', p.stones[0]!.id)).toBeNull();
    expect(p.owned).toHaveLength(3);
  });

  it('หินพิเศษไม่มีความพิเศษซ้ำ และไม่เกิน 3 แบบ', () => {
    for (let i = 0; i < 200; i++) {
      const perks = rollPerks(5, Math.random);
      expect(perks).toHaveLength(3);
      expect(new Set(perks).size).toBe(3);
      for (const k of perks) expect(PERK_IDS).toContain(k);
    }
  });
});

describe('โปรไฟล์', () => {
  it('ใส่สกิลที่อยู่ช่องอื่นแล้วจะสลับช่อง ไม่ซ้ำ', () => {
    const p = newProfile();
    equipSkill(p, 0, 'leap');
    expect(p.loadout).toEqual(['leap', 'thrust', 'slash']);
    equipSkill(p, 1, 'warcry');
    expect(p.loadout).toEqual(['leap', 'warcry', 'slash']);
  });

  it('บอสให้วัตถุดิบและหินธรรมดาแน่นอน หินพิเศษตามโอกาส', () => {
    const p = newProfile();
    expect(claimBossDrops(p, 120, () => 0.9).stones).toHaveLength(1);
    expect(claimBossDrops(p, 100, () => 0.1).stones).toHaveLength(2);
    expect(p).toMatchObject({ materials: 2, clears: 2, bestTime: 100 });
  });
});
