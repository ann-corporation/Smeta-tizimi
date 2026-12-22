/**
 * t2-uk-topshirish.ts — UK ga topshirish / nuqson / kafolat klienti. Ikki kanal BIR interfeys ostida:
 *   • hisobli kompaniya: /api/bitim (cookie sessiya, tomonlik bazada);
 *   • hisobsiz mehmon (taklif havolasi): /api/bitim-eshik (sessiya siri body da; FAQAT o'z bitimi).
 * Har yozuvchi amal uchun operation_id yangi uuid; ruxsat va tomonlik bazada.
 */
import { bitimYoz, type Natija } from './t2-bitim';
import { sessiyaTozala } from './t2-bitim-eshik';
import type { Kafolat, KafolatTuri, Nuqson, Taraf, TopshirishKorinish } from '../lib/bitim/uk-topshirish';

const uuid = (): string => crypto.randomUUID();
type Javob = Record<string, unknown> & { ok?: boolean; error?: string; code?: string };
const KOD: Record<string, string> = {
  HALI_QABUL_EMAS: 'Nuqson faqat UK dalolatnomani qabul qilgach yoziladi.', KAFOLAT_TUGAGAN: 'Kafolat davri tugagan — yangi nuqson yozib boʻlmaydi.',
  RUXSAT_YOQ: 'Bu amal sizning tomoningiz uchun emas.', OTISH_NOTOGRI: 'Holatni bunday oʻzgartirib boʻlmaydi.', VERSIYA_ESKIRGAN: 'Maʼlumot eskirgan — sahifani yangilang.',
  IZOH_KERAK: 'Rad etish sababini yozing.', CHEK_LIST_BOSH: 'Chek-list boʻsh.', YOPIQ: 'Dalolatnoma qabul qilingan — oʻzgartirib boʻlmaydi.',
  MUDDAT_KERAK: 'Muddatni kiriting.', SARLAVHA_KERAK: 'Sarlavhani kiriting.', MUDDAT_NOTOGRI: 'Muddat notoʻgʻri.', ALLAQACHON: 'Bu bitim uchun dalolatnoma allaqachon bor.',
  TOPILMADI: 'Topilmadi.', SESSIYA_YOQ: 'Sessiya tugagan. Havolani qayta oching.', LIMIT: 'Juda koʻp urinish. Birozdan keyin qayta urinib koʻring.',
  SHARTNOMA_BEGONA: 'Shartnoma sizning kompaniyangizniki emas.', OBYEKT_BEGONA: 'Obyekt sizning kompaniyangizniki emas.',
};
/** bitimYoz xatosi kod bo'lsa — tushunarli matn. */
const kodMatni = <T,>(r: Natija<T>): Natija<T> => (r.ok || !KOD[r.error] ? r : { ok: false, error: KOD[r.error] });
const matn = (d: Javob | null, status: number): string => (d?.code && KOD[String(d.code)]) || d?.error || String(d?.code ?? '') || `Server javob bermadi (HTTP ${status})`;

/** Hisobsiz mehmon so'rovi: POST /api/bitim-eshik (sessiya siri tanada). */
async function eshikPost<T>(sessiya: string, yuk: Record<string, unknown>): Promise<Natija<T>> {
  try {
    const r = await fetch('/api/bitim-eshik', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessiya, ...yuk }) });
    const d = await r.json().catch(() => null) as Javob | null;
    if (!d || d.ok === false) return { ok: false, error: matn(d, r.status) };
    return { ok: true, natija: d as T };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

/** Panel yozuvchi amali: natija {ok, error?} shaklida. */
export type Amalga = () => Promise<{ ok: boolean; error?: string }>;
export type BandYuk = { band_id?: number; guruh?: string; nom?: string; holat?: string; qiymat?: string; izoh?: string };
export type NuqsonYuk = { sarlavha: string; tavsif?: string; joy?: string; muddat: string; masul_tomon?: Taraf; masul_nom?: string; kim?: Taraf };

/** Topshirish paneli ishlatadigan yagona interfeys (kompaniya yoki mehmon). */
export interface TopshirishApi {
  ol(): Promise<Natija<TopshirishKorinish>>;
  yarat?(yuk: { obyekt_id?: number | null; kafolat_oy?: number; izoh?: string }): Promise<Natija<{ topshirish_id: number }>>;
  band(yuk: BandYuk): Promise<Natija<{ band_id: number }>>;
  otish(holat: 'yuborildi' | 'qabul' | 'rad', izoh: string | null, versiya: number | null): Promise<Natija<{ holat: string }>>;
  nuqsonYoz(yuk: NuqsonYuk): Promise<Natija<{ nuqson_id: number }>>;
  nuqsonOtish(nuqsonId: number, holat: string, izoh: string | null, versiya: number | null): Promise<Natija<{ holat: string }>>;
}

