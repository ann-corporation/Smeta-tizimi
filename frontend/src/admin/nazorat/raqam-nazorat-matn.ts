/**
 * raqam-nazorat-matn.ts — «Raqamlar nazorati» uchun sof (toza) mantiq: matnlar, havolalar, akt qatori holati.
 * Hech narsa hisoblanmaydi: server (t2_kesh_raqam_nazorat_v1) bergan holat va summalar odam tiliga o‘giriladi.
 * QOIDA: solishtirilmagan narsa hech qachon «mos» emas; noma’lum pul «—» (0 emas).
 */
import { t } from '../../i18n/til';
import { pulMatni } from '../../lib/format-yagona';
import type { RaqamAkt, RaqamJami, RaqamTopilma } from '../../api/t2-document-control';

export const raqamSon = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** Nima farq qilayotgani (oddiy so‘z bilan). */
export function topilmaSarlavha(kod: string): string {
  switch (kod) {
    case 'qator_yigindi': return t('Qatorlar yig‘indisi akt jamiga mos kelmaydi');
    case 'ustama_qollangan': return t('Ustama qo‘llanmagan ko‘rinadi');
    case 'qogoz_jami': return t('Tizim jami qog‘ozdagi jamidan farq qiladi');
    case 'reestr_jami': return t('Tizim jami imzolangan reestrdan farq qiladi');
    case 'bekor_reestrda': return t('Bekor qilingan akt reestrda hali faol');
    case 'narxsiz_qator': return t('Narxsiz qatorlar bor: jami to‘liq emas');
    case 'foiz_nomalum': return t('Noma’lum foiz nol deb olingan');
    case 'effektiv_foiz': return t('Foiz teskari hisoblab yozilgan (effektiv foiz)');
    case 'saqlangan_podval': return t('Saqlangan podval jami qayta hisoblangandan farq qiladi');
    case 'resurs_norma': return t('Resurs hajmi ish hajmi × norma ga teng emas');
    case 'takror_akt': return t('Shu akt ikki marta kiritilgan bo‘lishi mumkin (gumon)');
    case 'f3_aktsiz': return t('F-3 ga bitta ham akt bog‘lanmagan');
    case 'f3_summa': return t('F-3 jami bog‘langan aktlar jamidan farq qiladi');
    case 'kum_fakt': return t('Jami F-2 hajmi fakt hajmidan oshib ketgan');
    case 'kum_smeta': return t('Jami F-2 hajmi smeta hajmidan oshib ketgan');
    default: return t('Raqam tekshiruvi');
  }
}

const NOM: Record<string, () => string> = {
  qator_yigindi: () => t('Qatorlar yig‘indisi'), ustama_qollangan: () => t('Ustama'), qogoz_jami: () => t('Qog‘oz jami bilan solishtirish'),
  reestr_jami: () => t('Reestr bilan solishtirish'), narxsiz_qator: () => t('Narxsiz qatorlar'), foiz_nomalum: () => t('Foizlar'), effektiv_foiz: () => t('Foizlar'),
  saqlangan_podval: () => t('Saqlangan podval'), resurs_norma: () => t('Resurs normasi'), takror_akt: () => t('Takror akt'), bekor_reestrda: () => t('Bekor akt'),
  f3_aktsiz: () => t('F-3 aktlari'), f3_summa: () => t('F-3 jami'), kum_fakt: () => t('F-2 va fakt'), kum_smeta: () => t('F-2 va smeta'),
};
/** Qatordagi sarlavha: farq bo‘lsa — nima farq qilgani; solishtirilmagan bo‘lsa «farq» deb aytilmaydi. */
export function topilmaSarlavhaHolat(kod: string, holat: string, sabab?: string | null, tafsilot?: Record<string, any> | null): string { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (holat === 'malumot') {
    if (sabab === 'resurs_qogoz_mos') return t('Ma’lumot: resurs hajmi normadan boshqa, lekin akt jami qog‘ozga teng');
    const k = raqamSon(tafsilot?.malumot?.koeffitsientlar?.[0]);
    return k != null ? t('Ma’lumot: normaga koeffitsient qo‘llangan ×{k}', { k: String(k) }) : t('Ma’lumot: normaga koeffitsient qo‘llangan');
  }
  if (holat === 'eslatma' && sabab === 'resurs_tizimli') {
    const k = raqamSon(tafsilot?.tizimli?.nisbatlar?.[0]);
    return k != null ? t('Hamma aktlarda norma ×{k} olingan', { k: String(k) }) : t('Hamma aktlarda norma boshqacha olingan');
  }
  return holat !== 'solishtirib_bolmadi' ? topilmaSarlavha(kod) : t('Tekshirib bo‘lmadi: {nom}', { nom: (NOM[kod] ?? (() => t('Raqam tekshiruvi')))() });
}

