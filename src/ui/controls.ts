/** จอยสติ๊กนิ้วซ้ายและคีย์บอร์ด รวมเป็นทิศเดิน mx,my ช่วง -1 ถึง 1 */
export class Controls {
  mx = 0;
  my = 0;
  private keys = new Set<string>();
  private pointer: number | null = null;
  private ox = 0;
  private oy = 0;
  private stick = { x: 0, y: 0 };

  constructor(
    zone: HTMLElement,
    private readonly base: HTMLElement,
    private readonly knob: HTMLElement,
    onAction: (slot: number | 'ult' | 'pause') => void,
  ) {
    zone.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null) return;
      this.pointer = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch { /* นิ้วถูกยกไปแล้ว */ }
      this.ox = e.clientX;
      this.oy = e.clientY;
      const r = zone.getBoundingClientRect();
      base.style.left = `${e.clientX - r.left}px`;
      base.style.top = `${e.clientY - r.top}px`;
      base.classList.add('live');
      this.moveStick(0, 0);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.pointer) this.moveStick(e.clientX - this.ox, e.clientY - this.oy);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.pointer) this.release();
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);

    // ใช้ code ไม่ใช้ key เพื่อให้ WASD ทำงานตอนแป้นพิมพ์เป็นภาษาไทย
    const actions: Record<string, number | 'ult' | 'pause'> = {
      Digit1: 0, Digit2: 1, Digit3: 2, KeyJ: 0, KeyK: 1, KeyL: 2, Space: 'ult', Digit4: 'ult', Escape: 'pause',
    };
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      this.mix();
      const act = actions[e.code];
      if (act !== undefined && !e.repeat) onAction(act);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.mix();
    });
    addEventListener('blur', () => this.reset());
  }

  reset(): void {
    this.keys.clear();
    this.release();
  }

  private release(): void {
    this.pointer = null;
    this.base.classList.remove('live');
    this.base.style.left = this.base.style.top = '';
    this.moveStick(0, 0);
  }

  private moveStick(dx: number, dy: number): void {
    const max = 46;
    const d = Math.hypot(dx, dy);
    const k = d > max ? max / d : 1;
    this.stick = { x: (dx * k) / max, y: (dy * k) / max };
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    this.mix();
  }

  private mix(): void {
    const on = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const kx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    const ky = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
    this.mx = kx || ky ? kx : this.stick.x;
    this.my = kx || ky ? ky : this.stick.y;
  }
}
