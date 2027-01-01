/**
 * t2-sub.ts - subpudratchi tomoni klienti (shlyuz /api/tomon; 20261216300000_t2_subpudratchi_v1).
 * Hamma ruxsat serverda (a'zolik, rol, grant, aloqa); bu fayl faqat so'rov yuboradi va javobni tiplaydi.
 * Pul bu yerda HISOBLANMAYDI: summa/QQS/farq - lib/subpudratchi orqali hisob-yadroda.
 */
import { royxatTekshir, tomonOqi, tomonYoz } from './t2-tomon';
import { yangiOperationId } from './supabase';
import { zanjirTekshir, type Zanjir } from '../lib/subpudratchi/zanjir';

export type SubAktHolat = 'qoralama' | 'yuborilgan' | 'qabul' | 'tuzatish' | 'bekor';

/** Subpudratchiga topshirilgan qator (subpudratchi ko'rinishi): hajm va KELISHILGAN narx; smeta narxi yo'q. */
export type SubIsh = {
  id: number; aloqa_id: number; gc_kompaniya_id: number; gc_nom: string; obyekt_id: number; obyekt_nom: string;
  tartib: number; kod: string | null; nom: string | null; birlik: string | null;
  hajm: number; narx: number | null; qqs_foiz: number;
  qabul_hajm: number; kutilayotgan_hajm: number; qoralama_hajm: number;
  /** Kelishuv (qamrov) qatori: ish o'z ko'zgu obyektida yuritiladi. Eski server bu maydonlarni bermaydi. */
  qamrov_id?: number | null; oyna_obyekt_id?: number | null; oyna_qator_id?: number | null;
  /** Ko'zgu obyektdagi jami va bugungi fakt; pastdagi subpudratchiga berilgan hajm. NULL = noma'lum. */
  fakt_hajm?: number | null; bugun_hajm?: number | null; pastga_hajm?: number | null;
  /** Xodimda narx ruxsati yo'q: narx NULL, lekin «kelishilmagan» emas. */
  narx_yopiq?: boolean;
};

/** Bosh pudratchi ko'rinishi: smeta narxi + kelishilgan narx (marja uchun) va ikki marta sanalmaslik hisob-kitobi. */
export type SubTopshiriq = {
  id: number; aloqa_id: number; sub_kompaniya_id: number; sub_nom: string; shartnoma_id: number | null;
  qator_id: number; tartib: number; kod: string | null; nom: string | null; birlik: string | null; tur: string; kat: string | null;
  smeta_hajm: number | null; smeta_narx: number | null;
  /** Xodimda narx ruxsati yo'q: smeta va kelishilgan narx NULL keladi. */
  narx_yopiq?: boolean;
  hajm: number; narx: number | null; qqs_foiz: number;
  qabul_hajm: number; kutilayotgan_hajm: number; gc_fakt_hajm: number;
};

export type SubAktQisqa = {
  /** Akt F-2 dan yuborilgan (kelishuv): qo'lda yoziladigan akt emas. Eski server bermaydi. */
  f2_dan?: boolean;
  id: number; aloqa_id: number; obyekt_id: number; obyekt_nom: string; oy: string; raqam: string | null; holat: SubAktHolat;
  taqdim_id: number | null; taqdim_holat: string | null; qaror_izoh: string | null; taqdim_vaqti: string | null; qaror_vaqti: string | null;
  sub_nom: string; gc_nom: string; fakt_akt_id: number | null; xarajat_id: number | null; qator_soni: number; jami_qqs_siz: number | null;
};

export type SubAktQator = {
  topshiriq_id: number; qator_id: number; kod: string | null; nom: string | null; birlik: string | null; hajm: number; narx: number | null;
  topshirilgan_hajm: number; qqs_foiz: number; izoh: string | null;
};
export type SubAktTafsilot = {
  akt: Omit<SubAktQisqa, 'qator_soni' | 'jami_qqs_siz' | 'taqdim_vaqti'> & { izoh: string | null; meniki: boolean };
  qatorlar: SubAktQator[]; narxsiz_qator: number; jami_qqs_siz: number | null;
  hodisalar: Array<{ id: number; tur: string; matn: string | null; vaqt: string; meni: boolean; kompaniya_nom: string | null }>;
};

