/**
 * KECHIKISH SABABLARI — grafikdagi kechikayotgan ishlar yoniga maydonda yozilgan to'xtalishlar (t2_maydon_prostoy) qo'yiladi. Sof model.
 * To'xtalish soati kechikishni TO'LIQ tushuntiradi deb aytilmaydi: kechikkan ish kunlari va yozilgan soatlar yonma-yon, bir-biriga aylantirilmaydi.
 * Ishga bog'lanmagan yozuv hech bir ishga yozib qo'yilmaydi (alohida ko'rsatiladi). Yozuv yo'q — «sabab yozilmagan», 0 soat emas.
 */
import { JAVOBGARLAR, PROSTOY_SABABLARI, type Javobgar, type MProstoy, type ProstoySabab } from '../quruvchi/maydon';
import { JAVOBGAR_RU, PROSTOY_RU } from '../quruvchi/maydon-ru';
import { kunQosh, r3 } from '../quruvchi/umumiy';
import type { GrafikQator } from './reja';

export type SababGuruh = { sabab: ProstoySabab; javobgar: Javobgar; soat: number; kun: number; soni: number };
export type ToxtashJami = { soat: number; kun: number; soni: number; guruhlar: SababGuruh[] };

/** Sabab x javobgar guruhlari. Kun — to'xtalish yozilgan alohida sanalar soni (bir kunda ikki yozuv — bir kun). */
export function toxtashJami(qatorlar: readonly MProstoy[]): ToxtashJami {
  const m = new Map<string, { sabab: ProstoySabab; javobgar: Javobgar; soat: number; soni: number; kunlar: Set<string> }>();
  for (const q of qatorlar) {
    const k = `${q.sabab}|${q.javobgar}`;
    const g = m.get(k) ?? { sabab: q.sabab, javobgar: q.javobgar, soat: 0, soni: 0, kunlar: new Set<string>() };
    g.soat = r3(g.soat + q.soat); g.soni += 1; g.kunlar.add(q.sana); m.set(k, g);
  }
  return {
    soat: r3(qatorlar.reduce((s, q) => s + q.soat, 0)), kun: new Set(qatorlar.map((q) => q.sana)).size, soni: qatorlar.length,
    guruhlar: [...m.values()].map(({ kunlar, ...g }) => ({ ...g, kun: kunlar.size }))
      .sort((a, b) => b.soat - a.soat || PROSTOY_SABABLARI.indexOf(a.sabab) - PROSTOY_SABABLARI.indexOf(b.sabab) || JAVOBGARLAR.indexOf(a.javobgar) - JAVOBGARLAR.indexOf(b.javobgar)),
  };
}
const faolDavrda = (q: readonly MProstoy[], dan: string, gacha: string) => q.filter((x) => x.holat === 'faol' && x.sana >= dan && x.sana <= gacha);

/** Kechikayotgan ishlar — grafikdagi «Kechikmoqda» soni bilan bir xil qoida: bolasi yo'q razdellar. */
export const kechikkanlar = (qatorlar: readonly GrafikQator[]): GrafikQator[] =>
  qatorlar.filter((q) => q.bolalar === 0 && q.holat === 'kechikmoqda').sort((a, b) => b.kechikishKun - a.kechikishKun || a.id - b.id);

/** To'xtalishlar qaysi sanadan o'qilishi kerak: eng erta kechikkan ish boshlanishi. Kechikkan ish yo'q — null. */
export const kechikishBoshi = (kech: readonly GrafikQator[]): string | null =>
  kech.reduce<string | null>((m, q) => (q.bosh && (m == null || q.bosh < m) ? q.bosh : m), null);

export type KechikkanIsh = {
  id: number; nom: string; kechikishKun: number; dan: string | null; gacha: string;
  /** Shu ishga bog'langan yozuvlar. */
  ozi: ToxtashJami;
  /** Shu davrda obyekt bo'yicha, birorta joriy ishga bog'lanmagan yozuvlar — bu ishga tegishliligi noma'lum. */
  obyekt: ToxtashJami;
  holat: 'yozilgan' | 'faqat_obyekt' | 'yozilmagan';
  /** Ish davrining bir qismi o'qilmagan (juda eski): «yozilmagan» degan xulosa faqat o'qilgan qismga tegishli. */
  qisman: boolean;
};
/**
 * @param razdel  to'xtalishdagi qator_id -> joriy grafikdagi razdel (xaritada yo'q — bog'lanmagan yoki eski smeta).
 * @param oqilganDan  to'xtalishlar shu sanadan boshlab o'qilgan.
 */
