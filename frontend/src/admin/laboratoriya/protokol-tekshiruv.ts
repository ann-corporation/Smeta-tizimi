/**
 * protokol-tekshiruv.ts — laboratoriya protokolini YUBORISHDAN OLDIN tekshirish (sof funksiyalar).
 * Chegaralar normativ emas — faqat «jismonan bunday bo‘lmaydi» (kiritish xatosi); server ham tekshiradi.
 * Normativ koeffitsiyent va statistik qabul qoidasi YO‘Q: bir nechta kub bo‘lsa oddiy o‘rtacha olinadi.
 */
import type { SinovMaydon } from '../../api/t2-lab-sorov';
import { natijaMaslahati } from '../../lib/laboratoriya/sinov-maslahat';
import { t } from '../../i18n/til';

export const KUB_KALIT = 'olchangan_mpa';
/** Alohida kub natijalari: uchta kub maydonidan avtomat to‘ladi, formada alohida chizilmaydi. */
export const KUB_MAYDON = /^kub\d_mpa$/;
export type Xatolar = Record<string, { matn: string; bosh?: boolean }>;

export const sonOqi = (v: string | null | undefined): number | null => {
  const s = String(v ?? '').replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** kalit → [past, yuqori, past qiymatning o‘zi mumkinmi, butun son]. Server 20270226100000 bilan bir xil oraliq. */
const CHEGARA: Record<string, [number, number, boolean?, boolean?]> = {
  kub1_mpa: [0, 200], kub2_mpa: [0, 200], kub3_mpa: [0, 200], olchangan_mpa: [0, 200], talab_mpa: [0, 200], yosh_kun: [0, 36500], namuna_soni: [0, 1000, false, true],
  olchangan_k: [0, 1.5], talab_k: [0, 1.5], qalinlik_sm: [0, 10000],
  sinov_bosimi_mpa: [0, 1000], ushlab_turish_min: [0, 100000], bosim_pasayishi_mpa: [0, 1000, true], ruxsat_pasayish_mpa: [0, 1000, true],
  megger_kuchlanish_v: [0, 100000], izolyatsiya_mom: [0, 10000000, true], talab_izolyatsiya_mom: [0, 10000000], kontur_om: [0, 10000000, true],
};

/** Bitta son qiymatining xatosi (bo‘sh qiymat — null: majburiylik alohida). */
export function sonXatosi(kalit: string, v: string): string | null {
  if (!v.trim()) return null;
  const n = sonOqi(v);
  if (n == null) return t('Son kerak');
  const [past, yuqori, pastMumkin, butun] = CHEGARA[kalit] ?? [0, 1e12, true];
  if (butun && !Number.isInteger(n)) return t('Butun son kiriting');
  if (n < past || (n === past && !pastMumkin)) return pastMumkin ? t('Manfiy bo‘lmasligi kerak') : t('0 dan katta bo‘lishi kerak');
  if (n > yuqori) return t('Juda katta qiymat: ko‘pi bilan {n}', { n: yuqori });
  return null;
}

/** Kublar o‘rtachasi: faqat to‘g‘ri qiymatlar to‘liq bo‘lsa; 2 xonagacha PASTGA (o‘rtacha talabdan sun’iy oshib ketmasin). */
export function ortacha(kublar: readonly string[]): number | null {
  const toliq = kublar.filter((x) => x.trim());
  if (!toliq.length || toliq.some((x) => sonXatosi(KUB_KALIT, x))) return null;
  const jami = toliq.reduce((s, x) => s + sonOqi(x)!, 0);
  return Math.floor((jami / toliq.length) * 100 + 1e-7) / 100;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Sinov sanasi − quyma sanasi (kun). Biri yo‘q yoki teskari bo‘lsa null. */
export function yoshKun(quyma: string | null | undefined, sinov: string | null | undefined): number | null {
  if (!quyma || !sinov || !ISO.test(quyma) || !ISO.test(sinov)) return null;
  const k = Math.round((Date.parse(sinov) - Date.parse(quyma)) / 86400000);
  return Number.isFinite(k) && k >= 0 ? k : null;
}

export const sanaKun = (v: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '—';
};

/** Formadagi kiritmalardan serverga ketadigan qiymatlar: kublar → o‘rtacha, sanalardan yosh. */
export function samaraliQiymat(maydonlar: readonly SinovMaydon[], qiymat: Record<string, string>, kublar: readonly string[], sana: string, yoshQolda: boolean): Record<string, string> {
  const out = { ...qiymat };
  if (maydonlar.some((m) => m.kalit === KUB_KALIT)) {
    const o = ortacha(kublar);
    // Xato kub bo‘lsa o‘rtacha yo‘q: xato matni kubning o‘zida, qiymat yuborilmaydi.
    out[KUB_KALIT] = o == null ? '' : String(o);
    // Har kubning o‘zi ham saqlanadi (katalogda maydon bo‘lsa).
    [0, 1, 2].forEach((i) => { const k = `kub${i + 1}_mpa`; if (maydonlar.some((m) => m.kalit === k)) out[k] = o == null ? '' : (kublar[i] ?? ''); });
  }
  if (!yoshQolda && maydonlar.some((m) => m.kalit === 'yosh_kun')) {
    const y = yoshKun(qiymat.quyma_sana, sana);
    if (y != null) out.yosh_kun = String(y);
  }
  return out;
}

export function protokolTekshir(p: {
  sinovTuri: string; maydonlar: readonly SinovMaydon[]; qiymat: Record<string, string>; kublar: readonly string[];
  natija: string; sana: string; bugun: string;
}): Xatolar {
  const x: Xatolar = {};
  if (p.sana && p.sana > p.bugun) x.protokol_sana = { matn: t('Sinov sanasi kelajakda bo‘lmaydi') };
  if (p.natija === 'nomalum') return x;   // noma’lum natijada o‘lchovlar saqlanmaydi
  const q = samaraliQiymat(p.maydonlar, p.qiymat, p.kublar, p.sana, true);
  for (const m of p.maydonlar) {
    if (KUB_MAYDON.test(m.kalit)) continue;
    if (m.kalit === KUB_KALIT) {
      const xato = p.kublar.map((v, i) => { const e = sonXatosi(KUB_KALIT, v); return e ? `${i + 1}-${t('kub')}: ${e}` : null; }).find(Boolean);
      if (xato) x[m.kalit] = { matn: xato };
      else if (m.majburiy && !p.kublar.some((v) => v.trim())) x[m.kalit] = { matn: t('To‘ldirilmagan: {nom}', { nom: m.nom }), bosh: true };
      continue;
    }
    const v = (p.qiymat[m.kalit] ?? '').trim();
    if (!v) {
      const avto = m.kalit === 'yosh_kun' && yoshKun(p.qiymat.quyma_sana, p.sana) != null;
      if (m.majburiy && !avto) x[m.kalit] = { matn: t('To‘ldirilmagan: {nom}', { nom: m.nom }), bosh: true };
    } else if (m.tur === 'son') {
      const e = sonXatosi(m.kalit, v);
      if (e) x[m.kalit] = { matn: e };
    }
  }
  const quyma = p.qiymat.quyma_sana;
  if (quyma && p.sana && quyma > p.sana) x.quyma_sana = { matn: t('Sinov sanasi quyma sanasidan oldin bo‘lmaydi') };
  const yosh = sonOqi(p.qiymat.yosh_kun);
  const hisob = yoshKun(quyma, p.sana);
  if (!x.yosh_kun && yosh != null && hisob != null && yosh > hisob) x.yosh_kun = { matn: t('Sanalar bo‘yicha yosh {n} kundan oshmaydi', { n: hisob }) };
  else if (!x.yosh_kun && hisob === 0 && p.maydonlar.some((m) => m.kalit === 'yosh_kun') && yosh == null) x.yosh_kun = { matn: t('0 dan katta bo‘lishi kerak') };
  const m = natijaMaslahati(p.sinovTuri, q);
  if (p.natija === 'mos' && m?.natija === 'mos_emas') x.natija = { matn: t('«Mos» deb bo‘lmaydi: {sabab}. «Mos emas» ni tanlang.', { sabab: m.sabab }) };
  return x;
}

/** Server rad javobi → qaysi maydon va qanday matn. Kodsiz (eski server) — server matni umumiy xato bo‘lib qoladi. */
export function serverXatosi(code: string | undefined, error: string, maydonlar: readonly SinovMaydon[] = []): { maydon: string | null; matn: string } {
  switch (code) {
    case 'LAB_QIYMAT': return { maydon: /\(([a-z0-9_]+)\)/.exec(error)?.[1] ?? null, matn: t('Qiymat noto‘g‘ri: oraliqdan tashqarida') };
    case 'LAB_NATIJA_ZID': return { maydon: 'natija', matn: t('«Mos» deb bo‘lmaydi: o‘lchangan qiymat talabni qanoatlantirmaydi') };
    case 'LAB_SANA': return /Quyma sanasi noto/.test(error)
      ? { maydon: 'quyma_sana', matn: t('Quyma sanasi noto‘g‘ri') }
      : { maydon: 'protokol_sana', matn: t('Sinov sanasi quyma sanasidan oldin bo‘lmaydi') };
    case 'LAB_YOSH': return { maydon: 'yosh_kun', matn: t('Yosh quyma va sinov sanalariga zid') };
    case 'NARX_NOTOGRI': return { maydon: 'summa', matn: t('Summa manfiy yoki juda katta bo‘lmasligi kerak') };
    case 'MIQDOR_NOTOGRI': return { maydon: 'hajm', matn: t('Hajm 0 dan katta bo‘lishi kerak') };
    case 'TALAB_OZGARMAYDI': return { maydon: /klass/i.test(error) ? 'marka_sinf' : 'talab_mpa', matn: t('Talabni (klass, MPa) rahbar yoki PTO o‘zgartiradi: laborant faqat natijani yozadi') };
    case 'FAYL_KERAK': return { maydon: 'fayl', matn: t('Protokol faylini (PDF / skan) biriktiring') };
    case 'RAQAM_KERAK': return { maydon: 'raqam', matn: t('Protokol raqamini kiriting') };
    case 'XULOSA_KERAK': return { maydon: 'xulosa', matn: t('«Mos emas» yoki «noma‘lum» uchun xulosa yozing') };
    case 'MAYDON': return { maydon: maydonlar.find((m) => error.endsWith(`: ${m.nom}`))?.kalit ?? null, matn: error };
    default: return { maydon: null, matn: error };
  }
}
