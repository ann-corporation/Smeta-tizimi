/**
 * Smeta yuklash: «Ko'rib chiqish» bosqichi uchun sof yordamchilar (UI yo'q, yangi formula yo'q).
 * Pul hisobi faqat `lib/hisob-yadro` orqali (yigindi2, qqsBilan); bu yerda faqat o'qiladi va solishtiriladi.
 */
import { qqsBilan, yigindi2 } from '../../../lib/hisob-yadro';
import { jamiQatorlarYigindisi } from '../../../lib/nakrutka-smetadan';
import { t } from '../../../i18n/til';

export type KorinishTugun = { type: string; kod?: string; nom?: string; summa?: number; children?: KorinishTugun[] };

/** `nakrutkaPodvaliniOqi` natijasidan faqat kerakli qism. */
export type PodvalOqishQisqa = {
  holat: 'topildi' | 'qisman' | 'topilmadi' | string;
  koeffitsientlar: Record<string, number | undefined>;
  qatorlar: ReadonlyArray<{ kod: string; summa: number | null; masshtab: number }>;
};

export type OldindanKorinish = {
  /** Resurslar yig'indisi, ustamasiz va QQS siz. null — birorta ham resursda summa yo'q (0 emas!). */
  resursSumma: number | null;
  /** Shu yig'indi QQS bilan (fayl podvalidagi foiz, bo'lmasa 12). */
  resursQqsBilan: number | null;
  qqsFoiz: number;
  qqsFaylda: boolean;
  /** Faylning o'z «ВСЕГО С НДС» (ustamali, QQS bilan). null — faylda yo'q. */
  faylVsego: number | null;
  /** Faylning o'z «ПРЯМЫЕ ЗАТРАТЫ» (ustamasiz). */
  faylPryamye: number | null;
  /** tizim ustamasiz − fayl pryamye (ikkalasi bor bo'lsa). */
  farqPryamye: number | null;
  podval: 'topildi' | 'qisman' | 'topilmadi';
  podvalFoizSoni: number;
  /** Shifri (kodi) yo'q ish qatorlari soni. */
  kodsizIsh: number;
  /** Tizim resurs yig‘indisi ↔ faylning «прямые затраты» (transport/ombor qatorlari ustama sifatida alohida — hisobga olinadi). */
  pryamyeFarq: PryamyeFarq | null;
  /** Faylning o'z jamilari tizim yig'indisiga zid (masalan buzuq НАКРУТКА bloki: ИТОГО ПРЯМЫЕ = 0). null - ziddiyat yo'q. */
  faylNomuvofiq: FaylNomuvofiq | null;
};

/** Fayl e'lon qilgan jami parsed qatorlardan >0,5 % farq qiladi: fayl jami ishonchsiz, ko'rsatiladigan raqam - qatorlardan. */
export type FaylNomuvofiq = {
  /** Qaysi fayl jami zid: 'pryamye' (ИТОГО ПРЯМЫЕ) va/yoki 'vsego' (ВСЕГО С НДС). */
  sabablar: ReadonlyArray<'pryamye' | 'vsego'>;
  faylPryamye: number | null;
  faylVsego: number | null;
  /** Parsed rs+mat+ob yig'indisi, ustamasiz, QQS siz. */
  tizimPryamye: number;
  /** Shu yig'indi QQS bilan (ustamasiz): fayl ВСЕГО dan KAM bo'lmasligi kerak. */
  tizimQqsBilan: number | null;
};

/** Fayl jami zid hisoblanadigan chegara (foiz). */
export const FAYL_JAMI_CHEGARA_FOIZ = 0.5;

/**
 * Faylning o'z jamilari (podvaldan o'qilgan) parsed qatorlarga mosmi. Faylda saqlangan formula keshi buzuq bo'lishi mumkin
 * (2026-12 Amfiteatr: ИТОГО ПРЯМЫЕ = 0, ВСЕГО = 2,82 mlrd, qatorlar yig'indisi 12,12 mlrd) - bunday raqam haqiqat sifatida ko'rsatilmaydi.
 * pryamye yo'q (null) bo'lsa solishtirilmaydi. ВСЕГО С НДС ustama qo'shilgani uchun doim >= pryamye * (1 + QQS): kam bo'lsa - ziddiyat.
 */
