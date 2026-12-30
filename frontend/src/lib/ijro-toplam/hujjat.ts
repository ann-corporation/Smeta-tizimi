/**
 * ijro-toplam/hujjat.ts — «РЕЕСТР ИСПОЛНИТЕЛЬНОЙ ДОКУМЕНТАЦИИ» (Excel/PDF) va topshirish to'plami (ZIP).
 * Reestr faqat tizimdagi yozuvlardan; yo'q qiymat — bo'sh. «Листов» — ZIP yig'ilganda o'qilgan PDF lardan; o'qilmasa bo'sh.
 * Akti yo'q yashirin ishlar va har aktda nima yetishmasligi reestrning o'zida ko'rinadi.
 * ZIP ichiga saqlangan fayllar va mavjud yozuvchilar yasaydigan jurnallar kiradi.
 */
import {
  RasmiyVaraq, bugunSana, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type RasmiyUstun,
} from '../hujjat-yozuvchi';
import { belgiQatori } from '../brend-belgi';
import { paketZip } from '../f2-oylik-paket/eksport';
import { takrorsizYol } from '../f2-oylik-paket/oylik';
import { parallelIsh } from '../f2-oylik-paket/parallel';
import { BELGI_NOM, BOLIMLAR, bolimPapkasi, yetishmasMatni, type Yozuv } from './toplam';
import { hajmMatni, type QamrovIsh } from './qamrov';
import type { JurnalYasovchi } from './jurnal';
import { pdfVaraqSoni } from './varaq-soni';

/** Token narxi kalitlari — EGASI QARORI KUTILMOQDA (null: yuklab olish o'chiq, ekranda ko'rinish ishlaydi). Narx qatori qo'shilmaydi. */
export const TOKEN_KALITI: { reestr: string | null; toplam: string | null } = { reestr: null, toplam: null };
export const TOKEN_YOQ_SABAB = 'Ijro reestri va topshirish to‘plami uchun token narxi hali belgilanmagan — yuklab olish o‘chiq, ekrandagi reestr ishlaydi';

export type ReestrSarlavha = {
  obyekt: string; loyiha?: string | null; razdel?: string | null; dan?: string | null; gacha?: string | null; sana?: string; imzo?: ImzoNomlar;
  /** Yashirin ishlar: akt umuman tuzilmagan (qamrovHisobi). */
  aktsizIshlar?: readonly Pick<QamrovIsh, 'kod' | 'nom' | 'birlik' | 'faktHajm'>[];
};

const sanaRu = (s: string | null | undefined) => (s ? s.slice(0, 10).split('-').reverse().join('.') : null);
export const raqamSana = (y: Pick<Yozuv, 'raqam' | 'sana'>): string | null =>
  [y.raqam ? `№ ${y.raqam}` : null, y.sana ? `от ${sanaRu(y.sana)}` : null].filter(Boolean).join(' ') || null;
export const primechanie = (y: Pick<Yozuv, 'belgilar' | 'yetishmaydi'>): string | null => {
  /* «qoralama» belgisi imzo yo'qligini allaqachon aytadi — ikki marta yozilmaydi. */
  const yetish = (y.yetishmaydi ?? []).filter((x) => x.kod !== 'imzo' || !y.belgilar.includes('qoralama'));
  return [...y.belgilar.map((b) => BELGI_NOM[b].ru), ...yetish.map((x) => yetishmasMatni(x, 'ru'))].join('; ') || null;
};

export const AKTSIZ_SARLAVHA = 'СКРЫТЫЕ РАБОТЫ БЕЗ АКТА ОСВИДЕТЕЛЬСТВОВАНИЯ';
export const REESTR_SARLAVHA = 'РЕЕСТР ИСПОЛНИТЕЛЬНОЙ ДОКУМЕНТАЦИИ';
/** Rasmiy reestr ustunlari — Excel va ekrandagi ko'rinish uchun bitta manba. */
export const REESTR_USTUNLARI: RasmiyUstun[] = [
  { sarlavha: '№ п/п', kenglik: 8, tur: 'tartib' },
  { sarlavha: 'Наименование документа', kenglik: 52, tur: 'matn' },
  { sarlavha: 'Номер и дата', kenglik: 24, tur: 'matn' },
  { sarlavha: 'Листов', kenglik: 21, tur: 'birlik' },
  { sarlavha: 'Примечание', kenglik: 36, tur: 'matn' },
];

