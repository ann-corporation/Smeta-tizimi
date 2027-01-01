/**
 * Hujjatdan o'qilgan ishlar -> normalangan qatorlar -> smeta qoralamasi (bitta qaytariladigan BATCH). Pullik model chaqirilmaydi.
 * Norma tanlash — Smetachi AI bilan bitta quvur (`avtoTanlov`), smetaga qo'shish — bitta yo'l (`smetagaQoshish`): bu yerda faqat hujjat
 * qatorini shu shakllarga o'girish, birlik masshtabi, norma qalinligi va «nima tasdiq kutadi» qarori.
 */
import { t } from '../../i18n/til';
import type { NormWork } from '../catalog-extraction/norm-catalog';
import type { EstimateDoc } from '../smeta-studio/model';
import { ifodaHisobla } from '../smeta-ai/ifoda';
import { BUZISH, dalilOl } from '../smeta-ai/norm-dalil';
import { normMatni } from '../smeta-ai/norm-moslash';
import { ildizlar } from '../smeta-ai/matn-qidiruv';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import type { Birlik } from '../smeta-ai/protokol';
import type { Xotira } from '../smeta-ai/norm-xotira';
import { ishAsosBirligi, jadvalKalit, smetagaQoshish, tasdiqKerak, type AiIsh, type AiKatalog, type AvtoNatija, type IshMoslashSorovi, type QoshishNatija, type QoshniIsh, type TanlanganIsh } from '../smeta-ai/worker';
import { birlikFiltri, birlikOl } from './birlik';
import { shubhaOl } from './shubha';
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
type Qalinlik = { tur: 'YOQ' | 'NOANIQ' } | { tur: 'ANIQ'; mm: number; /** «толщиной до N» */ gacha: boolean };
/** Qalinlik emas: diametr, fraksiya, katak, kenglik/balandlik; va ostidagi boshqa qatlam («по плитам толщиной 220 мм»). */
const BOSHQA_OLCHAM = /(?:диаметр\p{L}*|фракци\p{L}*|ячейк\p{L}*|шаг\p{L}*|ширин\p{L}*|высот\p{L}*|длин\p{L}*|глубин\p{L}*|сечени\p{L}*|размер\p{L}*|труб\p{L}*|(?<!\p{L})[dд]\s*=|ø)[^,;()]{0,24}$/iu;
const OSTKI_QATLAM = /(?<!\p{L})(?:по|под|на|поверх)\s+(?:\p{L}+\s+){0,2}?(?:плит|утеплит|теплоизол|основани|перекрыт|бетон|стяжк|стен|подготов|щебн|песк)\p{L}*[^,;()]{0,24}$/iu;
/** Ishning o'z qalinligi. Bir nechta qiymat yoki oraliq bo'lsa taxmin qilinmaydi — NOANIQ. */
export function qalinlikOl(matn: string): Qalinlik {
  const t = matn.replace(/ё/gi, 'е').replace(/\s+/g, ' ');
  const oz = new Map<number, boolean>();
  let ostki = 0, oraliq = false;
  for (const m of t.matchAll(/(?<![\d.,xх×*\/])(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*(\d+(?:[.,]\d+)?)\s*)?(мм|см)(?![\p{L}\d²³])(?!\s*[xх×*])/giu)) {
    const oldi = t.slice(0, m.index);
    if (BOSHQA_OLCHAM.test(oldi)) continue;
    if (OSTKI_QATLAM.test(oldi)) { ostki++; continue; }
    if (m[2]) { oraliq = true; continue; }
    oz.set(Number(m[1].replace(',', '.')) * (m[3].toLowerCase() === 'см' ? 10 : 1), /(?<!не\s)(?:до|менее)\s*:?\s*$|не более\s*$/iu.test(oldi));
  }
  if (oraliq || oz.size > 1) return { tur: 'NOANIQ' };
  if (oz.size === 1) { const [[mm, gacha]] = oz; return mm > 0 ? { tur: 'ANIQ', mm, gacha } : { tur: 'NOANIQ' }; }
  return { tur: ostki ? 'NOANIQ' : 'YOQ' };
}

const taxminQosh = (eski: string | null | undefined, yangi: string) => (eski ? `${eski}; ${yangi}` : yangi);

/**
 * Hajm haqidagi ochiq savol (norma savolidan alohida: biriga «ha» ikkinchisini yopmaydi). null — shubha yo'q; hujjat bilan solishtirilgani `hajmTasdiq`.
 */
