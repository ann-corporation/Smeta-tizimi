import { logistikaRuxsat } from './logistika';
import { reyestrRuxsati, writeCommandPermission } from './write-command-policy';
import { keshAsl, keshRpcmi } from './kesh-rpc';
import { darvozaRuxsat } from './darvoza';
import { NAZORAT_OQISH, OQISH_ANIQ } from './oqish-darajasi';

/** Kassir (20270303210100): o'qishda faqat shu nomlar cash.* bilan ham o'tadi; order yozish (bux_kassa_yoz_v1) — write-command-policy.ts. Birinchisi — buxgalterniki (avvalgidek), RPC ham tekshiradi; storno va qolgan bux_* — faqat financial.*. */
const KASSA_OQISH: Readonly<Record<string, string>> = { bux_kassa_kitob_v1: 'financial.read|cash.read', bux_kassa_royxat_v1: 'financial.write|cash.write' };
import { transportOqishi } from './transport-oqish';

/** Named business permission classification. Neither row order nor caller-supplied permission is trusted. */
export function dataPermission(name: string, write: boolean, body: Record<string, unknown> = {}): string {
  /* Yozish: buyruq reyestrda bo'lsa ruxsat o'sha yerdan. Nom bo'yicha taxmin (pastda) middleware bilan farq qilib, o'tgan amalni sb-yoz da rad etardi. */
  const aniq = write ? reyestrRuxsati(name) : undefined; if (aniq && !aniq.includes('|')) return aniq; // «a|b» ni sb-yoz writeCommandPermission dan o'zi oladi
  const n = name.replace(/^t2_/, '');
  /* Aniq huquqli o'qishlar (pul, kadr): regex va `document.read` sukutidan oldin. Sukutda qolganlar - HUJJAT_OQISHI (oqish-darajasi.ts). */
  if (!write && Object.hasOwn(OQISH_ANIQ, n)) return OQISH_ANIQ[n];
  /* TENDER (2026-11-03): mavjud xarid capability lari. Yetkazuvchi tomoni — supply.offer, tasdiq/g'olib/raund — procurement.approve,
     qolgani — procurement.write; o'qish — procurement.read (RPC ichida supply.offer/fulfil ham qabul qilinadi). write-command-policy.ts bilan bir xil. */
  if (/^tender_/.test(n)) {
    if (!write) return 'procurement.read';
    if (['tender_taklif_v2','tender_taklif_qaytar_v2','tender_savol_ber_v1','tender_taklif_fayl_bogla_v1'].includes(n)) return 'supply.offer';
    if (['tender_raund_v1','tender_golib_v2'].includes(n)) return 'procurement.approve';
    return 'procurement.write';
  }
  /* BUYURTMA (20261108410000): yetkazuvchi bosqichlari (qabul/rad/bajarilmoqda/tayyor/topshirildi) - supply.fulfil; xaridor bekori - procurement.write;
     olib ketish joyi - supply.fulfil; yaratish/qabul - procurement.write; o'qish - procurement.read. write-command-policy.ts bilan bir xil. */
  /* Yetkazuvchi ish joyi o'qishlari (20270302230000): /api/sb, stable. A'zolik va ruxsat RPC ichida ham. */
  if (!write && /^yet_(prays|rekvizit|qarz)_v1$/.test(n)) return 'procurement.read';
  if (/^buyurtma_/.test(n)) {
    if (!write) return 'procurement.read';
    if (n === 'buyurtma_royxat_v1' || n === 'buyurtma_tafsilot_v1' || n === 'buyurtma_tolov_holati_v1') return 'procurement.read';
    if (n === 'buyurtma_olish_yoz_v1') return 'supply.fulfil';
    if (n === 'buyurtma_prays_saqla_v1') return 'supply.offer';
    if (n === 'buyurtma_otish_v1') return ['qabul_qilindi','rad','bajarilmoqda','tayyor','topshirildi'].includes(String(body.holat || '')) ? 'supply.fulfil' : 'procurement.write';
    return 'procurement.write';
  }
  /* USTA «Bugun» (20261214300000): qoralama fakt va material zayavkasi — self.work.write; qaror (tasdiq/rad) — fakt.write. write-command-policy.ts bilan bir xil. */
  /* O'qish (t2_usta_fakt_qoralama) - fakt.read: qaror qiluvchi prorab/PTO da self.work.write yo'q, avval navbat unga 403 bo'lib jim yo'qolardi. */
  if (/^usta_/.test(n)) return !write ? 'fakt.read' : n === 'usta_fakt_qaror_v1' ? 'fakt.write' : 'self.work.write';
  if (['erp_amal','sozlama_saqla','kirish_amal','taklif_yubor','taklif_qabul'].includes(n)) return 'control.company.write';
  if (n==='token_sarfla_v1'||n==='token_qaytar_v1'||n==='token_yakunla_v1') return 'company.read';
  /* OBUNA-LIMIT (20270212009500): so'rov/ortiqcha — a'zo darajasida; kompaniya rejasi va kompaniya ortiqchasi uchun boss/admin ni RPC tekshiradi
     (shaxsiy reja egasi o'zi). write-command-policy.ts bilan bir xil. */
  if (n==='obuna_sorov_v1'||n==='obuna_ortiqcha_v1') return 'company.read';
  /* M-29 bajarish (ombordan chiqim) — bajarish domeni; RPC ham fakt.write talab qiladi (ADR-3, 2026-10-21). */
  if (/^m29_/.test(n)) return write ? 'fakt.write' : 'fakt.read';
  /* Uy sotish (20261124000000): inventar/shaxmatka/panel/bitim kartasi — sales.read (karta PII ni RPC yashiradi); mijoz PII bor ro'yxatlar — sales.write (RPC ham shuni tekshiradi). */
  if (/^sotuv_/.test(n)) return write ? 'sales.write' : (/^sotuv_(shaxmatka|panel|bitim)_/.test(n) ? 'sales.read' : 'sales.write');
  if (/platforma_|token_toldir|obuna_belgila|tizim_amal/.test(n)) return write ? 'control.global.write' : 'control.global.read';
  /* Naryad (20261214810000): usta «bajarildi»ni o'zi belgilaydi (self.work.write; RPC naryad.usta_foydalanuvchi_id = actor ni ham tekshiradi). Qolgan amallar — smeta.write. */
  if (n === 'naryad_usta_bajarildi_v1') return write && body.naryad_amal === 'bajarildi' ? 'self.work.write|smeta.write' : 'smeta.write';
  /* O'rganish halqasi (20261217400000): o'z tajribasi/ishqalanish - company.read; sozlama - control.company.write; takliflar navbati - faqat platforma egasi. RPC ham tekshiradi. */
  if (n === 'osuvchi_yoz_v1') { const oa = String(body.osuvchi_amal || ''); return oa === 'taklif_yigish' || oa === 'taklif_qaror' ? 'control.global.write' : oa === 'sozlama_saqla' ? 'control.company.write' : 'company.read'; }
  if (n === 'osuvchi_ol_v1') return 'company.read';
  /* Mexanik «Bugun» (20270303210400): park holati va muddatlar, pulsiz (RPC ham shuni tekshiradi). */
  if (n === 'transport_mexanik_v1') return 'machinery.read';
  if (n === 'osuvchi_platforma_ol_v1') return 'control.global.read';
  /* Qurilish maydoni (20270212014100): o'qish fakt.read (usta, brigadir, prorab, PTO); yozish — write-command-policy.ts dagi aniq
     capability (reyestrda yo'q maydon_* amali fail-closed). Bu yerda faqat ASOSIY capability (tasniflash); «a|b» talabi (ikkalasidan biri) writeCommandPermission da —
     middleware va sb-yoz ijaradorlik tekshiruvi shuni ishlatadi. RPC ham shuni tekshiradi. */
  /* Ish jurnallari (20270222180000): fakt yozuvi bilan bir xil ruxsat (RPC ham shuni tekshiradi). */
  if (/^aosr_jurnal_/.test(n)) return write ? 'fakt.write' : 'fakt.read';
  /* Geodezist ekrani (20270303202000): pulsiz, faqat biriktirilgan obyekt (RPC tekshiradi). document.read ATAYLAB emas - u shartnoma summalarini ham ochadi. */
  if (/^aosr_ijro_geodezist_/.test(n)) return write ? 'command.unregistered' : 'survey.write|document.write';
  if (/^maydon_/.test(n)) return write ? writeCommandPermission(n, body).split('|')[0] : 'fakt.read';
  /* Xarid oddiy yo'li: middleware write-command-policy dagi aniq ruxsatni (warehouse.receive, procurement.*, accounting.write) o'tkazardi, sb-yoz esa shu yerdagi umumiy
     document.write ni talab qilib, qabul qiluvchi va ta'minotchini rad etardi. Faqat zayavka_* buyruqlari; RPC ham o'sha ruxsatni tekshiradi. */
  if (write && /^zayavka_/.test(n)) return writeCommandPermission(n, body);
  if (n === 'naryad_yoz_v1') return write && body.naryad_amal === 'bajarildi' ? 'self.work.write|smeta.write' : 'smeta.write';
  if (write) {
    if (n === 'akt_tasdiqlash') return 'f2.approve';
    if (n === 'akt_lifecycle_transition_v1') {
      const target=String(body.to_status||body.holat||'');
      /* Bosh muhandis (f2.approve bor, f2.prepare yo'q) shaxsiy rejimda F-2 ni o'zi yakunlaydi: oraliq «submitted» ga f2.approve ham yetadi.
         Boshqa rol yoki korporativ rejimda RPC f2.prepare talab qilib rad etadi (20270303210200). */
      return target==='cancelled'?'f2.cancel':target==='superseded'?'f2.correct':['draft','submitted'].includes(target)?'f2.prepare':'f2.approve';
    }
    if (n === 'akt_bekor') return 'f2.cancel';
    if (/correction|tuzatish/.test(n) && /f2|akt/.test(n)) return 'f2.correct';
    if (/f2_import|f2_manba|f2_source|f2_rebind|akt_qator_bog/.test(n)) return 'f2.import';
    if (n === 'akt_yarat') return body.tur === 'fakt' ? 'fakt.write' : 'f2.prepare';
    if (/f2|(^|_)akt_/.test(n)) return 'f2.prepare';
  } else if (/f2|(^|_)akt(?:_|$)|viborka|nakop/.test(n)) return 'f2.read';
  const kassa = write ? undefined : KASSA_OQISH[n];
  if (kassa) return kassa;
  /* Mashina ishi hujjatlari pul bilan (20270304110000): o'qish - moliya o'qish huquqi. */
  if (n === 'tr_mashina_tannarx_v1') return 'financial.read';
  /* Shina hisobi (20270304110200): yozish - mexanik (machinery.write), o'qish - RPC machinery.read yoki logistics.read ni o'zi tekshiradi. */
  if (write && n === 'tr_shina_yoz_v1') return 'machinery.write';
  if (/tolov|xarajat|faktura|bux|debitor|financial|boss|rahbar_panel|rahbar_pult|moslash_qutisi/.test(n)) return write ? 'financial.write' : 'financial.read';
  if (/fakt/.test(n)) return write ? 'fakt.write' : 'fakt.read';
  if (/narx|price|nakrutka|alias/.test(n)) return write ? 'narx.write' : 'narx.read';
  if (/korrektirovka|qator|smeta|daraxt|ish_turi|resurs_kategoriya|qoshimcha_ish|zamena_ish|resurs_bola|ish_resurs/.test(n)) return write ? 'smeta.write' : 'smeta.read';
  if (/azolik/.test(n)) return write?'company.member.manage':'company.read';
  /* Logo rasmiy hujjat boshida turadi: ko'rish - kompaniyaning har a'zosi, almashtirish - profil huquqi. */
  if (/kompaniya_yangila|kompaniya_logo/.test(n)) return write ? 'company.profile.update' : 'company.read';
  if (/platforma_|token_toldir|obuna_belgila|tizim_amal/.test(n)) return write ? 'control.global.write' : 'control.global.read';
  if (/loyiha/.test(n)) return write ? 'project.write' : 'project.read';
  if (/obyekt/.test(n)) return write ? 'object.write' : 'object.read';
  return write ? 'document.write' : 'document.read';
}

