/**
 * Hujjatdan o'qilgan ishlar -> normalangan qatorlar -> smeta qoralamasi (bitta qaytariladigan BATCH). Pullik model chaqirilmaydi.
 * Norma tanlash — Smetachi AI bilan bitta quvur (`avtoTanlov`), smetaga qo'shish — bitta yo'l (`smetagaQoshish`): bu yerda faqat hujjat
 * qatorini shu shakllarga o'girish, birlik masshtabi, norma qalinligi va «nima tasdiq kutadi» qarori.
 */
import { t } from '../../i18n/til';
import type { NormWork } from '../catalog-extraction/norm-catalog';
import type { EstimateDoc } from '../smeta-studio/model';
import { ifodaHisobla } from '../smeta-ai/ifoda';
import { BUZISH, dalilOl, parametrlar } from '../smeta-ai/norm-dalil';
import { normMatni } from '../smeta-ai/norm-moslash';
import { ildizlar } from '../smeta-ai/matn-qidiruv';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import type { Birlik } from '../smeta-ai/protokol';
import type { Xotira } from '../smeta-ai/norm-xotira';
import { ishAsosBirligi, jadvalKalit, smetagaQoshish, tasdiqKerak, type AiIsh, type AiKatalog, type AvtoNatija, type IshMoslashSorovi, type QoshishNatija, type QoshniIsh, type TanlanganIsh } from '../smeta-ai/worker';
import { birlikFiltri, birlikOl } from './birlik';
import type { QatorHolati, RoyxatIshi, RoyxatQatori } from './turlar';

export type Moslovchi = { mosla(ishlar: IshMoslashSorovi[], qoshni: QoshniIsh[], xotira: Xotira | null): Promise<Array<AvtoNatija | null>> };

/** Bir o'lchamdagi birliklar orasida aniq koeffitsient (filtri — `birlikFiltri`). */
const OTKAZISH: Partial<Record<Birlik, Record<string, string>>> = { м: { КМ: '0.001' }, т: { КГ: '1000' }, кг: { Т: '0.001' } };
/** Sanoq birliklari: 1 шт = 1 компл — faqat taxmin, foydalanuvchi tasdiqlaydi. */
const SANOQ: Partial<Record<Birlik, string>> = { шт: 'КОМПЛ', компл: 'ШТ' };
const BIRLIK_KALIT: Record<Birlik, string> = { м3: 'М3', м2: 'М2', м: 'М', т: 'Т', кг: 'КГ', шт: 'ШТ', компл: 'КОМПЛ' };
const KOD = /^[EЕЦУCС]\d{1,3}(?:[-–—−]\d+){1,4}$/i;
const vergul = (s: string) => s.replace('.', ',');

