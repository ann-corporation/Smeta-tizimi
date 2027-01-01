/** «Oyni yopishdan oldin» ro'yxati: server kodi -> oddiy so'z, nima qilish kerak, qayerda. soni null = tekshirib bo'lmadi (0 emas). */
import { t } from '../../i18n/til';

export type DavrBand = { kod: string; soni: number | null; summa?: number | null; sabab?: string | null; misol?: string[]; turlar?: Record<string, number>; malumotsiz?: number };
export type DavrTekshirXom = { ok: true; oy: string; holat: string; jurnal_bor: boolean; generated_at?: string; bandlar: DavrBand[] };
export type BandHolat = 'qoldi' | 'nomalum' | 'malumot' | 'toza';
export type BandKorinish = { kod: string; holat: BandHolat; soni: number | null; nom: string; amal: string; yol: string | null; misol: string[]; ost: string | null; summa: number | null };
export type DavrNatija = { bosh: string; qoldi: BandKorinish[]; nomalum: BandKorinish[]; malumot: BandKorinish[]; toza: BandKorinish[] };

const BUX = '/admin/buxgalteriya?tab=';
const OMBOR = '/admin/logistika', MOLIYA = '/admin/moliya', F2 = '/admin/f2-tarix', M29 = '/admin/m29';
/** malumot — hal qilinmasa ham yopsa bo'ladi: qoidasi egasi qarorini kutadi yoki keyingi oyda ham bajarsa bo'ladi. */
const BAND: Record<string, { nom: () => string; amal: () => string; yol: string | null; malumot?: boolean }> = {
  PROVODKASIZ: { nom: () => t('Hujjati bor, provodkasi yo‘q yoki eskirgan'), amal: () => t('Yuqoridagi «Hujjatlardan yangilash» tugmasini bosing'), yol: null },
  PROVODKASIZ_OLDINGI: { nom: () => t('Oldingi oylarda provodkasi yozilmagan hujjat'), amal: () => t('Yuqoridagi «Hujjatlardan yangilash» tugmasini bosing'), yol: null },
  F2_TASDIQSIZ: { nom: () => t('Tasdiqlanmagan F-2'), amal: () => t('F-2 ni tasdiqlang yoki bekor qiling'), yol: F2 },
  F2_F3SIZ: { nom: () => t('F-2 tasdiqlangan, F-3 yozilmagan'), amal: () => t('F-3 yozing, aks holda daromad bu oyga tushmaydi'), yol: '/admin/nakopitelniy' },
  F3_SUMMASIZ: { nom: () => t('Sotuv summasi yo‘q F-3'), amal: () => t('F-3 sotuv summasini kiriting'), yol: `${MOLIYA}?tab=qotgan` },
  F3_ESF_YOQ: { nom: () => t('Buyurtmachiga ESF yuborilmagan F-3'), amal: () => t('Elektron faktura yuboring'), yol: `${MOLIYA}?tab=qotgan` },
  KIRIM_NARXSIZ: { nom: () => t('Narxi kiritilmagan kirim'), amal: () => t('Haqiqiy narxni kiriting'), yol: '/admin/taminot-nazorat?bolim=narxsiz' },
  M29_NARXSIZ: { nom: () => t('Ishlatilgan materialning narxi yo‘q (M-29)'), amal: () => t('Shu materialning kirim narxini kiriting'), yol: '/admin/taminot-nazorat?bolim=narxsiz' },
  M29_QOIDA: { nom: () => t('M-29 jurnalga yozilmaydi: qoidasi o‘chiq'), amal: () => t('«Qoidalar» bo‘limida M-29 qoidasini tekshiring'), yol: `${BUX}qoida` },
  M29_YOQ: { nom: () => t('Ish bajarilgan, M-29 qilinmagan obyekt'), amal: () => t('M-29 qiling: material xarajati shundan keyin tushadi'), yol: M29 },
  SPISANIYA_KUTMOQDA: { nom: () => t('Imzo kutayotgan material hisobdan chiqarish'), amal: () => t('Imzolarni yakunlang'), yol: M29 },
  MANFIY_QOLDIQ: { nom: () => t('Obyekt qoldig‘i manfiy material (bugungi holat)'), amal: () => t('Kirim kiritilmagan yoki ortiqcha chiqim: tekshiring'), yol: OMBOR },
  KOCHIRISH_QOIDASIZ: { nom: () => t('Obyektlararo ko‘chirilgan material'), amal: () => t('Xarajati beruvchi obyektda qoladi. Qoidasi rahbar qarorini kutmoqda'), yol: OMBOR, malumot: true },
  BANK_KUTMOQDA: { nom: () => t('Bank ko‘chirmasida aniqlanmagan qator'), amal: () => t('«Bank ko‘chirmasi» bo‘limida kimning puli ekanini belgilang'), yol: `${BUX}bankaniq` },
  TOLOV_EGASIZ: { nom: () => t('Shartnomasi ko‘rsatilmagan to‘lov'), amal: () => t('To‘lovni shartnomaga bog‘lang'), yol: `${MOLIYA}?tab=tolov` },
  AVANS_STAVKASIZ: { nom: () => t('Subpudrat avansi: QQS stavkasi yozilmagan'), amal: () => t('Tizim hozir avans stavkasini saqlamaydi. Qoidasi rahbar qarorini kutmoqda'), yol: null, malumot: true },
  XARAJAT_KATSIZ: { nom: () => t('Turi ko‘rsatilmagan xarajat'), amal: () => t('Ishchi, mashina, material yoki boshqa ekanini belgilang'), yol: `${MOLIYA}?tab=foyda` },
  XARID_ESF_YOQ: { nom: () => t('Yetkazib beruvchidan ESF qabul qilinmagan'), amal: () => t('ESF ni qabul qiling, aks holda QQS hisobga olinmaydi'), yol: `${BUX}nds` },
  OYLIK_TASDIQSIZ: { nom: () => t('Tasdiqlanmagan oylik'), amal: () => t('Oylik varaqasini tasdiqlang'), yol: `${BUX}ishhaqi` },
  AMORTIZATSIYA: { nom: () => t('Amortizatsiya yozilmagan'), amal: () => t('«Asosiy vositalar» bo‘limida shu oyni hisoblang'), yol: `${BUX}os` },
  USTAMA: { nom: () => t('Ustama xarajat obyektlarga taqsimlanmagan'), amal: () => t('«Ustama» bo‘limida taqsimotni yozing'), yol: `${BUX}ustama` },
  TANNARX: { nom: () => t('Tannarx yopilmagan'), amal: () => t('«Tannarx» bo‘limida qadamni bajaring'), yol: `${BUX}tannarx` },
  // Tannarx va jurnal solishtiruvi (20270304110300): pul jim yo'qolib qoladigan joylar
  OYLIK_HISOBLANMAGAN: { nom: () => t('Tabeli bor, oyligi hisoblanmagan xodim'), amal: () => t('HR bo‘limida shu oy oyligini hisoblang va tasdiqlang'), yol: '/admin/hr?tab=oylik' },
  OYLIK_OBYEKTSIZ: { nom: () => t('Oyligi obyektga taqsimlanmagan xodim'), amal: () => t('Obyektda ishlagan bo‘lsa ulushini «Ish haqi» bo‘limida kiriting. Ofis xodimi oyligi qayerga yozilishi rahbar qarorini kutmoqda'), yol: `${BUX}ishhaqi`, malumot: true },
  NARYAD_OYLIKDA: { nom: () => t('Naryad puli oylikka ham, jurnalga ham tushmagan'), amal: () => t('Usta shtatda: naryadi jurnalga alohida yozilmaydi. Oyligiga qo‘shimcha qilib yozilganini HR bo‘limida tekshiring'), yol: '/admin/hr?tab=tuzatma' },
  NARYAD_HISOBSIZ: { nom: () => t('Ishi shu oyda bajarilgan, hisoblanmagan naryad'), amal: () => t('Naryadni qabul qilib hisoblang: xarajat shundan keyin yoziladi'), yol: '/admin/naryad' },
  NARYAD_BOSHQA_OY: { nom: () => t('Ishi shu oyda, puli boshqa oyga yozilgan naryad'), amal: () => t('Xarajat hisoblangan kun sanasi bilan yoziladi. Usta shtatda bo‘lsa shu kunlar uchun oylik ham hisoblanmaganini tekshiring'), yol: '/admin/naryad', malumot: true },
  MASHINA_YOZILMAGAN: { nom: () => t('Xarajatga yozilmagan mashina ishi yoki ijara akti'), amal: () => t('«Narx va tannarx» sahifasida xarajatga yozing'), yol: `${MOLIYA}?tab=tannarx&savol=mashina` },
  XARAJAT_QOIDASIZ: { nom: () => t('Tannarxda bor, jurnalga tushmaydigan xarajat'), amal: () => t('Subpudrat topshirig‘ida shartnoma tanlanmagan yoki xarajat turining qoidasi kiritilmagan'), yol: `${BUX}qoida` },
  M29_NARX_KECH: { nom: () => t('Narxi keyin kiritilgan, M-29 bilan ishlatilgan material'), amal: () => t('Jurnal faqat kirim hujjatidagi narxni o‘qiydi, shuning uchun bu material xarajatga tushmagan. Qoidasi rahbar qarorini kutmoqda'), yol: null, malumot: true },
  SUB_AKT_KUTMOQDA: { nom: () => t('Qaror kutayotgan subpudrat akti'), amal: () => t('Aktni qabul qiling yoki tuzatishga qaytaring'), yol: '/admin/subpudrat' },
  SOLISHTIRUV: { nom: () => t('Tannarx va jurnal solishtiruvi'), amal: () => t('Sahifani qayta oching'), yol: null },
  OLDINGI_OY_OCHIQ: { nom: () => t('Yopilmagan oldingi oylar'), amal: () => t('Avval eski oylarni yoping'), yol: null },
};
const TUR_NOM: Record<string, () => string> = {
  forma3: () => t('F-3'), tolov: () => t('to‘lov'), ombor_kirim: () => t('ombor kirimi'), qarz_yetkazish: () => t('yetkazib berish'), qarz_ish: () => t('subpudrat ishi'), qarz_tolov: () => t('qarz to‘lovi'),
  qarz_boshlangich: () => t('boshlang‘ich qarz'), xarajat: () => t('xarajat'), taqdim: () => t('taqdim etilgan hujjat'), ish_haqi: () => t('ish haqi'), m29: () => t('M-29'),
};
const NOMALUM = (sabab: string | null | undefined) => (sabab === 'QOIDA_YOQ' ? t('Qoidasi hali kiritilmagan') : t('Tekshirib bo‘lmadi'));

