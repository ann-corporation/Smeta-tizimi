/**
 * Shartnoma pretenziyalari (20270303164200) — yozuvchi amallar uchun yuk (RPC parametrlari). SOF funksiya; sb-yoz.ts shu yerga murojaat qiladi.
 * Actor DOIM sessiyadan; ruxsat va biznes qoidalarini RPC ham tekshiradi. Maydonlar oq ro'yxatdan. Uzun matn KESILMAYDI: jimgina qisqargan
 * yuridik matn saqlanmasin — xato qaytadi. Pul faqat `shartnoma_pretenziya_summa_v1` dan o'tadi; boshqa amalda pul kaliti kelsa — xato.
 */
type Yuk = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
const obj = (v: unknown): Yuk | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Yuk : null);
const sanami = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export const PRETENZIYA_AMALLAR = {
  shartnoma_pretenziya_saqla_v1: 'document.write',
  shartnoma_pretenziya_holat_v1: 'document.write',
  shartnoma_pretenziya_dalil_v1: 'document.write',
  shartnoma_pretenziya_summa_v1: 'financial.write',
} as const;
export type PretenziyaAmal = keyof typeof PRETENZIYA_AMALLAR;
export const pretenziyaAmalmi = (a: string): a is PretenziyaAmal => Object.prototype.hasOwnProperty.call(PRETENZIYA_AMALLAR, a);

/** O'qishning quyi chegarasi; ustiga `pretenziyaOqiydimi`. Umumiy tasnif (document.read) yetmaydi: u dala rollarida ham bor, pretenziya matnida esa summa va nizo mazmuni yoziladi. */
export const PRETENZIYA_OQISH = 'document.write|financial.read';
export { pretenziyaOqiydimi, pretenziyaYozadimi } from '../../src/lib/pretenziya/ruxsat';
export const pretenziyaSoromi = (soro: unknown): boolean => typeof soro === 'string' && /^(t2_)?shartnoma_pretenziya_/.test(soro);

type Qoida = { matn?: Record<string, number>; sana?: readonly string[]; id?: readonly string[] };
/** Shaklni oq ro'yxat bo'yicha ko'chiradi; noma'lum kalit yoki noto'g'ri tur — xato matni. Bo'sh — null (yozilmagan). */
function shakl(x: unknown, q: Qoida): Yuk | string {
  const o = obj(x);
  if (!o) return 'Pretenziya ma’lumoti berilmagan.';
  const r: Yuk = {};
  for (const [k, v] of Object.entries(o)) {
    const bosh = v == null || v === '';
    if (q.matn && k in q.matn) {
      if (!bosh && typeof v !== 'string') return `Pretenziya: ${k} matn bo‘lishi kerak.`;
      if (!bosh && (v as string).length > q.matn[k]) return `Pretenziya: ${k} juda uzun (${q.matn[k]} belgigacha).`;
    } else if (q.sana?.includes(k)) { if (!bosh && !sanami(v)) return `Pretenziya: ${k} sana bo‘lishi kerak.`; }
    else if (q.id?.includes(k)) { if (!bosh && id(v) == null) return `Pretenziya: ${k} noto‘g‘ri.`; }
    else return `Pretenziya: ${k} bu amalda qabul qilinmaydi.`;
    r[k] = bosh ? null : v;
  }
  return r;
}
const DALIL_TUR = ['prostoy', 'akt', 'sub_akt', 'murojaat', 'foto', 'hujjat'];
/** null — berilmagan; satr — xato. */
function dalillar(x: unknown): Array<{ tur: string; id: number }> | null | string {
  if (x == null) return null;
  if (!Array.isArray(x) || x.length > 200) return 'Pretenziya: dalillar 200 tagacha ro‘yxat bo‘lishi kerak.';
  const r: Array<{ tur: string; id: number }> = [];
  for (const q of x) { const o = obj(q); const n = id(o?.id); if (!o || n == null || !DALIL_TUR.includes(String(o.tur))) return 'Pretenziya: dalil turi yoki raqami noto‘g‘ri.'; r.push({ tur: String(o.tur), id: n }); }
  return r;
}