const QATLAM_USTQOYMA = /НА\s+КАЖД\S*\s+(?:ПОСЛЕДУЮЩ\S*\s+)?(?:(\d+(?:[.,]\d+)?)\s*)?(ММ|СМ)/i;
const qoshimchaNormami = (nom: string | null) => /ИЗМЕНЕНИ\S*\s+ТОЛЩИН/i.test(nom ?? '') && QATLAM_USTQOYMA.test(nom ?? '');
const jadvalIndeksi = new WeakMap<object, Map<string, NormWork[]>>();
/** Qalinlik o'zgarishi normalari, jadval bo'yicha (katalog nashriga bir marta quriladi). */
function ustqoymalar(k: AiKatalog, kod: string): NormWork[] {
  let x = jadvalIndeksi.get(k);
  if (!x) {
    x = new Map();
    for (const w of k.allWorks?.() ?? []) if (qoshimchaNormami(w.name)) { const j = jadvalKalit(kodKalit(w.code) ?? w.code); const l = x.get(j); if (l) l.push(w); else x.set(j, [w]); }
    jadvalIndeksi.set(k, x);
  }
  return x.get(jadvalKalit(kodKalit(kod) ?? kod)) ?? [];
}
/** Asosiy normaga tegishli qo'shimcha: «К НОРМЕ 11-01-011-01» ko'rsatgani, bo'lmasa nomi boshlanishi bir xil yagona qator. */
function ustqoymaTop(k: AiKatalog, asosiy: { kod: string; nom: string }): NormWork | null {
  const l = ustqoymalar(k, asosiy.kod).filter(w => kodKalit(w.code) !== kodKalit(asosiy.kod) && w.code[0] === asosiy.kod[0]);
  if (!l.length) return null;
  const oxirgi = (kodKalit(asosiy.kod) ?? asosiy.kod).replace(/^\D+/, '');
  const havolalar = (w: NormWork) => [...(w.name ?? '').matchAll(/(?<![\d.-])(\d{1,2}(?:-\d{1,3}){2,3})(?![\d-])/g)].map(m => (kodKalit(`Е${m[1]}`) ?? m[1]).replace(/^\D+/, ''));
  const havolali = l.filter(w => havolalar(w).includes(oxirgi));
  if (havolali.length === 1) return havolali[0];
  if (havolali.length > 1) return null;
  if (l.some(w => havolalar(w).length)) return null;
  const bosh = (s: string) => ildizlar(s.replace(/НА\s+КАЖД[\s\S]*$/i, '').replace(/ТОЛЩИН[\s\S]*$/i, '')).join(' ');
  const bir = l.filter(w => bosh(w.name ?? '') === bosh(asosiy.nom));
  return bir.length === 1 ? bir[0] : null;
}
/** Matndagi yagona aniq qalinlik, mm; bir nechta yoki oraliq bo'lsa null. */
function qalinlik(matn: string): number | null {
  const l = [...new Set(parametrlar(matn).filter(p => p.tur === 'qalinlik').map(p => (p.quyi === 0 || p.quyi === p.yuqori ? p.yuqori : NaN)))];
  return l.length === 1 && Number.isFinite(l[0]) && l[0] > 0 ? l[0] : null;
}

const taxminQosh = (eski: string | null | undefined, yangi: string) => (eski ? `${eski}; ${yangi}` : yangi);

