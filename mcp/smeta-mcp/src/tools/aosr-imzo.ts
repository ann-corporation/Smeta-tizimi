/**
 * AOSR imzo/PDF amallari (20270212000900): sana muammolari (A3), bo'sh komissiyani imzochilardan to'ldirish (A4),
 * aktga PDF/imzolangan skan biriktirish (A5). `aosr` toolining qo'shimcha amallari; mantiq bazadagi RPC larda.
 * Fayl baytlarini MCP yuklamaydi: fayl avval saytda (Disk / hujjat maydoni) saqlanadi, bu yerda faqat `document_id` bog'lanadi.
 */
import { randomUUID } from 'node:crypto';
import type { Mijoz } from '../db';
import { obyektBormi } from '../malumot';
import { azoTekshir, rpcOk } from './ish-oqimi';

type Doira = number[] | null | undefined;
type Kirish = {
  obyekt_id?: number; aosr_id?: number; aosr_ids?: number[]; document_id?: number; fayl_tur?: 'pdf' | 'skan'; imzolangan?: boolean;
  muammo_turi?: 'buzuq' | 'teskari' | 'kelajak' | 'sanasiz' | 'hammasi'; limit?: number; operation_id?: string;
};

export const AOSR_IMZO_AMALLAR = ['sana_muammo', 'komissiya_toldir', 'fayl_biriktir'] as const;
export type AosrImzoAmal = (typeof AOSR_IMZO_AMALLAR)[number];

const ruxsatDoira = (doira: Doira, kid: number) => {
  if (doira && !doira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
};

/** A3 (faqat o'qish): teskari / kelajak / sanasiz aktlar ro'yxati. */
export async function aosrSanaMuammo(m: Mijoz, a: Kirish, aktor: number, doira: Doira) {
  if (!a.obyekt_id) throw new Error('amal="sana_muammo" uchun `obyekt_id` majburiy.');
  const ob = await obyektBormi(m, a.obyekt_id);
  const kid = Number(ob.kompaniya_id);
  ruxsatDoira(doira, kid);
  await azoTekshir(m, kid, aktor);
  const r = (await m.query<{ r: Record<string, unknown> }>(
    'select public.t2_aosr_sana_muammo_v1($1::bigint, $2::bigint, $3::bigint, $4::text, $5::integer) as r',
    [aktor, kid, a.obyekt_id, a.muammo_turi ?? 'buzuq', a.limit ?? 200])).rows[0]?.r;
  if (!r || r.ok === false) throw new Error(`t2_aosr_sana_muammo_v1: ${JSON.stringify(r ?? 'javob yo\'q')}`);
  return { obyekt_id: a.obyekt_id, obyekt_nom: ob.nom, ...r };
}

/** A4: bo'sh komissiyani obyekt -> loyiha imzochilaridan to'ldirish (dry_run standart true; yozishda operation_id). */
export async function aosrKomissiyaToldir(m: Mijoz, a: Kirish, aktor: number, doira: Doira, quruq: boolean) {
  if (!a.obyekt_id) throw new Error('amal="komissiya_toldir" uchun `obyekt_id` majburiy.');
  const ob = await obyektBormi(m, a.obyekt_id);
  const kid = Number(ob.kompaniya_id);
  ruxsatDoira(doira, kid);
  await azoTekshir(m, kid, aktor);
  const res = await rpcOk(m, 't2_aosr_komissiya_toldir_v1', {
    p_actor_id: aktor, p_kompaniya_id: kid, p_obyekt_id: a.obyekt_id,
    p_aosr_ids: a.aosr_ids?.length ? [...new Set(a.aosr_ids)] : null, p_dry_run: quruq, p_operation_id: quruq ? null : (a.operation_id ?? randomUUID()),
  }, aktor);
  return { obyekt_id: a.obyekt_id, natija: res };
}

/** A5: aktga PDF yoki imzolangan skan biriktirish (`document_id` — saytda saqlangan hujjat). */
export async function aosrFaylBiriktir(m: Mijoz, a: Kirish, aktor: number, doira: Doira) {
  if (!a.aosr_id || !a.document_id || !a.fayl_tur) throw new Error('amal="fayl_biriktir" uchun `aosr_id`, `document_id` va `fayl_tur` (pdf|skan) majburiy.');
  const akt = (await m.query<{ id: number; kompaniya_id: number; obyekt_id: number; raqam: string | null }>(
    'select id, kompaniya_id, obyekt_id, raqam from public.t2_aosr where id = $1', [a.aosr_id])).rows[0];
  if (!akt) throw new Error(`AOSR #${a.aosr_id} topilmadi.`);
  const kid = Number(akt.kompaniya_id);
  ruxsatDoira(doira, kid);
  await azoTekshir(m, kid, aktor);
  const res = await rpcOk(m, 't2_aosr_fayl_biriktir_v1', {
    p_actor_id: aktor, p_kompaniya_id: kid, p_aosr_id: Number(akt.id), p_document_id: a.document_id, p_tur: a.fayl_tur,
    p_imzolangan: a.imzolangan === true, p_operation_id: a.operation_id ?? randomUUID(),
  }, aktor);
  return { aosr_id: Number(akt.id), raqam: akt.raqam, obyekt_id: Number(akt.obyekt_id), natija: res };
}