/** Sababi (nima uchun shunday). `sabab` — serverdagi kod. */
export function sababMatni(kod: string, sabab: string | null): string {
  switch (sabab) {
    case 'qator_yigindi_farq': return t('Qatorlarni qo‘shib chiqilganda boshqa son chiqdi; akt jami boshqa yo‘l bilan hisoblangan.');
    case 'podval_bor_ustama_nol': return t('Aktda podval bor, lekin ustamali jami ustamasiz jamiga teng: ustama qo‘llanmagan.');
    case 'podvalsiz_ustamasiz': return t('Shartnomada foizlar bor, aktda esa podval yo‘q: ustama qo‘llanmagan bo‘lishi mumkin.');
    case 'foiz_manbasi_yoq': return t('Foiz manbai topilmadi: ustama tekshirib bo‘lmadi.');
    case 'qogoz_farq': return t('Qog‘ozga kiritilgan jami bilan tizim jami boshqa.');
    case 'qogoz_jami_yoq': return t('Qog‘oz jami kiritilmagan: solishtirib bo‘lmadi.');
    case 'qogoz_masshtab': return t('Qog‘oz jami boshqa o‘lchovda (masshtab): solishtirib bo‘lmadi.');
    case 'reestr_farq': return t('Imzolangan reestrdagi jami bilan tizim jami boshqa.');
    case 'reestr_yoq': return t('Bu akt reestrda topilmadi: solishtirib bo‘lmadi.');
    case 'reestr_avto': return t('Reestr yozuvini tizimning o‘zi hisoblab yozgan: u mustaqil dalil emas, solishtirib bo‘lmadi.');
    case 'saqlangan_hosila': return t('Saqlangan jami hujjatdan emas, tizim hisobidan yozilgan: mustaqil dalil emas, solishtirib bo‘lmadi.');
    case 'resurs_norma_yoq': return t('Resursda norma yo‘q: ish hajmi × norma bilan solishtirib bo‘lmadi.');
    case 'bekor_akt_reestrda_faol': return t('Akt bekor qilingan, reestrda esa hali faol turibdi.');
    case 'jami_toliq_emas': return t('Narxi yo‘q qatorlar jamiga kirmagan (nol emas, noma’lum): jami to‘liq emas.');
    case 'foiz_nomalum_nol_olingan': return t('Ba’zi foizlar noma’lum edi va nol deb olingan.');
    case 'effektiv_foiz_yozilgan': return t('Foiz shartnomadan emas, jamidan teskari hisoblab yozilgan.');
    case 'saqlangan_farq': return t('Aktda saqlangan podval jami hozirgi hisobdan boshqa.');
    case 'resurs_norma_farq': return t('Resurs hajmi shu aktdagi ish hajmi × norma dan boshqa (masalan, ish hajmi kamaytirilgan, resurs eski hajmda qolgan). Zamena va t·km qatorlari solishtirilmagan; qo‘lda o‘zgartirilgan norma ajratilmaydi.');
    case 'resurs_tizimli': return t('Bitta resurs qatori obyektning bir necha aktida normadan KAM, aynan bir xil nisbatda (masalan, qatlam qalinligi): tizimli koeffitsient, ataylab bo‘lishi mumkin. Xato deb sanalmaydi, lekin yashirilmaydi. Normadan ko‘p yozilgani doim xato.');
    case 'resurs_narxsiz': return t('Hajm farqi bor, puli yo‘q: resursda narx yo‘q yoki nol.');
    case 'resurs_ish_yoq': return t('Resursning ishi aktda yo‘q: solishtirib bo‘lmadi.');
    case 'resurs_istisno': return t('Faqat zamena yoki t·km resurslari bor: oddiy norma tekshiruvi qo‘llanmaydi.');
    case 'takror_gumon': return t('Boshqa aktda xuddi shu qatorlar soni va xuddi shu jami bor. Bu faqat gumon.');
    case 'f3_aktsiz': return t('F-3 ning jami qaysi aktlardan yig‘ilgani ko‘rinmaydi.');
    case 'f3_summa_farq': return t('F-3 dagi bajarilgan jami bog‘langan aktlar jamiga teng emas.');
    case 'f2_faktdan_oshgan': return t('Qator bo‘yicha F-2 hajmi faktda bajarilgan hajmdan ko‘p.');
    case 'f2_smetadan_oshgan': return t('Qator bo‘yicha F-2 hajmi smetadagi hajmdan ko‘p.');
    case 'paket_yoq': return t('Akt jami hisoblanmadi: solishtirib bo‘lmadi.');
    case 'qator_yoq': return t('Aktda qator yo‘q: solishtirib bo‘lmadi.');
    case 'summa_yoq': return t('Qator summalari yo‘q: solishtirib bo‘lmadi.');
    case 'saqlangan_yoq': return t('Aktda saqlangan jami yo‘q: solishtirib bo‘lmadi.');
    case 'bir_nechta_blok': return t('Aktda bir necha podval bloki bor: solishtirib bo‘lmadi.');
    case 'tekshiruv_yozilmagan': return t('Podvalda foizlar tekshiruvi yozilmagan: solishtirib bo‘lmadi.');
    case 'resurs_koeffitsient': return t('Ishning hamma resursida bir xil boshqa nisbat: hujjatdagi koeffitsient bo‘lishi mumkin. Farq summasiga kirmaydi.');
    case 'resurs_qogoz_mos': return t('Akt to‘g‘ridan-to‘g‘ri xarajati imzolangan qog‘ozga teng: eng ko‘pi bilan ma’lumot. Farq summasiga kirmaydi.');
    case 'f3_yoq': case 'f3_aktli_yoq': case 'fakt_yoq': case 'smeta_yoq': return t('Solishtiradigan ma’lumot yo‘q.');
    case 'bogliq_akt_hisoblanmadi': return t('Bog‘langan aktlar hisoblanmadi: solishtirib bo‘lmadi.');
    default: return sabab ? t('Solishtirib bo‘lmadi.') : '';
  }
}

