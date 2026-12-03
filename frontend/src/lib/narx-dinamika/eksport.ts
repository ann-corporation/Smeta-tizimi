/**
 * NARX DINAMIKASI F5 — obyekt hisobotini Excel'ga chiqarish (H5: resurs bo'yicha narx farqi).
 * Repo'ning mavjud eksport uslubi: ExcelJS (dinamik import) + `exceljsJadvalUslubi` (bajarilmadi-export.ts bilan bir xil) + `downloadBlob`.
 * Bu RASMIY hujjat emas (ichki tahlil) — sarlavhalar `t()` bilan (foydalanuvchi tilida); smeta/resurs nomlari tarjima qilinmaydi.
 * Pul QQS SIZ; asosiy ustun USTAMASIZ, ustamali alohida «taxminiy». NULL != 0: noma'lum katak BO'SH qoladi (0 yozilmaydi),
 * noma'lum resurslar alohida varaqda baza narxda.
 */
import { t } from '../../i18n/til';
import { exceljsJadvalUslubi } from '../hujjat-yozuvchi/exceljs-dizayn';
import { ishonchYorliq, manbaYorliq } from './korinish';
import type { NarxDinamikaPaket } from './tiplar';

const yaxlit = (x: number | null | undefined): number | null => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const yaxlitHajm = (x: number | null | undefined): number | null => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : null);

export interface NarxEksportKirish { paket: NarxDinamikaPaket; obyektNomi: string; hisobSana: string; kesh: 'toza' | 'eskirgan' | 'yoq' }

/** Excel qatorlari (testlanadigan toza qism): har varaq — [sarlavha qatori, ...qatorlar]. */
export function narxEksportVaraqlari(k: NarxEksportKirish): { nom: string; sarlavha: string[]; qatorlar: Array<Array<string | number | null>> }[] {
  const p = k.paket;
  const jami: Array<Array<string | number | null>> = [
    [t('Smeta, baza narxda (joriy narxi ma‘lum qism)'), yaxlit(p.smeta.malum.baza), null],
    [t('Smeta, joriy narxda (joriy narxi ma‘lum qism)'), yaxlit(p.smeta.malum.joriy), null],
    [t('Smeta farqi (ustamasiz)'), yaxlit(p.smeta.malum.farq), null],
    [t('Joriy narxi noma‘lum qism (baza narxda, ALOHIDA)'), yaxlit(p.smeta.nomalum.baza), null],
    [t('Qolgan ish: kutilayotgan o‘sish (ustamasiz)'), yaxlit(p.qoldiq.malum.farq), null],
    [t('Qolgan ish: kutilayotgan o‘sish (ustamali, taxminiy)'), yaxlit(p.qoldiq.ustamali?.malum_farq), p.qoldiq.ustamali ? t('taxminiy') : t('hisoblanmadi')],
    [t('Qolgan ish: joriy narxi noma‘lum qism (baza narxda)'), yaxlit(p.qoldiq.nomalum.baza), null],
    [t('Qamrov: joriy narxi ma‘lum ulush, %'), yaxlit(p.qamrov.malum_foiz), null],
    [t('Qamrov: joriy narxi noma‘lum ulush, %'), yaxlit(p.qamrov.nomalum_foiz), null],
  ];
  const kat = p.kat.map((c): Array<string | number | null> => [c.kat ?? t('Kategoriya noma‘lum'), yaxlit(c.smeta_baza_malum), yaxlit(c.smeta_joriy_malum), yaxlit(c.smeta_joriy_malum - c.smeta_baza_malum),
    yaxlit(c.smeta_baza_nomalum), yaxlit(c.qoldiq_baza_malum), yaxlit(c.qoldiq_joriy_malum), yaxlit(c.qoldiq_joriy_malum - c.qoldiq_baza_malum), yaxlit(c.qoldiq_baza_nomalum)]);
  const res = p.resurslar.map((r, i): Array<string | number | null> => [i + 1, r.kod ?? '', r.nom ?? '', r.birlik ?? '', r.kat ?? '', yaxlitHajm(r.qoldiq_hajm), yaxlit(r.baza_narx), yaxlit(r.joriy_narx), yaxlit(r.farq),
    typeof r.farq_foiz === 'number' ? Math.round(r.farq_foiz * 10) / 10 : null, yaxlit(r.qoldiq_farq), manbaYorliq(r.manba), r.narx_sana ?? '', r.ishonch ? ishonchYorliq(r.ishonch) : '', r.taxminiy ? t('taxminiy') : '']);
  const nom = p.nomalum_resurslar.map((r, i): Array<string | number | null> => [i + 1, r.kod ?? '', r.nom ?? '', r.birlik ?? '', r.kat ?? '', yaxlitHajm(r.qoldiq_hajm), yaxlit(r.baza_narx), yaxlit(r.qoldiq_baza)]);
  return [
    { nom: t('Jami'), sarlavha: [t('Ko‘rsatkich'), t('Qiymat (QQS siz)'), t('Izoh')], qatorlar: jami },
    { nom: t('Kategoriyalar'), sarlavha: [t('Kategoriya'), t('Smeta baza'), t('Smeta joriy'), t('Smeta farqi'), t('Noma‘lum (baza)'), t('Qolgan baza'), t('Qolgan joriy'), t('Qolgan farqi'), t('Qolgan noma‘lum (baza)')], qatorlar: kat },
    { nom: t('Resurslar'), sarlavha: ['№', t('Kod'), t('Nomi'), t('Birlik'), t('Kategoriya'), t('Qolgan hajm'), t('Baza narx'), t('Joriy narx'), t('Farq'), t('Farq, %'), t('Qolgan ish farqi'), t('Manba'), t('Narx sanasi'), t('Ishonch'), t('Belgi')], qatorlar: res },
    { nom: t('Narxi noma‘lum'), sarlavha: ['№', t('Kod'), t('Nomi'), t('Birlik'), t('Kategoriya'), t('Qolgan hajm'), t('Baza narx'), t('Qolgan (baza narxda)')], qatorlar: nom },
  ];
}

