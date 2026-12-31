import { imzola, sessiyaOl, SESSIYA_MUDDAT_MS } from '../../_shared/auth';
import { base64url, bindBffDevice, enrollDevice, DESKTOP_SESSION_MS, desktopDenyCode, desktopFail, desktopRpc, deviceHash, ilovaVersiya, platforma, verifiedDesktopDevice, type DesktopEnv } from '../../_shared/desktop-device';
import { onRequest as existingMiddleware } from '../_middleware';
import { onRequestGet as sessionGet } from '../sessiya';
import { onRequestGet as menGet } from '../men';
import { onRequestGet as packetGet } from '../obyekt-paket';
import { onRequestGet as tugunSummaGet } from '../obyekt-tugun-summa';
import { onRequestPost as sbPost } from '../sb';
import { onRequestPost as keshPost } from '../kesh';
import { onRequestGet as companyGet, onRequestPost as companyPost } from '../company';
import { onRequestPost as writePost } from '../sb-yoz';
import { onRequestGet as workplaceGet, onRequestPost as workplacePost } from '../ish-joyi';
import { onRequestGet as modulesGet, onRequestPost as modulesPost } from '../modullarim';
import { onRequestGet as hujjatAylanishGet, onRequestPost as hujjatAylanishPost } from '../hujjat-aylanish';
import { onRequestGet as fotoDalilGet, onRequestPost as fotoDalilPost } from '../foto-dalil';
import { onRequestGet as profilGet, onRequestPost as profilPost } from '../profil';
import { onRequestPost as kirishTaklifPost } from '../kirish-taklif';
import { onRequestGet as sessiyalarGet, onRequestPost as sessiyalarPost } from '../sessiyalar';
import { onRequestPost as aiSavolPost } from '../ai-savol';
import { onRequestPost as agentIshPost } from '../agent-ish';
import { onRequestGet as qulfGet, onRequestPost as qulfPost } from '../qulf';
import { onRequestGet as hujjatRoyxatGet } from '../hujjat-royxat';
import { onRequestGet as hujjatOlGet } from '../hujjat-ol';
import { onRequestGet as hujjatNazoratGet } from '../hujjat-nazorat';
import { onRequestGet as hujjatMaydoniGet, onRequestPost as hujjatMaydoniPost } from '../hujjat-maydoni';
import { onRequestGet as hujjatMaydoniOlGet } from '../hujjat-maydoni-ol';
import { onRequestPost as hujjatBuyruqPost } from '../hujjat-buyruq';
import { onRequestPost as hujjatYaratPost } from '../hujjat-yarat';
import { onRequestGet as tomonGet, onRequestPost as tomonPost } from '../tomon';
import { onRequestPost as tenderP1Post } from '../tender-p1';
import { onRequestGet as bitimGet, onRequestPost as bitimPost } from '../bitim';
import { onRequestGet as loyihachiGet, onRequestPost as loyihachiPost } from '../loyihachi';
import { onRequestGet as telegramGet, onRequestPost as telegramPost } from '../telegram/index';
import { onRequestPost as omborBuyruqPost } from '../ombor-buyruq';
import { onRequestPost as omborOvozPost } from '../ombor-ovoz';
import { onRequestPost as f2BuyruqPost } from '../f2-buyruq';
import { onRequestGet as hujjatPaketGet, onRequestPost as hujjatPaketPost } from '../hujjat-paket';
import { onRequestGet as tekshiruvGet, onRequestPost as tekshiruvPost } from '../tekshiruv';
import { onRequestPost as yukTashishPost } from '../yuk-tashish';
import { onRequestPost as logistikaPost } from '../logistika';
import { onRequestGet as kutilmoqdaGet } from '../kutilmoqda';
import { onRequestGet as qrHolatGet } from '../qr-holat';
import { onRequestGet as kompaniyaSozlamaGet, onRequestPost as kompaniyaSozlamaPost } from '../kompaniya-sozlama';
import { onRequestGet as mutaxassisGet, onRequestPost as mutaxassisPost } from '../mutaxassis';
import { onRequestGet as systemControlGet, onRequestPost as systemControlPost } from '../system-control';
import { onRequestGet as laboratoriyaGet, onRequestPost as laboratoriyaPost } from '../laboratoriya';
import { onRequestGet as kompaniyaTaklifGet, onRequestPost as kompaniyaTaklifPost } from '../kompaniya-taklif';
import { yukTashishAmalmi } from '../../_shared/yuk-tashish';
import { onRequestGet as grafikGet } from '../grafik';
import { onRequestGet as imzoGet } from '../imzo';
import { onRequestPost as suhbatBogPost } from '../suhbat-bog';

