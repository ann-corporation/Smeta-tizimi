/**
 * «Qaysi obyekt zararda va nega» — sabablar ko'prigi (docs/PUL_VA_ZARAR.md §2). Foyda va xarajat serverdan (t2_rahbar_pult_pnl_v1), qayta hisoblanmaydi.
 * foyda = − (bajarilgan − F-2) + (bajarilgan ishning ustamasi) − Σ (xarajat − smeta), har tur. Tenglik testda tekshiriladi.
 */
import { t } from '../../i18n/til';
import { pulMatni } from '../format-yagona';
import { ayirma2, yigindi2, yigindi2Qatiy } from '../hisob-yadro';
import type { PulMatn } from './qotgan';
import type { Son, ZararObyektXom, ZararXom } from './turlar';

export type SababId = 'hujjatsiz' | 'mat' | 'chel' | 'mash' | 'ob' | 'sub' | 'boshqa';
export type Sabab = { id: SababId; nom: string; /** Tejam qatorida: tur nomi. */ qisqa: string; summa: number; smeta: Son; haqiqiy: Son; izoh: string | null; amal: string; yol: string };
export type Trend = { holat: 'yomon' | 'yaxshi' | 'birxil' | 'yangi' | 'toxtagan' | 'nomalum'; oxirgi: Son; oldingi: Son; oylar: { oy: string; foyda: Son }[] };
export type ObyektNatija = {
  id: number; nom: string; holat: 'zarar' | 'foyda' | 'nomalum'; foyda: Son; f2: Son; xarajat: Son; smeta: Son;
  xulosa: string; sabablar: Sabab[]; tejamlar: Sabab[]; ustama: Son; hujjatsiz: Son;
  /** Ko'prikning hamma qatori, natijaga ta'siri bilan (+ oshiradi, - kamaytiradi): yig'indisi = foyda. null — sababni ajratib bo'lmaydi. */
  kopriq: { id: string; nom: string; summa: number; yol: string | null }[] | null;
  /** Hujjatlanmagan ish ham F-2 ga kirsa natija. */
  hammasiHujjatlansa: Son; trend: Trend; yetishmaydi: string | null; amal: { nom: string; yol: string } | null;
};
export type ZararNatija = { bosh: string; ikkinchi: string | null; zararJami: number; zararSoni: number; nomalumSoni: number; obyektlar: ObyektNatija[] };

const somToliq: PulMatn = (x) => `${pulMatni(Math.abs(x), 0)} ${t('so‘m')}`;
const KAT_NOM: Record<string, () => string> = { 'ЧЕЛ': () => t('ishchi haqi'), 'МАШ': () => t('mashina'), 'МАТ': () => t('material'), 'ОБ': () => t('uskuna') };
const manfiy = (x: Son): Son => (x == null ? null : ayirma2(0, x));

/** Ko'prik qatorlari. Xarajat to'liq bo'lmasa yoki bajarilgan ish noma'lum bo'lsa — null (sababni ajratib bo'lmaydi). */
export function koprik(o: ZararObyektXom, som: PulMatn = somToliq): { hujjatsiz: number; ustama: number; turlar: Sabab[] } | null {
  const f = o.fakt, k = f?.kesim, x = o.xarajat.kesim;
  if (o.foyda.ustamali == null || !f || !k || f.ustamali == null || f.ustamasiz == null || o.f2?.ustamali == null) return null;
  const s = (n: string) => k[n] ?? 0, c = (n: string) => x[n] ?? 0;
  const smetaBoshqa = ayirma2(f.ustamasiz, yigindi2([s('chel'), s('mash'), s('mat'), s('ob'), s('subpudrat')])) as number;
  const xar = '/admin/moliya?tab=foyda', omb = '/admin/taminot-nazorat';
  const narx = o.narx_tasiri, qimmat = narx.summa != null && narx.summa > 0;
  const tur = (id: SababId, qisqa: string, nom: string, smeta: number, haqiqiy: number, amal: string, yol: string, izoh: string | null = null): Sabab =>
    ({ id, qisqa, nom, smeta, haqiqiy, summa: ayirma2(haqiqiy, smeta) as number, amal, yol, izoh });
  return {
    hujjatsiz: ayirma2(f.ustamali, o.f2.ustamali) as number, ustama: ayirma2(f.ustamali, f.ustamasiz) as number,
    turlar: [
      tur('mat', t('material'), t('Materialga smetadan ko‘p pul ketdi'), s('mat'), c('МАТ'), t('Kirim narxlarini ko‘rish'), omb,
        qimmat ? [t('narx oshgani: {pul}', { pul: som(narx.summa as number) }), narx.top.length ? narx.top.map((m) => m.nomi).join(', ') : null].filter(Boolean).join(' — ') : null),
      tur('chel', t('ishchi haqi'), t('Ishchi haqi smetadan oshdi'), s('chel'), c('ЧЕЛ'), t('Xarajatni ko‘rish'), xar),
      tur('mash', t('mashina'), t('Mashina xarajati smetadan oshdi'), s('mash'), c('МАШ'), t('Xarajatni ko‘rish'), xar),
      tur('ob', t('uskuna'), t('Uskuna smetadan qimmat tushdi'), s('ob'), c('ОБ'), t('Kirim narxlarini ko‘rish'), omb),
      tur('sub', t('subpudrat'), t('Subpudratga to‘langan ish'), s('subpudrat'), c('SUB'), t('Subpudratni ko‘rish'), `/admin/subpudrat?obyekt=${o.obyekt_id}`,
        t('smetada bu ish ishchi, mashina va material ichida turadi')),
      tur('boshqa', t('boshqa'), t('Boshqa xarajatlar'), smetaBoshqa, yigindi2([x['KATSIZ'], x['OTK']]), t('Xarajatni ko‘rish'), xar),
    ],
  };
}

