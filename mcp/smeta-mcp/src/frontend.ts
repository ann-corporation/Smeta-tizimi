/**
 * Frontend sof mantig'i — YAGONA manba (dublikat yozilmaydi). MCP shu modullarni bundle qiladi:
 * pereraschet, ustamali summa (kaskad + podval), fakt jurnali (bo'lim summalari), F2 import (o'qish → moslash →
 * ish joyi → exact yozish yuki), F2 dublikat tekshiruvi. Brauzer modullari stubs.mjs da almashtiriladi.
 */
export { pereraschetYagona, YAGONA_QATOR_USTUNLAR, YAGONA_HOLAT_USTUNLAR } from '../../../frontend/src/lib/pereraschet-yagona';
export type { PNatija, PNatijaQator } from '../../../frontend/src/lib/pereraschet';
export { ustamaliHisobla, bosKatKesim, katKesimgaQosh, type KatKesim, type UstamaNatija } from '../../../frontend/src/lib/ustamali-summa';
export type { SvodYaxlit } from '../../../frontend/src/lib/svod-yaxlit';
export { podvalTanla } from '../../../frontend/src/api/t2-nakrutka-podval';
export { standartPodval, podvalTekshir, type Podval, type PodvalQator } from '../../../frontend/src/lib/hisob-yadro/podval';
export { jurnalQur, bolimSummalari, bolimTarkibi, type JurnalHolat, type JurnalIsh, type BolimSumma } from '../../../frontend/src/lib/fakt-jurnal';
export { takliflarQur, ishNomzodlari, ishonchDarajasi } from '../../../frontend/src/lib/aosr-taklif';
export { readXlsx } from '../../../frontend/src/lib/f2-import-parse/xlsxReader';
export { f2AktlarniOqi, type F2Akt } from '../../../frontend/src/lib/smeta-anatomiya/f2';
export { f2MoslashV3, type SmetaQator, type F2MoslashNatija } from '../../../frontend/src/lib/f2-moslash-v3';
export { boshlangich, f2Indeks, smetaIndeks, type IshJoyi } from '../../../frontend/src/lib/f2-moslash-v3/ishJoyi';
export { dvigatelDaraxti, podvalTaklifQosh } from '../../../frontend/src/lib/f2-moslash-v3/podval';
export { nakQoldiqXaritalari } from '../../../frontend/src/lib/f2-moslash-v3/nakQoldiq';
export { qoralamaBandi } from '../../../frontend/src/lib/f2-moslash-v3/band';
export {
  aktualQator, bogniAktualla, vorisXaritasi, xotiraniAktualla, faktMavjudYigish, faktDeltaReja, ESKI_VERSIYA_SABAB, FAKT_BOR_SABAB,
  type AQator, type FaktSatr, type FaktReja,
} from '../../../frontend/src/lib/f2-moslash-v3/aktual';
export { f2RaqamNormal } from '../../../frontend/src/lib/f2-moslash-v3/takror';
export { f2QoralamaYozish } from '../../../frontend/src/lib/f2-ishchi-qoralama';
export { exactWrite, exactWriteIzohlar } from '../../../frontend/src/lib/f2-exact-write';
export { dublikatTekshiruv, bloklarmi, pereraschetBelgisi, type DAkt, type Masala } from '../../../frontend/src/lib/f2-dublikat/tekshiruv';
export * as qamrovModul from '@frontend-ixtiyoriy/fakt-qamrov';

// F-2 Excel (f2_excel): sayt `/api/hujjat-yarat` bilan AYNAN bir dvigatel, token va Disk yo'li (dublikat yozilmaydi).
export { f2Yasa, Rad, type F2Tayyor, type F2YasaAkt } from '../../../frontend/functions/_shared/hujjat-f2';
export { serverSarfla } from '../../../frontend/functions/_shared/hujjat-sarf';
export { diskArxivla, diskHolatiMatni } from '../../../frontend/functions/_shared/disk-yoz';
export { versiyaFiltri } from '../../../frontend/functions/_shared/versiya-oqish';
export { tizimImzosiniQoy } from '../../../frontend/src/lib/hujjat-yozuvchi/tizim-imzo';
export { hujjatDizayniniYukla } from '../../../frontend/src/api/f2-hujjat-kontekst';
export { hujjatDizayniniOrnat } from '../../../frontend/src/lib/hujjat-yozuvchi/dizayn';
// Hujjatlar paketi (hujjat_paket): sayt bilan bir xil toza reja/qoidalar (ikkinchi marta yozilmaydi).
export { paketReja, qoidaBilanAjrat, tokenBahosi, TUR_NOMI, type Nomzod } from '../../../frontend/src/lib/hujjat-paket/nomzod';
export { f2DiskdanTayyor, type DiskTayyorNatija } from '../../../frontend/functions/_shared/hujjat-tayyor';
// Aqlli qidiruv (ish_top, zamena): lotin↔kirill, qidiruv kaliti, qurilish lug'ati — frontend bilan YAGONA manba.
export { nomKalit, birlikKalit } from '../../../frontend/src/lib/narx-katalog/kalit';
export { qidiruvKaliti, kirillLotin } from '../../../frontend/src/i18n/lotin-kirill';
export { lotinKirill as ruLotinKirill, UZ_RU_LUGAT } from '../../../frontend/src/lib/qidiruv-normalizatsiya';
export { lugatKengaytir } from '../../../frontend/src/lib/qurilish-lugat';
// Narx dinamikasi (F6): sof hisob/format/prognoz — Jarvis (functions/_shared/jarvis/narx-dinamika.ts) bilan YAGONA manba.
export { kutilayotganOsish, qamrovDaraja } from '../../../frontend/src/lib/narx-dinamika/hisob';
export { nomalumRoyxat, paketTekshir, resursKalitSoz, resursTanla, sezgirlikHisobla } from '../../../frontend/src/lib/narx-dinamika/javob';
export { PROGNOZ_MIN_OY, prognozQur } from '../../../frontend/src/lib/narx-dinamika/prognoz';
// AOSR eksporti (aosr amal:eksport): egasining АКТ shabloni (xlsx) — sayt bilan YAGONA manba, baza so'rovisiz.
export { aosrShablonXlsx, aosrShablonZip } from '../../../frontend/src/lib/aosr-shablon/yoz';
export { aosrFaylNomi, type AosrKirish } from '../../../frontend/src/lib/aosr-export';
// Nazorat o'qishlari (nazorat toollari): yordamchi bilan YAGONA hisob.
export { nazoratOqi, NAZORAT_RUXSAT, type NazoratCtx, type NazoratJavobi } from '../../../frontend/src/lib/jarvis/nazorat/korinishlar';
export { NAZORAT_NOMLARI, type NazoratNom } from '../../../frontend/src/lib/jarvis/nazorat/intent';
