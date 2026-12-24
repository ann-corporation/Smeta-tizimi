/** /api/xarita yo'l so'rovi. Bir vaqtda bir xil so'rov bitta chaqiruvga birlashadi; natija SAQLANMAYDI (Google sharti). */
export type YolVariant = { metr: number; soniya: number; polyline: string };
export type YolNatija = { ok: true; marshrutlar: YolVariant[] } | { ok: false; code: string };
export const YOL_XATO: Readonly<Record<string, string>> = {
  YOL_TOPILMADI: 'Bu ikki joy orasida avtomobil yo‘li topilmadi.',
  CHEGARA: 'Marshrut hisoblanmadi: bugungi so‘rov chegarasi tugadi.',
  PROVAYDER: 'Marshrut hisoblanmadi. Birozdan keyin qayta urining.',
  NUQTA_NOTOGRI: 'Marshrut hisoblanmadi: joylardan biri O‘zbekistondan tashqarida yoki noto‘g‘ri.',
};
export function yolOqi(x: unknown): YolNatija {
  const o = x as { ok?: unknown; code?: unknown; marshrutlar?: unknown } | null;
  if (o?.ok === true && Array.isArray(o.marshrutlar)) {
    const m = (o.marshrutlar as YolVariant[]).filter((v) => v && v.metr > 0 && v.soniya > 0 && typeof v.polyline === 'string');
    return m.length ? { ok: true, marshrutlar: m } : { ok: false, code: 'YOL_TOPILMADI' };
  }
  return { ok: false, code: typeof o?.code === 'string' ? o.code : 'PROVAYDER' };
}
const yolda = new Map<string, Promise<YolNatija>>();
export function yolSora(sorov: unknown, olish: typeof fetch = fetch): Promise<YolNatija> {
  const tana = JSON.stringify(sorov);
  let p = yolda.get(tana);
  if (!p) {
    p = (async (): Promise<YolNatija> => {
      try {
        const r = await olish('/api/xarita', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: tana });
        return yolOqi(await r.json());
      } catch { return { ok: false, code: 'PROVAYDER' }; }
    })().finally(() => { yolda.delete(tana); });
    yolda.set(tana, p);
  }
  return p;
}