export function trendHisobla(o: ZararObyektXom): Trend {
  const oylar = o.oylar.map((m) => ({ oy: m.oy, foyda: ayirma2(m.f2_ustamali, m.xarajat) }));
  if (o.foyda.ustamali == null || oylar.length < 6) return { holat: 'nomalum', oxirgi: null, oldingi: null, oylar };
  const oldingi = yigindi2Qatiy(oylar.slice(-6, -3).map((m) => m.foyda)), oxirgi = yigindi2Qatiy(oylar.slice(-3).map((m) => m.foyda));
  if (oldingi == null || oxirgi == null) return { holat: 'nomalum', oxirgi, oldingi, oylar };
  const harakat = (x: ZararObyektXom['oylar']) => x.some((m) => m.f2_ustamali !== 0 || m.xarajat !== 0);
  return { holat: !harakat(o.oylar.slice(-3)) ? 'toxtagan' : !harakat(o.oylar.slice(-6, -3)) ? 'yangi' : oxirgi < oldingi ? 'yomon' : oxirgi > oldingi ? 'yaxshi' : 'birxil', oxirgi, oldingi, oylar };
}

function obyektHisobla(o: ZararObyektXom, som: PulMatn): ObyektNatija {
  const foyda = o.foyda.ustamali, kp = koprik(o, som);
  const hujjat: Sabab | null = kp && kp.hujjatsiz > 0 ? {
    id: 'hujjatsiz', qisqa: 'F-2', nom: t('Ish bajarilgan, F-2 qilinmagan'), summa: kp.hujjatsiz, smeta: null, haqiqiy: null, izoh: t('xarajati bor, daromadi hali yozilmagan'),
    amal: t('F-2 tayyorlash'), yol: `/admin/f2-tayyorlash?obyekt=${o.obyekt_id}` } : null;
  const sabablar = [...(hujjat ? [hujjat] : []), ...(kp?.turlar.filter((s) => s.summa > 0) ?? [])].sort((a, b) => b.summa - a.summa).slice(0, 3);
  const tejamlar = kp?.turlar.filter((s) => s.summa < 0) ?? [];
  const hammasi = kp ? ayirma2(o.fakt?.ustamali, o.xarajat.jami) : null;
  const holat = foyda == null ? 'nomalum' : foyda < 0 ? 'zarar' : 'foyda';

  const narxsiz = o.xarajat.prixod?.narxsiz_soni ?? 0;
  let yetishmaydi: string | null = null, amal: ObyektNatija['amal'] = null;
  if (holat === 'nomalum') {
    if (o.foyda.sabab === 'f2_yoq') { yetishmaydi = t('tasdiqlangan F-2 yo‘q'); amal = { nom: t('F-2 tayyorlash'), yol: `/admin/f2-tayyorlash?obyekt=${o.obyekt_id}` }; }
    else if (o.foyda.sabab === 'smeta_yoq') { yetishmaydi = t('smeta summasi yo‘q'); amal = { nom: t('Smetani ochish'), yol: `/admin/holat/${o.obyekt_id}` }; }
    else if (o.xarajat.yetishmaydi.length === 1 && o.xarajat.yetishmaydi[0] === 'МАТ' && narxsiz > 0) {
      yetishmaydi = t('{n} ta material kirimining narxi kiritilmagan', { n: narxsiz }); amal = { nom: t('Narxini kiritish'), yol: '/admin/taminot-nazorat' };
    } else {
      const nomlar = o.xarajat.yetishmaydi.map((x) => KAT_NOM[x]?.() ?? x).join(', ');
      yetishmaydi = nomlar ? t('xarajati kiritilmagan: {nomlar}', { nomlar }) : t('xarajat to‘liq emas'); amal = { nom: t('Xarajat kiritish'), yol: '/admin/moliya?tab=foyda' };
    }
  } else if (sabablar[0]) amal = { nom: sabablar[0].amal, yol: sabablar[0].yol };

  const xulosa = holat === 'nomalum' ? t('Foydasini hisoblab bo‘lmaydi: {sabab}.', { sabab: yetishmaydi as string })
    : holat === 'foyda' ? t('Foydada: {pul}.', { pul: som(foyda as number) })
      : hammasi != null && hammasi >= 0 && hujjat ? t('Hozir {pul} zararda, lekin sababi qog‘ozda: bajarilgan ish F-2 qilinsa zarar yopiladi.', { pul: som(foyda as number) })
        : sabablar[0] ? t('{pul} zararda. Eng katta sabab: {sabab}.', { pul: som(foyda as number), sabab: sabablar[0].nom.charAt(0).toLowerCase() + sabablar[0].nom.slice(1) })
          : t('{pul} zararda. Sababini ajratib bo‘lmaydi: bajarilgan ish kiritilmagan.', { pul: som(foyda as number) });
  return {
    id: o.obyekt_id, nom: o.nom, holat, foyda, f2: o.f2?.ustamali ?? null, xarajat: o.xarajat.jami, smeta: o.smeta?.ustamali ?? null, xulosa, sabablar, tejamlar,
    kopriq: kp ? [
      { id: 'ustama', nom: t('Smetadagi foyda (ustama)'), summa: kp.ustama, yol: null },
      ...kp.turlar.map((s) => ({ id: s.id as string, nom: s.summa < 0 ? `${t('Tejaldi')}: ${s.qisqa}` : s.nom, summa: manfiy(s.summa) as number, yol: s.yol })),
      { id: 'hujjatsiz', nom: t('Ish bajarilgan, F-2 qilinmagan'), summa: manfiy(kp.hujjatsiz) as number, yol: `/admin/f2-tayyorlash?obyekt=${o.obyekt_id}` },
    ] : null,
    ustama: kp?.ustama ?? null, hujjatsiz: kp?.hujjatsiz ?? null, hammasiHujjatlansa: hammasi, trend: trendHisobla(o), yetishmaydi, amal,
  };
}

