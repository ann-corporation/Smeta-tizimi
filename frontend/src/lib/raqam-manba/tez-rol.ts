/**
 * ROL BO'YICHA BEPUL SAVOLLAR va «Keyingi qadam» (egasi 27.12: AI/avtomatika har tomonda, javob mehnatsiz va xatosiz).
 * LLMsiz va tokensiz. Har niyat ekran o'qiydigan AYNAN o'sha shlyuzdan (`Oqi`) o'qiydi — ruxsat va kompaniya doirasini
 * o'sha shlyuz va RPC tekshiradi. Javob: bitta jumla + dalil sahifasi. Noma'lum son o'ylab topilmaydi.
 * Pulda qo'shish faqat hisob-yadro orqali. Platforma tannarxi/ustamasi bu yerda hech qayerdan o'qilmaydi.
 */
import { hajmMatni, pulMatni } from '../format-yagona';
import { yigindi2 } from '../hisob-yadro/yaxlit';
import { sinovNavbati } from '../laboratoriya/sinov-navbat';
import { diqqatYoli } from '../rahbar-panel/markaz';
import { tolovHolati } from '../subpudratchi/hisob';
import { qarz, qarzQismi } from './index';
import { ishHaqiQarzi, menQarzman, pulQoldigi, soliqQarzi, yetkazuvchiQarzi } from './tort-raqam';
import type { Tarjima, TezManba } from './tez-savol-yadro';

export const ROL_TURLAR = ['zayavka', 'narx', 'kirimBugun', 'muddat', 'f2akt', 'narxsiz', 'davomat', 'tort', 'xavf',
  'tasdiq', 'qabulTolov', 'predpisaniya', 'rfi', 'namuna', 'jonatish', 'yetTolov', 'subTaklif', 'subQarz', 'reys', 'shartnoma', 'pudratchiQarz'] as const;
export type RolTur = typeof ROL_TURLAR[number];
export type RolNiyat = { tur: RolTur; material?: string };

/** Bitta o'qish so'rovi: qaysi shlyuz va nima. GET shlyuzlarida `query`, qolganlarida `tana`. */
export type Sorov =
  | { api: 'sb' | 'sb-yoz' | 'ombor-buyruq' | 'yuk-tashish'; tana: Record<string, unknown> }
  | { api: 'tomon' | 'loyihachi' | 'laboratoriya'; query: Record<string, string> };
export type Oqi = (s: Sorov) => Promise<Record<string, unknown> | null>;

/* ───────────── Tanish ─────────────
 * Qat'iy moslik: savoldagi HAR so'z yo yordamchi so'z, yo shu niyat lug'atida bo'lishi shart. Notanish so'z (obyekt nomi,
 * boshqa oy, buyruq fe'li) qolsa — tanilmaydi va mavjud oqim o'zgarmaydi. */
