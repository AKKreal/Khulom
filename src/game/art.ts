import type Phaser from 'phaser';

/**
 * ภาพทั้งหมดของเกมอยู่ใน src/art ชื่อไฟล์คือ key
 * เปลี่ยนภาพ: วางไฟล์ใหม่ชื่อเดิม (.svg .png หรือ .webp) แล้วลบไฟล์เก่า ไม่ต้องแก้โค้ด
 */
const files = import.meta.glob('../art/*.{svg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** ขนาดที่แสดงในโลกเกม และจุดยืนของเท้า (0–1 จากบน) */
export const ART = {
  hero: { w: 66, h: 77, foot: 0.93, scale: 4 },
  sword: { w: 66, h: 17, foot: 0.5, scale: 4 },
  imp: { w: 54, h: 54, foot: 0.88, scale: 4 },
  spirit: { w: 48, h: 61, foot: 0.98, scale: 4 },
  brute: { w: 100, h: 100, foot: 0.93, scale: 4 },
  boss: { w: 176, h: 183, foot: 0.94, scale: 4 },
  floor: { w: 1700, h: 1300, foot: 0.5, scale: 1.4 },
} as const;
export type ArtKey = keyof typeof ART;

function findFile(key: string): string {
  const hit = Object.entries(files).find(([path]) => path.split('/').pop()!.split('.')[0] === key);
  if (!hit) throw new Error(`ไม่พบภาพ ${key} ใน src/art`);
  return hit[1];
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export async function loadArt(textures: Phaser.Textures.TextureManager): Promise<void> {
  await Promise.all((Object.keys(ART) as ArtKey[]).map(async (key) => {
    const spec = ART[key];
    const img = await loadImage(findFile(key));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(spec.w * spec.scale);
    canvas.height = Math.round(spec.h * spec.scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    textures.addCanvas(key, canvas);
  }));
}