export async function narxDinamikaXlsx(k: NarxEksportKirish): Promise<{ bytes: Uint8Array; faylNomi: string; qatorSoni: number }> {
  const ExcelJS = (await import('exceljs')).default; // og'ir kutubxona — faqat eksportda yuklanadi
  const wb = new ExcelJS.Workbook();
  const varaqlar = narxEksportVaraqlari(k);
  let qatorSoni = 0;
  for (const v of varaqlar) {
    const ws = wb.addWorksheet(v.nom.slice(0, 31));
    ws.addRow([t('Narx dinamikasi')]).font = { bold: true, size: 13 };
    ws.addRow([`${t('Obyekt')}: ${k.obyektNomi}`]);
    ws.addRow([`${t('Hisob sanasi')}: ${k.hisobSana} · ${t('Kesh')}: ${k.kesh}`]);
    ws.addRow([t('Narxlar QQS siz; asosiy raqam ustamasiz, ustamali — taxminiy. Bo‘sh katak = noma‘lum (0 emas).')]);
    const bosh = ws.addRow(v.sarlavha);
    bosh.font = { bold: true }; bosh.alignment = { wrapText: true, vertical: 'middle' };
    for (const q of v.qatorlar) ws.addRow(q);
    qatorSoni += v.qatorlar.length;
    v.sarlavha.forEach((_, i) => { ws.getColumn(i + 1).width = i === 0 || v.nom === t('Jami') ? 46 : i === 2 && v.sarlavha.length > 8 ? 46 : 16; });
    if (v.sarlavha.length > 3) exceljsJadvalUslubi(ws, { sarlavha: bosh.number });
  }
  const buf = await wb.xlsx.writeBuffer();
  const toza = k.obyektNomi.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'obyekt';
  return { bytes: new Uint8Array(buf as ArrayBuffer), faylNomi: `Narx_dinamikasi_${toza}_${k.hisobSana.replace(/-/g, '')}.xlsx`, qatorSoni };
}
