/**
 * AOSR yadrosi amallari (20270212003000/003100): tahrir (dry_run), seriya + qo'lda raqam, blank/komissiya shabloni, sinov aktlari,
 * ommaviy qoralama (AOSR / АУ / sinov), ИС varag'i havolasi va o'qish ko'rinishlari. `aosr` toolining qo'shimcha amallari; mantiq bazadagi RPC larda.
 */
import { randomUUID } from 'node:crypto';
import type { Mijoz } from '../db';
import { obyektBormi } from '../malumot';
import { azoTekshir, rpcOk } from './ish-oqimi';

type Doira = number[] | null | undefined;
export type YadroKirish = {
  obyekt_id?: number; aosr_id?: number; operation_id?: string;
  // tahrir
  ish_nomi?: string; ish_tavsifi?: string | null; materiallar?: unknown; loyiha_hujjati?: string | null; loyiha_tashkiloti?: string | null;
  keyingi_ishlar?: string | null; chetlanishlar?: string | null; boshlanish_sana?: string | null; tugash_sana?: string | null; sana?: string | null;
  komissiya?: unknown[]; blank_varianti?: string; raqam?: string | null; seriya?: string | null; subpudratchi_nom?: string | null; asos_aosr_id?: number | null;
  izoh?: string | null; bajarilgan?: string | null; kutilgan_versiya?: number;
  // seriya
  seriya_kod?: string; seriya_nom?: string; tur?: string; seriya_izoh?: string;
  // shablon
  ochir?: boolean; qollash?: boolean;
  // sinov / sxema / qoralama
  sinov?: Record<string, unknown>; sxema?: unknown[]; varaq_kod?: string; aktlar?: unknown[];
  // sinx: generator «Akt generator» REYESTR qatorlari
  qatorlar?: unknown[]; yarat?: boolean;
};

export const AOSR_YADRO_OQISH = ['seriya_royxat', 'sxema_holat'] as const;
export const AOSR_YADRO_YOZISH = ['tahrir', 'seriya_yoz', 'shablon', 'sinov', 'sxema_bogla', 'sinx'] as const;
export type AosrYadroAmal = (typeof AOSR_YADRO_OQISH)[number] | (typeof AOSR_YADRO_YOZISH)[number];

/** `tahrir` da berilgan (undefined bo'lmagan) maydonlar -> RPC `p_maydon` (null — maydonni tozalash). */
const TAHRIR_MAYDONLAR = ['ish_nomi', 'ish_tavsifi', 'materiallar', 'loyiha_hujjati', 'loyiha_tashkiloti', 'keyingi_ishlar', 'chetlanishlar', 'boshlanish_sana', 'tugash_sana',
  'sana', 'komissiya', 'blank_varianti', 'raqam', 'seriya', 'subpudratchi_nom', 'asos_aosr_id', 'izoh', 'bajarilgan'] as const;
export function tahrirMaydon(a: YadroKirish): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of TAHRIR_MAYDONLAR) if (a[k] !== undefined) o[k] = a[k];
  return o;
}

