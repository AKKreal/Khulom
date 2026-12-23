import { type Profile, newProfile } from './profile';

const KEY = 'khulom.prototype.v1';

/** ต้นแบบบันทึกในเครื่องเท่านั้น ระบบบัญชีจะมาแทนไฟล์นี้ */
export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Profile>;
      if (saved.version === 1) return { ...newProfile(), ...saved } as Profile;
    }
  } catch (err) {
    console.warn('อ่านข้อมูลที่บันทึกไว้ไม่ได้', err);
  }
  return newProfile();
}

/** คืนค่า false เมื่อเบราว์เซอร์ไม่ให้บันทึก */
export function saveProfile(p: Profile): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
