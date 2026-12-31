/**
 * Mehnat muhofazasi (охрана труда): instruktaj yozuvlari.
 * O'qish: /api/sb `hr_hse_royxat_v1` (obyektlar + tanlangan obyektdagi odamlar + ularning instruktaj yozuvlari).
 * Yozish: /api/sb-yoz `hse_instruktaj_yoz_v1` (bir guruh uchun bitta operatsiya, idempotent operation_id) va `hse_instruktaj_bekor_v1` (storno).
 * Migratsiya 20270212011100_t2_hse_v1 qo'llanmaguncha server «funksiya topilmadi» deydi — `hseQollanmagan()` buni tanib, ekran ochiq aytadi.
 * Server javobi har doim chegarada tekshiriladi: kutilgan ro'yxat massiv bo'lmasa — oddiy xato (sahifa yiqilmaydi).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali, type AktNatija } from './supabase';
import { INSTRUKTAJ_TURLARI, isoMi, type InstruktajTuri, type Odam, type Yozuv } from '../lib/hse/hisob';
import type { BrigadaSabab, HseChora, HseHodisa, HseKengaytma, HseNaryad, HseShaxs, NaryadChora } from '../lib/hse/kengaytma';

export type HseObyekt = { id: number; nom: string };
export type HseRoyxat = { ok: true; obyektlar: HseObyekt[]; odamlar: Odam[] | null; yozuvlar: Yozuv[] | null };
export type HseXato = { ok: false; error: string; qollanmagan?: boolean };

/** Migratsiya hali qo'llanmagan (funksiya yo'q / so'rov nomi noma'lum) belgilari. */
const QOLLANMAGAN = /PGRST202|42883|Could not find the function|function [\w.]*hse_\w+(\([^)]*\))? does not exist|noma['‘’]?lum so['‘’]?rov|unknown query|ruxsat etilmagan so['‘’]?rov/i;
export const hseQollanmagan = (xato: string | null | undefined): boolean => !!xato && QOLLANMAGAN.test(xato);

const son = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null; };
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const nomaEk = (j: unknown): j is Record<string, unknown> => !!j && typeof j === 'object' && !Array.isArray(j);

/** Server javobini (natija) tekshiradi va normallashtiradi. Ro'yxat massiv bo'lmasa — HseXato. */
export function hseJavobniTekshir(natija: unknown, obyektTanlangan: boolean): HseRoyxat | HseXato {
  if (!nomaEk(natija)) return { ok: false, error: 'Mehnat muhofazasi: server javobi noto‘g‘ri (kutilgan ob’ekt).' };
  if (natija.ok === false && typeof natija.code === 'string') return { ok: false, error: natija.code };
  if (!Array.isArray(natija.obyektlar)) return { ok: false, error: 'Mehnat muhofazasi: server javobida obyektlar ro‘yxati yo‘q.' };
  const obyektlar: HseObyekt[] = [];
  for (const o of natija.obyektlar) {
    if (!nomaEk(o)) continue;
    const id = son(o.id); const nom = matn(o.nom);
    if (id && nom) obyektlar.push({ id, nom });
  }
  if (!obyektTanlangan) return { ok: true, obyektlar, odamlar: null, yozuvlar: null };
  if (!Array.isArray(natija.odamlar) || !Array.isArray(natija.yozuvlar)) return { ok: false, error: 'Mehnat muhofazasi: server javobida odamlar yoki instruktaj yozuvlari ro‘yxati yo‘q.' };
  const odamlar: Odam[] = [];
  for (const o of natija.odamlar) {
    if (!nomaEk(o)) continue;
    const kadrId = son(o.kadr_id); const ism = matn(o.ism);
    if (!kadrId || !ism) continue;
    odamlar.push({ kadrId, ism, lavozim: matn(o.lavozim), dan: isoMi(o.dan) ? o.dan : null, gacha: isoMi(o.gacha) ? o.gacha : null });
  }
  const yozuvlar: Yozuv[] = [];
  for (const y of natija.yozuvlar) {
    if (!nomaEk(y)) continue;
    const id = son(y.id); const kadrId = son(y.kadr_id); const obyektId = son(y.obyekt_id);
    const tur = y.tur as InstruktajTuri;
    if (!id || !kadrId || !obyektId || !INSTRUKTAJ_TURLARI.includes(tur) || !isoMi(y.sana)) continue;
    yozuvlar.push({ id, kadrId, obyektId, tur, sana: y.sana, instruktor: matn(y.instruktor) ?? '', mavzu: matn(y.mavzu), bekor: y.bekor === true });
  }
  return { ok: true, obyektlar, odamlar, yozuvlar };
}

