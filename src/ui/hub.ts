import { PERKS, type Stone, orderPair, stoneName, ultimateName } from '../core/fusion';
import { MAX_RANK, canRankUp, materialsToNext, pointsToNext } from '../core/mastery';
import {
  BOSS_SPECIAL_STONE_CHANCE, type Profile, equipSkill, fuse, fuseBlocker, grantTestKit, newProfile, rankUp,
} from '../core/profile';
import { SKILLS, SKILL_IDS, SLOT_COUNT, type SkillId } from '../core/skills';
import { ICON, SKILL_ICONS } from './icons';

type Tab = 'stage' | 'skills' | 'fuse';
const TABS: [Tab, string][] = [['stage', 'ด่าน'], ['skills', 'สกิล'], ['fuse', 'หลอมอัลติเมต']];
const num = (n: number) => n.toLocaleString('th-TH');
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface HubHooks {
  play: () => void;
  changed: () => void;
  confirm: (title: string, body: string, yes: string, run: () => void) => void;
  toast: (text: string) => void;
}

/** หน้าเมนู: ด่าน สกิล และเตาหลอม */
export class Hub {
  private tab: Tab = 'stage';
  private slot = 0;
  private pick: SkillId[] = [];
  private stone: number | null = null;

  constructor(private readonly root: HTMLElement, private profile: Profile, private readonly hooks: HubHooks) {
    root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (el && !el.hasAttribute('disabled')) this.act(el.dataset.do!, el.dataset.v ?? '');
    });
    this.render();
  }

  render(): void {
    const top = this.root.querySelector('.body')?.scrollTop ?? 0;
    const focus = (document.activeElement as HTMLElement | null)?.dataset;
    const key = focus?.do ? `[data-do="${focus.do}"][data-v="${focus.v ?? ''}"]` : null;
    this.root.innerHTML = `
      <nav>${TABS.map(([id, name]) => `<button data-do="tab" data-v="${id}" aria-pressed="${id === this.tab}">${name}</button>`).join('')}</nav>
      <div class="body">${this.tab === 'stage' ? this.stage() : this.tab === 'skills' ? this.skills() : this.furnace()}</div>
      <footer>${this.tab === 'fuse' ? this.fuseButton() : '<button class="main" data-do="play" data-v="">เข้าด่าน</button>'}</footer>`;
    this.root.querySelector('.body')!.scrollTop = top;
    if (key) this.root.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
  }

  private act(what: string, v: string): void {
    const p = this.profile;
    switch (what) {
      case 'play':
        return this.hooks.play();
      case 'tab':
        this.tab = v as Tab;
        this.root.querySelector('.body')!.scrollTop = 0;
        break;
      case 'slot':
        this.slot = Number(v);
        break;
      case 'equip':
        equipSkill(p, this.slot, v as SkillId);
        this.slot = (this.slot + 1) % SLOT_COUNT;
        break;
      case 'rank':
        if (rankUp(p, v as SkillId)) this.hooks.toast(`${SKILLS[v as SkillId].name} ขึ้นขั้น ${p.mastery[v as SkillId].rank}`);
        break;
      case 'pick': {
        const id = v as SkillId;
        this.pick = this.pick.includes(id) ? this.pick.filter((x) => x !== id) : [...this.pick, id].slice(-2);
        break;
      }
      case 'stone':
        this.stone = this.stone === Number(v) ? null : Number(v);
        break;
      case 'fuse': {
        const [a, b] = this.pick;
        const stone = this.stone;
        if (!a || !b || stone === null) return;
        this.hooks.confirm(`หลอมเป็น${ultimateName(a, b)}?`,
          `${SKILLS[a].name} ${SKILLS[b].name} และหิน 1 ก้อนจะหายไป การหลอมสำเร็จเสมอ`, 'หลอมเลย', () => {
            const ult = fuse(p, a, b, stone);
            if (!ult) return;
            this.pick = [];
            this.stone = null;
            this.hooks.changed();
            this.hooks.toast(`ได้อัลติเมต ${ultimateName(ult.a, ult.b)}`);
            this.render();
          });
        return;
      }
      case 'ult':
        p.equippedUlt = p.equippedUlt === Number(v) ? null : Number(v);
        break;
      case 'kit':
        grantTestKit(p, Math.random);
        this.hooks.toast('สกิลครบ 5 ทุกสกิลขั้น 10 และได้หิน 4 ก้อน');
        break;
      case 'reset':
        this.hooks.confirm('เริ่มใหม่ทั้งหมด?', 'ความชำนาญ หิน และอัลติเมตที่บันทึกในเครื่องนี้จะหายไป', 'ลบแล้วเริ่มใหม่', () => {
          Object.assign(p, newProfile());
          this.pick = [];
          this.stone = null;
          this.hooks.changed();
          this.render();
        });
        return;
    }
    this.hooks.changed();
    this.render();
  }

  private stage(): string {
    const p = this.profile;
    const ult = p.ultimates.find((u) => u.id === p.equippedUlt);
    const chance = Math.round(BOSS_SPECIAL_STONE_CHANCE * 100);
    return `
      <h2>ลานบัวหลอมศักดิ์สิทธิ์</h2>
      <p>ผ่านศัตรู 4 ระลอก แล้วโค่นอสูรเฝ้าเตาหลอม ใช้เวลาราว 2–3 นาที พื้นสีแดงคือจุดที่กำลังจะโดนโจมตี ให้เดินออก</p>
      <div class="kit">
        ${p.loadout.map((id) => `<span class="gem">${SKILL_ICONS[id]}<small>${SKILLS[id].name}</small></span>`).join('')}
        <span class="gem ${ult ? 'gold' : 'none'}">${ICON.ult}<small>${ult ? ultimateName(ult.a, ult.b) : 'ยังไม่มีอัลติเมต'}</small></span>
      </div>
      <h3>รางวัลเมื่อชนะบอส</h3>
      <dl><dt>วัตถุดิบบอส 1 ชิ้น</dt><dd>100%</dd><dt>หินธรรมดา 1 ก้อน</dt><dd>100%</dd><dt>หินพิเศษ 1 แบบ เพิ่มอีก 1 ก้อน</dt><dd>${chance}%</dd></dl>
      ${p.clears ? `<p class="note">ชนะแล้ว ${num(p.clears)} ครั้ง เร็วที่สุด ${clock(p.bestTime ?? 0)} นาที</p>` : ''}
      <p class="note keys">คีย์บอร์ด: เดินด้วย WASD หรือลูกศร สกิล 1 2 3 อัลติเมต Space พัก Esc</p>`;
  }

  private skills(): string {
    const p = this.profile;
    return `
      <h2>เลือกสกิล 3 ช่อง</h2>
      <div class="slots">${p.loadout.map((id, i) => `<button class="gem" data-do="slot" data-v="${i}" aria-pressed="${i === this.slot}">${SKILL_ICONS[id]}<small>${SKILLS[id].name}</small></button>`).join('')}</div>
      <p class="note">แตะช่องที่จะเปลี่ยน แล้วแตะสกิลด้านล่าง วัตถุดิบบอสที่มี ${num(p.materials)} ชิ้น</p>
      <ul class="list">${SKILL_IDS.map((id) => this.skillRow(id)).join('')}</ul>`;
  }

  private skillRow(id: SkillId): string {
    const p = this.profile;
    const s = SKILLS[id];
    if (!p.owned.includes(id)) {
      return `<li class="gone"><span class="ico">${SKILL_ICONS[id]}</span><div><b>${s.name}</b><p>หลอมเป็นอัลติเมตไปแล้ว</p></div></li>`;
    }
    const m = p.mastery[id];
    const need = pointsToNext(m.rank);
    const max = m.rank >= MAX_RANK;
    const full = !max && m.points >= need;
    return `<li>
      <button class="ico" data-do="equip" data-v="${id}" aria-label="ใส่${s.name}" aria-pressed="${p.loadout.includes(id)}">${SKILL_ICONS[id]}</button>
      <div><b>${s.name}</b><span class="rank">ขั้น ${m.rank}</span>
        <p>${s.desc} คูลดาวน์ ${s.cooldown} วิ มานา ${s.mana}</p>
        <div class="meter"><i style="width:${max ? 100 : (m.points / need) * 100}%"></i></div>
        <small>${max ? 'ชำนาญสูงสุด พร้อมหลอม' : `${num(m.points)} / ${num(need)} แต้ม`}</small>
        ${full ? `<button class="mini" data-do="rank" data-v="${id}" ${canRankUp(m, p.materials) ? '' : 'disabled'}>ขึ้นขั้น ใช้วัตถุดิบ ${materialsToNext(m.rank)} ชิ้น</button>` : ''}
      </div></li>`;
  }

  private furnace(): string {
    const p = this.profile;
    const [a, b] = this.pick;
    const stone = p.stones.find((s) => s.id === this.stone);
    const socket = (id?: SkillId) => `<span class="gem ${id ? '' : 'none'}">${id ? SKILL_ICONS[id] : ''}<small>${id ? SKILLS[id].name : 'สกิลขั้น 10'}</small></span>`;
    let result = '<p class="note">เลือกสองสกิลขั้น 10 และหิน 1 ก้อน</p>';
    if (a && b) {
      const [x, y] = orderPair(a, b);
      result = `<div class="result"><b>${ultimateName(a, b)}</b><p>${SKILLS[x].ultPart} แล้วต่อด้วย${SKILLS[y].ultPart}</p>
        ${stone?.perks.length ? `<p class="perks">${stone.perks.map((k) => `<span>${PERKS[k].desc}</span>`).join('')}</p>` : ''}</div>`;
    }
    const stones = [...p.stones].sort((s, t) => t.perks.length - s.perks.length);
    return `
      <h2>เตาหลอมอัลติเมต</h2>
      <div class="kit sockets">${socket(a)}${socket(b)}<span class="gem ${stone ? 'gold' : 'none'}">${ICON.stone}<small>${stone ? stoneName(stone.perks) : 'หินผสม'}</small></span></div>
      ${result}
      <h3>สกิล</h3>
      <div class="chips">${p.owned.map((id) => {
        const r = p.mastery[id].rank;
        return `<button data-do="pick" data-v="${id}" aria-pressed="${this.pick.includes(id)}" ${r < MAX_RANK ? 'disabled' : ''}><span class="ico">${SKILL_ICONS[id]}</span>${SKILLS[id].name}<small>ขั้น ${r}/${MAX_RANK}</small></button>`;
      }).join('')}</div>
      <h3>หินผสม</h3>
      ${stones.length ? `<div class="chips">${this.stoneChips(stones)}</div>` : '<p class="note">ยังไม่มีหิน ชนะบอสได้หินธรรมดา 1 ก้อนแน่นอน</p>'}
      ${p.ultimates.length ? `<h3>อัลติเมตที่มี ใส่ได้ครั้งละ 1 แบบ</h3><div class="chips wide">${p.ultimates.map((u) => `<button class="gold" data-do="ult" data-v="${u.id}" aria-pressed="${u.id === p.equippedUlt}"><span class="ico">${ICON.ult}</span>${ultimateName(u.a, u.b)}<small>${u.perks.map((k) => PERKS[k].desc).join(', ') || 'ไม่มีความพิเศษ'}</small></button>`).join('')}</div>` : ''}
      <section class="lab"><h3>เครื่องมือทดสอบ</h3><p>มีเฉพาะในต้นแบบ ใช้ลองระบบหลอมได้ทันทีโดยไม่ต้องสะสมแต้ม</p>
        <button class="mini" data-do="kit" data-v="">รับสกิลขั้น 10 ครบชุดและหิน</button>
        <button class="mini plain" data-do="reset" data-v="">เริ่มใหม่ทั้งหมด</button></section>`;
  }

  /** รวมหินธรรมดาเป็นปุ่มเดียว ส่วนหินพิเศษแยกทีละก้อน */
  private stoneChips(stones: Stone[]): string {
    const plain = stones.filter((s) => !s.perks.length);
    const shown = [...stones.filter((s) => s.perks.length), ...plain.slice(0, 1)];
    return shown.map((s) => `<button class="gold" data-do="stone" data-v="${s.id}" aria-pressed="${s.id === this.stone}"><span class="ico">${ICON.stone}</span>${stoneName(s.perks)}<small>${s.perks.length ? s.perks.map((k) => PERKS[k].name).join(', ') : `มี ${plain.length} ก้อน`}</small></button>`).join('');
  }

  private fuseButton(): string {
    const [a, b] = this.pick;
    const why = !a || !b ? 'เลือกสองสกิลก่อน' : this.stone === null ? 'เลือกหินก่อน' : fuseBlocker(this.profile, a, b, this.stone);
    return `<button class="main gold" data-do="fuse" data-v="" ${why ? 'disabled' : ''}>${why ?? 'หลอมอัลติเมต'}</button>`;
  }
}