/** Buxgalter pul bilan ishlaydi, pul esa obyekt va loyihaga bog'langan: nomini ko'rmasa to'lovni qayerga yozishni bilmaydi.
 *  Shu bois obyekt va loyihani O'QISHGA moliya o'qish huquqi ham yetadi. Yozish va kompaniya doirasi o'zgarmaydi;
 *  a'zoga shaxsan yopilgan asosiy ruxsat ustun turadi (`muqobilRadmi`). */
const OQISH_MUQOBIL: Readonly<Record<string, string>> = { 'object.read': 'object.read|financial.read', 'project.read': 'project.read|financial.read' };
const MUQOBIL_OQISH = new Set(Object.values(OQISH_MUQOBIL));
const muqobilBilan = (p: string): string => OQISH_MUQOBIL[p] ?? p;
export function muqobilRadmi(permission: string, radlar: readonly string[] | undefined): boolean {
  return MUQOBIL_OQISH.has(permission) && !!radlar?.includes(permission.split('|')[0]);
}

/** Forma 3 va ESF: bazadagi funksiyalar buxgalterga ruxsat beradi, darvoza ham uni o'tkazadi (aniq rol RPC da tekshiriladi). */
const MOLIYA_HUJJAT_AMALI = new Set(['forma3-yarat', 'forma3-qayta-hisobla', 'forma3-esf-holat', 'shartnoma-esf-id', 'esf-kod-ol', 'esf-kod-saqla']);
/**
 * HAJM O'QISHI: obyekt ishlari va materiallarining HAJMI (pulsiz) - maydon odamlariga. t2_qator_holat pul ustunlarini ham beradi, shuning uchun
 * smeta.read yo'q odamga server faqat HAJM_USTUNLARI ni qaytaradi (hajmUstunlari), filtr va tartib ham faqat shu ustunlar bo'yicha (pulni filtr bilan
 * topib bo'lmaydi). Ishlar - fakt.read; materiallar (mat/rs) - fakt.read yoki procurement.read (ta'minotchi).
 */
