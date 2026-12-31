/**
 * Subpudrat qamrovi (ajratish → kelishuv → oyna obyekt → F-2) klienti. Shlyuz: /api/tomon; server: 20270301110000.
 * tomonOqi/tomonYoz o'rniga o'z so'rovi: rad javobidagi `qatorlar`/`versiya` ham kerak. Har javob chegarada tekshiriladi.
 * SP ko'rinishi uchun qatorlar faqat ruxsat etilgan maydonlardan qayta yig'iladi (`qatorTozala`).
 */
import { yangiOperationId } from '../../api/supabase';
import { kopN, qqsOshir2, yigindi2Qatiy } from '../../lib/hisob-yadro';

export type Usul = 'koef' | 'birlik' | 'foiz';
export type Holat = 'qoralama' | 'taklif' | 'qarshi' | 'imzolangan' | 'rad' | 'bekor';
export type Tomon = 'bp' | 'sp';
export type Param = { k?: number; foizlar?: Record<string, number> };

export type Bola = { qator_id: number | null; tur: string | null; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; transport_usul: string | null; norma: number | null; hajm: number | null; narx: number | null; summa: number | null };
export type Qator = { qator_id: number; hajm: number | null; bolim: string | null; tur: string | null; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; transport_usul: string | null; narx: number | null; birlik_narx: number | null; ish_narx: number | null; summa: number | null; bolalar: Bola[] };
export type Qamrov = { id: number; tomon: Tomon; bp_nom: string | null; sp_nom: string | null; aloqa_id: number; obyekt_id: number | null; obyekt_nom: string | null; oyna_obyekt_id: number | null; usul: Usul; qqs_foiz: number; holat: Holat; versiya: number; mening_navbatim: boolean; yangilandi: string | null };
export type Versiya = { raqam: number; kim_tomon: Tomon; holat: string; param: Param; qatorlar: Qator[]; izoh: string | null; vaqt: string | null };
export type Tafsilot = { qamrov: Pick<Qamrov, 'id' | 'tomon' | 'usul' | 'qqs_foiz' | 'holat' | 'versiya' | 'obyekt_id' | 'obyekt_nom' | 'oyna_obyekt_id'> & { hajm_gina?: boolean; eski_server?: boolean }; versiyalar: Versiya[] };
export type HisobQator = { qator_id: number; bolim: string | null; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null; bp_summa: number | null; sp_summa: number | null; marja: number | null };
export type Hisob = { qatorlar: HisobQator[]; razdellar: Array<{ bolim: string | null; bp_summa: number | null; sp_summa: number | null; marja: number | null }> };
export type KirQator = { qator_id: number; hajm?: number; narx?: number };

export type RadQator = { qator_id: number; sabab: string; qolgan_hajm?: number | null };
export type Rad = { ok: false; code: string | null; error: string; qatorlar: RadQator[] };
export type Javob<T> = { ok: true; natija: T } | Rad;
export type JavobIshi = () => Promise<Javob<unknown>>;

type Xom = Record<string, unknown>;
const obj = (x: unknown): x is Xom => !!x && typeof x === 'object' && !Array.isArray(x);
const son = (x: unknown): number | null => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
const matn = (x: unknown): string | null => (typeof x === 'string' ? x : null);
const radJavob = (d: Xom): Rad => ({ ok: false, code: matn(d.code), error: matn(d.error) ?? '', qatorlar: Array.isArray(d.qatorlar) ? (d.qatorlar as RadQator[]) : [] });
const shaklXato: Rad = { ok: false, code: 'SHAKL', error: '', qatorlar: [] };