/** Yuk yoki xato matni (400). */
export function pretenziyaYuk(amal: PretenziyaAmal, so: Yuk, actor: number): Yuk | string {
  if (!Number.isSafeInteger(actor) || actor <= 0) return 'Foydalanuvchi aniqlanmadi.';
  if (!UUID.test(String(so.operation_id ?? ''))) return 'operation_id majburiy (uuid).';
  const sabab = so.sabab == null || so.sabab === '' ? null : so.sabab;
  if (sabab != null && (typeof sabab !== 'string' || sabab.length > 500)) return 'Pretenziya: sabab 500 belgigacha matn bo‘lishi kerak.';
  const kompaniya = id(so.kompaniya_id); if (kompaniya == null) return 'kompaniya_id majburiy.';
  const asos = { p_actor_id: actor, p_kompaniya_id: kompaniya, p_sabab: sabab, p_operation_id: so.operation_id };
  const pid = id(so.id);

  if (amal === 'shartnoma_pretenziya_saqla_v1') {
    const yangi = so.id == null; const sh = id(so.shartnoma_id); const v = id(so.kutilgan_versiya);
    if (yangi ? sh == null : pid == null || v == null) return 'Pretenziya: yangisi uchun shartnoma, tuzatish uchun raqam va versiya talab qilinadi.';
    const m = shakl(so.malumot, { matn: { yonalish: 10, mavzu: 40, tomon_nom: 300, tomon_rol: 300, raqam: 60, matn: 4000, talab: 2000 }, sana: ['sana', 'javob_muddati'], id: ['obyekt_id', 'masul_id', 'xat_document_id'] });
    if (typeof m === 'string') return m;
    const d = dalillar(so.dalillar); if (typeof d === 'string') return d;
    if (!yangi && d) return 'Pretenziya: dalil alohida amal bilan qo‘shiladi.';
    return { ...asos, p_id: yangi ? null : pid, p_shartnoma_id: yangi ? sh : null, p_malumot: m, p_dalillar: d, p_kutilgan_versiya: yangi ? null : v };
  }
  if (pid == null) return 'Pretenziya raqami majburiy.';
  if (amal === 'shartnoma_pretenziya_dalil_v1') {
    const d = dalillar(so.qosh); if (typeof d === 'string') return d;
    const o = so.olish == null ? [] : so.olish;
    if (!Array.isArray(o) || o.length > 200 || o.some((x) => id(x) == null)) return 'Pretenziya: olinadigan dalillar ro‘yxati noto‘g‘ri.';
    if (!d?.length && !o.length) return 'Pretenziya: dalil tanlanmagan.';
    return { ...asos, p_id: pid, p_qosh: d, p_olish: o };
  }
  const v = id(so.kutilgan_versiya); if (v == null) return 'Pretenziya versiyasi majburiy.';
  if (amal === 'shartnoma_pretenziya_summa_v1') {
    if (so.tur !== 'talab' && so.tur !== 'qabul') return 'Pretenziya summasi turi: talab yoki qabul.';
    // summa kaliti aniq bo'lishi shart: null — «noma'lum»ga qaytarish; yo'q kalit jimgina o'chirmasin.
    if (!Object.prototype.hasOwnProperty.call(so, 'summa') || (so.summa !== null && !(typeof so.summa === 'number' && Number.isFinite(so.summa) && so.summa > 0))) return 'Pretenziya summasi musbat son yoki null bo‘lishi kerak.';
    // QQS belgisi taxmin qilinmaydi: summa bor - belgi ham aniq kelishi shart; summa yo'q - belgi ham yo'q.
    if (so.summa !== null && so.qqs !== 'bilan' && so.qqs !== 'siz') return 'Pretenziya summasi QQS bilanmi yoki QQS sizmi — ko‘rsatilishi shart.';
    if (so.asos != null && (typeof so.asos !== 'string' || so.asos.length > 500)) return 'Pretenziya summasining asosi 500 belgigacha matn bo‘lishi kerak.';
    return { ...asos, p_id: pid, p_tur: so.tur, p_summa: so.summa, p_qqs: so.summa === null ? null : so.qqs, p_asos: so.asos ?? null, p_kutilgan_versiya: v };
  }
  const h = String(so.holat_amal ?? '');
  if (!['topshir', 'javob', 'yop', 'qayta_och', 'bekor'].includes(h)) return 'Pretenziya holati amali noto‘g‘ri.';
  const m = h === 'topshir' ? shakl(so.malumot, { matn: { raqam: 60 }, sana: ['sana', 'javob_muddati'] })
    : h === 'javob' ? shakl(so.malumot, { matn: { natija: 10, matn: 4000 }, sana: ['sana'], id: ['document_id'] }) : {};
  if (typeof m === 'string') return m;
  return { ...asos, p_id: pid, p_amal: h, p_malumot: m, p_kutilgan_versiya: v };
}
