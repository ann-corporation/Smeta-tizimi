/**
 * Buyurtmachi puli — ISHORALI model (faqat ko'rsatish; saqlanmaydi, provodkaga tegmaydi). Manba: t2_zakazchik_bugun_v1.
 * Serverdagi qarz = hisob asosi (qabul qilingan F2 yoki Forma-3) − to'langan. Manfiy qiymat QARZ EMAS — avans (oldindan to'langan).
 */
import { ayirma2 } from '../../lib/hisob-yadro';
import type { BugunObyekt } from '../../api/t2-tomon';
import { nullJami } from './bugun-yordam';

export type PulHolati = {
  tur: 'qarz' | 'avans' | 'teng' | 'nomalum';
  /** Musbat qoldiq (qarz yoki avans); noma'lum — null. */
  qoldiq: number | null;
  asos: number | null;
  /** null = to'lov yozuvi yo'q yoki ochilmagan. */
  tolangan: number | null;
  /** Asos: qabul qilingan aktlar (yangi server) yoki Forma-3 (eski server). */
  asosQabul: boolean;
};

export function pulHolati(o: BugunObyekt): PulHolati {
  const q = o.qarz;
  const tolangan = o.tolangan?.summa ?? null;
  const asosQabul = o.f2?.qabul_qqs !== undefined || !!o.f2?.qabul_belgisiz;
  if (q == null || !Number.isFinite(q)) return { tur: 'nomalum', qoldiq: null, asos: null, tolangan, asosQabul };
  const asos = tolangan == null ? q : ayirma2(q, -tolangan);
  return { tur: q > 0 ? 'qarz' : q < 0 ? 'avans' : 'teng', qoldiq: Math.abs(q), asos, tolangan, asosQabul };
}

/** Bir shartnoma obyektlari (shartnoma yo'q — faqat o'zi). */
export const shartnomaGuruhi = (o: BugunObyekt, barchasi: readonly BugunObyekt[]): BugunObyekt[] =>
  o.shartnoma_id == null ? [o] : barchasi.filter((x) => x.shartnoma_id === o.shartnoma_id);

/** Smeta (shartnoma obyektlari bo'yicha) va shartnoma summasi farqi. Bittasi noma'lum yoki farq 1 so'mdan kichik — null (da'vo qilinmaydi). */
export function smetaFarqi(o: BugunObyekt, barchasi: readonly BugunObyekt[]): { smeta: number; shartnoma: number; farq: number } | null {
  const s = nullJami(shartnomaGuruhi(o, barchasi).map((x) => x.smeta?.qqs_bilan));
  if (s.summa == null || s.nomalum > 0 || o.shartnoma_summa == null) return null;
  const farq = ayirma2(s.summa, o.shartnoma_summa);
  return farq == null || Math.abs(farq) < 1 ? null : { smeta: s.summa, shartnoma: o.shartnoma_summa, farq };
}

/** Portfel: qarzlar va avanslar ALOHIDA yig'iladi (bir-birini yeb ketmaydi); bir shartnoma bir marta sanaladi. */
export function qarzAvansJami(obyektlar: readonly BugunObyekt[]): { qarz: number | null; avans: number | null; nomalum: number } {
  const bir = obyektlar.filter((o, i) => o.shartnoma_id == null || o.qarz == null || obyektlar.findIndex((x) => x.shartnoma_id === o.shartnoma_id && x.qarz === o.qarz) === i);
  const holatlar = bir.map(pulHolati);
  const bor = holatlar.filter((h) => h.tur !== 'nomalum');
  if (!bor.length) return { qarz: null, avans: null, nomalum: holatlar.length };
  const tur = (k: PulHolati['tur']) => nullJami(bor.filter((h) => h.tur === k).map((h) => h.qoldiq)).summa ?? 0;
  return { qarz: tur('qarz'), avans: tur('avans'), nomalum: holatlar.length - bor.length };
}