async function sorov(url: string, init?: RequestInit): Promise<Xom> {
  try {
    /* Cheksiz skelet bo'lmasin: javob kelmasa xato holati va «Qayta urinish». Yozuvlar operation_id bilan idempotent. */
    const r = await fetch(url, { credentials: 'same-origin', signal: AbortSignal.timeout(init ? 60_000 : 30_000), ...init });
    const d: unknown = await r.json();
    return obj(d) ? d : { ok: false, code: 'SHAKL' };
  } catch (e) { return { ok: false, code: 'TARMOQ', error: e instanceof Error ? e.message : String(e) }; }
}
function oqi<T>(bolim: string, kid: number, params: Record<string, number>, tekshir: (d: Xom) => T | null): Promise<Javob<T>> {
  const q = new URLSearchParams({ bolim, kompaniya_id: String(kid) });
  for (const [k, v] of Object.entries(params)) q.set(k, String(v));
  return sorov('/api/tomon?' + q.toString()).then((d) => {
    if (d.ok !== true) return radJavob(d);
    const n = tekshir(d);
    return n == null ? shaklXato : { ok: true as const, natija: n };
  });
}
function yoz<T>(amal: string, kid: number, yuk: Xom, tekshir: (d: Xom) => T | null): Promise<Javob<T>> {
  return sorov('/api/tomon', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal, kompaniya_id: kid, ...yuk }) }).then((d) => {
    if (d.ok !== true) return radJavob(d);
    const n = tekshir(d);
    return n == null ? shaklXato : { ok: true as const, natija: n };
  });
}

function bolaTozala(b: Xom): Bola {
  return { qator_id: son(b.qator_id), tur: matn(b.tur), kod: matn(b.kod), nom: matn(b.nom), birlik: matn(b.birlik), kat: matn(b.kat), transport_usul: matn(b.transport_usul), norma: son(b.norma), hajm: son(b.hajm), narx: son(b.narx), summa: son(b.summa) };
}
/** Faqat kelishuv maydonlari: javobda boshqa narsa (BP narxi, marja) bo'lsa ham ekranga yetib bormaydi. */
export function qatorTozala(x: Xom): Qator {
  return {
    qator_id: Number(x.qator_id), hajm: son(x.hajm), bolim: matn(x.bolim), tur: matn(x.tur), kod: matn(x.kod), nom: matn(x.nom), birlik: matn(x.birlik), kat: matn(x.kat),
    transport_usul: matn(x.transport_usul), narx: son(x.narx), birlik_narx: son(x.birlik_narx), ish_narx: son(x.ish_narx), summa: son(x.summa),
    bolalar: Array.isArray(x.bolalar) ? (x.bolalar as Xom[]).filter(obj).map(bolaTozala) : [],
  };
}
function paramTozala(p: unknown): Param {
  if (!obj(p)) return {};
  const out: Param = {};
  if (son(p.k) != null) out.k = son(p.k) as number;
  if (obj(p.foizlar)) out.foizlar = Object.fromEntries(Object.entries(p.foizlar).flatMap(([k, v]) => (son(v) == null ? [] : [[k, son(v) as number]])));
  return out;
}

export const qamrovlarOl = (kid: number) => oqi<Qamrov[]>('sub_qamrovlar', kid, {}, (d) => (Array.isArray(d.qamrovlar) ? (d.qamrovlar as Qamrov[]).map((x) => (x.tomon === 'sp' && x.usul === 'koef' ? { ...x, usul: 'birlik' as Usul } : x)) : null));

export const qamrovOl = (kid: number, id: number) => oqi<Tafsilot>('sub_qamrov', kid, { qamrov_id: id }, (d) => {
  if (!obj(d.qamrov) || !Array.isArray(d.versiyalar)) return null;
  const sp = d.qamrov.tomon !== 'bp';
  /* SP koeffitsientni ko'rmaydi: server yangilanmagan bo'lsa ham shu yerda olib tashlanadi (narxlar tayyor birlik narx sifatida). */
  const eskiServer = sp && d.qamrov.usul === 'koef';
  const hajmGina = sp && (eskiServer || d.qamrov.hajm_gina === true);
  const tozaParam = (p: unknown): Param => { const x = paramTozala(p); if (sp) delete x.k; return x; };
  const tozaQator = (x: Xom): Qator => { const r = qatorTozala(x); return hajmGina && r.birlik_narx == null ? { ...r, birlik_narx: r.ish_narx } : r; };
  const versiyalar = (d.versiyalar as Xom[]).map((v) => (obj(v) && Array.isArray(v.qatorlar) ? {
    raqam: Number(v.raqam), kim_tomon: (v.kim_tomon === 'sp' ? 'sp' : 'bp') as Tomon, holat: String(v.holat ?? ''), param: tozaParam(v.param),
    qatorlar: (v.qatorlar as Xom[]).filter(obj).map(tozaQator), izoh: matn(v.izoh), vaqt: matn(v.vaqt),
  } : null));
  if (versiyalar.some((v) => v == null)) return null;
  const q = d.qamrov;
  return {
    qamrov: {
      id: Number(q.id), tomon: q.tomon === 'bp' ? 'bp' : 'sp', usul: (eskiServer ? 'birlik' : q.usul) as Usul, hajm_gina: hajmGina, eski_server: eskiServer, qqs_foiz: Number(q.qqs_foiz), holat: q.holat as Holat,
      versiya: Number(q.versiya), obyekt_id: son(q.obyekt_id), obyekt_nom: matn(q.obyekt_nom), oyna_obyekt_id: son(q.oyna_obyekt_id),
    },
    versiyalar: versiyalar as Versiya[],
  };
});

