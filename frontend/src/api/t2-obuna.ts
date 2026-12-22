/**
 * Obuna + Claude uslubidagi 5 soatlik / haftalik limit (egasi 18.12.2026; kontrakt: obuna-limit-dizayn.md).
 * O'qish: /api/sb `obuna_holat_v1`, `obuna_rejalar_v1`. Yozish: /api/sb-yoz `obuna_sorov_v1`, `obuna_ortiqcha_v1`.
 * Foydalanuvchiga faqat FOIZ va tiklanish vaqti chiqadi (token limit soni, tannarx, formula javobda ham, UI da ham yo'q).
 * Prod'da migratsiya hali qo'llanmagan bo'lsa o'qish `ok:false` qaytaradi — UI shunda hech narsa ko'rsatmaydi (xato emas).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yangiOperationId, yozAmali } from './supabase';
import { t } from '../i18n/til';

export type ObunaDaraja = 'shaxsiy' | 'kompaniya';
export type ObunaDavr = 'oylik' | 'yillik';
export type LimitOyna = { foiz: number; tiklanadi: string | null };
export type ObunaJoriy = {
  reja_kod: string; nom: string; daraja: ObunaDaraja; davr: ObunaDavr; tugaydi: string;
  ortiqcha_ruxsat: boolean; ortiqcha_kim: 'kompaniya' | 'shaxsiy'; boshqara_oladi: boolean;
};
export type ObunaSorov = { reja_kod: string; davr: ObunaDavr; holat: string; yaratildi: string };
export type ObunaHolat = {
  obuna: ObunaJoriy | null;
  oyna_5soat: LimitOyna | null;
  hafta: LimitOyna | null;
  balans: number;
  sorov: ObunaSorov | null;
};
export type ObunaReja = {
  kod: string; nom: string; daraja: ObunaDaraja; tavsif: string | null;
  oylik_som: number | null; yillik_som: number | null; narx_belgilandi: boolean; imkoniyatlar: string[];
};
export type ObunaRejalar = { qqs_foiz: number | null; rejalar: ObunaReja[] };

/** Kompaniya yuki -> oylik narx (`obuna_yuk_hisob_v1`; faqat boss/admin). Hisob SERVERDA; mijoz faqat ko'rsatadi. */
export type YukOlchov = 'azo' | 'obyekt' | 'disk_mb' | 'oylik_sarf';
export type ObunaYukQoshimcha = { ulchov: string; nom: string; ortiqcha: number; qadam: number; birlik_soni: number; qadam_som: number; som: number };
export type ObunaYuk = {
  reja_kod: string; nom: string; obuna_faol: boolean; baza_som: number;
  yuk: Record<YukOlchov, number>; kvota: Partial<Record<YukOlchov, number>>;
  qoshimcha: ObunaYukQoshimcha[]; jami_som: number; qqs_foiz: number | null;
};

type Oqish<T> = { ok: true; natija: T } | { ok: false };

async function obunaOqi<T>(soro: string, kompaniyaId: number): Promise<Oqish<T>> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, kompaniya_id: kompaniyaId }) });
    const j = await r.json() as { ok?: boolean; natija?: (T & { ok?: boolean }) | null };
    if (!j?.ok || !j.natija || j.natija.ok === false) return { ok: false };
    return { ok: true, natija: j.natija };
  } catch { return { ok: false }; }
}

const foizOl = (o: LimitOyna | null | undefined): LimitOyna | null => (o && Number.isFinite(Number(o.foiz))
  ? { foiz: Math.min(100, Math.max(0, Number(o.foiz))), tiklanadi: o.tiklanadi ?? null } : null);

export async function obunaHolatOl(kompaniyaId: number): Promise<Oqish<ObunaHolat>> {
  const r = await obunaOqi<Partial<ObunaHolat>>('obuna_holat_v1', kompaniyaId);
  if (!r.ok) return r;
  const n = r.natija;
  return { ok: true, natija: { obuna: n.obuna ?? null, oyna_5soat: foizOl(n.oyna_5soat), hafta: foizOl(n.hafta), balans: Number(n.balans ?? 0), sorov: n.sorov ?? null } };
}

export async function obunaRejalarOl(kompaniyaId: number): Promise<Oqish<ObunaRejalar>> {
  const r = await obunaOqi<Partial<ObunaRejalar>>('obuna_rejalar_v1', kompaniyaId);
  if (!r.ok) return r;
  return { ok: true, natija: { qqs_foiz: r.natija.qqs_foiz ?? null, rejalar: Array.isArray(r.natija.rejalar) ? r.natija.rejalar : [] } };
}