export type SubTolovQator = {
  akt_id: number; oy: string; obyekt_nom: string; gc_nom: string; ruxsat: boolean; jami_qqs_siz: number | null; qqs_foiz: number | null;
  shartnoma_id: number | null; shartnoma_qabul_qqs_siz: number | null; tolangan: number | null;
};

export type TopshirishQatori = { qator_id: number; hajm?: number | null; narx?: number | null };

export const subIshlarimOl = (k: number) => royxatTekshir(tomonOqi<{ ishlar: SubIsh[] }>('sub_ishlarim', k), 'ishlar');
export const subBoshqaruvOl = (k: number, obyektId: number) => royxatTekshir(tomonOqi<{ topshiriqlar: SubTopshiriq[] }>('sub_boshqaruv', k, { obyekt_id: obyektId }), 'topshiriqlar');
export const subAktlarOl = (k: number, yonalish: 'kelgan' | 'yuborilgan') => royxatTekshir(tomonOqi<{ aktlar: SubAktQisqa[]; jami_soni?: number }>('sub_aktlar', k, { yonalish }), 'aktlar');
export const subAktTafsilotOl = (k: number, aktId: number) => royxatTekshir(tomonOqi<SubAktTafsilot>('sub_akt', k, { sub_akt_id: aktId }), 'qatorlar');
export const subTolovOl = (k: number) => royxatTekshir(tomonOqi<{ aktlar: SubTolovQator[] }>('sub_tolov', k), 'aktlar');

