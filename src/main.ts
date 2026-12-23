import '@fontsource/chakra-petch/thai-500.css';
import '@fontsource/chakra-petch/thai-700.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-700.css';
import './style.css';
import Phaser from 'phaser';
import { stoneName } from './core/fusion';
import { applyMastery, claimBossDrops } from './core/profile';
import { SKILLS, SKILL_IDS, type SkillId } from './core/skills';
import { loadProfile, saveProfile } from './core/storage';
import { BattleScene } from './game/BattleScene';
import { Sound } from './game/sound';
import { Battle, type BattleEvent } from './sim/battle';
import { Hub, clock } from './ui/hub';
import { Hud, type Action } from './ui/hud';
import { ICON } from './ui/icons';

const el = (id: string) => document.getElementById(id)!;
const app = el('app');
const profile = loadProfile();
const sound = new Sound();
let warnedStorage = false;

function save(): void {
  if (saveProfile(profile) || warnedStorage) return;
  warnedStorage = true;
  toast('เบราว์เซอร์นี้บันทึกเกมไม่ได้ ปิดหน้าแล้วความคืบหน้าจะหาย');
}

// ---------- หน้าต่างข้อความ ----------

let toastTimer = 0;
function toast(text: string): void {
  const t = el('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('show'), 2600);
}

interface DialogButton { label: string; plain?: boolean; run: () => void }
const dialog = el('dialog') as HTMLDialogElement;
dialog.addEventListener('cancel', (e) => e.preventDefault());
function openDialog(title: string, body: string, buttons: DialogButton[], tone = ''): void {
  dialog.className = tone;
  dialog.innerHTML = `<h2>${title}</h2>${body}<div class="row"></div>`;
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.className = b.plain ? 'main plain' : 'main';
    btn.textContent = b.label;
    btn.addEventListener('click', () => {
      sound.ui();
      dialog.close();
      b.run();
    });
    dialog.querySelector('.row')!.append(btn);
  }
  if (!dialog.open) dialog.showModal();
}

// ---------- เกม ----------

const hud = new Hud(el('hud'), act);
const hub = new Hub(el('hub'), profile, {
  play,
  changed: () => { sound.ui(); save(); },
  toast,
  confirm: (title, body, yes, run) => openDialog(title, `<p>${body}</p>`, [
    { label: yes, run }, { label: 'ยกเลิก', plain: true, run: () => {} },
  ]),
});

const scene = new BattleScene({
  sound,
  input: () => hud.controls,
  onEvent,
  onFrame: () => { if (scene.battle) hud.update(scene.battle); },
  onReady: () => app.classList.add('ready'),
});

const dpr = Math.min(2, window.devicePixelRatio || 1);
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0c2c36',
  scale: { mode: Phaser.Scale.NONE, width: innerWidth * dpr, height: innerHeight * dpr, zoom: 1 / dpr },
  input: { keyboard: false, mouse: false, touch: false },
  audio: { noAudio: true },
  banner: false,
  callbacks: { preBoot: (g) => { g.registry.set('dpr', dpr); } },
  scene,
});

/** ตอนสู้ใช้เต็มจอ ตอนอยู่เมนูวาดเฉพาะส่วนที่เมนูไม่บัง */
function layout(): void {
  let w = innerWidth;
  let h = innerHeight;
  if (!app.classList.contains('fighting')) {
    const r = el('hub').getBoundingClientRect();
    if (r.height > h * 0.85) w -= r.width;
    else h -= r.height;
  }
  game.scale.resize(Math.round(w * dpr), Math.round(h * dpr));
}
game.events.once(Phaser.Core.Events.READY, layout);
addEventListener('resize', layout);

function play(): void {
  const battle = new Battle({
    loadout: profile.loadout,
    ranks: Object.fromEntries(SKILL_IDS.map((id) => [id, profile.mastery[id].rank])) as Record<SkillId, number>,
    ult: profile.ultimates.find((u) => u.id === profile.equippedUlt) ?? null,
  });
  app.classList.add('fighting');
  el('toast').classList.remove('show');
  layout();
  hud.begin(battle);
  scene.start(battle);
}

function home(): void {
  app.classList.remove('fighting');
  layout();
  hud.end();
  scene.start(null);
  hub.render();
}

function act(a: Action): void {
  const b = scene.battle;
  if (!b || b.over || dialog.open) return;
  if (a === 'pause') return pause();
  if (scene.paused) return;
  if (a === 'ult') {
    if (!b.ult) hud.banner('หลอมสองสกิลขั้น 10 เพื่อเปิดอัลติเมต', 'small');
    if (!b.castUlt()) hud.refuse(3);
  } else if (!b.cast(a)) hud.refuse(a);
}

function pause(): void {
  if (!scene.battle || scene.battle.over || dialog.open) return;
  scene.paused = true;
  hud.controls.reset();
  openDialog('พักเกม', '<p>ออกตอนนี้จะเก็บแต้มความชำนาญที่ได้ แต่ไม่ได้รางวัลบอส</p>', [
    { label: 'เล่นต่อ', run: () => { scene.paused = false; } },
    { label: 'ออกจากด่าน', plain: true, run: () => { applyMastery(profile, scene.battle!.hits); save(); home(); } },
  ]);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function onEvent(e: BattleEvent): void {
  if (e.k === 'wave') hud.banner(e.boss ? 'อสูรเฝ้าเตาหลอมปรากฏตัว' : `ระลอก ${e.n}`, e.boss ? 'danger' : '');
  if (e.k === 'end') finish(e.win);
}

function finish(win: boolean): void {
  const b = scene.battle!;
  applyMastery(profile, b.hits);
  const drops = win ? claimBossDrops(profile, b.time, Math.random) : null;
  save();
  const gained = b.loadout.map((id) => `<dt>${SKILLS[id].name}</dt><dd>+${b.hits[id] ?? 0} แต้ม</dd>`).join('');
  const loot = drops
    ? `<h3>รางวัลบอส</h3><dl><dt>วัตถุดิบบอส</dt><dd>+${drops.materials}</dd>${drops.stones.map((s) => `<dt>${stoneName(s.perks)}</dt><dd>+1</dd>`).join('')}</dl>`
    : '';
  const lead = win ? `ใช้เวลา ${clock(b.time)} นาที` : `ถึงระลอก ${b.wave} ลองเดินออกจากพื้นสีแดงก่อนวงเต็ม`;
  window.setTimeout(() => {
    if (scene.battle !== b) return;
    openDialog(win ? 'ชนะแล้ว' : 'พลาดท่า', `<p>${lead}</p>${loot}<h3>ความชำนาญ</h3><dl>${gained}</dl>`, [
      { label: 'เล่นอีกครั้ง', run: play },
      { label: 'กลับหน้าหลัก', plain: true, run: home },
    ], win ? 'win' : '');
  }, 1100);
}

// ---------- ปุ่มเสียง ----------

const mute = el('mute');
function paintMute(): void {
  mute.innerHTML = sound.muted ? ICON.muted : ICON.sound;
  mute.setAttribute('aria-label', sound.muted ? 'เปิดเสียง' : 'ปิดเสียง');
}
mute.addEventListener('click', () => { sound.muted = !sound.muted; paintMute(); });
paintMute();
addEventListener('pointerdown', () => sound.unlock(), { capture: true });
addEventListener('keydown', () => sound.unlock(), { capture: true });
addEventListener('contextmenu', (e) => e.preventDefault());

// ใช้ตรวจเกมอัตโนมัติ เปิดด้วย #debug
if (location.hash === '#debug') Object.assign(window, { khulom: { scene, profile, hub, game } });
