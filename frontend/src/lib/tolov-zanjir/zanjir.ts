/**
 * To'lov zanjiri paneli — sof model (React yo'q, so'rov yo'q). Faqat MAVJUD RPC javoblari ko'rsatiladi:
 *  - Buyurtmachi → GC: t2_qarz_svod_v1 (F2 ustamasiz, F3, to'langan, qarz), t2_tomon_tolov_royxat_v1 (xabari kutilayotgan to'lov),
 *    t2_rahbar_panel_v1 (F2 ustamali — faqat obyekt kesimida);
 *  - GC → sub: t2_sub_boshqaruv_v1 (topshirilgan, kelishilgan narx), t2_sub_akt_royxat_v1 (qabul qilingan aktlar), t2_qarzdorlik_royxat_v1 (kreditor qarz).
 * Pul qoidasi: null = «noma'lum» (0 EMAS); ruxsat/grant yo'q = «ko'rinmaydi» (qiymatdan qat'i nazar); platforma ishi = raqamsiz belgi.
 * Yangi pul arifmetikasi yo'q: jamlash — mavjud hisob-yadro (yigindi2Qatiy/qatorSumma) va qarzdorlik yigNull/debitorJami.
 */
import { qatorSumma, yigindi2Qatiy } from '../hisob-yadro';
import { yigNull } from '../qarzdorlik/hisob';
import { debitorJami, debitorQarzNormal, type DebitorQator } from '../qarzdorlik/debitor';
import type { SummaPaket } from '../summa-paket';
import type { QarzShartnoma } from '../../api/t2-qarzdorlik';
import type { TolovXabari } from '../../api/t2-tomon';
import type { SubAktQisqa, SubTopshiriq } from '../../api/t2-sub';

export type NomalumSabab = 'obyekt_tanlang' | 'shartnoma_kesim_yoq' | 'malumot_yoq' | 'manba_bermaydi' | 'f3_yoq';
export type Katak =
  | { holat: 'qiymat'; qiymat: number }
  | { holat: 'nomalum'; sabab?: NomalumSabab }
  | { holat: 'korinmaydi' }
  | { holat: 'platforma' };
export type Daraja = 'qqs_bilan' | 'ustamali' | 'ustamasiz' | 'qqs_siz' | 'soni';
export type ZanjirQator = { kalit: string; daraja: Daraja; katak: Katak };

export type Manba<T> = { holat: 'yuklanmoqda' } | { holat: 'ok'; data: T } | { holat: 'korinmaydi' } | { holat: 'xato' };
export const YUKLANMOQDA: Manba<never> = { holat: 'yuklanmoqda' };

const RUXSAT_YOQ = /RUXSAT|PERMISSION|FORBIDDEN|GRANT|DENIED|\b403\b|insufficient_privilege/i;
/** Server xatosi: ruxsat/grant yo'qligi — «ko'rinmaydi»; qolgani — «xato» (noma'lum). */
export function xatoManba(error?: string | null, code?: string | null): Manba<never> {
  return RUXSAT_YOQ.test(`${code ?? ''} ${error ?? ''}`) ? { holat: 'korinmaydi' } : { holat: 'xato' };
}
export const okManba = <T,>(data: T): Manba<T> => ({ holat: 'ok', data });

const son = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
export const nomalum = (sabab?: NomalumSabab): Katak => ({ holat: 'nomalum', ...(sabab ? { sabab } : {}) });
/** null/NaN — «noma'lum»; 0 — haqiqiy 0 (faqat manba ruxsat bergan bo'lsa). */
export const qiymatKatak = (v: number | null | undefined, sabab?: NomalumSabab): Katak => (son(v) ? { holat: 'qiymat', qiymat: v } : nomalum(sabab));
export const PLATFORMA: Katak = { holat: 'platforma' };