/** Tanlangan normaga bog'liq hamma narsa: birlik o'tkazish, qalinlik qo'shimchasi va ularning taxminlari. Har o'zgarishda qayta quriladi. */
function bogla(q: RoyxatQatori, k: AiKatalog): RoyxatQatori {
  const { birlikOtkazish: _b, taxmin: _t, ...qolgan } = q.niyat;
  const niyat: AiIsh = { ...qolgan, taxmin: null };
  const tanlangan = niyat.tanlangan;
  let taxmin: string | null = q.ish.ogoh.some(o => o === 'BIRLIK_YOQ' || o === 'BIRLIK_NOMALUM') ? t('Birlik hujjatda aniq emas, {b} deb olindi', { b: niyat.birlik }) : null;
  if (q.ish.ogoh.includes('HAJM_NOANIQ')) taxmin = taxminQosh(taxmin, t('Hajm hujjatda noaniq yozilgan'));
  const qoshimchalar: AiIsh[] = [];
  if (tanlangan) {
    const w = k.allWorks?.().length ? ishTop(k, tanlangan.workId) : null;
    const asos = w ? ishAsosBirligi(k, w.unitCode) : null, kerak = BIRLIK_KALIT[niyat.birlik];
    if (asos && asos !== kerak) {
      const koef = OTKAZISH[niyat.birlik]?.[asos];
      if (koef) niyat.birlikOtkazish = { norma: asos, koef };
      else if (SANOQ[niyat.birlik] === asos) { niyat.birlikOtkazish = { norma: asos, koef: '1' }; taxmin = taxminQosh(taxmin, t('Norma birligi «{n}»: 1 {b} = 1 {n} deb olindi', { n: asos.toLowerCase(), b: niyat.birlik })); }
    }
    const matn = normMatni(q.ish.nom);
    const berilgan = qalinlik(matn), normada = qalinlik(tanlangan.nom);
    if (dalilOl(tanlangan.nom).ustqoyma) taxmin = taxminQosh(taxmin, t('Bu qo‘shimcha norma: necha marta qo‘llanishini tekshiring'));
    else if (berilgan != null && normada != null && Math.abs(berilgan - normada) > 1e-6 && !q.qoshimchaHujjatda) {
      const u = ustqoymaTop(k, tanlangan), m = u && QATLAM_USTQOYMA.exec(u.name ?? '');
      if (u && m) {
        const qadam = Number((m[1] ?? '1').replace(',', '.')) * (m[2].toUpperCase() === 'СМ' ? 10 : 1), farq = Math.abs(berilgan - normada);
        const qiymat = ifodaHisobla(`${farq}/${qadam}`).qiymat, mm = vergul(String(Math.round(farq * 1000) / 1000));
        const sabab = t('hujjatda {a} mm, normada {n} mm: farq {f} mm, har {q} mm uchun, {m} marta', { a: vergul(String(berilgan)), n: vergul(String(normada)), f: mm, q: vergul(String(qadam)), m: vergul(qiymat) });
        qoshimchalar.push({ ...qolgan, id: `${niyat.id}:qalinlik`, taxmin: null, tavsif: `${niyat.tavsif} (${t('qalinlik farqi')})`, nomzodlar: [], hajmIzoh: sabab, material: null, minus: berilgan < normada,
          ...(niyat.birlikOtkazish && ishAsosBirligi(k, u.unitCode) === niyat.birlikOtkazish.norma ? { birlikOtkazish: niyat.birlikOtkazish } : {}),
          tanlangan: { workId: u.id, kod: u.code, nom: u.name ?? '', birlik: u.unitCode, sabab, ...(tanlangan.qolda ? { qolda: true } : {}) },
          koeffitsientlar: [{ nom: `Изменение толщины на ${mm} мм`, qiymat, qollanish: 'ALL', asos: `норма на каждые ${vergul(String(qadam))} мм; в документе ${vergul(String(berilgan))} мм, в норме ${vergul(String(normada))} мм` }] });
      } else if (!/ТОЛЩИН\S*\s+(?:СЛОЯ\s+)?ДО/i.test(tanlangan.nom)) taxmin = taxminQosh(taxmin, t('Qalinlik hujjatda {a} mm, normada {n} mm; qo‘shimcha norma topilmadi', { a: vergul(String(berilgan)), n: vergul(String(normada)) }));
    }
  }
  niyat.taxmin = taxmin;
  // Oldingi «ha, to'g'ri» faqat shu taxminga tegishli edi.
  if (niyat.tasdiqlandi && (q.niyat.taxmin ?? null) !== taxmin) delete niyat.tasdiqlandi;
  return { ...q, niyat, qoshimchalar };
}
const ISH_ID = new WeakMap<object, Map<string, NormWork>>();
function ishTop(k: AiKatalog, id: string): NormWork | null {
  let m = ISH_ID.get(k);
  if (!m) { m = new Map((k.allWorks?.() ?? []).map(w => [w.id, w])); ISH_ID.set(k, m); }
  return m.get(id) ?? null;
}

function hajmHisobla(ifoda: string | null): Pick<AiIsh, 'hajm' | 'hajmXato' | 'hajmIfoda'> {
  if (!ifoda?.trim()) return { hajmIfoda: null, hajm: null, hajmXato: null };
  try { return { hajmIfoda: ifoda, hajm: ifodaHisobla(ifoda), hajmXato: null }; } catch (e) { return { hajmIfoda: ifoda, hajm: null, hajmXato: e instanceof Error ? e.message : 'IFODA_NOTOGRI' }; }
}