export function hisobliTopshirishApi(kompaniyaId: number, bitimId: number): TopshirishApi {
  const yoz = <T,>(amal: string, yuk: Record<string, unknown>) => bitimYoz<T>({ amal, kompaniya_id: kompaniyaId, bitim_id: bitimId, operation_id: uuid(), ...yuk }).then(kodMatni);
  return {
    async ol() {
      try {
        const r = await fetch(`/api/bitim?${new URLSearchParams({ kompaniya_id: String(kompaniyaId), bitim_id: String(bitimId), topshirish: '1' })}`, { credentials: 'same-origin' });
        const d = await r.json().catch(() => null) as Javob | null;
        if (!d || d.ok === false) return { ok: false, error: matn(d, r.status) };
        return { ok: true, natija: d as unknown as TopshirishKorinish };
      } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
    },
    yarat: (y) => yoz('topshirish_yarat', { ...y }),
    band: (y) => yoz('topshirish_band', { ...y }),
    otish: (holat, izoh, versiya) => yoz('topshirish_otish', { holat, izoh, versiya }),
    nuqsonYoz: (y) => yoz('nuqson_yoz', { ...y }),
    nuqsonOtish: (nuqson_id, holat, izoh, versiya) => yoz('nuqson_otish', { nuqson_id, holat, izoh, versiya }),
  };
}

export function mehmonTopshirishApi(sessiya: string, token: string): TopshirishApi {
  const yoz = async <T,>(amal: string, yuk: Record<string, unknown>) => {
    const r = await eshikPost<T>(sessiya, { amal, operation_id: uuid(), ...yuk });
    if (!r.ok && /Sessiya tugagan/.test(r.error)) sessiyaTozala(token);
    return r;
  };
  return {
    ol: () => eshikPost<TopshirishKorinish>(sessiya, { amal: 'topshirish_ol' }),
    band: (y) => yoz('topshirish_band', { ...y }),
    otish: (holat, izoh, versiya) => yoz('topshirish_otish', { holat, izoh, versiya }),
    nuqsonYoz: (y) => yoz('nuqson_yoz', { ...y }),
    nuqsonOtish: (nuqson_id, holat, izoh, versiya) => yoz('nuqson_otish', { nuqson_id, holat, izoh, versiya }),
  };
}

/* ───── Kafolat va sug'urta (faqat hisobli kompaniya) ───── */
export async function kafolatlarOl(kompaniyaId: number, f: { obyektId?: number | null; shartnomaId?: number | null; sinf?: 'kafolat' | 'sugurta' } = {}): Promise<Natija<Kafolat[]>> {
  const q = new URLSearchParams({ kompaniya_id: String(kompaniyaId), kafolat: '1' });
  if (f.obyektId) q.set('obyekt_id', String(f.obyektId));
  if (f.shartnomaId) q.set('shartnoma_id', String(f.shartnomaId));
  if (f.sinf) q.set('sinf', f.sinf);
  try {
    const r = await fetch('/api/bitim?' + q.toString(), { credentials: 'same-origin' });
    const d = await r.json().catch(() => null) as Javob | null;
    if (!d || d.ok === false) return { ok: false, error: matn(d, r.status) };
    return { ok: true, natija: (d.kafolatlar as Kafolat[] | undefined) ?? [] };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export type KafolatYuk = {
  id?: number; turi?: KafolatTuri; emitent_nom?: string; raqam?: string; summa?: string; shartnoma_id?: number | null; obyekt_id?: number | null; predmet?: string;
  muddat_boshi?: string; muddat_tugash?: string; izoh?: string; versiya?: number; holat?: 'faol' | 'yopilgan' | 'bekor';
};
export const kafolatYoz = (kompaniyaId: number, y: KafolatYuk, operationId: string = uuid()): Promise<Natija<{ id: number; versiya: number }>> =>
  bitimYoz<{ id: number; versiya: number }>({ amal: 'kafolat_yoz', kompaniya_id: kompaniyaId, operation_id: operationId, ...y }).then(kodMatni);

/** «Mening nuqsonlarim»: kompaniya tomon bo'lgan hamma UK bitimlari bo'yicha (faqat o'ziniki). */
export async function nuqsonlarOl(kompaniyaId: number, holat?: string): Promise<Natija<Nuqson[]>> {
  const q = new URLSearchParams({ kompaniya_id: String(kompaniyaId), nuqsonlar: '1' });
  if (holat) q.set('holat', holat);
  try {
    const r = await fetch('/api/bitim?' + q.toString(), { credentials: 'same-origin' });
    const d = await r.json().catch(() => null) as Javob | null;
    if (!d || d.ok === false) return { ok: false, error: matn(d, r.status) };
    if (!Array.isArray(d.nuqsonlar)) return { ok: false, error: 'Server javobi notoʻgʻri (nuqsonlar roʻyxati yoʻq)' };
    return { ok: true, natija: d.nuqsonlar as Nuqson[] };
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