/** Qatordagi pul: «Farq: N so‘m» yoki asos (xavf ostidagi summa). Noma’lum — «—». */
const TIZIM_FARQI = new Set(['qator_yigindi', 'qogoz_jami', 'reestr_jami', 'saqlangan_podval']); // miqdor = tizim − (qatorlar | qog‘oz | reestr | saqlangan)
const TAXMINIY = new Set(['resurs_norma', 'kum_fakt', 'kum_smeta']); // hajm farqi × narx: taxminiy ta’sir, rasmiy summa emas
export function topilmaPul(x: Pick<RaqamTopilma, 'kod' | 'miqdor' | 'asos' | 'holat'> & { tafsilot?: Record<string, any> }): string { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (x.kod === 'resurs_norma' && x.tafsilot) {
    // ortiqcha va kam ALOHIDA (o‘zaro qisqartirilmaydi); ikkalasi ham taxminiy ta’sir. Faqat tizimli koeffitsient bo‘lsa — uning puli.
    const tz = (x.tafsilot.farq_soni ?? 0) === 0 && (x.tafsilot.tizimli?.soni ?? 0) > 0;
    const kop = raqamSon(tz ? x.tafsilot.tizimli?.taxminiy_kop : x.tafsilot.resurs_kop), kam = raqamSon(tz ? x.tafsilot.tizimli?.taxminiy_kam : x.tafsilot.resurs_kam);
    const qismlar: string[] = [];
    if (kop != null && kop > 0) qismlar.push(t('Ortiqcha: {n} so‘m', { n: pulMatni(kop) }));
    if (kam != null && kam < 0) qismlar.push(t('kam: {n} so‘m', { n: pulMatni(Math.abs(kam)) }));
    if (qismlar.length) return qismlar.join(' · ');
  }
  const m = raqamSon(x.miqdor);
  if (m != null) {
    const n = pulMatni(Math.abs(m));
    if (TIZIM_FARQI.has(x.kod)) return m === 0 ? t('Farq yo‘q') : m > 0 ? t('Tizimda {n} so‘m ko‘p', { n }) : t('Tizimda {n} so‘m kam', { n });
    if (x.kod === 'f3_summa') return m > 0 ? t('F-3 da {n} so‘m ko‘p', { n }) : t('F-3 da {n} so‘m kam', { n });
    if (TAXMINIY.has(x.kod)) return t('Taxminiy ta’sir: {n} so‘m', { n });
    return t('Summa: {n} so‘m', { n });
  }
  const a = raqamSon(x.asos);
  if (a != null && x.holat === 'farq') return t('Summa: {n} so‘m', { n: pulMatni(a) });
  return t('Summa noma’lum');
}

