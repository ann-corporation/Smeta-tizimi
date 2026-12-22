/**
 * ISH OQIMLARI — egasi (PTO) kundalik ishini chatdan bajarishi uchun yuqori darajali toollar.
 * Har yozish: mavjud SECURITY DEFINER RPC orqali (narx_tuzat — t2_qator to'g'ridan, app bilan bir xil formula),
 * obyekt bo'yicha alohida tranzaksiya → avtomatik snapshot → amal → bazadagi audit → COMMIT.
 * `dry_run` STANDART TRUE: hamma tekshiruv (server RPC ham) ishlaydi, so'ng ROLLBACK. Javob ixcham (token tejash).
 * Pul: QQS siz; ustamasiz / ustamali (ИТОГО-4) / QQS bilan — t2_obyekt_nakrutka kf_* bo'yicha. null — noma'lum (0 emas).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { podvalTekshir, standartPodval, type Podval } from '../frontend';
import { farqQur, obyektBormi, smetaSummaServer } from '../malumot';
import { xatoMatni } from '../maxfiy';
import { sababTekshir, type Muhit } from '../muhit';
import {
  blSumma, f2Qator, f2HujjatManba, f2QoralamaYuki, faktNolYuki, Kesim, kfUch, lifecycleYol, LIFECYCLE, narxNusxa, PODVAL_KODLAR, podvalFoizQoy,
  qoralamaTahrirYuki, qoshimchaTaxmin, SABAB_KODLAR, stornomi, uuidHosila, xatoIzoh, y2, yukJami, type F2YukQator, type Kf, type MavjudAktQator, type MumkinQator,
  type PodvalQatorX, type Uch,
} from '../ish-oqimi';
import { obyektIdS, tool } from '../tool';
import { rpcChaqir } from './yozish';
import { transportOgoh } from '../transport-ogoh';

// ───────────────────────────── umumiy ─────────────────────────────

export const dryRunT = z.boolean().optional().describe('STANDART true — to\'liq preview (server RPC tekshiruvlari bilan) + ROLLBACK; false — haqiqiy yozish (snapshot + audit).');
export const quruq = (v: boolean | undefined) => v !== false;
export const oyS = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).describe('YYYY-MM');
export const sanaS = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('YYYY-MM-DD');
export const opS = z.string().uuid().optional().describe('idempotentlik kaliti (takroriy chaqiruv — o\'sha natija); berilmasa yangi UUID');
export const korsatS = z.number().int().min(0).max(500).optional().describe('javobdagi namuna qatorlar soni (standart 10)');
export const obyektlarS = z.array(z.number().int().positive()).min(1).max(200);
export const KAT = ['ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'М/К', 'КАБ', 'БЕЗСКЛАД'] as const;
export const qisqa = (s: unknown, n = 70) => { const t = s == null ? '' : String(s); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** RPC chaqirib, {ok:false} yoki exception'ni o'qiladigan xatoga aylantiradi. */
export async function rpcOk(m: Mijoz, nom: string, args: Record<string, unknown>, aktor: number): Promise<Record<string, unknown>> {
  let r: unknown;
  try { r = (await rpcChaqir(m, nom, args, () => aktor)).natija; } catch (e) { throw new Error(`${nom}: ${xatoIzoh(xatoMatni(e))}`); }
  const o = r && typeof r === 'object' && !Array.isArray(r) ? r as Record<string, unknown> : { natija: r };
  if (o.ok === false) throw new Error(`${nom}: ${xatoIzoh(o)}`);
  return o;
}

export async function jadvalBor(m: Mijoz, nom: string): Promise<boolean> {
  return !!(await m.query<{ bor: boolean }>('select to_regclass($1) is not null as bor', [nom])).rows[0]?.bor;
}

/** Aktor shu kompaniya a'zosimi (tenant chegarasi; server funksiyasi rad etsa — exception). */
export async function azoTekshir(m: Mijoz, kompaniyaId: number, aktor: number): Promise<void> {
  try { await m.query('select public.t2_actor_kompaniya_azo_tekshir($1::bigint, $2::bigint)', [kompaniyaId, aktor]); } catch (e) { throw new Error(`aktor #${aktor} kompaniya #${kompaniyaId} a'zosi emas: ${xatoMatni(e)}`); }
}

/** Aktor kompaniyada kerakli capability ruxsatlaridan biriga egami (`t2_permission_allowed_v2`; tranzaksiyani abort qilmaydi). */
export async function ruxsatTekshir(m: Mijoz, kompaniyaId: number, aktor: number, permissions: string | readonly string[]): Promise<void> {
  const kerak = Array.isArray(permissions) ? permissions : [permissions];
  for (const p of kerak) {
    const ok = (await m.query<{ ok: boolean }>('select public.t2_permission_allowed_v2($1::bigint, $2::bigint, $3::text) as ok', [kompaniyaId, aktor, p])).rows[0]?.ok;
    if (ok === true) return;
  }
  throw new Error(`RUXSAT_YOQ: ${kerak.join(' | ')} talab qilinadi.`);
}

/** Aktor faol platforma superadminimi (`t2_platforma_superadmin`). */
export async function superadminTekshir(m: Mijoz, aktor: number): Promise<void> {
  const ok = (await m.query<{ ok: boolean }>('select public.t2_platforma_superadmin($1::bigint) as ok', [aktor])).rows[0]?.ok;
  if (ok !== true) throw new Error('RUXSAT_YOQ: bu amal faqat platforma superadmini uchun.');
}

export type NkRow = Kf & { pryamye: number | null; itogo4: number | null; nds: number | null; vsego: number | null; nk_manba: string | null; nakrutka_podval_id: number | null; koeffitsientlar: Record<string, unknown> | null };
export async function nkOl(m: Mijoz, obyektId: number): Promise<NkRow | null> {
  const r = await m.query<NkRow>(`select kf_chel, kf_mash, kf_mat, kf_ob, kf_mk, kf_kab, kf_bezsklad, pryamye, itogo4, nds, vsego, nk_manba, nakrutka_podval_id, koeffitsientlar
                                    from public.t2_obyekt_nakrutka where obyekt_id = $1 limit 1`, [obyektId]);
  return r.rows[0] ?? null;
}
const ndsFoiz = (nk: NkRow | null) => { const v = nk?.koeffitsientlar?.['НДС']; return v == null || v === '' ? null : Number(v); };
const kfQism = (nk: NkRow | null) => nk ? { ЧЕЛ: nk.kf_chel, МАШ: nk.kf_mash, МАТ: nk.kf_mat, ОБ: nk.kf_ob, 'М/К': nk.kf_mk, КАБ: nk.kf_kab, БЕЗСКЛАД: nk.kf_bezsklad } : null;
export const uch = (k: Kesim, nk: NkRow | null): Uch => kfUch(k, nk, ndsFoiz(nk));

/** Ko'p obyekt: har biri alohida tranzaksiya; biri yiqilsa qolganlari davom etadi. */
export async function harBiri<T>(idlar: readonly number[], fn: (id: number) => Promise<{ snapshot_id: number | null; audit_baza: boolean; ogohlantirishlar: string[]; natija: T }>) {
  const out: Array<Record<string, unknown>> = [];
  for (const id of idlar) {
    try {
      const r = await fn(id);
      out.push({ obyekt_id: id, ...(r.snapshot_id != null ? { snapshot_id: r.snapshot_id } : {}), ...(r.audit_baza ? { audit: true } : {}), ...(r.ogohlantirishlar.length ? { ogoh: r.ogohlantirishlar } : {}), ...(r.natija as object) });
    } catch (e) {
      out.push({ obyekt_id: id, xato: xatoIzoh(xatoMatni(e)) });
    }
  }
  return out;
}

export const javob = (dry: boolean, natijalar: Array<Record<string, unknown>>, qoshimcha: Record<string, unknown> = {}) => ({
  dry_run: dry, ...(dry ? { izoh: 'dry_run: server tekshiruvlari o\'tdi/yiqildi, hammasi ROLLBACK — bazaga yozilmadi. Yozish uchun dry_run:false.' } : {}),
  ...qoshimcha, obyektlar: natijalar,
  ...(natijalar.length > 1 ? { xulosa: { jami: natijalar.length, xato: natijalar.filter((x) => x.xato).length } } : {}),
});

const MUMKIN_SQL = (baj: boolean, zamena = false) => `
  select q.id as qator_id, q.ota_id, q.tur, q.kod, q.nom, q.birlik, q.kat, h.f2_mumkin_hajm as mumkin, h.smeta_narx
    from public.t2_qator q join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = $1
   where q.obyekt_id = $1 and coalesce(q.versiya_holat, 'faol') = 'faol' and q.tur in ('bl','rs','mat','ob')
     and abs(h.f2_mumkin_hajm) > 0.000001 and ($2::bigint[] is null or q.id = any($2::bigint[]))
     ${baj ? "and not exists (select 1 from public.t2_qator_bajarilmadi b where b.qator_id = q.id and b.holat = 'faol')" : ''}
     ${zamena ? 'and not (h.f2_mumkin_hajm > 0 and public.t2_zamena_yopilgan_v1(q.id))' : ''}
   order by q.tartib nulls last, q.id`;

/**
 * «Ortiqcha F-2» (pereraschet MINUS): tasdiqlangan F-2 hajmi faktdan katta, smeta hajmi manfiy emas
 * (_t2_f2_mumkin_v1 bu farqni 0 ga kesadi). Hajm = max(fakt,0) − F2 (manfiy), narx = tasdiqlangan F-2 narxi (f2_summa / f2_hajm).
 * Tasdiqlangan F-2 ga tegilmaydi; ilgari minus qilingan qator (F2 = fakt) qayta tushmaydi.
 */
const ORTIQCHA_SQL = (baj: boolean) => `
  with recursive pastki as (
    select q.id from public.t2_qator q where $3::bigint is not null and q.id = $3::bigint and q.obyekt_id = $1
    union all
    select c.id from public.t2_qator c join pastki p on c.ota_id = p.id where c.obyekt_id = $1)
  select q.id as qator_id, q.ota_id, q.tur, q.kod, q.nom, q.birlik, q.kat,
         greatest(coalesce(h.fakt_hajm, 0), 0) - h.f2_hajm as ortiqcha,
         case when h.f2_summa is not null and abs(h.f2_hajm) > 0.000001 then h.f2_summa / h.f2_hajm end as f2_narx,
         h.smeta_narx
    from public.t2_qator q join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = $1
   where q.obyekt_id = $1 and coalesce(q.versiya_holat, 'faol') = 'faol' and q.tur in ('bl','rs','mat','ob')
     and coalesce(q.hajm, 0) >= 0 and h.f2_hajm is not null
     and h.f2_hajm - greatest(coalesce(h.fakt_hajm, 0), 0) > 0.000001
     and ($2::bigint[] is null or q.id = any($2::bigint[]))
     and ($3::bigint is null or q.id in (select id from pastki))
     ${baj ? "and not exists (select 1 from public.t2_qator_bajarilmadi b where b.qator_id = q.id and b.holat = 'faol')" : ''}
   order by q.tartib nulls last, q.id`;

