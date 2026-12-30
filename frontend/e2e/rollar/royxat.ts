/** Rol -> sahifalar jadvali: nima ko'rinishi, nima ko'rinmasligi, qaysi so'rov rad etilmasligi kerak. Yangi sahifa = shu yerga bitta qator. */
import type { Komp } from './yordam';

/** Sahnaning pul raqamlari (qo'lda hisoblangan, supabase/tests/lib/rol-sahna.mjs): F-2, smeta, shartnoma. */
export const PUL = { f2: '22 560 000', f2Beton: '10 560 000', smeta: '45 600 000', shartnoma: '1 120 000 000', betonNarx: '1 760 000' } as const;

export type Sahifa = {
  nom: string; yol: string;
  /** Avval bosiladigan yig'iq bo'lim (details). */ och?: RegExp;
  /** Ko'rinishi shart (main ichida). */ kor?: (string | RegExp)[]; /** Butun sahifada bo'lmasligi shart. */ yoq?: (string | RegExp)[];
  /** Asosiy so'rov nomining bo'lagi: 2xx bo'lishi shart. */ asosiy?: string;
  /** Ruxsatsiz sahifa: RuxsatGuard rad ekrani. */ rad?: true; nuqson?: string;
};
export type RolSahifalari = { komp: Komp; rol: string; /** «Mening ishim» dagi tez havolalar (rol profili). */ bosh: string[]; pulsiz?: true; sahifalar: Sahifa[] };

const O = '?obyekt={o}';
const MOLIYA_YOPIQ: Sahifa = { nom: 'moliya: raqam o‘rniga «ochiq emas»', yol: '/admin/moliya', kor: [/Bu ma’lumot faqat rahbar, buxgalter/], yoq: ['35,2 mln', PUL.shartnoma] };
const RAD = (nom: string, yol: string): Sahifa => ({ nom: nom + ' yopiq', yol, rad: true });

