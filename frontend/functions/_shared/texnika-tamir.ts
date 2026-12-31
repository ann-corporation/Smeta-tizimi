/** `/api/sb` tr_tamir_ol_v1 (20270303164100) kirishi: faqat ma'lum bo'lim va filtr kalitlari o'tadi. Qaytadi: yuk yoki xato matni. Aktor/kompaniya sessiyadan (sb.ts). */
const BOLIM: Readonly<Record<string, readonly string[]>> = { royxat: [], mashina: ['id'], bandlik: ['dan', 'gacha'], chiqimlar: ['qidir'], prostoylar: [] };

export function texnikaTamirOlYuki(so: Record<string, unknown>): { bolim: string; filtr: Record<string, string | number> } | string {
  const bolim = String(so.bolim ?? '');
  if (!Object.prototype.hasOwnProperty.call(BOLIM, bolim)) return "bolim noto'g'ri";
  const f = so.filtr && typeof so.filtr === 'object' && !Array.isArray(so.filtr) ? so.filtr as Record<string, unknown> : {};
  const filtr: Record<string, string | number> = {};
  for (const k of BOLIM[bolim]) {
    const v = f[k];
    if (k === 'id') {
      const n = Number(v);
      if (!Number.isSafeInteger(n) || n <= 0) return "id noto'g'ri";
      filtr.id = n;
    } else if (k === 'qidir') {
      if (typeof v === 'string' && v.trim()) filtr.qidir = v.trim().slice(0, 100);
    } else {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${k} YYYY-MM-DD bo'lishi kerak`;
      filtr[k] = v;
    }
  }
  return { bolim, filtr };
}
