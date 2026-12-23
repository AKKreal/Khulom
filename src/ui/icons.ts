import type { SkillId } from '../core/skills';

const svg = (body: string) =>
  `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const SKILL_ICONS: Record<SkillId, string> = {
  slash: svg('<path d="M8 34C10 16 24 7 41 9 28 13 20 22 18 38z" fill="currentColor"/><path d="M24 40c2-9 8-16 16-20"/>'),
  thrust: svg('<path d="M42 6 38 20 22 32l-6-6L28 10z" fill="currentColor"/><path d="m12 24 12 12M17 31 7 41"/>'),
  shield: svg('<path d="M24 5 40 11v12c0 10-7 17-16 20C15 40 8 33 8 23V11z"/><path d="M24 14v19c-5-2-8-6-8-11v-5z" fill="currentColor"/>'),
  leap: svg('<path d="M7 34C10 14 26 8 36 22"/><path d="m27 21 10 3 2-11" /><path d="M12 42h26M30 34l3 4M41 33l-3 5"/>'),
  warcry: svg('<path d="M8 19v10h7l12 9V10l-12 9z" fill="currentColor"/><path d="M33 17c3 4 3 10 0 14M39 11c6 8 6 18 0 26"/>'),
};

export const ICON = {
  ult: svg('<path d="M24 4 29 18 44 24 29 30 24 44 19 30 4 24 19 18z" fill="currentColor"/>'),
  stone: svg('<path d="M15 7h18l9 13-18 22L6 20z"/><path d="M6 20h36M24 42 16 20l5-13M24 42l8-22-5-13" stroke-width="2.500"/>'),
  pause: svg('<path d="M17 11v26M31 11v26" stroke-width="6"/>'),
  sound: svg('<path d="M7 19v10h7l11 8V11l-11 8z" fill="currentColor"/><path d="M32 17c4 4 4 10 0 14"/>'),
  muted: svg('<path d="M7 19v10h7l11 8V11l-11 8z" fill="currentColor"/><path d="m33 19 9 10M42 19l-9 10"/>'),
};