export const ROLLAR: RolSahifalari[] = [
  { komp: 'K', rol: 'boss', bosh: ['Rahbar paneli', 'Moliya', 'Smeta va fakt', 'F2 reestri'], sahifalar: [
    { nom: 'rahbar paneli', yol: '/admin/dashboard', asosiy: 't2_kesh_rahbar_panel_v1', och: /Batafsil tahlil/, kor: ['Bugun qaror kerak', 'Portfel', PUL.shartnoma] },
    { nom: 'moliya', yol: '/admin/moliya', asosiy: 't2_kesh_pul_qotgan_v1', kor: ['Pul qayerda qotgan', /Buyurtmachidan hali olinmagan pul/] },
    { nom: 'F-2 reestri', yol: '/admin/f2-reestr', asosiy: 'akt_reestr_kompaniya_v1', kor: ['F2 reestri', 'Sinov obyekt', /№ ?SH-1/] },
    { nom: 'smeta va fakt', yol: '/admin/holat/{o}', asosiy: '/api/obyekt-paket', kor: ['Smeta va bajarilish', PUL.smeta] },
    { nom: 'qarzdorlik', yol: '/admin/qarzdorlik', asosiy: 'qarz_svod_v1', kor: [PUL.f2, PUL.shartnoma] },
    RAD('platforma boshqaruvi', '/admin/boshqaruv'),
    { nom: 'smeta va fakt: F-2 summasi nol emas', yol: '/admin/holat/{o}', kor: ['F2 bilan topshirilgan'], yoq: [/(?<!\d)0% smeta \+ o‘zgarishlardan/], nuqson: 'R-EKRAN-2 ish darajasida narxlangan F-2 pul paketidan tushib qoladi: 22 560 000 o‘rniga 0' },
  ] },
  { komp: 'K', rol: 'rahbar', bosh: ['Rahbar paneli', 'Moliya', 'F2 reestri', 'Disk'], sahifalar: [
    { nom: 'rahbar paneli', yol: '/admin/dashboard', asosiy: 't2_kesh_rahbar_panel_v1', och: /Batafsil tahlil/, kor: ['Bugun qaror kerak', 'Portfel', PUL.shartnoma] },
    { nom: 'F-2 tarixi', yol: '/admin/f2-tarix' + O, asosiy: 't2_akt_qator', kor: [/№ F2-11/, PUL.f2] },
    { nom: 'disk', yol: '/admin/documents', asosiy: '/api/hujjat-maydoni', kor: ['Mening diskim', 'Kompaniya diski'] },
  ] },
  { komp: 'K', rol: 'pto', bosh: ['Obyektlar', 'F-2', 'Fakt', 'Nakopitelniy va F3'], sahifalar: [
    { nom: 'obyektlar', yol: '/admin/obyektlar', asosiy: '/api/object-financials', kor: ['Loyihalar va obyektlar', 'Sinov loyiha'] },
    { nom: 'F-2 tayyorlash', yol: '/admin/f2-tayyorlash' + O, asosiy: 't2_qator_holat', kor: ['F2 tayyorlash', PUL.f2, 'Beton quyish'] },
    { nom: 'nakopitelniy', yol: '/admin/nakopitelniy' + O, asosiy: 'amal=nakopitelniy', kor: ['Nakopitelniy vedomost', PUL.f2] },
    { nom: 'F-2 tarixi', yol: '/admin/f2-tarix' + O, asosiy: 't2_akt_qator', kor: [/№ F2-11/, PUL.f2Beton] },
    { nom: 'buxgalteriya: raqam yo‘q', yol: '/admin/buxgalteriya', kor: [/ruxsatingiz yo‘q/], yoq: ['Boshlash'] },
    { nom: 'obyektlar: jamlama rad etilmaydi', yol: '/admin/obyektlar', asosiy: 't2_kesh_rahbar_panel_v1', nuqson: 'R-EKRAN-4 PTO va prorabning «Obyektlar» sahifasi rahbar panelini (financial.read) so‘raydi: 403, QQS bilan summa chiqmaydi' },
  ] },
  { komp: 'K', rol: 'prorab', bosh: ['Fakt', 'Obyektlar', 'M-29', 'Ombor'], sahifalar: [
    { nom: 'M-29', yol: '/admin/m29' + O, asosiy: 't2_f2_tafsilot', kor: [/Materiallar: norma/, 'Beton M300'] },
    { nom: 'smeta va fakt', yol: '/admin/holat/{o}', asosiy: '/api/obyekt-paket', kor: ['Smeta va bajarilish'] },
    { nom: 'zayavkalar', yol: '/admin/logistika', asosiy: 't2_zayavka_royxat', kor: [/Zayavkalar \(ta’minot talabnomasi\)/, 'Yangi zayavka'] },
    MOLIYA_YOPIQ, RAD('rahbar paneli', '/admin/dashboard'),
  ] },
  { komp: 'K', rol: 'bugalter', bosh: ['Moliya', 'Shartnomalar', 'F2 tarixi va tasdiqlash'], sahifalar: [
    { nom: 'moliya', yol: '/admin/moliya', asosiy: 't2_kesh_pul_qotgan_v1', kor: [/Buyurtmachidan hali olinmagan pul/] },
    { nom: 'buxgalteriya', yol: '/admin/buxgalteriya', asosiy: 'bux_holat_v1', kor: ['Buxgalteriya hali yoqilmagan', 'Boshlash'] },
    { nom: 'shartnomalar', yol: '/admin/shartnoma-liniya', asosiy: 'shartnoma_svod_v1', kor: [PUL.shartnoma, PUL.f2] },
    { nom: 'nakopitelniy va F-3', yol: '/admin/nakopitelniy' + O, asosiy: 'amal=nakopitelniy', kor: ['Nakopitelniy vedomost', PUL.f2] },
    RAD('F-2 tayyorlash', '/admin/f2-tayyorlash' + O),
    { nom: 'obyektlar: summalar', yol: '/admin/obyektlar', asosiy: '/api/object-financials', kor: ['Sinov loyiha'], nuqson: 'R-EKRAN-3 object-financials/object-ostatka faqat object.read ni taniydi: buxgalterda hamma summa «—»' },
  ] },
  { komp: 'K', rol: 'omborchi', bosh: ['Ombor', 'M-29', 'Logistika'], pulsiz: true, sahifalar: [
    { nom: 'ombor', yol: '/admin/logistika', asosiy: 't2_sklad_qoldiq', kor: ['Sinov ombor', /BERDIM/, /KELDI/] },
    { nom: 'yuk birjasi', yol: '/admin/yuk-birjasi', kor: ['Logist doskasi'] },
    { ...MOLIYA_YOPIQ }, RAD('rahbar paneli', '/admin/dashboard'), RAD('smeta', '/admin/holat/{o}'), RAD('F-2 tarixi', '/admin/f2-tarix' + O),
    { nom: 'M-29', yol: '/admin/m29' + O, asosiy: 't2_daraxt', kor: ['Beton M300'], nuqson: 'R-EKRAN-5 M-29 omborchining bosh sahifasida turadi, server esa smeta va F-2 ni bermaydi: «Smeta o‘qilmadi»' },
    { nom: 'ombor sahifasida ruxsat xatosi yo‘q', yol: '/admin/logistika', asosiy: 't2_loyiha_royxat', kor: ['Sinov ombor'], nuqson: 'R-EKRAN-6 «Ish doirasi» loyihalar ro‘yxatini project.read siz rolga ham so‘raydi: qizil xato va o‘chiq obyekt tanlagichi' },
  ] },
  { komp: 'K', rol: 'taminotchi', bosh: ['Ombor', 'Tender / xarid', 'Yetkazuvchi: bugun'], pulsiz: true, sahifalar: [
    { nom: 'zayavkalar', yol: '/admin/logistika', asosiy: 't2_zayavka_royxat', kor: [/Zayavkalar \(ta’minot talabnomasi\)/] },
    { nom: 'tender', yol: '/admin/tender', asosiy: 'tender_royxat_v1', kor: ['Yangi tender', 'Mening tenderlarim'] },
    { nom: 'yetkazuvchi: bugun', yol: '/admin/yetkazuvchi', asosiy: 'buyurtma_royxat_v1', kor: [/Menga kelgan so‘rovlar/] },
    { ...MOLIYA_YOPIQ }, RAD('smeta', '/admin/holat/{o}'), RAD('F-2 reestri', '/admin/f2-reestr'),
  ] },
  { komp: 'K', rol: 'usta', bosh: ['Fakt', 'Mening topshiriqlarim', 'Ish joylarim'], pulsiz: true, sahifalar: [
    { nom: 'topshiriqlar', yol: '/admin/topshiriqlar', asosiy: '/api/topshiriq', kor: ['Menga berilgan', 'Men bergan'] },
    { nom: 'ish joylarim', yol: '/admin/ish-joylarim', kor: ['Sinov Qurilish MChJ', 'Mening ishlarim'] },
    { ...MOLIYA_YOPIQ }, RAD('smeta', '/admin/holat/{o}'), RAD('F-2 tarixi', '/admin/f2-tarix' + O),
  ] },
  { komp: 'K', rol: 'kuzatuvchi', bosh: ['Obyektlar', 'Disk', 'Mening topshiriqlarim'], sahifalar: [
    { nom: 'smeta va fakt (faqat ko‘rish)', yol: '/admin/holat/{o}', asosiy: 't2_qator_holat', kor: ['faqat ko‘rish', PUL.smeta], yoq: ['Fakt kiritish'] },
    { nom: 'fakt: yozish maydoni yo‘q', yol: '/admin/fakt' + O, asosiy: 't2_qator_holat', kor: ['faqat ko‘rish', 'Poydevor'], yoq: ['Manbani tanlamaguncha'] },
    { nom: 'F-2 reestri', yol: '/admin/f2-reestr', asosiy: 'akt_reestr_kompaniya_v1', kor: ['Sinov obyekt'] },
    MOLIYA_YOPIQ, RAD('rahbar paneli', '/admin/dashboard'), RAD('F-2 tayyorlash', '/admin/f2-tayyorlash' + O),
  ] },
  { komp: 'K', rol: 'inspektor', bosh: ['Texnik nazorat', 'AOSR', 'Laboratoriya (sinov so‘rovlari)'], pulsiz: true, sahifalar: [
    { nom: 'texnik nazorat', yol: '/admin/nazorat', asosiy: 'bolim=nazorat_uy', kor: ['Yangi tekshiruv', 'Men nazorat qiladigan obyektlar'] },
    { nom: 'yashirin ishlar', yol: '/admin/aosr' + O, asosiy: 't2_aosr_reestr_v2', kor: ['Bajarilgan ishlar', 'Beton quyish'] },
    { nom: 'laboratoriya', yol: '/admin/laboratoriya', asosiy: '/api/laboratoriya', kor: ['Kelgan so‘rovlar'] },
    { ...MOLIYA_YOPIQ }, RAD('smeta', '/admin/holat/{o}'), RAD('F-2 tarixi', '/admin/f2-tarix' + O),
  ] },
  { komp: 'B', rol: 'boss', bosh: ['Aktlar', 'To‘lovlar', 'Chizmalar'], sahifalar: [
    { nom: 'buyurtmachi kabineti', yol: '/admin/zakazchik', asosiy: 'bolim=obyektlar', kor: ['Sinov obyekt', 'Sinov Qurilish MChJ', PUL.shartnoma] },
    { nom: 'pudratchining ichki smetasi yopiq', yol: '/admin/holat/{o}', kor: [/Bu obyekt joriy kompaniya ro‘yxatida topilmadi/], yoq: ['Beton quyish', PUL.smeta, PUL.f2] },
  ] },
  { komp: 'B', rol: 'buyurtmachi', bosh: ['Aktlar', 'To‘lovlar'], sahifalar: [
    { nom: 'buyurtmachi kabineti', yol: '/admin/zakazchik', asosiy: 'bolim=obyektlar', kor: ['Sinov obyekt', PUL.shartnoma] },
    { nom: 'murojaatlar', yol: '/admin/murojaatlar', asosiy: 'bolim=aloqalar', kor: ['Yangi murojaat'] },
    { nom: 'obyekt portali', yol: '/admin/zakazchik/obyekt/{aB}/{o}', asosiy: 'bolim=obyektlar', kor: ['Yuborilgan hujjatlar'], nuqson: 'R-EKRAN-1 (= R-BUYURTMACHI-1) shlyuz obyekt_id egasi (pudratchi) kompaniyasida a‘zolik so‘raydi: tomon obyektini ocholmaydi' },
  ] },
  { komp: 'T', rol: 'inspektor', bosh: ['Tekshiruvlar', 'Predpisaniyalar', 'Imzo va qabul navbati'], pulsiz: true, sahifalar: [
    { nom: 'texnik nazorat', yol: '/admin/nazorat', asosiy: 'bolim=obyektlar', kor: ['Sinov obyekt', 'Tekshirish'] },
    { nom: 'tekshiruvlar jurnali', yol: '/admin/nazorat/jurnal', asosiy: 'bolim=tekshiruvlar', kor: ['Bu davrda tekshiruv yo‘q'] },
    { nom: 'AOSR stoli', yol: '/admin/nazorat/aosr', asosiy: 'bolim=nazorat_aosr_stol', kor: ['Qaror kutayotgan'] },
    { ...MOLIYA_YOPIQ },
    { nom: 'obyekt portali', yol: '/admin/zakazchik/obyekt/{aT}/{o}', asosiy: 'bolim=obyektlar', kor: ['Yuborilgan hujjatlar'], nuqson: 'R-EKRAN-1 shlyuz obyekt_id egasi kompaniyasida a‘zolik so‘raydi' },
  ] },
  { komp: 'P', rol: 'pto', bosh: ['Ishimni yozish', 'Aktim', 'To‘lov holati'], sahifalar: [
    { nom: 'menga taklif qilingan ishlar', yol: '/admin/subpudratchi', asosiy: 'bolim=sub_ishlarim', kor: ['Menga topshirilgan ishlar', 'Shartnomalarim'], yoq: [PUL.f2, PUL.shartnoma, PUL.smeta] },
    { nom: 'fakt: «Mening ishlarim» ga yo‘llaydi', yol: '/admin/fakt', kor: [/Bu ish joyining o‘z obyekti yo‘q/] },
    { nom: 'bosh pudratchi smetasi yopiq', yol: '/admin/holat/{o}', yoq: ['Beton quyish', PUL.smeta, PUL.f2, PUL.betonNarx] },
  ] },
];
