/**
 * laboratoriya.ts — LABORATORIYA tomoni shlyuzi: pudratchi sinov so'rovi ↔ laboratoriya protokoli (ekotizim V3).
 * /api/tomon va /api/hujjat-aylanish kabi: ixtiyoriy jadval/RPC nomi qabul qilinmaydi (faqat quyidagi ro'yxat), actor HAR DOIM sessiyadan,
 * a'zolik, rol va aloqa tekshiruvi BAZADA (RPC birinchi qatori). Kompaniyalararo ko'rinish faqat faol aloqa orqali.
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { funksiyaYoq, xatoJavobi } from './tomon';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };
type Yuk = Record<string, unknown>;

const OQISH: Record<string, string> = {
  turlar: 't2_lab_sinov_turlari_v1',
  royxat: 't2_lab_sorov_royxat_v1',
  tafsilot: 't2_lab_sorov_tafsilot_v1',
  aosr_holat: 't2_lab_sorov_aosr_holat_v1',
  /* Faol granti (lab_natija) bor uchinchi tomon (texnadzor, buyurtmachi): natijani faqat O'QIYDI. */
  natija_royxat: 't2_lab_natija_royxat_v1',
  natija_tafsilot: 't2_lab_natija_tafsilot_v1',
  /* Laboratoriya stoli (20270204000300): o'zi yuklagan protokollar, taklif etilgan obyektlar, АОСР bo'yicha sinov natijalari (pulsiz). */
  stol: 't2_lab_stol_v1',
  obyektlar: 't2_lab_obyektlar_v1',
  aosr_lab: 't2_aosr_lab_v1',
  /* Talab jadvali va namuna seriyalari (20270301100000). */
  ish: 't2_lab_ish_v1',
  /* Namunasi yozilmagan beton faktlari (20270302130000): hajmsiz, pulsiz. */
  beton_fakt: 't2_lab_beton_fakt_v1',
  /* O'z laboratoriyasi va protokol -> АОСР ilovasi (20270303203000). */
  oz_obyektlar: 't2_lab_oz_obyektlar_v1',
  aosr_ilova: 't2_lab_aosr_ilova_v1',
};
const YOZISH: Record<string, string> = {
  sorov_yarat: 't2_lab_sorov_yarat_v1',
  natija: 't2_lab_sorov_natija_v1',
  protokol_yukla: 't2_lab_protokol_yukla_v1',
  protokol_qayta_yubor: 't2_lab_protokol_qayta_yubor_v1',
  sozlama_saqla: 't2_lab_sozlama_saqla_v1',
  namuna_yoz: 't2_lab_namuna_yoz_v1',
  namuna_amal: 't2_lab_namuna_amal_v1',
  namuna_ol: 't2_lab_namuna_ol_v1',
  oz_protokol: 't2_lab_oz_protokol_v1',
  aosr_ilova_yoz: 't2_lab_aosr_ilova_yoz_v1',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const ixtSon = (v: unknown) => (sonmi(v) ? Number(v) : null);
/**
 * Pudratchining obyekti (tashqi laboratoriya). Umumiy darvoza `obyekt_id` ni faqat aktorning O'Z kompaniyasi obyekti deb biladi va begonasini 403 qiladi,
 * shuning uchun hamkor obyekti alohida nom bilan keladi. Ruxsatni baza beradi: faol aloqa va shu obyektga berilgan grant yoki yuborilgan so'rov.
 */
const obyekti = (h: unknown, oz: unknown): number | null => ixtSon(h) ?? ixtSon(oz);
const matn = (v: unknown, n: number) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, n));
const opId = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : crypto.randomUUID());
const KALIT = /^[a-z][a-z0-9_]{1,40}$/;
const SANA = /^\d{4}-\d{2}-\d{2}$/;

/** Natija maydonlari: faqat sodda qiymatlar (matn/son), ko'pi bilan 40 ta; to'liq tekshiruv bazada (katalog bo'yicha). */
export function maydonTozala(v: unknown): Yuk | string {
  if (v == null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) return 'maydon: obyekt kerak';
  const out: Yuk = {};
  const e = Object.entries(v as Yuk);
  if (e.length > 40) return 'maydon: ko‘pi bilan 40 ta';
  for (const [k, x] of e) {
    if (!KALIT.test(k)) return 'maydon kaliti noto‘g‘ri';
    if (x == null || x === '') continue;
    if (typeof x !== 'string' && typeof x !== 'number') return 'maydon qiymati matn yoki son bo‘lishi kerak';
    out[k] = typeof x === 'string' ? x.trim().slice(0, 500) : x;
  }
  return out;
}

