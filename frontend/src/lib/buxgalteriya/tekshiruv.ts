/**
 * Buxgalteriya ekranlarining «to'g'ri gapirish» qoidalari (toza TS; pul formulasi YO'Q, faqat solishtirish).
 * Uch holat: mos / farq / nomalum. Kirish bo'sh yoki noma'lum bo'lsa hech qachon yashil emas.
 */
import { t } from '../../i18n/til';
import type { Tenglik } from './kompaniya-pnl';
import type { BuxHisobot, BuxOsv, BuxProvodka, BuxSverka, BuxTolovRoyxat } from '../../api/t2-bux-hisob';
import { yaxlit2, yigindi2 } from '../hisob-yadro';

export type Holat3 = 'mos' | 'farq' | 'nomalum';
export type Xulosa3 = { holat: Holat3; sabab: string | null };
const mos: Xulosa3 = { holat: 'mos', sabab: null };
const farq: Xulosa3 = { holat: 'farq', sabab: null };
const nomalum = (sabab: string): Xulosa3 => ({ holat: 'nomalum', sabab });

export function tenglikF3(f3: Tenglik['f3']): Xulosa3 {
  if (f3.holat === 'tekshirib_bolmadi') return nomalum(t('Bu davrda F-3 yo‘q: solishtiradigan hujjat yo‘q.'));
  if ((f3.farq != null && f3.farq !== 0) || f3.sinxronlanmagan_soni > 0) return farq;
  if (f3.soni === 0) return nomalum(t('Bu davrda F-3 yo‘q: solishtiradigan hujjat yo‘q.'));
  if (f3.farq == null || f3.manba == null || f3.daftar == null) return nomalum(t('F-3 yoki daftar summasi noma’lum.'));
  return mos;
}

export function tenglikF2(f2: Tenglik['f2'], f3Soni: number): Xulosa3 {
  if (f2.holat === 'tekshirib_bolmadi') return nomalum(t('Bu davrda F-3 yo‘q: solishtiradigan hujjat yo‘q.'));
  if (f2.farq != null && f2.farq !== 0) return farq;
  if (f3Soni === 0) return nomalum(t('Bu davrda F-3 yo‘q: solishtiradigan hujjat yo‘q.'));
  if (f2.nomalum_soni > 0) return nomalum(t('{n} ta F-3 da F-2 summasi noma‘lum', { n: f2.nomalum_soni }));
  if (f2.farq == null || f2.saqlangan == null || f2.jonli == null) return nomalum(t('F-2 summasi noma’lum.'));
  return mos;
}

export function osvXulosa(o: Pick<BuxOsv, 'jami_dt' | 'jami_kt'>, muvozanatda: boolean): Xulosa3 {
  if (o.jami_dt == null || o.jami_kt == null) return nomalum(t('Jami summalar noma’lum.'));
  if (!muvozanatda) return farq;
  if (o.jami_dt === 0 && o.jami_kt === 0) return nomalum(t('Bu davrda provodka yo‘q: tekshiradigan yozuv yo‘q.'));
  return mos;
}

/** Forma № 1: eskirish (02xx, 05xx) manfiy bo'lishi qonuniy; boshqa manfiy qator — hisob teskari tomonda. */
export function manfiyQatorlar(h: BuxHisobot): number {
  return h.qatorlar.filter((q) => q.tur === 'hisob' && q.summa < 0 && !q.hisoblar.every((k) => /^0[25]/.test(k))).length;
}