export type OrtiqchaQator = { qator_id: number; ota_id: number | null; tur: string; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; ortiqcha: number; f2_narx: number | null; smeta_narx: number | null };
export async function ortiqchaOl(m: Mijoz, obyektId: number, idlar: number[] | null, bolimId: number | null): Promise<OrtiqchaQator[]> {
  const baj = await jadvalBor(m, 'public.t2_qator_bajarilmadi');
  const r = await m.query<OrtiqchaQator>(ORTIQCHA_SQL(baj), [obyektId, idlar, bolimId]);
  return r.rows.map((x) => ({ ...x, qator_id: Number(x.qator_id), ortiqcha: Number(x.ortiqcha), f2_narx: x.f2_narx == null ? null : Number(x.f2_narx), smeta_narx: x.smeta_narx == null ? null : Number(x.smeta_narx) }));
}

/** Bo'lim (ota qator) ostidagi barcha qator id lari (arzon; t2_qator_holat hisoblanmaydi). */
export async function bolimIdlari(m: Mijoz, obyektId: number, bolimId: number): Promise<number[]> {
  const r = await m.query<{ id: number }>(`with recursive pastki as (
      select q.id from public.t2_qator q where q.id = $2 and q.obyekt_id = $1
      union all select c.id from public.t2_qator c join pastki p on c.ota_id = p.id where c.obyekt_id = $1)
    select id from pastki`, [obyektId, bolimId]);
  return r.rows.map((x) => Number(x.id));
}

/** 20270212000400: zamena predikatlari (t2_zamena_yopilgan_v1 / t2_zamena_almashtirilgan_mi_v1) migratsiyasi qo'llanganmi. */
export async function zamenaPredikatBor(m: Mijoz): Promise<boolean> {
  return !!(await m.query<{ bor: boolean }>("select to_regprocedure('public.t2_zamena_yopilgan_v1(bigint)') is not null and to_regprocedure('public.t2_zamena_almashtirilgan_mi_v1(bigint)') is not null as bor")).rows[0]?.bor;
}

export async function mumkinOl(m: Mijoz, obyektId: number, idlar: number[] | null = null): Promise<{ rows: MumkinQator[]; bajHisobda: boolean }> {
  const baj = await jadvalBor(m, 'public.t2_qator_bajarilmadi');
  const zm = await zamenaPredikatBor(m);
  const r = await m.query<MumkinQator>(MUMKIN_SQL(baj, zm), [obyektId, idlar]);
  return { rows: r.rows.map((x) => ({ ...x, mumkin: Number(x.mumkin), smeta_narx: x.smeta_narx == null ? null : Number(x.smeta_narx) })), bajHisobda: baj };
}

export type MumkinEmas = { qator_id: number; kod: 'topilmadi' | 'faol_emas' | 'bajarilmadi' | 'zamena_yopgan' | 'qoldiq_yoq'; zamena_id: number | null; nom: string | null; matn: string };

/**
 * F-03: qator `f2_mumkin_hajm > 0` ko'rinsa ham `qosh_mumkindan` rad etishi mumkin (MUMKIN_SQL shartlari). Har rad etilgan qator uchun SABAB:
 * eski versiya / «bajarilmadi» / asl zamena bilan to'liq yopilgan (zamena id si bilan) / fakt qoldig'i yo'q. Faqat o'qiydi; hisob formulasi o'zgarmaydi.
 */