export function faylNomuvofiqligi(resursSumma: number | null, resursQqsBilan: number | null, faylPryamye: number | null, faylVsego: number | null, pryamyeFarq: PryamyeFarq | null): FaylNomuvofiq | null {
  if (resursSumma == null || resursSumma <= 0) return null;
  const sabablar: Array<'pryamye' | 'vsego'> = [];
  if (faylPryamye != null) {
    if (faylPryamye <= 0) sabablar.push('pryamye');
    else if (pryamyeFarq && pryamyeFarq.foiz > FAYL_JAMI_CHEGARA_FOIZ) sabablar.push('pryamye');
  }
  if (faylVsego != null && resursQqsBilan != null && faylVsego < resursQqsBilan * (1 - FAYL_JAMI_CHEGARA_FOIZ / 100)) sabablar.push('vsego');
  return sabablar.length ? { sabablar, faylPryamye, faylVsego, tizimPryamye: resursSumma, tizimQqsBilan: resursQqsBilan } : null;
}

export type PryamyeFarq = {
  farq: number;
  /** |farq| / fayl «прямые», foizda. */
  foiz: number;
  /** mos ≤ 0,5 %; ogoh 0,5–2 % (sariq); tasdiq > 2 % (importdan oldin tasdiq so‘raladi). */
  daraja: 'mos' | 'ogoh' | 'tasdiq';
  faylPryamye: number;
  /** Faylning «прямые» tarkibiga kirgan va tizimda ustama (nakrutka) sifatida alohida hisoblanadigan transport/ombor qatorlari. */
  transportKodlari: string[];
};

const TRANSPORT_KODLARI = ['tr_mat', 'tr_kab', 'tr_ob', 'skl_mat', 'skl_mk', 'zag_ob'];

/**
 * Fayl «прямые» tarkibida RES dagi transport/ombor xarajatlari ham bo‘lishi mumkin (materiallar + transport).
 * Tizimda ular ustama kaskadida alohida hisoblanadi, shuning uchun resurslar yig‘indisi bilan solishtirishda ular chiqarib tashlanadi.
 * Qaysi transport qatorlari «прямые» ga kirgani faylda yozilmagan — eng kichik farq beradigan to‘plam tanlanadi (taxmin emas, tekshiruv).
 */
export function pryamyeTaqqos(resursSumma: number | null, oqish: PodvalOqishQisqa | null): PryamyeFarq | null {
  const pryamye = yigish(oqish, 'pryamye');
  if (resursSumma == null || pryamye == null || pryamye <= 0) return null;
  const tr = (oqish?.qatorlar ?? []).filter((x) => TRANSPORT_KODLARI.includes(x.kod) && x.summa != null && x.summa > 0).slice(0, 8);
  let eng = { farq: yigindi2([resursSumma, -pryamye]), kodlar: [] as string[] };
  for (let mask = 1; mask < (1 << tr.length); mask++) {
    const tanlangan = tr.filter((_, i) => mask & (1 << i));
    const s = yigindi2(tanlangan.map((x) => x.summa as number));
    const farq = yigindi2([resursSumma, -pryamye, s]);
    if (Math.abs(farq) < Math.abs(eng.farq) - 0.005) eng = { farq, kodlar: tanlangan.map((x) => x.kod) };
  }
  const foiz = Math.abs(eng.farq) / pryamye * 100;
  return { farq: eng.farq, foiz, daraja: foiz > 2 ? 'tasdiq' : foiz > 0.5 ? 'ogoh' : 'mos', faylPryamye: pryamye, transportKodlari: eng.kodlar };
}

const yigish = (oqish: PodvalOqishQisqa | null, kod: string): number | null => {
  const q = (oqish?.qatorlar ?? []).filter((x) => x.kod === kod && x.summa != null);
  if (!q.length) return null;
  return yigindi2([jamiQatorlarYigindisi(q.map((x) => (x.summa as number) * x.masshtab))]);
};