/** Titul qatorlari (tizimdagi ma'lumotdan; noma'lumi bo'sh). */
export function titulQatorlari(o: ReestrSarlavha): Array<[string, string | null | undefined]> {
  const davr = o.dan || o.gacha ? `${sanaRu(o.dan) ?? '…'} — ${sanaRu(o.gacha) ?? '…'}` : null;
  return [
    ['Объект:', o.obyekt], ['Проект:', o.loyiha], ['Раздел:', o.razdel], ['Период:', davr],
    ['Заказчик:', o.imzo?.zakazchik], ['Подрядчик:', o.imzo?.pudratchi], ['Технадзор:', o.imzo?.texnadzor],
  ];
}

/** Rasmiy reestrga kiradigan (mavjud) va kirmaydigan (yo'q) yozuvlar. */
export const reestrgaKiradi = (y: Yozuv): boolean => y.holat !== 'yoq';

export function reestrXlsx(yozuvlar: readonly Yozuv[], o: ReestrSarlavha, yol?: ReadonlyMap<string, string>, listlar?: ReadonlyMap<string, number>): { bytes: Uint8Array; faylNomi: string } {
  const sana = o.sana ?? bugunSana();
  const bor = yozuvlar.filter(reestrgaKiradi);
  const yoq = yozuvlar.filter((y) => !reestrgaKiradi(y));
  const titul = titulQatorlari(o);
  const tomonlar = imzoTomonlari(['ПОДРЯДЧИК', 'ТЕХНАДЗОР', 'ЗАКАЗЧИК'], o.imzo);
  const bolimlar = BOLIMLAR.map((b) => ({ ...b, q: bor.filter((y) => y.bolim === b.kod) })).filter((b) => b.q.length);

  const t = new RasmiyVaraq({
    nom: 'Титульный лист', sarlavha: 'ИСПОЛНИТЕЛЬНАЯ ДОКУМЕНТАЦИЯ', ostSarlavha: [`по состоянию на ${sanaRu(sana)}`], titul, yonalish: 'portrait', kattaHarf: false,
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 16, tur: 'tartib' },
      { sarlavha: 'Раздел комплекта', kenglik: 56, tur: 'matn' },
      { sarlavha: 'Документов', kenglik: 22, tur: 'birlik' },
    ],
  });
  bolimlar.forEach((b, i) => t.qator('oddiy', [i + 1, b.ru, b.q.length]));
  t.bosh();
  t.imzo(tomonlar);
  t.izoh(belgiQatori());

  const v = new RasmiyVaraq({
    nom: 'Реестр', sarlavha: REESTR_SARLAVHA, ostSarlavha: [`по состоянию на ${sanaRu(sana)}`], titul, yonalish: 'landscape', kattaHarf: false,
    ustunlar: REESTR_USTUNLARI,
  });
  let no = 0;
  for (const b of bolimlar) {
    v.bolim(b.ru.toLocaleUpperCase('ru-RU'));
    for (const y of b.q) {
      const fayl = yol?.get(y.kalit);
      v.qator('oddiy', [++no, y.nom, raqamSana(y), listlar?.get(y.kalit) ?? null, [primechanie(y), fayl].filter(Boolean).join('; ') || null]);
    }
  }
  if (!no) v.izoh('Документов за выбранные условия в системе нет.');
  v.bosh();
  v.izoh(`Всего документов: ${no}.`);
  if (yoq.length) v.diqqat(yoq.map((y) => ({ nom: y.nom, sabab: primechanie(y) ?? 'отсутствует' })), 'ОТСУТСТВУЮЩИЕ ДОКУМЕНТЫ');
  v.diqqat((o.aktsizIshlar ?? []).map((i) => ({ nom: [i.kod, i.nom].filter(Boolean).join(' '), sabab: `выполнено ${hajmMatni(i.faktHajm)} ${i.birlik ?? ''}`.trim() + '; акт не составлен' })), AKTSIZ_SARLAVHA);
  v.imzo(tomonlar);
  v.izoh(belgiQatori());

  const { bytes } = rasmiyKitob([t, v], { tur: 'ijro_reestr' });
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: o.obyekt, hujjat: 'Реестр исполнительной документации', davr: sana }) };
}