export async function hseRoyxatOl(kompaniyaId: number, obyektId: number | null): Promise<HseRoyxat | HseXato> {
  try {
    const r = await vaqtliOqish('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'hr_hse_royxat_v1', kompaniya_id: kompaniyaId, ...(obyektId != null ? { obyekt_id: obyektId } : {}) }),
    });
    const j = await r.json() as { ok?: boolean; natija?: unknown; error?: string };
    if (!j || j.ok !== true || j.natija == null) {
      const error = (j && typeof j.error === 'string' && j.error) || 'Mehnat muhofazasi ma‘lumotini o‘qib bo‘lmadi.';
      return { ok: false, error, qollanmagan: hseQollanmagan(error) };
    }
    const t = hseJavobniTekshir(j.natija, obyektId != null);
    return t.ok ? t : { ...t, qollanmagan: false };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export type HseYoz = AktNatija & { code?: string; soni?: number; takror?: boolean };

export const hseInstruktajYoz = (p: {
  kompaniyaId: number; obyektId: number; tur: InstruktajTuri; sana: string; instruktor: string; mavzu?: string | null; kadrIds: number[]; operationId: string;
}): Promise<HseYoz> => yozAmali({
  amal: 'hse_instruktaj_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, tur: p.tur, sana: p.sana,
  instruktor: p.instruktor, mavzu: p.mavzu ?? null, kadr_ids: p.kadrIds, operation_id: p.operationId,
});

export const hseInstruktajBekor = (p: { kompaniyaId: number; id: number; sabab: string; operationId: string }): Promise<HseYoz> =>
  yozAmali({ amal: 'hse_instruktaj_bekor_v1', kompaniya_id: p.kompaniyaId, id: p.id, sabab: p.sabab, operation_id: p.operationId });

/* ───────────── Kengaytma (20270212014300): naryad-dopusk, СИЗ, guvohnomalar, hodisalar, choralar ───────────── */

const sanaYoq = (v: unknown): string | null => (isoMi(v) ? v : null);
const butun = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : null);
const massiv = (v: unknown): unknown[] | null => (Array.isArray(v) ? v : null);
function shaxslar(v: unknown): HseShaxs[] {
  const out: HseShaxs[] = [];
  for (const x of massiv(v) ?? []) {
    if (!nomaEk(x)) continue;
    const ism = matn(x.ism); if (!ism) continue;
    out.push({ ism, kadrId: son(x.kadr_id), lavozim: matn(x.lavozim), tashxis: matn(x.tashxis), buzilish: matn(x.buzilish) });
  }
  return out;
}
function choraOqi(c: unknown): HseChora | null {
  if (!nomaEk(c)) return null;
  const id = son(c.id); const matnC = matn(c.matn); const masul = matn(c.masul); const muddat = sanaYoq(c.muddat);
  const manba = c.manba as HseChora['manba']; const holat = c.holat as HseChora['holat'];
  if (!id || !matnC || !masul || !muddat || !['hodisa', 'naryad', 'tekshiruv'].includes(manba) || !['ochiq', 'bajarildi', 'bekor'].includes(holat)) return null;
  return { id, obyektId: son(c.obyekt_id), manba, hodisaId: son(c.hodisa_id), naryadId: son(c.naryad_id), matn: matnC, masul, masulKadrId: son(c.masul_kadr_id), muddat, holat, bajarildiSana: sanaYoq(c.bajarildi_sana), izoh: matn(c.izoh) };
}
const KENG_ROYXATLAR = ['obyektlar', 'odamlar', 'keldi', 'instruktaj', 'guvohnomalar', 'siz', 'naryadlar', 'hodisalar', 'choralar'] as const;