export function oldindanKorinish(tree: readonly KorinishTugun[], oqish: PodvalOqishQisqa | null): OldindanKorinish {
  const summalar: number[] = [];
  let kodsizIsh = 0;
  const yur = (n: KorinishTugun) => {
    if (n.children?.length) { n.children.forEach(yur); if (n.type === 'bl' && !(n.kod ?? '').trim()) kodsizIsh++; return; }
    if (n.type === 'bl' && !(n.kod ?? '').trim()) kodsizIsh++;
    if ((n.type === 'rs' || n.type === 'mat' || n.type === 'ob') && typeof n.summa === 'number' && Number.isFinite(n.summa) && n.summa !== 0) summalar.push(n.summa);
  };
  tree.forEach(yur);
  const resursSumma = summalar.length ? yigindi2(summalar) : null;
  const faylFoiz = oqish?.koeffitsientlar?.['НДС'];
  const qqsFaylda = typeof faylFoiz === 'number' && faylFoiz > 0;
  const qqsFoiz = qqsFaylda ? (faylFoiz as number) : 12;
  const faylPryamye = yigish(oqish, 'pryamye');
  const holat = oqish?.holat;
  return {
    resursSumma,
    resursQqsBilan: resursSumma == null ? null : qqsBilan(resursSumma, qqsFoiz),
    qqsFoiz, qqsFaylda,
    faylVsego: yigish(oqish, 'vsego'),
    faylPryamye,
    farqPryamye: resursSumma != null && faylPryamye != null ? yigindi2([resursSumma, -faylPryamye]) : null,
    pryamyeFarq: pryamyeTaqqos(resursSumma, oqish),
    faylNomuvofiq: faylNomuvofiqligi(resursSumma, resursSumma == null ? null : qqsBilan(resursSumma, qqsFoiz), faylPryamye, yigish(oqish, 'vsego'), pryamyeTaqqos(resursSumma, oqish)),
    podval: holat === 'topildi' || holat === 'qisman' ? holat : 'topilmadi',
    podvalFoizSoni: Object.keys(oqish?.koeffitsientlar ?? {}).length,
    kodsizIsh,
  };
}

/** Xato yonidagi bitta amal: mavjud smeta bor — versiya sifatida saqlash; sabab noma'lum — «Kamchilik ayting». */
export type XatoAmal = 'versiya' | 'kamchilik';

/** Foydalanuvchiga tayyor matnli xato: `catch` da qayta tarjima qilinmaydi (`ushlanganXato`). */
export class ImportXato extends Error {
  readonly amal?: XatoAmal;
  constructor(matn: string, amal?: XatoAmal) { super(matn); this.name = 'ImportXato'; this.amal = amal; }
}

/** Javob tanasida kod bo'lmasa (HTML 502, proksi rad etishi) — HTTP holatidan. Noma'lum holat — vaqtinchalik server xatosi. */
export function httpXatoKodi(status: number): string {
  if (status === 401) return 'AUTH_REQUIRED';
  if (status === 403) return 'PERMISSION_DENIED';
  if (status === 413) return 'FILE_TOO_LARGE';
  if (status === 429) return 'KOP_SOROV';
  return 'BAD_RESPONSE';
}

/** Brauzer/JS ichki xatosi (inglizcha) — foydalanuvchiga ko'rsatilmaydi. */
const JS_XATO = /HTTP \d|Cannot |is not |undefined|\bnull\b|call stack|Invalid |Unexpected |out of memory|allocation|aborted|timed? ?out|violates|duplicate key|denied|\bfailed\b/i;
const texnikmi = (x: string): boolean => /[A-Z_]{4,}/.test(x) || JS_XATO.test(x);

/** Kutish yordam bermasligi mumkin bo'lgan server rad etishlari — qayta urinish yonida «Kamchilik ayting» ham chiqadi. */
const KAMCHILIK_KODLARI = new Set(['IMPORT_RPC_FAILED', 'DOCUMENT_RESERVE_FAILED', 'DOCUMENT_FINALIZE_FAILED']);

