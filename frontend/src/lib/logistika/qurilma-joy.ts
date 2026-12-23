/** Qurilma joylashuvi: FAQAT foydalanuvchi tugma bosganda yoki rozilik bergach. Rozilik bir marta so'raladi, sababi oddiy tilda (HaydovchiSahifa). */
export type QurilmaJoy = { lat: number; lng: number; aniq: number };
export const qurilmaJoy = (): Promise<QurilmaJoy | null> => new Promise((res) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, aniq: p.coords.accuracy }), () => res(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 });
});
const KALIT = 'logistika:joy-rozilik';
export type JoyRozilik = 'ha' | 'yoq' | null;
export function rozilikOl(): JoyRozilik { try { const v = localStorage.getItem(KALIT); return v === 'ha' || v === 'yoq' ? v : null; } catch { return null; } }
export function rozilikYoz(v: 'ha' | 'yoq'): void { try { localStorage.setItem(KALIT, v); } catch { /* xotira yopiq: keyingi ochilishda qayta so'raladi */ } }