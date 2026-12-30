/**
 * «Mening transportim» va reys qaydi — `/api/yuk-tashish` shlyuzi (20270228110000, 20270302100000 va 20270302240000).
 * Server funksiyasi yo'q bo'lsa SERVER_YANGILANMAGAN: ekran o'sha bo'limni sababi bilan yashiradi.
 */
import { yangiOperationId } from './supabase';
import { ytChaqir, type YtNatija, type YtQadam } from './t2-yuk-tashish';
import { kartaHaydovchiTekshir, kartaReysTekshir, ozParkTekshir, parkQaydTekshir, reysQaydTekshir, type HujjatTuri } from '../lib/yuk-tashish/park';
import { haqimTekshir } from '../lib/yuk-tashish/haqim';

async function tekshirib<T>(r: YtNatija<unknown>, f: (x: unknown) => T): Promise<YtNatija<T>> {
  if (!r.ok) return r;
  try { return { ok: true, natija: f(r.natija) }; } catch { return { ok: false, code: 'JAVOB_NOTOGRI' }; }
}
const oqi = <T>(amal: string, data: Record<string, unknown>, f: (x: unknown) => T) => ytChaqir<unknown>(amal, { data }).then((r) => tekshirib(r, f));
/** Yozuv javobida kutilgan id bo'lmasa — chala javob (jim «saqlandi» deyilmaydi). */
const yoz = (amal: string, data: Record<string, unknown>, maydon: string, op: string = yangiOperationId()) =>
  ytChaqir<unknown>(amal, { data, operation_id: op }).then((r) => tekshirib(r, (x) => {
    const v = Number((x as Record<string, unknown> | null)?.[maydon]);
    if (!Number.isFinite(v)) throw new Error('JAVOB_NOTOGRI');
    return v;
  }));

export const ytOzPark = () => oqi('oz_park', {}, ozParkTekshir);
export const ytHaydovchiKarta = (ism: string, telefon: string) => yoz('haydovchi_karta', { ism, telefon }, 'haydovchi_karta_id');
export const ytHaydovchiBogla = (haydovchiKartaId: number, login: string) => yoz('haydovchi_bogla', { haydovchi_karta_id: haydovchiKartaId, login }, 'haydovchi_karta_id');
export const ytOzReys = (yukId: number, d: { mashina_id?: number | null; haydovchi_karta_id?: number | null }) => yoz('oz_reys', { yuk_id: yukId, ...d }, 'yuk_id');

export const ytParkQayd = () => oqi('park_qayd', {}, parkQaydTekshir);
export const ytParkHaydovchi = (d: { haydovchi_karta_id: number; mashina_id?: number | null; dam?: boolean; guvohnoma_raqam?: string | null; guvohnoma_muddat?: string | null }) => yoz('park_haydovchi', d, 'haydovchi_karta_id');
export const ytParkHujjat = (mashinaId: number, turi: HujjatTuri, muddat: string | null) => yoz('park_hujjat', { mashina_id: mashinaId, turi, muddat }, 'mashina_id');

export const ytReysQaydOl = (bronId: number) => oqi('reys_qayd_ol', { bron_id: bronId }, reysQaydTekshir);
export const ytReysQayd = (bronId: number, d: { yuklangan_t?: number; yuklangan_m3?: number; tushirishga_keldi?: boolean }) => yoz('reys_qayd', { bron_id: bronId, ...d }, 'bron_id');

// Akkauntsiz haydovchi birja reysida (20270302240000): biriktirish, qadamni uning nomidan belgilash (kim belgilagani serverda yoziladi), hujjat uchun ma'lumoti.
export const ytKartaTayinla = (bronId: number, haydovchiKartaId: number, mashinaId?: number) =>
  yoz('karta_tayinla', { bron_id: bronId, haydovchi_karta_id: haydovchiKartaId, ...(mashinaId != null ? { mashina_id: mashinaId } : {}) }, 'haydovchi_karta_id');
export const ytKartaQadam = (bronId: number, qadam: Exclude<YtQadam, 'bron'>, ekstra: { qabul_nom?: string; kod?: string; imzo_r2_kalit?: string } = {}, op: string = yangiOperationId()) =>
  ytChaqir<{ qadam: YtQadam }>('karta_qadam', { data: { bron_id: bronId, qadam, ...ekstra }, operation_id: op });
export const ytKartaReyslar = () => oqi('karta_reyslar', {}, kartaReysTekshir);
export const ytKartaHaydovchi = (bronId: number) => oqi('karta_haydovchi', { bron_id: bronId }, kartaHaydovchiTekshir);
/** Yetkazilgan reyslar mijoz bo'yicha (kelishilgan summa; to'lov tushgani faqat ko'zgusi bor reysda ma'lum). */
export const ytHaqim = () => oqi('haqim', {}, haqimTekshir);

export const PARK_XATO: Readonly<Record<string, string>> = {
  ISM_KERAK: 'Ismingizni yozing.', TELEFON_NOTOGRI: 'Telefon raqamini to‘liq yozing.', ALLAQACHON_BOGLANGAN: 'Bu haydovchi akkauntga allaqachon bog‘langan.',
  ALLAQACHON_HAYDOVCHI: 'Bu login boshqa haydovchiga bog‘langan.', GUVOHNOMA_NOTOGRI: 'Guvohnoma raqami 4 dan 30 belgigacha bo‘lsin.', MIQDOR_NOTOGRI: 'Og‘irlik yoki hajm 0 dan katta bo‘lsin.',
  HUJJAT_TURI_NOTOGRI: 'Hujjat turi noto‘g‘ri.', FAQAT_FIRMA: 'Haydovchi qo‘shish faqat firma profili uchun.',
};
