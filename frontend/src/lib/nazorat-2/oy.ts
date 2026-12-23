/**
 * «Bu oy nima kerak» (docs/NAZORAT_2.md §3). Toza funksiyalar; grafik sanalari faqat `lib/grafik/reja.ts`, pul arifmetikasi faqat hisob-yadro.
 * Ulush — razdelning QOLGAN ishidan shu oy oxirigacha tushadigan qismi: bugundan oy oxirigacha ish kunlari / bugundan tugashigacha ish kunlari.
 */
import { t } from '../../i18n/til';
import { pulMatni } from '../format-yagona';
import { grafikHisobla, grafikMalumot, ishKunlari, kunRaqami } from '../grafik/reja';
import { ayirma2, qqsAjrat2, yigindi2 } from '../hisob-yadro';
import type { PulMatn } from '../pul-va-zarar/qotgan';
import type { QotganXom } from '../pul-va-zarar/turlar';
import type { GrafikXom, OyXom, Son } from './turlar';

export const oyOxiri = (bugun: string): string => { const [y, m] = bugun.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

export type OyUlush = {
  /** razdel id -> 0..1 */
  ulush: Record<string, number>; kech: number[];
  /** Muddati yo'q (hisobga kirmagan) razdellar va shunday razdeli bor obyektlar. */
  grafiksizRazdel: number; grafiksizObyekt: { id: number; nom: string }[];
  obyektSoni: number; oqilmadi: number;
};

export function oyUlushlari(x: GrafikXom, bugun: string): OyUlush {
  const n: OyUlush = { ulush: {}, kech: [], grafiksizRazdel: 0, grafiksizObyekt: [], obyektSoni: x.obyektlar.length, oqilmadi: x.qolgan_soni };
  const d = kunRaqami(bugun); const oxir = kunRaqami(oyOxiri(bugun));
  for (const xom of x.obyektlar) {
    const m = grafikMalumot(xom);
    if (!m) { n.oqilmadi += 1; continue; }
    let yoq = 0;
    for (const q of grafikHisobla(m, bugun).qatorlar) {
      if (q.grafiksiz || (q.oz && q.oz.bosh === '')) { yoq += 1; continue; }
      if (!q.oz) continue;
      const tugash = kunRaqami(q.oz.tugash); const bosh = Math.max(kunRaqami(q.oz.bosh), d);
      if (tugash < d) { n.ulush[q.id] = 1; n.kech.push(q.id); continue; }
      if (bosh > oxir) continue;
      const hammasi = ishKunlari(bosh, tugash);
      n.ulush[q.id] = hammasi <= 0 ? 1 : Math.round((ishKunlari(bosh, Math.min(tugash, oxir)) / hammasi) * 1e4) / 1e4;
    }
    if (yoq > 0) { n.grafiksizRazdel += yoq; n.grafiksizObyekt.push({ id: m.obyekt.id, nom: m.obyekt.nom }); }
  }
  return n;
}

export type OyBolak = { id: 'material' | 'ish_haqi' | 'mashina' | 'qarz'; nom: string; izoh: string; summa: Son; ogoh: string | null };
export type OyNatija = {
  bosh: string; ikkinchi: string | null; kerak: Son; kutilgan: Son; yetmaydi: Son; /** false — narxi yoki grafigi yo'q ish bor: `kerak` pastki chegara. */ toliq: boolean; bolaklar: OyBolak[]; izohlar: string[];
  birinchi: { matn: string; amal: string; yol: string } | null;
};
const somToliq: PulMatn = (x) => `${pulMatni(x, 0)} ${t('so‘m')}`;

/** Buyurtmachi qarzi, QQS siz. null — o'qilmagan yoki hech birida QQS foizi yo'q. */
export function kutilganPul(q: QotganXom | null): { summa: Son; foizsiz: number } {
  if (!q) return { summa: null, foizsiz: 0 };
  const xs = q.tolanmagan.shartnomalar.map((s) => (s.nds_foiz == null ? null : qqsAjrat2(s.qarz_qqs_bilan, s.nds_foiz)));
  const foizsiz = xs.filter((s) => s == null).length;
  return { summa: xs.length > 0 && foizsiz === xs.length ? null : yigindi2(xs), foizsiz };
}

export function oyHisobla(x: OyXom, u: OyUlush, qotgan: QotganXom | null, som: PulMatn = somToliq): OyNatija {
  const narxsiz = (n: number) => (n > 0 ? t('{n} tasining narxi noma’lum — summaga kirmadi', { n }) : null);
  const bolaklar: OyBolak[] = [
    { id: 'material', nom: t('Material olish'), izoh: t('Ombordagi va yo‘ldagi material ayrilgan'), summa: x.material.summa, ogoh: narxsiz(x.material.narxsiz_soni) },
    { id: 'ish_haqi', nom: t('Ish haqi'), izoh: t('Smeta narxida'), summa: x.ish_haqi.summa, ogoh: narxsiz(x.ish_haqi.narxsiz_soni) },
    { id: 'mashina', nom: t('Texnika'), izoh: t('Smeta narxida'), summa: x.mashina.summa, ogoh: narxsiz(x.mashina.narxsiz_soni) },
    { id: 'qarz', nom: t('Yetkazuvchilarga qarz'), izoh: t('Olingan, to‘lanmagan xarid'), summa: x.yetkazuvchi_qarz.summa, ogoh: narxsiz(x.yetkazuvchi_qarz.narxsiz_soni) },
  ];
  const rejaBor = Object.keys(u.ulush).length > 0;
  const kerak = !rejaBor || bolaklar.every((b) => b.summa == null) ? null : yigindi2(bolaklar.map((b) => b.summa));
  const { summa: kutilgan, foizsiz } = kutilganPul(qotgan);
  // Narxi yoki grafigi yo'q ish bor — ehtiyoj pastki chegara: «yetadi» deb bo'lmaydi. QQS foizi yo'q shartnoma bor — qarz pastki chegara: «yetmaydi» deb bo'lmaydi.
  const toliq = u.grafiksizRazdel === 0 && u.oqilmadi === 0 && x.katsiz_soni === 0 && bolaklar.every((b) => b.summa != null && !b.ogoh);
  const farq = foizsiz > 0 ? null : ayirma2(kerak, kutilgan); const yetmaydi = farq == null ? null : Math.max(farq, 0);
  const bosh = !rejaBor ? (u.grafiksizRazdel > 0 ? t('Shu oyga nima kerakligini aytib bo‘lmaydi: ishlarning grafigi yo‘q.') : t('Shu oyga rejalangan ish yo‘q.'))
    : kerak == null ? t('Shu oyda ish bor, lekin narxlar yo‘q — qancha pul kerakligi noma’lum.')
      : toliq ? t('Shu oy oxirigacha {pul} kerak.', { pul: som(kerak) }) : t('Shu oy oxirigacha kamida {pul} kerak.', { pul: som(kerak) });
  const ikkinchi = !kerak ? null
    : kutilgan == null || foizsiz > 0 ? t('Buyurtmachi qarzi noma’lum, shuning uchun pul yetish-yetmasligini aytib bo‘lmaydi.')
      : kutilgan === 0 ? t('Buyurtmachidan kutilayotgan pul yo‘q: hammasini o‘z hisobingizdan topish kerak.')
        : (yetmaydi ?? 0) > 0 ? t('Buyurtmachi qarzini ({qarz}) to‘liq to‘lasa ham {pul} yetmaydi.', { qarz: som(kutilgan), pul: som(yetmaydi as number) })
          : toliq ? t('Buyurtmachi qarzini ({qarz}) to‘lasa yetadi.', { qarz: som(kutilgan) })
            : t('Hisoblangan qismiga buyurtmachi qarzi ({qarz}) yetadi, lekin hisob to‘liq emas.', { qarz: som(kutilgan) });
  const kutish = (kutilgan ?? 0) > 0;
  return {
    bosh, ikkinchi, kerak, kutilgan, yetmaydi, toliq, bolaklar,
    izohlar: [
      ...(u.grafiksizRazdel > 0 && rejaBor ? [t('{n} ta bo‘limning grafigi yo‘q — hisobga kirmadi, haqiqiy ehtiyoj bundan katta', { n: u.grafiksizRazdel })] : []),
      ...(u.oqilmadi > 0 ? [t('{n} ta obyekt grafigi o‘qilmadi', { n: u.oqilmadi })] : []),
      ...(x.material.smeta_narxli_soni > 0 ? [t('{n} ta materialning haqiqiy narxi yo‘q — smeta narxi olindi', { n: x.material.smeta_narxli_soni })] : []),
      ...(x.material.nds_nomalum_soni > 0 ? [t('{n} ta narxda QQS bor-yo‘qligi yozilmagan', { n: x.material.nds_nomalum_soni })] : []),
      ...(x.katsiz_soni > 0 ? [t('{n} ta qatorning turi noma’lum — hisobga kirmadi', { n: x.katsiz_soni })] : []),
      ...(foizsiz > 0 ? [t('{n} ta shartnomada QQS foizi noma’lum — QQS siz jamiga kirmadi', { n: foizsiz })] : []),
    ],
    birinchi: !rejaBor ? { matn: u.grafiksizObyekt[0]?.nom ?? t('Grafik'), amal: t('Grafikni ochish'), yol: u.grafiksizObyekt[0] ? `/admin/grafik?obyekt=${u.grafiksizObyekt[0].id}` : '/admin/grafik' }
      : (yetmaydi ?? 0) > 0 && kutish ? { matn: t('buyurtmachi qarzi'), amal: t('Qarzni ko‘rish'), yol: '/admin/qarzdorlik' }
        : x.material.top[0] ? { matn: x.material.top[0].nomi ?? t('Material olish'), amal: t('Xarid qilish'), yol: '/admin/xarid' } : null,
  };
}