const TARTIB = { zarar: 0, nomalum: 1, foyda: 2 } as const;

export function zararHisobla(x: ZararXom, som: PulMatn = somToliq): ZararNatija {
  const obyektlar = x.obyektlar.map((o) => obyektHisobla(o, som))
    .sort((a, b) => TARTIB[a.holat] - TARTIB[b.holat] || (a.foyda ?? 0) - (b.foyda ?? 0) || a.id - b.id);
  const zarar = obyektlar.filter((o) => o.holat === 'zarar'), nomalumSoni = obyektlar.filter((o) => o.holat === 'nomalum').length;
  const foydaSoni = obyektlar.length - zarar.length - nomalumSoni;
  const zararJami = manfiy(yigindi2(zarar.map((o) => o.foyda))) as number;
  const bosh = zarar.length ? t('{n} ta obyekt zararda, jami {pul}.', { n: zarar.length, pul: som(zararJami) })
    : foydaSoni > 0 ? (nomalumSoni > 0 ? t('Hisoblab bo‘lgan obyektlar orasida zarardagisi yo‘q.') : t('Zarardagi obyekt yo‘q.'))
      : obyektlar.length ? t('Hali hech bir obyektning foydasini hisoblab bo‘lmaydi.') : t('Hali boshlangan obyekt yo‘q.');
  const eng = zarar[0];
  const qismlar = [
    eng ? t('Eng kattasi: «{nom}», {pul}{sabab}.', { nom: eng.nom, pul: som(eng.foyda as number),
      sabab: eng.sabablar[0] ? ` — ${eng.sabablar[0].nom.charAt(0).toLowerCase()}${eng.sabablar[0].nom.slice(1)}` : '' }) : null,
    nomalumSoni > 0 ? t('{n} ta obyektda ma’lumot yetishmaydi: ular zararda ham, foydada ham bo‘lishi mumkin.', { n: nomalumSoni }) : null,
  ].filter(Boolean);
  return { bosh, ikkinchi: qismlar.length ? qismlar.join(' ') : null, zararJami, zararSoni: zarar.length, nomalumSoni, obyektlar };
}