const ruxsatDoira = (doira: Doira, kid: number) => {
  if (doira && !doira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
};

async function aktOl(m: Mijoz, aosrId: number) {
  const r = (await m.query<{ id: number; obyekt_id: number; kompaniya_id: number; raqam: string | null }>(
    'select id, obyekt_id, kompaniya_id, raqam from public.t2_aosr where id = $1', [aosrId])).rows[0];
  if (!r) throw new Error(`AOSR #${aosrId} topilmadi.`);
  return r;
}

/** `mu.yozish` uchun obyekt aniqlash (audit/snapshot). */
export async function aosrYadroObyektId(m: Mijoz, a: YadroKirish): Promise<number> {
  if (a.obyekt_id) return a.obyekt_id;
  if (a.aosr_id) return Number((await aktOl(m, a.aosr_id)).obyekt_id);
  throw new Error('`obyekt_id` yoki `aosr_id` majburiy.');
}

/** Faqat o'qish: seriyalar (raqam bo'shliqlari bilan) va «qaysi ИС pozitsiyani qaysi aktlar yopgan». */
export async function aosrYadroOqish(m: Mijoz, amal: (typeof AOSR_YADRO_OQISH)[number], a: YadroKirish, aktor: number, doira: Doira) {
  if (!a.obyekt_id) throw new Error(`amal="${amal}" uchun \`obyekt_id\` majburiy.`);
  const ob = await obyektBormi(m, a.obyekt_id);
  const kid = Number(ob.kompaniya_id);
  ruxsatDoira(doira, kid);
  await azoTekshir(m, kid, aktor);
  const q = amal === 'seriya_royxat'
    ? m.query<{ r: Record<string, unknown> }>('select public.t2_aosr_seriya_royxat_v1($1::bigint, $2::bigint, $3::bigint) as r', [aktor, kid, a.obyekt_id])
    : m.query<{ r: Record<string, unknown> }>('select public.t2_aosr_ijro_holat_v1($1::bigint, $2::bigint, $3::bigint, $4::text) as r', [aktor, kid, a.obyekt_id, a.varaq_kod ?? null]);
  const r = (await q).rows[0]?.r;
  if (!r || r.ok === false) throw new Error(`${amal}: ${JSON.stringify(r ?? 'javob yo\'q')}`);
  return { obyekt_id: a.obyekt_id, obyekt_nom: ob.nom, ...r };
}

/** Yozuvchi amallar (mu.yozish ichida; dry_run = RPC preview + tranzaksiya ROLLBACK). */
export async function aosrYadroYoz(m: Mijoz, amal: (typeof AOSR_YADRO_YOZISH)[number], a: YadroKirish, aktor: number, doira: Doira, quruq: boolean) {
  const op = a.operation_id ?? randomUUID();
  if (amal === 'tahrir') {
    if (!a.aosr_id) throw new Error('amal="tahrir" uchun `aosr_id` majburiy.');
    const maydon = tahrirMaydon(a);
    if (!Object.keys(maydon).length) throw new Error('amal="tahrir" uchun kamida bitta maydon bering (ish_tavsifi, materiallar, loyiha_hujjati, keyingi_ishlar, chetlanishlar, boshlanish_sana, tugash_sana, komissiya, ...).');
    const akt = await aktOl(m, a.aosr_id);
    const kid = Number(akt.kompaniya_id);
    ruxsatDoira(doira, kid);
    await azoTekshir(m, kid, aktor);
    const res = await rpcOk(m, 't2_aosr_tahrir_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_aosr_id: Number(akt.id), p_maydon: maydon,
      p_kutilgan_versiya: a.kutilgan_versiya ?? null, p_dry_run: quruq, p_operation_id: quruq ? null : op }, aktor);
    return { aosr_id: Number(akt.id), raqam: akt.raqam, obyekt_id: Number(akt.obyekt_id), natija: res };
  }
  if (amal === 'sinov' || amal === 'sxema_bogla') {
    if (!a.aosr_id) throw new Error(`amal="${amal}" uchun \`aosr_id\` majburiy.`);
    if (amal === 'sinov' && !a.sinov && !a.asos_aosr_id) throw new Error('amal="sinov" uchun `sinov` (sinov_turi, r_ishchi, r_sinov, ushlab_turish_daq, bosim_tushishi, manometr_no, qiyoslash_muddati, natija) yoki `asos_aosr_id` majburiy.');
    if (amal === 'sxema_bogla' && !a.sxema?.length) throw new Error('amal="sxema_bogla" uchun `sxema` [{varaq_kod, pozitsiya, hajm_natural, birlik}] majburiy.');
    const akt = await aktOl(m, a.aosr_id);
    const kid = Number(akt.kompaniya_id);
    ruxsatDoira(doira, kid);
    await azoTekshir(m, kid, aktor);
    const res = amal === 'sinov'
      ? await rpcOk(m, 't2_aosr_sinov_yoz_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_aosr_id: Number(akt.id), p_sinov: a.sinov ?? null, p_asos_aosr_id: a.asos_aosr_id ?? null, p_operation_id: op }, aktor)
      : await rpcOk(m, 't2_aosr_ijro_bogla_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_aosr_id: Number(akt.id), p_bog: a.sxema, p_operation_id: op }, aktor);
    return { aosr_id: Number(akt.id), raqam: akt.raqam, obyekt_id: Number(akt.obyekt_id), natija: res };
  }
  // seriya_yoz / shablon: obyekt darajasida
  if (!a.obyekt_id) throw new Error(`amal="${amal}" uchun \`obyekt_id\` majburiy.`);
  const ob = await obyektBormi(m, a.obyekt_id);
  const kid = Number(ob.kompaniya_id);
  ruxsatDoira(doira, kid);
  await azoTekshir(m, kid, aktor);
  if (amal === 'sinx') {
    if (!a.qatorlar?.length) throw new Error('amal="sinx" uchun `qatorlar` [{act_id, act_number, comm_status, seriya?, work_name, start_date, end_date, pdf_url}] majburiy (generator REYESTR qatorlari, 1-2000).');
    const res = await rpcOk(m, 't2_aosr_reestr_sinx_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_obyekt_id: a.obyekt_id, p_qatorlar: a.qatorlar,
      p_yarat: a.yarat === true, p_dry_run: quruq, p_operation_id: quruq ? null : op }, aktor);
    return { obyekt_id: a.obyekt_id, obyekt_nom: ob.nom, natija: res };
  }
  if (amal === 'seriya_yoz') {
    if (!a.seriya_kod || !a.seriya_nom) throw new Error('amal="seriya_yoz" uchun `seriya_kod` va `seriya_nom` majburiy.');
    const res = await rpcOk(m, 't2_aosr_seriya_yoz_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_obyekt_id: a.obyekt_id, p_kod: a.seriya_kod, p_nom: a.seriya_nom,
      p_subpudratchi_nom: a.subpudratchi_nom ?? null, p_tur: a.tur ?? null, p_izoh: a.seriya_izoh ?? null, p_operation_id: op }, aktor);
    return { obyekt_id: a.obyekt_id, natija: res };
  }
  if (!a.ochir && !a.blank_varianti) throw new Error('amal="shablon" uchun `blank_varianti` (subpudratchili|subpudratchisiz) va `komissiya` majburiy (yoki `ochir:true`).');
  const res = await rpcOk(m, 't2_aosr_shablon_yoz_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_obyekt_id: a.obyekt_id, p_subpudratchi_nom: a.subpudratchi_nom ?? null,
    p_blank_varianti: a.blank_varianti ?? null, p_komissiya: a.komissiya ?? null, p_ochir: a.ochir === true, p_qollash: a.qollash === true, p_operation_id: op }, aktor);
  return { obyekt_id: a.obyekt_id, natija: res };
}

/** Ommaviy qoralama v2 (`qoralama_yarat` + `aktlar`): AOSR / АУ / sinov; seriya, qo'lda raqam, qator yoki ИС ga natural hajm. */
export async function aosrQoralamaV2(m: Mijoz, a: YadroKirish, aktor: number, doira: Doira) {
  if (!a.obyekt_id || !a.aktlar?.length) throw new Error('`aktlar` bilan qoralama uchun `obyekt_id` va `aktlar` majburiy.');
  const ob = await obyektBormi(m, a.obyekt_id);
  const kid = Number(ob.kompaniya_id);
  ruxsatDoira(doira, kid);
  await azoTekshir(m, kid, aktor);
  const res = await rpcOk(m, 't2_aosr_qoralama_v2', { p_actor_id: aktor, p_kompaniya_id: kid, p_obyekt_id: a.obyekt_id, p_aktlar: a.aktlar,
    p_operation_id: a.operation_id ?? randomUUID(), p_kim: `mcp:actor:${aktor}` }, aktor);
  return { obyekt_id: a.obyekt_id, natija: res };
}
