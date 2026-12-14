/**
 * F6 xizmat botlari katalogi (suhbat Worker aktor id lari). Manba haqiqati — `t2_bot` jadvali (20270212004200); bu fayl faqat
 * id -> ko'rinadigan ism xaritasi (BFF suhbat profillari uchun, DB chaqirmasdan) va cron yetkazuvchisi uchun. Test migratsiya bilan solishtiradi.
 * bot_id >= 9e9: haqiqiy foydalanuvchi id lari bilan to'qnashmaydi; BFF `yubor` da bot DM ga odam yoza olmaydi (t2_suhbat_yozish_mumkin_v1 — foydalanuvchi emas).
 */
export type BotKodi = 'kutilmoqda' | 'f2_tayyor' | 'ombor';
export const BOT_KATALOG: Record<BotKodi, { id: number; nom: string }> = {
  kutilmoqda: { id: 9000000001, nom: 'Kutilmoqda boti' },
  f2_tayyor: { id: 9000000002, nom: 'F-2 tayyorlik boti' },
  ombor: { id: 9000000003, nom: 'Ombor boti' },
};
/** «Kamchilik ayting» boti: faqat «kamchilik tuzatildi» xabarini yuboradi (t2_bot katalogi/sozlamasi yo'q — kunlik karta emas). */
export const KAMCHILIK_BOT = { id: 9000000010, nom: 'Kamchilik boti' } as const;
const NOM_BOYICHA = new Map<number, string>([...Object.values(BOT_KATALOG), KAMCHILIK_BOT].map((b) => [b.id, b.nom]));

export const botIdmi = (id: number): boolean => NOM_BOYICHA.has(id);

/** Suhbat profil javobi shaklida (id -> {id, ism, username, avatar_rang}); faqat so'ralgan bot id lari. */
export function botProfillari(idlar: Iterable<number>): Record<string, { id: number; ism: string; username: null; avatar_rang: string }> {
  const r: Record<string, { id: number; ism: string; username: null; avatar_rang: string }> = {};
  for (const id of idlar) { const ism = NOM_BOYICHA.get(id); if (ism) r[String(id)] = { id, ism, username: null, avatar_rang: '#2563eb' }; }
  return r;
}

/** Bot -> odam 1:1 suhbat id (kontrakt: dmId — kichik id oldin). */
export const botDmId = (botId: number, odamId: number): string => (botId < odamId ? `dm-${botId}-${odamId}` : `dm-${odamId}-${botId}`);

/** Deterministik klient_id (UUID shakli): bir karta qayta yuborilsa bir xil xabar (idempotent). */
export function botKlientId(xabarId: number): string {
  const h = Math.max(0, Math.floor(xabarId)).toString(16).padStart(12, '0').slice(-12);
  return `00000000-0000-4000-8000-${h}`;
}