export function yozishYuki(amal: string, so: Yuk): Yuk | string {
  if (!sonmi(so.kompaniya_id)) return 'kompaniya_id kerak';
  const p_kompaniya_id = Number(so.kompaniya_id);
  switch (amal) {
    case 'sorov_yarat': {
      if (!sonmi(so.aloqa_id)) return 'aloqa_id kerak';
      const asl = ixtSon(so.asl_sorov_id);
      if (!asl && !KALIT.test(String(so.sinov_turi ?? ''))) return 'sinov_turi kerak';
      const muddat = so.muddat == null || so.muddat === '' ? null : String(so.muddat);
      if (muddat != null && !SANA.test(muddat)) return 'muddat YYYY-MM-DD bo‘lishi kerak';
      const ns = so.namuna_soni == null || so.namuna_soni === '' ? null : Number(so.namuna_soni);
      if (ns != null && (!Number.isInteger(ns) || ns < 1 || ns > 1000)) return 'namuna_soni 1–1000';
      return { p_kompaniya_id, p_aloqa_id: Number(so.aloqa_id), p_sinov_turi: so.sinov_turi ? String(so.sinov_turi) : null, p_obyekt_id: ixtSon(so.obyekt_id), p_aosr_id: ixtSon(so.aosr_id),
               p_qator_id: ixtSon(so.qator_id), p_konstruksiya: matn(so.konstruksiya, 300), p_joy: matn(so.joy, 300), p_namuna_soni: ns, p_muddat: muddat, p_izoh: matn(so.izoh, 1500),
               p_majburiy: so.majburiy === false ? false : true, p_asl_sorov_id: asl, p_operation_id: opId(so.operation_id) };
    }
    case 'natija': {
      if (!sonmi(so.murojaat_id) || !sonmi(so.versiya)) return 'murojaat_id va versiya kerak';
      if (!['mos', 'mos_emas', 'nomalum'].includes(String(so.natija))) return 'natija: mos | mos_emas | nomalum';
      const idlar = Array.isArray(so.document_ids) ? (so.document_ids as unknown[]) : [];
      if (idlar.length > 10 || !idlar.every(sonmi)) return 'document_ids: ko‘pi bilan 10 ta musbat son';
      const maydon = maydonTozala(so.maydon);
      if (typeof maydon === 'string') return maydon;
      for (const k of ['protokol_sana', 'invoys_sana', 'bartaraf_muddati']) { const x = so[k]; if (x != null && x !== '' && !SANA.test(String(x))) return `${k} YYYY-MM-DD bo‘lishi kerak`; }
      const summa = so.summa == null || so.summa === '' ? null : Number(String(so.summa).replace(/\s/g, '').replace(',', '.'));
      if (summa != null && !Number.isFinite(summa)) return 'summa son bo‘lishi kerak';
      return { p_kompaniya_id, p_murojaat_id: Number(so.murojaat_id), p_kutilgan_versiya: Number(so.versiya), p_document_ids: idlar.map(Number),
               p_malumot: { natija: String(so.natija), protokol_raqam: matn(so.protokol_raqam, 100), protokol_sana: matn(so.protokol_sana, 10), xulosa: matn(so.xulosa, 2000), maydon,
                            summa, invoys_raqam: matn(so.invoys_raqam, 100), invoys_sana: matn(so.invoys_sana, 10), bartaraf_muddati: matn(so.bartaraf_muddati, 10) } };
    }
    case 'protokol_yukla': {
      const ob = obyekti(so.hamkor_obyekt_id, so.obyekt_id);
      if (!sonmi(so.aloqa_id) || ob == null) return 'aloqa_id va obyekt_id kerak';
      if (!['mos', 'mos_emas', 'nomalum'].includes(String(so.natija))) return 'natija: mos | mos_emas | nomalum';
      const asl = ixtSon(so.asl_sorov_id);
      if (!asl && !KALIT.test(String(so.sinov_turi ?? ''))) return 'sinov_turi kerak';
      const idlar = Array.isArray(so.document_ids) ? (so.document_ids as unknown[]) : [];
      if (idlar.length < 1 || idlar.length > 10 || !idlar.every(sonmi)) return 'document_ids: 1–10 ta musbat son (protokol fayli)';
      const maydon = maydonTozala(so.maydon);
      if (typeof maydon === 'string') return maydon;
      for (const k of ['protokol_sana']) { const x = so[k]; if (x != null && x !== '' && !SANA.test(String(x))) return `${k} YYYY-MM-DD bo‘lishi kerak`; }
      const bm = so.bartaraf_muddati; if (bm != null && bm !== '' && !SANA.test(String(bm))) return 'bartaraf_muddati YYYY-MM-DD bo‘lishi kerak';
      const ns = so.namuna_soni == null || so.namuna_soni === '' ? null : Number(so.namuna_soni);
      if (ns != null && (!Number.isInteger(ns) || ns < 1 || ns > 1000)) return 'namuna_soni 1–1000';
      /* Pul (summa/invoys) bu yo'ldan qabul qilinmaydi: faqat metadata. */
      return { p_kompaniya_id, p_aloqa_id: Number(so.aloqa_id), p_obyekt_id: ob, p_sinov_turi: so.sinov_turi ? String(so.sinov_turi) : null, p_aosr_id: ixtSon(so.aosr_id), p_qator_id: ixtSon(so.hamkor_qator_id) ?? ixtSon(so.qator_id),
               p_namuna: matn(so.namuna, 300), p_natija: String(so.natija),
               p_malumot: { protokol_raqam: matn(so.protokol_raqam, 100), protokol_sana: matn(so.protokol_sana, 10), xulosa: matn(so.xulosa, 2000), maydon, bartaraf_muddati: matn(bm, 10), namuna_soni: ns },
               p_document_ids: idlar.map(Number), p_asl_sorov_id: asl, p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    }
    case 'protokol_qayta_yubor':
      if (!sonmi(so.murojaat_id)) return 'murojaat_id kerak';
      return { p_kompaniya_id, p_murojaat_id: Number(so.murojaat_id), p_izoh: matn(so.izoh, 1000), p_operation_id: opId(so.operation_id) };
    case 'sozlama_saqla': {
      const j = so.klass_talab;
      if (!j || typeof j !== 'object' || Array.isArray(j)) return 'klass_talab: obyekt kerak';
      if (Object.keys(j as Yuk).length > 90) return 'klass_talab: ko‘pi bilan 90 ta';
      const v = Number(so.versiya ?? 0);
      if (!Number.isInteger(v) || v < 0) return 'versiya noto‘g‘ri';
      return { p_kompaniya_id, p_klass_talab: j, p_standart: matn(so.standart, 200), p_kutilgan_versiya: v };
    }
    case 'namuna_yoz': {
      if (so.oraliq_namuna_id != null) {
        const kun = Number(so.oraliq_kun);
        const kublar = Array.isArray(so.kublar) ? so.kublar.slice(0, 3).map((x) => matn(x, 20)) : [];
        if (!sonmi(so.oraliq_namuna_id) || !Number.isInteger(kun) || kun < 1 || kun > 27 || !kublar.some(Boolean) || !SANA.test(String(so.sana ?? ''))) return 'oraliq natija: namuna, kun (1–27), kub va sana kerak';
        return { p_kompaniya_id, p_operation_id: opId(so.operation_id), p_malumot: { oraliq_namuna_id: Number(so.oraliq_namuna_id), oraliq_kun: kun, oraliq: { kublar, sana: String(so.sana) } } };
      }
      if (!matn(so.konstruksiya, 300)) return 'konstruksiya kerak';
      if (!SANA.test(String(so.quyish_sana ?? ''))) return 'quyish_sana YYYY-MM-DD bo‘lishi kerak';
      const soni = Number(so.kub_soni ?? 3);
      if (!Number.isInteger(soni) || soni < 1 || soni > 100) return 'kub_soni 1–100';
      return { p_kompaniya_id, p_operation_id: opId(so.operation_id), p_malumot: { aloqa_id: ixtSon(so.aloqa_id), obyekt_id: obyekti(so.hamkor_obyekt_id, so.obyekt_id), obyekt_nom: matn(so.obyekt_nom, 300),
        konstruksiya: matn(so.konstruksiya, 300), klass: matn(so.klass, 20), quyish_sana: String(so.quyish_sana), kub_soni: soni, izoh: matn(so.izoh, 500) } };
    }
    case 'namuna_amal': {
      if (!sonmi(so.namuna_id)) return 'namuna_id kerak';
      const a = String(so.namuna_amal);
      if (a !== 'bog' && a !== 'bekor') return 'namuna_amal: bog | bekor';
      const kun = ixtSon(so.kun);
      if (a === 'bog' && (!(kun === 7 || kun === 28) || !sonmi(so.murojaat_id))) return 'bog uchun kun (7|28) va murojaat_id kerak';
      return { p_kompaniya_id, p_namuna_id: Number(so.namuna_id), p_amal: a, p_kun: kun, p_murojaat_id: ixtSon(so.murojaat_id) };
    }
    case 'namuna_ol': {
      if (!matn(so.konstruksiya, 300)) return 'konstruksiya kerak';
      if (!SANA.test(String(so.quyish_sana ?? ''))) return 'quyish_sana YYYY-MM-DD bo‘lishi kerak';
      const soni = Number(so.kub_soni ?? 3);
      if (!Number.isInteger(soni) || soni < 1 || soni > 100) return 'kub_soni 1–100';
      const ob = obyekti(so.hamkor_obyekt_id, so.obyekt_id);
      if (ob == null && !sonmi(so.sorov_id)) return 'obyekt_id, hamkor_obyekt_id yoki sorov_id kerak';
      if (typeof so.operation_id !== 'string' || !UUID.test(so.operation_id)) return 'operation_id (UUID) kerak';
      return { p_kompaniya_id, p_operation_id: so.operation_id, p_malumot: { aloqa_id: ixtSon(so.aloqa_id), obyekt_id: ob, sorov_id: ixtSon(so.sorov_id), qator_id: ixtSon(so.hamkor_qator_id) ?? ixtSon(so.qator_id),
        konstruksiya: matn(so.konstruksiya, 300), klass: matn(so.klass, 20), quyish_sana: String(so.quyish_sana), kub_soni: soni, izoh: matn(so.izoh, 500) } };
    }
    case 'oz_protokol': {
      if (!sonmi(so.obyekt_id)) return 'obyekt_id kerak';
      if (!['mos', 'mos_emas'].includes(String(so.natija))) return 'natija: mos | mos_emas';
      if (!KALIT.test(String(so.sinov_turi ?? ''))) return 'sinov_turi kerak';
      if (typeof so.operation_id !== 'string' || !UUID.test(so.operation_id)) return 'operation_id (UUID) kerak';
      const idlar = Array.isArray(so.document_ids) ? (so.document_ids as unknown[]) : [];
      if (idlar.length < 1 || idlar.length > 10 || !idlar.every(sonmi)) return 'document_ids: 1–10 ta musbat son (protokol fayli)';
      const maydon = maydonTozala(so.maydon);
      if (typeof maydon === 'string') return maydon;
      if (!SANA.test(String(so.protokol_sana ?? ''))) return 'protokol_sana YYYY-MM-DD bo‘lishi kerak';
      const kun = ixtSon(so.kun);
      if (so.namuna_id != null && (!sonmi(so.namuna_id) || !(kun === 7 || kun === 28))) return 'namuna_id va kun (7|28) kerak';
      /* Pul maydoni bu yo'lda yo'q. */
      return { p_kompaniya_id, p_obyekt_id: Number(so.obyekt_id), p_sinov_turi: String(so.sinov_turi), p_namuna_id: ixtSon(so.namuna_id), p_kun: kun, p_qator_id: ixtSon(so.qator_id), p_aosr_id: ixtSon(so.aosr_id),
        p_malumot: { natija: String(so.natija), protokol_raqam: matn(so.protokol_raqam, 100), protokol_sana: String(so.protokol_sana), xulosa: matn(so.xulosa, 1000), konstruksiya: matn(so.konstruksiya, 300), maydon },
        p_document_ids: idlar.map(Number), p_operation_id: so.operation_id };
    }
    case 'aosr_ilova_yoz': {
      const a = String(so.ilova_amal);
      if (!sonmi(so.protokol_id) || !sonmi(so.aosr_id) || (a !== 'ula' && a !== 'uz')) return 'protokol_id, aosr_id va ilova_amal (ula | uz) kerak';
      return { p_kompaniya_id, p_protokol_id: Number(so.protokol_id), p_aosr_id: Number(so.aosr_id), p_amal: a, p_operation_id: opId(so.operation_id) };
    }
    default: return 'Amal ochiq emas';
  }
}

export function oqishYuki(bolim: string, q: URLSearchParams): Yuk | string {
  const k = q.get('kompaniya_id');
  if (!sonmi(k)) return 'kompaniya_id kerak';
  const p_kompaniya_id = Number(k);
  switch (bolim) {
    case 'turlar': return { p_kompaniya_id };
    case 'ish': return { p_kompaniya_id };
    case 'beton_fakt': return { p_kompaniya_id };
    case 'oz_obyektlar': return { p_kompaniya_id };
    case 'aosr_ilova': return sonmi(q.get('obyekt_id')) ? { p_kompaniya_id, p_obyekt_id: Number(q.get('obyekt_id')) } : 'obyekt_id kerak';
    case 'royxat': {
      const y = q.get('yonalish'), h = q.get('holat');
      return { p_kompaniya_id, p_yonalish: y === 'kelgan' ? 'kelgan' : 'yuborilgan', p_holat: h && /^[a-z_]{3,20}$/.test(h) ? h : null, p_obyekt_id: obyekti(q.get('hamkor_obyekt_id'), q.get('obyekt_id')),
               p_aosr_id: ixtSon(q.get('aosr_id')), p_limit: ixtSon(q.get('limit')) ?? 100 };
    }
    case 'tafsilot': return sonmi(q.get('murojaat_id')) ? { p_kompaniya_id, p_murojaat_id: Number(q.get('murojaat_id')) } : 'murojaat_id kerak';
    case 'natija_royxat': return { p_kompaniya_id, p_obyekt_id: ixtSon(q.get('obyekt_id')), p_limit: ixtSon(q.get('limit')) ?? 100 };
    case 'natija_tafsilot': return sonmi(q.get('murojaat_id')) ? { p_kompaniya_id, p_murojaat_id: Number(q.get('murojaat_id')) } : 'murojaat_id kerak';
    case 'stol': {
      const f = q.get('filtr') || 'hammasi';
      if (!['hammasi', 'kutayotgan', 'tuzatish', 'nomos', 'kutilmoqda'].includes(f)) return 'filtr: hammasi | kutayotgan | tuzatish | nomos | kutilmoqda';
      return { p_kompaniya_id, p_filtr: f, p_obyekt_id: obyekti(q.get('hamkor_obyekt_id'), q.get('obyekt_id')), p_limit: ixtSon(q.get('limit')) ?? 100 };
    }
    case 'obyektlar': return { p_kompaniya_id };
    case 'aosr_lab': return sonmi(q.get('aosr_id')) ? { p_kompaniya_id, p_aosr_id: Number(q.get('aosr_id')) } : 'aosr_id kerak';
    case 'aosr_holat': return sonmi(q.get('obyekt_id')) ? { p_kompaniya_id, p_obyekt_id: Number(q.get('obyekt_id')) } : 'obyekt_id kerak';
    default: return 'Bo‘lim ochiq emas';
  }
}

const JAVOB = { headers: { 'Cache-Control': 'no-store' } };

async function rpc(env: Env, nom: string, yuk: Yuk): Promise<Response> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL!) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY!, Authorization: 'Bearer ' + env.SUPABASE_KEY!, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  });
  const text = await r.text();
  if (!r.ok && funksiyaYoq(text)) return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Bu imkoniyat server yangilangandan keyin ishlaydi' }, JAVOB);
  if (!r.ok) { const e = xatoJavobi(text); return Response.json(e.body, { status: e.status, ...JAVOB }); }
  let d: unknown = null;
  try { d = JSON.parse(text); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502, ...JAVOB }); }
  if (d && typeof d === 'object' && !Array.isArray(d) && typeof (d as { ok?: unknown }).ok === 'boolean') return Response.json(d, JAVOB);
  return Response.json({ ok: true, natija: d }, JAVOB);
}

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  if (!Number.isSafeInteger(sess.foydalanuvchi_id) || (sess.foydalanuvchi_id as number) <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  return sess.foydalanuvchi_id as number;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const u = new URL(ctx.request.url);
  const bolim = u.searchParams.get('bolim') || '';
  const nom = OQISH[bolim];
  if (!nom) return Response.json({ ok: false, error: 'Bo‘lim ochiq emas' }, { status: 400 });
  const yuk = oqishYuki(bolim, u.searchParams);
  if (typeof yuk === 'string') return Response.json({ ok: false, error: yuk }, { status: 400 });
  return rpc(ctx.env, nom, { p_actor_id: a, ...yuk });
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Yuk = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri so‘rov' }, { status: 400 }); }
  const amal = String(so.amal || '');
  const nom = YOZISH[amal];
  if (!nom) return Response.json({ ok: false, error: 'Amal ochiq emas' }, { status: 400 });
  const yuk = yozishYuki(amal, so);
  if (typeof yuk === 'string') return Response.json({ ok: false, error: yuk }, { status: 400 });
  return rpc(ctx.env, nom, { p_actor_id: a, ...yuk });
};