/** Tarmoq/server xato kodlarini oddiy o'zbekchaga o'giradi (texnik so'z yo'q): nima bo'ldi va bitta keyingi qadam. null — kod notanish. */
function kodMatni(kod: string | undefined): string | null {
  switch (kod) {
    case 'NETWORK': return t('Internet aloqasi uzildi. Aloqani tekshirib, qayta urinib ko‘ring — hech narsa ikki marta yozilmaydi.');
    case 'BAD_RESPONSE': return t('Server javob bermadi. Birozdan keyin qayta urinib ko‘ring.');
    case 'AUTHORITY_UNAVAILABLE': case 'SCOPE_UNAVAILABLE': case 'AUTHORITY_SCHEMA_REQUIRED': case 'BAZA_BAND': case 'KOP_SOROV': case 'TIMEOUT':
    case 'IMPORT_RPC_UNREACHABLE': case 'IMPORT_GUARD_UNREACHABLE': case 'IMPORT_GUARD_UNAVAILABLE':
    case 'UPLOAD_FAILED': case 'TOKEN_TEKSHIRIB_BOLMADI':
      return t('Server hozir band yoki vaqtincha ishlamayapti. Birozdan keyin qayta urinib ko‘ring — hech narsa ikki marta yozilmaydi.');
    case 'IMPORT_RPC_FAILED': case 'DOCUMENT_RESERVE_FAILED': case 'DOCUMENT_FINALIZE_FAILED':
      return t('Server smetani saqlay olmadi. Qayta urinib ko‘ring; takrorlansa, «Kamchilik ayting» tugmasini bosing.');
    case 'AUTH_REQUIRED': return t('Sessiya tugagan. Sahifani yangilab, qaytadan kiring.');
    case 'PERMISSION_DENIED': case 'WRITE_ROLE_REQUIRED': case 'COMPANY_ACCESS_DENIED': case 'TARGET_SCOPE_INVALID': case 'PLATFORM_ROLE_REQUIRED':
      return t('Sizda bu kompaniyaga smeta yuklash ruxsati yo‘q. Ruxsatni kompaniya rahbaridan so‘rang.');
    case 'MODULE_DISABLED': return t('Bu modul ish joyingizda o‘chirilgan. Uni Kompaniya → Modullar bo‘limida yoqing.');
    case 'OBJECT_ACCESS_DENIED': case 'OBYEKT_NOT_FOUND': case 'SOURCE_DOCUMENT_SCOPE_MISMATCH':
      return t('Obyekt topilmadi yoki boshqa kompaniyaga tegishli. Obyektlar ro‘yxatidan obyektni qayta oching.');
    case 'SMETA_ALREADY_EXISTS': return t('Bu obyektda smeta allaqachon bor, ustidan yozilmaydi. Shu faylni yangi versiya sifatida saqlang.');
    case 'SOURCE_DOCUMENT_ALREADY_IMPORTED': return t('Bu fayl shu obyektga avval yozilgan: javob yo‘lda uzilgan bo‘lishi mumkin. Sahifani yangilab, smetani tekshiring.');
    case 'PACKAGE_ALREADY_EXISTS': return t('Shu nomli paket avval boshlangan. Sahifani yangilab, smeta yozilgan-yozilmaganini tekshiring, keyin fayllarni qayta tanlang.');
    case 'IMPORT_SESSION_CLOSED': case 'IMPORT_SESSION_NOT_FOUND': return t('Oldingi yuklash yopilgan. Avval sahifani yangilab, smeta yozilganini tekshiring; yozilmagan bo‘lsa, faylni qayta yuklang.');
    case 'TOO_MANY_ROWS': return t('Fayl juda katta: qatorlar soni chegaradan oshdi. Faylni bo‘lib (uchastkalar bo‘yicha) yuklang.');
    case 'FILE_TOO_LARGE': case 'TANA_KATTA': return t('Fayl server qabul qiladigan hajmdan katta. Uni uchastkalar bo‘yicha bo‘lib yuklang.');
    case 'SIZE_MISMATCH': case 'CANONICAL_HASH_MISMATCH': return t('Fayl serverga to‘liq yetib bormadi. Yuklash tugmasini yana bosing.');
    case 'MISSING_ROWS': case 'MISSING_TREE': case 'IMPORT_EMPTY': return t('Fayldan bironta ham qator o‘qilmadi. Varaq turini tekshiring.');
    case 'TOKEN_YETMAYDI': return t('Token yetmaydi. Hisobni to‘ldirib, qayta urinib ko‘ring.');
    case 'BAD_CHUNK_SIZE': return t('Qatorlar bo‘lagi juda katta. Sahifani yangilab, qayta urinib ko‘ring.');
    default: return null;
  }
}