export type BalansXulosa = Xulosa3 & { amal: 'xarita' | 'tekshiruv' | null };
export function balansXulosa(h: BuxHisobot): BalansXulosa {
  if (h.tekshiruv == null) return { ...nomalum(t('Server tekshiruv natijasini bermadi.')), amal: null };
  if (Math.abs(h.tekshiruv) >= 0.005) return { ...farq, amal: null };
  if (!h.qatorlar.some((q) => q.summa !== 0)) return { ...nomalum(t('Balans bo‘sh: bu davrgacha provodka yo‘q. «Hujjatlardan yangilash»ni bosing.')), amal: null };
  if (h.xaritalanmagan.length) return { ...nomalum(t('Shaklga kirmagan hisoblar (qoldig‘i bor): {royxat}', { royxat: h.xaritalanmagan.join(', ') })), amal: 'xarita' };
  const n = manfiyQatorlar(h);
  if (n > 0) return { ...nomalum(t('Aktiv va passiv teng, lekin {n} qatorda manfiy qoldiq bor: hisob teskari tomonda turibdi.', { n })), amal: 'tekshiruv' };
  return { ...mos, amal: null };
}

export function sverkaXulosa(s: BuxSverka): Xulosa3 {
  if (s.ogohlantirish.length > 0) return nomalum(t('Kontragent juftligi topilmadi (STIR bo‘yicha): tomonlardan biri ikkinchisini kontragent sifatida STIR bilan kiritmagan.'));
  if (s.holat === 'tekshirib_bolmadi') return nomalum(t('Server sverkani tekshira olmadi.'));
  if (s.farqli_soni > 0) return farq;
  if (s.qatorlar.length === 0) return nomalum(t('Bu davrda ikkala daftarda ham hujjat yo‘q.'));
  return mos;
}

/* ───────── «Tekshiruv oldi» paneli ───────── */

export type TekshiruvQator = { kalit: string; matn: string; hisob: string | null; summa: number | null; juft?: [BuxProvodka, BuxProvodka] };
export type TekshiruvBand = { id: 'takror' | 'bank_mos' | 'manfiy_pul' | 'teskari' | 'qqssiz' | 'ish_haqi' | 'kontragentsiz'; nom: string; holat: Holat3; sabab: string | null; qatorlar: TekshiruvQator[] };

const PUL = new Set(['5010', '5110', '5210']);
const HISOB_KITOB = new Set(['4010', '4310', '6010', '6310']);
const XARID_MANBA = new Set(['ombor_kirim', 'qarz_yetkazish', 'qarz_ish']);
/** Teskari yozuv (storno) va storno qilinganlar hisobga olinmaydi. */
function faolYozuvlar(qatorlar: readonly BuxProvodka[]): BuxProvodka[] {
  const stornolangan = new Set(qatorlar.filter((p) => p.tur === 'storno' && p.storno_id != null).map((p) => p.storno_id));
  return qatorlar.filter((p) => p.tur !== 'storno' && !stornolangan.has(p.id));
}

const KUN = 86_400_000;
const hujjatBelgi = (p: BuxProvodka) => (p.hujjat ?? /Hujjat № ([^;]+)/.exec(p.izoh ?? '')?.[1] ?? '').trim().toLowerCase();
const zid = (a: number | null, b: number | null) => a != null && b != null && a !== b;

/**
 * Ehtimoliy takror: bir xil summa va debet hisobi, kontragent/shartnoma zid emas, va
 * (sana farqi 1 kungacha, biri qo'lda — biri avtomat) yoki (bir xil hujjat raqami, boshqa manba).
 * Bu faqat OGOHLANTIRISH: hech narsa o'zgartirilmaydi.
 */
export function takrorJuftlar(qatorlar: readonly BuxProvodka[]): [BuxProvodka, BuxProvodka][] {
  const guruh = new Map<string, BuxProvodka[]>();
  const juft: [BuxProvodka, BuxProvodka][] = [];
  for (const b of faolYozuvlar(qatorlar)) {
    if (!b.summa) continue;
    const k = `${b.dt}|${b.summa}`;
    const oldingi = guruh.get(k) ?? [];
    for (const a of oldingi) {
      if (zid(a.kontragent_id, b.kontragent_id) || zid(a.shartnoma_id ?? null, b.shartnoma_id ?? null)) continue;
      const yaqin = Math.abs(Date.parse(a.sana.slice(0, 10)) - Date.parse(b.sana.slice(0, 10))) <= KUN;
      const manbaBoshqa = a.manba_tur !== b.manba_tur || a.manba_id !== b.manba_id;
      const raqam = hujjatBelgi(a);
      if ((yaqin && (a.tur === 'qolda') !== (b.tur === 'qolda')) || (manbaBoshqa && raqam !== '' && raqam === hujjatBelgi(b))) juft.push([a, b]);
    }
    guruh.set(k, [...oldingi, b]);
  }
  return juft;
}

