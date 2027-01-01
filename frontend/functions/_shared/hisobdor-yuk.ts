/**
 * Xodimdagi naqd pul (20270304110500) yozuvining oq ro'yxati: faqat ma'lum amal va maydonlar, shakli qat'iy.
 * Ma'no tekshiruvi (ruxsat, qoldiq, takror chek, yopiq oy) — t2_bux_hisobdor_yoz_v1 ichida. null — shakl noto'g'ri.
 */
type Soz = Record<string, unknown>;
const id = (x: unknown): number | null => { const n = Number(x); return x != null && x !== '' && typeof x !== 'boolean' && Number.isSafeInteger(n) && n > 0 ? n : null; };
/** Haqiqiy kalendar kuni (2026-02-31 emas). */
const sana = (x: unknown): string | null => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return null;
  const d = new Date(`${x}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x ? x : null;
};
/** Pul matn bo'lib ketadi: tiyindan maydasi yaxlitlanmaydi, rad etiladi. */
const pul = (x: unknown): string | null => { const s = typeof x === 'number' ? String(x) : typeof x === 'string' ? x.trim() : ''; return /^\d{1,15}(\.\d{1,2})?$/.test(s) && Number(s) > 0 ? s : null; };
const matn = (x: unknown, n: number): string | null => (typeof x === 'string' && x.trim() ? x.trim().slice(0, n) : null);
const KODLAR = new Set(['TAKROR_CHEK', 'QOLDIQDAN_KOP', 'OXSHASH_XARAJAT', 'SUMMA_FARQ', 'NARXSIZ_KIRIM', 'QARZ_YOPILGAN']);

function chekYuk(x: unknown): Soz | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const c = x as Soz, asos = { chek_raqam: matn(c.chek_raqam, 60), chek_sana: sana(c.chek_sana), summa: pul(c.summa), izoh: matn(c.izoh, 300) };
  if (!asos.chek_raqam || !asos.chek_sana || !asos.summa) return null;
  const ob = id(c.obyekt_id);
  if (c.obyekt_id != null && c.obyekt_id !== '' && !ob) return null;
  if (c.tur === 'yangi') return ob && typeof c.kat === 'string' && c.kat.length <= 8 ? { ...asos, tur: 'yangi', kat: c.kat, obyekt_id: ob } : null;
  if (c.tur === 'xarajat') return id(c.xarajat_id) ? { ...asos, tur: 'xarajat', xarajat_id: id(c.xarajat_id) } : null;
  if (c.tur === 'ombor') return id(c.harakat_id) ? { ...asos, tur: 'ombor', harakat_id: id(c.harakat_id) } : null;
  if (c.tur === 'hisob') return /^\d{4}$/.test(String(c.dt_kod ?? '')) ? { ...asos, tur: 'hisob', dt_kod: String(c.dt_kod), ...(ob ? { obyekt_id: ob } : {}) } : null;
  return null;
}

export function hisobdorYuk(x: unknown): Soz | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const d = x as Soz, kadr = id(d.kadr_id);
  if (d.amal === 'order') {
    const s = sana(d.sana), p = pul(d.summa);
    return kadr && s && p && (d.tur === 'kirim' || d.tur === 'chiqim') ? { amal: 'order', tur: d.tur, sana: s, summa: p, kadr_id: kadr, asos: matn(d.asos, 200), ...(d.tasdiq === true ? { tasdiq: true } : {}), ...(d.qaytim_tasdiq === true ? { qaytim_tasdiq: true } : {}) } : null;
  }
  if (d.amal === 'bogla') return kadr && id(d.order_id) ? { amal: 'bogla', order_id: id(d.order_id), kadr_id: kadr } : null;
  if (d.amal === 'hisobot_bekor') return id(d.id) ? { amal: 'hisobot_bekor', id: id(d.id) } : null;
  if (d.amal === 'hisobot') {
    const s = sana(d.sana);
    if (!kadr || !s || !Array.isArray(d.cheklar) || d.cheklar.length < 1 || d.cheklar.length > 100) return null;
    const cheklar = d.cheklar.map(chekYuk);
    if (cheklar.some((c) => c == null)) return null;
    const tasdiq = Array.isArray(d.tasdiq) ? d.tasdiq.filter((k): k is string => typeof k === 'string' && KODLAR.has(k)) : [];
    return { amal: 'hisobot', kadr_id: kadr, sana: s, izoh: matn(d.izoh, 300), cheklar, tasdiq };
  }
  return null;
}
