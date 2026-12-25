/**
 * Buxgalteriya ekranlarining «to'g'ri gapirish» qoidalari (toza TS; pul formulasi YO'Q, faqat solishtirish).
 * Uch holat: mos / farq / nomalum. Kirish bo'sh yoki noma'lum bo'lsa hech qachon yashil emas.
 */
import { t } from '../../i18n/til';
import type { Tenglik } from './kompaniya-pnl';
import type { BuxHisobot, BuxOsv, BuxProvodka, BuxSverka } from '../../api/t2-bux-hisob';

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

export type TekshiruvQator = { kalit: string; matn: string; hisob: string | null; summa: number | null };
export type TekshiruvBand = { id: 'manfiy_pul' | 'teskari' | 'qqssiz' | 'ish_haqi' | 'kontragentsiz'; nom: string; holat: Holat3; sabab: string | null; qatorlar: TekshiruvQator[] };

const PUL = new Set(['5010', '5110', '5210']);
const HISOB_KITOB = new Set(['4010', '4310', '6010', '6310']);
const XARID_MANBA = new Set(['ombor_kirim', 'qarz_yetkazish', 'qarz_ish']);
/** Aktiv hisob kredit qoldiqda yoki passiv hisob debet qoldiqda — teskari. Eskirish (02xx/05xx) alohida. */
const teskarimi = (tur: string | null, yopilish: number) => (tur === 'aktiv' && yopilish < 0) || (tur === 'passiv' && yopilish > 0);

export function tekshiruvBandlari(osv: BuxOsv | null, qatorlar: readonly BuxProvodka[] | null, jami: number): TekshiruvBand[] {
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

  const yozuvlar = (qatorlar ?? []).filter((p) => p.tur !== 'storno');
  const stornolangan = new Set((qatorlar ?? []).filter((p) => p.tur === 'storno' && p.storno_id != null).map((p) => p.storno_id));
  const faol = yozuvlar.filter((p) => !stornolangan.has(p.id));
  const provodka = (p: BuxProvodka): TekshiruvQator => ({ kalit: String(p.id), matn: `${p.sana.slice(0, 10)} · ${p.dt} → ${p.kt} · ${p.hujjat ?? p.izoh ?? '—'}`, hisob: p.kt === '6010' ? '6010' : HISOB_KITOB.has(p.dt) ? p.dt : p.kt, summa: p.summa });
  const xarid = faol.filter((p) => p.kt === '6010' && p.dt !== '4410' && (XARID_MANBA.has(p.manba_tur) || (p.manba_tur === 'qolda' && /^(10|20|25)/.test(p.dt))));
  const qqsBor = faol.filter((p) => p.dt === '4410');
  const qqssiz = xarid.filter((p) => !qqsBor.some((q) => (p.manba_id != null ? q.manba_tur === p.manba_tur && q.manba_id === p.manba_id : q.sana === p.sana && q.kontragent_id === p.kontragent_id && q.kt === p.kt))).map(provodka);

  const r6710 = hisoblar.find((r) => r.kod === '6710');
  const ishHaqi: TekshiruvQator[] = r6710 && r6710.yopilish > 0 ? [{ kalit: '6710', matn: t('6710: to‘lov hisoblangan ish haqidan ko‘p (hisoblash yozilmagan bo‘lishi mumkin)'), hisob: '6710', summa: r6710.yopilish }] : [];
  const kontragentsiz = faol.filter((p) => p.kontragent_id == null && (HISOB_KITOB.has(p.dt) || HISOB_KITOB.has(p.kt))).map(provodka);

  return [
    band('manfiy_pul', t('Kassa va bank qoldig‘i manfiy emasmi'), osvYoq, manfiyPul),
    band('teskari', t('Teskari qoldiqli hisoblar'), osvYoq, teskari),
    band('qqssiz', t('QQS ajratilmagan xaridlar'), toliqEmas, qqssiz),
    band('ish_haqi', t('Hisoblanmasdan to‘langan ish haqi'), osvYoq, ishHaqi),
    band('kontragentsiz', t('Kontragentsiz hisob-kitob yozuvlari'), toliqEmas, kontragentsiz),
  ];
}