/** `qadam` — qaysi bosqichda yiqilgani (matn boshida). Notanish kod: server matni (texnik bo'lmasa), aks holda «Kamchilik ayting» amali bilan. */
export function importXato(kodKirish: string | undefined, xato?: string, qadam?: string): ImportXato {
  const q = qadam ? `${qadam}: ` : '';
  /* Brauzer/JS ning inglizcha xatolari (tarmoq uzilishi, HTML 502 sahifasi) foydalanuvchiga xom ko'rinmasin; 42501 — bazaning ruxsat rad etishi. */
  const kod = (xato && /\b42501\b/.test(xato) ? 'PERMISSION_DENIED' : undefined)
    || kodKirish
    || (xato && /Failed to fetch|NetworkError|Load failed|network/i.test(xato) ? 'NETWORK' : undefined)
    || (xato && /Unexpected token|not valid JSON|JSON\.parse|Unexpected end/i.test(xato) ? 'BAD_RESPONSE' : undefined);
  const matn = kodMatni(kod);
  if (matn) return new ImportXato(q + matn, kod === 'SMETA_ALREADY_EXISTS' ? 'versiya' : KAMCHILIK_KODLARI.has(String(kod)) ? 'kamchilik' : undefined);
  if (xato && !texnikmi(xato)) return new ImportXato(q + xato);
  return new ImportXato(q + t('Kutilmagan xato. Qayta urinib ko‘ring; takrorlansa, «Kamchilik ayting» tugmasini bosing.'), 'kamchilik');
}

export function importXatoMatni(kod: string | undefined, xato?: string, qadam?: string): string {
  return importXato(kod, xato, qadam).message;
}

/** `catch (e)` uchun: tayyor matn o'zgarmaydi, qolgani (JS/tarmoq) oddiy tilga o'giriladi. */
export function ushlanganXato(e: unknown, qadam?: string): ImportXato {
  return e instanceof ImportXato ? e : importXato(undefined, e instanceof Error ? e.message : undefined, qadam);
}

/** Tanlangan fayl haqida ma'lum narsalar — xato matnini aniqlashtirish uchun (o'qish mantig'iga ta'sir qilmaydi). */
export type FaylBelgisi = { nom: string; hajm?: number; boshi?: string };

const EXCEL_TURLARI = ['xlsx', 'xlsm', 'xls'];

/** Fayl o'qilmagandan KEYIN: turi aniq boshqa bo'lsa, shuni aytadi. */
function faylTuriXatosi(f: FaylBelgisi): string | null {
  const tur = /\.([^.\\/]+)$/.exec(f.nom)?.[1]?.toLowerCase() ?? '';
  if (/^~\$/.test(f.nom)) return t('Bu Excelning vaqtinchalik fayli (~$). Excelni yopib, asosiy .xlsx faylni tanlang.');
  if (f.hajm === 0) return t('Fayl bo‘sh (0 bayt) — to‘liq saqlanmagan yoki yuklab olinmagan. Uni asl joyidan qayta oling va tanlang.');
  if (tur === 'pdf') return t('Bu PDF fayl, smeta esa faqat Excel fayldan o‘qiladi. Smetaning Excel (.xlsx) nusxasini tanlang.');
  if (['doc', 'docx', 'rtf', 'odt'].includes(tur)) return t('Bu Word fayl, smeta esa faqat Excel fayldan o‘qiladi. Smetaning Excel (.xlsx) nusxasini tanlang.');
  if (['zip', 'rar', '7z'].includes(tur)) return t('Bu arxiv fayl. Ichidagi Excel faylni chiqarib oling va o‘shani tanlang.');
  if (['csv', 'tsv', 'txt', 'ods', 'xlsb', 'numbers'].includes(tur)) return t('.{tur} fayl o‘qilmaydi. Uni Excelda ochib, «Boshqacha saqlash» orqali .xlsx qiling va o‘shani tanlang.', { tur });
  if (!EXCEL_TURLARI.includes(tur)) return t('Bu Excel fayl emas. .xlsx, .xlsm yoki .xls faylni tanlang.');
  if (/^\uFEFF?\s*(<|MIME-Version:)/i.test(f.boshi ?? '')) return t('Fayl nomi Excel, lekin ichi veb-sahifa (HTML). Uni Excelda ochib, «Boshqacha saqlash» orqali .xlsx qiling va o‘shani tanlang.');
  return null;
}