export function hajmSavolMatni(q: RoyxatQatori): string | null {
  if (q.hajmTasdiq) return null;
  if (q.izohShubha) return t('Izoh hajmni o‘zgartiradi deb belgilandi: to‘g‘ri hajmni yozing');
  const { ish } = q, k = ish.kopaytma;
  if (ish.ogoh.includes('KOPAYTMA') && k) return k.koef == null ? t('Hujjatda «{m}» yozilgan, to‘liq tushunilmadi: hajm shu birlikda ekanini tekshiring', { m: k.matn }) : t('Hujjat sarlavhasida «{m}» yozilgan: hajm {k} ga ko‘paytirilsinmi? Kerak bo‘lsa formulaga *{k} qo‘shing', { m: k.matn, k: k.koef });
  if (ish.ogoh.includes('HAJM_NOANIQ')) return t('Hajm hujjatda noaniq yozilgan');
  if (ish.birlikTanlangan && ish.birlik && !birlikOl(ish.birlik)) return t('Hujjatda birlik «{b}» yozilgan: hajm to‘g‘riligini tekshiring', { b: ish.birlik });
  return null;
}
/** Hajmga ta'sir qiladimi — hali aytilmagan izohlar. */
export const ochiqIzohlar = (q: RoyxatQatori): string[] => (q.ish.hajmIzohlari ?? []).filter(x => !q.izohTasdiq?.includes(x));
export const izohKutadi = (q: RoyxatQatori): boolean => ochiqIzohlar(q).length > 0;
export const ichidaSavoli = (q: RoyxatQatori): boolean => q.ish.ogoh.includes('ICHIDA') && !q.ichidaTasdiq;
export const normaSavoli = (q: RoyxatQatori): boolean => !!q.niyat.tanlangan && (tasdiqKerak(q.niyat) || q.qoshimchalar.some(tasdiqKerak));

