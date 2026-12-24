/** jurnallar/oy.ts — oy tasmasi (bitta rasm): har kun «to'ldirilgan / to'ldirilmagan / ish yo'q / kelajak / o'qilmagan». Sof funksiya. */
export type KunHolati = 'toldirilgan' | 'kutmoqda' | 'bosh' | 'kelajak' | 'nomalum';
export type OyKuni = { sana: string; kun: number; holat: KunHolati };

export const oyChegarasi = (oy: string): { dan: string; gacha: string } => {
  const [y, m] = oy.split('-').map(Number);
  const oxiri = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { dan: `${oy}-01`, gacha: `${oy}-${String(oxiri).padStart(2, '0')}` };
};
export const oySur = (oy: string, n: number): string => {
  const [y, m] = oy.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
/** `toldirilgan` — odam yozgan/tasdiqlagan kunlar; `faoliyat` — tizimda ish ko'rilgan kunlar; davr tashqarisi — noma'lum (bo'sh deb ko'rsatilmaydi). */
export function oyKunlari(oy: string, p: { bugun: string; dan: string; gacha: string; toldirilgan: ReadonlySet<string>; faoliyat: ReadonlySet<string> }): OyKuni[] {
  const { gacha } = oyChegarasi(oy);
  return Array.from({ length: Number(gacha.slice(8)) }, (_, i) => {
    const sana = `${oy}-${String(i + 1).padStart(2, '0')}`;
    const holat: KunHolati = p.toldirilgan.has(sana) ? 'toldirilgan' : sana > p.bugun ? 'kelajak' : sana < p.dan || sana > p.gacha ? 'nomalum' : p.faoliyat.has(sana) ? 'kutmoqda' : 'bosh';
    return { sana, kun: i + 1, holat };
  });
}
