/**
 * yosh-talab.ts — xulosa faqat SHU YOSH uchun kiritilgan talabga qarab chiqariladi (SOF).
 * 28 kun va undan katta — klass kaliti («B25», loyiha talabi). Undan kichik yosh — «B25@7» kabi alohida kalit; yo'q bo'lsa natija ORALIQ:
 * xulosa ham, predpisaniya ham yo'q. Hech qanday foiz yoki norma o'ylab topilmaydi.
 */
import { betonBelgilari } from '../aosr-ilova';
import { kunQosh, sinovBajarildi, type NavbatBandi } from './kub-statistika';

export const LOYIHA_YOSHI = 28;
export const ORALIQ_YOSHLAR = [3, 7, 14] as const;

export function yoshTalab(qiymat: Record<string, string>, yosh: string | undefined, jadval: Record<string, number | string> | null | undefined): { erta: boolean; yosh: number | null; mpa: string } {
  const n = /^\d+$/.test(String(yosh ?? '').trim()) ? Number(yosh) : null;
  if (n == null || n >= LOYIHA_YOSHI) return { erta: false, yosh: n, mpa: '' };
  const klass = betonBelgilari(qiymat.marka_sinf).sinf;
  const v = klass ? jadval?.[`${klass}@${n}`] : null;
  return { erta: true, yosh: n, mpa: v == null ? '' : String(v) };
}

type JurnalNamuna = { quyish_sana: string; sinov7_id: number | null; sinov28_id: number | null; sinov7_natija?: string | null; sinov28_natija?: string | null; protokol7_id?: number | null; protokol28_id?: number | null; oraliq?: Record<string, { kublar?: Array<string | null>; sana?: string }> | null };
export type JurnalHolat = NavbatBandi<unknown>['holat'] | 'bajarildi';
export type JurnalBandi<T> = { namuna: T; kun: 7 | 28; sana: string; holat: JurnalHolat; natija: string | null; oraliq: string | null };

/** Hamma namunaning hamma sinovi: kelgusi, bugungi, o'tib ketgan va bajarilgan (navbatdan farqli — hech biri yashirilmaydi). */
export function jurnalQatorlari<T extends JurnalNamuna>(namunalar: readonly T[], bugun: string): JurnalBandi<T>[] {
  const out: JurnalBandi<T>[] = [];
  for (const n of namunalar) {
    const quyish = n.quyish_sana.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(quyish)) continue;
    for (const kun of [7, 28] as const) {
      const protokol = sinovBajarildi(n, kun);
      const o = n.oraliq?.[String(kun)];
      const sana = kunQosh(quyish, kun);
      out.push({ namuna: n, kun, sana,
        holat: protokol || o ? 'bajarildi' : sana < bugun ? 'kechikkan' : sana === bugun ? 'bugun' : 'kelgusi',
        natija: protokol ? (kun === 7 ? n.sinov7_natija : n.sinov28_natija) ?? null : null, oraliq: o ? (o.kublar ?? []).filter(Boolean).join(' / ') : null });
    }
  }
  return out.sort((a, b) => a.sana.localeCompare(b.sana));
}