export function kechikishSabablari(p: { kechikkan: readonly GrafikQator[]; toxtash: readonly MProstoy[]; razdel: ReadonlyMap<number, number>; bugun: string; oqilganDan: string }): KechikkanIsh[] {
  const razdeli = (q: MProstoy) => (q.qator_id == null ? undefined : p.razdel.get(q.qator_id));
  return p.kechikkan.map((k): KechikkanIsh => {
    const davr = k.bosh ? faolDavrda(p.toxtash, k.bosh, p.bugun) : [];
    const ozi = toxtashJami(davr.filter((q) => razdeli(q) === k.id));
    const obyekt = toxtashJami(davr.filter((q) => razdeli(q) == null));
    return { id: k.id, nom: k.nom, kechikishKun: k.kechikishKun, dan: k.bosh, gacha: p.bugun, ozi, obyekt,
      holat: ozi.soni > 0 ? 'yozilgan' : obyekt.soni > 0 ? 'faqat_obyekt' : 'yozilmagan', qisman: k.bosh != null && k.bosh < p.oqilganDan };
  });
}

/** Obyekt va davr bo'yicha xulosa (hamma faol yozuvlar, ishga bog'langan-bog'lanmaganidan qat'i nazar). */
export const davrXulosasi = (toxtash: readonly MProstoy[], dan: string, gacha: string): ToxtashJami => toxtashJami(faolDavrda(toxtash, dan, gacha));

/** To'xtalish qator_id larini razdelga ko'tarish: ota zanjiri bo'ylab joriy grafik razdeligacha. */
export function razdelXaritasi(qatorIds: readonly number[], ota: ReadonlyMap<number, number | null>, razdellar: ReadonlySet<number>): Map<number, number> {
  const out = new Map<number, number>();
  for (const id of qatorIds) {
    let x: number | null | undefined = id;
    for (let n = 0; x != null && n < 12; n += 1) { if (razdellar.has(x)) { out.set(id, x); break; } x = ota.get(x); }
  }
  return out;
}

export const OYNA_KUN = 62; // t2_maydon_ol_v1: gacha - dan <= 62
/** [dan, gacha] ni server oynalariga bo'ladi (yangisidan eskisiga); `cheklov` dan ko'p bo'lsa eng eskilari olinmaydi. */
export function oynalar(dan: string, gacha: string, cheklov = 12): { oynalar: Array<{ dan: string; gacha: string }>; oqilganDan: string } {
  const out: Array<{ dan: string; gacha: string }> = [];
  let g = gacha;
  while (g >= dan && out.length < cheklov) {
    const d = kunQosh(g, -(OYNA_KUN - 1));
    out.push({ dan: d > dan ? d : dan, gacha: g });
    g = kunQosh(d, -1);
  }
  return { oynalar: out, oqilganDan: out.length ? out[out.length - 1].dan : dan };
}

/** Da'vo xatiga ilova uchun matn (rasmiy hujjat tili — rus; TAB bilan ustunlar — Excel/Word ga to'g'ri tushadi). */
export function davoMatni(p: { obyekt: string; dan: string; gacha: string; bugun: string; jami: ToxtashJami; ishlar: readonly KechikkanIsh[]; oqilganDan: string }): string {
  const son = (x: number) => String(x).replace('.', ',');
  const q = [
    `Сводка зафиксированных простоев. Объект: ${p.obyekt}`, `Период: ${p.dan} — ${p.gacha}`, '',
    ['Причина', 'Ответственная сторона', 'Часов', 'Дней с простоем', 'Записей'].join('\t'),
    ...(p.jami.soni ? p.jami.guruhlar.map((g) => [PROSTOY_RU[g.sabab], JAVOBGAR_RU[g.javobgar], son(g.soat), g.kun, g.soni].join('\t')) : ['Простои за период не зафиксированы']),
  ];
  if (p.jami.soni) q.push(['Итого', '', son(p.jami.soat), p.jami.kun, p.jami.soni].join('\t'));
  if (p.ishlar.length) {
    q.push('', `Отставание от графика на ${p.bugun}:`, ['Раздел', 'Отставание, раб. дней', 'Простои по разделу, ч', 'Дней с простоем'].join('\t'),
      ...p.ishlar.map((i) => [i.nom, i.kechikishKun, i.ozi.soni ? son(i.ozi.soat) : 'не зафиксированы', i.ozi.soni ? i.ozi.kun : '—'].join('\t')));
  }
  if (p.dan < p.oqilganDan || p.ishlar.some((i) => i.qisman)) q.push('', `Внимание: записи о простоях ранее ${p.oqilganDan} в сводку не включены.`);
  q.push('', 'Часы простоев приведены по записям на объекте; сами по себе они не подтверждают полную причину отставания.');
  return q.join('\n');
}