/** Kengaytma javobini tekshiradi. `qism='choralar'` — faqat choralar. Kutilgan ro'yxat massiv bo'lmasa — HseXato (sahifa yiqilmaydi). */
export function hseKengaytmaTekshir(natija: unknown, qism: 'hammasi' | 'choralar' = 'hammasi'): ({ ok: true } & HseKengaytma) | HseXato {
  if (!nomaEk(natija)) return { ok: false, error: 'Mehnat muhofazasi: server javobi noto‘g‘ri (kutilgan ob’ekt).' };
  if (natija.ok === false) return { ok: false, error: typeof natija.code === 'string' ? natija.code : 'Mehnat muhofazasi: so‘rov rad etildi.' };
  const bugun = sanaYoq(natija.bugun);
  if (!bugun) return { ok: false, error: 'Mehnat muhofazasi: server javobida bugungi sana yo‘q.' };
  const yoq = (qism === 'choralar' ? (['choralar'] as const) : KENG_ROYXATLAR).filter((k) => !Array.isArray(natija[k]));
  if (yoq.length) return { ok: false, error: `Mehnat muhofazasi: server javobida ro‘yxat yo‘q (${yoq.join(', ')}).` };
  const choralar = (natija.choralar as unknown[]).map(choraOqi).filter((x): x is HseChora => !!x);
  const bosh: HseKengaytma = { bugun, takroriyDavrOy: null, obyektlar: [], odamlar: [], keldi: [], tabelBor: false, instruktaj: [], guvohnomalar: [], siz: [], naryadlar: [], hodisalar: [], choralar };
  if (qism === 'choralar') return { ok: true, ...bosh };
  const soz = nomaEk(natija.sozlama) ? natija.sozlama : {};
  const davr = butun(soz.takroriy_davr_oy);
  const r: HseKengaytma = { ...bosh, takroriyDavrOy: davr != null && davr >= 1 && davr <= 60 ? davr : null, tabelBor: natija.tabel_bor === true };
  for (const o of natija.obyektlar as unknown[]) { if (nomaEk(o)) { const id = son(o.id); const nom = matn(o.nom); if (id && nom) r.obyektlar.push({ id, nom }); } }
  for (const o of natija.odamlar as unknown[]) {
    if (!nomaEk(o)) continue;
    const kadrId = son(o.kadr_id); const ism = matn(o.ism); if (!kadrId || !ism) continue;
    r.odamlar.push({ kadrId, ism, lavozim: matn(o.lavozim), obyektlar: (massiv(o.obyektlar) ?? []).map(son).filter((x): x is number => !!x) });
  }
  r.keldi = (natija.keldi as unknown[]).map(son).filter((x): x is number => !!x);
  for (const y of natija.instruktaj as unknown[]) {
    if (!nomaEk(y)) continue;
    const kadrId = son(y.kadr_id); const obyektId = son(y.obyekt_id); const tur = y.tur as InstruktajTuri;
    if (kadrId && obyektId && INSTRUKTAJ_TURLARI.includes(tur) && isoMi(y.sana)) r.instruktaj.push({ kadrId, obyektId, tur, sana: y.sana });
  }
  for (const g of natija.guvohnomalar as unknown[]) {
    if (!nomaEk(g)) continue;
    const id = son(g.id); const kadrId = son(g.kadr_id); const tur = matn(g.tur); if (!id || !kadrId || !tur) continue;
    r.guvohnomalar.push({ id, kadrId, tur, raqam: matn(g.raqam), berilgan: sanaYoq(g.berilgan), amalGacha: sanaYoq(g.amal_gacha), guruh: butun(g.guruh), tashkilot: matn(g.tashkilot), bekor: g.bekor === true });
  }
  for (const s of natija.siz as unknown[]) {
    if (!nomaEk(s)) continue;
    const id = son(s.id); const kadrId = son(s.kadr_id); const kod = matn(s.kod); const nom = matn(s.nom); const berildi = sanaYoq(s.berildi); const soni = son(s.soni);
    if (!id || !kadrId || !kod || !nom || !berildi || !soni) continue;
    const muddatOy = butun(s.muddat_oy);
    r.siz.push({ id, kadrId, kod, nom, olcham: matn(s.olcham), soni, berildi, muddatOy, keyingi: sanaYoq(s.keyingi), imzo: s.imzo === true, bekor: s.bekor === true });
  }
  for (const n of natija.naryadlar as unknown[]) {
    if (!nomaEk(n)) continue;
    const id = son(n.id); const obyektId = son(n.obyekt_id); const raqam = matn(n.raqam); const dan = sanaYoq(n.dan); const gacha = sanaYoq(n.gacha);
    const holat = n.holat as HseNaryad['holat'];
    if (!id || !obyektId || !raqam || !dan || !gacha || !['ochiq', 'yopilgan', 'bekor'].includes(holat)) continue;
    r.naryadlar.push({
      id, obyektId, raqam, ishTuri: matn(n.ish_turi) ?? 'boshqa', ishNomi: matn(n.ish_nomi) ?? '', ishJoyi: matn(n.ish_joyi) ?? '', xavf: matn(n.xavf), dan, gacha,
      beruvchi: matn(n.beruvchi) ?? '', rahbar: matn(n.rahbar) ?? '', ishlabChiqaruvchi: matn(n.ishlab_chiqaruvchi) ?? '',
      choralar: (massiv(n.choralar) ?? []).filter(nomaEk).map((c) => ({ kod: matn(c.kod), matn: matn(c.matn) ?? '', bajarildi: c.bajarildi === true })),
      uzaytirish: (massiv(n.uzaytirish) ?? []).filter(nomaEk).map((u) => ({ gacha: sanaYoq(u.gacha) ?? '', sabab: matn(u.sabab) })).filter((u) => u.gacha),
      holat, yopildi: typeof n.yopildi === 'string' ? n.yopildi : null, yopishIzoh: matn(n.yopish_izoh), versiya: son(n.versiya) ?? 1,
      azolar: (massiv(n.azolar) ?? []).filter(nomaEk).map((a) => ({ kadrId: son(a.kadr_id) ?? 0, faol: a.faol === true })).filter((a) => a.kadrId > 0),
    });
  }
  for (const h of natija.hodisalar as unknown[]) {
    if (!nomaEk(h)) continue;
    const id = son(h.id); const obyektId = son(h.obyekt_id); const raqam = matn(h.raqam); const sana = sanaYoq(h.sana);
    const turi = h.turi as HseHodisa['turi']; const holat = h.holat as HseHodisa['holat'];
    if (!id || !obyektId || !raqam || !sana || !['baxtsiz', 'yaqin_xavf', 'mikrotravma'].includes(turi) || !['tergov', 'yopildi', 'bekor'].includes(holat)) continue;
    r.hodisalar.push({
      id, obyektId, raqam, turi, sana, soat: matn(h.soat), joy: matn(h.joy) ?? '', hodisaTuri: matn(h.hodisa_turi) ?? 'boshqa', ogirlik: matn(h.ogirlik), tavsif: matn(h.tavsif),
      jabrlanuvchilar: shaxslar(h.jabrlanuvchilar), guvohlar: shaxslar(h.guvohlar), sabablar: (massiv(h.sabablar) ?? []).map(matn).filter((x): x is string => !!x),
      sababIzoh: matn(h.sabab_izoh), buzilganTalab: matn(h.buzilgan_talab), javobgarlar: shaxslar(h.javobgarlar), komissiya: shaxslar(h.komissiya),
      mast: typeof h.mast === 'boolean' ? h.mast : null, uskuna: matn(h.uskuna), holat, versiya: son(h.versiya) ?? 1, ...(h.yopiq === true ? { yopiq: true } : {}),
    });
  }
  return { ok: true, ...r };
}