/** Tuzatiladigan joyga bitta tugma (mavjud sahifalar; hech narsa o‘zi o‘zgarmaydi). */
export function topilmaHavola(x: Pick<RaqamTopilma, 'kod' | 'akt_id'>, obyektId: number): string {
  if (x.kod === 'f3_aktsiz' || x.kod === 'f3_summa') return `/admin/nakopitelniy?obyekt=${obyektId}&f3=1`;
  return `/admin/f2-tarix?obyekt=${obyektId}${x.akt_id != null ? `&akt=${x.akt_id}` : ''}`;
}

export function topilmaTugma(x: Pick<RaqamTopilma, 'kod' | 'akt_id'>): string {
  if (x.kod === 'f3_aktsiz' || x.kod === 'f3_summa') return t('F-3 ni ochish');
  return x.akt_id != null ? t('Aktni ochish') : t('F-2 tarixini ochish');
}

/** Aktdagi kichik qator: qog‘oz bilan mosligi. `undefined` akt (hisoblanmagan) — hech narsa ko‘rsatilmaydi. */
export type AktQogoz =
  | { tur: 'mos' }
  | { tur: 'farq'; farq: number }
  | { tur: 'kiritilmagan' }
  | { tur: 'bolmadi'; sabab: string | null };

export function aktQogozHolati(a: RaqamAkt | null | undefined): AktQogoz | null {
  const c = a?.tekshiruvlar?.find((x) => x.kod === 'qogoz_jami');
  if (!c) return null;
  if (c.holat === 'mos') return { tur: 'mos' };
  if (c.holat === 'farq' || c.holat === 'eslatma') {
    const f = raqamSon(c.miqdor);
    return f == null ? { tur: 'bolmadi', sabab: c.sabab } : { tur: 'farq', farq: f };
  }
  return c.sabab === 'qogoz_jami_yoq' ? { tur: 'kiritilmagan' } : { tur: 'bolmadi', sabab: c.sabab };
}

export function aktQogozMatni(h: AktQogoz): string {
  switch (h.tur) {
    case 'mos': return t('Qog‘oz bilan mos');
    case 'farq': return h.farq > 0 ? t('Qog‘ozdan {n} so‘m ko‘p', { n: pulMatni(h.farq) }) : t('Qog‘ozdan {n} so‘m kam', { n: pulMatni(Math.abs(h.farq)) }); // miqdor = tizim − qog‘oz
    case 'kiritilmagan': return t('Qog‘oz jami kiritilmagan');
    default: return t('Qog‘oz bilan solishtirib bo‘lmadi');
  }
}

/** Obyekt jami satri. «Hammasi mos» faqat xato ham, eslatma ham, solishtirilmagan ham, normasiz resurs ham, to‘liq bo‘lmagan qamrov ham yo‘q bo‘lganda.
 *  «N ta akt tekshirildi» = mos + xato + eslatma + solishtirib bo‘lmadi (bekor aktlar kirmaydi; ular alohida aytiladi). */
