import { ultimateName } from '../core/fusion';
import { SKILLS } from '../core/skills';
import type { Battle } from '../sim/battle';
import { BOSS_WAVE, ENEMIES } from '../sim/config';
import { Controls } from './controls';
import { ICON, SKILL_ICONS } from './icons';

export type Action = number | 'ult' | 'pause';

const $ = <T extends HTMLElement>(root: HTMLElement, sel: string) => root.querySelector<T>(sel)!;

/** ปุ่มและแถบสถานะระหว่างสู้ */
export class Hud {
  readonly controls: Controls;
  private readonly buttons: HTMLButtonElement[];
  private bannerTimer = 0;

  constructor(private readonly root: HTMLElement, private readonly onAction: (a: Action) => void) {
    root.innerHTML = `
      <div class="stickzone"><div class="stick"><i></i></div></div>
      <div class="vitals">
        <div class="bar hp"><i></i><b></b></div>
        <div class="bar mp"><i></i></div>
        <span class="buff" hidden>พลังโจมตีเพิ่ม</span>
      </div>
      <div class="stage"><span class="wave"></span><div class="bossbar" hidden><span>${ENEMIES.boss.name}</span><div class="bar"><i></i></div></div></div>
      <button class="round pause" aria-label="พักเกม">${ICON.pause}</button>
      <div class="banner" role="status"></div>
      <div class="pad">
        ${[0, 1, 2].map((i) => `<button class="skill s${i}"><span class="ico"></span><em></em><kbd>${i + 1}</kbd></button>`).join('')}
        <button class="skill ult"><span class="ico">${ICON.ult}</span><em></em><kbd>Space</kbd></button>
      </div>`;
    this.controls = new Controls($(root, '.stickzone'), $(root, '.stick'), $(root, '.stick i'), (a) => {
      if (!root.hidden) this.onAction(a);
    });
    this.buttons = [...root.querySelectorAll<HTMLButtonElement>('.skill')];
    this.buttons.forEach((b, i) => b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onAction(i === 3 ? 'ult' : i);
    }));
    $(root, '.pause').addEventListener('click', () => this.onAction('pause'));
  }

  begin(b: Battle): void {
    this.root.hidden = false;
    b.loadout.forEach((id, i) => {
      $(this.buttons[i]!, '.ico').innerHTML = SKILL_ICONS[id];
      this.buttons[i]!.setAttribute('aria-label', SKILLS[id].name);
    });
    const ult = this.buttons[3]!;
    ult.classList.toggle('empty', !b.ult);
    ult.setAttribute('aria-label', b.ult ? ultimateName(b.ult.a, b.ult.b) : 'ยังไม่มีอัลติเมต');
    this.controls.reset();
  }

  end(): void {
    this.root.hidden = true;
    this.controls.reset();
  }

  banner(text: string, tone = ''): void {
    const el = $(this.root, '.banner');
    el.textContent = text;
    el.className = 'banner';
    void el.offsetWidth;
    el.className = `banner show ${tone}`;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => { el.className = 'banner'; }, 1700);
  }

  /** แจ้งว่ากดแล้วใช้ไม่ได้ */
  refuse(slot: number): void {
    const el = this.buttons[slot]!;
    el.classList.remove('no');
    void el.offsetWidth;
    el.classList.add('no');
  }

  update(b: Battle): void {
    const p = b.player;
    const hp = $(this.root, '.hp');
    $(hp, 'i').style.width = `${(p.hp / p.maxHp) * 100}%`;
    $(hp, 'b').textContent = p.shield > 0 ? `${Math.ceil(p.hp)} + ${Math.ceil(p.shield)}` : String(Math.ceil(p.hp));
    hp.classList.toggle('shielded', p.shield > 0);
    $(this.root, '.mp i').style.width = `${(p.mana / p.maxMana) * 100}%`;
    $(this.root, '.buff').hidden = p.buffT <= 0;

    const boss = b.enemies.find((e) => e.kind === 'boss');
    $(this.root, '.bossbar').hidden = !boss;
    const wave = $(this.root, '.wave');
    wave.hidden = !!boss;
    wave.textContent = b.wave ? `ระลอก ${Math.min(b.wave, BOSS_WAVE)}/${BOSS_WAVE}` : 'เตรียมตัว';
    if (boss) $(this.root, '.bossbar i').style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;

    b.loadout.forEach((id, i) => {
      const def = SKILLS[id];
      this.cooldown(this.buttons[i]!, b.cooldowns[i]!, def.cooldown, p.mana < def.mana);
    });
    if (b.ult) this.cooldown(this.buttons[3]!, b.ultCd, b.ultCooldown, false);
  }

  private cooldown(el: HTMLElement, left: number, total: number, noMana: boolean): void {
    el.style.setProperty('--cd', String(Math.min(1, left / total)));
    el.classList.toggle('ready', left <= 0 && !noMana);
    el.classList.toggle('dry', noMana);
    const label = left > 0 ? (left >= 1 ? String(Math.ceil(left)) : left.toFixed(1)) : '';
    const em = $(el, 'em');
    if (em.textContent !== label) em.textContent = label;
  }
}