/** Fayl tanlanganda o'qib bo'lmagan sabab — «Fayl o'qilmadi» umumiy matni o'rniga. */
export function faylOqishXatosi(e: unknown, maxMb: number, fayl?: FaylBelgisi): string {
  if (e instanceof ImportXato) return e.message;
  const m = e instanceof Error ? e.message : '';
  const nom = e instanceof Error || e instanceof DOMException ? e.name : '';
  if (/dan katta/.test(m)) return t('Fayl juda katta ({mb} MB dan oshiq). Uni uchastkalar bo‘yicha bo‘lib yuklang.', { mb: maxMb });
  if (/password|encrypt|parol/i.test(m)) return t('Fayl parol bilan himoyalangan. Parolni olib tashlab, qayta saqlang va tanlang.');
  if (/READER_UNAVAILABLE|dynamically imported|Loading chunk|importing a module/i.test(m)) return t('Eski .xls faylni o‘qiydigan qism yuklanmadi. Internet aloqasini tekshirib, sahifani yangilang va faylni qayta tanlang.');
  if (nom === 'NotReadableError' || nom === 'NotFoundError') return t('Fayl boshqa dasturda ochiq, ko‘chirilgan yoki tanlangandan keyin o‘zgargan. Excelni yopib, faylni qayta tanlang.');
  const tur = fayl ? faylTuriXatosi(fayl) : null;
  if (tur) return tur;
  const kesilgan = fayl?.boshi?.startsWith('PK'); // haqiqiy .xlsx boshlangan, lekin oxiri yo'q — «Excel emas» deyish noto'g'ri
  if (!kesilgan && /XLSX_NOT_A_ZIP|End-of-central-directory|not a zip/i.test(m)) return t('Bu haqiqiy Excel fayli emas yoki Excel uni hali band qilgan. Faylni yopib, asosiy .xlsx faylni tanlang.');
  if (/XLSX_NO_SHEETS/.test(m)) return t('Faylda o‘qiladigan varaq yo‘q. Uni Excelda ochib tekshiring va to‘g‘ri faylni tanlang.');
  return t('Fayl o‘qilmadi. Uni Excelda ochib, yangi .xlsx sifatida saqlang va qayta tanlang.');
}

/** Brauzerdagi `File` uchun `faylOqishXatosi`: HTML ekanini bilish uchun boshidagi baytlar ham qaraladi. */
export async function faylXatosi(e: unknown, maxMb: number, file: File): Promise<string> {
  let boshi = '';
  try { boshi = new TextDecoder().decode(await file.slice(0, 256).arrayBuffer()); } catch { /* fayl umuman o'qilmaydi */ }
  return faylOqishXatosi(e, maxMb, { nom: file.name, hajm: file.size, boshi });
}

/** Ko'p faylli paket: tanlov tekshiruvi kodi → nima qilish kerak. */
export function paketTanlovMatni(kod: string, varaq?: string): string {
  const nom = varaq || '—';
  switch (kod) {
    case 'PACKAGE_CONFIRMATION_REQUIRED': return t('Varaqlar tanlovi o‘zgargan. «Tahlil va manba bog‘lanishini tasdiqlash» tugmasini bosing.');
    case 'PACKAGE_SHEET_ROLE_REQUIRED': return t('«{varaq}» varag‘ining turi tanlanmagan. «Rol» ustunida LRV, RES yoki «E’tiborsiz»ni tanlang.', { varaq: nom });
    case 'PACKAGE_LRV_REQUIRED': return t('Ish va hajmlar varag‘i tanlanmagan. Kamida bitta varaqni LRV deb belgilang.');
    case 'PACKAGE_RES_TARGET_REQUIRED': case 'PACKAGE_RES_TARGET_INVALID': case 'PACKAGE_INTERNAL_RES_TARGET_MISMATCH':
      return t('«{varaq}» narx varag‘i qaysi LRV ga tegishli ekani belgilanmagan. «RES qaysi LRVga» ustunida belgilang.', { varaq: nom });
    default: return t('Paket tarkibida xato bor. Varaqlarni olib tashlab, fayllarni qaytadan tanlang.');
  }
}
