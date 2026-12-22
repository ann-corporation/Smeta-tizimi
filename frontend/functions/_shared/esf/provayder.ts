/**
 * ESF operator adapteri — provayderdan mustaqil interfeys (Didox, Soliq portali yoki boshqa operator keyin ulanadi).
 *
 * Sukut: «SOZLANMAGAN» provayder — har chaqiruv aniq `ESF_NOT_CONFIGURED` qaytaradi va serverdan HECH NARSA chiqmaydi (fetch yo'q).
 * Haqiqiy operator ulanganda: shu interfeysni bajaradigan bitta adapter fayli + server secretlari (ESF_PROVIDER, kalitlar) —
 * qolgan zanjir (xarita, validator, webhook, bog'lash) o'zgarmaydi. Batafsil: docs/ESF_INTEGRATSIYA.md.
 *
 * E-IMZO: imzo FAQAT foydalanuvchi brauzeridagi E-IMZO plaginida qo'yiladi. Server kalit, parol, sertifikat SO'RAMAYDI va SAQLAMAYDI;
 * shu sababli interfeysda «imzolash» amali yo'q — adapter faqat brauzerda imzolangan hujjatni (PKCS#7) operatorga uzatadi.
 */
import type { EsfHujjat } from '../../../src/lib/esf/esf-hujjat';
import { esfValidatsiya } from '../../../src/lib/esf/esf-validator';

export type EsfHolatKod = 'qoralama' | 'yuborildi' | 'qabul' | 'rad' | 'bekor';
export type EsfXatoKodi = 'ESF_NOT_CONFIGURED' | 'ESF_PROVIDER_NOT_IMPLEMENTED' | 'ESF_INVALID' | 'ESF_PROVIDER_ERROR';
export type EsfNatija<T> = ({ ok: true } & T) | { ok: false; code: EsfXatoKodi; xabar: string; xatolar?: ReadonlyArray<{ kod: string; joy: string }> };

export interface EsfProvayder {
  readonly id: string;
  readonly sozlangan: boolean;
  /** Validatsiyadan o'tgan kanonik hujjatdan operatorda qoralama yaratadi. */
  qoralamaYarat(h: EsfHujjat, p: { kompaniyaId: number; operationId: string }): Promise<EsfNatija<{ tashqiId: string }>>;
  /** Operator tomonidagi holat. */
  holatOl(tashqiId: string): Promise<EsfNatija<{ holat: EsfHolatKod }>>;
  /** Imzolangan hujjat (operator bergan fayl) baytlari. */
  imzolanganYuklab(tashqiId: string): Promise<EsfNatija<{ bayt: Uint8Array; mime: string }>>;
}

export type EsfEnv = { ESF_PROVIDER?: string; ESF_WEBHOOK_SECRET?: string };

const SOZLANMAGAN_XABAR = 'ESF operatori ulanmagan. Faylni yuklab olib, operator kabinetiga qo‘lda yuklang.';

/** Sukut provayder: tarmoq chaqiruvi yo'q, hamma amal aniq «ulanmagan». */
export function sozlanmaganProvayder(code: Extract<EsfXatoKodi, 'ESF_NOT_CONFIGURED' | 'ESF_PROVIDER_NOT_IMPLEMENTED'> = 'ESF_NOT_CONFIGURED'): EsfProvayder {
  const yoq = async () => ({ ok: false as const, code, xabar: SOZLANMAGAN_XABAR });
  return { id: 'sozlanmagan', sozlangan: false, qoralamaYarat: yoq, holatOl: yoq, imzolanganYuklab: yoq };
}

/** Ma'lum adapterlar. Hozir BO'SH: rasmiy operator spetsifikatsiyasi va shartnomasi yo'q (docs/ESF_INTEGRATSIYA.md, «Egasi beradi»). */
export const ESF_ADAPTERLAR: Readonly<Record<string, (env: EsfEnv) => EsfProvayder>> = {};

/** Muhitdan provayder: ESF_PROVIDER bo'sh — sozlanmagan; nomi bor, adapteri yo'q — «yozilmagan»; aks holda adapter. */
export function esfProvayderTanla(env: EsfEnv, adapterlar: Readonly<Record<string, (env: EsfEnv) => EsfProvayder>> = ESF_ADAPTERLAR): EsfProvayder {
  const id = (env.ESF_PROVIDER ?? '').trim().toLowerCase();
  if (!id) return sozlanmaganProvayder('ESF_NOT_CONFIGURED');
  const f = Object.prototype.hasOwnProperty.call(adapterlar, id) ? adapterlar[id] : undefined;
  return f ? f(env) : sozlanmaganProvayder('ESF_PROVIDER_NOT_IMPLEMENTED');
}

/** Yuborishdan oldingi yagona yo'l: avval qat'iy validator, keyin provayder. Yaroqsiz hujjat operatorga hech qachon ketmaydi. */
export async function esfQoralamaYubor(p: EsfProvayder, h: EsfHujjat, ctx: { kompaniyaId: number; operationId: string }): Promise<EsfNatija<{ tashqiId: string }>> {
  if (!p.sozlangan) return p.qoralamaYarat(h, ctx);
  const v = esfValidatsiya(h, 'chiquvchi');
  if (!v.ok) return { ok: false, code: 'ESF_INVALID', xabar: 'ESF tekshiruvdan o‘tmadi.', xatolar: v.xatolar };
  const r = await p.qoralamaYarat(h, ctx);
  // Javob chegarasi: adapter `{ ok: true }` ni tashqi ID siz qaytarsa — xato (soxta muvaffaqiyat emas).
  if (r.ok && (typeof r.tashqiId !== 'string' || !r.tashqiId.trim())) return { ok: false, code: 'ESF_PROVIDER_ERROR', xabar: 'Operator hujjat ID sini qaytarmadi.' };
  return r;
}
