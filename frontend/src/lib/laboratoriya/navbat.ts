/**
 * Namuna navbati: yozuv AVVAL telefonga saqlanadi, keyin yuboriladi (darvoza va usta navbati bilan bir mexanizm, alohida ombor).
 * Umumiy telefon: har yozuvda egasi (aktorId) bor — boshqa odam kirsa uning nomidan yuborilmaydi. Pul saqlanmaydi.
 */
import { namunaOl, type NamunaKiritma } from '../../api/t2-lab-namuna';
import { yangiOperationId } from '../../api/supabase';
import { navbatOmbori, navbatniYubor, type NavbatOmbor, type NavbatYozuv, type YuborNatija } from '../usta/navbat';

export const LAB_DB = 'qurai-lab-navbat';
/** Yozuvning o'zi emas, sharoit sababli xato: keyinroq o'tadi. Serverning aniq rad javobi (kodli) qayta yuborilmaydi. */
const VAQTINCHA = /^(NETWORK|SERVER_YANGILANMAGAN|AUTH_REQUIRED|HTTP_(0|401|408|429|5\d\d))$/;
export const tarmoqXatosi = (x: { error: string; code?: string }): boolean => (x.code ? VAQTINCHA.test(x.code) : /^Tarmoq: |^Server javob bermadi/.test(x.error));

export type NamunaHolati = { h: 'ketdi' } | { h: 'telefonda' } | { h: 'rad'; matn: string };
export const ombor = (): NavbatOmbor => navbatOmbori(LAB_DB);
export const ozimniki = (y: NavbatYozuv, aktorId: number): boolean => y.payload.aktorId === aktorId;
export const kiritmasi = (y: NavbatYozuv): NamunaKiritma => { const { aktorId: _egasi, ...n } = y.payload; return n as unknown as NamunaKiritma; };

export async function bittasiniYubor(y: NavbatYozuv): Promise<YuborNatija> {
  const r = await namunaOl(y.kompaniyaId, kiritmasi(y), y.id);
  return r.ok ? { ok: true } : { ok: false, qayta: tarmoqXatosi(r), xato: r.error };
}
const yubor = (o: NavbatOmbor, aktorId: number) =>
  navbatniYubor({ ...o, hammasi: async () => (await o.hammasi()).filter((y) => ozimniki(y, aktorId)) }, bittasiniYubor, undefined, `lab:${aktorId}`);
export const labYubor = yubor;

/** Saqlaydi va darhol yuborib ko'radi. Server rad etsa yozuv navbatda qolmaydi: odam formaning o'zida sababini ko'radi. */
export async function namunaSaqla(o: NavbatOmbor, kompaniyaId: number, aktorId: number, n: NamunaKiritma): Promise<NamunaHolati> {
  const y: NavbatYozuv = { id: yangiOperationId(), tur: 'lab', kompaniyaId, obyektId: n.obyektId ?? 0, payload: { ...n, aktorId }, yaratildi: Date.now(), urinish: 0, xato: null };
  await o.qosh(y);
  await yubor(o, aktorId);
  let qoldi = (await o.hammasi()).find((x) => x.id === y.id);
  /* Shu paytda boshqa yuborish ketayotgan bo'lsa unga ilashgan bo'lamiz: yangi yozuv uchun yana bir marta. */
  if (qoldi && !qoldi.urinish && !qoldi.xato) { await yubor(o, aktorId); qoldi = (await o.hammasi()).find((x) => x.id === y.id); }
  if (!qoldi) return { h: 'ketdi' };
  if (!qoldi.xato) return { h: 'telefonda' };
  await o.ochir(y.id);
  return { h: 'rad', matn: qoldi.xato };
}