export async function mumkinEmasSabab(m: Mijoz, obyektId: number, idlar: readonly number[]): Promise<MumkinEmas[]> {
  if (!idlar.length) return [];
  const baj = await jadvalBor(m, 'public.t2_qator_bajarilmadi');
  const zm = await zamenaPredikatBor(m);
  const r = await m.query<{ id: number; nom: string | null; versiya_holat: string | null; obyekt_id: number | null; mumkin: number | null; baj: boolean | null; yopilgan: boolean | null; zamena_id: number | null }>(
    `select q.id, q.nom, q.versiya_holat, q.obyekt_id, h.f2_mumkin_hajm as mumkin,
            ${baj ? "exists (select 1 from public.t2_qator_bajarilmadi b where b.qator_id = q.id and b.holat = 'faol')" : 'false'} as baj,
            ${zm ? 'public.t2_zamena_yopilgan_v1(q.id)' : 'false'} as yopilgan,
            (select z.id from public.t2_qator z where (z.replaces_line_id = q.id or (q.tur in ('rs', 'mat', 'ob') and z.replaces_line_id = q.ota_id)) and coalesce(z.versiya_holat, 'faol') = 'faol' order by z.id limit 1) as zamena_id
       from public.t2_qator q left join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = $1
      where q.id = any($2::bigint[])`, [obyektId, [...idlar]]);
  const bor = new Map(r.rows.map((x) => [Number(x.id), x]));
  return idlar.map((id): MumkinEmas => {
    const x = bor.get(id);
    if (!x || (x.obyekt_id != null && Number(x.obyekt_id) !== obyektId)) return { qator_id: id, kod: 'topilmadi', zamena_id: null, nom: null, matn: `#${id}: bu obyektda qator yo'q` };
    const nom = qisqa(x.nom, 50); const zid = x.zamena_id == null ? null : Number(x.zamena_id);
    if ((x.versiya_holat ?? 'faol') !== 'faol') return { qator_id: id, kod: 'faol_emas', zamena_id: zid, nom, matn: `#${id} «${nom}»: eski smeta versiyasi qatori (faol emas) - joriy versiya qatorini oling` };
    if (x.baj) return { qator_id: id, kod: 'bajarilmadi', zamena_id: zid, nom, matn: `#${id} «${nom}»: «bajarilmadi» belgisi faol - belgi bekor qilinmaguncha F-2 ga o'tmaydi` };
    if (x.yopilgan) return { qator_id: id, kod: 'zamena_yopgan', zamena_id: zid, nom, matn: `#${id} «${nom}»: asl qator zamena${zid != null ? ` #${zid}` : ''} bilan TO'LIQ yopilgan - f2_mumkin ko'rinsa ham uning o'rniga ${zid != null ? `zamena #${zid}` : 'zamena qatori'} olinadi (ikki marta olinmasin)` };
    return { qator_id: id, kod: 'qoldiq_yoq', zamena_id: zid, nom, matn: `#${id} «${nom}»: fakt qoldig'i yo'q (f2_mumkin ${x.mumkin == null ? "noma'lum" : Number(x.mumkin)})` };
  });
}

/** F-02: QATOR_ALMASHTIRILGAN xatosida qaysi qatorlar va ularning zamenasi (id, nom). Faqat o'qiydi. */
export async function almashtirilganIzoh(m: Mijoz, idlar: readonly number[]): Promise<string> {
  if (!idlar.length) return '';
  const r = await m.query<{ id: number; nom: string | null; zamena_id: number | null; zamena_nom: string | null }>(
    `select q.id, q.nom, z.id as zamena_id, z.nom as zamena_nom from public.t2_qator q
       left join lateral (select zz.id, zz.nom from public.t2_qator zz where (zz.replaces_line_id = q.id or (q.tur in ('rs', 'mat', 'ob') and zz.replaces_line_id = q.ota_id)) and coalesce(zz.versiya_holat, 'faol') = 'faol' order by zz.id limit 1) z on true
      where q.id = any($1::bigint[]) order by q.id`, [[...idlar]]);
  return r.rows.slice(0, 20).map((x) => `#${x.id} «${qisqa(x.nom, 50)}»${x.zamena_id != null ? ` -> zamena #${x.zamena_id} «${qisqa(x.zamena_nom, 50)}»` : ' (zamenasi topilmadi: eski smeta versiyasi qatori)'}`).join('; ');
}

/** Z-07: t2_fakt_yoz_v2 FAKT_DERIVED_OR_ROLLUP_LINE xatosini ota ish id si va storno yo'li bilan to'ldiradi. */
export async function faktDerivedIzoh(m: Mijoz, obyektId: number, idlar: readonly number[]): Promise<string> {
  const r = await m.query<{ id: number; tur: string; nom: string | null; ota_id: number | null; ota_tur: string | null; ota_nom: string | null }>(
    `select q.id, q.tur, q.nom, q.ota_id, p.tur as ota_tur, p.nom as ota_nom from public.t2_qator q left join public.t2_qator p on p.id = q.ota_id
      where q.obyekt_id = $1 and q.id = any($2::bigint[]) and q.tur not in ('bl', 'mat', 'ob') order by q.id`, [obyektId, [...idlar]]);
  return r.rows.slice(0, 10).map((x) => {
    const id = Number(x.id);
    if (x.tur === 'rs' && x.ota_id != null && x.ota_tur === 'bl') return `#${id} resurs (rs) fakti norma orqali ota ish #${Number(x.ota_id)} «${qisqa(x.ota_nom, 50)}» faktidan hisoblanadi: storno uchun shu ish faktini kamaytiring - fakt_yoz {qatorlar:[{qator_id:${Number(x.ota_id)}, hajm:-X}], sabab}`;
    return `#${id} (${x.tur}) qatoriga fakt yozilmaydi: fakt faqat ish (bl), mustaqil material (mat) yoki uskuna (ob) qatoriga yoziladi${x.ota_id != null ? `; ota qator #${Number(x.ota_id)}` : ''}`;
  }).join('; ');
}

/** t2_fakt_yoz_v2 chaqiruvi: FAKT_DERIVED_OR_ROLLUP_LINE bo'lsa xatoga ota ish id si va storno yo'li qo'shiladi (Z-07). */
export async function faktYozOk(m: Mijoz, args: Record<string, unknown>, aktor: number): Promise<Record<string, unknown>> {
  try { return await rpcOk(m, 't2_fakt_yoz_v2', args, aktor); } catch (e) {
    const matn = e instanceof Error ? e.message : String(e);
    if (!matn.includes('FAKT_DERIVED_OR_ROLLUP_LINE')) throw e;
    const q = Array.isArray(args.p_qatorlar) ? (args.p_qatorlar as Array<{ qator_id?: unknown }>).map((x) => Number(x.qator_id)).filter((x) => Number.isFinite(x)) : [];
    let qosh = '';
    try { qosh = await faktDerivedIzoh(m, Number(args.p_obyekt_id), q); } catch { /* izoh ixtiyoriy */ }
    throw new Error(`${matn}${qosh ? ` | Qaysi qator va nima qilish kerak: ${qosh}` : ''}`);
  }
}

const namuna = (yuk: readonly F2YukQator[], meta: Map<number, { tur: string; kod: string | null; nom: string | null }>, n: number) =>
  yuk.slice(0, n).map((q) => { const s = meta.get(q.qator_id); return { qator_id: q.qator_id, tur: s?.tur, kod: s?.kod, nom: qisqa(s?.nom, 60), hajm: q.certified_quantity, narx: q.certified_unit_price, summa: q.certified_amount }; });

export type AktRow = { id: number; obyekt_id: number; kompaniya_id: number; tur: string; holat: string | null; lifecycle_status: string | null; versiya: number; raqam: string | null; oy: string | null };
export async function aktOl(m: Mijoz, id: number): Promise<AktRow> {
  const r = await m.query<AktRow>('select id, obyekt_id, kompaniya_id, tur, holat, lifecycle_status, versiya, raqam, oy::text as oy from public.t2_akt where id = $1', [id]);
  if (!r.rows[0]) throw new Error(`Akt #${id} topilmadi.`);
  return { ...r.rows[0], id: Number(r.rows[0].id), obyekt_id: Number(r.rows[0].obyekt_id), kompaniya_id: Number(r.rows[0].kompaniya_id), versiya: Number(r.rows[0].versiya) };
}

// ───────────────────────────── 1. f2_qoralama_yarat ─────────────────────────────

export const f2QoralamaYarat = tool({
  nom: 'f2_qoralama_yarat',
  tavsif: 'Fakt qoldig\'idan (t2_qator_holat.f2_mumkin_hajm ≠ 0 — MINUS qatorlar («normaga keltirish») ham, manfiy hajm bilan; faol versiya, faol «bajarilmadi» belgisiz) bir yoki ko\'p obyekt uchun F2 QORALAMA (t2_akt_yarat_v2, manba frontend_v2). '
    + 'Ish (bl) — narxsiz; resurs narxi = smeta narxi yoki `narx_override` {qator_id:{narx,manba}}; narxi yo\'q resurs — avto narxsiz (tasdiqdan oldin narx kerak). '
    + '`chang_pul` — ish+resurslari ma\'lum qiymati shundan kam bo\'lsa tashlanadi. Obyektda ochiq F2 qoralama bo\'lsa — o\'tkaziladi (`majburiy:true` — baribir, lekin faqat BOSHQA oy uchun: bir oyda ikkinchi F-2 ni server F2_OY_HUJJAT_BOR bilan rad etadi). '
    + 'Javob: har obyekt qator soni, summa ustamasiz/ustamali/QQS bilan, namuna. Masalan: {obyekt_idlar:[11,12], oy:"2026-10"} → keyin dry_run:false.',
  kirish: {
    obyekt_idlar: obyektlarS, oy: oyS, raqam: z.string().max(100).optional().describe('F2 raqami (hamma obyektga bir xil)'),
    narx_override: z.record(z.string().regex(/^\d+$/), z.object({ narx: z.number().min(0), manba: z.string().max(200).optional() })).optional(),
    chang_pul: z.number().min(0).optional().describe('so\'m, standart 0 (hech narsa tashlanmaydi)'),
    majburiy: z.boolean().optional(), korsat: korsatS, operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID(); const n = a.korsat ?? 10;
    const natijalar = await harBiri(a.obyekt_idlar, (id) => mu.yozish({ tool: 'f2_qoralama_yarat', args: { ...a, obyekt_id: id }, dryRun: dry, obyektId: id, izoh: a.oy }, async (m, ogoh) => {
      const ob = await obyektBormi(m, id);
      const ochiq = (await m.query<{ id: number; raqam: string | null; oy: string | null; lifecycle_status: string | null }>(
        `select id, raqam, oy::text as oy, lifecycle_status from public.t2_akt where obyekt_id = $1 and tur = 'f2' and holat = 'qoralama'
            and coalesce(lifecycle_status, 'draft') not in ('cancelled', 'superseded', 'approved') order by id`, [id])).rows;
      if (ochiq.length && !a.majburiy) return { nom: qisqa(ob.nom, 50), yozildi: false, sabab: 'ochiq F2 qoralama bor — avval uni tasdiqlang/tahrirlang yoki majburiy:true', ochiq_qoralamalar: ochiq };
      if (ochiq.length) ogoh.push(`ochiq qoralama(lar) bor: ${ochiq.map((x) => `#${x.id}`).join(', ')} — hajm ikki marta olinishi mumkin`);
      const { rows, bajHisobda } = await mumkinOl(m, id);
      await transportOgoh(m, aktor, id, ogoh);
      if (!bajHisobda) ogoh.push('t2_qator_bajarilmadi jadvali yo\'q — «bajarilmadi» filtri qo\'llanmadi');
      const ovKalit = Object.keys(a.narx_override ?? {});
      const borId = new Set(rows.map((r) => String(r.qator_id)));
      const begona = ovKalit.filter((k) => !borId.has(k));
      if (begona.length && a.obyekt_idlar.length === 1) ogoh.push(`narx_override: ${begona.length} ta qator mumkin ro'yxatida yo'q (${begona.slice(0, 10).join(', ')})`);
      const y = f2QoralamaYuki(rows, { raqam: a.raqam, override: a.narx_override, changPul: a.chang_pul });
      if (!y.qatorlar.length) return { nom: qisqa(ob.nom, 50), yozildi: false, sabab: 'F2 ga olinadigan fakt qoldig\'i yo\'q', tashlandi: y.tashlandi.length };
      const nk = await nkOl(m, id);
      const k = new Kesim();
      y.qatorlar.forEach((q, i) => { if (y.manbaQatorlar[i].tur !== 'bl') k.qosh(y.manbaQatorlar[i].kat, q.certified_amount); });
      const j = yukJami(y.qatorlar);
      const res = await rpcOk(m, 't2_akt_yarat_v2', {
        p_obyekt_id: id, p_oy: `${a.oy}-01`, p_qatorlar: y.qatorlar, p_actor_id: aktor, p_raqam: a.raqam?.trim() || null,
        p_operation_id: uuidHosila(asos, `f2:${id}`), p_manba: 'frontend_v2',
      }, aktor);
      const meta = new Map(y.manbaQatorlar.map((r) => [r.qator_id, r]));
      return {
        nom: qisqa(ob.nom, 50), yozildi: true, akt_id: res.akt_id ?? null, qatorlar: j.qatorlar, ish: y.manbaQatorlar.filter((r) => r.tur === 'bl').length,
        narxsiz_avto: j.narxsiz_avto, summa: uch(k, nk),
        ...(y.tashlandi.length ? { chang_tashlandi: { guruh: y.tashlandi.length, qiymat: y2(y.tashlandi.reduce((s, g) => s + g.qiymat, 0)) } } : {}),
        ...(n ? { namuna: namuna(y.qatorlar, meta, n) } : {}),
      };
    }));
    return javob(dry, natijalar, { oy: a.oy, manba: f2HujjatManba(a.raqam) });
  },
});

// ───────────────────────────── 2. f2_holat ─────────────────────────────

export const f2Holat = tool({
  nom: 'f2_holat',
  tavsif: 'F2 lifecycle o\'tishi (t2_akt_lifecycle_transition_v1): draft→submitted→checked→approved, rejected (faqat checked dan, `sabab` bilan), cancelled (`sabab` bilan). '
    + '`toliq_tasdiq:true` + holat:"approved" — draft/rejected dan approved gacha ketma-ket (har qadam kutilgan versiya bilan, bitta tranzaksiya — biri yiqilsa hammasi qaytadi). '
    + 'Bir yoki ko\'p akt (`akt_idlar`). Server kodlari o\'qiladigan izoh bilan (NARXSIZ_QATOR_BOR, DEPENDENTS_EXIST, STALE_VERSION, INVALID_LIFECYCLE_TRANSITION). Tasdiqlangan F2 o\'zgarmaydi.',
  kirish: {
    akt_idlar: z.array(z.number().int().positive()).min(1).max(200), holat: z.enum(LIFECYCLE), sabab: z.string().max(2000).optional(),
    toliq_tasdiq: z.boolean().optional(), kutilgan_versiya: z.number().int().optional().describe('faqat bitta akt uchun (standart — bazadagi joriy)'),
    operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID();
    if ((a.holat === 'rejected' || a.holat === 'cancelled') && !a.sabab?.trim()) throw new Error('REASON_REQUIRED — rad etish / bekor qilish uchun `sabab` majburiy.');
    const out: Array<Record<string, unknown>> = [];
    for (const aktId of a.akt_idlar) {
      try {
        const r = await mu.yozish({ tool: 'f2_holat', args: { ...a, akt_id: aktId }, dryRun: dry, obyektId: async (m) => (await aktOl(m, aktId)).obyekt_id, izoh: `#${aktId} → ${a.holat}` }, async (m) => {
          const akt = await aktOl(m, aktId);
          if (akt.tur !== 'f2') throw new Error(`Akt #${aktId} F2 emas (${akt.tur}).`);
          const joriy = akt.lifecycle_status ?? 'draft';
          if (joriy === 'approved' && a.holat !== 'approved') throw new Error(`Akt #${aktId} tasdiqlangan — o'zgarmaydi (tuzatish/storno tartibida).`);
          const yol = lifecycleYol(joriy, a.holat, a.toliq_tasdiq);
          // Egasi 2026-11-22: narxsiz qator zanjirni uzmaydi — faqat ogohlantirish (javobdagi `ogohlantirishlar`).
          const ogoh: string[] = [];
          if (yol.some((s) => s === 'submitted' || s === 'approved')) {
            const nx = (await m.query<{ n: number; idlar: number[] | null }>(`select count(*)::int as n, (array_agg(qator_id order by id))[1:10] as idlar from public.t2_akt_qator
                 where akt_id = $1 and raw_snapshot->>'narxsizSabab' = 'avto_qoralama' and (provenance_status = 'price_intentionally_absent' or certified_unit_price is null)`, [aktId])).rows[0];
            if (nx && nx.n > 0) ogoh.push(`NARXSIZ_QATOR_BOR — ${nx.n} ta avto narxsiz qator (masalan ${(nx.idlar ?? []).join(', ')}); keyin f2_qoralama_tahrir bilan narx kiriting yoki narxsiz:true.`);
          }
          let versiya = a.akt_idlar.length === 1 && a.kutilgan_versiya != null ? a.kutilgan_versiya : akt.versiya;
          const qadamlar: Array<{ dan: string; ga: string; versiya: number }> = [];
          let holat = joriy;
          for (const [i, s] of yol.entries()) {
            const res = await rpcOk(m, 't2_akt_lifecycle_transition_v1', {
              p_kompaniya_id: akt.kompaniya_id, p_akt_id: aktId, p_to_status: s, p_actor_id: aktor, p_expected_version: versiya,
              p_operation_id: uuidHosila(asos, `${aktId}:${i}:${s}`), p_reason: a.sabab?.trim() || null,
            }, aktor);
            versiya = Number(res.version ?? versiya);
            for (const o of (Array.isArray(res.ogohlantirishlar) ? res.ogohlantirishlar : []) as Array<{ code?: string; xabar?: string }>) ogoh.push(`${o.code ?? 'OGOH'} — ${o.xabar ?? ''}`);
            qadamlar.push({ dan: holat, ga: s, versiya });
            holat = s;
          }
          return { akt_id: aktId, raqam: akt.raqam, oy: akt.oy, oldin: joriy, keyin: holat, versiya, qadamlar: qadamlar.length, ...(ogoh.length ? { ogohlantirishlar: [...new Set(ogoh)] } : {}) };
        });
        out.push({ ...(r.snapshot_id != null ? { snapshot_id: r.snapshot_id } : {}), ...(r.ogohlantirishlar.length ? { ogoh: r.ogohlantirishlar } : {}), ...r.natija });
      } catch (e) { out.push({ akt_id: aktId, xato: xatoIzoh(xatoMatni(e)) }); }
    }
    return { dry_run: dry, ...(dry ? { izoh: 'dry_run: o\'tishlar server tomonidan tekshirildi va ROLLBACK qilindi.' } : {}), aktlar: out, ...(out.length > 1 ? { xulosa: { jami: out.length, xato: out.filter((x) => x.xato).length } } : {}) };
  },
});

// ───────────────────────────── 3. f2_qoralama_tahrir ─────────────────────────────

export type F2TahrirArgs = { akt_id: number; ozgartir?: Array<{ qator_id: number; hajm?: number; narx?: number; narxsiz?: boolean }>; olib_tashla?: number[]; qosh_mumkindan?: number[];
  /** Bo'lim ostidagi barcha f2_mumkin ≠ 0 qatorlar (plyus va oddiy minus). */ mumkin_bolim_id?: number;
  /** Pereraschet MINUS: tasdiqlangan F-2 > fakt bo'lgan qatorlar (id lar). */ qosh_ortiqcha?: number[];
  /** Pereraschet MINUS: bo'lim ostidagi barcha ortiqcha qatorlar. */ ortiqcha_bolim_id?: number;
  /** F-02: zamena bilan almashtirilgan (QATOR_ALMASHTIRILGAN) qatorlar yukdan chiqarilib, qolganlari saqlanadi. */ almashtirilganni_otkaz?: boolean;
  narx_override?: Record<string, { narx: number; manba?: string }>; kutilgan_versiya?: number; operation_id?: string };

const stornoYukmi = (q: { raw_snapshot?: unknown; manba_akt_qator_id?: unknown }) => (q.raw_snapshot as { source?: unknown } | null | undefined)?.source === 'storno' || q.manba_akt_qator_id != null;

/** F2 qoralama tahriri yadrosi (f2_qoralama_tahrir va ish_olib_tashla/norma_ozgartir/ish_qosh bir xil yo'ldan o'tadi). Tranzaksiya chaqiruvchida. */
export async function f2TahrirYadro(m: Mijoz, aktor: number, a: F2TahrirArgs) {
  const akt = await aktOl(m, a.akt_id);
  if (akt.tur !== 'f2') throw new Error(`Akt #${a.akt_id} F2 emas.`);
  if (akt.holat !== 'qoralama' || !['draft', 'rejected'].includes(akt.lifecycle_status ?? 'draft')) throw new Error(`AKT_QORALAMA_EMAS — ${xatoIzoh('AKT_QORALAMA_EMAS').split(' — ')[1]} (holat ${akt.holat}/${akt.lifecycle_status}).`);
  const mavjud = (await m.query<MavjudAktQator>(`select qator_id, hajm, certified_quantity, certified_unit_price, certified_amount, provenance_status, certified_source_hash, raw_snapshot, izoh
                                                   from public.t2_akt_qator where akt_id = $1 order by id`, [a.akt_id])).rows.map((x) => ({ ...x, qator_id: Number(x.qator_id) }));
  let qosh: F2YukQator[] = [];
  const qoralamada = new Set(mavjud.filter((x) => !stornomi(x)).map((x) => x.qator_id));
  const otkazildi: number[] = [];
  const aniq = a.qosh_mumkindan ?? [];
  // Bo'lim rejimi: avval arzon daraxt id lari, so'ng t2_qator_holat BIR marta (aniq + bo'lim id lari birga).
  const bolimIds = a.mumkin_bolim_id != null ? await bolimIdlari(m, akt.obyekt_id, a.mumkin_bolim_id) : [];
  const soraladi = [...new Set([...aniq, ...bolimIds])];
  if (soraladi.length) {
    const aniqSet = new Set(aniq);
    let { rows } = await mumkinOl(m, akt.obyekt_id, soraladi);
    rows = rows.filter((r) => { if (!aniqSet.has(r.qator_id) && qoralamada.has(r.qator_id)) { otkazildi.push(r.qator_id); return false; } return true; });
    const bor = new Set(rows.map((r) => r.qator_id));
    const yoq = aniq.filter((id) => !bor.has(id));
    if (yoq.length) {
      const sabablar = await mumkinEmasSabab(m, akt.obyekt_id, yoq.slice(0, 20));
      throw new Error(`qosh_mumkindan: ${yoq.length} ta qatorda fakt qoldig'i yo'q yoki «bajarilmadi» yoki asl zamena bilan yopilgan: ${sabablar.map((x) => x.matn).join('; ') || yoq.slice(0, 20).join(', ')}`);
    }
    const manba = f2HujjatManba(akt.raqam);
    qosh = rows.map((r) => f2Qator(r, r.mumkin, manba, a.narx_override?.[String(r.qator_id)]));
  }
  let ortiqchaSoni = 0;
  const ortiqchaIdlar: number[] = [];
  const asosAktlar: Array<{ qator_id: number; asos_akt_idlar: number[] }> = [];
  if (a.qosh_ortiqcha?.length || a.ortiqcha_bolim_id != null) {
    const rows = await ortiqchaOl(m, akt.obyekt_id, a.qosh_ortiqcha?.length ? a.qosh_ortiqcha : null, a.ortiqcha_bolim_id ?? null);
    if (a.qosh_ortiqcha?.length) {
      const bor = new Set(rows.map((r) => r.qator_id));
      const yoq = a.qosh_ortiqcha.filter((id) => !bor.has(id));
      if (yoq.length) throw new Error(`qosh_ortiqcha: ${yoq.length} ta qatorda tasdiqlangan F-2 faktdan katta emas (yoki «bajarilmadi»/smeta minus): ${yoq.slice(0, 20).join(', ')}`);
    }
    const manba = f2HujjatManba(akt.raqam);
    const qoshId = new Set(qosh.map((q) => q.qator_id));
    for (const r of rows) {
      if (qoralamada.has(r.qator_id) || qoshId.has(r.qator_id)) { otkazildi.push(r.qator_id); continue; }
      const ov = a.narx_override?.[String(r.qator_id)] ?? (r.f2_narx != null ? { narx: r.f2_narx, manba: 'цена утверждённого КС-2 (перерасчёт)' } : undefined);
      const y = f2Qator(r, r.ortiqcha, manba, ov);
      qosh.push({ ...y, raw_snapshot: { ...y.raw_snapshot, hajmManba: 'pereraschet_ortiqcha' } });
      ortiqchaIdlar.push(r.qator_id);
      ortiqchaSoni++;
    }
  }
  // F-11: har MINUS qator uchun asos (tasdiqlangan F-2) akt id lari - raw_snapshot ga va javobga yoziladi.
  if (ortiqchaIdlar.length) {
    const asos = (await m.query<{ qator_id: number; aktlar: number[] }>(
      `select aq.qator_id, array_agg(distinct a.id order by a.id) as aktlar from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
        where aq.qator_id = any($1::bigint[]) and a.obyekt_id = $2 and a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.id <> $3 group by aq.qator_id`, [ortiqchaIdlar, akt.obyekt_id, a.akt_id])).rows;
    const xr = new Map(asos.map((x) => [Number(x.qator_id), (x.aktlar ?? []).map(Number)]));
    for (const q of qosh) {
      const ids = xr.get(q.qator_id);
      if (ids?.length && (q.raw_snapshot as { hajmManba?: unknown } | undefined)?.hajmManba === 'pereraschet_ortiqcha') { q.raw_snapshot = { ...q.raw_snapshot, asosAktIdlar: ids }; asosAktlar.push({ qator_id: q.qator_id, asos_akt_idlar: ids }); }
    }
  }
  const otaXarita = new Map<number, number | null>();
  if (a.olib_tashla?.length) {
    for (const r of (await m.query<{ id: number; ota_id: number | null }>('select id, ota_id from public.t2_qator where id = any($1::bigint[])', [a.olib_tashla])).rows) otaXarita.set(Number(r.id), r.ota_id == null ? null : Number(r.ota_id));
  }
  const t = qoralamaTahrirYuki(mavjud, { ozgartir: a.ozgartir, olibTashla: a.olib_tashla, qosh, ota: otaXarita });
  if (t.xato.length) throw new Error(`Tahrir rad etildi: ${t.xato.slice(0, 20).join('; ')}`);
  const yadroSumma = async () => {
    const r = (await m.query<{ j: { ok?: boolean; paket?: Record<string, unknown> } }>(
      'select public.t2_kesh_akt_summa_v1($1::bigint, $2::bigint) as j', [a.akt_id, aktor])).rows[0]?.j;
    if (r?.ok !== true || !r.paket) throw new Error('F2_YADRO_SUMMA_YOQ — aktning moliyaviy paketi o‘qilmadi.');
    return r.paket;
  };
  const oldingiSumma = await yadroSumma();
  const eski = mavjud.map((x) => ({ qator_id: x.qator_id, certified_amount: x.provenance_status === 'price_intentionally_absent' ? null : x.certified_amount, price_intentionally_absent: x.provenance_status === 'price_intentionally_absent', raw_snapshot: x.raw_snapshot ?? {} }));
  const yangila = (yukP: unknown) => rpcOk(m, 't2_f2_qoralama_yangila_v1', {
    p_actor_id: aktor, p_kompaniya_id: akt.kompaniya_id, p_akt_id: a.akt_id, p_kutilgan_versiya: a.kutilgan_versiya ?? akt.versiya,
    p_qatorlar: yukP, p_operation_id: a.operation_id ?? randomUUID(), p_manba: 'frontend_v2',
  }, aktor);
  let yuk = t.yuk;
  const almashtirilganOtkazildi: number[] = [];
  let res: Record<string, unknown>;
  try { res = await yangila(yuk); } catch (e) {
    const matn = e instanceof Error ? e.message : String(e);
    if (!matn.includes('QATOR_ALMASHTIRILGAN')) throw e;
    const ids = [...new Set(((/qatorlar=\[([\d,\s]*)\]/.exec(matn) ?? [])[1] ?? '').split(',').map((x) => Number(x.trim())).filter((x) => x > 0))];
    if (!a.almashtirilganni_otkaz || !ids.length) {
      let izoh = '';
      try { izoh = await almashtirilganIzoh(m, ids); } catch { /* izoh ixtiyoriy */ }
      throw new Error(`${matn} | Almashtirilgan qator(lar): ${izoh || ids.join(', ') || 'id aniqlanmadi'}. Bu qatorlarni olib_tashla bilan chiqaring (zamenasini qo'shing) yoki \`almashtirilganni_otkaz:true\` bering - qolgan qatorlar saqlanadi.`);
    }
    const chiq = new Set(ids);
    yuk = t.yuk.filter((q) => !chiq.has(q.qator_id) || stornoYukmi(q));
    almashtirilganOtkazildi.push(...ids);
    res = await yangila(yuk);
  }
  return {
    akt_id: a.akt_id, raqam: akt.raqam, ozgardi: t.ozgardi, olindi: t.olindi, qoshildi: t.qoshildi, versiya: res.versiya ?? null,
    ...(ortiqchaSoni ? { ortiqcha_minus_qoshildi: ortiqchaSoni } : {}), ...(otkazildi.length ? { otkazildi_qoralamada_bor: otkazildi.length, otkazildi_namuna: otkazildi.slice(0, 20) } : {}),
    oldin: { ...yukJami(eski), summa: oldingiSumma }, keyin: { ...yukJami(yuk), summa: await yadroSumma() },
    ...(almashtirilganOtkazildi.length ? { almashtirilgan_otkazildi: almashtirilganOtkazildi } : {}),
    ...(asosAktlar.length ? { ortiqcha_asos_aktlar: asosAktlar } : {}),
    ...(res.ogohlantirish_soni ? { server_ogoh: res.ogohlantirish_soni } : {}),
  };
}

export const f2QoralamaTahrir = tool({
  nom: 'f2_qoralama_tahrir',
  tavsif: 'F2 QORALAMA (yoki rad etilgan) qatorlarini tahrirlash (t2_f2_qoralama_yangila_v1, kutilgan versiya bilan): `ozgartir:[{qator_id, hajm?, narx?, narxsiz?}]` '
    + '(narx → summa = hajm×narx; narxsiz:true — ongli narxsiz), `olib_tashla:[qator_id]`, `qosh_mumkindan:[qator_id]` (fakt qoldig\'idan, smeta narxi yoki `narx_override`). '
    + 'PERERASCHET: `qosh_ortiqcha:[qator_id]` yoki `ortiqcha_bolim_id` — tasdiqlangan F-2 hajmi faktdan katta qatorlarga MANFIY qator (hajm = fakt − F2, narx = tasdiqlangan F-2 narxi); `mumkin_bolim_id` — bo\'lim ostidagi plyus qoldiq. Minus va plyusni BIRGA kiriting. '
    + 'Storno qatorlari tegilmaydi. Tasdiqlangan/yuborilgan F2 rad etiladi. Javob: oldin/keyin qator soni va summa (ustamasiz/ustamali/QQS bilan).',
  kirish: {
    akt_id: z.number().int().positive(),
    ozgartir: z.array(z.object({ qator_id: z.number().int().positive(), hajm: z.number().optional(), narx: z.number().min(0).optional(), narxsiz: z.boolean().optional() })).max(5000).optional(),
    olib_tashla: z.array(z.number().int().positive()).max(5000).optional(),
    qosh_mumkindan: z.array(z.number().int().positive()).max(5000).optional(),
    mumkin_bolim_id: z.number().int().positive().optional().describe('bo\'lim (ota qator) ostidagi barcha f2_mumkin ≠ 0 qatorlar'),
    qosh_ortiqcha: z.array(z.number().int().positive()).max(5000).optional().describe('pereraschet MINUS: tasdiqlangan F-2 > fakt qatorlar'),
    ortiqcha_bolim_id: z.number().int().positive().optional().describe('pereraschet MINUS: bo\'lim ostidagi barcha ortiqcha qatorlar'),
    almashtirilganni_otkaz: z.boolean().optional().describe('zamena bilan almashtirilgan qator bo\'lsa butun tahrir to\'xtamasin: shu qatorlar chiqarib tashlanadi, qolgani saqlanadi (javobda ro\'yxat)'),
    narx_override: z.record(z.string().regex(/^\d+$/), z.object({ narx: z.number().min(0), manba: z.string().max(200).optional() })).optional(),
    sabab: z.string().max(1000).optional().describe('MAJBURIY (≥3 belgi): nima uchun o\'zgartirilyapti — audit jurnaliga «nima uchun» sifatida yoziladi'),
    kutilgan_versiya: z.number().int().optional(), operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run);
    const sabab = sababTekshir(a.sabab, 'f2_qoralama_tahrir');
    return mu.yozish({ tool: 'f2_qoralama_tahrir', args: a, dryRun: dry, obyektId: async (m) => (await aktOl(m, a.akt_id)).obyekt_id, izoh: `akt #${a.akt_id}`, sabab, sababMajburiy: true }, (m) => f2TahrirYadro(m, aktor, a));
  },
});

// ───────────────────────────── 4. podval_tahrir ─────────────────────────────

export const podvalTahrir = tool({
  nom: 'podval_tahrir',
  tavsif: 'Obyekt(lar) smeta podvali foizlarini o\'rnatish (t2_nakrutka_podval_saqla_v1; podval — t2_obyekt_nakrutka.nakrutka_podval_id yoki obyektning faol podvali, yo\'q bo\'lsa standartdan yangisi). '
    + `Kodlar: ${PODVAL_KODLAR.join(', ')} (foiz, masalan {"tr_mat":4.5,"nds":12}; null — noma'lum). O'rnatilgan foiz manba='smeta' (server shu foizni oladi). `
    + 'Ixtiyoriy `baza` {kod:[kat…]}, `dalil` matni, `katak` {kod:"F120"}. Preview: kf_* va pryamye/ИТОГО-4/ВСЕГО oldin→keyin, `shartnoma_farq`. '
    + 'QOIDA: ustama foizlari SHARTNOMA darajasida qo\'llanadi - bir shartnomadagi obyektlar bir xil foiz oladi (shartnoma t2_nakrutka_koef). '
    + 'Obyekt podvalida shartnomadan FARQLI foiz faqat dalilli ISTISNO sifatida saqlanadi: `istisno_dalil` (3..500 belgi) majburiy, aks holda SHARTNOMA_FOIZIDAN_FARQ xatosi. '
    + 'Effektiv (teskari hisoblangan) foiz yozilmaydi - foiz manbasi smeta podvali yoki shartnoma. Preview shartnoma foizi bilan farqni (kod, obyekt_foiz, shartnoma_foiz, dalil) ko\'rsatadi.',
  kirish: {
    obyekt_idlar: obyektlarS,
    foizlar: z.record(z.string().regex(/^[A-Za-z0-9_]{1,40}$/), z.number().nullable()),
    baza: z.record(z.string(), z.array(z.enum(['ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'КАБ', 'М/К', 'БЕЗ СКЛАД'])).min(1)).optional(),
    dalil: z.string().max(500).optional(), katak: z.record(z.string(), z.string().max(40)).optional(), nom: z.string().max(200).optional(),
    istisno_dalil: z.string().min(3).max(500).optional().describe('shartnoma foizidan FARQLI foiz uchun majburiy dalil (istisno); berilgan foizlarga yoziladi'),
    operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID();
    const natijalar = await harBiri(a.obyekt_idlar, (id) => mu.yozish({ tool: 'podval_tahrir', args: { ...a, obyekt_id: id }, dryRun: dry, obyektId: id, izoh: Object.keys(a.foizlar).join(',') }, async (m) => {
      const ob = await obyektBormi(m, id);
      if (ob.kompaniya_id == null) throw new Error('obyektda kompaniya yo\'q');
      const k = Number(ob.kompaniya_id);
      await azoTekshir(m, k, aktor);
      const oldin = await nkOl(m, id);
      type PRow = { id: number; nom: string; qatorlar: PodvalQatorX[]; versiya: number };
      const pr = oldin?.nakrutka_podval_id != null
        ? (await m.query<PRow>('select id, nom, qatorlar, versiya from public.t2_nakrutka_podval where id = $1 and kompaniya_id = $2 and faol', [oldin.nakrutka_podval_id, k])).rows[0]
        : (await m.query<PRow>('select id, nom, qatorlar, versiya from public.t2_nakrutka_podval where obyekt_id = $1 and kompaniya_id = $2 and faol order by id desc limit 1', [id, k])).rows[0];
      const asl: PodvalQatorX[] = pr ? pr.qatorlar : (standartPodval((oldin?.koeffitsientlar ?? null) as Parameters<typeof standartPodval>[0]).qatorlar.map((q) => ({ ...q, ...(q.tur === 'foiz' ? { manba: 'meros' as const } : {}) })) as PodvalQatorX[]);
      const p = podvalFoizQoy(asl, a.foizlar, { baza: a.baza, dalil: a.dalil, katak: a.katak, istisno: a.istisno_dalil });
      if (p.xato.length) throw new Error(p.xato.join('; '));
      const tek = podvalTekshir({ versiya: 1, qatorlar: p.qatorlar } as unknown as Podval);
      if (tek.length) throw new Error(`podval tuzilmasi: ${tek.map((x) => `${x.kod ?? ''} ${x.xabar}`).join('; ')}`);
      // Shartnoma doirasi: taklif qilingan podval foizlari shartnoma foizidan qanchalik farq qiladi (migratsiya qo'llanmagan bo'lsa - o'tkaziladi).
      let shartnomaFarq: Array<{ kod: string; koef_kod: string; obyekt_foiz: number; shartnoma_foiz: number; istisno_dalil: string | null; dalilsiz: boolean }> | null = null;
      if ((await m.query<{ bor: boolean }>(`select to_regprocedure('public.t2_podval_shartnoma_farq_v1(bigint,jsonb)') is not null as bor`)).rows[0]?.bor) {
        const fr = await m.query<{ kod: string; koef_kod: string; obyekt_foiz: string; shartnoma_foiz: string; istisno_dalil: string | null }>(
          'select kod, koef_kod, obyekt_foiz, shartnoma_foiz, istisno_dalil from public.t2_podval_shartnoma_farq_v1($1::bigint, $2::jsonb)', [id, JSON.stringify(p.qatorlar)]);
        shartnomaFarq = fr.rows.map((x) => ({ kod: x.kod, koef_kod: x.koef_kod, obyekt_foiz: Number(x.obyekt_foiz), shartnoma_foiz: Number(x.shartnoma_foiz), istisno_dalil: x.istisno_dalil, dalilsiz: x.istisno_dalil == null }));
      }
      const res = await rpcOk(m, 't2_nakrutka_podval_saqla_v1', {
        p_kompaniya_id: k, p_obyekt_id: id, p_shartnoma_id: null, p_nom: a.nom ?? pr?.nom ?? 'Подвал', p_qatorlar: p.qatorlar,
        p_id: pr ? Number(pr.id) : null, p_kutilgan_versiya: pr ? Number(pr.versiya) : null, p_operation_id: uuidHosila(asos, `podval:${id}`), p_kim: `mcp:actor:${aktor}`,
      }, aktor);
      const keyin = await nkOl(m, id);
      const j = (x: NkRow | null) => x ? { pryamye: x.pryamye, itogo4: x.itogo4, vsego: x.vsego, nk_manba: x.nk_manba } : null;
      return { nom: qisqa(ob.nom, 50), podval_id: res.id ?? pr?.id ?? null, versiya: res.versiya ?? null, yangi_podval: !pr, ozgardi: p.ozgardi, shartnoma_farq: shartnomaFarq, kf: { oldin: kfQism(oldin), keyin: kfQism(keyin) }, jami: { oldin: j(oldin), keyin: j(keyin) } };
    }));
    return javob(dry, natijalar);
  },
});

// ───────────────────────────── 5. narx_tuzat ─────────────────────────────

type TQ = { id: number; obyekt_id: number; ota_id: number | null; tur: string; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null; narx: number | null; summa: number | null; qoshimcha: boolean | null; zamena: boolean | null; replaces_line_id: number | null };
const TQ_USTUN = 'id, obyekt_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, qoshimcha, zamena, replaces_line_id';

export const narxTuzat = tool({
  nom: 'narx_tuzat',
  tavsif: 'Smeta qatorlari narxini ommaviy tuzatish (t2_qator; summa = hajm×narx, ota ish (bl) summasi = bolalari yig\'indisi, bola summasi null bo\'lsa null). '
    + '`narxlar:[{qator_id, narx}]` yoki `nusxa:{obyekt_idlar, manba_obyekt_id?, koef?, usul?, faqat_narxsiz?}` — boshqa smeta versiyasidan (shu obyektning almashtirilgan versiyasi yoki boshqa obyekt) '
    + 'tur+kod+nom+birlik bo\'yicha narx × koef. `sabab` majburiy (audit). Faqat rs/mat/ob. Preview: obyekt bo\'yicha pryamye/ИТОГО-4/ВСЕГО oldin→keyin.',
  kirish: {
    sabab: z.string().min(3).max(500),
    narxlar: z.array(z.object({ qator_id: z.number().int().positive(), narx: z.number().min(0).nullable() })).max(20000).optional(),
    nusxa: z.object({
      obyekt_idlar: obyektlarS, manba_obyekt_id: z.number().int().positive().optional().describe('standart — o\'sha obyektning almashtirilgan (eski) versiyasi'),
      koef: z.number().positive().optional(), usul: z.enum(['kod_nom', 'kod']).optional(), faqat_narxsiz: z.boolean().optional().describe('standart true'),
    }).optional(),
    korsat: korsatS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const n = a.korsat ?? 10;
    if (!a.narxlar?.length && !a.nusxa) throw new Error('`narxlar` yoki `nusxa` bering.');
    let guruh = new Map<number, Map<number, number | null>>();
    if (a.narxlar?.length) {
      const ids = a.narxlar.map((x) => x.qator_id);
      const ob = await mu.oqish((m) => m.query<{ id: number; obyekt_id: number }>('select id, obyekt_id from public.t2_qator where id = any($1::bigint[])', [ids]));
      const xar = new Map(ob.rows.map((r) => [Number(r.id), Number(r.obyekt_id)]));
      const yoq = ids.filter((id) => !xar.has(id));
      if (yoq.length) throw new Error(`qatorlar topilmadi: ${yoq.slice(0, 20).join(', ')}`);
      for (const x of a.narxlar) { const o = xar.get(x.qator_id)!; const g = guruh.get(o) ?? new Map(); g.set(x.qator_id, x.narx); guruh.set(o, g); }
    }
    if (a.nusxa) for (const o of a.nusxa.obyekt_idlar) if (!guruh.has(o)) guruh.set(o, new Map());
    guruh = new Map([...guruh].sort((x, y) => x[0] - y[0]));
    const natijalar = await harBiri([...guruh.keys()], (id) => mu.yozish({ tool: 'narx_tuzat', args: { ...a, obyekt_id: id }, dryRun: dry, obyektId: id, izoh: a.sabab }, async (m, ogoh) => {
      const ob = await obyektBormi(m, id);
      if (ob.kompaniya_id != null) await azoTekshir(m, Number(ob.kompaniya_id), aktor);
      const narx = new Map(guruh.get(id)!);
      let nusxaStat: Record<string, unknown> | undefined;
      if (a.nusxa?.obyekt_idlar.includes(id)) {
        const faqatNarxsiz = a.nusxa.faqat_narxsiz !== false;
        const maqsad = (await m.query<TQ>(`select ${TQ_USTUN} from public.t2_qator where obyekt_id = $1 and coalesce(versiya_holat,'faol') = 'faol' and tur in ('rs','mat','ob') ${faqatNarxsiz ? 'and narx is null' : ''}`, [id])).rows;
        const src = a.nusxa.manba_obyekt_id ?? id;
        if (src !== id) {
          const so = await obyektBormi(m, src);
          if (so.kompaniya_id !== ob.kompaniya_id) throw new Error(`manba obyekt #${src} boshqa kompaniyada.`);
        }
        const manba = (await m.query<TQ>(`select ${TQ_USTUN} from public.t2_qator where obyekt_id = $1 and tur in ('rs','mat','ob') and narx is not null and ${src === id ? "coalesce(versiya_holat,'faol') <> 'faol'" : "coalesce(versiya_holat,'faol') = 'faol'"}`, [src])).rows;
        const r = narxNusxa(maqsad.filter((q) => !narx.has(q.id)), manba, { koef: a.nusxa.koef, usul: a.nusxa.usul });
        for (const x of r.narxlar) narx.set(x.qator_id, x.narx);
        nusxaStat = { manba_obyekt_id: src, manba_qatorlar: manba.length, maqsad: maqsad.length, topildi: r.narxlar.length, noaniq: r.noaniq.length, topilmadi: r.topilmadi.length };
      }
      if (!narx.size) return { nom: qisqa(ob.nom, 50), ozgardi: 0, ...(nusxaStat ? { nusxa: nusxaStat } : {}), sabab: 'o\'zgartiriladigan qator yo\'q' };
      const ids = [...narx.keys()];
      const oldinQ = (await m.query<TQ & { versiya_holat?: string | null }>(`select ${TQ_USTUN}, versiya_holat from public.t2_qator where id = any($1::bigint[]) and obyekt_id = $2 for update`, [ids, id])).rows;
      const notogri = oldinQ.filter((q) => !['rs', 'mat', 'ob'].includes(q.tur));
      if (notogri.length) throw new Error(`faqat rs/mat/ob narxi tuzatiladi; boshqa tur: ${notogri.slice(0, 10).map((q) => `#${q.id}(${q.tur})`).join(', ')}`);
      if (oldinQ.length !== ids.length) throw new Error('ba\'zi qatorlar bu obyektga tegishli emas');
      // 20270212000400: almashtirilgan (zamena bilan yopilgan/qoplangan yoki nofaol) qatorga narx yozilmaydi - zamena qatorini tuzating.
      if (await zamenaPredikatBor(m)) {
        const almashgan = (await m.query<{ id: number }>('select id from unnest($1::bigint[]) as id where public.t2_zamena_almashtirilgan_mi_v1(id)', [ids])).rows.map((r) => Number(r.id));
        if (almashgan.length) throw new Error(`ALMASHTIRILGAN_QATOR — ${almashgan.length} ta qator zamena bilan almashtirilgan (yoki nofaol): ${almashgan.slice(0, 20).map((i) => `#${i}`).join(', ')}. Asl qator narxi tuzatilmaydi; narxni zamena qatorida (replaces_line_id shu qatorga ko'rsatadi) tuzating.`);
      }
      const nofaol = oldinQ.filter((q) => q.versiya_holat != null && q.versiya_holat !== 'faol');
      if (nofaol.length) ogoh.push(`DIQQAT: ${nofaol.length} ta eski/almashtirilgan versiya qatori (${nofaol.slice(0, 5).map((q) => `#${q.id}`).join(', ')}) tanlandi — ular faol smetaga kirmaydi.`);
      const nkOldin = await nkOl(m, id);
      const smetaOldin = await smetaSummaServer(m, id);
      const upd = await m.query<{ id: number; narx: number | null; summa: number | null }>(
        `update public.t2_qator q set narx = v.narx, summa = case when q.hajm is null or v.narx is null then null else round(q.hajm * v.narx, 2) end
           from (select unnest($1::bigint[]) as id, unnest($2::numeric[]) as narx) v
          where q.id = v.id and q.obyekt_id = $3 returning q.id, q.narx, q.summa`, [ids, ids.map((i) => narx.get(i)), id]);
      const otalar = [...new Set(oldinQ.map((q) => q.ota_id).filter((x): x is number => x != null))];
      let ishQayta = 0;
      if (otalar.length) {
        const bolalar = (await m.query<{ ota_id: number; summa: number | null }>(`select c.ota_id, c.summa from public.t2_qator c join public.t2_qator p on p.id = c.ota_id
                                                                                  where c.ota_id = any($1::bigint[]) and p.tur = 'bl' and c.tur in ('rs','mat','ob') and coalesce(c.versiya_holat, 'faol') = 'faol'`, [otalar])).rows;
        const xar = new Map<number, Array<{ summa: number | null }>>();
        for (const b of bolalar) { const arr = xar.get(Number(b.ota_id)) ?? []; arr.push({ summa: b.summa == null ? null : Number(b.summa) }); xar.set(Number(b.ota_id), arr); }
        const blId = [...xar.keys()];
        if (blId.length) {
          const r = await m.query(`update public.t2_qator p set summa = v.s from (select unnest($1::bigint[]) as id, unnest($2::numeric[]) as s) v where p.id = v.id and p.obyekt_id = $3 and p.tur = 'bl'`,
            [blId, blId.map((b) => blSumma(xar.get(b)!)), id]);
          ishQayta = r.rowCount ?? 0;
        }
      }
      const asl = oldinQ.filter((q) => !q.qoshimcha && !q.zamena && q.replaces_line_id == null).length;
      if (asl) ogoh.push(`DIQQAT: ${asl} ta asl smeta qatori narxi o'zgardi («asl smeta const» — snapshot_id bilan qaytarish mumkin).`);
      const nkKeyin = await nkOl(m, id);
      const smetaKeyin = await smetaSummaServer(m, id);
      const yangi = new Map(upd.rows.map((r) => [Number(r.id), r]));
      const j = (x: NkRow | null) => x ? { pryamye: x.pryamye, itogo4: x.itogo4, vsego: x.vsego } : null;
      const smetaFarq = smetaOldin || smetaKeyin ? farqQur(smetaOldin, smetaKeyin) : null;
      return {
        nom: qisqa(ob.nom, 50), ozgardi: upd.rowCount, ish_qayta_hisob: ishQayta, ...(nusxaStat ? { nusxa: nusxaStat } : {}),
        jami: { oldin: j(nkOldin), keyin: j(nkKeyin) }, ...(smetaFarq ? { smeta_summa: smetaFarq } : {}),
        ...(n ? { namuna: oldinQ.slice(0, n).map((q) => ({ qator_id: q.id, kod: q.kod, nom: qisqa(q.nom, 50), hajm: q.hajm, narx: [q.narx, yangi.get(q.id)?.narx ?? null], summa: [q.summa, yangi.get(q.id)?.summa ?? null] })) } : {}),
      };
    }));
    return javob(dry, natijalar, { sabab: a.sabab });
  },
});

// ───────────────────────────── 6. bajarilmadi ─────────────────────────────

export const bajarilmadi = tool({
  nom: 'bajarilmadi',
  tavsif: '«Bajarilmadi» belgisi (asl smetaga tegmaydigan qoplama): amal "belgila" — t2_bajarilmadi_belgila_v1 (qatorlar [{qator_id, hajm?}] yoki qator_idlar; `sabab_kod`: '
    + `${SABAB_KODLAR.join('|')}; boshqa → sabab_izoh majburiy), `
    + '`faktni_nol:true` — avval mavjud to\'g\'ridan fakt −delta bilan nolga (t2_fakt_yoz_v2); amal "bekor" — t2_bajarilmadi_bekor_v1 (`bekor_idlar` yoki qator_idlar bo\'yicha faol belgilar). F2 qoralama yaratishda belgili qatorlar olinmaydi.',
  kirish: {
    obyekt_id: obyektIdS, amal: z.enum(['belgila', 'bekor']).optional().describe('standart belgila'),
    qatorlar: z.array(z.object({ qator_id: z.number().int().positive(), hajm: z.number().min(0).optional() })).max(2000).optional(),
    qator_idlar: z.array(z.number().int().positive()).max(2000).optional(),
    sabab_kod: z.enum(SABAB_KODLAR).optional(), sabab_izoh: z.string().max(1000).optional(), sana: sanaS.optional(),
    sabab: z.string().max(1000).optional().describe('MAJBURIY (≥3 belgi; berilmasa sabab_izoh olinadi): nima uchun — audit jurnaliga yoziladi'),
    hujjat_id: z.number().int().positive().optional(), zamena_qator_id: z.number().int().positive().optional(),
    faktni_nol: z.boolean().optional(), bekor_idlar: z.array(z.number().int().positive()).max(2000).optional(),
    operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const asos = a.operation_id ?? randomUUID();
    const amal = a.amal ?? 'belgila';
    const sabab = sababTekshir(a.sabab ?? a.sabab_izoh, 'bajarilmadi');
    return mu.yozish({ tool: 'bajarilmadi', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `${amal} ${a.sabab_kod ?? ''}`, sabab, sababMajburiy: true }, async (m, ogoh) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      if (!(await jadvalBor(m, 'public.t2_qator_bajarilmadi'))) throw new Error('t2_qator_bajarilmadi jadvali bazada yo\'q (migratsiya 20261106880000 qo\'llanmagan).');
      const k = Number(ob.kompaniya_id);
      if (amal === 'bekor') {
        let ids = a.bekor_idlar ?? [];
        if (!ids.length && a.qator_idlar?.length) ids = (await m.query<{ id: number }>("select id from public.t2_qator_bajarilmadi where obyekt_id = $1 and qator_id = any($2::bigint[]) and holat = 'faol'", [a.obyekt_id, a.qator_idlar])).rows.map((r) => Number(r.id));
        if (!ids.length) throw new Error('bekor qilinadigan faol belgi topilmadi (bekor_idlar yoki qator_idlar bering).');
        for (const id of ids) await rpcOk(m, 't2_bajarilmadi_bekor_v1', { p_kompaniya_id: k, p_actor_id: aktor, p_id: id, p_sabab: a.sabab_izoh ?? null, p_operation_id: uuidHosila(asos, `bekor:${id}`) }, aktor);
        return { amal, bekor_qilindi: ids.length };
      }
      const qatorlar = a.qatorlar ?? (a.qator_idlar ?? []).map((qator_id) => ({ qator_id }));
      if (!qatorlar.length) throw new Error('`qatorlar` yoki `qator_idlar` bering.');
      if (!a.sabab_kod) throw new Error('SABAB_KOD_INVALID — `sabab_kod` majburiy.');
      if (a.sabab_kod === 'boshqa' && !a.sabab_izoh?.trim()) throw new Error('SABAB_IZOH_MAJBURIY — sabab_kod=boshqa uchun sabab_izoh kerak.');
      let fakt: Record<string, unknown> | undefined;
      if (a.faktni_nol) {
        const h = (await m.query<{ j: Record<string, unknown> }>('select to_jsonb(h) as j from public.t2_qator_holat h where h.obyekt_id = $1 and h.qator_id = any($2::bigint[])', [a.obyekt_id, qatorlar.map((q) => q.qator_id)])).rows.map((r) => r.j);
        const f = faktNolYuki(h.map((j) => ({ qator_id: Number(j.qator_id), fakt_hajm: j.fakt_hajm == null ? null : Number(j.fakt_hajm), fakt_manbasi: (j.fakt_manbasi as string) ?? null,
          ...('direct_fakt_hajm' in j ? { direct_fakt_hajm: j.direct_fakt_hajm == null ? null : Number(j.direct_fakt_hajm) } : {}) })));
        for (const o of f.otkazildi.slice(0, 10)) ogoh.push(`#${o.qator_id}: ${o.sabab}`);
        if (f.qatorlar.length) {
          await faktYozOk(m, { p_obyekt_id: a.obyekt_id, p_sana: a.sana ?? new Date().toISOString().slice(0, 10), p_qatorlar: f.qatorlar, p_actor_id: aktor,
            p_operation_id: uuidHosila(asos, 'fakt_nol'), p_izoh: `bajarilmadi: ${a.sabab_kod}`, p_raqam: null, p_actor_label: `mcp:actor:${aktor}` }, aktor);
        }
        fakt = { nolga: f.qatorlar.length, otkazildi: f.otkazildi.length };
      }
      const res = await rpcOk(m, 't2_bajarilmadi_belgila_v1', {
        p_kompaniya_id: k, p_actor_id: aktor, p_obyekt_id: a.obyekt_id, p_qatorlar: qatorlar, p_sabab_kod: a.sabab_kod, p_sabab_izoh: a.sabab_izoh ?? null,
        p_hujjat_id: a.hujjat_id ?? null, p_sana: a.sana ?? null, p_zamena_qator_id: a.zamena_qator_id ?? null, p_operation_id: uuidHosila(asos, 'belgila'),
      }, aktor);
      return { amal, yaratildi: res.yaratildi ?? null, otkazildi: res.otkazildi ?? null, ...(fakt ? { fakt } : {}) };
    });
  },
});

// ───────────────────────────── 7. qoshimcha_ish ─────────────────────────────

export const qoshimchaIsh = tool({
  nom: 'qoshimcha_ish',
  tavsif: 'Qo\'shimcha (smetadan tashqari) ish + resurslari (t2_ish_abc_saqla_v1, command additional): `ish {nom, birlik, hajm, kod?}`, '
    + '`resurslar [{nom, birlik, kat?, norma? (ish birligiga) | hajm?, narx?, narx_manba?, kod?}]` (≤60; norma bo\'lsa rs, aks holda mat/ob), ixtiyoriy `fakt_hajm` + `sana`. '
    + '`ota_qator_id` MAJBURIY (to\'g\'ri bo\'lim yoki bog\'liq ish; «СМЕТАДАН ТАШҚАРИ» bo\'limi ochilmaydi). Avval mavjud smeta normasi → `zamena` → oxirgi chora qo\'shimcha; bog\'liq qatordan keyin joylash va nusxa — `ish_qosh`. `sabab` majburiy. Preview: taxminiy summa.',
  kirish: {
    obyekt_id: obyektIdS, ota_qator_id: z.number().int().positive().optional(),
    ish: z.object({ nom: z.string().min(1).max(1000), birlik: z.string().min(1).max(50), hajm: z.number().positive(), kod: z.string().max(100).optional() }),
    resurslar: z.array(z.object({
      nom: z.string().min(1).max(1000), birlik: z.string().min(1).max(50), kat: z.enum(KAT).optional(), norma: z.number().positive().optional(), hajm: z.number().positive().optional(),
      narx: z.number().min(0).optional(), narx_manba: z.string().max(40).optional(), kod: z.string().max(100).optional(),
    })).max(60).optional(),
    fakt_hajm: z.number().positive().optional(), sana: sanaS.optional(), sabab: z.string().min(3).max(1000), operation_id: opS, dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run);
    // Egasi qoidasi (2026-11-30): qo'shimcha ish «СМЕТАДАН ТАШҚАРИ» bo'limiga TASHLANMAYDI — tegishli bo'lim ostida.
    if (a.ota_qator_id == null) throw new Error('OTA_QATOR_KERAK — qo\'shimcha ish tegishli BO\'LIM (rz) ostiga qo\'shiladi: `ota_qator_id` bering («СМЕТАДАН ТАШҚАРИ» bo\'limi ochilmaydi). Bog\'liq qatordan keyin joylash va nusxa uchun — `ish_qosh`; avval mavjud smeta normasi yoki `zamena` ni tekshiring (`ish_top`).');
    for (const [i, r] of (a.resurslar ?? []).entries()) if (r.norma == null && r.hajm == null) throw new Error(`resurs ${i + 1}: norma yoki hajm kerak`);
    return mu.yozish({ tool: 'qoshimcha_ish', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: a.ish.nom.slice(0, 100) }, async (m) => {
      const ob = await obyektBormi(m, a.obyekt_id);
      const parent = (await m.query<{ versiya: number }>(
        "select versiya, tur from public.t2_qator where id = $1 and obyekt_id = $2 and tur in ('rz','bl') and versiya_holat = 'faol'",
        [a.ota_qator_id, a.obyekt_id],
      )).rows[0];
      if (!parent) throw new Error('PARENT_SECTION_REQUIRED — shu obyektning faol bo‘limini tanlang');
      const versiya = Number(parent.versiya);
      const oldinSmeta = await smetaSummaServer(m, a.obyekt_id);
      const res = await rpcOk(m, 't2_ish_abc_saqla_v1', {
        p_actor_id: aktor, p_kompaniya_id: Number(ob.kompaniya_id), p_obyekt_id: a.obyekt_id, p_command: 'additional', p_ota_qator_id: a.ota_qator_id,
        p_almashtirilayotgan_qator_id: null, p_ish: a.ish, p_resurslar: a.resurslar ?? [], p_fakt_hajm: a.fakt_hajm ?? null, p_sana: a.sana ?? null,
        p_sabab: a.sabab, p_operation_id: a.operation_id ?? randomUUID(), p_kutilgan_versiya: versiya,
      }, aktor);
      const keyinSmeta = await smetaSummaServer(m, a.obyekt_id);
      const smetaFarq = oldinSmeta || keyinSmeta ? farqQur(oldinSmeta, keyinSmeta) : null;
      const t = qoshimchaTaxmin(a.ish.hajm, a.resurslar ?? []);
      return { qator_id: res.qator_id ?? null, resurs_ids: res.resurs_ids ?? [], bolim_id: res.bolim_id ?? null, taxmin_summa_ustamasiz: t.summa, narxsiz_resurs: t.narxsiz, ...(smetaFarq ? { smeta_summa: smetaFarq } : {}), ...(a.fakt_hajm ? { fakt_hajm: a.fakt_hajm } : {}) };
    });
  },
});

// ───────────────────────────── 8. fakt_yoz ─────────────────────────────

export const faktYoz = tool({
  nom: 'fakt_yoz',
  tavsif: 'Fakt yozish (t2_fakt_yoz_v2): `qatorlar [{qator_id, hajm}]` — DELTA (minus — kamaytirish), `sana` (standart bugun), `izoh`, `raqam`. Javob: qator bo\'yicha fakt oldin→keyin (namuna). Narxi NULL qator bo\'lsa — ogohlantirish «narxsiz qator: summa bo\'sh, narx_tuzat bilan narx qo\'ying» (yozuv BLOKLANMAYDI; narx 0 narxsiz emas).',
  kirish: {
    obyekt_id: obyektIdS, sana: sanaS.optional(),
    qatorlar: z.array(z.object({ qator_id: z.number().int().positive(), hajm: z.number().refine((v) => v !== 0, 'hajm 0 bo\'lmasin') })).min(1).max(5000),
    izoh: z.string().max(500).optional(), raqam: z.string().max(100).optional(), korsat: korsatS, operation_id: opS, dry_run: dryRunT,
    sabab: z.string().max(1000).optional().describe('MINUS (manfiy hajm) bo\'lsa MAJBURIY (≥3 belgi): nima uchun kamaytirilyapti — audit jurnaliga yoziladi'),
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak(); const dry = quruq(a.dry_run); const n = a.korsat ?? 10;
    const minusBor = a.qatorlar.some((q) => q.hajm < 0);
    const sabab = minusBor ? sababTekshir(a.sabab, 'fakt_yoz (minus hajm)') : (a.sabab?.trim() || null);
    return mu.yozish({ tool: 'fakt_yoz', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: a.izoh, sabab, sababMajburiy: minusBor }, async (m, ogoh) => {
      await obyektBormi(m, a.obyekt_id);
      const ids = a.qatorlar.map((q) => q.qator_id);
      const oq = async () => new Map((await m.query<{ qator_id: number; nom: string | null; fakt_hajm: number | null }>('select qator_id, nom, fakt_hajm from public.t2_qator_holat where obyekt_id = $1 and qator_id = any($2::bigint[])', [a.obyekt_id, ids])).rows.map((r) => [Number(r.qator_id), r]));
      const oldin = await oq();
      const yoq = ids.filter((id) => !oldin.has(id));
      if (yoq.length) throw new Error(`qatorlar bu obyektda yo'q: ${yoq.slice(0, 20).join(', ')}`);
      const res = await faktYozOk(m, { p_obyekt_id: a.obyekt_id, p_sana: a.sana ?? new Date().toISOString().slice(0, 10), p_qatorlar: a.qatorlar, p_actor_id: aktor,
        p_operation_id: a.operation_id ?? randomUUID(), p_izoh: a.izoh ?? null, p_raqam: a.raqam ?? null, p_actor_label: `mcp:actor:${aktor}` }, aktor);
      const keyin = await oq();
      // Narxsiz qator (narx NULL): fakt yoziladi (BLOKLANMAYDI), summa bo'sh — server (t2_fakt_yoz_v2) qaytargan ogohlantirish chiqariladi. Narx 0 — narxsiz emas.
      const narxsiz = Number(res.narxsiz_soni) > 0 ? Number(res.narxsiz_soni) : 0;
      const narxsizQ = Array.isArray(res.narxsiz_qatorlar) ? (res.narxsiz_qatorlar as Array<{ qator_id: number; nom?: string | null }>) : [];
      if (narxsiz) ogoh.push(`narxsiz qator: summa bo'sh, narx_tuzat bilan narx qo'ying — ${narxsiz} ta (${narxsizQ.slice(0, 10).map((x) => `#${x.qator_id}`).join(', ')}${narxsiz > 10 ? ', …' : ''})`);
      // MINUS juft: asos qatorga fakt yozilsa, DB (t2_fakt_yoz) uning «normaga keltirish» juftini ulush bo'yicha shu aktga qo'shadi.
      const minusJuft = Number(res.minus_juft_soni) > 0 ? Number(res.minus_juft_soni) : 0;
      if (minusJuft) ogoh.push(`MINUS juft: ${minusJuft} qator (normaga keltirish + bolalari) asos ulushi bo'yicha avtomatik fakt oldi (izoh «minus juft»).`);
      return { akt_id: res.akt_id ?? null, qatorlar: a.qatorlar.length, ...(minusJuft ? { minus_juft_soni: minusJuft } : {}), ...(narxsiz ? { narxsiz_soni: narxsiz, narxsiz_qatorlar: narxsizQ.slice(0, 50) } : {}), ...(n ? { namuna: a.qatorlar.slice(0, n).map((q) => ({ qator_id: q.qator_id, nom: qisqa(oldin.get(q.qator_id)?.nom, 50), delta: q.hajm, fakt: [oldin.get(q.qator_id)?.fakt_hajm ?? null, keyin.get(q.qator_id)?.fakt_hajm ?? null] })) } : {}) };
    });
  },
});

// ───────────────────────────── 9. yoyilma ─────────────────────────────

const pulM = (x: number | null | undefined) => (x == null ? '—' : Math.round(x).toLocaleString('ru-RU').replace(/ /g, ' '));

export const yoyilma = tool({
  nom: 'yoyilma',
  tavsif: 'Obyekt(lar) yoki shartnoma bo\'yicha pul yoyilmasi: fakt / F2-mumkin (fakt qoldig\'i × smeta narxi yoki override; «bajarilmadi» chiqarilgan) / F2 qoralama (jarayondagi) / F2 tasdiqlangan — '
    + 'har biri ustamasiz, ustamali (ИТОГО-4) va QQS bilan (t2_obyekt_nakrutka kf_*). «Summa qayerdan» jadvali. Javob — ixcham markdown jadval + jami; `batafsil:true` — obyektlar JSON.',
  kirish: {
    obyekt_idlar: obyektlarS.optional(), shartnoma_id: z.number().int().positive().optional(),
    narx_override: z.record(z.string().regex(/^\d+$/), z.number().min(0)).optional().describe('{qator_id: narx} — fakt va F2-mumkin uchun'),
    batafsil: z.boolean().optional(),
  },
  yozadi: false,
  bajar: async (a, mu: Muhit) => mu.oqish(async (m) => {
    let ids = a.obyekt_idlar ?? [];
    if (a.shartnoma_id) ids = [...new Set([...ids, ...(await m.query<{ obyekt_id: number }>("select obyekt_id from public.t2_shartnoma_bog where shartnoma_id = $1 and holat = 'faol' order by obyekt_id", [a.shartnoma_id])).rows.map((r) => Number(r.obyekt_id))])];
    if (!ids.length) throw new Error('obyekt_idlar yoki shartnoma_id bering (shartnomada faol obyekt yo\'q).');
    const ov = a.narx_override ?? {};
    const baj = await jadvalBor(m, 'public.t2_qator_bajarilmadi');
    const obs: Array<Record<string, unknown> & { nom: string; f: Uch; mu: Uch; q: Uch; t: Uch }> = [];
    for (const id of ids) {
      const ob = await obyektBormi(m, id);
      const rows = (await m.query<{ id: number; kat: string | null; fakt_hajm: number | null; fakt_summa: number | null; mumkin: number | null; smeta_narx: number | null; baj: boolean }>(
        `select q.id, q.kat, h.fakt_hajm, h.fakt_summa, h.f2_mumkin_hajm as mumkin, h.smeta_narx,
                ${baj ? "exists (select 1 from public.t2_qator_bajarilmadi b where b.qator_id = q.id and b.holat = 'faol')" : 'false'} as baj
           from public.t2_qator q join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = $1
          where q.obyekt_id = $1 and coalesce(q.versiya_holat,'faol') = 'faol' and q.tur in ('rs','mat','ob')`, [id])).rows;
      const fK = new Kesim(); const mK = new Kesim(); let bajSoni = 0;
      for (const r of rows) {
        const o = ov[String(r.id)];
        const fh = r.fakt_hajm == null ? null : Number(r.fakt_hajm);
        if (fh != null && Math.abs(fh) > 1e-9) fK.qosh(r.kat, o != null ? y2(fh * o) : r.fakt_summa);
        const mh = r.mumkin == null ? 0 : Number(r.mumkin);
        if (Math.abs(mh) > 1e-6) {
          if (r.baj) { bajSoni++; continue; }
          const nr = o ?? (r.smeta_narx == null ? null : Number(r.smeta_narx));
          mK.qosh(r.kat, nr == null ? null : y2(mh * nr));
        }
      }
      const akt = (await m.query<{ id: number; lc: string; kat: string | null; s: number | null }>(
        `select a.id, coalesce(a.lifecycle_status,'draft') as lc, q.kat, aq.certified_amount as s
           from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id join public.t2_qator q on q.id = aq.qator_id
          where a.obyekt_id = $1 and a.tur = 'f2' and coalesce(a.holat,'') <> 'bekor' and coalesce(a.lifecycle_status,'draft') not in ('cancelled','superseded')
            and q.tur in ('rs','mat','ob')`, [id])).rows;
      const qK = new Kesim(); const tK = new Kesim(); const qAkt = new Set<number>(); const tAkt = new Set<number>();
      for (const x of akt) { if (x.lc === 'approved') { tK.qosh(x.kat, x.s); tAkt.add(Number(x.id)); } else { qK.qosh(x.kat, x.s); qAkt.add(Number(x.id)); } }
      const nk = await nkOl(m, id);
      obs.push({ obyekt_id: id, nom: qisqa(ob.nom, 40), f: uch(fK, nk), mu: uch(mK, nk), q: { ...uch(qK, nk) }, t: uch(tK, nk), qoralama_akt: qAkt.size, tasdiq_akt: tAkt.size, bajarilmadi_qator: bajSoni, nk_manba: nk?.nk_manba ?? null });
    }
    const qoshUch = (xs: Uch[]): Uch => {
      const s = (k: 'ustamasiz' | 'ustamali' | 'qqs_bilan') => (xs.every((x) => x[k] == null) ? null : xs.some((x) => x[k] == null && x.ustamasiz != null) ? null : y2(xs.reduce((t, x) => t + (x[k] ?? 0), 0)));
      return { ustamasiz: s('ustamasiz'), ustamali: s('ustamali'), qqs_bilan: s('qqs_bilan'), narxsiz_soni: xs.reduce((t, x) => t + x.narxsiz_soni, 0) };
    };
    const jami = { fakt: qoshUch(obs.map((o) => o.f)), f2_mumkin: qoshUch(obs.map((o) => o.mu)), f2_qoralama: qoshUch(obs.map((o) => o.q)), f2_tasdiqlangan: qoshUch(obs.map((o) => o.t)) };
    const satr = (nom: string, f: Uch, mm: Uch, q: Uch, t: Uch) => `| ${nom} | ${pulM(f.ustamali)} | ${pulM(mm.ustamasiz)} / ${pulM(mm.ustamali)} / ${pulM(mm.qqs_bilan)}${mm.narxsiz_soni ? ` (narxsiz ${mm.narxsiz_soni})` : ''} | ${pulM(q.ustamali)} | ${pulM(t.ustamali)} / ${pulM(t.qqs_bilan)} |`;
    const jadval = ['| obyekt | fakt ustamali | F2-mumkin ustamasiz / ustamali / QQS bilan | F2 qoralama ustamali | F2 tasdiq ustamali / QQS bilan |', '|---|---|---|---|---|',
      ...obs.map((o) => satr(`#${o.obyekt_id} ${o.nom}`, o.f, o.mu, o.q, o.t)), ...(obs.length > 1 ? [satr('**JAMI**', jami.fakt, jami.f2_mumkin, jami.f2_qoralama, jami.f2_tasdiqlangan)] : [])].join('\n');
    return {
      jadval, jami,
      ...(a.batafsil ? { obyektlar: obs.map(({ f, mu: mm, q, t, ...r }) => ({ ...r, fakt: f, f2_mumkin: mm, f2_qoralama: q, f2_tasdiqlangan: t })) } : {}),
      izoh: 'so\'m, QQS siz (ustamasiz/ustamali) va QQS bilan; ustama — t2_obyekt_nakrutka kf_* (smeta podvali/shartnoma). null/— — noma\'lum (0 emas). F2-mumkin — fakt qoldig\'i × smeta narxi (override ustun).',
    };
  }),
});

export const ISH_OQIMI_TOOLLAR = [yoyilma, f2QoralamaYarat, f2Holat, f2QoralamaTahrir, podvalTahrir, narxTuzat, bajarilmadi, qoshimchaIsh, faktYoz];
