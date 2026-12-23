/** ตัวเลขสมดุลของด่าน 1 */
export type EnemyKind = 'imp' | 'spirit' | 'brute' | 'boss';

export const ARENA = { w: 1400, h: 1000, pad: 70 };

export const PLAYER = {
  r: 20, hp: 500, mana: 100, manaRegen: 5, manaPerHit: 2, speed: 215,
  attack: 22, attackCd: 0.55, attackRange: 92, attackSpread: 1.9,
  critChance: 0.15, critDamage: 1.5, shield: 120, waveHeal: 0.2,
};

export const ENEMIES: Record<EnemyKind, {
  name: string; hp: number; r: number; speed: number; dmg: number; range: number; keep: number; attackCd: number;
}> = {
  imp: { name: 'ภูตหิน', hp: 85, r: 20, speed: 105, dmg: 14, range: 52, keep: 44, attackCd: 1.7 },
  spirit: { name: 'ดวงไฟหลง', hp: 65, r: 18, speed: 80, dmg: 16, range: 360, keep: 270, attackCd: 2.6 },
  brute: { name: 'ผู้เฝ้าศิลา', hp: 330, r: 34, speed: 62, dmg: 34, range: 270, keep: 70, attackCd: 3.6 },
  boss: { name: 'อสูรเฝ้าเตาหลอม', hp: 3600, r: 58, speed: 75, dmg: 48, range: 999, keep: 95, attackCd: 2.5 },
};

export const WAVES: [EnemyKind, number][][] = [
  [['imp', 6]],
  [['imp', 6], ['spirit', 3]],
  [['imp', 5], ['spirit', 3], ['brute', 2]],
  [['imp', 8], ['spirit', 4], ['brute', 2]],
];
export const BOSS_WAVE = WAVES.length + 1;