const tekis = (s: string) => s.toLowerCase().replace(/[‘’ʻʼ`´']/g, '').replace(/(^|\s)[fф][\s-]?2(?![0-9])/g, '$1f2');
const sozlar = (s: string) => s.split(/[^\p{L}\p{N}‘’ʻʼ`'-]+/u).filter(Boolean);
const w = (re: string) => new RegExp(`^(?:${re})$`, 'u');

const YORDAMCHI = w('va|ва|bilan|bor|bormi|борми|yoq|йўқ|emas|hozir|hozirda|ҳозир|bugun|bugungi|бугун|jami|umumiy|жами|biz|bizda|bizga|bizning|бизда|бизга|бизнинг|men|menda|menga|mening|менга|менда|менинг|kompaniyada|kompaniya|qancha|қанча|necha|nechta|нечта|soni|сони|qaysi|қайси|nima|нима|kim|ким|qanday|қандай|qanaqa|korsat|korsating|kursat|кўрсат|ayt|ayting|ber|bering|iltimos|royxat|royxati|рўйхат|ta|та|bu|shu|бу|шу|the|a|an|is|are|do|does|we|i|have|has|there|our|my|me|us|to|of|in|on|for|by|with|today|now|how|many|much|what|which|who|show|list|tell|please|any|all|and|this|am|boyicha|бўйича|сколько|какие|какой|какая|кто|что|у|нас|меня|мне|нам|мы|я|в|на|по|за|с|и|а|не|ли|есть|сегодня|сейчас|всего|покажи|список|перечисли|пожалуйста|наши|наш|мои|мой|все');

/** Har niyat: `shart` guruhlarining HAR biriga kamida bitta so'z mos kelishi kerak; `lugat` — qo'shimcha ruxsat etilgan so'zlar. */
type Andoza = { tur: RolTur; shart: RegExp[]; lugat?: RegExp };

const ZAYAVKA = w('zayavka\\p{L}*|заяв\\p{L}*|sorov|sorovlar\\p{L}*|сўров\\p{L}*|requests?|talabnoma\\p{L}*');
const MATERIAL = w('material\\p{L}*|материал\\p{L}*|materials');
const YETMAYDI = w('yetishmayapti|yetishmaydi|yetishmaydigan|yetmayapti|yetmaydi|kelmagan|kelmadi|етишмаяпти|келмаган|недостающ\\p{L}*|хватает|пришли|пришел|пришло|missing|short|shortage');
const OCHIQ = w('ochiq|очиқ|открыт\\p{L}*|open|muddati|муддати|otgan|ўтган|kechikkan|кечиккан|просроч\\p{L}*|overdue|kutilayotgan|kutayotgan');
const PUL_TOLOV = w('tolov\\p{L}*|tolash|tolanadigan|tolashim|tolashimiz|тўлов\\p{L}*|тўлаш|платеж\\p{L}*|платит\\p{L}*|заплатить|оплат\\p{L}*|payments?|pay|payable');
const DAVR = w('7|kun|kunda|kunlik|hafta|haftada|shu|ichida|keyingi|muddat\\p{L}*|кун\\p{L}*|ҳафта\\p{L}*|дн\\p{L}*|недел\\p{L}*|срок\\p{L}*|week|weeks|days|due|within|next|этой|ближайшие');
const AKT = w('f2|akt\\p{L}*|акт\\p{L}*|acts?');
const TAYYORLIK = w('tayyor|тайёр|tasdiqlangan|tasdiqlanmagan|тасдиқланмаган|тасдиқланган|готов\\p{L}*|неготов\\p{L}*|утвержден\\p{L}*|утверждён\\p{L}*|неутвержден\\p{L}*|ready|approved|unapproved|pending');
const OY = w('oy|oyda|oyning|oydagi|ой|ойда|month|months|this|этот|этом|месяц\\p{L}*');
const SMETA = w('smeta\\p{L}*|смет\\p{L}*|estimates?|resurs\\p{L}*|ресурс\\p{L}*|resources?|qator\\p{L}*|қатор\\p{L}*|строк\\p{L}*|позиц\\p{L}*|lines?|rows?|items?');
const ODAM = w('xodim\\p{L}*|odam\\p{L}*|ishchi\\p{L}*|ходим\\p{L}*|одам\\p{L}*|ишчи\\p{L}*|людей|люди|сотрудник\\p{L}*|рабоч\\p{L}*|people|staff|employees?|workers?|kim|ким|кто|who');
const KELDI = w('keldi|kelmadi|kelmagan|kelgan|ishda|ishga|chiqqan|chiqmagan|келди|келмади|ишда|пришел|пришли|вышел|вышли|отсутству\\p{L}*|работе|явил\\p{L}*|absent|present|work|at');
const TASDIQ = w('tasdiq\\p{L}*|тасдиқ\\p{L}*|imzo\\p{L}*|имзо\\p{L}*|согласован\\p{L}*|утвержден\\p{L}*|утверждён\\p{L}*|подпис\\p{L}*|approval|approve|signature|sign');
const KUTYAPTI = w('kutayotgan|kutyapti|kutmoqda|kutilmoqda|kutayapti|кутяпти|кутмоқда|ждет|ждёт|ждут|ожида\\p{L}*|waiting|awaiting|pending');
const BUYURTMA = w('buyurtma\\p{L}*|буюртма\\p{L}*|заказ\\p{L}*|orders?');
const TOLANMAGAN = w('tolanmagan|тўланмаган|неоплаченн\\p{L}*|оплачен\\p{L}*|unpaid|paid');
const TAKLIF = w('taklif\\p{L}*|таклиф\\p{L}*|предложен\\p{L}*|offers?');
const SUB = w('subpudrat\\p{L}*|субпудрат\\p{L}*|субподряд\\p{L}*|subcontract\\p{L}*');

const PUDRATCHI = w('pudratchi\\p{L}*|пудратчи\\p{L}*|подрядчик\\p{L}*|contractors?');
const QARZ_SOZ = w('qarz\\p{L}*|қарз\\p{L}*|долг\\p{L}*|должн\\p{L}*|должен|owe|owed|debt');

const ANDOZALAR: Andoza[] = [
  { tur: 'shartnoma', shart: [w('shartnoma\\p{L}*|шартнома\\p{L}*|договор\\p{L}*|contracts?')], lugat: w('raqam\\p{L}*|номер\\p{L}*|number|faol|активн\\p{L}*|active|qanaqa') },
  { tur: 'zayavka', shart: [ZAYAVKA], lugat: w(`${OCHIQ.source.slice(4, -2)}|${MATERIAL.source.slice(4, -2)}|${YETMAYDI.source.slice(4, -2)}`) },
  { tur: 'zayavka', shart: [MATERIAL, YETMAYDI], lugat: OCHIQ },
  { tur: 'muddat', shart: [PUL_TOLOV, DAVR], lugat: w('kerak|керак|нужно|надо|need|must') },
  { tur: 'f2akt', shart: [AKT, TAYYORLIK], lugat: OY },
  { tur: 'narxsiz', shart: [w('narxsiz|нархсиз|unpriced|расценен\\p{L}*|нерасцененн\\p{L}*')], lugat: SMETA },
  { tur: 'narxsiz', shart: [w('narx\\p{L}*|нарх\\p{L}*|цен\\p{L}*|price\\p{L}*'), w('yoq|йўқ|qoyilmagan|kiritilmagan|yozilmagan|без|without|no')], lugat: SMETA },
  { tur: 'davomat', shart: [w('davomat\\p{L}*|tabel\\p{L}*|табел\\p{L}*|явк\\p{L}*|attendance|headcount')], lugat: w(`${ODAM.source.slice(4, -2)}|${KELDI.source.slice(4, -2)}|bosh|boshliq|бўш|пропуск\\p{L}*|gaps?`) },
  { tur: 'davomat', shart: [ODAM, KELDI] },
  { tur: 'tort', shart: [w('4|tort|тўрт|четыре|four'), w('raqam\\p{L}*|рақам\\p{L}*|цифр\\p{L}*|числ\\p{L}*|numbers?')] },
  { tur: 'xavf', shart: [w('xavf\\p{L}*|risk\\p{L}*|хавф\\p{L}*|риск\\p{L}*')], lugat: w('asosiy|eng|katta|главн\\p{L}*|top|main|biggest') },
  { tur: 'tasdiq', shart: [TASDIQ, KUTYAPTI], lugat: w('mendan|mening|tasdiqimni|нима|hujjat\\p{L}*|документ\\p{L}*|documents?|моего|моей') },
  { tur: 'qabulTolov', shart: [w('qabul|қабул|принят\\p{L}*|accepted'), w('tolangan|tolandi|tolov|тўланган|оплачен\\p{L}*|оплата|paid')], lugat: w('qilingan|qilindi|qanchasi|va') },
  { tur: 'predpisaniya', shart: [w('predpisani\\p{L}*|предписани\\p{L}*|prescriptions?')], lugat: OCHIQ },
  { tur: 'rfi', shart: [w('rfi')], lugat: w('javobsiz|ochiq|без|ответа|unanswered|open') },
  { tur: 'rfi', shart: [w('savol\\p{L}*|савол\\p{L}*|вопрос\\p{L}*|questions?'), w('javobsiz|жавобсиз|ответа|неотвеченн\\p{L}*|unanswered')], lugat: w('berilmagan|без|javob|loyiha\\p{L}*') },
  { tur: 'rfi', shart: [w('reviziya\\p{L}*|revizya\\p{L}*|ревизи\\p{L}*|revisions?'), w(`${TASDIQ.source.slice(4, -2)}|${KUTYAPTI.source.slice(4, -2)}`)] },
  { tur: 'namuna', shart: [w('namuna\\p{L}*|намуна\\p{L}*|образц\\p{L}*|образец|samples?|cubes?|kub\\p{L}*|кубик\\p{L}*'), DAVR], lugat: w('sina\\p{L}*|sinov\\p{L}*|синов\\p{L}*|испытани\\p{L}*|испытать|test\\p{L}*') },
  { tur: 'jonatish', shart: [BUYURTMA, w('jonatish|jonatiladigan|yuborish|yuboriladigan|жўнатиш|отгрузить|отгрузк\\p{L}*|отправить|ship|shipping')], lugat: w('kerak|керак|нужно|надо|need') },
  { tur: 'yetTolov', shart: [BUYURTMA, TOLANMAGAN] },
  { tur: 'subTaklif', shart: [TAKLIF, KUTYAPTI], lugat: w(`subpudrat\\p{L}*|субпудрат\\p{L}*|субподряд\\p{L}*|subcontract\\p{L}*|javob\\p{L}*|жавоб\\p{L}*|ответ\\p{L}*`) },
  { tur: 'subTaklif', shart: [TAKLIF, SUB], lugat: w('yangi|новые|new|kelgan') },
  { tur: 'subQarz', shart: [SUB, w('qarz\\p{L}*|қарз\\p{L}*|долг\\p{L}*|должн\\p{L}*|owed|owe|debt')] },
  { tur: 'reys', shart: [w('reys\\p{L}*|рейс\\p{L}*|trips?')], lugat: w('faol|активн\\p{L}*|active|yolda|йўлда|пути') },
];

const SAVOL_SOZ = w('qancha|қанча|necha|nechta|нечта|qaysi|қайси|kim|ким|nima|нима|bormi|борми|korsat|korsating|kursat|кўрсат|royxat|royxati|сколько|какие|какой|какая|кто|что|покажи|список|how|what|which|who|show|list');
const NARX_SOZ = w('narx\\p{L}*|нарх\\p{L}*|цен\\p{L}*|price');
const OXIRGI = w('oxirgi|охирги|последн\\p{L}*|last');
const KIRIM_BUGUN = w('bugun|bugungi|бугун|сегодня|today|todays');
const KIRIM = w('kirim\\p{L}*|keldi|kelgan|келди|келган|приход\\p{L}*|поступ\\p{L}*|пришло|привезли|arrived|arrivals?|received|incoming|deliveries|delivery');
const OMBOR_SOZ = w('ombor\\p{L}*|омбор\\p{L}*|склад\\p{L}*|warehouse|stock|mol|material\\p{L}*|материал\\p{L}*');

export function rolTani(savol: string): RolNiyat | null {
  if (savol.length > 90) return null;
  const asl = sozlar(savol);
  const xom = sozlar(tekis(savol));
  /* «-mi» — savol yuklamasi: «tayyormi», «keldimi». */
  const s = xom.map((x) => x.replace(/(?<=\p{L}{3})mi$/u, ''));
  if (!s.length || s.length > 10) return null;
  /* Savol bo'lishi shart: «zayavka ber» kabi gap javob oqimini o'g'irlamaydi. */
  if (!(/\?\s*$/.test(savol) || xom.some((x, i) => x !== s[i] || SAVOL_SOZ.test(x)))) return null;
  const bor = (re: RegExp) => s.some((x) => re.test(x));
  const faqat = (...re: RegExp[]) => s.every((x) => YORDAMCHI.test(x) || re.some((r) => r.test(x)));

  if (bor(NARX_SOZ) && bor(OXIRGI)) {
    const qolgan = asl.filter((x) => { const n = tekis(x); return !(YORDAMCHI.test(n) || NARX_SOZ.test(n) || OXIRGI.test(n)); });
    if (!qolgan.length || qolgan.length > 4) return null;
    /* Kelishik qo'shimchasi qidiruvga xalaqit beradi: «sementning», «цемента». */
    const material = qolgan.map((x) => (x.length > 5 ? x.replace(/(dan|ning)$/i, '') : x)).map((x) => (/^[а-яё]{5,}$/i.test(x) ? x.replace(/[аяыиу]$/i, '') : x)).join(' ');
    return { tur: 'narx', material };
  }
  if (bor(KIRIM_BUGUN) && bor(KIRIM) && !bor(ODAM) && faqat(KIRIM_BUGUN, KIRIM, OMBOR_SOZ)) return { tur: 'kirimBugun' };
  /* «pudratchiga qancha qarzim bor» — buyurtmachi savoli; «pudratchi menga …» bunga kirmaydi. */
  if (bor(PUDRATCHI) && bor(QARZ_SOZ) && !bor(w('menga|bizga|нам|мне')) && faqat(PUDRATCHI, QARZ_SOZ)) return { tur: 'pudratchiQarz' };
  const a = ANDOZALAR.find((x) => x.shart.every(bor) && faqat(...x.shart, ...(x.lugat ? [x.lugat] : [])));
  return a ? { tur: a.tur } : null;
}

/* ───────────── O'qish ─────────────  */
type Qator = Record<string, unknown>;
const obyektmi = (x: unknown): x is Qator => !!x && typeof x === 'object' && !Array.isArray(x);
const son = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
class Bilmadi extends Error {}

export type RolKontekst = { kompaniyaId: number; bugun: string };
export type RolNatija = {
  /** Bitta jumla. */
  gap: string;
  /** Qanday hisoblangan (ekran manbasi). */
  qanday: string;
  /** Harakat kerakmi — «Keyingi qadam» faqat shunda ko'rsatiladi. */
  kerak: boolean;
  yol: string; yolNom: string;
};

/** Shlyuz javobini tekshirib ochadi: ok emas yoki shakl buzuq — son chiqmaydi. */
async function och(oqi: Oqi, t: Tarjima, s: Sorov): Promise<Qator> {
  const j = await oqi(s);
  const xato = (x: Qator | null) => new Bilmadi(String(x?.error || x?.xabar || x?.code || t('Server javobini o‘qib bo‘lmadi.')));
  if (!j || j.ok !== true) throw xato(j);
  const n = obyektmi(j.natija) ? j.natija : j;
  if (n.ok === false) throw xato(n);
  return n;
}
/** Kutilgan massiv bo'lmasa — xato (qoida 16: `{ok:true}` javobi son emas). */
function massiv(n: Qator, kalit: string, t: Tarjima): Qator[] {
  const a = n[kalit];
  if (!Array.isArray(a)) throw new Bilmadi(t('Server javobini o‘qib bo‘lmadi.'));
  return a.filter(obyektmi);
}
function obyekt(n: Qator, kalit: string, t: Tarjima): Qator {
  const a = n[kalit];
  if (!obyektmi(a)) throw new Bilmadi(t('Server javobini o‘qib bo‘lmadi.'));
  return a;
}
function butun(n: Qator, kalit: string, t: Tarjima): number {
  const v = son(n[kalit]);
  if (v == null) throw new Bilmadi(t('Server javobini o‘qib bo‘lmadi.'));
  return v;
}
const pul = (v: number) => `**${pulMatni(v)}**`;
const d = (v: number | string) => `**${v}**`;

const OCHIQ_HOLAT = new Set(['submitted', 'approved', 'procurement', 'ordered', 'partially_delivered']);
const JONATILADI = new Set(['qabul_qilindi', 'bajarilmoqda', 'tayyor']);

/* ── Ulashilgan (tomon-grant) ko'rinish: ekranlar ko'rsatadigan AYNAN o'sha RPC. ── */
/** Boshqa kompaniyadan ulashilgan obyektlar (id → nom). O'qib bo'lmasa — null (0 emas). */
export async function ulashilganObyektlar(oqi: Oqi, kompaniyaId: number): Promise<Map<number, string> | null> {
  try {
    const j = await oqi({ api: 'tomon', query: { bolim: 'obyektlar', kompaniya_id: String(kompaniyaId) } });
    if (!j || j.ok !== true || !Array.isArray(j.natija)) return null;
    return new Map(j.natija.filter(obyektmi).filter((o) => son(o.obyekt_id) != null).map((o) => [Number(o.obyekt_id), String(o.obyekt_nom ?? '')]));
  } catch { return null; }
}
/** O'z obyekti yo'q, lekin ulashilgani bor (yoki o'qib bo'lmadi): faqat o'z ma'lumotidan chiqqan son yolg'on bo'ladi. */
export async function faqatUlashilgan(manba: TezManba, kompaniyaId: number): Promise<boolean> {
  try {
    const oz = await manba.obyektlar(kompaniyaId);
    if (!oz.ok || oz.jami > 0) return false;
  } catch { return false; }
  const u = await ulashilganObyektlar(manba.oqi, kompaniyaId);
  return u == null || u.size > 0;
}
export const javobBeraOlmayman = (t: Tarjima) => t('Bu savolga hali javob bera olmayman: obyektlar sizga boshqa kompaniyadan ulashilgan, bu hisob ularni qamramaydi.');
/** Faqat kompaniyaning O'Z obyektlaridan hisoblanadigan niyatlar. */
const OZ_OBYEKTLI: ReadonlySet<RolTur> = new Set(['narxsiz', 'f2akt', 'xavf', 'tort']);

/** Ulashilgan obyektlar qatorlari: bitta shartnoma bir marta. */
async function ulashilganShartnomalar({ k, oqi, t }: Kirish) {
  const n = await och(oqi, t, { api: 'tomon', query: { bolim: 'bugun', kompaniya_id: String(k.kompaniyaId) } });
  const yagona = new Map(massiv(n, 'obyektlar', t).filter((o) => o.shartnoma_id != null).map((o) => [o.shartnoma_id, o]));
  if (!yagona.size) throw new Bilmadi(t('Sizga ulashilgan shartnoma topilmadi — bu savolga hali javob bera olmayman.'));
  return [...yagona.values()];
}

type Kirish = { n: RolNiyat; k: RolKontekst; oqi: Oqi; manba: TezManba; t: Tarjima };
type Hisoblagich = (x: Kirish) => Promise<RolNatija>;

/** Ombor o'qishlari: faqat shu kompaniyaning ruxsat berilgan omborlari (ko'pi bilan 10 ta). */
async function omborlar({ k, oqi, t }: Kirish) {
  const kon = await och(oqi, t, { api: 'ombor-buyruq', tana: { amal: 'kontekst' } });
  const hammasi = massiv(kon, 'omborlar', t).filter((o) => o.kompaniya_id === k.kompaniyaId);
  if (!hammasi.length) throw new Bilmadi(t('Bu kompaniyada sizga ochiq ombor yo‘q.'));
  return { royxat: hammasi.slice(0, 10), kop: hammasi.length > 10 };
}
const hisobot = (x: Kirish, sklad: unknown, filtr: Record<string, string>, limit: number) =>
  och(x.oqi, x.t, { api: 'ombor-buyruq', tana: { amal: 'hisobot', kompaniya_id: x.k.kompaniyaId, sklad_id: sklad, filtr, limit, offset: 0 } });

async function buxOqish({ k, manba, t }: Kirish) {
  const [osv, kon] = await Promise.all([manba.buxOsvOl(k.kompaniyaId, { dan: '2000-01-01', gacha: k.bugun }), manba.buxKontragentOl(k.kompaniyaId, { dan: `${k.bugun.slice(0, 7)}-01`, gacha: k.bugun })]);
  if (!osv.ok) throw new Bilmadi(osv.error);
  if (!kon.ok) throw new Bilmadi(kon.error);
  if (!Array.isArray(osv.natija?.qatorlar) || !Array.isArray(kon.natija?.qatorlar)) throw new Bilmadi(t('Buxgalteriyani o‘qib bo‘lmadi yoki ruxsat yo‘q.'));
  return { osv: osv.natija.qatorlar, kon: kon.natija.qatorlar };
}

const H: Record<RolTur, Hisoblagich> = {
  shartnoma: async (x) => {
    const { t } = x;
    const q = await ulashilganShartnomalar(x);
    const raqam = q.map((o) => `${o.shartnoma_raqam ?? '—'} (${String(o.obyekt_nom ?? '')})`).slice(0, 5).join(', ');
    return {
      gap: t('Sizga ulashilgan shartnomalar: {n} ta — {r}.', { n: d(q.length), r: raqam }),
      qanday: t('Boshqa kompaniya sizga ochgan obyektlarning faol shartnomalari. O‘z shartnomalaringiz «Shartnomalar» sahifasida.'), kerak: false, yol: '/admin/zakazchik', yolNom: t('Buyurtmachi kabineti'),
    };
  },
  pudratchiQarz: async (x) => {
    const { t } = x;
    const q = await ulashilganShartnomalar(x);
    const summa = (v: unknown) => (obyektmi(v) ? son(v.summa) : null);
    const qarzlar = q.map((o) => son(o.qarz));
    const malum = qarzlar.filter((v) => v != null).length;
    const tolangan = q.map((o) => summa(o.tolangan));
    const raqam = q.map((o) => String(o.shartnoma_raqam ?? '—')).slice(0, 5).join(', ');
    let gap: string;
    if (malum) {
      const jami = yigindi2(qarzlar);
      gap = jami >= 0
        ? t('Sizga ulashilgan shartnomalar ({r}) bo‘yicha pudratchiga qarz (F-3 minus to‘lov, QQS bilan): {s}.', { r: raqam, s: pul(jami) })
        : t('Sizga ulashilgan shartnomalar ({r}) bo‘yicha to‘lov F-3 dan ortiq (avans): {s}.', { r: raqam, s: pul(-jami) });
      if (malum < q.length) gap += ` ${t('Ba’zi obyektlarda ma’lumot yo‘q — ular yig‘indiga kirmagan.')}`;
    } else {
      const b = tolangan.some((v) => v != null) ? pul(yigindi2(tolangan)) : t('noma’lum');
      gap = t('Qarz hali hisoblanmagan (F-3 yo‘q yoki ko‘rishga ruxsat yo‘q). Shartnoma {r} bo‘yicha to‘langan: {b}.', { r: raqam, b });
    }
    return { gap, qanday: t('Buyurtmachi kabinetidagi F-3 va to‘lovlar (QQS bilan).'), kerak: false, yol: '/admin/zakazchik', yolNom: t('Buyurtmachi kabineti') };
  },
  zayavka: async ({ k, oqi, t }) => {
    const j = await och(oqi, t, { api: 'sb', tana: { jadval: 't2_zayavka_royxat', filtr: `kompaniya_id=eq.${k.kompaniyaId}`, ustunlar: 'id,status,required_date', limit: 5000 } });
    const q = massiv(j, 'qatorlar', t);
    if (j.toliq === false) throw new Bilmadi(t('Zayavkalar ro‘yxati to‘liq o‘qilmadi.'));
    const ochiq = q.filter((z) => OCHIQ_HOLAT.has(String(z.status)));
    const kech = ochiq.filter((z) => typeof z.required_date === 'string' && z.required_date.slice(0, 10) < k.bugun).length;
    const sanasiz = ochiq.filter((z) => !z.required_date).length;
    return {
      gap: t('Yetkazilmagan material so‘rovlari: {n} ta, muddati o‘tgani: {m} ta.', { n: d(ochiq.length), m: d(kech) })
        + (sanasiz ? ` ${t('Muddati yozilmagani: {n} ta.', { n: sanasiz })}` : ''),
      qanday: t('Yuborilgan va hali to‘liq yetkazilmagan zayavkalar; muddat — kerakli sana.'), kerak: ochiq.length > 0, yol: '/admin/xarid', yolNom: t('Xarid'),
    };
  },
  narx: async (x) => {
    const { t, n } = x;
    const { royxat } = await omborlar(x);
    let top: Qator | null = null;
    let narxsiz = 0;
    for (const o of royxat) {
      const r = await hisobot(x, o.id, { davr: 'hammasi', qidir: n.material ?? '', operatsiya: 'prixod' }, 100);
      /* Server sanasi bo'yicha yangidan eskiga: birinchi narxli qator — shu ombordagi eng so'nggi narx. */
      const q = massiv(r, 'qatorlar', t);
      const b = q.find((h) => son(h.narx) != null);
      narxsiz += b ? 0 : q.length;
      if (b && (!top || String(b.sana) > String(top.sana))) top = b;
    }
    const yol = '/admin/logistika';
    const qanday = t('Ombor kirim yozuvlaridagi eng so‘nggi narxli qator, QQS siz.');
    if (!top) {
      return { gap: narxsiz ? t('«{m}» kirimi bor, lekin narxi yozilmagan.', { m: n.material ?? '' }) : t('«{m}» bo‘yicha narxli kirim topilmadi.', { m: n.material ?? '' }), qanday, kerak: false, yol, yolNom: t('Ombor') };
    }
    const kimdan = top.kontragent ? `, ${String(top.kontragent)}` : '';
    return { gap: `${t('Oxirgi narx')}: ${pul(Number(top.narx))} / ${String(top.birligi)} — ${String(top.nomi)} (${String(top.sana).slice(0, 10)}${kimdan}).`, qanday, kerak: false, yol, yolNom: t('Ombor') };
  },
  kirimBugun: async (x) => {
    const { t } = x;
    const { royxat, kop } = await omborlar(x);
    let jami = 0;
    const nomlar: string[] = [];
    for (const o of royxat) {
      const r = await hisobot(x, o.id, { davr: 'bugun', operatsiya: 'prixod' }, 3);
      jami += butun(obyekt(r, 'jami', t), 'kirim_soni', t);
      for (const q of massiv(r, 'qatorlar', t)) if (nomlar.length < 3) nomlar.push(`${String(q.nomi)} ${hajmMatni(son(q.obyomi))} ${String(q.birligi)}`);
    }
    const gap = jami ? `${t('Bugun omborga kirim: {n} ta yozuv', { n: d(jami) })} — ${nomlar.join('; ')}${jami > nomlar.length ? '…' : ''}.` : t('Bugun omborga hali kirim yozilmagan.');
    return { gap: kop ? `${gap} ${t('Faqat birinchi 10 ombor ko‘rildi.')}` : gap, qanday: t('Ombor kirim yozuvlari, bugungi sana.'), kerak: false, yol: '/admin/logistika', yolNom: t('Ombor') };
  },
  muddat: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'sb', tana: { soro: 'bux_tolov_muddat_v1', kompaniya_id: k.kompaniyaId, gacha: k.bugun } });
    const royxat = massiv(n, 'royxat', t);
    const hafta = royxat.filter((r) => r.hafta === true).length;
    const muddatsiz = butun(n, 'muddatsiz_soni', t);
    const summa = son(n.hafta_summa);
    const yol = '/admin/buxgalteriya?tab=hisobkitob';
    const qanday = t('Yetkazuvchi va pudratchilarga (6010) ochiq qarz hujjatlari va ularning to‘lov muddati.');
    const sanasiz = muddatsiz ? ` ${t('Muddati kiritilmagan hujjat: {n} ta.', { n: muddatsiz })}` : '';
    const gap = hafta && summa != null
      ? t('7 kun ichida (o‘tib ketgani bilan) to‘lash kerak: {s}, {n} ta hujjat.', { s: pul(summa), n: hafta })
      : t('7 kun ichida to‘lanadigan muddatli hujjat yo‘q.');
    return { gap: gap + sanasiz, qanday, kerak: hafta > 0 || muddatsiz > 0, yol, yolNom: t('Hisob-kitob') };
  },
  f2akt: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'sb', tana: { soro: 'akt_reestr_kompaniya_v1', kompaniya_id: k.kompaniyaId, tur: 'f2' } });
    const oy = k.bugun.slice(0, 7);
    const q = massiv(n, 'qatorlar', t).filter((a) => String(a.oy).slice(0, 7) === oy && a.holat !== 'bekor');
    const tayyor = q.filter((a) => a.holat === 'tasdiqlangan').length;
    return {
      gap: q.length ? t('Shu oyning F-2 aktlari: tasdiqlangani {a} ta, tasdiqlanmagani {b} ta.', { a: d(tayyor), b: d(q.length - tayyor) }) : t('Shu oyda F-2 akti hali yo‘q.'),
      qanday: t('F-2 reestri, joriy oy; bekor qilinganlar hisobga kirmaydi.'), kerak: q.length - tayyor > 0, yol: '/admin/f2-reestr', yolNom: t('F-2 reestri'),
    };
  },
  narxsiz: async ({ k, oqi, t }) => {
    const j = await och(oqi, t, { api: 'sb', tana: { jadval: 't2_obyekt_jami', filtr: `kompaniya_id=eq.${k.kompaniyaId}`, ustunlar: 'id,nom,narxsiz', limit: 5000 } });
    const q = massiv(j, 'qatorlar', t);
    if (j.toliq === false || q.some((o) => son(o.narxsiz) == null)) throw new Bilmadi(t('Obyektlar ro‘yxatini o‘qib bo‘lmadi.'));
    const bor = q.filter((o) => Number(o.narxsiz) > 0);
    const jami = bor.reduce((s, o) => s + Number(o.narxsiz), 0);
    return {
      gap: jami ? t('Narxi yo‘q resurslar: {n} ta, {m} ta obyektda.', { n: d(jami), m: d(bor.length) }) : t('Smetalarda narxsiz resurs yo‘q.'),
      qanday: t('Har obyektning faol smetasidagi narxi yozilmagan resurslar.'), kerak: jami > 0, yol: diqqatYoli({ kod: 'narxsiz', obyekt_id: null, nom: null, summa_tasir: null, soni: jami }), yolNom: t('Narxlash'),
    };
  },
  davomat: async ({ k, oqi, t }) => {
    const oy = k.bugun.slice(0, 7), kun = Number(k.bugun.slice(8, 10));
    const [x, o] = await Promise.all([
      och(oqi, t, { api: 'sb', tana: { soro: 'hr_xodimlar_v1', kompaniya_id: k.kompaniyaId } }),
      och(oqi, t, { api: 'sb', tana: { soro: 'hr_oy_v1', kompaniya_id: k.kompaniyaId, oy } }),
    ]);
    const xodim = massiv(x, 'xodimlar', t).filter((e) => e.hr_bor === true);
    const tabel = new Map(massiv(o, 'tabel', t).map((q) => [q.kadr_id, obyektmi(q.kunlar) ? q.kunlar : {}]));
    const kalendar = massiv(o, 'kunlar', t).find((q) => String(q.sana).slice(0, 10) === k.bugun);
    const yol = '/admin/hr';
    const qanday = t('Kadrlar bo‘limidagi tabel, bugungi kun.');
    if (!xodim.length) return { gap: t('Kadrlar bo‘limida xodim kartasi yo‘q.'), qanday, kerak: false, yol, yolNom: t('Kadrlar') };
    let keldi = 0, yoq = 0, bosh = 0;
    for (const e of xodim) {
      const m = tabel.get(e.kadr_id)?.[String(kun)];
      if (m === 'K') keldi += 1;
      else if (m) yoq += 1;
      /* Bo'sh katak faqat xodim grafigida ish kuni bo'lsa kamchilik. */
      else if (kalendar && (e.grafik === 6 ? kalendar.tur6 : kalendar.tur5) === 'ish') bosh += 1;
    }
    return {
      gap: t('Bugun kelgan: {a}, kelmagan yoki ta’tilda: {b}, tabelda belgilanmagan: {c} (jami {n} xodim).', { a: d(keldi), b: d(yoq), c: d(bosh), n: xodim.length }),
      qanday, kerak: bosh > 0, yol, yolNom: t('Kadrlar'),
    };
  },
  tort: async (x) => {
    const { k, manba, t } = x;
    const [{ osv, kon }, panel, oyPanel] = await Promise.all([
      buxOqish(x), manba.rahbarPanelOl({ kompaniyaId: k.kompaniyaId }), manba.rahbarPanelOl({ kompaniyaId: k.kompaniyaId, davrDan: `${k.bugun.slice(0, 7)}-01`, davrGacha: k.bugun }),
    ]);
    if (!panel.ok) throw new Bilmadi(panel.error);
    if (!oyPanel.ok) throw new Bilmadi(oyPanel.error);
    const noma = t('noma’lum');
    const m = (v: number | null | undefined) => (v == null ? noma : pul(v));
    const kassa = pulQoldigi(osv);
    const menga = panel.natija.kartalar?.debitor ? qarzQismi(qarz(panel.natija).qiymat) : null;
    const qarzim = menQarzman(yetkazuvchiQarzi(kon).jami, ishHaqiQarzi(osv), soliqQarzi(osv).jami);
    return {
      gap: t('Pul: {a} · menga qarz: {b} · men qarzman: {c} · shu oy F-2: {d}.', { a: m(kassa), b: m(menga), c: m(qarzim), d: m(oyPanel.natija.kartalar?.bajarildi?.davr?.qqs_bilan) }),
      qanday: t('Kassa va bank, buyurtmachi qarzi, o‘z qarzim va joriy oyning tasdiqlangan F-2 (QQS bilan).'), kerak: false, yol: '/admin/dashboard', yolNom: t('Rahbar paneli'),
    };
  },
  xavf: async ({ k, manba, t }) => {
    const r = await manba.rahbarPanelOl({ kompaniyaId: k.kompaniyaId });
    if (!r.ok) throw new Bilmadi(r.error);
    if (!Array.isArray(r.natija.diqqat)) throw new Bilmadi(t('Rahbar paneli manbasini o‘qib bo‘lmadi.'));
    const nom: Record<string, string> = {
      fakt_topshirilmagan: t('Bajarilgan, lekin F2 topshirilmagan'), f2_faktdan_oshgan: t('F2 faktdan oshgan'), smetadan_oshgan: t('Hajm smetadan oshgan'),
      f3_chiqarilmagan: t('F-3 chiqarilmagan'), shartnoma_limit: t('Shartnoma limiti'), tolov_kechikkan: t('To‘lov kechikkan'), reestr_farq: t('Reestr bilan farq'),
      narxsiz: t('Narxsiz qatorlar'), sklad_manfiy: t('Omborda manfiy qoldiq'),
    };
    const q = r.natija.diqqat;
    const top = q[0];
    const qanday = t('Rahbar panelidagi «Diqqat» ro‘yxati.');
    if (!top) return { gap: t('Rahbar panelida hozir diqqat talab qiladigan signal yo‘q.'), qanday, kerak: false, yol: '/admin/dashboard', yolNom: t('Rahbar paneli') };
    return {
      gap: `${t('Birinchi xavf')}: ${nom[top.kod] ?? top.kod}${top.nom ? ` — ${top.nom}` : ''}${q.length > 1 ? ` (${t('yana {n} ta signal', { n: q.length - 1 })})` : ''}.`,
      qanday, kerak: true, yol: diqqatYoli(top), yolNom: t('Ko‘rish'),
    };
  },
  tasdiq: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'tomon', query: { bolim: 'bugun', kompaniya_id: String(k.kompaniyaId) } });
    const kut = obyekt(n, 'kutayotgan', t);
    const hujjat = Object.values(obyekt(kut, 'taqdim', t)).reduce<number>((s, v) => s + (son(v) ?? 0), 0);
    const tolov = butun(kut, 'tolov_xabar_kutilmoqda', t);
    return {
      gap: t('Tasdiqingizni kutayotgan hujjat: {n} ta, to‘lov xabari: {m} ta.', { n: d(hujjat), m: d(tolov) }),
      qanday: t('Sizga yuborilgan va hali qaror berilmagan hujjat va to‘lov xabarlari.'), kerak: hujjat + tolov > 0, yol: '/admin/zakazchik', yolNom: t('Buyurtmachi kabineti'),
    };
  },
  qabulTolov: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'tomon', query: { bolim: 'bugun', kompaniya_id: String(k.kompaniyaId) } });
    /* Bitta shartnomadagi obyektlar bir xil shartnoma summasini qaytaradi — bir marta olinadi. */
    const yagona = new Map(massiv(n, 'obyektlar', t).map((o) => [o.shartnoma_id != null ? `s${o.shartnoma_id}` : `o${o.obyekt_id}`, o]));
    const yig = (kalit: 'f3' | 'tolangan') => {
      const v = [...yagona.values()].map((o) => (obyektmi(o[kalit]) ? son((o[kalit] as Qator).summa) : null));
      return { jami: v.some((x) => x != null) ? yigindi2(v) : null, nomalum: v.filter((x) => x == null).length };
    };
    const f3 = yig('f3'), tol = yig('tolangan');
    const noma = t('noma’lum');
    const qisman = f3.nomalum || tol.nomalum ? ` ${t('Ba’zi obyektlarda ma’lumot yo‘q — ular yig‘indiga kirmagan.')}` : '';
    return {
      gap: t('Qabul qilingan (F-3): {a}, to‘langan: {b}.', { a: f3.jami == null ? noma : pul(f3.jami), b: tol.jami == null ? noma : pul(tol.jami) }) + qisman,
      qanday: t('Buyurtmachi kabinetidagi F-3 va to‘lovlar (QQS bilan).'), kerak: false, yol: '/admin/zakazchik', yolNom: t('Buyurtmachi kabineti'),
    };
  },
  predpisaniya: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'tomon', query: { bolim: 'nazorat_uy', kompaniya_id: String(k.kompaniyaId) } });
    const j = obyekt(n, 'jami', t);
    const ochiq = butun(j, 'pred_ochiq', t), kech = butun(j, 'pred_kechikkan', t), qayta = butun(j, 'pred_qayta_tekshiruv', t);
    return {
      gap: t('Ochiq predpisaniya: {a} ta, muddati o‘tgani: {b} ta, qayta tekshiruv kutayotgani: {c} ta.', { a: d(ochiq), b: d(kech), c: d(qayta) }),
      qanday: t('Kompaniyangiz bergan predpisaniyalar.'), kerak: ochiq + qayta > 0, yol: '/admin/nazorat', yolNom: t('Texnik nazorat'),
    };
  },
  rfi: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'loyihachi', query: { bolim: 'bugun', kompaniya_id: String(k.kompaniyaId) } });
    const savol = butun(n, 'savol_menga', t), kech = butun(n, 'savol_kechikkan', t), qaror = butun(n, 'qaror_kutmoqda', t);
    return {
      gap: t('Javobsiz savol (RFI): {a} ta, muddati o‘tgani: {b} ta; tasdiq kutayotgan reviziya: {c} ta.', { a: d(savol), b: d(kech), c: d(qaror) }),
      qanday: t('Loyihachi ish joyidagi ochiq savollar va yuborilgan chizmalar.'), kerak: savol > 0, yol: '/admin/loyihachi', yolNom: t('Loyihachi'),
    };
  },
  namuna: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'laboratoriya', query: { bolim: 'ish', kompaniya_id: String(k.kompaniyaId) } });
    const q = massiv(n, 'namunalar', t).map((x) => ({
      quyish_sana: String(x.quyish_sana ?? ''), sinov7_id: son(x.sinov7_id), sinov28_id: son(x.sinov28_id), oraliq: obyektmi(x.oraliq) ? x.oraliq : null,
    }));
    const navbat = sinovNavbati(q, k.bugun);
    const soni = (h: string) => navbat.filter((x) => x.holat === h).length;
    return {
      gap: t('Sinov: kechikkani {a} ta, bugungisi {b} ta, 7 kun ichida {c} ta.', { a: d(soni('kechikkan')), b: d(soni('bugun')), c: d(soni('kelgusi')) }),
      qanday: t('Namunalar jurnalidagi 7 va 28 kunlik muddatlar.'), kerak: navbat.length > 0, yol: '/admin/laboratoriya', yolNom: t('Laboratoriya'),
    };
  },
  jonatish: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'sb-yoz', tana: { amal: 'buyurtma_royxat_v1', kompaniya_id: k.kompaniyaId, yonalish: 'menga', limit: 100 } });
    const q = massiv(n, 'qatorlar', t);
    const yubor = q.filter((b) => JONATILADI.has(String(b.holat))).length, javob = q.filter((b) => b.holat === 'yuborildi').length;
    const toliq = n.keyingi_id == null ? '' : ` ${t('Faqat oxirgi 100 ta buyurtma ko‘rildi.')}`;
    return {
      gap: t('Jo‘natilishi kerak bo‘lgan buyurtma: {a} ta, javobingizni kutayotgani: {b} ta.', { a: d(yubor), b: d(javob) }) + toliq,
      qanday: t('Sizga kelgan buyurtmalar ro‘yxati.'), kerak: yubor + javob > 0, yol: '/admin/yetkazuvchi', yolNom: t('Yetkazuvchi'),
    };
  },
  yetTolov: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'sb-yoz', tana: { amal: 'buyurtma_tolov_holati_v1', kompaniya_id: k.kompaniyaId } });
    const q = massiv(n, 'qatorlar', t);
    const ochiq = q.filter((b) => b.tolov_holati === 'tolanmagan' || b.tolov_holati === 'qisman');
    /* Qarz shartnoma darajasida: bir shartnomaning bir nechta buyurtmasi uni takror qaytaradi. */
    const qarzlar = new Map(ochiq.map((b) => [`${b.xaridor_kompaniya_id}:${b.shartnoma_id}`, son(b.qarz_qqs_bilan)]));
    const jami = yigindi2(qarzlar.values());
    const nomalum = q.filter((b) => b.tolov_holati == null).length;
    return {
      gap: (ochiq.length ? t('To‘liq to‘lanmagan buyurtma: {n} ta, shartnomalar bo‘yicha qarz (QQS bilan): {s}.', { n: d(ochiq.length), s: pul(jami) }) : t('Ma’lum to‘lanmagan buyurtma yo‘q.'))
        + (nomalum ? ` ${t('To‘lov holati noma’lum: {n} ta.', { n: nomalum })}` : ''),
      qanday: t('Qabul qilingan buyurtmalarning to‘lov holati (xaridor ruxsat bergan qismi).'), kerak: ochiq.length > 0, yol: '/admin/yetkazuvchi', yolNom: t('Yetkazuvchi'),
    };
  },
  subTaklif: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'tomon', query: { bolim: 'sub_qamrovlar', kompaniya_id: String(k.kompaniyaId) } });
    const soni = massiv(n, 'qamrovlar', t).filter((q) => q.tomon === 'sp' && q.mening_navbatim === true).length;
    return {
      gap: soni ? t('Javobingizni kutayotgan subpudrat taklifi: {n} ta.', { n: d(soni) }) : t('Javobingizni kutayotgan subpudrat taklifi yo‘q.'),
      qanday: t('Sizga yuborilgan va hali javob berilmagan ish takliflari.'), kerak: soni > 0, yol: '/admin/subpudratchi', yolNom: t('Subpudratchi'),
    };
  },
  subQarz: async ({ k, oqi, t }) => {
    const n = await och(oqi, t, { api: 'tomon', query: { bolim: 'sub_tolov', kompaniya_id: String(k.kompaniyaId) } });
    const aktlar = massiv(n, 'aktlar', t);
    const qarzlar = new Map<unknown, number>();
    let nomalum = 0;
    for (const a of aktlar) {
      const h = tolovHolati({ ruxsat: a.ruxsat === true, shartnoma_qabul_qqs_siz: son(a.shartnoma_qabul_qqs_siz), qqs_foiz: son(a.qqs_foiz), tolangan: son(a.tolangan) });
      if (h.qarz == null || a.shartnoma_id == null) nomalum += 1;
      else qarzlar.set(a.shartnoma_id, Math.max(0, h.qarz));
    }
    const yol = '/admin/subpudratchi';
    const qanday = t('Qabul qilingan ishlar (QQS bilan) minus to‘langan, shartnoma bo‘yicha.');
    const qoshimcha = nomalum ? ` ${t('Hisoblab bo‘lmagan akt: {n} ta.', { n: nomalum })}` : '';
    if (!qarzlar.size) return { gap: (aktlar.length ? t('Qarz summasi noma’lum.') : t('Subpudrat akti hali yo‘q.')) + qoshimcha, qanday, kerak: false, yol, yolNom: t('Subpudratchi') };
    const jami = yigindi2(qarzlar.values());
    return { gap: t('Subpudrat bo‘yicha sizga qarz (QQS bilan): {s}.', { s: pul(jami) }) + qoshimcha, qanday, kerak: jami > 0, yol, yolNom: t('Subpudratchi') };
  },
  reys: async ({ oqi, t }) => {
    const n = await och(oqi, t, { api: 'yuk-tashish', tana: { amal: 'reys' } });
    const faol = massiv(n, 'bronlar', t).filter((b) => !b.yetkazildi_vaqt).length;
    return {
      gap: faol ? t('Faol reyslaringiz: {n} ta.', { n: d(faol) }) : t('Faol reysingiz yo‘q.'),
      qanday: t('Sizga (va siz dispetcher bo‘lgan firmalarga) biriktirilgan, hali yetkazilmagan reyslar.'), kerak: faol > 0, yol: '/admin/yuk-reys', yolNom: t('Reyslar'),
    };
  },
};