export const HAJM_USTUNLARI = ['qator_id','obyekt_id','kod','nom','birlik','tur','kat','smeta_hajm','fakt_hajm','f2_hajm','qoldiq_hajm'] as const;
const hajmUstuni = (u: string) => (HAJM_USTUNLARI as readonly string[]).includes(u);
type HajmSoro = { jadval?: unknown; filtr?: unknown; tartib?: unknown };
export function hajmOqishi(b: HajmSoro): string | null {
  if (b.jadval !== 't2_qator_holat') return null;
  const qismlar = String(b.filtr ?? '').split('&').filter(Boolean);
  if (!qismlar.some((q) => /^obyekt_id=eq\.\d+$/.test(q)) || !qismlar.every((q) => hajmUstuni(q.split('=')[0]))) return null;
  if (!String(b.tartib ?? '').split(',').filter(Boolean).every((q) => hajmUstuni(q.split('.')[0]))) return null;
  const faqatMaterial = qismlar.some((q) => q === 'tur=eq.mat' || q === 'tur=eq.rs' || q === 'tur=in.(mat,rs)');
  return faqatMaterial ? 'smeta.read|fakt.read|procurement.read' : 'smeta.read|fakt.read';
}
/** So'ralgan ustunlardan faqat hajm ustunlari; '*' yoki bo'sh - hammasi. */
export const hajmUstunlari = (ustunlar?: string): string => {
  const s = String(ustunlar ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const q = !s.length || s.includes('*') ? [...HAJM_USTUNLARI] : s.filter(hajmUstuni);
  return (q.length ? q : ['qator_id']).join(',');
};
/** Brigada tarkibi (ismlar, pulsiz): dala faktini o'qiydigan yoki tabel yozadigan odam. Kadrlar xodimi brigadani tuzadi, lekin fakt.read yo'q edi (20270303210990). */
const brigadaOqishi = (b: { soro?: unknown; bolim?: unknown }): string | null => (b.soro === 'maydon_ol_v1' && b.bolim === 'brigadalar' ? 'fakt.read|hr.tabel.write' : null);
/** /api/sb o'qishi uchun ruxsat(lar): 'a|b' - ikkalasidan biri. Middleware va sb.ts bitta manbadan o'qiydi. */
/** Har a'zoga ochiq o'qish: javob faqat o'z qatori (hr_men_v1) yoki kompaniya modullari holati. */
const AZO_OQISHI = new Set(['hr_men_v1', 'modul_holat_v1']);
export const oqishRuxsati = (b: HajmSoro & { soro?: unknown; bolim?: unknown }, nom = String(b.jadval || b.soro || '')): string =>
  !b.jadval && AZO_OQISHI.has(String(b.soro ?? '')) ? 'company.read' : hajmOqishi(b) ?? brigadaOqishi(b) ?? muqobilBilan(dataPermission(nom, false));

/** Public/auth/webhook/catalog endpoints retain their own guards. All tenant business APIs are covered here. */
export const SCOPED_APIS = new Set(['object-financials','object-ostatka','contract-scope','sb','sb-yoz','company','sessiya','men','smeta-studio','smeta-yukla','smeta-ai','smeta-narx-agent','f2-moslash',
  'hujjat-nazorat','hujjat-ol','hujjat-royxat','hujjat-yarat','hujjat-yukla','boss-dashboard','boss-documents','system-control','tomon','loyihachi','loyiha-smeta','loyiha-ai-oqish','loyiha-ekstraksiya','foto-dalil','foto-ai','fakt-manba','hujjat-aylanish','kutilmoqda','bitim','ruxsat','laboratoriya','agent-ish','ai-ishchi','ai-savol','ai-parse','gas','boshqaruv','agent-control',
  /* Obyekt paketi (ADR OBYEKT_PAKET §1.4): smeta + holat + F2 ro'yxati + nakrutka — faqat o'qish. */
  'obyekt-paket','obyekt-tugun-summa','normativ-qidir',
  /* Saqlanmagan F-2 qoralama jami (faqat o'qish, alohida POST handler; sb.ts o'qish eshigi GET bo'lib qoladi): body.obyekt_id -> kompaniya middleware'da. */
  'f2-qoralama-preview',
  /* P6/P7 Grafik + cashflow: o'qish — hujjat o'qish (buyurtmachi ham grant bilan); yozish (override) — loyiha yozuvi, rol bazada ham tekshiriladi. */
  'grafik',
  /* SMETA CONST sovuq muhrni isitish (ADR_MUHR_R2 §4): obyekt_id -> t2_obyekt.kompaniya_id middleware'da; begona obyekt = 403, R2/bazaga tegilmaydi. */
  'muhr-isit',
  /* Transport turi (t·km / foiz / narx ichida): audit — smeta.read; yoy (hisob aktidan taqsimlash) va belgila — smeta.write.
     Handler aktorni faqat sessiyadan oladi, begona obyekt 404; RPC lar a'zolik/ruxsatni bazada takror tekshiradi (transport.test.ts). */
  'transport',
  /* Narx dinamikasi (F5): keshdan o'qish/yangilash/rahbar yig'indisi. Darvoza smeta.read; handler narx.dinamika.read (= smeta+f2+narx.read; rahbar — financial.read ham) ni tekshiradi. */
  'narx-dinamika', 'logistika',
  /* Shaxsiy ish joyi va «Men kimman» (egasi 2026-12-08): shaxs darajasi — kompaniyasiz foydalanuvchi ham chaqiradi. Darvoza: sessiya + vakolat
     (middleware), aniq kompaniya ruxsati YO'Q (requestPermission null). Actor faqat sessiyadan; RPC lar faol foydalanuvchi/katalog/limitni bazada tekshiradi. */
  'shaxsiy-ish-joyi',
  /* Odamning sozlamalari qurilmadan qurilmaga (20.12): shaxs darajasi, kompaniya ruxsati YO'Q (requestPermission null). Actor faqat sessiyadan; kalit yopiq ro'yxatdan, kompaniya a'zoligi bazada. */
  'foydalanuvchi-sozlama',
  /* Telefonni tasdiqlash (Telegram Gateway, 2026-12-15): shaxs darajasi, kompaniya ruxsati YO'Q. Actor faqat sessiyadan, origin tekshiruvi; limitlar (IP/telefon/akkaunt/kunlik byudjet)
     va noyoblik bazada; TELEGRAM_GATEWAY_TOKEN yo'q bo'lsa o'chiq (telefon-tasdiq.test.ts). */
  'telefon-tasdiq',
  /* Darvoza jurnali va ishchi ekrani (20270220100000): obyekt_id egasi shu yerda, capability va obyekt doirasi RPC da ham tekshiriladi. */
  'darvoza', 'darvoza-foto',
  /* Keshli hisob o'qish eshigi (POST /api/kesh): 6 ta t2_kesh_* o'ram oq ro'yxati; ruxsat — asl o'qish nomi bo'yicha (sb bilan bir xil), aktor sessiyadan. */
  'kesh',
  /* Ta'minot zanjiri (F-2 qatori, kirim, faktura, to'lov): kompaniya va obyekt egaligi shu yerda; capability va obyekt doirasi t2_zanjir_* RPC da ham tekshiriladi. */
  'zanjir',
  /* Suhbatni loyiha/shartnoma/obyektga bog'lash (/api/suhbat-bog): kompaniya doirasi va nishon egaligi middleware'da (object.read); suhbat a'zoligi handlerda, ruxsat RPC da takror. */
  'suhbat-bog']);

export function requestPermission(api: string, method: string, b: Record<string, unknown>, q: URLSearchParams): string | null {
  if (!SCOPED_APIS.has(api) || api === 'sessiya' || api === 'men' || api === 'shaxsiy-ish-joyi' || api === 'foydalanuvchi-sozlama' || api === 'telefon-tasdiq') return null;
  if (api === 'normativ-qidir' && method === 'GET') return 'company.read';
  if (api === 'object-financials' || api === 'object-ostatka') return muqobilBilan('object.read'); // buxgalter obyekt ekranini pul tomondan ochadi
  if (api === 'suhbat-bog') return 'object.read';
  if (api === 'zanjir') return b.amal === 'qator' ? 'f2.read' : b.amal === 'yoz' ? 'warehouse.write|procurement.write' : 'warehouse.read';
  if (api === 'muhr-isit') return 'smeta.read'; // asl qiymatni R2 dan qaytaradi (xesh bilan tekshirilgan); biznes qiymatini o'zgartirmaydi, javobda qaytarmaydi
  if (api === 'obyekt-tugun-summa') return 'smeta.read'; // obyekt-paket bilan bir xil darvoza (handler f2.read + narx.read ni ham talab qiladi)
  if (api === 'f2-qoralama-preview') return 'f2.read'; // RPC a'zolik + f2.read ni bazada takror tekshiradi
  if (api === 'obyekt-paket') return 'smeta.read'; // shlyuz qo'shimcha f2.read + narx.read ni ham talab qiladi

  if (api === 'contract-scope') return method === 'GET' ? 'smeta.read' : 'smeta.write';
  if (api === 'company') {
    if (method === 'GET') return q.has('profile')?'company.read':q.has('azolik_ruxsatlari')?'company.member.manage':null;
    if (b.action === 'profile_update' || b.action === 'stir_yubor') return 'company.profile.update';
    if (String(b.action).startsWith('member_') || String(b.action).startsWith('bolim_') || String(b.action).startsWith('azolik_ruxsat')) return 'company.member.manage';
    return null; // Company requests / platform approval have their own director/platform guard.
  }
  /* Tizim xaritasi — platforma darajasi: kompaniya capability si bilan BERILMAYDI va to'silmaydi. Yagona ruxsat — bazada
   * (superadmin YOKI t2_tizim_xaritasi_ruxsat qatori), actor sessiyadan (sb.ts `tizim_actor`). */
  if (api === 'sb' && (b.soro === 'tizim_xaritasi_v1' || b.soro === 'tizim_xaritasi_ruxsat_tekshir_v1')) return null;
  /* «Mening oyligim»: RPC faqat o'z qatorini beradi (foydalanuvchi_id = sessiya); ishchi va haydovchida document.read yo'q. */
  if (api === 'sb' && b.soro === 'tomon_kunlik_hisobot_v1') return 'object.read';
  if (api === 'sb' && b.soro === 'hr_men_v1') return 'company.read';
  if (api === 'sb' && b.soro === 'hr_taqsim_ol_v1') return 'payroll.read|hr.tabel.write';
  if (api === 'sb' && transportOqishi(b.soro)) return transportOqishi(b.soro);
  if (api === 'sb' && !b.soro) { const h = hajmOqishi(b); if (h) return h; }
  if (api === 'sb') return b.soro === 'modul_holat_v1' ? 'company.read' : brigadaOqishi(b) ?? muqobilBilan(dataPermission(String(b.jadval || b.soro || ''),false,b));
  // Yozish — faqat aniq reyestr orqali (fail-closed): reyestrda yo'q amal hech kimga ruxsat etilmaydi.
  if (api === 'kesh') return keshRpcmi(b.rpc) ? muqobilBilan(dataPermission(keshAsl(b.rpc), false, b)) : 'document.read';
  if (api === 'sb-yoz') return writeCommandPermission(String(b.amal || 'qator_tahrir'),b);
  if (api === 'boshqaruv') return method === 'GET' ? 'control.global.read' : 'control.global.write';
  if (api === 'grafik') return method === 'GET' ? 'document.read' : 'project.write';
  if (api === 'agent-control') return method === 'GET' ? 'document.read' : 'document.write';
  if (api === 'system-control') return (b.kompaniya_id || q.get('kompaniya_id')) ? (method === 'GET' ? 'control.company.read' : 'control.company.write') : (method === 'GET' ? 'control.global.read' : 'control.global.write');
  if (api === 'smeta-studio') return b.amal === 'saqla' ? 'smeta.write' : 'smeta.read';
  if (api === 'smeta-yukla') return 'smeta.write';
  if (api === 'logistika') return logistikaRuxsat(b.amal);
  if (api === 'narx-dinamika') return b.amal === 'rahbar' ? 'financial.read' : 'smeta.read';
  if (api === 'darvoza') return darvozaRuxsat(b.amal);
  /* Rasm: kompaniya so'rov manzilida (multipart tanasi middleware'da o'qilmaydi); ko'rish huquqini t2_dv_foto_v1 tekshiradi. */
  if (api === 'darvoza-foto') return method === 'POST' ? darvozaRuxsat('yoz') : 'company.read';
  if (api === 'transport') return b.amal === 'yoy' || b.amal === 'belgila' ? 'smeta.write' : 'smeta.read';
  if (api === 'f2-moslash') return 'f2.import';
  if (api === 'smeta-narx-agent') return 'narx.read';
  if (api === 'smeta-ai') return 'smeta.read';
  if (api === 'boss-dashboard') return 'financial.read';
  if (api === 'boss-documents') return 'document.read';
  if (api === 'gas') return 'control.global.read'; // T1 emergency adapter is not a tenant permission bypass.
  /* Kompaniya hujjati - document.write. self.work.write (usta, brigadir) faqat O'Z ISHI SURATI uchun: cheklovni handler formadagi kompaniya bo'yicha tekshiradi (_shared/oz-ish-surati.ts). */
  /* Ombor (warehouse.write/receive) va ta'minot (procurement.write) - faqat kirim hujjatining asl fayli (nakladnoy, ESF, prixod); chegara o'sha handlerda. */
  /* Geodezist (survey.write) - faqat o'z obyektining sxema/geodezik akt fayli; chegara o'sha handlerda. */
  if (api === 'hujjat-yukla') return 'document.write|self.work.write|warehouse.write|warehouse.receive|procurement.write|survey.write';
  /* Yagona hujjat yasash (royxat + yarat): sayt F-2/F-3 Excel ini yuklab olish bilan bir xil darajada — document.read; obyekt egaligi obyekt_id bo'yicha. */
  if (api === 'hujjat-yarat') return 'document.read';
  /* Laboratoriya: so'rov yuborish — pudratchi (document.write); protokol natijasi laboratoriya a'zosi (inspektor) tomonidan — rol va aloqa bazada tekshiriladi. */
  if (api === 'laboratoriya') return method === 'POST' && b.amal === 'sorov_yarat' ? 'document.write' : 'document.read';
  /* Sizdan kutilmoqda (S1): faqat o'qish; kirish chegarasi — kompaniyaning faol a'zosi (company.read). Rol bo'yicha tugmalar va obyekt doirasi bazada (t2_kutilmoqda_v1). */
  if (api === 'kutilmoqda') return 'company.read';
  /* Bitim reestri (3-bosqich, E9): faqat o'qish; kirish chegarasi — aktor ish joyining faol a'zosi (company.read); obyekt_id egasi ham tekshiriladi.
     «Kompaniya shu bitimning tomonimi» qoidasi bazada (t2_bitim_*_v1): tomon bo'lmasa TOPILMADI. */
  /* Obyekt ruxsatnoma/TSh reestri (20270212004980): o'qish company.read, yozish document.write; obyekt doirasi va tahrir roli (boss/director/admin/pto) bazada (t2_obyekt_ruxsat_*_v1). */
  if (api === 'ruxsat') return method === 'GET' ? 'company.read' : 'document.write';
  if (api === 'bitim') {
    if (method !== 'POST') return 'company.read';
    /* F7 yozish: yangi bitim / taklif — a'zolarni boshqarish huquqi (boss/admin); da'vo (talab) ham; kartalar — hujjat yozish. «Tomonmi» bazada. */
    return ['yangi', 'taklif', 'taklif_bekor', 'talab', 'mehmon_chiqar'].includes(String(b.amal)) ? 'company.member.manage' : 'document.write';
  }
  /* Hujjat aylanishi: qaror/qabul/o'qildi belgisi qatnashchi tomonda ham bo'ladi (inspektor, texnadzor) — rol bazada tekshiriladi. */
  if (api === 'hujjat-aylanish') return method === 'GET' || ['zanjir_qaror', 'xat_qabul', 'bildirishnoma_oqildi'].includes(String(b.amal)) ? 'document.read' : 'document.write';
  /* Loyihachi/chizma: kirish chegarasi document.read; aniq capability (design.write/design.issue/document.write) bazada RPC birinchi qatorida. */
  if (api === 'loyihachi') return 'document.read';
  /* Loyiha-smeta-fakt solishtirma: kirish chegarasi smeta.read; yozuvda smeta.write bazada RPC birinchi qatorida. */
  if (api === 'loyiha-smeta') return 'smeta.read';
  /* Chizma sahifasini AI bilan o'qish (hisobli, tokenli): taklif yozadigan rol — smeta.write. */
  if (api === 'loyiha-ai-oqish') return 'smeta.write';
  /* Xom ekstraksiya keshi (R2): o'qish smeta.read, yozish smeta.write. */
  if (api === 'loyiha-ekstraksiya') return method === 'PUT' ? 'smeta.write' : 'smeta.read';
  /* Foto-dalil: kirish chegarasi fakt.read; aniq capability (fakt.write yoki self.work.write) bazada RPC birinchi qatorida. */
  if (api === 'foto-dalil' || api === 'foto-ai') return 'fakt.read';
  /* Fakt manbasi/prorab tasdig'i (WP-15): o'qish fakt.read, yozish fakt.write; kompaniya a'zoligi va huquq bazada ham tekshiriladi. */
  if (api === 'fakt-manba') return method === 'GET' ? 'fakt.read' : 'fakt.write';
  if (api === 'hujjat-nazorat' && method === 'POST' && MOLIYA_HUJJAT_AMALI.has(String(b.amal))) return 'document.write|financial.write';
  /* Smeta, F-2 va Forma 3 summalari: amal bo'yicha aniq huquq (bazadagi ba'zi funksiyalar faqat a'zolikni tekshiradi). Qolgan amallar o'z huquqini RPC da so'raydi. */
  if (api === 'hujjat-nazorat' && method === 'GET') return NAZORAT_OQISH[q.get('amal') || 'workbench'] ?? 'control.global.read'; // noma'lum amal hech qaysi kompaniya roliga ochilmaydi
  if (api.startsWith('hujjat')) return method === 'GET' || b.amal === 'royxat' ? 'document.read' : 'document.write';
  return 'document.read';
}

/** T4 (egasi 2026-10-21/22): o'chirilgan modul faqat YOZISHNI to'xtatadi. O'qish va PTO yadrosi (obyekt, smeta, Fakt,
 *  F2, Nakop, M-29) hech qachon modulga bog'lanmaydi — kompaniya o'z ma'lumotini doim ko'radi. */
export const YOZISH_MODULI: Readonly<Record<string, string>> = {
  'narx.write': 'module.narx', 'project.write': 'module.loyiha', 'financial.write': 'module.erp', 'cash.write': 'module.erp',
};
/** Nishon kompaniyalardan birida modul o'chirilgan bo'lsa — modul kodi; aks holda null. Holat noma'lum → null (fail-open). */
export function yopiqModul(permission: string, companyIds: readonly number[], off: Record<number, string[]> | undefined): string | null {
  const modul = YOZISH_MODULI[permission];
  if (!modul || !off) return null;
  return companyIds.some((id) => off[id]?.includes(modul)) ? modul : null;
}

export function cachedAuthority(ctx: { data?: unknown }) {
  const data = ctx.data as Record<string, unknown> | undefined;
  return data?.roleAuthority as import('./auth').Sess | undefined;
}
