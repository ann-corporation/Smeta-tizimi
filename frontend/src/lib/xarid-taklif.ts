/**
 * Xarid kartasi uchun taklif: yetkazuvchi va oxirgi ma'lum narx — omborning kirim tarixidan (OmborKiritish bilan BIR XIL manba:
 * `omborTaklif` + `omborJoriyNarx`). Bu faqat TAKLIF: narx jimgina saqlanmaydi, foydalanuvchi «Qo'llash»ni bossagina maydonga tushadi.
 * Narx faqat QQS holati aniq «QQS siz» bo'lsa qo'llanadi (QQS holati noma'lum narx QQS siz deb taxmin qilinmaydi).
 */
import { omborJoriyNarx, omborTaklif } from '../api/t2-ombor';
import { sbSkladlarOl } from '../api/t2-resurs';
import { joriyNarxQatori } from '../components/ombor/prixod-narx';
import { aniqTaklif, skladTanla } from './xarid-avto';

export type XaridTaklif = {
  kimdan: string | null; kimdanSana: string | null;
  /** Qo'llash mumkin bo'lgan narx (faqat QQS siz va musbat). */
  narxSiz: number | null;
  /** Manba va sana bilan tayyor matn («Oxirgi ma'lum narx: … · kirim · 2026-12-01 · QQS siz»). */
  narxQatori: string | null;
};

const pul = (v: number | null | undefined): string => (v == null || !Number.isFinite(v) ? '—' : Math.round(v).toLocaleString('ru-RU'));

export async function xaridTaklifOl(kompaniyaId: number, obyektId: number | null, nomi: string, birligi: string): Promise<XaridTaklif | null> {
  if (!nomi.trim()) return null;
  const sk = await sbSkladlarOl(kompaniyaId);
  const skladId = sk.ok ? skladTanla(sk.qatorlar ?? [], obyektId) : null;
  if (skladId == null) return null;
  const [tk, jn] = await Promise.all([
    omborTaklif(kompaniyaId, skladId, nomi, 'prixod', undefined, 6),
    birligi.trim() ? omborJoriyNarx(kompaniyaId, skladId, nomi, birligi) : Promise.resolve(null),
  ]);
  const e = tk.ok ? aniqTaklif(tk.takliflar, nomi, birligi) : null;
  const kimdan = e?.kontragent_oxirgi ?? e?.kontragent ?? null;
  const j = jn && jn.ok && jn.narx != null ? jn : null;
  const narxQatori = j ? joriyNarxQatori(j, birligi, pul) : null;
  const narxSiz = j && j.nds_holati === 'nds_siz' && j.narx != null && j.narx > 0 ? j.narx : null;
  if (!kimdan && !narxQatori) return null;
  return { kimdan, kimdanSana: kimdan ? e?.oxirgi_sana ?? null : null, narxSiz, narxQatori };
}