/** Kompaniya yuki: ruxsat yo'q (boss/admin emas) yoki RPC yo'q — ok:false (UI kalkulyatorni ko'rsatmaydi). */
export async function obunaYukOl(kompaniyaId: number): Promise<Oqish<ObunaYuk>> {
  const r = await obunaOqi<Partial<ObunaYuk>>('obuna_yuk_hisob_v1', kompaniyaId);
  if (!r.ok || r.natija.jami_som == null || !r.natija.yuk) return { ok: false };
  const n = r.natija;
  return { ok: true, natija: { reja_kod: String(n.reja_kod ?? ''), nom: String(n.nom ?? ''), obuna_faol: n.obuna_faol === true, baza_som: Number(n.baza_som ?? 0),
    yuk: { azo: 0, obyekt: 0, disk_mb: 0, oylik_sarf: 0, ...n.yuk }, kvota: n.kvota ?? {}, qoshimcha: Array.isArray(n.qoshimcha) ? n.qoshimcha : [],
    jami_som: Number(n.jami_som), qqs_foiz: n.qqs_foiz ?? null } };
}

export type ObunaYozNatija ={ ok: boolean; code?: string; sorov_id?: number; holat?: string; ortiqcha_ruxsat?: boolean; error?: string };

export function obunaSorovYubor(p: { kompaniyaId: number; rejaKod: string; davr: ObunaDavr; orinlar: number; operationId?: string }): Promise<ObunaYozNatija> {
  return yozAmali({ amal: 'obuna_sorov_v1', kompaniya_id: p.kompaniyaId, reja_kod: p.rejaKod, davr: p.davr, orinlar: p.orinlar, operation_id: p.operationId ?? yangiOperationId() }) as Promise<ObunaYozNatija>;
}

export function obunaOrtiqcha(p: { kompaniyaId: number; ruxsat: boolean; operationId?: string }): Promise<ObunaYozNatija> {
  return yozAmali({ amal: 'obuna_ortiqcha_v1', kompaniya_id: p.kompaniyaId, ruxsat: p.ruxsat, operation_id: p.operationId ?? yangiOperationId() }) as Promise<ObunaYozNatija>;
}

/** Yozish xato kodi → foydalanuvchi matni. */
export function obunaXato(r: { code?: string; error?: string } | null | undefined): string {
  switch (r?.code) {
    case 'NARX_BELGILANMAGAN': return t('Bu rejaning narxi hali belgilanmagan — narx tez orada.');
    case 'RUXSAT_YOQ': return t('Bu amal uchun ruxsatingiz yo‘q.');
    case 'BEPUL_REJA': return t('Bepul reja uchun so‘rov kerak emas.');
    case 'REJA_TOPILMADI':return t('Reja topilmadi.');
    case 'DAVR_NOTOGRI': return t('Davr noto‘g‘ri.');
    case 'ORINLAR_NOTOGRI': return t('O‘rinlar soni noto‘g‘ri.');
    case 'OBUNA_YOQ': return t('Faol obuna yo‘q.');
    default: return r?.error || t('Amal bajarilmadi.');
  }
}

const OY = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const ikki = (n: number) => String(n).padStart(2, '0');

/** Tiklanish vaqti: bugun bo'lsa «14:30», aks holda «24-dek»; noma'lum — ''. */
export function tiklanishMatni(iso: string | null | undefined, hozir: Date = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const bugun = d.getFullYear() === hozir.getFullYear() && d.getMonth() === hozir.getMonth() && d.getDate() === hozir.getDate();
  return bugun ? `${ikki(d.getHours())}:${ikki(d.getMinutes())}` : `${d.getDate()}-${OY[d.getMonth()]}`;
}

/** Qisqa sana: «24-dek»; noma'lum — ''. */
export function sanaQisqa(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}-${OY[d.getMonth()]}`;
}

/** LIMIT_TUGADI xabari (token sarfi / AI oldindan tekshiruvi). */
export function limitTugadiMatni(r: { tiklanadi?: string | null; oyna?: string | null } | null | undefined): string {
  const v = tiklanishMatni(r?.tiklanadi);
  if (r?.oyna === 'hafta') {
    return v ? t('Haftalik limit tugadi — {v} da tiklanadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.', { v })
      : t('Haftalik limit tugadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.');
  }
  return v ? t('5 soatlik limit tugadi — {v} da tiklanadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.', { v })
    : t('5 soatlik limit tugadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.');
}

/** Obuna holati o'zgardi (so'rov, ortiqcha kaliti) — yuqori panel halqasi qayta o'qiydi. Tarmoq so'rovisiz signal. */
const OBUNA_HODISA = 'qurai-obuna-ozgardi';
export function obunaOzgardi(): void { if (typeof window !== 'undefined') window.dispatchEvent(new Event(OBUNA_HODISA)); }
export function obunaTingla(f: () => void): () => void {
  window.addEventListener(OBUNA_HODISA, f);
  return () => window.removeEventListener(OBUNA_HODISA, f);
}