/** Manba holati katakka ta'sir qiladi: ko'rinmaydi / yuklanmaydi (noma'lum) / ma'lum bo'lsa fn. */
function manbaKatak<T>(m: Manba<T> | null | undefined, fn: (d: T) => Katak): Katak {
  if (!m) return nomalum('manba_bermaydi');
  if (m.holat === 'korinmaydi') return { holat: 'korinmaydi' };
  if (m.holat !== 'ok') return nomalum();
  return fn(m.data);
}

export type Kesim = { obyektId: number | null; shartnomaId: number | null };

/* ───────────── 1) Buyurtmachi → GC ───────────── */
export type DebitorKesim = { qatorlar: DebitorQator[]; qarzNomalum: number };
export function debitorTanla(q: ReadonlyArray<DebitorQator>, k: Kesim): DebitorQator[] {
  return debitorQarzNormal(q).filter((x) => x.yonalish === 'debitor'
    && (k.shartnomaId == null || x.shartnoma_id === k.shartnomaId)
    && (k.obyektId == null || x.obyektlar.some((o) => o.id === k.obyektId)));
}

export function buyurtmachiGc(p: { debitor: Manba<DebitorQator[]>; kesim: Kesim; f2Paket: Manba<SummaPaket | null> | null; xabarlar: Manba<TolovXabari[]> }): ZanjirQator[] {
  const d = p.debitor;
  const jami = d.holat === 'ok' ? debitorJami(debitorTanla(d.data, p.kesim)) : null;
  const bos = d.holat === 'ok' && debitorTanla(d.data, p.kesim).length === 0;
  const dk = (f: (j: NonNullable<typeof jami>) => number | null, sabab?: (j: NonNullable<typeof jami>) => NomalumSabab | undefined): Katak =>
    manbaKatak(d, () => (bos || !jami ? nomalum('malumot_yoq') : qiymatKatak(f(jami), sabab?.(jami))));
  // Q-Z1: tanlangan shartnomalarning hammasida F-3 sotuvi yo'q — qarz noma'lum, sababi bilan (0 ham, manfiy ham emas).
  const qarzSabab = (j: NonNullable<typeof jami>): NomalumSabab | undefined => (j.qarzF3Yoq > 0 && j.qarzF3Yoq === j.soni ? 'f3_yoq' : undefined);

  // F2 ustamali — faqat obyekt kesimida (rahbar paneli paketi); shartnoma kesimida manba bermaydi.
  const ustamali: Katak = p.kesim.shartnomaId != null ? nomalum('shartnoma_kesim_yoq')
    : p.kesim.obyektId == null ? nomalum('obyekt_tanlang')
      : manbaKatak(p.f2Paket, (x) => qiymatKatak(x?.ustamali));

  // To'lov xabari: obyekt bo'yicha; shartnoma kesimiga bog'lanmagan.
  const xab = (f: (r: TolovXabari[]) => Katak): Katak => (p.kesim.shartnomaId != null ? nomalum('shartnoma_kesim_yoq')
    : manbaKatak(p.xabarlar, (r) => f(r.filter((x) => x.holat === 'xabar' && (p.kesim.obyektId == null || x.obyekt_id === p.kesim.obyektId)))));

  return [
    { kalit: 'f2_ustamasiz', daraja: 'ustamasiz', katak: dk((j) => j.f2) },
    { kalit: 'f2_ustamali', daraja: 'ustamali', katak: ustamali },
    { kalit: 'f3', daraja: 'qqs_bilan', katak: dk((j) => j.f3) },
    { kalit: 'tolangan', daraja: 'qqs_bilan', katak: dk((j) => j.tolangan) },
    { kalit: 'qarz', daraja: 'qqs_bilan', katak: dk((j) => j.qarz, qarzSabab) },
    { kalit: 'xabar_soni', daraja: 'soni', katak: xab((r) => ({ holat: 'qiymat', qiymat: r.length })) },
    { kalit: 'xabar_summa', daraja: 'qqs_bilan', katak: xab((r) => (r.length === 0 ? nomalum('malumot_yoq') : qiymatKatak(yigNull(r.map((x) => x.summa))))) },
  ];
}

