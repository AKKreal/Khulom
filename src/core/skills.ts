/** ข้อมูลสกิลของนักดาบ ปรับสมดุลเกมได้จากไฟล์นี้ */
export type SkillId = 'slash' | 'thrust' | 'shield' | 'leap' | 'warcry';

export interface SkillDef {
  id: SkillId;
  name: string;
  desc: string;
  /** วินาที */
  cooldown: number;
  mana: number;
  /** ตัวคูณพลังโจมตี */
  power: number;
  /** ส่วนที่สกิลนี้มอบให้อัลติเมตเมื่อถูกผสม */
  ultPart: string;
}

export const SKILLS: Record<SkillId, SkillDef> = {
  slash: {
    id: 'slash', name: 'ฟันกวาด', desc: 'ฟันเป็นวงกว้างด้านหน้า ผลักศัตรูออก',
    cooldown: 5, mana: 15, power: 2.4, ultPart: 'คมดาบหมุนรอบตัว 3 ชั้น',
  },
  thrust: {
    id: 'thrust', name: 'พุ่งแทง', desc: 'พุ่งทะลุศัตรู ไม่โดนโจมตีระหว่างพุ่ง',
    cooldown: 7, mana: 18, power: 2.8, ultPart: 'แสงดาบพุ่งออก 8 ทิศ',
  },
  shield: {
    id: 'shield', name: 'ตั้งโล่', desc: 'กันดาเมจ 4 วินาที แล้วโล่ระเบิดใส่ศัตรู',
    cooldown: 12, mana: 20, power: 2.0, ultPart: 'โล่ใหญ่และคลื่นกระแทก',
  },
  leap: {
    id: 'leap', name: 'กระโดดฟัน', desc: 'กระโดดใส่ศัตรูใกล้สุด กระแทกให้มึน',
    cooldown: 9, mana: 22, power: 3.2, ultPart: 'ดาบยักษ์ตกใส่ศัตรู 5 จุด',
  },
  warcry: {
    id: 'warcry', name: 'คำรามศึก', desc: 'ผลักศัตรูรอบตัว เพิ่มพลังโจมตี 30%',
    cooldown: 14, mana: 20, power: 0.8, ultPart: 'ศัตรูมึน และพลังโจมตี +50%',
  },
};

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];
export const SLOT_COUNT = 3;