export async function reestrPdf(xlsx: Uint8Array, faylNomi: string): Promise<{ bytes: Uint8Array; faylNomi: string }> {
  const [{ hujjatKorinishi }, { korinishdanPdf }] = await Promise.all([import('../hujjat-yozuvchi/korinish'), import('../hujjat-pdf/pdf')]);
  const nom = faylNomi.replace(/\.xlsx$/i, '') + '.pdf';
  return { bytes: await korinishdanPdf(hujjatKorinishi(xlsx), { faylNomi: nom, sarlavha: 'Реестр исполнительной документации' }), faylNomi: nom };
}

const tozaNom = (s: string, n = 80): string => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[. ]+$/, '') || 'документ';
const ajrat = (nom: string): [string, string] => { const m = /^(.*?)(\.[\p{L}\p{N}]{1,5})?$/u.exec(nom); return [m?.[1] ?? nom, m?.[2] ?? '']; };

export type ZipReja = { yozuvKalit: string; documentId: number; yol: string };
/** ZIP ichidagi yo'llar: «NN_Бўлим/NNN_nom.ext», takrorsiz. Faqat reestrga kiradigan yozuvlar fayllari. */
export function zipReja(yozuvlar: readonly Yozuv[]): ZipReja[] {
  const band = new Set<string>();
  const raqam = new Map<string, number>();
  const out: ZipReja[] = [];
  for (const y of yozuvlar.filter(reestrgaKiradi)) {
    if (!y.fayllar.length) continue;
    const papka = bolimPapkasi(y.bolim);
    const n = (raqam.get(papka) ?? 0) + 1; raqam.set(papka, n);
    y.fayllar.forEach((f, i) => {
      const [, kengaytma] = ajrat(f.nom);
      const asos = `${String(n).padStart(3, '0')}${y.fayllar.length > 1 ? `-${i + 1}` : ''}_${tozaNom([y.raqam && `№${y.raqam}`, y.nom].filter(Boolean).join(' '))}`;
      const yol = takrorsizYol(`${papka}/${asos}${kengaytma.toLowerCase()}`, band);
      band.add(yol.toLowerCase());
      out.push({ yozuvKalit: y.kalit, documentId: f.documentId, yol });
    });
  }
  return out;
}

export type ToplamNatija = { zip: Uint8Array; faylNomi: string; qoshildi: number; qoshilmadi: Array<{ yol: string; sabab: string }> };
/** Yozuvning varaqlar soni: HAMMA fayli o'qilgan PDF bo'lsagina yig'indi — qisman son reestrda aldamasin. */
export function varaqlarJami(sonlar: readonly (number | null)[]): number | null {
  return sonlar.length && sonlar.every((n): n is number => n != null) ? sonlar.reduce((s, n) => s + n, 0) : null;
}

/**
 * Topshirish to'plami: reestr (Excel + PDF), hujjat fayllari va jurnallar. O'qilmagan fayl yoki yasalmagan jurnal jim tushmaydi —
 * reestrda va natijada ko'rinadi.
 */