/** Niyatni hisoblaydi; o'qib bo'lmasa sababi bilan `{ sabab }` — son o'ylab topilmaydi. */
export async function rolHisobla(n: RolNiyat, k: RolKontekst, manba: TezManba, t: Tarjima): Promise<RolNatija | { sabab: string }> {
  try {
    if (OZ_OBYEKTLI.has(n.tur) && await faqatUlashilgan(manba, k.kompaniyaId)) return { sabab: javobBeraOlmayman(t) };
    return await H[n.tur]({ n, k, oqi: manba.oqi, manba, t });
  } catch (e) {
    return { sabab: e instanceof Error ? e.message : String(e) };
  }
}

/* ───────────── Keyingi qadam ───────────── */
/** Har rol uchun tartibli nomzodlar: birinchi harakat talab qiladigani ko'rsatiladi. */
export const ROL_QADAMI: Readonly<Record<string, readonly RolTur[]>> = {
  superadmin: ['xavf', 'muddat'], admin: ['xavf', 'muddat'], boss: ['xavf', 'muddat'], rahbar: ['xavf'],
  bugalter: ['muddat'], pto: ['f2akt', 'narxsiz'], prorab: ['zayavka'], taminotchi: ['zayavka', 'jonatish'], omborchi: ['zayavka'],
  kadr: ['davomat'], buyurtmachi: ['tasdiq'], inspektor: ['predpisaniya'], sifat: ['predpisaniya'], loyihachi: ['rfi'],
  laborant: ['namuna'], pudratchi: ['subTaklif'], dispetcher: ['reys'],
};

/** Deterministik «keyingi qadam»: birinchi harakat talab qiladigan niyat. O'qilmasa yoki ish bo'lmasa — null (hech narsa chizilmaydi). */
export async function keyingiQadamOl(rol: string, k: RolKontekst, manba: TezManba, t: Tarjima): Promise<RolNatija | null> {
  for (const tur of ROL_QADAMI[rol] ?? []) {
    const r = await rolHisobla({ tur }, k, manba, t);
    if ('gap' in r && r.kerak) return r;
  }
  return null;
}
