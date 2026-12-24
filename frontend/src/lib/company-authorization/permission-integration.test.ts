import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataPermission, requestPermission, SCOPED_APIS } from '../../../functions/_shared/permission-policy';
import { PERMISSIONS } from './effective-authorization';
const root=resolve(process.cwd(),'..');
const read=(p:string)=>readFileSync(resolve(root,p),'utf8');
describe('role integration architecture',()=>{
  it('every API is scoped or has an explicit independently secured exception',()=>{
    /* Hujjat maydoni (shaxsiy maydon kompaniyasiz ishlaydi): aktor faqat sessiyadan; ruxsat/kvota t2_hm_* RPC lari ichida (deny-by-default, service_role). */
  /* schet, kompaniya-eksport: tashqi mustaqil himoya - sessiyadan actor + bazada a'zolik/rol tekshiruvi (t2_actor_kompaniya_azo_tekshir, _t2_boshqaruv_tekshir); egasi 2026-12-15 tasdiqladi */
const exceptions=new Set(['schet','kompaniya-eksport','hujjat-maydoni','hujjat-maydoni-ol','hujjat-maydoni-yukla','hujjat-maydoni-tozala','hujjat-yangila-tick','hujjat-buyruq','didox-webhook','t2-bridge','kirish','kirish-google','chiqish','royxat','royxat-ozi','royxat-email-kod','soglik','xato','kontekst-diag','catalog-release','norm-katalog','koef-katalog','hour-price-catalog','mash-katalog','narx-katalog','narx-katalog-nashr',
      /* superadminActor: har chaqiruvda bazada qayta tekshiriladi (r2-dublikat.test.ts — superadmin bo'lmasa 403, R2 ga tegmaydi). */
      'r2-dublikat',
      /* bitim-eshik (F7, E10): hisobsiz ikkinchi tomon — kirish huquqi imzolangan taklif tokeni/mehmon sessiya siri (bazada faqat sha256 xesh, muddatli, bekor qilinadi); qat'iy 3 amal, summa yo'q, bepul; limit bazada (bitim-eshik.test.ts). */
      'bitim-eshik',
      /* qulf: foydalanuvchi darajasidagi PIN/passkey (kompaniya resursi emas): har chaqiruvda sessiya (tekshir) + o'z foydalanuvchi_id si; siyosat_saqla control.company.write ni o'zi tekshiradi (qulf.test.ts, qulf-amal.test.ts). */
      'qulf',
      /* superadminActor: har chaqiruvda bazada qayta tekshiriladi (db-hajm.test.ts — superadmin bo'lmasa 403). */
      'db-hajm',
      /* AI salomatligi hisoboti: superadminActor (har chaqiruvda bazada qayta tekshiriladi, ai-salomatlik.test.ts - superadmin bo'lmasa 403); faqat o'qiydi, sonlar/kodlar. */
      'ai-salomatlik',
      /* AI baho (yoqdi/yoqmadi): actor FAQAT sessiyadan, kompaniya a'zoligi handlerda + t2_agent_scope_guard_v1 (SQL); matn saqlanmaydi; origin tekshiruvi (ai-baho.test.ts). */
      'ai-baho',
      /* «Kamchilik ayting»: /api/kamchilik — actor FAQAT sessiyadan, a'zolik + obyekt chizig'i t2_agent_scope_guard_v1 (SQL), foydalanuvchi faqat O'Z hisobotlarini ko'radi, kirish/rozilik/rate limit/audit bazada
         (kamchilik.test.ts, kamchilik-pglite.mjs). /api/kamchilik-triage — arxiv-tick kabi cron: X-Cron-Kalit (BILDIRISHNOMA_CRON_KALIT), sessiya yo'q, javobda faqat sonlar. */
      'kamchilik', 'kamchilik-triage',
      /* Tungi sovuq-arxiv cron (arxiv-tick.test.ts): X-Cron-Kalit (BILDIRISHNOMA_CRON_KALIT, doimiy vaqtli taqqoslash) - sessiya/kompaniya yo'q, faqat tizim ishi. */
      'arxiv-tick',
      /* Global immutable reference data, not tenant rows: session + pinned file whitelist;
         norm-library.test.ts proves auth fails closed before any R2 access. */
      'norm-library',
      /* C11 multipart audio: handler bounds the stream before parsing, refreshes roleAuthority,
         checks company membership/document.write/explicit deny and never writes stock.
         ombor-ovoz.test.ts proves unauthenticated/foreign/denied requests make no provider call. */
      'ombor-ovoz',
      /* OMBOR-BUYRUQ: omborchi yagona nuqtasi (web/Android/Telegram). Handler o'zi: roleAuthority + a'zolik + warehouse.write|document.write (yozish) /
         warehouse.read|write|document.read (o'qish) + modul holati + aniq rad; aktor FAQAT sessiyadan; RPC lar a'zolik/ruxsatni takror tekshiradi;
         yozish faqat HMAC tasdiq tokeni yoki aniq operation_id bilan. ombor-buyruq.test.ts: anonim/begona/o'qish-faqat/soxta token — hech narsa yozilmaydi. */
      'ombor-buyruq',
/* F2-BUYRUQ (Jarvis → smeta MCP vositalari): aktor faqat sessiyadan, a'zolik + write-command-policy capability (fail-closed);
yozish faqat dry_run preview → HMAC tasdiq tokeni (aktor/kompaniya/obyekt, 15 daqiqa, reja xeshi) bilan. f2-buyruq.test.ts. */
'f2-buyruq',
      /* «Telegram modeli» (2026-10-22): havola orqali qo'shilayotgan odam hali a'zo emas — middleware ruxsat ro'yxati qo'llanmaydi.
         Actor sessiyadan; a'zolik, company.member.manage, muddat, soni va cheklov — har RPC ichida bazada (ish-joyi.test.ts). */
      'ish-joyi',
      /* T6 (2026-10-22): mutaxassis hali a'zo emas — xizmat taklifi, profil. Actor sessiyadan; har RPC bazada tekshiradi (mutaxassis.test.ts). */
      'mutaxassis',
      /* P1 topshiriq (2026-10-24): ijrochi usta fakt.write ga ega emas - bitta middleware ruxsati mos kelmaydi. Actor sessiyadan;
         a'zolik, rol, tomon, aloqa va o'tish qoidalari har RPC ichida (t2_topshiriq_contract.sql, topshiriq.test.ts). */
      'topshiriq',
      /* Akkaunt markazi (2026-10-26): faqat SESSIYA egasining o'z profili/paroli/sessiyalari/hisob birlashtirish — kompaniya
         ma'lumoti yo'q. Actor faqat sessiyadan (body'dan hech qachon); origin tekshiruvi, parol/birlashtirish urinish limiti;
         har RPC bazada actor faolligini tekshiradi (profil.test.ts, 20261110200000_t2_profil_xavfsizlik_v1.acceptance.sql). */
      'profil',
      /* Qurilma-sessiyalar o'z-o'ziga xizmat (2026-12-03): /api/sessiyalar - FAQAT SESSIYA egasining o'z qurilmalari (kompaniya ma'lumoti yo'q). Actor faqat sessiya cookie'sidan (BFF bearer -> cookie), tanadan hech qachon;
         POST: origin/Sec-Fetch-Site tekshiruvi + operation_id; joriy qurilma BFF dan (bffDeviceId); begona/yo'q qurilma bir xil DEVICE_NOT_FOUND; token/hash/IP qaytmaydi (sessiyalar.test.ts; acceptance 20270203000900). */
      'sessiyalar',
      /* Email kod bilan kirish/ro'yxat (2026-10-26): login'dan OLDINGI ochiq nuqta (kirish/kirish-google kabi) — sessiya yo'q.
         Kod HMAC xeshi, 10 daqiqa, 5 urinish, email/IP limitlari bazada; origin tekshiruvi (kirish-email.test.ts). */
      'kirish-email',
      /* Emailsiz kirish (2026-11-13): /api/kirish-taklif — 'qabul' KIRMASDAN (kod/havola xeshi, SQL da bir martalik/limit), 'yarat/royxat/bekor/ulash' —
         actor faqat sessiyadan + roleAuthority, huquq SQL da (company.member.manage | hr.write; kadr faqat dala rollari). /api/kirish-telegram — KIRMASDAN:
         nonce + brauzer siri xeshi, bot kontakti (contact.user_id == from.id). Ikkalasi KIRISH_*_YOQILGAN sozlamasi bilan o'chiriladi; origin tekshiruvi
         (kirish-taklif.test.ts, kirish-telegram.test.ts; acceptance 20261217200000). */
      'kirish-taklif', 'kirish-telegram',
      /* Ilova (Android WebView) kirishi (2026-11-15): /api/ilova-kirish. 'bilet' — faqat amaldagi sessiya cookie'si bilan (tekshir, yo'q -> 401),
         bilet sessiya tokeniga + brauzer siri xeshiga bog'langan (HMAC, qisqa muddat); 'almash' — bir martalik bilet + ilova siri (xesh mos bo'lsa)
         bilan sessiya o'rnatadi. Origin tekshiruvi; actor/tenant ma'lumoti o'qilmaydi (ilova-bilet.test.ts). */
      'ilova-kirish',
 /* Foydalanuvchi o'z ilova tanlovi (pin/tartib; 2026-11-15): actor FAQAT sessiyadan, a'zolik SQL da (t2_modul_tanlov_*_v1 AZO_EMAS), faqat o'z qatori; ruxsat/modul holatini o'zgartirmaydi (modullarim.test.ts). */ 'modullarim',
      /* Sozlamalar markazi (2026-10-26): kompaniya sozlamalari (imzo tomonlari, hujjat dizayni, F2 tasdiq rejimi). Actor sessiyadan;
         o'qish company.read, yozish company.profile.update — har RPC ichida t2_effective_authorization_v1 (kompaniya-sozlama.test.ts). */
      'kompaniya-sozlama',
      /* Yuk birjasi (2026-11-04): faqat sessiya + masofa hisobi (kompaniya ma'lumotiga tegmaydi); O'zbekiston ramkasi, foydalanuvchi bo'yicha 30/daqiqa limit, kalit mijozda yo'q (yuk-marshrut.test.ts). */
      'yuk-marshrut',
      /* Bozor P1 (2026-11-12): /api/bozor — actor sessiyadan, faqat t2_bz_* RPC oq ro'yxati (functions/_shared/bozor.ts); a'zolik/procurement.* va egalik RPC ichida (acceptance 20261216500000).
         /api/bozor-ochiq — KIRMASDAN GET, faqat faol e'lon va e'lon qilingan maydonlar (t2_bz_ochiq_*); /api/bozor-rasm — foto: POST sessiya + o'z prefiksi, GET faqat faol e'longa biriktirilgan kalit. */
      'bozor', 'bozor-ochiq', 'bozor-rasm',
      /* Tender ochiq rejim (2026-11-12): /api/tender-ochiq — KIRMASDAN GET, faqat doira='ochiq' va holat='elon' lot, narxsiz (t2_tn_ochiq_*); /api/tender-p1 — sessiya, faqat t2_tn_* RPC oq ro'yxati (functions/_shared/tender-ochiq.ts); a'zolik, procurement ruxsati va muhr RPC ichida (acceptance 20261216510000). */
      'tender-ochiq', 'tender-p1',
      /* Uy sotish ochiq sahifasi (2026-12-14, egasi chatda ruxsat berdi): /api/uy-ochiq — KIRMASDAN GET, R2 snapshot, shaxsiy ma'lumot yo'q, sotilgan birlik narxsiz;
         /api/uy-ochiq-lid — POST faqat service_role RPC orqali, rozilik majburiy, rate limit, honeypot, ixtiyoriy Turnstile (functions/_shared/uy-ochiq.ts). */
      'uy-ochiq', 'uy-ochiq-lid',
      /* Ochiq /narx sahifasi (2026-12-15): /api/narx-ochiq — KIRMASDAN GET, faqat o'qish, t2_token_paket dan oq ro'yxat maydonlari (kod, nom, token, narx_som);
         placeholder=true bo'lsa raqam umuman qaytmaydi, tenant ma'lumoti yo'q (functions/_shared/narx-ochiq.test.ts). */
      'narx-ochiq',
      /* Yuk tashish P1 (2026-11-12): actor sessiyadan; faqat t2_yb_* RPC oq ro'yxati (functions/_shared/yuk-tashish.ts); a'zolik/ruxsat/tenant RPC ichida (acceptance 20261216400000); yuk-dalil — kichik rasm, faqat o'z R2 prefiksi. */
      'yuk-tashish', 'yuk-dalil',
      /* Shaxsiy imzo (2026-12-18, ADR_SHAXSIY_IMZO): /api/imzo - actor FAQAT sessiyadan, origin tekshiruvi; kalit egasi, a'zolik (hujjat kompaniyasi yoki taqdim/aloqa yo'li),
         vakolat va zanjir har RPC ichida bazada; imzo bazaga yozilishidan OLDIN ochiq kalit bilan tekshiriladi (imzo.test.ts). /api/imzo-ochiq - KIRMASDAN GET: token (128 bit) bo'yicha,
         summa/fayl nomi/mazmun qaytmaydi, topilmasa bir xil 404, IP bo'yicha tezlik cheklovi (imzo.test.ts, imzo-nashr.test.ts; acceptance 20261218000000). */
      /* /api/imzo-kod (C4, 04.12) - KIRMASDAN GET: qisqa imzo kodi bo'yicha, ochiq javob imzo-ochiq bilan bir xil (summa/id/token yo'q), bir xil 404, IP bo'yicha 30/daq + topilmagan 10/10 daq (imzo-kod.test.ts; acceptance 20270204001000). */
      'imzo', 'imzo-ochiq', 'imzo-kod',
      /* Texnadzor tekshiruvi (2026-11-19): /api/tekshiruv - actor FAQAT sessiyadan, origin tekshiruvi, tezlik cheklovi. Kirish nashr tokeni (QR, 128 bit) bilan: token topilmasa/shakli noto'g'ri bo'lsa 404;
         HAR amalda (o'qish ham, yozish ham) RPC ichida rol tekshiriladi (_t2_tekshiruv_rol_v1: hujjat kompaniyasi a'zosi | buyurtmachi/texnadzor tomon granti | PTO bergan muddatli bir martalik kod);
         begona kompaniya/rol - 403. Texnadzor F-2 ga yozmaydi, faqat taklif (tekshiruv.test.ts; acceptance 20270119000100). */
      'tekshiruv',
      /* Hujjat paketi (2026-11-19): /api/hujjat-paket - actor FAQAT sessiyadan (sessiyaAktor). O'zi ma'lumot o'qimaydi: ro'yxat, token holati va
         hujjat yasash o'sha sessiya bilan hujjat-maydoni / sb / hujjat-yarat handlerlari orqali (har biri kompaniya a'zoligini o'zi tekshiradi).
         R2 dagi tayyor paket kaliti aktorga bog'langan (paket/u<aktor>/...), begona aktor - 404, muddati 15 daqiqa (hujjat-paket-yig.test.ts). */
      'hujjat-paket',
      /* Bildirishnoma yetkazish (2026-11-05): sessiyasiz FON ISHI (GitHub Actions). Kirish faqat X-Cron-Kalit == BILDIRISHNOMA_CRON_KALIT
         (sozlanmagan → 503, noto'g'ri → 403); kompaniya ma'lumoti qaytmaydi, faqat service_role navbat RPC lari (bildirishnoma-yetkaz.test.ts). */
      'bildirishnoma-yetkaz',
      /* Faollashtirish eslatmasidan chiqish (2026-12-15): emaildagi havola, sessiyasiz. Kirish faqat HMAC imzo (SESSIYA_KALIT, doimiy vaqtli taqqoslash; noto'g'ri -> 400);
         faqat shu foydalanuvchining eslatma bayrog'ini o'chiradi (service_role RPC), ma'lumot qaytmaydi (faollik-nudge.test.ts); egasi 2026-12-15 tasdiqladi. */
      'faollik-ochir',
      /* AI ishchilar fon bajaruvchisi (2026-11-13): sessiyasiz FON ISHI (GitHub Actions). Kirish faqat X-Kuzatuv-Kalit == KUZATUV_KALIT (>=24 belgi; sozlanmagan -> 503, noto'g'ri -> 401);
         javobda faqat sonlar; model chaqiruvi aiHisobli orqali (limit/hamyon), ish aktori — ishchini yoqqan odam, ruxsat har qadamda bazada qayta tekshiriladi (ai-ishchi.test.ts). */
      'ai-ishchi-bajar',
      /* Tajriba indeksi (2026-11-16): /api/tajriba-indeks - GET, sessiya majburiy (tekshir, yo'q -> 401). Global qatlam faqat k-anonim sonlar (R2 oq ro'yxat nomlari);
         kompaniya qatlami (kompaniya_id) faqat shu kompaniya a'zosi yoki superadmin uchun (aks holda 403); holat/kursor fayllari hech qachon berilmaydi (src/lib/smeta-ai/tajriba-indeks.test.ts).
         /api/tajriba-tick - sessiyasiz tungi FON ISHI (GitHub Actions): faqat X-Cron-Kalit == BILDIRISHNOMA_CRON_KALIT (sozlanmagan -> 503, noto'g'ri -> 403);
         javobda faqat sonlar, bazadan faqat o'qiydi (_shared/tajriba-tick.test.ts). */
      'tajriba-indeks', 'tajriba-tick',
      /* Suhbat (messenjer) BFF (2026-12): /api/suhbat (POST) va /api/suhbat-ws (WebSocket GET) — aktor FAQAT sessiyadan (sessiyaOl; yo'q -> 401),
         faol kompaniyalar roleAuthority (yangi DB vakolati) dan; tanadagi actor/kompaniyaga ishonilmaydi; kimlar bilan suhbat — t2_suhbat_hamroh_ruxsat_v1 (umumiy faol kompaniya).
         Cookie so'rovlarida CSRF/Origin tekshiruvi (originYaroqli); kompaniya-doirali permission kerak emas (shaxsiy muloqot). Xabar matni bazaga yozilmaydi (suhbat.test.ts). */
      'suhbat', 'suhbat-ws', 'suhbat-media', /* fayl va surat: aktor FAQAT sessiyadan, suhbat a'zoligi serverda tekshiriladi (egasi tasdig'i 23.12.2026) */
      /* F3 push (2026-12): /api/signal-tick - sessiyasiz ICHKI chaqiruv (Postgres pg_net): faqat X-Push-Kalit == PUSH_KALIT (>=24 belgi; sozlanmagan -> 503, noto'g'ri -> 403),
         doimiy vaqtli taqqoslash; signal MA'LUMOTSIZ (faqat turi), kompaniya ma'lumoti qaytmaydi, bazaga murojaat yo'q (signal-tick.test.ts). */
      'signal-tick',
      /* Kompaniya taklif onboarding (2026-12-03, KOMPANIYA-ONBOARDING-20261203): /api/kompaniya-taklif - actor FAQAT sessiyadan, origin tekshiruvi (CSRF); ochiq kod bazaga YOZILMAYDI (faqat SHA-256 xesh),
         kod javobda bir marta; a'zolik/boshqaruvchi roli/INN/tenant/tezlik cheklovi/operation_id har RPC ichida bazada (supabase/tests/kompaniya-taklif-pglite.mjs, functions/api/kompaniya-taklif.test.ts). */
      'kompaniya-taklif',
      /* /api/qr-holat - faqat GET, sessiya ixtiyoriy: token (128 bit) bo'yicha holat; summa qaytmaydi, topilmasa bir xil 404, IP bo'yicha 30/daq (qr-holat.test.ts). Egasi tasdig'i 23.12.2026. */
      /* /api/xarita: sessiya majburiy (yo'q -> 401), kompaniya ma'lumotiga tegmaydi; GET brauzer kalitini (superadminga hisobni ham) beradi, server kaliti chiqmaydi; POST 20/daqiqa va kunlik chegara (google-marshrut.test.ts). */
      'xarita',
      'qr-holat']);
    const routes=readdirSync(resolve(root,'frontend/functions/api')).filter(n=>n.endsWith('.ts')&&!n.endsWith('.test.ts')&&!n.startsWith('_')).map(n=>n.slice(0,-3));
    expect(routes.filter(n=>!SCOPED_APIS.has(n)&&!exceptions.has(n))).toEqual([]);
  });
  it('all named write actions classify to a known permission; platform writes stay platform-only',()=>{
    const actions=[...read('frontend/functions/api/sb-yoz.ts').matchAll(/^  (\w+): \{ rpc:/gm)].map(m=>m[1]);
    expect(actions.length).toBeGreaterThan(100);
    for(const action of actions) expect(PERMISSIONS).toContain(dataPermission(action,true));
    expect(dataPermission('platforma_narx_manba_yoz',true)).toBe('control.global.write');
    expect(dataPermission('faktura_yoz',true)).toBe('financial.write');
    expect(dataPermission('fakt_yoz_v2',true)).toBe('fakt.write');
    expect(dataPermission('t2_faktura',false)).toBe('financial.read');
    expect(dataPermission('t2_fakt',false)).toBe('fakt.read');
    expect(dataPermission('t2_akt_reestr',false)).toBe('f2.read');
  });
  it('SQL and UI expose exactly the same company permission catalog',()=>{
    // Eng oxirgi (rollback emas) t2_permission_catalog_v2 ta'rifi — SQL va UI katalogi har doim bir xil bo'lishi shart.
    const MARKER='create or replace function public.t2_permission_catalog_v2()';
    const latest=readdirSync(resolve(root,'supabase/migrations')).filter(n=>n.endsWith('.sql')&&!n.includes('.rollback.')&&!n.includes('.acceptance.')).sort()
      .filter(n=>read('supabase/migrations/'+n).includes(MARKER)).pop()!;
    expect(latest).toBeTruthy();
    const sql=read('supabase/migrations/'+latest);
    const catalog=sql.slice(sql.indexOf('create or replace function public.t2_permission_catalog_v2()'),sql.indexOf('create or replace function public.t2_role_permissions_v2'));
    const codes=[...catalog.matchAll(/'([a-z0-9_.]+)'/g)].map(m=>m[1]);
    expect(codes.sort()).toEqual(PERMISSIONS.filter(p=>!p.startsWith('control.global')).sort());
  });
  it('20 native bindings change only permission guards, not financial/history/business logic',()=>{
    const forward=read('supabase/migrations/20261017100629_t2_individual_permission_constructor_v2.sql');
    const rollback=read('supabase/migrations/20261017100629_t2_individual_permission_constructor_v2.rollback.sql');
    const names=[...forward.matchAll(/-- (t2_\w+): /g)].map(m=>m[1]); expect(names).toHaveLength(20);
    function body(text:string,name:string) {
      const start=text.indexOf('CREATE OR REPLACE FUNCTION public.'+name+'(');
      const open=text.indexOf('AS $function$',start); const end=text.indexOf('$function$',open+13);
      expect(start).toBeGreaterThan(-1);expect(end).toBeGreaterThan(open);
      return text.slice(open+13,end);
    }
    const compact=(s:string)=>s.replace(/\s+/g,' ').trim();
    for(const name of names){
      let patched=body(forward,name);
      expect(patched).toContain('perform public.t2_require_permission_v2');
      patched=patched.replace(/\s*perform public\.t2_require_permission_v2\([^;]*\);/g,'');
      patched=patched.replace(/ and not public\.t2_permission_allowed_v2\([^\n]*?\) then/g,' then');
      expect(compact(patched),name).toBe(compact(body(rollback,name)));
    }
  });
  it('read-only and write lifecycle transitions remain separate',()=>{
    expect(requestPermission('sb-yoz','POST',{amal:'akt_lifecycle_transition_v1',to_status:'cancelled'},new URLSearchParams())).toBe('f2.cancel');
    expect(requestPermission('sb-yoz','POST',{amal:'akt_lifecycle_transition_v1',to_status:'submitted'},new URLSearchParams())).toBe('f2.prepare');
    expect(requestPermission('sb-yoz','POST',{amal:'akt_lifecycle_transition_v1',to_status:'approved'},new URLSearchParams())).toBe('f2.approve');
  });
});