// Native Android BFF (P0). Same trust model as api/desktop/bff.ts: verified device Bearer -> server-only cookie -> unchanged
// middleware + handler. Roles never come from the token; the unchanged middleware derives fresh authority from the database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = DesktopEnv & Record<string, any>;
// Static imports only. This is not a network proxy and cannot reach arbitrary URLs.
const handlers: Record<string, Record<string, PagesFunction<Env>>> = {
  '/api/sessiya': { GET: sessionGet },
  '/api/men': { GET: menGet },
  '/api/ish-joyi': { GET: workplaceGet, POST: workplacePost },
  '/api/modullarim': { GET: modulesGet, POST: modulesPost },
  '/api/company': { GET: companyGet, POST: companyPost },
  '/api/sb': { POST: sbPost },
  // Hisob keshi (6 t2_kesh_* o'ram oq ro'yxati, faqat o'qish): rahbar paneli / akt reestri / akt summasi. sb GET-proksi o'zgarmaydi.
  '/api/kesh': { POST: keshPost },
  '/api/sb-yoz': { POST: writePost },
  '/api/obyekt-paket': { GET: packetGet },
  '/api/obyekt-tugun-summa': { GET: tugunSummaGet },
  '/api/hujjat-aylanish': { GET: hujjatAylanishGet, POST: hujjatAylanishPost },
  '/api/foto-dalil': { GET: fotoDalilGet, POST: fotoDalilPost },
  '/api/profil': { GET: profilGet, POST: profilPost },
  '/api/kirish-taklif': { POST: kirishTaklifPost },
  // O'z-o'ziga xizmat: o'z qurilma-sessiyalari ro'yxati + yopish (joriy qurilma BFF'da bog'lanadi).
  '/api/sessiyalar': { GET: sessiyalarGet, POST: sessiyalarPost },
  '/api/ai-savol': { POST: aiSavolPost },
  '/api/agent-ish': { POST: agentIshPost },
  '/api/qulf': { GET: qulfGet, POST: qulfPost },
  // P6 documents: canonical registry list + binary download (F-2 PDF/Excel, drawings). GET only; same authorization as the web, bytes stream through unchanged.
  '/api/hujjat-royxat': { GET: hujjatRoyxatGet },
  '/api/hujjat-ol': { GET: hujjatOlGet },
  // Q4: qator darajasidagi nakopitelniy (o'qish). GET only, faqat amal=nakopitelniy (yolRuxsat); POST (ozgarish-* yozuvlari) ochilmaydi.
  '/api/hujjat-nazorat': { GET: hujjatNazoratGet },
  // Hujjat maydoni (Disk): ro'yxat/amallar JSON, yuklab olish, Jarvis vositalari; yuklash (multipart) ilova uchun keyingi bosqich.
  '/api/hujjat-maydoni': { GET: hujjatMaydoniGet, POST: hujjatMaydoniPost },
  '/api/hujjat-maydoni-ol': { GET: hujjatMaydoniOlGet },
  '/api/hujjat-buyruq': { POST: hujjatBuyruqPost },
  // Yagona hujjat dvigateli: server tayyor XLSX/PDF qaytaradi (ro'yxat ham serverdan); ilovada shablon yo'q.
  '/api/hujjat-yarat': { POST: hujjatYaratPost },
  // P10: texnadzor acceptance (tomon: nazorat sections + decision) and notification preferences (telegram: holat + sozlama). Allow-listed below.
  '/api/tomon': { GET: tomonGet, POST: tomonPost },
  // taqdimlar/murojaatlar/loyihachi kabinetlari (Windows/Android native): faqat oq ro'yxatdagi bo'lim/amal (yolRuxsat); ruxsat va a'zolik RPC ichida.
  '/api/loyihachi': { GET: loyihachiGet, POST: loyihachiPost },
  '/api/telegram': { GET: telegramGet, POST: telegramPost },
  // Omborchi yagona nuqtasi (matn/ovoz buyrug'i, eslatma, ostatka, tasdiq). Ruxsat/aktor serverda (sessiya cookie'si BFF'dan); ovoz JSON udio_b64 sifatida.
  '/api/ombor-buyruq': { POST: omborBuyruqPost },
  // Jarvis ovozli kiritish: faqat matnga aylantirish (hech narsa yozilmaydi); ovoz JSON audio_b64 sifatida.
  '/api/ombor-ovoz': { POST: omborOvozPost },
  // Jarvis F2/fakt vositalari (smeta MCP o'qish + yozish): yozish faqat server dry_run preview + tasdiq tokeni bilan; ruxsat/aktor/token serverda.
  '/api/f2-buyruq': { POST: f2BuyruqPost },
  '/api/hujjat-paket': { GET: hujjatPaketGet, POST: hujjatPaketPost },
  // PTO: texnadzor takliflari F-2 muharririda (faqat mal=akt o'qish va mal=qaror qarori). Aktor va ruxsat endpointning o'zida (RPC) tekshiriladi.
  '/api/tekshiruv': { GET: tekshiruvGet, POST: tekshiruvPost },
  // Logistika yuk birjasi (haydovchi/yuk egasi): web bilan bir xil handler; aktor sessiyadan, ruxsat/tenant RPC ichida. Faqat oq ro'yxatdagi amallar.
  '/api/yuk-tashish': { POST: yukTashishPost },
  // Logistika markazi (logist doskasi): qurilmaga FAQAT ikki o'qish amali (yolRuxsat); ruxsat (procurement.read) middleware va RPC da.
  '/api/logistika': { POST: logistikaPost },
  // Qobiq «Sizdan kutilmoqda» (faqat o'qish, t2_kutilmoqda_v1; ruxsat/a'zolik bazada): Bosh ro'yxatining qadalgan qatori.
  '/api/kutilmoqda': { GET: kutilmoqdaGet },
  // Skaner: QR xulosasi va shu odamning keyingi amali (faqat o'qish; huquq t2_nashr_holat_v1 da).
  '/api/qr-holat': { GET: qrHolatGet },
  // Kompaniya bo'limi (Windows/Android native): F-2 tasdiq tartibi (ruxsat bazada: company.read / company.profile.update) va integratsiya holati + kompaniya modul yoqish. Faqat oq ro'yxatdagi amal (yolRuxsat).
  '/api/kompaniya-sozlama': { GET: kompaniyaSozlamaGet, POST: kompaniyaSozlamaPost },
  // Native Bitim ekrani (#1068, Windows + Android): ro'yxat/suhbat o'qish va karta yozish. Bitim yaratish, taklif, mehmon, UK topshirish — faqat veb.
  '/api/bitim': { GET: bitimGet, POST: bitimPost },
  '/api/system-control': { GET: systemControlGet, POST: systemControlPost },
  // Bitim kabinetlari: laboratoriya kabineti. Faqat oq ro'yxatdagi bo'lim/amal (yolRuxsat); ruxsat bazada.
  '/api/laboratoriya': { GET: laboratoriyaGet, POST: laboratoriyaPost },
  // Kompaniya «A'zolar» (native): «Tashqi kompaniyani taklif qilish» kartasi. Faqat o'z kompaniyasi takliflari ro'yxati/tomonlar va yarat/bekor (yolRuxsat); qabul/korish/tekshiruv veb'da.
  '/api/kompaniya-taklif': { GET: kompaniyaTaklifGet, POST: kompaniyaTaklifPost },
  // Bitim kabineti «Ochiq tender» (Windows/Android native): xaridor amallari. Faqat oq ro'yxatdagi amal (yolRuxsat); a'zolik/ruxsat/muhr RPC ichida.
  '/api/tender-p1': { POST: tenderP1Post },
  // Kompaniya «A'zolar» (Windows/Android native): kelgan xizmat takliflari + «takliflarni qabul qilaman». Faqat oq ro'yxatdagi bo'lim/amal (yolRuxsat); ruxsat va a'zolik RPC ichida.
  '/api/mutaxassis': { GET: mutaxassisGet, POST: mutaxassisPost },
  // Android «Qurilish maydoni» (prorab: bugun / hafta rejasi): ish grafigi — FAQAT O'QISH (GET, t2_grafik_reja_v1; ruxsat va tomon granti bazada). POST (sozlama) ochilmaydi.
  '/api/grafik': { GET: grafikGet },
  // Native «Imzolarim» / «Imzo nazorati»: FAQAT O'QISH (yolRuxsat: amal=mening|nazorat). Imzo qo'yish va kalit yaratish (POST) qurilmaga ochilmaydi.
  '/api/imzo': { GET: imzoGet },
  // Native suhbat ro'yxati: suhbat <-> loyiha/shartnoma/obyekt havolalari — FAQAT O'QISH (yolRuxsat: amal=royxat). Bog'lash (`yoz`) saytda.
  '/api/suhbat-bog': { POST: suhbatBogPost as unknown as PagesFunction<Env> },
} as never;
const MOBIL_SESSIYALAR_AMAL: ReadonlySet<string> = new Set(['bekor','boshqalar_bekor']);
export const MOBIL_PATH = /^\/api\/(sessiya|men|ish-joyi|modullarim|company|sb|kesh|sb-yoz|obyekt-paket|obyekt-tugun-summa|hujjat-aylanish|foto-dalil|profil|sessiyalar|kirish-taklif|ai-savol|agent-ish|qulf|hujjat-royxat|hujjat-ol|hujjat-nazorat|hujjat-maydoni|hujjat-maydoni-ol|hujjat-buyruq|hujjat-yarat|tomon|telegram|ombor-buyruq|ombor-ovoz|f2-buyruq|hujjat-paket|tekshiruv|yuk-tashish|logistika|kutilmoqda|qr-holat|kompaniya-sozlama|system-control|laboratoriya|kompaniya-taklif|mutaxassis|bitim|tender-p1|loyihachi|grafik|imzo|suhbat-bog)(?:\?[^#\s]*)?$/;
/** /api/profil also hosts account-security actions (parol, google/telegram ulash, hisob_birlashtir, usul_uz, birlashtir_*): the native device token may NOT reach them.
 *  Exposed: GET (own profile + session window), the @username / people-search / invite-answer actions (USERNAME_V1), `yangila` (name, phone, language, avatar colour)
 *  and `boshqa_sessiyalar_chiqish` (sign out everywhere; the BFF re-enrols THIS device so it stays signed in, see reissueDevice). */
export const MOBIL_PROFIL_AMAL: ReadonlySet<string> = new Set(['username_ol','username_tekshir','username_belgila','username_sozlama','qidir','kompaniyadosh_qidir','username_ommaviy','taklif_royxat','taklif_javob','yangila','boshqa_sessiyalar_chiqish']);
/** /api/tomon: only the texnadzor (technical supervision) read sections and the acceptance decisions an external party needs. Authorization (membership, power of attorney, quality.decide) stays in the RPCs. */
export const MOBIL_TOMON_OQISH: ReadonlySet<string> = new Set(['nazorat_uy','nazorat_holat','nazorat_tayinlar','taqdimlar','taqdim','aloqalar','f2_tekshiruv','aosr_korik','tekshiruvlar','tekshiruv','izohlar','bugun','faoliyat','obyektlar','murojaatlar','murojaat','murojaat_turlari',
  // Subpudrat kabinetlari (subpudratchi / subpudrat): faqat o'qish bo'limlari. `sub_akt` (bitta akt tafsiloti) ochilmaydi: native ro'yxatdagi ma'lumot yoki «saytda ochish».
  'sub_ishlarim','sub_boshqaruv','sub_aktlar','sub_tolov','sub_kun_navbat','sub_oy_xulosa',
  // AOSR (native): obyekt imzochilari — o'qish. Ruxsat va a'zolik RPC ichida (t2_obyekt_imzochilar_v1).
  'imzochilar',
  // Android «Qurilish maydoni» -> «Eslatmalar»: remark / predpisaniya ro'yxati muddat bilan — o'qish (t2_tomon_eslatmalar_v1). Yopish/javob yozuvlari o'zgarmadi.
  'eslatmalar',
  // Buyurtmachi kabineti: qator hajmlari (narx va summasiz) va ekrandagi akt-sverka — o'qish. Tomonlik va ustun ruxsati RPC ichida (t2_zakazchik_hajm_v1 / t2_zakazchik_sverka_v1).
  'hajm','sverka']);
// Bitim kabinetlari: tekshiruv_yoz (sayt tekshiruvi), tolov_xabar(+bekor). Buyurtmachining `qaror` amali OCHILMAYDI (veb).
export const MOBIL_TOMON_YOZISH: ReadonlySet<string> = new Set(['nazorat_qaror','izoh','qator_izoh','qator_izoh_hal','faoliyat_saqla','tekshiruv_yoz','tolov_xabar','tolov_xabar_bekor','taqdim_qaytar','murojaat_yarat','murojaat_javob','murojaat_qaror','murojaat_bekor',
  // Subpudrat kabinetlari: akt yozish/yuborish/qaytarish, kunlik hisobot, qarorlar. `sub_topshir` (ish ajratish) — egasi ruxsati 2026-12-28; sayt bilan bir xil RPC (t2_sub_topshir_v1).
  'sub_topshir','sub_akt_yoz','sub_akt_yubor','sub_akt_qaytar','sub_qaror','sub_topshiriq_bekor','sub_kun_hisobot','sub_kun_qaror','sub_akt_qabulli',
  // AOSR (native): imzochini OBYEKT darajasida saqlash (sayt bilan bir xil tomonYoz('imzochi_saqla')); ruxsat RPC ichida (t2_obyekt_imzochi_saqla_v1).
  'imzochi_saqla']);
/** /api/laboratoriya: laboratoriya kabineti. O'qish: royxat/tafsilot/natija_royxat/turlar/stol/obyektlar; yozish: natija, protokol_yukla, protokol_qayta_yubor, sorov_yarat (yangi sinov so'rovi / qayta sinov: sayt SinovSorovYubor bilan bir xil; ruxsat laboratoriya RPC ichida). */
export const MOBIL_LAB_OQISH: ReadonlySet<string> = new Set(['royxat','tafsilot','natija_royxat','turlar','stol','obyektlar']);
export const MOBIL_LAB_YOZISH: ReadonlySet<string> = new Set(['natija','protokol_yukla','protokol_qayta_yubor','sorov_yarat']);
/** /api/kompaniya-taklif: o'z kompaniyasi takliflari (royxat) va taklif qilinadigan shartnoma tomonlari (tomonlar); yozish: yarat (havola/kod yaratish) va bekor. `tekshiruv` (superadmin ko'rigi), `korish`, `qabul`, `tekshiruv_qaror` qurilmaga ochilmaydi. */
export const MOBIL_KOMP_TAKLIF_OQISH: ReadonlySet<string> = new Set(['royxat','tomonlar']);
export const MOBIL_KOMP_TAKLIF_YOZISH: ReadonlySet<string> = new Set(['yarat','bekor']);
/** /api/tender-p1: faqat native «Ochiq tender» kabineti ishlatadigan xaridor amallari (ogohlantirish/ochiq o'qish veb'da qoladi). `bayonnoma` — faqat O'QISH (native Excel bayonnoma; operation_id siz, server o'zi kompaniya/aktorni tekshiradi). */
export const MOBIL_TENDER_P1_AMAL: ReadonlySet<string> = new Set(['lot_smetadan','korsatish','aloqa','narx_manba','ish_qadam','bayonnoma']);
/** /api/mutaxassis: the company side of service offers only (kelgan = incoming offers, mutaxassislar = open-profile search; taklif_javob = accept/reject, ochiq_profil = «takliflarni qabul qilaman»). The specialist's own profile and outgoing offers stay web-only. */
export const MOBIL_MUTAXASSIS_OQISH: ReadonlySet<string> = new Set(['kelgan','mutaxassislar']);
export const MOBIL_MUTAXASSIS_YOZISH: ReadonlySet<string> = new Set(['taklif_javob','ochiq_profil']);
/** /api/imzo: own signatures and the director's control list, read only. kalitlar/hujjat/ochish/qayta and every POST stay web-only. */
export const MOBIL_IMZO_OQISH: ReadonlySet<string> = new Set(['mening', 'nazorat']);
/** /api/loyihachi: chizma reyestri o'qish va native kabinet yozishlari (varaq saqlash, revizya qoralamasi, smeta taklifi, chiqarish, bekor). Qolgan amallar (tahrir, bog'lash, PTO qarori, qaror) ochilmaydi. */
export const MOBIL_LOYIHACHI_OQISH: ReadonlySet<string> = new Set(['royxat','takliflar','taasir','bugun']);
export const MOBIL_LOYIHACHI_YOZISH: ReadonlySet<string> = new Set(['toplam_saqla','revizya_yarat','taklif_yoz','chiqar','bekor']);
/** /api/telegram: status + notification preferences only (never kod / uz / admin_*). */
export const MOBIL_TELEGRAM_AMAL: ReadonlySet<string> = new Set(['sozlama']);
/** /api/bitim: o'qish (GET) va faqat karta qo'shish / karta amali (imzola, ko'rdim). yangi, taklif, taklif_bekor, mehmon_chiqar, talab va UK yozuvlari qurilmaga ochilmaydi. */
export const MOBIL_BITIM_YOZISH: ReadonlySet<string> = new Set(['karta','karta_amal']);
/** /api/ombor-buyruq: omborchi buyrug'i va o'qishlar. eksport (ikkilik fayl, token yechiladi) va lias (variant birlashtirish) qurilmaga ochilmaydi. Ruxsat va yozish tokeni serverda. */
export const MOBIL_OMBOR_AMAL: ReadonlySet<string> = new Set(['kontekst','qoldiq','royxat','tarix','eslatma','taklif','hisobot','vosita','narx_qoy','tahlil','tasdiq','yoz','tuzat','lugat_royxat','lugat_tahrir',
  // Obyektdan obyektga ko'chirish (egasi ruxsati 2026-12-28): warehouse.read / warehouse.write handlerda, qoldiq va yopiq oy bazada.
  'kochirish_royxat','kochirish_yoz','kochirish_bekor']);
/** /api/f2-buyruq: Jarvis F2/fakt vositalari. `vosita` (o'qish yoki preview) va `tasdiq` (token + tasdiqlayman). Ruxsat, aktor, token yechish serverda. */
export const MOBIL_F2_AMAL: ReadonlySet<string> = new Set(['vosita', 'tasdiq']);
/** /api/tekshiruv: the device reaches ONLY the PTO side (GET amal=akt: suggestions of an act; POST amal=qaror: accept / reject / later). Token-based texnadzor access, codes, import, links and files stay web-only. */
export const MOBIL_TEKSHIRUV_AMAL: ReadonlySet<string> = new Set(['qaror']);
/** /api/hujjat-paket: server-side package assembly (baho = token estimate, yig = build + charge once); GET only fetches a finished large package (amal=ol). */
export const MOBIL_PAKET_AMAL: ReadonlySet<string> = new Set(['baho', 'yig']);
/** /api/kirish-taklif is public-by-design (qabul = sign-up without a session): the device may only reach yarat (director creates a phone invite link/code). */
export const MOBIL_TAKLIF_AMAL: ReadonlySet<string> = new Set(['yarat']);
/** /api/suhbat-bog: the device only reads the links of its own chats (grouping the chat list); linking a chat (`yoz`) stays web-only. */
export const MOBIL_SUHBAT_BOG_AMAL: ReadonlySet<string> = new Set(['royxat']);
const amalRuxsat = (amallar: ReadonlySet<string>, method: string, body: unknown): boolean => {
  if (method !== 'POST') return false;
  try { const o = typeof body === 'string' ? JSON.parse(body) : body; return !!o && typeof o === 'object' && typeof (o as { amal?: unknown }).amal === 'string' && amallar.has((o as { amal: string }).amal); } catch { return false; }
};
/** /api/yuk-tashish: faqat _shared/yuk-tashish AMALLAR oq ro'yxatidagi amal (web bilan bir xil); noma'lum amal serverga yetmaydi. */
const yukTashishAmalRuxsat = (body: unknown): boolean => {
  try { const o = typeof body === 'string' ? JSON.parse(body) : body; return !!o && typeof o === 'object' && yukTashishAmalmi((o as { amal?: unknown }).amal); } catch { return false; }
};
/** /api/agent-ish also hosts admin/superadmin actions (models, budgets, rules, rivojlanish...): the device may reach ONLY the Jarvis chat (kasb_savol, same aiHisobli charging) and the server-side chat list/save (t2_jarvis_suhbat), identical to web. */
export const MOBIL_AGENT_AMAL: ReadonlySet<string> = new Set(['kasb_savol','suhbat_sync','suhbat_page','suhbat_mutate','suhbat_royxat','suhbat_ol','suhbat_saqla','suhbat_ochir']);
export const MOBIL_BFF_MAX_BYTES = 2 * 1024 * 1024;

/** /api/system-control from a device: GET only for a named company (never the global read), and the ONE write the Kompaniya screen needs — turning a company module on/off
 *  (`capability_override_set`, scope=company). killswitch / job_control / deploy_state_set / global overrides stay web-only (the handler additionally requires a module code and boss/superadmin). */
export const systemControlYozish = (body: unknown): boolean => {
  try { const o = typeof body === 'string' ? JSON.parse(body) : body; return !!o && typeof o === 'object' && (o as { action?: unknown }).action === 'capability_override_set' && (o as { scope?: unknown }).scope === 'company'; } catch { return false; }
};

/** Per-path action gate on top of the path allow-list. GET /api/profil and GET /api/telegram are read-only own-account status. */
export function yolRuxsat(target: URL, method: string, body: unknown): boolean {
  switch (target.pathname) {
    case '/api/profil': return method === 'GET' || amalRuxsat(MOBIL_PROFIL_AMAL, method, body);
    case '/api/kirish-taklif': return amalRuxsat(MOBIL_TAKLIF_AMAL, method, body);
    case '/api/agent-ish': return amalRuxsat(MOBIL_AGENT_AMAL, method, body);
    case '/api/ombor-buyruq': return amalRuxsat(MOBIL_OMBOR_AMAL, method, body);
    case '/api/f2-buyruq': return amalRuxsat(MOBIL_F2_AMAL, method, body);
    case '/api/tekshiruv': return method === 'GET' ? target.searchParams.get('amal') === 'akt' && !target.searchParams.has('token') : amalRuxsat(MOBIL_TEKSHIRUV_AMAL, method, body);
    case '/api/hujjat-paket': return method === 'GET' ? target.searchParams.get('amal') === 'ol' : amalRuxsat(MOBIL_PAKET_AMAL, method, body);
    /* + skaner: akt-rekvizit FAQAT o'qish (kompaniya_id + akt_id) - skanni F-2 ga bog'lashdan oldin versiya va mavjud skan tekshiriladi. */
    case '/api/hujjat-nazorat': return method === 'GET' && (target.searchParams.get('amal') === 'nakopitelniy'
      /* + PTO hujjat qarzi: FAQAT o'qish; juft belgisi va obyekt nomlari (yozuv) saytda qoladi. */
      || (target.searchParams.get('amal') === 'pto-qarz' && target.searchParams.has('kompaniya_id'))
      || (target.searchParams.get('amal') === 'akt-rekvizit' && target.searchParams.has('kompaniya_id') && target.searchParams.has('akt_id')));
    case '/api/suhbat-bog': return amalRuxsat(MOBIL_SUHBAT_BOG_AMAL, method, body);
    case '/api/kutilmoqda': return method === 'GET';
    case '/api/qr-holat': return method === 'GET';
    case '/api/grafik': return method === 'GET' && target.searchParams.has('obyekt_id') && !target.searchParams.has('beruvchi_kompaniya_id');
    case '/api/imzo': return method === 'GET' && MOBIL_IMZO_OQISH.has(target.searchParams.get('amal') ?? '');
    case '/api/bitim': return method === 'GET' || amalRuxsat(MOBIL_BITIM_YOZISH, method, body);
    case '/api/system-control': return method === 'GET' ? target.searchParams.has('kompaniya_id') : systemControlYozish(body);
    case '/api/kompaniya-sozlama': return method === 'GET' ? target.searchParams.has('kompaniya_id') : true;
    case '/api/tender-p1': return amalRuxsat(MOBIL_TENDER_P1_AMAL, method, body);
    case '/api/ombor-ovoz': return method === 'POST';
    case '/api/yuk-tashish': return method === 'POST' && yukTashishAmalRuxsat(body);
    case '/api/logistika': return amalRuxsat(new Set(['joylar_ol', 'doska']), method, body);
    case '/api/sessiyalar': return method === 'GET' || amalRuxsat(MOBIL_SESSIYALAR_AMAL, method, body);
    case '/api/telegram': return method === 'GET' || amalRuxsat(MOBIL_TELEGRAM_AMAL, method, body);
    case '/api/mutaxassis': return method === 'GET' ? MOBIL_MUTAXASSIS_OQISH.has(target.searchParams.get('bolim') ?? '') : amalRuxsat(MOBIL_MUTAXASSIS_YOZISH, method, body);
    case '/api/tomon': return method === 'GET' ? MOBIL_TOMON_OQISH.has(target.searchParams.get('bolim') ?? '') : amalRuxsat(MOBIL_TOMON_YOZISH, method, body);
    case '/api/laboratoriya': return method === 'GET' ? MOBIL_LAB_OQISH.has(target.searchParams.get('bolim') ?? '') : amalRuxsat(MOBIL_LAB_YOZISH, method, body);
    case '/api/kompaniya-taklif': return method === 'GET' ? MOBIL_KOMP_TAKLIF_OQISH.has(target.searchParams.get('bolim') ?? '') : amalRuxsat(MOBIL_KOMP_TAKLIF_YOZISH, method, body);
    case '/api/loyihachi': return method === 'GET' ? MOBIL_LOYIHACHI_OQISH.has(target.searchParams.get('bolim') ?? '') : amalRuxsat(MOBIL_LOYIHACHI_YOZISH, method, body);
    default: return true;
  }
}

const bodyAmal = (body: unknown): string | null => {
  try { const o = typeof body === 'string' ? JSON.parse(body) : body; return o && typeof o === 'object' && typeof (o as { amal?: unknown }).amal === 'string' ? (o as { amal: string }).amal : null; } catch { return null; }
};

/** `boshqa_sessiyalar_chiqish` stamps sessiya_bekor_dan = now, which also kills THIS device token (its enrolment predates the stamp).
 *  After the handler succeeded, enrol a fresh device record (same 90-day window rules as /api/desktop/qurilma) and hand the new token to the app,
 *  so the user stays signed in here while every other cookie/device is out. If the DB refuses, the app signs out (code QAYTA_KIRISH_KERAK). */
export async function reissueDevice(env: DesktopEnv, actorId: number, body: unknown, oldDeviceId: string): Promise<Record<string, unknown>> {
  const o = (typeof body === 'string' ? JSON.parse(body) : body) as Record<string, unknown>;
  const matn = (v: unknown, max: number): string | null => { if (typeof v !== 'string') return null; const s = v.replace(/\p{Cc}/gu, '').trim().slice(0, max); return s || null; };
  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const deviceId = crypto.randomUUID();
  const sessiyaExp = Date.now() + DESKTOP_SESSION_MS - 1000;
  try {
    const sess = await enrollDevice(env, {
      p_actor_id: actorId, p_device_id: deviceId, p_token_hash: await deviceHash(token), p_sessiya_exp: sessiyaExp, p_operation_id: crypto.randomUUID(),
      p_qurilma_nomi: matn(o.qurilma_nomi, 120), p_os: matn(o.os, 60), p_ilova_versiya: ilovaVersiya(o.ilova_versiya),
    }, platforma(o.platforma));
    if (sess.ok !== true || sess.device_id !== deviceId || typeof sess.tugaydi !== 'number') return { ok: true, qurilma: null, code: 'QAYTA_KIRISH_KERAK' };
    // Best effort: the old record is already dead (stamp), revoking keeps the device list clean.
    await desktopRpc(env, 't2_desktop_qurilma_bekor_v1', { p_actor_id: actorId, p_device_id: oldDeviceId, p_operation_id: crypto.randomUUID() }).catch(() => null);
    return { ok: true, qurilma: { device_id: deviceId, token, tugaydi: sess.tugaydi } };
  } catch { return { ok: true, qurilma: null, code: 'QAYTA_KIRISH_KERAK' }; }
}

async function boundedBody(request: Request): Promise<string> {
  if (Number(request.headers.get('Content-Length')) > MOBIL_BFF_MAX_BYTES) throw new Error('BODY_TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MOBIL_BFF_MAX_BYTES) { await reader.cancel(); throw new Error('BODY_TOO_LARGE'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return new TextDecoder().decode(bytes);
}


/** Verified native bearer -> server-only same-expiry cookie -> unchanged BFF gates/handler.
 * External Cookie/headers/actor/authority are never forwarded. */
export const onRequestPost: PagesFunction<Env> = async ctx => {
  const sess = await sessiyaOl(ctx.request, ctx.env);
  const device = verifiedDesktopDevice(ctx.request);
  if (!sess || !device) return desktopFail(401, desktopDenyCode(ctx.request));
  let b: Record<string, unknown>;
  try { b = JSON.parse(await boundedBody(ctx.request)); }
  catch (err) { return desktopFail(err instanceof Error && err.message === 'BODY_TOO_LARGE' ? 413 : 400, 'BODY_INVALID'); }
  if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some(k => !['path','method','body','etag','tasdiq'].includes(k)) ||
    typeof b.path !== 'string' || b.path.length > 8192 || !MOBIL_PATH.test(b.path) ||
    typeof b.method !== 'string' || !['GET','POST'].includes(b.method)) return desktopFail(400, 'TARGET_INVALID');
  const target = new URL(b.path, new URL(ctx.request.url).origin);
  const handler = Object.hasOwn(handlers, target.pathname) ? handlers[target.pathname][b.method] : undefined;
  if (!handler || !yolRuxsat(target, b.method, b.body) || (b.method === 'GET' && b.body != null) ||
    (b.etag != null && (typeof b.etag !== 'string' || b.etag.length > 512 || /[\x00-\x1f\x7f]/.test(b.etag)))) return desktopFail(400, 'TARGET_INVALID');
  if (target.pathname === '/api/agent-ish' && b.body && typeof b.body === 'object' && Object.hasOwn(b.body, 'jarvis_device_id')) {
    const { jarvis_device_id: expected, ...payload } = b.body as Record<string, unknown>;
    if (payload.amal !== 'suhbat_mutate' || (payload.harakat !== 'create' && payload.harakat !== 'append') ||
      expected !== device.device_id) return desktopFail(403, 'JARVIS_DEVICE_SCOPE');
    b.body = payload;
  }
  try {
    const cookie = await imzola({ rol: sess.rol, foydalanuvchi_id: sess.foydalanuvchi_id, doira: sess.doira }, ctx.env.SESSIYA_KALIT, sess.exp - SESSIYA_MUDDAT_MS);
    const headers = new Headers({ Cookie: 'sess=' + cookie, Origin: target.origin, 'Sec-Fetch-Site': 'same-origin' });
    if (typeof b.etag === 'string') headers.set('If-None-Match', b.etag);
    headers.set('X-Qulf-Kanal', 'mobil'); // QULF: tasdiq tokeni qurilma kanaliga bog'langan (BFF har so'rovda yangi sessiya jti beradi)
    if (typeof b.tasdiq === 'string' && b.tasdiq.length <= 600) headers.set('X-Tasdiq', b.tasdiq);
    if (b.method === 'POST') headers.set('Content-Type', 'application/json');
    const request = new Request(target.href, { method: b.method, headers,
      ...(b.method === 'POST' ? { body: typeof b.body === 'string' ? b.body : JSON.stringify(b.body ?? {}) } : {}),
    });
    const data = {};
    bindBffDevice(request, device.device_id);
    const internal = { ...ctx, request, data, next: () => handler({ ...ctx, request, data } as typeof ctx) as Promise<Response> };
    const response = await existingMiddleware(internal as typeof ctx);
    const responseHeaders = new Headers(response.headers);
    responseHeaders.delete('Set-Cookie');
    responseHeaders.set('Cache-Control', 'no-store');
    if (target.pathname === '/api/profil' && b.method === 'POST' && bodyAmal(b.body) === 'boshqa_sessiyalar_chiqish' && response.ok) {
      const device = verifiedDesktopDevice(ctx.request);
      const out = device ? await reissueDevice(ctx.env, device.foydalanuvchi_id, b.body, device.device_id) : { ok: true, qurilma: null, code: 'QAYTA_KIRISH_KERAK' };
      responseHeaders.delete('Content-Length');
      return Response.json(out, { status: 200, headers: responseHeaders });
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
  } catch { return desktopFail(503, 'MOBIL_BFF_UNAVAILABLE'); }
};
