import { type Stone, type Ultimate, orderPair, rollPerks } from './fusion';
import { MAX_RANK, type Mastery, addPoints, canRankUp, materialsToNext } from './mastery';
import { SKILL_IDS, SLOT_COUNT, type SkillId } from './skills';

export interface Profile {
  version: 1;
  /** สกิลที่ยังมีอยู่ สกิลที่ผสมแล้วจะไม่อยู่ในรายการนี้ */
  owned: SkillId[];
  loadout: SkillId[];
  mastery: Record<SkillId, Mastery>;
  materials: number;
  stones: Stone[];
  ultimates: Ultimate[];
  equippedUlt: number | null;
  nextId: number;
  clears: number;
  bestTime: number | null;
}

export type StageDrops = { materials: number; stones: Stone[] };

/** โอกาสได้หินพิเศษ 1 แบบจากบอส ค่าทดลองของต้นแบบ แสดงให้ผู้เล่นเห็นในหน้าด่าน */
export const BOSS_SPECIAL_STONE_CHANCE = 0.2;

export function newProfile(): Profile {
  return {
    version: 1,
    owned: [...SKILL_IDS],
    loadout: ['slash', 'thrust', 'leap'],
    mastery: Object.fromEntries(SKILL_IDS.map((id) => [id, { rank: 0, points: 0 }])) as Record<SkillId, Mastery>,
    materials: 0,
    stones: [],
    ultimates: [],
    equippedUlt: null,
    nextId: 1,
    clears: 0,
    bestTime: null,
  };
}

/** ใส่สกิลในช่องที่เลือก ถ้าสกิลอยู่ช่องอื่นแล้วให้สลับช่องกัน */
export function equipSkill(p: Profile, slot: number, id: SkillId): void {
  if (!p.owned.includes(id) || slot < 0 || slot >= SLOT_COUNT) return;
  const from = p.loadout.indexOf(id);
  if (from >= 0) p.loadout[from] = p.loadout[slot]!;
  p.loadout[slot] = id;
}

export function rankUp(p: Profile, id: SkillId): boolean {
  const m = p.mastery[id];
  if (!p.owned.includes(id) || !canRankUp(m, p.materials)) return false;
  p.materials -= materialsToNext(m.rank);
  p.mastery[id] = { rank: m.rank + 1, points: 0 };
  return true;
}

/** เหตุผลที่ผสมไม่ได้ หรือ null เมื่อผสมได้ */
export function fuseBlocker(p: Profile, a: SkillId, b: SkillId, stoneId: number): string | null {
  if (a === b) return 'เลือกสองสกิลที่ต่างกัน';
  if (!p.owned.includes(a) || !p.owned.includes(b)) return 'ไม่มีสกิลนี้แล้ว';
  if (p.mastery[a].rank < MAX_RANK || p.mastery[b].rank < MAX_RANK) return 'ทั้งสองสกิลต้องถึงขั้น 10';
  if (p.owned.length - 2 < SLOT_COUNT) return 'ผสมแล้วสกิลจะเหลือไม่ครบ 3 ช่อง';
  if (!p.stones.some((s) => s.id === stoneId)) return 'ไม่มีหินก้อนนี้';
  return null;
}

/** ผสมสองสกิลขั้น 10 กับหิน 1 ก้อน สำเร็จเสมอ สกิลและหินหายไป */
export function fuse(p: Profile, a: SkillId, b: SkillId, stoneId: number): Ultimate | null {
  if (fuseBlocker(p, a, b, stoneId)) return null;
  const stone = p.stones.find((s) => s.id === stoneId)!;
  const [first, second] = orderPair(a, b);
  const ult: Ultimate = { id: p.nextId++, a: first, b: second, perks: [...stone.perks] };
  p.stones = p.stones.filter((s) => s !== stone);
  p.owned = p.owned.filter((id) => id !== a && id !== b);
  for (const id of [a, b]) p.mastery[id] = { rank: 0, points: 0 };
  const spare = p.owned.filter((id) => !p.loadout.includes(id));
  p.loadout = p.loadout.map((id) => (p.owned.includes(id) ? id : spare.shift()!));
  p.ultimates.push(ult);
  p.equippedUlt = ult.id;
  return ult;
}

export function applyMastery(p: Profile, hits: Partial<Record<SkillId, number>>): void {
  for (const id of p.owned) p.mastery[id] = addPoints(p.mastery[id], hits[id] ?? 0);
}

/** รางวัลบอส: วัตถุดิบ 1 และหินธรรมดา 1 แน่นอน มีโอกาสได้หินพิเศษเพิ่ม */
export function claimBossDrops(p: Profile, time: number, rng: () => number): StageDrops {
  const stones: Stone[] = [{ id: p.nextId++, perks: [] }];
  if (rng() < BOSS_SPECIAL_STONE_CHANCE) stones.push({ id: p.nextId++, perks: rollPerks(1, rng) });
  p.materials += 1;
  p.stones.push(...stones);
  p.clears += 1;
  p.bestTime = p.bestTime === null ? time : Math.min(p.bestTime, time);
  return { materials: 1, stones };
}

/** เครื่องมือทดสอบ: คืนทุกสกิลเป็นขั้น 10 และแจกหินครบทุกระดับ */
export function grantTestKit(p: Profile, rng: () => number): void {
  p.owned = [...SKILL_IDS];
  for (const id of SKILL_IDS) p.mastery[id] = { rank: MAX_RANK, points: 0 };
  for (let n = 0; n <= 3; n++) p.stones.push({ id: p.nextId++, perks: rollPerks(n, rng) });
}