/* ───────────── 2) GC → sub ───────────── */
export type SubKirish = {
  topshiriqlar: Manba<SubTopshiriq[]> | null; // faqat obyekt kesimida so'raladi
  aktlar: Manba<SubAktQisqa[]>;
  kreditor: Manba<QarzShartnoma[]>;
  kesim: Kesim;
};
const subSh = (s: QarzShartnoma) => s.turi === 'subpudrat';

export function gcSub(p: SubKirish): ZanjirQator[] {
  const k = p.kesim;
  const topshir = (f: (t: SubTopshiriq[]) => Katak): Katak => (k.shartnomaId != null ? nomalum('shartnoma_kesim_yoq')
    : k.obyektId == null ? nomalum('obyekt_tanlang')
      : manbaKatak(p.topshiriqlar, (t) => (t.length === 0 ? nomalum('malumot_yoq') : f(t))));
  const akt = (f: (a: SubAktQisqa[]) => Katak): Katak => (k.shartnomaId != null ? nomalum('shartnoma_kesim_yoq')
    : manbaKatak(p.aktlar, (a) => f(a.filter((x) => x.holat === 'qabul' && (k.obyektId == null || x.obyekt_id === k.obyektId)))));
  const kred = (f: (s: QarzShartnoma[]) => Katak): Katak => manbaKatak(p.kreditor, (all) => {
    const s = all.filter((x) => subSh(x) && (k.shartnomaId == null || x.shartnoma_id === k.shartnomaId) && (k.obyektId == null || x.obyektlar.some((o) => o.id === k.obyektId)));
    return s.length === 0 ? nomalum('malumot_yoq') : f(s);
  });
  return [
    // Kelishilgan narx x topshirilgan hajm (QQS siz); narxi kelishilmagan qator bo'lsa jami noma'lum (yigindi2Qatiy).
    { kalit: 'sub_topshirilgan', daraja: 'qqs_siz', katak: topshir((t) => qiymatKatak(yigindi2Qatiy(t.map((x) => qatorSumma(x.hajm, x.narx))))) },
    { kalit: 'sub_topshirilgan_qabul', daraja: 'qqs_siz', katak: topshir((t) => qiymatKatak(yigindi2Qatiy(t.map((x) => qatorSumma(x.qabul_hajm, x.narx))))) },
    { kalit: 'sub_qabul_akt_soni', daraja: 'soni', katak: akt((a) => ({ holat: 'qiymat', qiymat: a.length })) },
    { kalit: 'sub_qabul_akt_summa', daraja: 'qqs_siz', katak: akt((a) => (a.length === 0 ? nomalum('malumot_yoq') : qiymatKatak(yigindi2Qatiy(a.map((x) => x.jami_qqs_siz))))) },
    { kalit: 'sub_kreditor_qarz', daraja: 'qqs_bilan', katak: kred((s) => qiymatKatak(yigNull(s.map((x) => x.qarz)))) },
    { kalit: 'sub_tolangan', daraja: 'qqs_bilan', katak: kred((s) => qiymatKatak(yigNull(s.map((x) => x.tolangan)))) },
  ];
}

/* ───────────── 3) Platforma kutilmoqda (raqamsiz) ─────────────
 * Ushlanma, avans zachoti va aktga bog'langan to'lov endi shartnoma kesimida serverdan ko'rsatiladi (shart.ts, ShartnomaTolovShart). */
export const PLATFORMA_KATAKLAR = ['sub_brigada', 'sub_esf'] as const;
export type PlatformaKalit = typeof PLATFORMA_KATAKLAR[number];
export const platformaQatorlar = (): Array<{ kalit: PlatformaKalit; katak: Katak }> => PLATFORMA_KATAKLAR.map((kalit) => ({ kalit, katak: PLATFORMA }));

/** /api/tomon javobi → Manba (xato: ruxsat yo'q = ko'rinmaydi). */
export function tomonManba<T, U>(r: { ok: true; natija: T } | { ok: false; error: string; code?: string }, ol: (n: T) => U): Manba<U> {
  return r.ok ? okManba(ol(r.natija)) : xatoManba(r.error, r.code);
}