/** Hujjatdagi shifr va nom bir ishnimi? Shifr topilgani nomning to'g'riligini isbotlamaydi. */
function nomShifrgaMos(nom: string, norma: string): boolean {
  const a = new Set(ildizlar(normMatni(nom)).filter(s => !/\d/.test(s))), b = new Set(ildizlar(norma));
  if (!a.size) return false;
  const bir = [...a].filter(s => b.has(s)).length;
  return BUZISH.test(normMatni(nom)) === BUZISH.test(norma) && bir / Math.min(a.size, b.size || 1) >= 0.3;
}

function qatorQur(ish: RoyxatIshi, r: AvtoNatija | null, s: IshMoslashSorovi, birlik: Birlik, qoshimchaHujjatda: boolean, k: AiKatalog): RoyxatQatori {
  const nomzodlar = r && r.holat !== 'TOPILMADI' ? r.nomzodlar.slice(0, 5) : [];
  let tanlangan: TanlanganIsh | null = r?.avto ?? null;
  if (tanlangan && r?.holat === 'KOD' && !nomShifrgaMos(ish.nom, tanlangan.nom)) tanlangan = { ...tanlangan, taxmin: true, sabab: t('Hujjatdagi shifr topildi, lekin norma nomi ish nomiga o‘xshamaydi') };
  const birinchi = nomzodlar[0];
  if (!tanlangan && birinchi) tanlangan = { workId: birinchi.id, kod: birinchi.kod, nom: birinchi.nom, birlik: birinchi.birlik, taxmin: true,
    sabab: r?.kodTekshirish ? t('Hujjatdagi shifr katalogda aniq topilmadi, nom bo‘yicha eng yaqin norma') : birinchi.ishonch != null ? t('Eng yaqin variant (ishonch {f}%)', { f: Math.round(birinchi.ishonch * 100) }) : t('Eng yaqin variant') };
  const b = birlikOl(ish.birlik), ifoda = ish.hajm == null ? null : b && b.koef !== '1' ? `${ish.hajm}*${b.koef}` : ish.hajm;
  const niyat: AiIsh = { id: ish.id, bolim: ish.bolim, tavsif: ish.nom, qidiruv: s.qidiruv, birlik, hajmIzoh: null, material: null, holat: 'TAYYOR', toplam: [], ...hajmHisobla(ifoda), nomzodlar, tanlangan };
  return bogla({ ish, niyat, qoshimchalar: [], chiqarilgan: false, ...(qoshimchaHujjatda ? { qoshimchaHujjatda: true } : {}) }, k);
}

const PARTIYA = 25;
export async function royxatMosla(ishlar: readonly RoyxatIshi[], katalog: AiKatalog, m: Moslovchi, xotira: Xotira | null, progress?: (tayyor: number, jami: number) => void): Promise<RoyxatQatori[]> {
  const out: RoyxatQatori[] = [];
  for (let i = 0; i < ishlar.length; i += PARTIYA) {
    const guruh = ishlar.slice(i, i + PARTIYA);
    const sorov = guruh.map((ish): { s: IshMoslashSorovi; birlik: Birlik } => {
      const b = birlikOl(ish.birlik), kod = ish.kod?.trim().replace(/\s+/g, '').replace(/^(?=\d)/, 'Е') ?? '';
      const birlik = b?.birlik ?? 'шт', hajm = b && ish.hajm != null ? hajmHisobla(`${ish.hajm}*${b.koef}`).hajm?.qiymat ?? null : null;
      return { birlik, s: { id: ish.id, bolim: ish.bolim, qidiruv: [...(KOD.test(kod) ? [kod] : []), ish.nom], birlik, toplam: [], hajmIfoda: hajm,
        ...(ish.izoh ? { tavsif: `${ish.nom} ${ish.izoh}` } : {}), birlikMatn: b ? birlikFiltri(b.birlik) : '' } };
    });
    // Shu bo'limda allaqachon ishonchli tanlangan normalar keyingi qatorlarga yo'l ko'rsatadi (bir smetada bo'lim — bir to'plam).
    const qoshni: QoshniIsh[] = out.filter(q => q.niyat.tanlangan && !q.niyat.tanlangan.taxmin).map(q => ({ id: q.ish.id, bolim: q.ish.bolim, tanlangan: { kod: q.niyat.tanlangan!.kod } }));
    const natija = await m.mosla(sorov.map(x => x.s), qoshni, xotira);
    guruh.forEach((ish, j) => {
      // Hujjatning o'zida qalinlik qo'shimchasi alohida qator bo'lib tursa, ikkinchi marta qo'shilmaydi.
      const keyin = ishlar.slice(i + j + 1, i + j + 3).some(x => x.bolim === ish.bolim && dalilOl(normMatni(x.nom)).ustqoyma && /толщин|qalin/i.test(normMatni(x.nom)));
      const q = qatorQur(ish, natija[j] ?? null, sorov[j].s, sorov[j].birlik, keyin, katalog);
      out.push(q);
    });
    progress?.(out.length, ishlar.length);
  }
  return out;
}