export function davrHisobla(x: DavrTekshirXom): DavrNatija {
  const hammasi = x.bandlar.map((b): BandKorinish => {
    const m = BAND[b.kod];
    const holat: BandHolat = b.soni == null ? 'nomalum' : b.soni === 0 ? 'toza' : m?.malumot ? 'malumot' : 'qoldi';
    const turlar = Object.entries(b.turlar ?? {}).map(([k, n]) => `${TUR_NOM[k]?.() ?? k}: ${n}`).join(', ');
    const ost = holat === 'nomalum' ? NOMALUM(b.sabab) : turlar || (b.malumotsiz ? t('{n} ta vositaning qiymati yoki muddati kiritilmagan', { n: b.malumotsiz }) : null);
    return { kod: b.kod, holat, soni: b.soni, nom: m?.nom() ?? b.kod, amal: m?.amal() ?? '', yol: m?.yol ?? null, misol: b.misol ?? [], ost: ost || null, summa: b.summa ?? null };
  });
  const ol = (h: BandHolat) => hammasi.filter((b) => b.holat === h);
  const qoldi = ol('qoldi'), nomalum = ol('nomalum');
  return {
    qoldi, nomalum, malumot: ol('malumot'), toza: ol('toza'),
    bosh: qoldi.length ? t('Yopishdan oldin {n} ta ish qoldi.', { n: qoldi.length }) : nomalum.length ? t('Qolgan ish topilmadi, lekin {n} ta bandni tekshirib bo‘lmadi.', { n: nomalum.length }) : t('Oy yopishga tayyor: qolgan ish topilmadi.'),
  };
}