export type BankMosligi = Xulosa3 & { kitob: number | null; reestr: number | null; farq: number | null; provodkasiz: number };
/** 5110 ning davr harakati (Dt − Kt) va to'lovlar reestri (kirim − chiqim) solishtiriladi; faqat o'qilgan ma'lumotdan. */
export function bankMosligi(osv: BuxOsv | null, tolov: BuxTolovRoyxat | null): BankMosligi {
  const yoq = (sabab: string): BankMosligi => ({ ...nomalum(sabab), kitob: null, reestr: null, farq: null, provodkasiz: 0 });
  if (!osv) return yoq(t('Oborot-saldo o‘qilmadi.'));
  if (!tolov) return yoq(t('To‘lovlar reestri o‘qilmadi.'));
  if (tolov.tolovlar.length >= tolov.limit) return yoq(t('To‘lovlarning faqat {n} tasi o‘qildi. Davrni toraytiring.', { n: tolov.tolovlar.length }));
  const r = osv.qatorlar.find((x) => x.kod === '5110');
  if (!r && tolov.tolovlar.length === 0) return yoq(t('Bu davrda bank harakati ham, to‘lov ham yo‘q.'));
  const tomon = (y: 'kirim' | 'chiqim') => yigindi2(tolov.tolovlar.filter((x) => x.yonalish === y).map((x) => (x.tur === 'qaytarim' ? Math.abs(x.summa) : x.summa)));
  const kitob = r ? yaxlit2(r.dt - r.kt) : 0;
  const reestr = yaxlit2(tomon('kirim') - tomon('chiqim'));
  const f = yaxlit2(kitob - reestr);
  return { ...(f === 0 ? mos : farq), kitob, reestr, farq: f, provodkasiz: tolov.tolovlar.filter((x) => !x.provodkada).length };
}

/** Aktiv hisob kredit qoldiqda yoki passiv hisob debet qoldiqda — teskari. Eskirish (02xx/05xx) alohida. */
const teskarimi = (tur: string | null, yopilish: number) => (tur === 'aktiv' && yopilish < 0) || (tur === 'passiv' && yopilish > 0);