/** Kengaytmani o'qiydi. Migratsiya qo'llanmagan bo'lsa — `qollanmagan: true` (ekran sababini ko'rsatadi, eski bo'limlar ishlayveradi). */
export async function hseKengaytmaOl(kompaniyaId: number, obyektId: number | null, qism: 'hammasi' | 'choralar' = 'hammasi'): Promise<({ ok: true } & HseKengaytma) | HseXato> {
  try {
    const r = await vaqtliOqish('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'hse_kengaytma_v1', kompaniya_id: kompaniyaId, ...(obyektId != null ? { obyekt_id: obyektId } : {}), ...(qism !== 'hammasi' ? { qism } : {}) }),
    });
    const j = await r.json() as { ok?: boolean; natija?: unknown; error?: string };
    if (!j || j.ok !== true || j.natija == null) {
      const error = (j && typeof j.error === 'string' && j.error) || 'Mehnat muhofazasi ma‘lumotini o‘qib bo‘lmadi.';
      return { ok: false, error, qollanmagan: hseQollanmagan(error) };
    }
    const t = hseKengaytmaTekshir(j.natija, qism);
    return t.ok ? t : { ...t, qollanmagan: false };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export type HseKengYoz = HseYoz & { id?: number; raqam?: string; holat?: string; rad?: Array<{ kadr_id: number; sabablar: BrigadaSabab[] }> };
const yoz = (amal: string, kid: number, operationId: string, maydon: Record<string, unknown>): Promise<HseKengYoz> =>
  yozAmali({ amal, kompaniya_id: kid, operation_id: operationId, ...maydon }) as Promise<HseKengYoz>;

export const hseSozlamaYoz = (kid: number, takroriyDavrOy: number | null, operationId: string) => yoz('hse_sozlama_yoz_v1', kid, operationId, { takroriy_davr_oy: takroriyDavrOy });
export const hseNaryadYoz = (kid: number, operationId: string, p: {
  obyektId: number; ishTuri: string; ishNomi: string; ishJoyi: string; xavf: string | null; dan: string; gacha: string;
  beruvchi: string; rahbar: string; ishlabChiqaruvchi: string; choralar: NaryadChora[]; kadrIds: number[]; raqam: string | null;
}) => yoz('hse_naryad_yoz_v1', kid, operationId, {
  obyekt_id: p.obyektId, ish_turi: p.ishTuri, ish_nomi: p.ishNomi, ish_joyi: p.ishJoyi, xavf: p.xavf, dan: p.dan, gacha: p.gacha, beruvchi: p.beruvchi, rahbar: p.rahbar,
  ishlab_chiqaruvchi: p.ishlabChiqaruvchi, choralar: p.choralar.map((c) => ({ ...(c.kod ? { kod: c.kod } : {}), matn: c.matn, bajarildi: c.bajarildi })), kadr_ids: p.kadrIds, raqam: p.raqam,
});
export const hseNaryadAmal = (kid: number, operationId: string, id: number, amal: 'uzaytir' | 'yop' | 'bekor' | 'azo_qosh' | 'azo_chiqar' | 'chora',
  p: { gacha?: string | null; izoh?: string | null; kadrIds?: number[] | null; bajarildi?: boolean[] | null } = {}) =>
  yoz('hse_naryad_amal_v1', kid, operationId, { id, naryad_amal: amal, gacha: p.gacha ?? null, izoh: p.izoh ?? null, kadr_ids: p.kadrIds ?? null, bajarildi: p.bajarildi ?? null });
export const hseSizYoz = (kid: number, operationId: string, p: { kadrId: number; berildi: string; imzo: boolean; qatorlar: Array<{ kod: string; nom?: string | null; olcham?: string | null; soni: number; muddat_oy: number | null }> }) =>
  yoz('hse_siz_yoz_v1', kid, operationId, { kadr_id: p.kadrId, berildi: p.berildi, imzo: p.imzo, qatorlar: p.qatorlar });
export const hseGuvohnomaYoz = (kid: number, operationId: string, p: { kadrId: number; tur: string; raqam: string | null; berilgan: string | null; amalGacha: string | null; guruh: number | null; tashkilot: string | null }) =>
  yoz('hse_guvohnoma_yoz_v1', kid, operationId, { kadr_id: p.kadrId, tur: p.tur, raqam: p.raqam, berilgan: p.berilgan, amal_gacha: p.amalGacha, guruh: p.guruh, tashkilot: p.tashkilot });
export const hseHodisaYoz = (kid: number, operationId: string, id: number | null, kutilganVersiya: number | null, hodisa: Record<string, unknown>) =>
  yoz('hse_hodisa_yoz_v1', kid, operationId, { id, kutilgan_versiya: kutilganVersiya, hodisa });
export const hseChoraYoz = (kid: number, operationId: string, id: number | null, chora: Record<string, unknown>) => yoz('hse_chora_yoz_v1', kid, operationId, { id, chora });
export const hseBekor = (kid: number, operationId: string, jadval: 'siz' | 'guvohnoma' | 'hodisa', id: number, sabab: string) => yoz('hse_bekor_v1', kid, operationId, { jadval, id, sabab });

/** Javob haqiqiy muvaffaqiyatmi (ok va xato kodi yo'q). */
export const hseOk = (r: { ok?: boolean; code?: string } | null | undefined): boolean => !!r && r.ok === true && r.code == null;

const XATO: Array<[RegExp, string]> = [
  [/FUNKSIYA_YOQ/, 'Mehnat muhofazasi kengaytmasi bazada hali yoqilmagan (migratsiya qo‘llanmagan) — hozircha saqlab bo‘lmaydi.'],
  [/PERMISSION_DENIED|42501/, 'Bu amal uchun ruxsatingiz yo‘q.'],
  [/OBYEKT_DOIRA/, 'Bu obyekt sizga biriktirilmagan.'],
  [/HODISA_YOPIQ/, 'Bu hodisaning shaxsiy ma’lumoti sizga yopiq. Mehnat muhofazasi muhandisiga ayting.'],
  [/XABAR_YOPILGAN/, 'Bu xabar allaqachon yopilgan yoki hodisa ochilgan — ro‘yxatni yangilang.'],
  [/XABAR_YOQ|XABAR_TUZATILGAN/, 'Xabar topilmadi yoki yuborgan odam uni qaytarib olgan.'],
  [/BRIGADA_TEKSHIRUV/, 'Brigadadagi ayrim xodimlarni naryadga qo‘shib bo‘lmaydi — sabablari ro‘yxatda.'],
  [/BRIGADA_BOSH/, 'Naryadda kamida bitta xodim qolishi kerak.'],
  [/BRIGADA_KERAK/, 'Brigadaga 1 dan 50 tagacha xodim tanlang.'],
  [/UZAYTIRISH_BIR_MARTA/, 'Naryad faqat bir marta uzaytiriladi — yangi naryad oching.'],
  [/UZAYTIRISH_15_KUN/, 'Uzaytirish 15 kalendar kundan oshmasligi kerak.'],
  [/MUDDAT_15_KUN/, 'Naryad muddati 15 kalendar kundan oshmasligi kerak.'],
  [/MUDDAT_OTGAN/, 'Tugash sanasi o‘tib ketgan.'],
  [/MUDDAT_KERAK/, 'Amal qilish muddatini kiriting (bu tur uchun majburiy).'],
  [/MUDDAT_NOTOGRI/, 'Muddat noto‘g‘ri.'],
  [/CHORALAR_KERAK|CHORALAR_SONI/, 'Xavfsizlik choralari ro‘yxati to‘liq emas.'],
  [/MASULLAR_KERAK/, 'Naryadni beruvchi, mas’ul rahbar va ish ishlab chiqaruvchining ismini yozing.'],
  [/ISH_NOMI_KERAK/, 'Ish nomini yozing.'], [/ISH_JOYI_KERAK/, 'Ish joyini yozing.'],
  [/RAQAM_BAND/, 'Bu raqam allaqachon band.'],
  [/VERSIYA_ESKI/, 'Yozuvni boshqa odam o‘zgartirgan — sahifani yangilang.'],
  [/YOPISH_TAVSIF_KERAK/, 'Yopish uchun hodisa tavsifini to‘ldiring (kamida 10 belgi).'],
  [/YOPISH_SABAB_KERAK/, 'Yopish uchun kamida bitta sababni tanlang.'],
  [/YOPISH_CHORA_KERAK/, 'Yopish uchun kamida bitta chora (mas’ul va muddat bilan) qo‘shing.'],
  [/YOPISH_KOMISSIYA_KERAK/, 'Baxtsiz hodisani yopish uchun og‘irlik darajasi va kamida 3 komissiya a’zosi kerak.'],
  [/JABRLANUVCHI_KERAK/, 'Baxtsiz hodisada jabrlanuvchini kiriting.'],
  [/SIZ_NOM_KERAK/, '«Boshqa» СИЗ uchun nomini yozing.'],
  [/SONI_NOTOGRI/, 'Soni 1..100 bo‘lishi kerak.'],
  [/GURUH_NOTOGRI/, 'Elektr xavfsizligi guruhini (1..5) tanlang.'],
  [/HOLAT/, 'Yozuv holati bu amalga ruxsat bermaydi (yopilgan yoki bekor qilingan).'],
  [/SABAB_KERAK/, 'Sababni yozing (kamida 3 belgi).'],
  [/SANA_KERAK/, 'Sanani kiriting.'],
  [/SANA_KELAJAK/, 'Instruktaj sanasi kelajakda bo‘lishi mumkin emas.'],
  [/KADR_OBYEKTDA_EMAS/, 'Tanlangan xodimlardan biri bu obyektga biriktirilmagan.'],
  [/INSTRUKTOR_KERAK/, 'Instruktaj o‘tkazgan odamning ismini yozing.'],
  [/KADR_YOQ|KADRLAR_KERAK/, 'Kamida bitta xodim tanlang.'],
];
export function hseXato(r: { error?: string; xabar?: string; code?: string } | null | undefined): string {
  const m = `${r?.code ?? ''} ${r?.error ?? ''} ${r?.xabar ?? ''}`;
  for (const [re, t] of XATO) if (re.test(m)) return t;
  if (hseQollanmagan(m)) return 'Mehnat muhofazasi bazasi hali yoqilmagan (migratsiya qo‘llanmagan) — instruktajni hozircha saqlab bo‘lmaydi.';
  return r?.error || r?.code || 'Amal bajarilmadi.';
}