export const hisobOl = (kid: number, id: number) => oqi<Hisob>('sub_qamrov_hisob', kid, { qamrov_id: id }, (d) =>
  (Array.isArray(d.qatorlar) && Array.isArray(d.razdellar) ? { qatorlar: d.qatorlar as HisobQator[], razdellar: d.razdellar as Hisob['razdellar'] } : null));

export const qamrovSaqla = (kid: number, p: { aloqaId: number; obyektId: number; usul: Usul; param: Param; qatorlar: KirQator[]; qqsFoiz: number; qamrovId?: number | null; shartnomaId?: number | null; izoh?: string; operationId: string }) =>
  yoz<{ id: number; versiya: number }>('sub_qamrov_saqla', kid, {
    aloqa_id: p.aloqaId, obyekt_id: p.obyektId, usul: p.usul, param: p.param, qatorlar: p.qatorlar, qqs_foiz: p.qqsFoiz, qamrov_id: p.qamrovId ?? null, izoh: p.izoh ?? null, shartnoma_id: p.shartnomaId ?? null, operation_id: p.operationId,
  }, (d) => (son(d.id) != null ? { id: Number(d.id), versiya: Number(d.versiya ?? 1) } : null));

export const qamrovYubor = (kid: number, id: number, operationId: string = yangiOperationId()) =>
  yoz<{ id: number }>('sub_qamrov_yubor', kid, { qamrov_id: id, operation_id: operationId }, (d) => (son(d.id) != null ? { id: Number(d.id) } : null));

export const qamrovBekor = (kid: number, id: number) => yoz<{ id: number }>('sub_qamrov_bekor', kid, { qamrov_id: id }, (d) => (son(d.id) != null ? { id: Number(d.id) } : null));

export const qamrovJavob = (kid: number, p: { id: number; versiya: number; javob: 'qabul' | 'qarshi' | 'rad'; param?: Param; narxlar?: Array<{ qator_id: number; narx: number }>; izoh?: string; operationId: string }) =>
  yoz<{ id: number; holat: Holat; oyna_obyekt_id: number | null }>('sub_qamrov_javob', kid, {
    qamrov_id: p.id, versiya: p.versiya, javob: p.javob, param: p.param ?? null, narxlar: p.narxlar ?? null, izoh: p.izoh || null, operation_id: p.operationId,
  }, (d) => (typeof d.holat === 'string' ? { id: Number(d.id), holat: d.holat as Holat, oyna_obyekt_id: son(d.oyna_obyekt_id) } : null));

export const f2Yubor = (kid: number, qamrovId: number, f2AktId: number, operationId: string, izoh?: string) =>
  yoz<{ sub_akt_id: number; holat: string }>('sub_f2_yubor', kid, { qamrov_id: qamrovId, f2_akt_id: f2AktId, izoh: izoh || null, operation_id: operationId },
    (d) => (son(d.sub_akt_id) != null ? { sub_akt_id: Number(d.sub_akt_id), holat: String(d.holat ?? '') } : null));

// ───── 20270302110000: qo'shimcha kelishuv, hisob-kitob, rekvizit ─────
export type HkAkt = { id: number; oy: string | null; raqam: string | null; holat: string; taqdim_id: number | null; jami_qqs_siz: number | null; jami_qqs_bilan: number | null; qaror_izoh: string | null; muddat: string | null; ushlanma?: Ushlanma | null; tolangan_aktga_qqs_bilan?: number | null;
  /** Shu aktdan ayirilgan avans va to'lanadigan summa (akt - ushlanma - avans). Noma'lum = null + sababi. */
  avans_zachet?: { foiz?: number | null; summa_qqs_bilan: number | null; sabab: string | null } | null; tolanadi_qqs_bilan?: number | null; tolanadi_sabab?: string | null;
  /** Foizni tuzatish aktlari (20270304140000): akt o'zi o'zgarmaydi, farq shu yerda. */
  tuzatishlar?: Tuzatish[] };