export function tekshiruvBandlari(osv: BuxOsv | null, qatorlar: readonly BuxProvodka[] | null, jami: number, tolov: BuxTolovRoyxat | null = null): TekshiruvBand[] {
  const osvYoq = !osv ? t('Oborot-saldo o‘qilmadi.') : osv.qatorlar.length === 0 ? t('Bu davrda provodka yo‘q: tekshiradigan yozuv yo‘q.') : null;
  const toliqEmas = !qatorlar ? t('Provodkalar jurnali o‘qilmadi.')
    : qatorlar.length === 0 ? t('Bu davrda provodka yo‘q: tekshiradigan yozuv yo‘q.')
      : qatorlar.length < jami ? t('Faqat {n} ta yozuv o‘qildi (jami {jami}). Davrni toraytiring.', { n: qatorlar.length, jami }) : null;
  const band = (id: TekshiruvBand['id'], nom: string, sababi: string | null, q: TekshiruvQator[]): TekshiruvBand =>
    ({ id, nom, qatorlar: q, holat: q.length ? 'farq' : sababi ? 'nomalum' : 'mos', sabab: sababi });

  const hisoblar = osv?.qatorlar ?? [];
  const hisobQator = (r: BuxOsv['qatorlar'][number]): TekshiruvQator => ({ kalit: r.kod, matn: `${r.kod} · ${r.nom_uz ?? ''}`, hisob: r.kod, summa: r.yopilish });
  const manfiyPul = hisoblar.filter((r) => PUL.has(r.kod) && r.yopilish < 0).map(hisobQator);
  const teskari = hisoblar.filter((r) => !PUL.has(r.kod) && r.kod !== '6710' && !/^0[25]/.test(r.kod) && teskarimi(r.tur, r.yopilish)).map(hisobQator);

  const faol = faolYozuvlar(qatorlar ?? []);
  const provodka = (p: BuxProvodka): TekshiruvQator => ({ kalit: String(p.id), matn: `${p.sana.slice(0, 10)} · ${p.dt} → ${p.kt} · ${p.hujjat ?? p.izoh ?? '—'}`, hisob: p.kt === '6010' ? '6010' : HISOB_KITOB.has(p.dt) ? p.dt : p.kt, summa: p.summa });
  const xarid = faol.filter((p) => p.kt === '6010' && p.dt !== '4410' && (XARID_MANBA.has(p.manba_tur) || (p.manba_tur === 'qolda' && /^(10|20|25)/.test(p.dt))));
  const qqsBor = faol.filter((p) => p.dt === '4410');
  const qqssiz = xarid.filter((p) => !qqsBor.some((q) => (p.manba_id != null ? q.manba_tur === p.manba_tur && q.manba_id === p.manba_id : q.sana === p.sana && q.kontragent_id === p.kontragent_id && q.kt === p.kt))).map(provodka);

  const r6710 = hisoblar.find((r) => r.kod === '6710');
  const ishHaqi: TekshiruvQator[] = r6710 && r6710.yopilish > 0 ? [{ kalit: '6710', matn: t('6710: to‘lov hisoblangan ish haqidan ko‘p (hisoblash yozilmagan bo‘lishi mumkin)'), hisob: '6710', summa: r6710.yopilish }] : [];
  const kontragentsiz = faol.filter((p) => p.kontragent_id == null && (HISOB_KITOB.has(p.dt) || HISOB_KITOB.has(p.kt))).map(provodka);

  const juftlar = takrorJuftlar(qatorlar ?? []);
  const takror: TekshiruvQator[] = juftlar.map(([a, b]) => ({ kalit: `${a.id}-${b.id}`, matn: `${a.sana.slice(0, 10)} · Dt ${a.dt}`, hisob: a.dt, summa: a.summa, juft: [a, b] }));
  const bank = bankMosligi(osv, tolov);
  /* Pul hisobida takror yoki to'lovlar bilan farq bo'lsa, «manfiy emas» yashili chalg'itadi. */
  const pulShubhali = bank.holat === 'farq' || juftlar.some(([a]) => PUL.has(a.dt));
  const pulSabab = osvYoq ?? (pulShubhali ? t('Qoldiqning o‘zi to‘g‘riligi shubhali: ehtimoliy takror yoki to‘lovlar bilan farq bor.') : null);
  const qoshimcha: TekshiruvBand[] = [];
  if (takror.length) qoshimcha.push(band('takror', t('Ehtimoliy takror yozuvlar'), null, takror));
  if (bank.holat === 'farq' || (bank.holat === 'nomalum' && tolov)) qoshimcha.push({ id: 'bank_mos', nom: t('Bank qoldig‘i to‘lovlar bilan mosmi'), holat: bank.holat, sabab: bank.sabab, qatorlar: [] });

  return [
    ...qoshimcha,
    band('manfiy_pul', t('Kassa va bank qoldig‘i manfiy emasmi'), pulSabab, manfiyPul),
    band('teskari', t('Teskari qoldiqli hisoblar'), osvYoq, teskari),
    band('qqssiz', t('QQS ajratilmagan xaridlar'), toliqEmas, qqssiz),
    band('ish_haqi', t('Hisoblanmasdan to‘langan ish haqi'), osvYoq, ishHaqi),
    band('kontragentsiz', t('Kontragentsiz hisob-kitob yozuvlari'), toliqEmas, kontragentsiz),
  ];
}
