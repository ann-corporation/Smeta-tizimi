/**
 * «Jarvis bu yerda nima qila oladi» — reestrdagi HAR sahifa uchun: qaysi vositalar/niyatlar (qila) va qaysi asosiy yozuv amallari hali faqat
 * sahifada (sahifada — halol bo'shliqlar ro'yxati). Yangi sahifa SAHIFALAR ga qo'shilsa, qamrov testi shu jadvalga qator qo'shishni talab qiladi.
 * `niyat:*` — Vosita reestridan tashqari, mahalliy niyat oqimlari (navigatsiya, o'qish, fakt/narx yozuvi, F2/АОСР qoralama).
 */
export const NIYAT_OQIMLARI = ['niyat:navigatsiya', 'niyat:oqish', 'niyat:yozuv', 'niyat:f2Qoralama', 'niyat:aosrQoralama', 'niyat:qarz', 'niyat:sahifaAmal', 'niyat:qurilishOqish', 'niyat:qoralamaYozuv'] as const;

export type Qamrov = { qila: readonly string[]; sahifada: readonly string[] };
const NAV = 'niyat:navigatsiya';
const q = (qila: string[], sahifada: string[] = []): Qamrov => ({ qila: [NAV, ...qila], sahifada });

export const QAMROV: Readonly<Record<string, Qamrov>> = {
  dashboard: q(['bugun', 'solishtiruv']),
  obyektlar: q(['niyat:oqish'], ['smeta faylini yuklash', 'obyekt yaratish/arxivlash']),
  loyiha: q([], ['loyiha yaratish/tahrirlash']), 
  mindmap: q([], ['chiziq tortib bog‘lash (2D tahrir)']), grafik: q(['niyat:oqish'], ['grafikni tahrirlash']),
  'smeta-studio': q(['niyat:oqish'], ['katalogdan ish qo‘shish va smetani tahrirlash (sahifa amallari orqali taklif)']),
  holat: q(['mcp_transport_tekshir', 'mcp_transport_taqsimla', 'mcp_transport_belgila', 'niyat:oqish']), 'begona-smeta': q(['niyat:oqish']), 'loyiha-smeta': q(['niyat:oqish'], ['loyiha qatorini smetaga bog‘lash']),
  'smeta-narxlash': q(['niyat:oqish', 'niyat:yozuv'], ['ommaviy narxlash (RES)']), 'narx-dalil': q([], ['narx dalilini shakllantirish/eksport']),
  'narx-tekshiruv': q(['niyat:oqish']), nakrutka: q([], ['nakrutka foizini belgilash']), narxlar: q(['niyat:oqish']),
  'narx-manbalari': q([], ['katalog/faktura/КП yuklash']), 'narx-indekslari': q([], ['narx indeksini kiritish/CSV import']), oferta: q([], ['oferta tuzish']),
  fakt: q(['mcp_fakt_yoz', 'mcp_bajarilmadi', 'mcp_zamena_qosh', 'mcp_narx_tuzat', 'mcp_qator_qidir', 'mcp_ostatka', 'mcp_fakt_jurnal', 'mcp_obyekt_holat', 'niyat:yozuv', 'niyat:oqish', 'zamena_korsatma', 'zamena_saqla'], ['resurs zamenasi (Zamena tugmasi)', 'bajarilmadi belgilash (oyna)']),
  naryad: q(['niyat:oqish'], ['naryad yaratish/qabul qilish']), foto: q([], ['foto yuklash']), bugun: q(['bugun']),
  m29: q(['niyat:qurilishOqish'], ['M-29 yaratish']),
  'f2-tayyorlash': q(['mcp_f2_qoralama_tahrir', 'mcp_f2', 'mcp_f2_royxat', 'niyat:f2Qoralama', 'niyat:oqish'], ['F2 ni yakuniy shakllantirish (qoralamadan keyingi qadam)']),
  f2: q(['niyat:qurilishOqish'], ['tayyor F2 faylini import qilish']),
  'f2-tarix': q(['f2_yubor', 'f2_tasdiqla', 'f2_bekor', 'taqdim_yubor', 'niyat:oqish', 'niyat:sahifaAmal'], ['F2 PDF/arxiv eksporti (Excel — «F2 ni Excel ga yuklash» sahifa amali orqali, token kartada)', 'F2 dan Forma 3 yaratish']),
  'f2-reestr': q(['niyat:oqish', 'niyat:qurilishOqish']),
  nakopitelniy: q(['niyat:qurilishOqish', 'niyat:qoralamaYozuv', 'mcp_nakopitelniy', 'mcp_ostatka', 'niyat:oqish', 'hujjat_yasa'], ['nakopitelniy/F3 Excel yuklab olish tugmasi (Jarvis sahifani obyekt/oy bilan ochadi; token yuklashda yechiladi)', 'Forma 3 yaratish (davr, F2 tanlovi)']),
  solishtiruv: q(['solishtiruv', 'moslash'], ['tafovutni «tushuntirildi» deb belgilash (sabab bilan)']),
  moliya: q(['xarajat_yoz', 'tolov_yoz', 'niyat:qarz'], ['xarajat/to‘lovni tahrirlash va bekor qilish']),
  'shartnoma-liniya': q(['tolov_yoz', 'niyat:qurilishOqish'], ['shartnoma yaratish/tahrirlash']),
  qarzdorlik: q(['niyat:qarz', 'niyat:qurilishOqish']), buxgalteriya: q(['xarajat_yoz', 'tolov_yoz', 'niyat:qurilishOqish'], ['provodka tahriri']),
  kontragentlar: q([], ['kontragent yaratish', 'ishtirokchi qo‘shish/olib tashlash (ishtirokchi tabi)']), yetkazuvchi: q(['bugun'], ['yetkazuvchi amallari (narx taklifi, yetkazish)', 'prays-listni Excel’dan qo‘yish va Bozorga chiqarish (bitta mahsulot narxi — «prays.narx» amali orqali, tasdiq kartasi bilan)']),
  subpudratchi: q(['bugun'], ['subpudrat akt topshirish']), subpudrat: q([], ['subpudrat akt tasdiqlash']),
  maydon: q([]),
  darvoza: q([], ['darvoza jurnaliga yozish (qorovul)', 'propusk berish/bekor qilish', 'qorovulni obyektga biriktirish', 'aylanib chiqish vaqtini belgilash']),
  documents: q(['murojaat_yubor'], ['hujjat yuklash/versiya', 'fayl ulashish/taqdim (Jarvis /api/hujjat-buyruq fayl_* vositalari orqali; sahifa UI da to‘liq)']), 'hujjat-nazorat': q([], ['hujjat o‘zgarishini tasdiqlash']),
  aosr: q(['niyat:aosrQoralama', 'niyat:qurilishOqish', 'niyat:qoralamaYozuv', 'niyat:oqish', 'slichitelniy', 'slichitelniy_tsikl', 'hujjat_yasa'], ['АОСР pechat kitobi (Jarvis АОСР sahifasini ochadi; Excel va «sanasiz» tanlovi sahifada)', 'АОСР tasdiqlash/imzolash', 'АОСР ni smeta qatoriga ommaviy bog‘lash (taklif — #413 dan keyin)']),
  nazorat: q(['murojaat_yubor']), 'nazorat/tekshiruv': q([], ['tekshiruv kiritish']), 'nazorat/jurnal': q([]),
  zakazchik: q(['bugun', 'murojaat_yubor']), taqdimlar: q(['taqdim_yubor', 'bugun'], ['taqdimga qaror (qabul/rad)']),
  murojaatlar: q(['murojaat_yubor', 'bugun'], ['murojaatga javob berish/yopish']), chizmalar: q([], ['chizma yuklash/revizya']),
  loyihachi: q(['bugun']), laboratoriya: q(['murojaat_yubor'], ['sinov so‘rovi/protokol']), 'hujjat-aylanish': q(['bugun'], ['hujjat tasdiqlash zanjiri']),
  logistika: q([], ['sklad kirim/chiqim', 'zayavka yaratish (sahifa yaratish formasini ochadi)']),
  'taminot-nazorat': q([], ['narxsiz kirimlarga narx yozish (foydalanuvchi sahifada tekshirib saqlaydi)']),
  xarid: q([], ['material so‘rash, tasdiqlash, sotib oldim, keldi, to‘landi (har rol o‘z navbatini sahifada bosadi)']),
  tender: q([], ['tender yaratish']), 'yuk-birjasi': q([], ['yuk chaqirish (slot bilan forma ochiladi)']), 'bozor-sorov': q([], ['narx so‘rovi yuborish']), 'bozor-kabinet': q([], ['e’lon/taklif']),
  'bozor-moderatsiya': q([], ['moderatsiya qarori']), 'tender-ochiq': q([], ['lot/taklif']),
  haydovchi: q([], ['reys amallari']), erp: q([], ['xodim/texnika']), hr: q(['niyat:qurilishOqish'], ['KPI/oylik']), sotuv: q([], ['bron/bitim/to‘lov grafigi']),
  kompaniya: q([], ['a’zo/modul boshqaruvi']), 'system-control': q([], ['integratsiya sozlamalari']),
  'hujjat-dizayn': q([], ['hujjat dizayni sozlamalari']), tokenlar: q(['niyat:qurilishOqish'], ['obuna/token to‘ldirish']),
  'ai-agentlar': q(['xotira_korsat', 'ishchi_holat', 'ishchi_topshir'], ['AI ishchilarni yoqish/o‘chirish va jadval sozlamalari (boss)']), korzinka: q([], ['tiklash']),
  suhbatlar: q([], ['xabar yozish, suhbat/guruh ochish (Jarvis sahifani ochadi; xabar matni sahifada yoziladi)']),
  'tomonlar-katalog': q([], ['kompaniya/mutaxassis qidirish, hamkor bo‘lish taklifi, hamkorlarni ko‘rish (Jarvis sahifani ochadi; taklif sahifada tasdiqlanadi)']),
  kutilmoqda: q([], ['imzo/tasdiq/javob/yuklash (inbox faqat o‘qiladi, amal sahifada)']),
  'ish-joylarim': q(['bugun']), kurs: q([]), topshiriqlar: q(['bugun', 'niyat:qoralamaYozuv']), mutaxassis: q([], ['xizmat e’lon qilish']),
  osuvchi: q(['niyat:oqish'], ['taklifni qabul/rad']), akkaunt: q([], ['akkaunt sozlamalari']), sozlamalar: q(['xotira_korsat', 'xotira_yoz', 'xotira_unut']),
  boshqaruv: q([], ['platforma boshqaruvi']), 'tizim-xaritasi': q([]),
  // Imzo: Jarvis faqat sahifani ochadi; imzolash qurilma kaliti va token yechilishini talab qiladi — shuning uchun hammasi qo‘lda qoladi.
  imzo: q([], ['hujjatni imzolash (qurilma kaliti + token yechiladi)', 'imzoni QR/havola orqali tekshirish', 'imzolangan nusxa (Excel) yuklash', 'qurilma kalitlarini boshqarish']),
  // Ruxsatlar jadvali: faqat o‘qish sahifasi (reestrdan hosila matritsa) — yozuv amali yo‘q, Jarvis sahifani ochib beradi.
  'ruxsatlar-jadvali': q([]),
};

/** Sahifa uchun «Jarvis bu yerda nima qila oladi»: vositalar/niyatlar va hali sahifada qoladigan amallar. */
export const jarvisQamrovi = (sahifaKalit: string): Qamrov | null => QAMROV[sahifaKalit] ?? null;

/** Hisobot uchun: hali Jarvis orqali bajarilmaydigan amallar (sahifa -> amallar). */
export const QAMROV_BOSHLIQLARI = (): Array<{ sahifa: string; amallar: readonly string[] }> =>
  Object.entries(QAMROV).filter(([, v]) => v.sahifada.length).map(([sahifa, v]) => ({ sahifa, amallar: v.sahifada }));
