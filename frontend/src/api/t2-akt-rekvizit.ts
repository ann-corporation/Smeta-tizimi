/**
 * t2-akt-rekvizit.ts — imzolangan akt rekvizitlari (raqam, imzo sanasi, qog'oz ИТОГО/ВСЕГО, skan) va har qiymat manbasi.
 * O'qish: /api/hujjat-nazorat?amal=akt-rekvizit -> t2_akt_rekvizit_ol_v1. Yozish: /api/sb-yoz akt_rekvizit_yoz_v1 -> t2_akt_rekvizit_yoz_v1.
 * FAQAT metama'lumot: akt summasi, qatori va holati bu yerdan o'zgarmaydi. Pul hisobi YO'Q (farq serverdan tayyor keladi).
 * Server funksiyasi hali yo'q (migratsiya qo'llanmagan) bo'lsa HTTP_501 / FUNKSIYA_YOQ: UI yozish yo'lini sababi bilan o'chiradi.
 * Serverdan kelgan har javob ishlatishdan oldin chegarada tekshiriladi (`{ ok: true }` xolos bo'lsa — oddiy xato, sahifa yiqilmaydi).
 */
import { useQuery } from '@tanstack/react-query';

export type RekvizitDaraja = 'ustamasiz' | 'ustamali' | 'qqs_bilan';
export const DARAJALAR: readonly RekvizitDaraja[] = ['ustamasiz', 'ustamali', 'qqs_bilan'];

export type RekvizitMaydonlari = {
  raqam: string | null; raqam_manba: string | null;
  imzo_sana: string | null; sana_manba: string | null;
  qogoz_itogo: number | string | null; qogoz_itogo_daraja: RekvizitDaraja | null; qogoz_itogo_manba: string | null;
  qogoz_vsego: number | string | null; qogoz_vsego_daraja: RekvizitDaraja | null; qogoz_vsego_manba: string | null;
  skan_ref: string | null; skan_manba: string | null;
  yangilandi?: string | null;
};
/** Qog'oz jami qatori: belgi (ИТОГО|ВСЕГО), daraja, qog'ozdagi qiymat, manba, tizim jami va server hisoblagan farq (tizim − qog'oz). */
export type QogozQator = {
  belgi: 'itogo' | 'vsego'; daraja: RekvizitDaraja; qogoz: number | string; manba: string | null; manba_tur: 'qolda' | 'import';
  tizim: number | string | null; farq: number | string | null;
};
export type AktRekvizitJavob = {
  ok: true; akt_id: number; akt_raqam: string | null; akt_holat: string | null; oy: string | null;
  rekvizit: RekvizitMaydonlari | null; versiya: number;
  tizim: { ustamasiz: number | string | null; ustamali: number | string | null; qqs_bilan: number | string | null };
  qogoz: QogozQator[];
};

export type RekvizitXato = Error & { code?: string };
const xato = (code: string, matn?: string): RekvizitXato => Object.assign(new Error(matn ?? code), { code });

/** Funksiya serverda hali yo'q (migratsiya qo'llanmagan): HTTP_501 yoki FUNKSIYA_YOQ. */
export const rekvizitFunksiyaYoq = (kod: string | undefined | null): boolean => kod === 'HTTP_501' || kod === 'FUNKSIYA_YOQ';

/** Chegarada tekshiruv: kutilgan ro'yxat massiv emas / obyekt shakli buzuq — oddiy xato (SHAKL), hech qachon `undefined.find`. */
export function aktRekvizitTekshir(d: unknown): AktRekvizitJavob {
  const x = d as Partial<AktRekvizitJavob> | null;
  if (!x || typeof x !== 'object' || x.ok !== true || !Array.isArray(x.qogoz) || !x.tizim || typeof x.tizim !== 'object'
      || typeof x.versiya !== 'number' || (x.rekvizit != null && typeof x.rekvizit !== 'object')) {
    throw xato('SHAKL', 'Akt rekvizitlari javobi kutilgan shaklda emas');
  }
  return { ...x, rekvizit: x.rekvizit ?? null } as AktRekvizitJavob;
}

async function javob(r: Response) {
  const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; xato?: string; error?: string } | null;
  if (!r.ok || !j || j.ok !== true) throw xato(r.status === 501 ? 'HTTP_501' : (j && j.code) || 'HTTP_' + r.status, (j && (j.xato || j.error)) || undefined);
  return j;
}

export async function aktRekvizitOl(kompaniyaId: number, aktId: number): Promise<AktRekvizitJavob> {
  const q = new URLSearchParams({ amal: 'akt-rekvizit', kompaniya_id: String(kompaniyaId), akt_id: String(aktId) });
  return aktRekvizitTekshir(await javob(await fetch('/api/hujjat-nazorat?' + q.toString())));
}

export function useAktRekvizit(kompaniyaId: number | null | undefined, aktId: number | null | undefined, yoqilgan: boolean) {
  return useQuery({
    queryKey: ['aktRekvizit', kompaniyaId, aktId],
    queryFn: () => aktRekvizitOl(kompaniyaId!, aktId!),
    enabled: yoqilgan && !!kompaniyaId && !!aktId,
    staleTime: 30_000,
    retry: (n, e) => !['AUTH_REQUIRED', 'HTTP_403', 'HTTP_501', 'FUNKSIYA_YOQ', 'SHAKL'].includes((e as RekvizitXato)?.code ?? '') && n < 1,
  });
}

export type RekvizitYozish = {
  kompaniyaId: number; aktId: number; kutilganVersiya: number; maydonlar: Partial<Record<keyof RekvizitMaydonlari, string | number | null>>;
  sabab?: string | null; operationId?: string;
};
/** Yozish natijasi: server `{ ok:true }` yoki rad kodi (`{ ok:false, code }`). Tarmoq/shakl xatosi ham `{ ok:false, code }` ga aylanadi. */
export async function aktRekvizitYoz(p: RekvizitYozish): Promise<{ ok: boolean; code?: string; versiya?: number }> {
  try {
    const { yozAmali } = await import('./supabase');
    const r = await yozAmali({ amal: 'akt_rekvizit_yoz_v1', kompaniya_id: p.kompaniyaId, akt_id: p.aktId, kutilgan_versiya: p.kutilganVersiya,
      maydonlar: p.maydonlar, sabab: p.sabab ?? null, operation_id: p.operationId ?? crypto.randomUUID() }) as { ok?: boolean; code?: string; versiya?: number; status?: number } | null;
    if (!r || typeof r !== 'object') return { ok: false, code: 'SHAKL' };
    if (r.ok === true) return { ok: true, versiya: typeof r.versiya === 'number' ? r.versiya : undefined };
    return { ok: false, code: r.code ?? (r.status === 501 ? 'FUNKSIYA_YOQ' : 'XATO') };
  } catch (e) {
    return { ok: false, code: (e as RekvizitXato)?.code ?? 'XATO' };
  }
}
