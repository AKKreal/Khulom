/** ความชำนาญ: ขั้น 0 ไปขั้น 1 ใช้ 250 แต้ม แล้วเพิ่มเป็นสองเท่าทุกขั้น */
export const MAX_RANK = 10;
export const BASE_POINTS = 250;
export const DAMAGE_PER_RANK = 0.03;

export interface Mastery {
  rank: number;
  points: number;
}

/** แต้มที่ต้องใช้เพื่อขึ้นจากขั้น rank ไปขั้นถัดไป */
export function pointsToNext(rank: number): number {
  return rank >= MAX_RANK ? 0 : BASE_POINTS * 2 ** rank;
}

/** วัตถุดิบบอสที่ต้องใช้: ขึ้นขั้น 1–5 ใช้ 1 ชิ้น ขึ้นขั้น 6–10 ใช้ 2 ชิ้น */
export function materialsToNext(rank: number): number {
  if (rank >= MAX_RANK) return 0;
  return rank < 5 ? 1 : 2;
}

/** เพิ่มแต้มโดยหยุดที่แต้มเต็มของขั้น จนกว่าผู้เล่นจะใช้วัตถุดิบขึ้นขั้น */
export function addPoints(m: Mastery, amount: number): Mastery {
  return { rank: m.rank, points: Math.min(pointsToNext(m.rank), m.points + amount) };
}

export function canRankUp(m: Mastery, materials: number): boolean {
  return m.rank < MAX_RANK && m.points >= pointsToNext(m.rank) && materials >= materialsToNext(m.rank);
}

export function damageBonus(rank: number): number {
  return 1 + DAMAGE_PER_RANK * rank;
}