export type TuzatishHisobi = { ushlanma_foiz: number | null; ushlanma_qqs_siz: number | null; avans_foiz: number | null; avans_qqs_bilan: number | null; tolanadi_qqs_bilan: number | null };
export type Tuzatish = { id: number; raqam: number; kim_tomon: Tomon; holat: string; sabab: string; eski: TuzatishHisobi; yangi: TuzatishHisobi; yaratildi: string | null; qaror_izoh: string | null };
export type TuzatishKorish = { eski: TuzatishHisobi; yangi: TuzatishHisobi; zachet_toliq: number | null; ortiqcha_tolangan: number | null };
/** Kafolat ushlanmasi (QQS siz akt jamidan, shartnoma foizi) — serverda hisoblanadi, bu yerda faqat ko'rsatiladi. */
export type Ushlanma = { foiz: number | null; summa_qqs_siz: number | null; holat: string; qaytarish_sanasi: string | null; sana_sabab: string | null };
export type Shartlar = {
  retention_foiz: number | null; kafolat_oy: number | null; avans_zachet_foiz: number | null; retention_jami_qqs_siz: number | null; retention_nomalum_akt: number | null;
  qaytarish_sanasi: string | null; sana_sabab: string | null; avans_jami_qqs_bilan: number | null; avans_soni: number | null;
  zachet_jami_qqs_bilan?: number | null; avans_qoldiq_qqs_bilan?: number | null; avans_qoldiq_sabab?: string | null;
};
export type HisobKitob = { shartlar?: Shartlar | null; shartnoma?: { id: number; versiya: number } | null; tomon: Tomon; aktlar: HkAkt[]; tolangan: number | null; tolov_sabab: string | null; qk: { raqam: number; kim_tomon: Tomon } | null; bp_xarajat: number | null };
export type Rekvizit = { nom: string | null; inn: string | null; manzil: string | null; rahbar: string | null; telefon: string | null; bank: string | null; hisob_raqam: string | null; mfo: string | null };
export type Rekvizitlar = { bp: Rekvizit; sp: Rekvizit; shartnoma: { id: number; raqam: string | null; sana: string | null } | null };