/** Tanlangan normaga bog'liq hamma narsa: birlik o'tkazish, qalinlik qo'shimchasi va ularning taxminlari. Har o'zgarishda qayta quriladi. */
function bogla(q: RoyxatQatori, k: AiKatalog): RoyxatQatori {
  const { birlikOtkazish: _b, taxmin: _t, ...qolgan } = q.niyat;
  const niyat: AiIsh = { ...qolgan, taxmin: null };
  const tanlangan = niyat.tanlangan;
  let taxmin: string | null = null;
  if (q.ish.ibora) taxmin = taxminQosh(taxmin, q.ish.ibora === q.ish.nom ? t('Chizma jadvalidan olindi') : t('Chizmadagi element «{i}» ishi deb qidirildi', { i: q.ish.ibora }));
  const qoshimchalar: AiIsh[] = [];
  if (tanlangan) {
    const w = k.allWorks?.().length ? ishTop(k, tanlangan.workId) : null;
    const asos = w ? ishAsosBirligi(k, w.unitCode) : null, kerak = BIRLIK_KALIT[niyat.birlik];
    if (asos && asos !== kerak) {
      const koef = OTKAZISH[niyat.birlik]?.[asos];
      if (koef) niyat.birlikOtkazish = { norma: asos, koef };
      else if (SANOQ[niyat.birlik] === asos) { niyat.birlikOtkazish = { norma: asos, koef: '1' }; taxmin = taxminQosh(taxmin, t('Norma birligi «{n}»: 1 {b} = 1 {n} deb olindi', { n: asos.toLowerCase(), b: niyat.birlik })); }
    }
    const normada = qalinlikOl(tanlangan.nom), u = dalilOl(tanlangan.nom).ustqoyma ? null : ustqoymaTop(k, tanlangan);
    if (dalilOl(tanlangan.nom).ustqoyma) taxmin = taxminQosh(taxmin, t('Bu qo‘shimcha norma: necha marta qo‘llanishini tekshiring'));
    else if (normada.tur === 'ANIQ') {
      const berilgan = qalinlikOl(normMatni(q.ish.nom)), N = vergul(String(normada.mm));
      // «до 10 мм» normaga 8 mm kiradi, lekin jadvalda «на каждый мм изменения» bo'lsa ayirish-ayirmaslik smetachining qarori.
      const farq = berilgan.tur === 'ANIQ' ? berilgan.mm - normada.mm : 0, ichida = normada.gacha && farq <= 0;
      if (berilgan.tur === 'NOANIQ' || (berilgan.tur === 'YOQ' && u)) taxmin = taxminQosh(taxmin, t('Ishning qalinligi hujjatdan aniq o‘qilmadi, normada {n} mm: tekshiring', { n: N }));
      else if (berilgan.tur === 'ANIQ' && Math.abs(farq) > 1e-6 && !(ichida && !u)) {
        const m = u && QATLAM_USTQOYMA.exec(u.name ?? ''), B = vergul(String(berilgan.mm));
        if (q.ish.qoshimchaHujjatda) taxmin = taxminQosh(taxmin, t('Qalinlik hujjatda {a} mm, normada {n} mm. Qo‘shimchasi hujjatda alohida qator, shuning uchun avtomatik qo‘shilmadi', { a: B, n: N }));
        else if (ichida) taxmin = taxminQosh(taxmin, t('Norma {n} mm gacha, hujjatda {a} mm: farqni ayirish kerakmi, o‘zingiz hal qiling', { a: B, n: N }));
        else if (u && m) {
          const qadam = Number((m[1] ?? '1').replace(',', '.')) * (m[2].toUpperCase() === 'СМ' ? 10 : 1), mutlaq = Math.round(Math.abs(farq) * 1000) / 1000;
          const qiymat = ifodaHisobla(`${mutlaq}/${qadam}`).qiymat, mm = vergul(String(mutlaq)), Q = vergul(String(qadam));
          const sabab = t('hujjatda {a} mm, normada {n} mm: farq {f} mm, har {q} mm uchun, {m} marta', { a: B, n: N, f: mm, q: Q, m: vergul(qiymat) });
          qoshimchalar.push({ ...qolgan, id: `${niyat.id}:qalinlik`, taxmin: null, tavsif: `${niyat.tavsif} (${t('qalinlik farqi')})`, nomzodlar: [], hajmIzoh: sabab, material: null, minus: farq < 0,
            ...(niyat.birlikOtkazish && ishAsosBirligi(k, u.unitCode) === niyat.birlikOtkazish.norma ? { birlikOtkazish: niyat.birlikOtkazish } : {}),
            tanlangan: { workId: u.id, kod: u.code, nom: u.name ?? '', birlik: u.unitCode, sabab, ...(tanlangan.qolda ? { qolda: true } : {}) },
            koeffitsientlar: [{ nom: `Изменение толщины на ${mm} мм`, qiymat, qollanish: 'ALL', asos: `норма на каждые ${Q} мм; в документе ${B} мм, в норме ${N} мм` }] });
        } else taxmin = taxminQosh(taxmin, t('Qalinlik hujjatda {a} mm, normada {n} mm; qo‘shimcha norma topilmadi', { a: B, n: N }));
      }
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

/** Hujjatdagi miqdor va masshtabi formula ko'rinishida («1.44*100»); foydalanuvchi birlikni almashtirsa ham masshtab yo'qolmaydi. */
const hujjatHajmi = (ish: RoyxatIshi): string | null => { const koef = birlikOl(ish.birlik)?.koef ?? '1'; return ish.hajm == null ? null : koef === '1' ? ish.hajm : `${ish.hajm}*${koef}`; };

const UMUMIY_SOZ = new Set(ildizlar('на каждый каждые каждая последующий последующие изменение изменения толщина толщины добавлять исключать добавляется исключается слой слоя устройство норма норме мм см раз раза прибавлять при'));
const mavzu = (nom: string) => ildizlar(normMatni(nom)).filter(x => !UMUMIY_SOZ.has(x) && !/\d/.test(x));
/** «На каждые 5 мм изменения толщины…» qatori hujjatda qaysi ishga tegishli: shu bo'limda undan oldingi, mavzusi eng yaqin ish. */
export function qoshimchalarniBogla(ishlar: readonly RoyxatIshi[]): RoyxatIshi[] {
  const egasi = new Set<string>();
  ishlar.forEach((x, i) => {
    const n = normMatni(x.nom);
    if (!dalilOl(n).ustqoyma || !/толщин/i.test(n)) return;
    const s = new Set(mavzu(x.nom));
    let eng: { id: string; ball: number } | null = null;
    for (let j = i - 1; j >= 0 && ishlar[j].bolim === x.bolim; j--) {
      if (dalilOl(normMatni(ishlar[j].nom)).ustqoyma) continue;
      const ball = mavzu(ishlar[j].nom).filter(y => s.has(y)).length;
      if (s.size ? ball > (eng?.ball ?? 0) : !eng && qalinlikOl(normMatni(ishlar[j].nom)).tur !== 'YOQ') eng = { id: ishlar[j].id, ball };
    }
    if (eng) egasi.add(eng.id);
  });
  return egasi.size ? ishlar.map(x => (egasi.has(x.id) ? { ...x, qoshimchaHujjatda: true } : x)) : [...ishlar];
}

function qatorQur(ish: RoyxatIshi, r: AvtoNatija | null, s: IshMoslashSorovi, birlik: Birlik | null, k: AiKatalog): RoyxatQatori {
  const nomzodlar = r && r.holat !== 'TOPILMADI' ? r.nomzodlar.slice(0, 5) : [];
  let tanlangan: TanlanganIsh | null = r?.avto ?? null;
  if (tanlangan && r?.holat === 'KOD' && !nomShifrgaMos(ish.nom, tanlangan.nom)) tanlangan = { ...tanlangan, taxmin: true, sabab: t('Hujjatdagi shifr topildi, lekin norma nomi ish nomiga o‘xshamaydi') };
  // Ball yuqori bo'lsa ham raqami, amali yoki belgisi boshqa norma o'zi «Tayyor» bo'lmaydi. Hujjatdagi shifr bilan topilgani bundan mustasno.
  const shubha = tanlangan && !tanlangan.taxmin && r?.holat !== 'KOD' ? shubhaOl(ish.ibora ?? ish.nom, { id: tanlangan.workId, kod: tanlangan.kod, nom: tanlangan.nom }, r!.nomzodlar) : null;
  if (tanlangan && shubha) tanlangan = { ...tanlangan, taxmin: true, sabab: shubha.sabab };
  // Ball chegaradan o'tib, faqat yengil shubha qolgan normagina birga tasdiqlanadi; eng yaqin variant, chizma elementi va ziddiyat — alohida.
  const yakka = !r?.avto || !!r.avto.taxmin || !!tanlangan?.taxmin && !shubha?.yengil || !!ish.ibora;
  const birinchi = nomzodlar[0];
  if (!tanlangan && birinchi) tanlangan = { workId: birinchi.id, kod: birinchi.kod, nom: birinchi.nom, birlik: birinchi.birlik, taxmin: true,
    sabab: r?.kodTekshirish ? t('Hujjatdagi shifr katalogda aniq topilmadi, nom bo‘yicha eng yaqin norma') : birinchi.ishonch != null ? t('Eng yaqin variant (ishonch {f}%)', { f: Math.round(birinchi.ishonch * 100) }) : t('Eng yaqin variant') };
  const ifoda = hujjatHajmi(ish);
  const niyat: AiIsh = { id: ish.id, bolim: ish.bolim, tavsif: ish.nom, qidiruv: s.qidiruv, birlik: birlik ?? 'шт', hajmIzoh: null, material: null, holat: 'TAYYOR', toplam: [], ...hajmHisobla(ifoda), ...(birlik ? {} : { hajm: null }), nomzodlar, tanlangan };
  return bogla({ ish, niyat, qoshimchalar: [], chiqarilgan: false, ...(yakka ? { yakka: true as const } : {}), ...(birlik ? {} : { birlikNomalum: true }) }, k);
}

const PARTIYA = 25;
export async function royxatMosla(xomIshlar: readonly RoyxatIshi[], katalog: AiKatalog, m: Moslovchi, xotira: Xotira | null, progress?: (tayyor: number, jami: number) => void): Promise<RoyxatQatori[]> {
  const out: RoyxatQatori[] = [], ishlar = qoshimchalarniBogla(xomIshlar);
  for (let i = 0; i < ishlar.length; i += PARTIYA) {
    const guruh = ishlar.slice(i, i + PARTIYA);
    const sorov = guruh.map((ish): { s: IshMoslashSorovi; birlik: Birlik | null } => {
      const b = birlikOl(ish.birlik), kod = ish.kod?.trim().replace(/\s+/g, '').replace(/^(?=\d)/, 'Е') ?? '';
      const birlik = ish.birlikTanlangan ?? b?.birlik ?? null, hajm = birlik ? hajmHisobla(hujjatHajmi(ish)).hajm?.qiymat ?? null : null;
      return { birlik, s: { id: ish.id, bolim: ish.bolim, qidiruv: [...(KOD.test(kod) ? [kod] : []), ish.ibora ?? ish.nom], birlik: birlik ?? 'шт', toplam: [], hajmIfoda: hajm,
        ...(ish.izoh ? { tavsif: `${ish.nom} ${ish.izoh}` } : {}), birlikMatn: birlik ? birlikFiltri(birlik) : '' } };
    });
    // Shu bo'limda allaqachon ishonchli tanlangan normalar keyingi qatorlarga yo'l ko'rsatadi (bir smetada bo'lim — bir to'plam).
    const qoshni: QoshniIsh[] = out.filter(q => q.niyat.tanlangan && !q.niyat.tanlangan.taxmin).map(q => ({ id: q.ish.id, bolim: q.ish.bolim, tanlangan: { kod: q.niyat.tanlangan!.kod } }));
    const natija = await m.mosla(sorov.map(x => x.s), qoshni, xotira);
    guruh.forEach((ish, j) => {
      const q = qatorQur(ish, natija[j] ?? null, sorov[j].s, sorov[j].birlik, katalog);
      out.push(q);
    });
    progress?.(out.length, ishlar.length);
  }
  return out;
}

export function qatorHolati(q: RoyxatQatori): QatorHolati {
  if (!q.niyat.tanlangan) return 'NORMA_YOQ';
  if (!q.niyat.hajm || Number(q.niyat.hajm.qiymat) === 0) return 'HAJM_YOQ';
  return tasdiqKerak(q.niyat) || hajmSavolMatni(q) || ichidaSavoli(q) || izohKutadi(q) ? 'TASDIQ' : 'TAYYOR';
}

/** Tanlovni almashtirish: qo'shimcha (qalinlik) normalari yangi normaga qarab qayta hisoblanadi. */
export function normaTanla(q: RoyxatQatori, workId: string | null, katalog: AiKatalog): RoyxatQatori {
  const { tasdiqlandi: _t, ...niyat } = q.niyat, { yakka: _y, yakkaTasdiq: _yt, ...qator } = q;
  const n = workId == null ? null : q.niyat.nomzodlar.find(x => x.id === workId) ?? null;
  const tanlangan: TanlanganIsh | null = n ? { workId: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, sabab: t('foydalanuvchi tanladi'), qolda: true } : null;
  return bogla({ ...qator, niyat: { ...niyat, tanlangan } }, katalog);
}

/** Norma savoli umumiy tugma bilan yopilsa bo'ladimi: norma ishonchli tanlangan, zidlik yo'q. Hajm savoli bunga kirmaydi. */
export const birgaTasdiqlanadimi = (q: RoyxatQatori): boolean => !q.yakka && normaSavoli(q);

export function hajmQoy(q: RoyxatQatori, ifoda: string, katalog: AiKatalog): RoyxatQatori {
  return bogla({ ...q, niyat: { ...q.niyat, ...hajmHisobla(ifoda), ...(q.birlikNomalum ? { hajm: null } : {}) } }, katalog);
}

/** Tayyor qatorlar (asosiy norma + qo'shimchasi) bitta BATCH uchun buyruqlarga aylanadi; asosiysi o'tmasa, qo'shimchasi ham o'tmaydi. */
export async function royxatQoshish(doc: EstimateDoc, qatorlar: readonly RoyxatQatori[], katalog: AiKatalog, newId: () => string): Promise<QoshishNatija> {
  const tayyor = qatorlar.filter(q => !q.chiqarilgan && q.hajmTasdiq && !izohKutadi(q) && qatorHolati(q) === 'TAYYOR');
  const bir = await smetagaQoshish(doc, tayyor.flatMap(q => [q.niyat, ...q.qoshimchalar]), katalog, newId);
  const otmadi = new Set(bir.otkazildi.map(x => x.id));
  // Asosiy ish va uning qalinlik qo'shimchasi bitta birlik: yarmi qo'shilib qolmaydi.
  const yarim = tayyor.filter(q => q.qoshimchalar.some(x => otmadi.has(x.id)) !== otmadi.has(q.niyat.id) && q.qoshimchalar.length);
  if (!yarim.length) return bir;
  const yarimId = new Set(yarim.map(q => q.niyat.id));
  const qayta = await smetagaQoshish(doc, tayyor.filter(q => !yarimId.has(q.niyat.id)).flatMap(q => [q.niyat, ...q.qoshimchalar]), katalog, newId);
  return { ...qayta, otkazildi: [...qayta.otkazildi, ...yarim.map(q => ({ id: q.niyat.id, sabab: bir.otkazildi.find(x => x.id === q.niyat.id || q.qoshimchalar.some(y => y.id === x.id))?.sabab ?? t('Qalinlik qo‘shimchasi qo‘shilmadi') }))] };
}
