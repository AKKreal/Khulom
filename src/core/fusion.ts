import { SKILL_IDS, type SkillId } from './skills';

export type PerkId = 'crit' | 'stun' | 'lifesteal' | 'manasteal' | 'shield' | 'haste';

export const PERKS: Record<PerkId, { name: string; desc: string }> = {
  crit: { name: 'คริดาเมจ', desc: 'คริดาเมจ +10%' },
  stun: { name: 'สตัน', desc: 'ศัตรูที่โดนมึน 1 วินาที' },
  lifesteal: { name: 'ดูดเลือด', desc: 'ฟื้นเลือด 8% ของดาเมจ' },
  manasteal: { name: 'ดูดมานา', desc: 'ฟื้นมานา 4 ต่อศัตรูที่โดน' },
  shield: { name: 'โล่', desc: 'ได้โล่ 100' },
  haste: { name: 'ลดคูลดาวน์', desc: 'คูลดาวน์อัลติเมต −15%' },
};
export const PERK_IDS = Object.keys(PERKS) as PerkId[];
export const MAX_PERKS = 3;

/** หินผสม 1 ก้อน ไม่มีความพิเศษ = หินธรรมดา */
export interface Stone {
  id: number;
  perks: PerkId[];
}

export interface Ultimate {
  id: number;
  a: SkillId;
  b: SkillId;
  perks: PerkId[];
}

export const ULT_COOLDOWN = 35;
export const ULT_POWER = 1.6;

const NAMES: Record<string, string> = {
  'slash+thrust': 'พายุดาบแปดทิศ',
  'slash+shield': 'กำแพงคมจันทร์',
  'slash+leap': 'จันทร์ดับร่วงฟ้า',
  'slash+warcry': 'วงดาบราชสีห์',
  'thrust+shield': 'หอกทองทะลวงทัพ',
  'thrust+leap': 'ดาวตกเจาะพิภพ',
  'thrust+warcry': 'พยัคฆ์คำรามพุ่ง',
  'shield+leap': 'ปราการฟ้าถล่ม',
  'shield+warcry': 'เกราะเทพคำรณ',
  'leap+warcry': 'อสุนีสะท้านแดน',
};

/** เรียงคู่ให้เหมือนเดิมเสมอ เลือก A+B หรือ B+A จึงได้อัลติเมตเดียวกัน */
export function orderPair(a: SkillId, b: SkillId): [SkillId, SkillId] {
  return SKILL_IDS.indexOf(a) <= SKILL_IDS.indexOf(b) ? [a, b] : [b, a];
}

export function ultimateName(a: SkillId, b: SkillId): string {
  const name = NAMES[orderPair(a, b).join('+')];
  if (!name) throw new Error(`ไม่มีอัลติเมตของคู่ ${a}+${b}`);
  return name;
}

export function stoneName(perks: PerkId[]): string {
  return perks.length === 0 ? 'หินธรรมดา' : `หินพิเศษ ${perks.length} แบบ`;
}

export function rollPerks(count: number, rng: () => number): PerkId[] {
  const pool = [...PERK_IDS];
  const out: PerkId[] = [];
  while (out.length < Math.min(count, MAX_PERKS)) {
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  }
  return out;
}