const ushlanmaTozala = (x: unknown): Ushlanma | null => (obj(x) ? { foiz: son(x.foiz), summa_qqs_siz: son(x.summa_qqs_siz), holat: String(x.holat ?? 'nomalum'), qaytarish_sanasi: matn(x.qaytarish_sanasi), sana_sabab: matn(x.sana_sabab) } : null);
const shartlarTozala = (x: unknown): Shartlar | null => (obj(x) ? {
  retention_foiz: son(x.retention_foiz), kafolat_oy: son(x.kafolat_oy), avans_zachet_foiz: son(x.avans_zachet_foiz), retention_jami_qqs_siz: son(x.retention_jami_qqs_siz),
  retention_nomalum_akt: son(x.retention_nomalum_akt), qaytarish_sanasi: matn(x.qaytarish_sanasi), sana_sabab: matn(x.sana_sabab), avans_jami_qqs_bilan: son(x.avans_jami_qqs_bilan), avans_soni: son(x.avans_soni),
  zachet_jami_qqs_bilan: son(x.zachet_jami_qqs_bilan), avans_qoldiq_qqs_bilan: son(x.avans_qoldiq_qqs_bilan), avans_qoldiq_sabab: typeof x.avans_qoldiq_sabab === 'string' ? x.avans_qoldiq_sabab : null,
} : null);
/** Akt jami: serverda saqlangan (F-2 podvali) bo'lsa o'sha, aks holda qatorlardan hisob-yadroda (qator bo'yicha QQS, qarz yozuvi bilan bir xil). */
function aktJami(a: Xom): Pick<HkAkt, 'jami_qqs_siz' | 'jami_qqs_bilan'> {
  if (a.jami_qqs_bilan != null || !Array.isArray(a.qatorlar)) return { jami_qqs_siz: son(a.jami_qqs_siz), jami_qqs_bilan: son(a.jami_qqs_bilan) };
  const q = (a.qatorlar as Xom[]).filter(obj).map((x) => ({ summa: son(x.narx) == null || son(x.hajm) == null ? null : kopN(Number(x.hajm), Number(x.narx), 10), qqs: son(x.qqs) }));
  return {
    jami_qqs_siz: son(a.jami_qqs_siz) ?? yigindi2Qatiy(q.map((x) => x.summa)),
    jami_qqs_bilan: yigindi2Qatiy(q.map((x) => (x.summa == null || x.qqs == null ? null : qqsOshir2(x.summa, x.qqs)))),
  };
}
const tomonQiymat = (x: unknown): Tomon => (x === 'bp' ? 'bp' : 'sp');
const thTozala = (x: unknown): TuzatishHisobi => { const h = obj(x) ? x : {}; return { ushlanma_foiz: son(h.ushlanma_foiz), ushlanma_qqs_siz: son(h.ushlanma_qqs_siz), avans_foiz: son(h.avans_foiz), avans_qqs_bilan: son(h.avans_qqs_bilan), tolanadi_qqs_bilan: son(h.tolanadi_qqs_bilan) }; };
const tuzatishTozala = (z: Xom): Tuzatish => ({ id: Number(z.id), raqam: Number(z.raqam), kim_tomon: tomonQiymat(z.kim_tomon), holat: String(z.holat ?? ''), sabab: matn(z.sabab) ?? '', eski: thTozala(z.eski), yangi: thTozala(z.yangi), yaratildi: matn(z.yaratildi), qaror_izoh: matn(z.qaror_izoh) });
export const hisobKitobOl = (kid: number, id: number) => oqi<HisobKitob>('sub_qamrov_jarayon', kid, { qamrov_id: id }, (d) => {
  if (!Array.isArray(d.aktlar) || (d.tomon !== 'bp' && d.tomon !== 'sp')) return null;
  const tomon = tomonQiymat(d.tomon);
  return {
    tomon,
    aktlar: (d.aktlar as Xom[]).filter(obj).map((a) => ({
      id: Number(a.id), oy: matn(a.oy), raqam: matn(a.raqam), holat: String(a.holat ?? ''), taqdim_id: son(a.taqdim_id),
      ...aktJami(a), qaror_izoh: matn(a.qaror_izoh), muddat: matn(a.muddat),
      ushlanma: ushlanmaTozala(a.ushlanma), tolangan_aktga_qqs_bilan: son(a.tolangan_aktga_qqs_bilan),
      avans_zachet: obj(a.avans_zachet) ? { foiz: son(a.avans_zachet.foiz), summa_qqs_bilan: son(a.avans_zachet.summa_qqs_bilan), sabab: matn(a.avans_zachet.sabab) } : null,
      tolanadi_qqs_bilan: son(a.tolanadi_qqs_bilan), tolanadi_sabab: matn(a.tolanadi_sabab),
      tuzatishlar: Array.isArray(a.tuzatishlar) ? (a.tuzatishlar as Xom[]).filter(obj).map(tuzatishTozala) : [],
    })),
    tolangan: son(d.tolangan), tolov_sabab: matn(d.tolov_sabab), shartlar: shartlarTozala(d.shartlar),
    shartnoma: tomon === 'bp' && obj(d.shartnoma) && son(d.shartnoma.id) != null && son(d.shartnoma.versiya) != null ? { id: Number(d.shartnoma.id), versiya: Number(d.shartnoma.versiya) } : null,
    qk: obj(d.qk) ? { raqam: Number(d.qk.raqam), kim_tomon: tomonQiymat(d.qk.kim_tomon) } : null,
    // Subpudratchi ko'rinishida bosh pudratchining xarajati javobda bo'lsa ham ekranga o'tmaydi.
    bp_xarajat: tomon === 'bp' ? son(d.bp_xarajat) : null,
  };
});

function rekvizitTozala(x: Xom): Rekvizit {
  return { nom: matn(x.nom), inn: matn(x.inn), manzil: matn(x.manzil), rahbar: matn(x.rahbar), telefon: matn(x.telefon), bank: matn(x.bank), hisob_raqam: matn(x.hisob_raqam), mfo: matn(x.mfo) };
}
export const rekvizitOl = (kid: number, id: number) => oqi<Rekvizitlar>('sub_qamrov_rekvizit', kid, { qamrov_id: id }, (d) => (obj(d.bp) && obj(d.sp) ? {
  bp: rekvizitTozala(d.bp), sp: rekvizitTozala(d.sp),
  shartnoma: obj(d.shartnoma) && son(d.shartnoma.id) != null ? { id: Number(d.shartnoma.id), raqam: matn(d.shartnoma.raqam), sana: matn(d.shartnoma.sana) } : null,
} : null));