export async function toplamZip(
  yozuvlar: readonly Yozuv[], o: ReestrSarlavha, baytOl: (documentId: number) => Promise<Uint8Array>, tayyor?: (bajarildi: number, jami: number) => void,
  q: { jurnallar?: readonly JurnalYasovchi[]; varaqSoni?: (bytes: Uint8Array) => Promise<number | null> } = {},
): Promise<ToplamNatija> {
  const reja = zipReja(yozuvlar);
  const kiradi = new Set(yozuvlar.filter(reestrgaKiradi).map((y) => y.kalit));
  const jurnallar = (q.jurnallar ?? []).filter((j) => kiradi.has(j.kalit));
  const jami = reja.length + jurnallar.length;
  const sanaVaraq = q.varaqSoni ?? pdfVaraqSoni;
  const olingan = await parallelIsh(reja, 4, async (r) => {
    try { const bytes = await baytOl(r.documentId); return { kalit: r.yozuvKalit, yol: r.yol, bytes, varaq: await sanaVaraq(bytes).catch(() => null) }; }
    catch (e) { return { kalit: r.yozuvKalit, yol: r.yol, bytes: null, varaq: null, sabab: e instanceof Error ? e.message : 'файл не прочитан' }; }
  }, (n) => tayyor?.(n, jami));
  const band = new Set(reja.map((r) => r.yol.toLowerCase()));
  const papka = bolimPapkasi('jurnal');
  let n = 0;
  const yasalgan: Array<{ kalit: string; yol: string; bytes: Uint8Array | null; varaq: null; sabab?: string }> = [];
  for (const j of jurnallar) {
    n += 1;
    const old = `${papka}/${String(n).padStart(3, '0')}`;
    try {
      const f = await j.yasa();
      f.forEach((x, i) => {
        const [nom, kengaytma] = ajrat(x.faylNomi);
        const yol = takrorsizYol(`${old}${f.length > 1 ? `-${i + 1}` : ''}_${tozaNom(nom)}${kengaytma.toLowerCase()}`, band);
        band.add(yol.toLowerCase());
        yasalgan.push({ kalit: j.kalit, yol, bytes: x.bytes, varaq: null });
      });
    } catch (e) { yasalgan.push({ kalit: j.kalit, yol: `${old}_журнал.xlsx`, bytes: null, varaq: null, sabab: e instanceof Error ? e.message : 'журнал не сформирован' }); }
    tayyor?.(reja.length + n, jami);
  }
  const hammasi = [...olingan, ...yasalgan];
  const yol = new Map<string, string>(); const varaqlar = new Map<string, Array<number | null>>();
  for (const x of hammasi) {
    const matn = x.bytes ? x.yol : `файл не прочитан: ${x.yol}`;
    yol.set(x.kalit, [yol.get(x.kalit), matn].filter(Boolean).join(', '));
    varaqlar.set(x.kalit, [...(varaqlar.get(x.kalit) ?? []), x.varaq]);
  }
  const listlar = new Map([...varaqlar].flatMap(([k, v]) => { const s = varaqlarJami(v); return s == null ? [] : [[k, s] as const]; }));
  const x = reestrXlsx(yozuvlar, o, yol, listlar);
  const pdf = await reestrPdf(x.bytes, x.faylNomi);
  const fayllar = [
    { yol: `00_${x.faylNomi}`, bytes: x.bytes, tur: 'reestr' as const }, { yol: `00_${pdf.faylNomi}`, bytes: pdf.bytes, tur: 'reestr' as const },
    ...hammasi.flatMap((f) => (f.bytes ? [{ yol: f.yol, bytes: f.bytes, tur: 'reestr' as const }] : [])),
  ];
  const tarkib = ['Комплект исполнительной документации', `Объект: ${o.obyekt}`, belgiQatori(), '', ...fayllar.map((f) => f.yol)].join('\n');
  return {
    zip: paketZip(fayllar, tarkib),
    faylNomi: hujjatFaylNomi({ obyekt: o.obyekt, hujjat: 'Комплект сдачи объекта', davr: o.sana ?? bugunSana(), kengaytma: 'zip' }),
    qoshildi: fayllar.length - 2,
    qoshilmadi: hammasi.flatMap((f) => (f.bytes ? [] : [{ yol: f.yol, sabab: ('sabab' in f ? f.sabab : '') ?? '' }])),
  };
}