export function jamiMatni(j: RaqamJami): { matn: string; yashil: boolean } {
  if (j.aktlar === 0 && !(j.bekor_reestrda_soni ?? 0)) return { matn: t('Tekshiradigan F-2 akt yo‘q'), yashil: false };
  const e = j.aktlar_eslatma ?? 0;
  const foiz = raqamSon(j.qamrov?.foiz);
  const yashil = j.aktlar_farq === 0 && e === 0 && j.aktlar_solishtirib_bolmadi === 0 && j.topilma_soni === 0 && (j.eslatma_soni ?? 0) === 0
    && j.solishtirilmagan_soni === 0 && !(j.normasiz_resurs_soni ?? 0) && !(j.bekor_reestrda_soni ?? 0) && (foiz == null || foiz >= 100);
  return {
    yashil,
    matn: t('{n} ta akt tekshirildi: {a} mos, {b} xato, {e} eslatma, {c} solishtirib bo‘lmadi', { n: j.aktlar, a: j.aktlar_mos, b: j.aktlar_farq, e, c: j.aktlar_solishtirib_bolmadi })
      + (j.topilma_soni > j.aktlar_farq ? ` · ${t('ro‘yxatda {n} ta xato: bitta aktda bir nechta bo‘lishi mumkin', { n: j.topilma_soni })}` : '')
      + ((j.eslatma_soni ?? 0) > 0 ? ` · ${t('{n} ta eslatma', { n: j.eslatma_soni ?? 0 })}` : '')
      + (j.bekor_reestrda_soni ? ` · ${t('{n} ta bekor akt reestrda hali faol', { n: j.bekor_reestrda_soni })}` : '')
      + (j.normasiz_resurs_soni ? ` · ${t('{n} ta resursda norma yo‘q', { n: j.normasiz_resurs_soni })}` : '')
      + (j.malumot_soni ? ` · ${t('{n} ta ma’lumot', { n: j.malumot_soni })}` : ''),
  };
}

/** Qamrov: resurs normasi tekshiruvi pulning necha foizini qoplaydi (qolgani — norma yo‘q / ish aktda yo‘q / zamena va t·km). */
export function qamrovMatni(j: RaqamJami): string | null {
  const q = j.qamrov;
  const foiz = raqamSon(q?.foiz), jami = raqamSon(q?.jami);
  if (!q || foiz == null || jami == null || jami <= 0) return null;
  const nz = raqamSon(q.normasiz) ?? 0;
  const s = t('Resurslar puli bo‘yicha: pulning {p}% i tekshirildi', { p: String(foiz) });
  return nz > 0 ? `${s}; ${t('{q}% ida norma yo‘q: tekshirib bo‘lmadi', { q: String(Math.round((1000 * nz) / jami) / 10) })}` : s;
}

/** Ro‘yxat AKT bo‘yicha guruhlanadi: aktdagi eng og‘ir topilma ko‘rinadi, qolgani ochilganda (hech narsa yashirilmaydi). Tartib serverdagidek. */
export type AktGuruh<T extends Pick<RaqamTopilma, 'akt_id' | 'holat'> & { obyekt_id?: number }> = { kalit: string; items: T[] };
export function aktBoyichaGuruh<T extends Pick<RaqamTopilma, 'akt_id' | 'holat'> & { obyekt_id?: number }>(xs: T[]): AktGuruh<T>[] {
  const out: AktGuruh<T>[] = []; const idx = new Map<string, AktGuruh<T>>();
  xs.forEach((x, i) => {
    if (x.akt_id == null) { out.push({ kalit: `o${i}`, items: [x] }); return; }
    const k = `${x.obyekt_id ?? 0}:${x.akt_id}`;
    const g = idx.get(k);
    if (g) g.items.push(x); else { const n = { kalit: k, items: [x] }; idx.set(k, n); out.push(n); }
  });
  return out;
}

/** Guruhning qolgan topilmalari qisqacha: «yana 2 xato, 1 eslatma, 1 ma’lumot». */
export function qolganMatni(rest: Array<{ holat: string }>): string {
  const c = (h: string) => rest.filter((x) => x.holat === h).length;
  const p: string[] = [];
  if (c('farq')) p.push(t('{n} xato', { n: c('farq') }));
  if (c('eslatma')) p.push(t('{n} eslatma', { n: c('eslatma') }));
  if (c('solishtirib_bolmadi')) p.push(t('{n} solishtirib bo‘lmadi', { n: c('solishtirib_bolmadi') }));
  if (c('malumot')) p.push(t('{n} ma’lumot', { n: c('malumot') }));
  return `${t('Yana {n} ta', { n: rest.length })}: ${p.join(', ')}`;
}