/** Subpudrat zanjiri (20270212011300): bitta aloqa bo'yicha aktor ko'ra oladigan bog'inlar. Javob chegarada tekshiriladi (shakl xato -> ok:false). */
export async function subZanjirOl(k: number, aloqaId: number): Promise<{ ok: true; natija: Zanjir } | { ok: false; error: string; code?: string }> {
  const r = await tomonOqi<unknown>('sub_zanjir', k, { aloqa_id: aloqaId });
  if (!r.ok) return r;
  try { return { ok: true, natija: zanjirTekshir(r.natija) }; } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

export const subTopshir = (k: number, p: { aloqaId: number; obyektId: number; qatorlar?: TopshirishQatori[]; bolimId?: number | null; shartnomaId?: number | null; qqsFoiz?: number | null; umumiySumma?: number | null }) =>
  tomonYoz<{ yangi: number; yangilandi: number; grant_yaratildi: boolean; taqsim?: 'smeta' | 'hajm'; narxsiz_ish?: number }>('sub_topshir', k, {
    aloqa_id: p.aloqaId, obyekt_id: p.obyektId, qatorlar: p.qatorlar ?? [], bolim_id: p.bolimId ?? null, shartnoma_id: p.shartnomaId ?? null, qqs_foiz: p.qqsFoiz ?? null, umumiy_summa: p.umumiySumma ?? null,
  });
export const subTopshiriqBekor = (k: number, topshiriqId: number) => tomonYoz('sub_topshiriq_bekor', k, { topshiriq_id: topshiriqId });
export const subAktYoz = (k: number, p: { aloqaId: number; obyektId: number; oy: string; qatorlar: Array<{ topshiriq_id: number; hajm: number; izoh?: string }>; aktId?: number | null; raqam?: string; izoh?: string; operationId?: string }) =>
  tomonYoz<{ id: number; qayta?: boolean }>('sub_akt_yoz', k, {
    aloqa_id: p.aloqaId, obyekt_id: p.obyektId, oy: p.oy, qatorlar: p.qatorlar, akt_id: p.aktId ?? null, raqam: p.raqam ?? null, izoh: p.izoh ?? null, operation_id: p.operationId ?? yangiOperationId(),
  });
export const subAktYubor = (k: number, aktId: number, izoh?: string) => tomonYoz<{ id: number; holat: string }>('sub_akt_yubor', k, { sub_akt_id: aktId, izoh: izoh || null, operation_id: yangiOperationId() });
export const subAktQaytar = (k: number, aktId: number, sabab?: string) => tomonYoz<{ id: number; holat: string }>('sub_akt_qaytar', k, { sub_akt_id: aktId, sabab: sabab || null });
export const subAktQarori = (k: number, taqdimId: number, qaror: 'korilmoqda' | 'qabul' | 'rad' | 'tuzatish', izoh?: string) =>
  tomonYoz<{ id: number; holat: string; fakt_akt_id?: number | null; xarajat_id?: number | null }>('sub_qaror', k, { taqdim_id: taqdimId, qaror, izoh: izoh || null });

/* ---- Kunlik fakt: subpudratchi yozadi, bosh pudratchi PTO'si har bir yozuvga qaror beradi (20270212004990) ---- */
export type SubKunQaror = 'kutilmoqda' | 'qabul' | 'rad' | 'dalil';
export type SubKunYozuv = { operation_id: string; sana: string; hajm: number | null; izoh: string | null; qaror: SubKunQaror; sabab: string | null };
export type SubKunQator = { id: number; topshiriq_id: number; kod: string | null; nom: string | null; birlik: string | null; akt_hajm: number | null; kunlar: SubKunYozuv[]; qabul_jami: number | null };
export type SubKunAktQisqa = { sub_akt_id: number; oy: string; holat: SubAktHolat; obyekt_id: number; obyekt_nom: string; sub_nom: string; gc_nom: string; tomon: 'sub' | 'bosh_pudratchi'; kutilmoqda: number; qabul: number; rad: number };
export type SubOyAkt = SubKunAktQisqa & { sub_kompaniya_id: number; qator_soni: number; kunlik_soni: number; summa_qqs_siz: number | null; narxsiz_qator: number };
export type SubOyPudratchi = { sub_kompaniya_id: number; sub_nom: string; akt_soni: number; kutilmoqda: number; qabul: number; rad: number; summa_qqs_siz: number | null };

export const subKunHisobot = (k: number, p: { topshiriqId: number; sana: string; hajm: number; izoh?: string; fotoIdlar?: number[]; operationId?: string }) =>
  tomonYoz<{ sub_akt_id: number; qator_id: number; yangi_akt: boolean; qayta?: boolean }>('sub_kun_hisobot', k, {
    topshiriq_id: p.topshiriqId, sana: p.sana, hajm: p.hajm, izoh: p.izoh || null, foto_idlar: p.fotoIdlar ?? [], operation_id: p.operationId ?? yangiOperationId(),
  });
export const subKunNavbatOl = (k: number) => royxatTekshir(tomonOqi<{ aktlar: SubKunAktQisqa[] }>('sub_kun_navbat', k), 'aktlar');
export const subKunAktOl = (k: number, aktId: number) =>
  royxatTekshir(tomonOqi<{ sub_akt_id: number; holat: SubAktHolat; oy: string; tomon: 'sub' | 'bosh_pudratchi'; qatorlar: SubKunQator[] }>('sub_kun_navbat', k, { sub_akt_id: aktId }), 'qatorlar');
export const subKunQaror = (k: number, p: { qatorId: number; kunOperationId: string; qaror: 'qabul' | 'rad'; sabab?: string }) =>
  tomonYoz<{ qaror: string; qayta?: boolean }>('sub_kun_qaror', k, { qator_id: p.qatorId, kun_operation_id: p.kunOperationId, qaror: p.qaror, sabab: p.sabab || null });
export const subAktQabulli = (k: number, aktId: number, boshOlibTashla = false) =>
  tomonYoz<{ id: number; yangilandi: number; olib_tashlandi: number }>('sub_akt_qabulli', k, { sub_akt_id: aktId, bosh_olib_tashla: boshOlibTashla });
export const subOyXulosaOl = (k: number, oy?: string) => royxatTekshir(tomonOqi<{ oy: string; aktlar: SubOyAkt[]; subpudratchilar: SubOyPudratchi[] }>('sub_oy_xulosa', k, { oy }), 'aktlar', 'subpudratchilar');