const idJavob = (d: Xom) => (son(d.id) != null ? { id: Number(d.id) } : null);
export const qkYubor = (kid: number, p: { id: number; versiya: number; qatorlar: KirQator[]; param?: Param; izoh?: string; operationId: string }) =>
  yoz<{ id: number; raqam: number }>('sub_qamrov_qk_yubor', kid, { qamrov_id: p.id, versiya: p.versiya, qatorlar: p.qatorlar, param: p.param ?? null, izoh: p.izoh || null, operation_id: p.operationId },
    (d) => (son(d.id) != null && son(d.raqam) != null ? { id: Number(d.id), raqam: Number(d.raqam) } : null));
export const qkJavob = (kid: number, p: { id: number; raqam: number; javob: 'qabul' | 'rad' | 'bekor'; izoh?: string }) =>
  yoz<{ id: number; holat: string }>('sub_qamrov_qk_javob', kid, { qamrov_id: p.id, raqam: p.raqam, javob: p.javob, izoh: p.izoh || null },
    (d) => (son(d.id) != null && typeof d.holat === 'string' ? { id: Number(d.id), holat: d.holat } : null));
export const muddatSaqla = (kid: number, subAktId: number, muddat: string | null) => yoz<{ id: number }>('sub_qamrov_muddat', kid, { sub_akt_id: subAktId, muddat }, idJavob);
export const xarajatSaqla = (kid: number, qamrovId: number, summa: number | null) => yoz<{ id: number }>('sub_qamrov_xarajat', kid, { qamrov_id: qamrovId, summa }, idJavob);
export const shartnomaBogla = (kid: number, qamrovId: number, shartnomaId: number) => yoz<{ id: number }>('sub_qamrov_shartnoma', kid, { qamrov_id: qamrovId, shartnoma_id: shartnomaId }, idJavob);

/** Shartnoma foizlari: faqat o'zgargan maydonlar; null = yozilmagan. */
export type FoizParam = Partial<Record<'retention_foiz' | 'avans_zachet_foiz' | 'kafolat_oy', number | null>>;
export const foizSaqla = (kid: number, p: { shartnomaId: number; versiya: number; param: FoizParam; operationId: string }) =>
  yoz<{ id: number }>('sub_qamrov_foiz', kid, { shartnoma_id: p.shartnomaId, versiya: p.versiya, param: p.param, operation_id: p.operationId }, idJavob);

/** Aktdagi xato foizni tuzatish: avval hisob (yozilmaydi), keyin ikkinchi firmaga yuborish. null = bu foiz tuzatilmaydi. */
export type TuzatishYuki = { subAktId: number; ushlanmaFoiz: number | null; avansFoiz: number | null };
const tuzatishTana = (p: TuzatishYuki) => ({ sub_akt_id: p.subAktId, ushlanma_foiz: p.ushlanmaFoiz, avans_foiz: p.avansFoiz });
export const tuzatishHisobla = (kid: number, p: TuzatishYuki) => yoz<TuzatishKorish>('sub_tuzatish_yubor', kid, { ...tuzatishTana(p), quruq: true },
  (d) => (obj(d.eski) && obj(d.yangi) ? { eski: thTozala(d.eski), yangi: thTozala(d.yangi), zachet_toliq: son(d.zachet_toliq), ortiqcha_tolangan: son(d.ortiqcha_tolangan) } : null));
export const tuzatishYubor = (kid: number, p: TuzatishYuki & { sabab: string; operationId: string }) => yoz<{ id: number }>('sub_tuzatish_yubor', kid, { ...tuzatishTana(p), quruq: false, sabab: p.sabab, operation_id: p.operationId }, idJavob);
export const tuzatishJavob = (kid: number, p: { id: number; javob: 'qabul' | 'rad' | 'bekor'; izoh?: string }) => yoz<{ id: number }>('sub_tuzatish_javob', kid, { tuzatish_id: p.id, javob: p.javob, izoh: p.izoh || null }, idJavob);

export { yangiOperationId };