export function qatorHolati(q: RoyxatQatori): QatorHolati {
  if (!q.niyat.tanlangan) return 'NORMA_YOQ';
  if (!q.niyat.hajm || Number(q.niyat.hajm.qiymat) === 0) return 'HAJM_YOQ';
  return tasdiqKerak(q.niyat) ? 'TASDIQ' : 'TAYYOR';
}

/** Tanlovni almashtirish: qo'shimcha (qalinlik) normalari yangi normaga qarab qayta hisoblanadi. */
export function normaTanla(q: RoyxatQatori, workId: string | null, katalog: AiKatalog): RoyxatQatori {
  const { tasdiqlandi: _t, ...niyat } = q.niyat;
  const n = workId == null ? null : q.niyat.nomzodlar.find(x => x.id === workId) ?? null;
  const tanlangan: TanlanganIsh | null = n ? { workId: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, sabab: t('foydalanuvchi tanladi'), qolda: true } : null;
  return bogla({ ...q, niyat: { ...niyat, tanlangan } }, katalog);
}

export function hajmQoy(q: RoyxatQatori, ifoda: string, katalog: AiKatalog): RoyxatQatori {
  return bogla({ ...q, niyat: { ...q.niyat, ...hajmHisobla(ifoda) } }, katalog);
}

/** Tayyor qatorlar (asosiy norma + qo'shimchasi) bitta BATCH uchun buyruqlarga aylanadi; asosiysi o'tmasa, qo'shimchasi ham o'tmaydi. */
export async function royxatQoshish(doc: EstimateDoc, qatorlar: readonly RoyxatQatori[], katalog: AiKatalog, newId: () => string): Promise<QoshishNatija> {
  const tayyor = qatorlar.filter(q => !q.chiqarilgan && qatorHolati(q) === 'TAYYOR');
  const bir = await smetagaQoshish(doc, tayyor.flatMap(q => [q.niyat, ...q.qoshimchalar]), katalog, newId);
  const otmadi = new Set(bir.otkazildi.map(x => x.id));
  // Asosiy ish va uning qalinlik qo'shimchasi bitta birlik: yarmi qo'shilib qolmaydi.
  const yarim = tayyor.filter(q => q.qoshimchalar.some(x => otmadi.has(x.id)) !== otmadi.has(q.niyat.id) && q.qoshimchalar.length);
  if (!yarim.length) return bir;
  const yarimId = new Set(yarim.map(q => q.niyat.id));
  const qayta = await smetagaQoshish(doc, tayyor.filter(q => !yarimId.has(q.niyat.id)).flatMap(q => [q.niyat, ...q.qoshimchalar]), katalog, newId);
  return { ...qayta, otkazildi: [...qayta.otkazildi, ...yarim.map(q => ({ id: q.niyat.id, sabab: bir.otkazildi.find(x => x.id === q.niyat.id || q.qoshimchalar.some(y => y.id === x.id))?.sabab ?? t('Qalinlik qo‘shimchasi qo‘shilmadi') }))] };
}
