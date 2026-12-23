/** PTO hujjat qarzi javobi (t2_kesh_pto_qarz_v1): turlar va chegara tekshiruvi - sahifa va yordamchi uchun bitta. null = noma’lum. */
export type PtoHujjatTur = 'aosr' | 'oraliq_qabul' | 'sinov' | 'ijro_sxema' | 'laboratoriya';
/** null — tizim bilmaydi (0 emas). */
export type PtoHujjat = { tur: PtoHujjatTur; kerak: number | null; bor: number | null; yoq: number | null; qisman?: number | null; sanasiz: number | null; imzosiz: number | null; skansiz: number | null; avto?: number | null };
type PtoObyektBelgi = { obyekt_id: number; obyekt_nom?: string | null };
export type PtoObyekt = { obyekt_id: number; obyekt_nom: string | null; holat: 'tayyor' | 'hisoblanmoqda'; hisoblandi?: string | null; hujjatlar?: PtoHujjat[];
  juft_soni?: number; fakt_akt_yoq_soni?: number; akt_fakt_yoq_soni?: number; boglanmagan_akt_soni?: number };
export type PtoJuft = Partial<PtoObyektBelgi> & { a_id: number; b_id: number; a_kod: string | null; b_kod: string | null; a_nom: string | null; b_nom: string | null; birlik: string | null; hajm: number; oxshash: number; izoh?: string };
export type PtoFaktAktYoq = Partial<PtoObyektBelgi> & { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; fakt_hajm: number };
export type PtoAktFaktYoq = Partial<PtoObyektBelgi> & { akt_id: number; raqam: string | null; sana: string | null; ish_nomi: string | null; qator_id: number | null; qator_nom: string | null; birlik: string | null };
export type PtoRoyxatlar = { juftlar: PtoJuft[]; belgilangan: PtoJuft[]; fakt_akt_yoq: PtoFaktAktYoq[]; akt_fakt_yoq: PtoAktFaktYoq[] };
export type PtoQarz = PtoRoyxatlar & { ok: true; kompaniya_id: number; obyektlar: PtoObyekt[]; hisoblanmoqda_soni: number; natija: (PtoRoyxatlar & PtoObyekt) | null };

export const ptoShaklXato = () => Object.assign(new Error('PTO nazorati javobi kutilgan shaklda emas'), { code: 'SHAKL' });
const royxatlarBor = (x: Partial<PtoRoyxatlar> | null | undefined) => !!x && [x.juftlar, x.belgilangan, x.fakt_akt_yoq, x.akt_fakt_yoq].every(Array.isArray);
export function ptoQarzTekshir(d: unknown): PtoQarz {
  const k = d as PtoQarz | null;
  if (!k || typeof k !== 'object' || !Array.isArray(k.obyektlar) || !royxatlarBor(k)) throw ptoShaklXato();
  if (k.natija && !royxatlarBor(k.natija)) throw ptoShaklXato();
  return { ...k, obyektlar: k.obyektlar.filter((o) => o && typeof o === 'object').map((o) => (o.holat === 'tayyor' && !Array.isArray(o.hujjatlar) ? { ...o, holat: 'hisoblanmoqda' as const } : o)) };
}

/** Sanoqlar yig‘indisi: birorta ham ma’lum qiymat bo‘lmasa null (0 emas). */
export function jamla(q: readonly (PtoHujjat | undefined)[], k: 'kerak' | 'bor' | 'yoq' | 'sanasiz' | 'imzosiz' | 'skansiz' | 'qisman' | 'avto'): number | null {
  let s: number | null = null;
  for (const h of q) { const v = h?.[k]; if (v != null) s = (s ?? 0) + v; }
  return s;
}
