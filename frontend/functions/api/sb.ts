/**
 * sb.ts — SUPABASE'DAN FAQAT O'QISH DARCHASI (Tizim_02: baza — haqiqat manbai)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ⚠️ QAT'IY CHEKLOVLAR — bu darcha ATAYLAB tor:
 *   1) FAQAT O'QISH. Yozish — `/api/sb-yoz` (RPC, aktor va ruxsat RPC ichida).
 *   2) Jadval/ko'rinish OQ RO'YXATI (`RUXSAT_JADVALLAR`) + har biriga izolyatsiya
 *      siyosati (`_shared/tenant-oqish.ts` OQISH_SIYOSATI) — ikkalasi teng (test).
 *      `soro` — oq ro'yxatdagi `stable` RPC'lar (`t2_<soro>`), tenant turi bilan.
 *   3) Sessiya MAJBURIY. 4) `service_role` kaliti FAQAT serverda.
 *
 * SO'ROV:
 *   POST /api/sb
 *   { "jadval": "t2_obyekt", "filtr": "kompaniya_id=eq.17", "ustunlar": "id,nom", "limit": 500 }
 *   { "soro": "pul_tahlil_v2", "kompaniya_id": 17 }
 *
 * JAVOB:
 *   { ok: true, qatorlar: [...], soni: 1234, ms: 87 }
 *   { ok: false, error: "..." }
 */
import { tokenHolatTozala, obunaHolatTozala, obunaRejalarTozala, obunaYukTozala } from '../_shared/tizim-maxfiy';
import { narxNiqob, oynaJadval } from '../_shared/oyna-narx';
import { cachedAuthority, hajmOqishi, hajmUstunlari, muqobilRadmi, oqishRuxsati } from '../_shared/permission-policy';
import { PRETENZIYA_OQISH, pretenziyaOqiydimi, pretenziyaSoromi } from '../_shared/pretenziya-yuk';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { xavfsizUpstream } from '../_shared/xato';
import { azoKompaniyalar, oqishQarori, rpcKompaniyasi } from '../_shared/tenant-oqish';
import { ilovaDarvozasi } from '../_shared/ilova-darvoza';
import { soroIlovasi } from '../../src/lib/ilova/ilovalar';
import { roleAuthority, ruxsatBormi, sessiyaYaroqsizmi, yaroqsizSessiyaJavob } from '../_shared/role-authority';
import { boshlangichReja, oraliqgaQosh, prefiksYigi, qaytaBol } from '../_shared/kalit-oraliq';
/* Ota yozuv kompaniyasi (60 s kesh) — `_shared/ota-kompaniya` (obyekt-paket.ts bilan umumiy). */
import { otaKompaniyasi } from '../_shared/ota-kompaniya';
import { f2OgohMatnBilan } from '../_shared/f2-ogoh-matn';
import { versiyaFiltri } from '../_shared/versiya-oqish';
import { DALA_DOIRA_USTUNI, biriktirilganObyektlar, dalachimi, dalaYopiqJadval, dalaYopiqSoro, doiraFiltri, pulBoyichaSoro, pulsiz } from '../_shared/dala-doira';
import { pulYashirish, soroPulTozala } from '../_shared/pul-yashirish';
import { jsonPulsiz, NARXLI_SOROLAR, narxsizReja, pulKorinadi } from '../_shared/narxsiz-korinish';
import { transportOqishi, transportPulTozala } from '../_shared/transport-oqish';
import { texnikaTamirOlYuki } from '../_shared/texnika-tamir';

/* Faqat shu jadvallar o'qiladi. Yangi jadval kerak bo'lsa SHU YERGA va `_shared/tenant-oqish.ts` dagi
   OQISH_SIYOSATI ga (aniq izolyatsiya siyosati bilan) qo'shiladi — ikkalasi bir xil bo'lishi testda majburiy.
   «hamma jadval ochiq» holatiga hech qachon o'tmaymiz. */
const RUXSAT_JADVALLAR = new Set([
  /* ── TIZIM_01 ko’zgusi (eski) — 2026-10-02: faqat superadmin (Tezlik sinovi); kompaniya ustuni yo'q.
     Ishlatilmaydigan eski jadvallar (oylik_f2, narxlar, akt, …) ro'yxatdan olib tashlandi. ── */
  'v_sklad_nomlar',  // holat/obyektlar (TIZIM_01 ko'zgusi) 2026-10-06 bazadan o'chirildi
  /* ── TIZIM_02 (t2_) — BU YERDA BAZA HAQIQAT MANBAI ──
     Tizim_02 sahifalari FAQAT shu jadvallarni o’qiydi. Eski ko’zgu
     jadvallariga (yuqoridagilar) ular MUROJAAT QILMAYDI — aks holda
     ikki tizim ma’lumoti aralashib, qaysi raqam qayerdan kelgani
     bilinmay qoladi. */
  't2_kompaniya', 't2_obyekt', 't2_obyekt_jami', 't2_daraxt', 't2_qator',
  't2_narx', 't2_manba', 't2_ozgarish', 't2_sozlama',
  /* F2 / FAKT (E bosqichi) */
  't2_akt', 't2_akt_qator', 't2_akt_reestr', 't2_shartnoma_bog_kompaniya', 't2_qator_holat', 't2_faktura', 't2_ish_turi', 't2_shaxsiy_smeta',
  't2_grafik_holat', 'v_boss_init', 'v_boss_data',
  't2_birja_rfq', 't2_birja_taklif', 't2_sklad_qoldiq', 't2_sklad_harakat', 't2_narx_kuzatuv', 't2_m29_hujjat',
  /* NARXLAR MARKAZI — hammasi FAQAT O'QISH uchun ko'rinishlar.
     `t2_narx_qol_xavf` — odamning qo'lda tuzatgan narxi himoyasiz
     qolgan qatorlar; u BO'SH bo'lishi kerak. */
  't2_narx_markaz', 't2_topilmaganlar', 't2_narx_qol_xavf',
  /* F2/FAKT TAHLIL - Sheets skanlash o'rniga bazadan aggregatsiya */
  't2_f2_kat_oy', 't2_f2_tafsilot',
  /* VIBORKA — har obyektga xos material tanlash/xarid nazorati
     (2026-08-25: umumiy Sheets hujjatidan Tizim_02 ga ko'chirildi) */
  't2_viborka', 't2_viborka_qabul', 't2_viborka_holat',
  /* ШАРТНОМА + НАКРУТКА */
  't2_shartnoma', 't2_shartnoma_bog', 't2_nakrutka', 't2_qoshimcha_ish',
  't2_obyekt_nakrutka',
  /* БУХГАЛТЕРИЯ — to'lov/xarajat + hisoblangan ko'rishlar (2026-08-25) */
  't2_tolov', 't2_xarajat', 't2_bux_dashboard', 't2_debitor_aging', 't2_bux_umumiy',
  /* АОСР — yashirin ishlar akti (2026-08-27, hujjat domeni) */
  't2_aosr_reestr', 't2_aosr_coverage', 't2_aosr_qator_holat',
  /* AOSR natural-hajm qamrovi (#969, «222/302 dona yopildi»): yengil agregat, qobiq Obyekt → Hujjatlar belgisi uchun (FAQAT O'QISH, view). */
  't2_aosr_natural_qamrov_v1',
  /* Ijro hujjatlari v2 (2026-10-01): АОСР blank maydonlari, laboratoriya, logo */
  't2_aosr_reestr_v2', 't2_aosr_hodisa_v1', 't2_aosr_bog', 't2_lab_protokol_reestr', 't2_kompaniya_logo',
  /* Nakrutka podval konstruktori (2026-10-01) */
  't2_nakrutka_podval_royxat',
  /* Narx manbalari va dalil (2026-10-01) */
  't2_narx_manba_royxat', 't2_narx_manba_qator', 't2_narx_taklif', 't2_narx_dalil_holat',
  /* Platforma katalogi (egasi 2026-10-02: bir marta, hamma kompaniya uchun) — faqat platforma qatorlari. */
  't2_platforma_narx_manba', 't2_platforma_narx_manba_qator',
  /* Протокол согласования цен (2026-10-03). */
  't2_narx_protokol_royxat', 't2_narx_protokol_qator',
  /* Smeta versiyasi → farq → da'vo (PTO-CORE-001, 2026-10-26): tashqi versiya, pozitsiyalar, moslik/qaror, da'vo o'qish modeli. */
  't2_smeta_versiya', 't2_smeta_versiya_pozitsiya', 't2_smeta_versiya_moslik', 't2_smeta_versiya_dava',
  /* Smeta CONST qator muhri farqi — jadval emas, faqat `qator_muhr_farq_obyekt_v1` RPC orqali o'qiladi (2026-12-14). */
  /* KORZINKA — bekor qilingan obyekt/smeta/sklad harakat (3 jadval
     birlashgan VIEW — `holat='bekor'`, is_deleted EMAS). */
  't2_korzinka',
  /* AUDIT & LOGLAR (2026-08-27, Antigravity SQL + Claude qo'llagan) */
  't2_audit_reestr',
  /* MUSTAQIL RESURSLAR (M:N) — sklad/kadr/texnika bitta obyektga emas,
     junction jadval orqali bir nechta obyektga bog'lanadi (2026-08-27,
     Antigravity SQL + Claude qattiqlashtirgan). */
  't2_sklad_royxat', 't2_kadr_royxat', 't2_texnika_royxat',
  /* LOYIHA (Project) — Kompaniya→Loyiha→Obyekt oraliq bosqichi
     (2026-08-27, MASTER_REJA_ENTERPRISE_OS.md FAZA-oldi ustuvor
     bo'shliq: "32 gektar, 40 obyekt, bitta park" guruhlash). */
  't2_loyiha_royxat',
  /* Polimorfik tashkilot bog'lanishi (MASTER_REJA band 1, 2026-08-28):
     har loyiha uchun qatnashchilar (kompaniya YOKI kontragent + rol)
     bitta jsonb_agg'da — zero re-fetch. */
  't2_loyiha_qatnashchilar_royxat',
  /* KONTRAGENTLAR (B2B Reestr) — biznes hamkorlar adress daftari,
     t2_kompaniya (tizim tenant'lari) EMAS (2026-08-27). */
  't2_kontragent_royxat',
  /* A'ZOLIK (Xodimlar va Rollar) — kompaniya a'zolari ro'yxati
     (foydalanuvchi + rol), 2026-08-28. */
  't2_azolik_royxat',
  /* MATERIAL ALIASLARI — AI semantik qidiruv poydevori (2026-08-28,
     MASTER_REJA_ENTERPRISE_OS.md "0-A" tahlili). "M200"/"Бетон М200"/
     "М-200" bitta kanonik nom_key'ga ishora qiladi. */
  't2_material_alias_royxat',
  /* ZAYAVKA (ta'minot) — auditda topilgan bo'shliq yopildi (2026-08-28):
     `t2_erp_taminot` jadvali bor edi, lekin `t2_erp_amal` RPC bazada
     UMUMAN yo'q edi → yozish 404 berardi. */
  't2_zayavka_royxat',
  /* USTA «Bugun» qoralamalari (20261214300000) — prorab/PTO «Tasdiqlash kutilmoqda» ro'yxati. */
  't2_usta_fakt_qoralama',
  /* HODISA LENTASI — rahbar «nima sodir bo'ldi» ni ko'radi.
     `t2_audit_log` ga endi TRIGGER yozadi; avval 0 qator edi, chunki
     `t2_audit_yoz` ni hech kim chaqirmasdi (auditda qayd etilgan). */
  't2_hodisa_lenta',
  /* PAPKA TUZILMASI — Drive va mindmap AYNI manbadan o'qiydi. */
  't2_papka_daraxt', 't2_hujjat_turi',
  /* OVERBILLING RADORI (MASTER_REJA FAZA 5, band 50, 2026-08-28):
     F2 faktdan yoki (manfiy bo'lmagan) smetadan oshib ketgan qatorlar —
     FAQAT ko'rish uchun, yozishda bloklanmaydi (foydalanuvchi qarori:
     "faqat ogohlantirish"). */
  't2_overbilling_radar',
  /* MARKAZIY SKLAD KONSOLIDATSIYASI (2026-08-28, foydalanuvchi
     ko'rsatmasi — "20+ obyekt, bitta markaziy sklad, umumiy ostatka
     ko'rinishi kerak"): bitta markaziy skladga bog'langan (t2_sklad_bog)
     BARCHA obyektning haqiqiy qoldig'ini material bo'yicha yig'adi. */
  't2_sklad_konsolidatsiya',
]);

/** Bitta `/api/sb` o'qishining vaqt byudjeti (ms). Oshsa — log + `sekin: true`. */
const TEZLIK_BYUDJETI_MS = 3000;

export const onRequestPost: PagesFunction<{
  SUPABASE_URL: string; SUPABASE_KEY: string; SESSIYA_KALIT: string;
}> = async (ctx) => {
  const t0 = Date.now();
  try {
    const secret = ctx.env.SESSIYA_KALIT;
    let sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), secret);
    if (!sess) {
      return Response.json({ ok: false, error: 'Кириш талаб қилинади' }, { status: 401 });
    }

    if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) {
      return Response.json({
        ok: false,
        error: 'Supabase sozlanmagan. Cloudflare Pages → Settings → ' +
               'Environment Variables ga SUPABASE_URL va SUPABASE_KEY qo\'shing.',
        sozlanmagan: true,
      });
    }

    const tekshirilgan = sess;
    sess = cachedAuthority(ctx) ?? await roleAuthority(sess, ctx.env);
    if (!sess && sessiyaYaroqsizmi(tekshirilgan)) return yaroqsizSessiyaJavob();
    if (!sess) return Response.json({ ok: false, code: 'AUTHORITY_UNAVAILABLE', error: 'Joriy ruxsatlarni tekshirib bo‘lmadi. Qayta urinib ko‘ring.' }, { status: 503 });

    const so = await ctx.request.json<{
      jadval?: string; filtr?: string; ustunlar?: string;
      tartib?: string; limit?: number;
      /* Smeta versiyasi (2026-10-29): t2_qator sukut — faqat faol; 'tarix' — aniq opt-in (F2/fakt tarixi, eksport). */
      versiya?: string;
      soro?: string; obyekt_id?: number; kompaniya_id?: number; akt_id?: number; job_id?: number;
      shartnoma_id?: number;
      /* pul_tahlil_v2 (2026-10-24) */
      davr_gacha?: string; davr_dan?: string; dalil_kat?: string; dalil_turi?: string;
      /* ABC kutubxona qidiruvi (2026-10-01). */
      q?: string; kat?: string; items?: Array<{ nom?: string; birlik?: string }>;
      /* C11 ombor kirimi ro'yxati (2026-10-29). */
      sklad_id?: number; offset?: number;
    }>();

    /* Ilova darvozasi (ekotizim P1): o'chirilgan ilovaning o'qish so'rovlari serverda rad etiladi. */
    const ilovaRad = await ilovaDarvozasi(ctx.env, sess, soroIlovasi(so.soro), so.kompaniya_id);
    if (ilovaRad) return ilovaRad;

    if (sess.permissionsByCompany && sess.rol!=='superadmin') {
      /* Pretenziya: middleware dagi umumiy document.read ustiga document.write yoki financial.read (usta, ombor, mexanik matnni ko'rmaydi). */
      const permission=pretenziyaSoromi(so.soro)?PRETENZIYA_OQISH:transportOqishi(so.soro)??(so.soro?oqishRuxsati({soro:so.soro,bolim:(so as { bolim?: unknown }).bolim},String(so.jadval||so.soro)):oqishRuxsati(so));
      sess={...sess,kompaniyalar:sess.kompaniyalar?.filter(a=>ruxsatBormi(sess!.permissionsByCompany![a.kompaniya_id],permission)&&!muqobilRadmi(permission,sess!.explicitDenialsByCompany?.[a.kompaniya_id]))};
      /* Yana tor: document.write laborant va ekspertda ham bor, shuning uchun faqat pretenziya yozadigan odam yoki financial.read. */
      if (pretenziyaSoromi(so.soro)) sess={...sess,kompaniyalar:sess.kompaniyalar?.filter(a=>pretenziyaOqiydimi(sess!.permissionsByCompany![a.kompaniya_id],a.rol))};
      if (pretenziyaSoromi(so.soro) && !sess.kompaniyalar?.some(a=>a.kompaniya_id===Number(so.kompaniya_id))) return Response.json({ ok: false, code: 'PERMISSION_DENIED', error: 'Pretenziyalarni ko‘rishga ruxsat yo‘q.' }, { status: 403 });
    }

    /* Dala odami (usta, brigadir): pul mazmunli yoki aktorsiz o'qish RPC lari yopiq (_shared/dala-doira.ts). */
    if (so.soro && dalaYopiqSoro(String(so.soro))) {
      const k = Number(so.kompaniya_id) || (so.obyekt_id ? await otaKompaniyasi(ctx.env, 't2_obyekt', Number(so.obyekt_id)).catch(() => null) : null);
      if (k ? dalachimi(sess, k) : azoKompaniyalar(sess).some((x) => dalachimi(sess, x))) return Response.json({ ok: false, code: 'PERMISSION_DENIED', error: 'Bu ma’lumot uchun ruxsatingiz yo‘q.' }, { status: 403 });
    }

    /* ══════════ O'QISH-RPC (AI konteksti) ══════════════════════════════
     * ⚠️ ATAYLAB O'TA TOR: bu yerda faqat SANAB O'TILGAN, FAQAT O'QIYDIGAN
     * funksiyalar. Ixtiyoriy RPC nomi qabul QILINMAYDI — aks holda bu
     * o'qish eshigi jimgina yozish eshigiga aylanardi.
     *
     * Nega kerak: AI ga bitta obyekt bo'yicha to'liq kontekst kerak
     * (jami, kategoriya, ogohlantirishlar). Buni jadval-jadval o'qib
     * frontendda yig'ish — aynan Tizim_01 dagi sekin yo'l. Postgres
     * hammasini bitta chaqiruvda beradi.
     *
     * Rol: `boss`/`rahbar` ham CHAQIRA OLADI — bu faqat o'qish. */
    if (so.soro) {
      const OQISH_RPC: Record<string, 'obyekt' | 'kompaniya' | 'obyekt_kompaniya' | 'obyekt_actor' | 'obyekt_kompaniya_actor' | 'obyekt_paket_actor' | 'akt_actor' | 'job_actor' | 'kompaniya_actor' | 'akt_kompaniya_actor' | 'shartnoma_actor' | 'tizim_actor'> = {
        ai_kontekst: 'obyekt',
        ai_umumiy: 'kompaniya',
        /* ⚡ 2026-08-28: mindmap butun grafni (tugunlar + bog'lanishlar)
           BITTA chaqiruvda oladi — jadval-jadval o'qish o'rniga. */
        mindmap_grafi: 'kompaniya',
        mindmap_grafi_v2: 'kompaniya',
        /* 2026-11-11 (mindmap 2-bosqich): odamlar + ko'rish doirasi — actor SESSIYADAN (p_actor_id), a'zolik shu yerda tekshiriladi. */
        mindmap_grafi_v4: 'kompaniya_actor',
        hodisa_obyekt_lenta: 'obyekt_kompaniya',
        /* T2-REAL-PARK-LRV-VERTICAL-SLICE-004: Price Control + exact-F2
           read models. p_actor_id ALWAYS from the verified session --
           the RPC itself checks company membership (t2_actor_kompaniya_azo_tekshir),
           it is never client-supplied. */
        price_control_v1: 'obyekt_actor',
        /* 20270216100000: obyekt F-2 jami — yagona yadro paketi (har akt o'z podvali). stable; a'zolik + f2.read RPC ichida. */
        obyekt_f2_paket_v1: 'obyekt_actor',
        /* 20270218100000: bo'lim F-2 paketlari — yagona yadro (har akt o'z podvali). stable; a'zolik + f2.read RPC ichida. */
        obyekt_f2_bolim_paket_v1: 'obyekt_actor',
        /* WP-11: narx/norma anomaliyalari (faqat o'qish). stable; a'zolik + smeta.read RPC ichida, actor sessiyadan. */
        narx_anomaliya_v1: 'kompaniya_actor',
        /* 20270303210300: smetachining kunlik navbati (pulsiz, faqat o'qish). stable; a'zolik + smeta.read RPC ichida, actor sessiyadan. */
        smeta_navbat_v1: 'kompaniya_actor',
        f2_exact_qatorlar_v1: 'akt_actor',
        /* Egasi 2026-11-18 (Windows/Android ilova): bitta akt summa paketi (QQS bilan / ustamali / ustamasiz) — yagona yadro `_t2_summa_paket_v1`, faqat o'qish.
           `stable`; a'zolik + f2.read RPC ichida; actor sessiyadan. */
        akt_summa_paket_v1: 'akt_actor',
        /* Egasi 2026-11-03: F2 hujjat podvali (akt, blok) va backfill nomzodlari. stable; a'zolik + f2.read RPC ichida. */
        akt_podval_ol_v1: 'obyekt_actor',
        akt_podval_nomzod_v1: 'obyekt_actor',
        /* 20261203001000: smeta versiyasi faollashtirilgandan keyin eski qatorlardagi tasdiqlangan F2 → yangi faol qator
           (faqat o'qish, hech qanday jamiga qo'shilmaydi). `stable`; a'zolik (t2_actor_kompaniya_azo_tekshir) + f2.read RPC ichida. */
        f2_versiya_kochirma_v1: 'obyekt_actor',
        /* 20261203001300 (egasi 2026-11-06 «smeta — const»): asl smeta + asoslangan o'zgarishlar (qo'shimcha, zamena farqi,
           bajarilmaydi) + «smeta + o'zgarishlar» hosilasi. `stable`; a'zolik + smeta.read RPC ichida. */
        smeta_ozgarish_qatlam_v1: 'obyekt_actor',
        /* Korrektirovka (20270303220000): nomzodlar, paketlar; F-2 tasdig'idan oldingi ogohlantirishlar. A'zolik + ruxsat RPC ichida ham. */
        korrektirovka_nomzod_v1: 'obyekt_kompaniya_actor',
        korrektirovka_ol_v1: 'obyekt_kompaniya_actor',
        f2_ogoh_v1: 'obyekt_kompaniya_actor',
        /* Tezlik (20261222400000): akt reestri (obyekt / kompaniya) va qator muhri farqi - view'lar o'rniga keshli RPC (iflos bo'lsa jonli view). `stable`; a'zolik + f2.read / smeta.read RPC ichida. */
        akt_reestr_obyekt_v1: 'obyekt_actor',
        akt_reestr_kompaniya_v1: 'kompaniya_actor',
        /* Imzo sanasi/raqami/skani kiritilmagan tasdiqlangan F-2 lar SONI (20270303210500): o'qish, summasiz; a'zolik + f2.read RPC ichida. */
        akt_imzosiz_v1: 'kompaniya_actor',
        qator_muhr_farq_obyekt_v1: 'obyekt_actor',
        /* T2-GAS-EXIT-001 §5/§6: resumable F2 import job — resumption reads.
           Both RPCs are `stable` (read-only) and membership-checked inside
           the function itself via job_id -> kompaniya_id, same law as above. */
        f2_import_job_holat_v1: 'job_actor',
        f2_import_draft_royxat_v1: 'job_actor',
        /* Egasi 2026-10-24: «Davom ettiriladigan F2 lar» — kompaniya (ixtiyoriy obyekt) bo'yicha ochiq F2 qoralamalari.
           `stable`, a'zolik + f2.read ichida. */
        f2_import_job_royxat_v1: 'kompaniya_actor',
        /* «Bajarilmadi» qoplamasi (egasi 2026-10-24): kompaniya (ixtiyoriy obyekt) bo'yicha ro'yxat; `stable`, fakt.read ichida. */
        bajarilmadi_royxat_v1: 'kompaniya_actor',
        /* T1->T2 PTO gap-close: NAKRUTKA (markup cascade) reads. Both RPCs
           are `stable`, membership-checked inside via
           t2_actor_kompaniya_azo_tekshir. */
        nakrutka_koef_ol_v1: 'kompaniya_actor',
        obyekt_nakrutka_v1: 'obyekt_actor',
        /* SLICHITELNIY ASOSI (20261218200000): farqli ish qatorlari + АОСР asoslari + tayyorlik. stable; a'zolik (_t2_tomon_azo) + obyekt kompaniyaga tegishliligi RPC ichida ham tekshiriladi. */
        aosr_slichitelniy_v1: 'obyekt_kompaniya_actor',
        /* АОСР sana muammolari (20270212000900): teskari / kelajak / sanasiz aktlar ro'yxati (obyekt bo'yicha). stable; a'zolik (_t2_tomon_azo) RPC ichida. */
        aosr_sana_muammo_v1: 'obyekt_kompaniya_actor',
        /* SIFAT va GEODEZIYA (20270212014200): kirish nazorati jurnali va ijro sxemalari / geodezik hujjatlar (obyekt bo'yicha). stable; a'zolik + document.read RPC ichida. */
        sklad_kirish_nazorat_royxat_v1: 'obyekt_kompaniya_actor',
        /* Yetkazuvchiga qaytarish dalolatnomalari (20270303132000), narxsiz. stable; a'zolik + document.read RPC ichida. */
        yetkazuvchi_qaytarish_royxat_v1: 'obyekt_kompaniya_actor',
        aosr_ijro_royxat_v1: 'obyekt_kompaniya_actor',
        /* PPR reestri va sifat rejasi (20270303164000) - stable; a'zolik + document.read + obyekt doirasi bazada. */
        aosr_ijro_reja_royxat_v1: 'obyekt_kompaniya_actor',
        /* Geodezist ekrani (20270303202000): obyektlari + navbat manbalari (obyekt_id ixtiyoriy) va reja sanalari. stable; a'zolik, survey.write va biriktirish RPC ichida; pul yo'q. */
        aosr_ijro_geodezist_v1: 'kompaniya_actor',
        aosr_ijro_geodezist_reja_v1: 'obyekt_kompaniya_actor',
        /* Syomkadan hajm (20270304120000; yozuv_id - bitta hisob kiritmasi bilan) va cho'kish kuzatuvi (20270304120100). stable; ruxsat va obyekt doirasi RPC ichida; pul yo'q. */
        aosr_ijro_geodezist_hajm_v1: 'obyekt_kompaniya_actor',
        aosr_ijro_geodezist_chokish_v1: 'obyekt_kompaniya_actor',
        /* Ijro reestri: aktlarga biriktirilgan fayllar (20270221153000) - stable; a'zolik + document.read bazada. */
        aosr_fayl_royxat_v1: 'obyekt_kompaniya_actor',
        /* AOSR <-> smeta ommaviy bog'lash (20270212000800): taklif. stable; a'zolik + obyekt tegishliligi RPC ichida ham tekshiriladi. */
        aosr_bog_taklif_v1: 'obyekt_kompaniya_actor',
        /* Tezlik (20261212800000): bir nechta obyekt nakrutkasi BITTA so'rovda. Tenant: kompaniya a'zoligi + har obyekt shu kompaniyaniki; RPC ichida actor a'zoligi qayta tekshiriladi. */
        obyekt_nakrutka_paket_v1: 'obyekt_paket_actor',
        shartnoma_qamrov_ol_v1: 'shartnoma_actor',
        /* HERM-001 WP-1: F2 lifecycle approval-chain history. `stable`,
           membership-checked inside the RPC itself
           (t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id)); the
           WHERE clause filters by BOTH kompaniya_id and akt_id, so a
           mismatched pair simply returns zero rows rather than leaking
           another tenant's history. */
        akt_lifecycle_history_v1: 'akt_kompaniya_actor',
        /* Egasi 2026-10-01 — kichik ABC: ish turi / resurs kutubxonalari (yuklangan smetalardan) va
           narx takliflari. `stable`, a'zolik ichida (t2_obyekt_kompaniya_azo). */
        ish_turi_qidir_v1: 'obyekt_actor',
        resurs_qidir_v1: 'obyekt_actor',
        resurs_narx_taklif_v1: 'obyekt_actor',
        /* Egasi 2026-10-01: Loyiha → Shartnoma (tomonlar) → Obyektlar liniyasi. `stable`, a'zolik ichida. */
        shartnoma_liniya_v1: 'kompaniya_actor',
        /* Egasi 2026-11-02: qarzdorlik (postavshik/subpudrat kreditor qarzi) - shartnoma + asoslar + hisob. stable, a'zolik + financial.read ichida. */
        qarzdorlik_royxat_v1: 'kompaniya_actor',
        /* Egasi 2026-11-04 (#4): buyurtmachi (debitor) qarzi = F3(sotuv) - to'lov, F2 yonida. stable; a'zolik + f2.read RPC ichida. */
        qarz_svod_v1: 'kompaniya_actor',
        /* 2026-11-04: HR + KPI (stable; a'zolik + hr.* / payroll.* RPC ichida). */
        hr_xodimlar_v1: 'kompaniya_actor',
        hr_oy_v1: 'kompaniya_actor',
        hr_kpi_v1: 'kompaniya_actor',
        hr_oylik_buxgalteriya_v1: 'kompaniya_actor',
        /* 2026-11-12: «Mening oyligim» (faqat o'z qatori; a'zolik yetarli) va KPI qoidalari/sozlama. */
        hr_men_v1: 'kompaniya_actor',
        /* Brigada ulushi (20270303205100): pul ko'radigan - hammasi, boshqa a'zo - faqat o'z ulushi (RPC ichida). */
        hr_taqsim_ol_v1: 'kompaniya_actor',
        /* Pudratchi YUBORGAN kunlik hisobotlar (20270303205200): faqat o'z kompaniyasi va oy beriladi, begona obyekt raqami so'ralmaydi. */
        tomon_kunlik_hisobot_v1: 'kompaniya_actor',
        hr_qoida_v1: 'kompaniya_actor',
        /* Mehnat muhofazasi (20270212011100): obyektlar + obyektdagi odamlar + instruktaj yozuvlari. `stable`; a'zolik + document.read RPC ichida. */
        hr_hse_royxat_v1: 'kompaniya_actor',
        /* Mehnat muhofazasi kengaytmasi (20270212014300): naryad-dopusk, СИЗ, guvohnomalar, hodisalar, choralar, bugungi tabel. `stable`; a'zolik + document.read|hr.read RPC ichida. */
        hse_kengaytma_v1: 'kompaniya_actor',
        /* Xavf xabarlari va hodisa suratlari (20270303204000). `stable`; darvoza jurnalini ko'rish huquqi va obyekt doirasi RPC ichida. */
        hse_xabarlar_v1: 'kompaniya_actor',
        /* Egasi 2026-11-04: buxgalteriya o'qishlari (reja, jurnal, ОСВ, kontragent hisob-kitobi, QQS reyestri, bank/kassa). `stable`; a'zolik + rol + accounting.read RPC ichida. */
        bux_holat_v1: 'kompaniya_actor',
        bux_jurnal_v1: 'kompaniya_actor',
        bux_osv_v1: 'kompaniya_actor',
        bux_kontragent_v1: 'kompaniya_actor',
        bux_nds_v1: 'kompaniya_actor',
        bux_qqs_holat_v1: 'kompaniya_actor',
        bux_tolov_v1: 'kompaniya_actor',
        /* 6010 to'lov muddatlari (20270301180000): o'qish; accounting.read RPC ichida. */
        bux_tolov_muddat_v1: 'kompaniya_actor',
        /* Bepul AI savollari (20270302190000): kompaniya ruxsati va obyekt doirasi RPC ichida. */
        prorab_bugun_v1: 'kompaniya_actor',
        aosr_yetishmaydi_v1: 'kompaniya_actor',
        bux_yozilmagan_v1: 'kompaniya_actor',
        bux_topilma_yopish_ol_v1: 'kompaniya_actor',
  bux_kartochka_v1: 'kompaniya_actor',
  bux_pul_korinish_v1: 'kompaniya_actor',
  bux_hisobot_v1: 'kompaniya_actor',
  bux_sverka_v1: 'kompaniya_actor',
  /* 20270223120000: o'z daftaridan akt sverka va eski provodkalarni qayta o'tkazishning quruq hisoboti. STABLE; a'zolik + accounting.read RPC ichida. */
  bux_akt_sverka_v1: 'kompaniya_actor',
  bux_qayta_otkazish_korish_v1: 'kompaniya_actor',
  bux_bank_taklif_v1: 'kompaniya_actor',
  bux_kassa_kitob_v1: 'kompaniya_actor',
  bux_kassa_royxat_v1: 'kompaniya_actor',
  bux_ish_haqi_holat_v1: 'kompaniya_actor',
  bux_sverka_tomonlar_v1: 'kompaniya_actor',
  bux_sozlama_v1: 'kompaniya_actor',
  bux_os_v1: 'kompaniya_actor',
  bux_mat_sverka_v1: 'kompaniya_actor',
  bux_ustama_holat_v1: 'kompaniya_actor',
  bux_m29_narxsiz_v1: 'kompaniya_actor',
  bux_obyekt_pnl_v1: 'kompaniya_actor',
  bux_oy_solishtir_v1: 'kompaniya_actor',
        /* Egasi 2026-11-03: shartnoma oylik paketi arxivi (versiyalar + manifest + hozirgi iz) va fakt/F2 saqlashdan oldingi ogohlantirish. `stable`; a'zolik RPC ichida. */
        shartnoma_oylik_paket_royxat_v1: 'kompaniya_actor',
        /* Egasi 2026-11-05: shartnoma kartasi — DS lar va asl fayllar (kanonik R2; yuklab olish /api/hujjat-ol). stable; a'zolik + document.read. */
        shartnoma_hujjat_royxat_v1: 'kompaniya_actor',
        /* NARX-DINAMIKA-F3: kompaniya narx indekslari ro'yxati va shartnomaning narx-o'zgarish sharti. `stable`; a'zolik + narx.read / financial.read RPC ichida. */
        narx_indeks_royxat_v1: 'kompaniya_actor',
        shartnoma_narx_shart_royxat_v1: 'kompaniya_actor',
        /* WP-17: shartnoma kartasi (to'liq qiymat/limit/ekspertiza, sana manbasi). stable; a'zolik + financial.read RPC ichida. */
        shartnoma_karta_royxat_v1: 'kompaniya_actor',
        /* To'lov zanjiri (20270208000500): bitta shartnomaning aktlari, ushlanma va avans zachoti (server hisobi); yakuniy qabul sanasi va kafolat
           (20270303163000). Yozmaydi; a'zolik + financial.read RPC ichida; shartnoma_id MAJBURIY (butun kompaniya bo'yicha og'ir so'ralmaydi). */
        tolov_zanjir_v1: 'kompaniya_actor',
        shartnoma_tolov_qabul_holat_v1: 'kompaniya_actor',
        /* Pretenziyalar (20270303164200): ro'yxat (shartnoma yoki kompaniya bo'yicha ochiqlar), bitta qayd, shakl manbalari. stable; a'zolik + (pretenziya yozadigan odam yoki financial.read),
           pul kalitlari financial.read bo'lmasa qaytmaydi - hammasi RPC ichida. */
        shartnoma_pretenziya_royxat_v1: 'kompaniya_actor',
        shartnoma_pretenziya_ol_v1: 'kompaniya_actor',
        shartnoma_pretenziya_manba_v1: 'kompaniya_actor',
        shartnoma_oylik_paket_tekshir_v1: 'obyekt_actor',
        /* Egasi 2026-10-23: shartnoma svodi (nakopitelniy F2 nazorati) va akt-sverka — DS, F2 reestri, sotuv, to'lov. `stable`, a'zolik + f2.read ichida. */
        shartnoma_svod_v1: 'kompaniya_actor',
        /* Egasi 2026-10-26: 1C akt-sverka importi — Продажа ↔ F2 moslash (F2 ustama bilan), to'lov taqsimoti. `stable`, a'zolik + f2.read ichida. */
        sverka_moslash_v1: 'kompaniya_actor',
        /* Egasi 2026-10-24: rahbarlar uchun pul tahlili (P0) — kategoriya × {smeta, F2} + zanjir. `stable`; a'zolik + f2.read + financial.read. */
        pul_tahlil_v2: 'kompaniya_actor',
        /* Egasi 2026-10-27: «Парк объектининг молиявий таҳлили» — 16 ko'rsatkich (tizim + qo'lda). `stable`; a'zolik + financial.read. */
        moliya_tahlil_v1: 'kompaniya_actor',
        /* Solishtiruv (oltin zanjir): modullar orasidagi farqlar navbati. stable; a'zolik + financial.read bazada. */
        solishtiruv_v1: 'kompaniya_actor',
        /* Issue #195 (egasi 2026-10-29): RAHBAR PANELI — kartalar, pul oqimi, obyektlar matritsasi, diqqat (top-10), tasdiq navbati.
           Summalar yagona «summa paketi» (QQS bilan · ustamali · прямые + kesim). `stable`; a'zolik + financial.read ichida. */
        rahbar_panel_v1: 'kompaniya_actor',
        /* F2 portfeli (tez): shartnoma -> obyekt -> akt jadvali bitta so'rovda + aktlarning o'z summa paketi (yadro). `stable`; a'zolik + f2.read ichida. */
        f2_portfel_v1: 'kompaniya_actor',
        f2_portfel_summa_v1: 'kompaniya_actor',
        /* Shartnoma oylik paketi (sahifa ochilishi): oy aktlari + fakt/M-29 bayroqlari. Summa YO'Q (u f2_portfel_summa_v1 dan). `stable`; a'zolik + f2.read ichida. */
        f2_oylik_paket_v1: 'kompaniya_actor',
        /* Direktor pulti (V3): 6 plitka — «tayyor hisoblar» (t2_obyekt_kesh) orqali tez. `stable`; a'zolik + financial.read ichida. */
        rahbar_pult_v1: 'kompaniya_actor',
        /* NARX-DINAMIKA R1: «Real foyda/zarar» — obyekt qiymati tanlangan narx manbasida. `stable`; a'zolik + financial.read RPC ichida. */
        rahbar_pult_pnl_v1: 'obyekt_kompaniya_actor',
        /* Material izi 1-bosqich (20270212009100): obyekt chiqimlari -> smeta qatori/ishi. stable; a'zolik + fakt.read RPC ichida, actor sessiyadan. */
        m29_chiqim_izi_v1: 'obyekt_kompaniya_actor',
        /* M-29 qo'shimcha manbalari (20270303160000): og'ish sabablari, obyektlararo ko'chirish, tasdiqlangan nomlar, davrlar holati. STABLE; hisob yo'q. */
        m29_manba_v1: 'obyekt_kompaniya_actor',
        /* Material izi 2-bosqich (20270212009200): obyekt MJSh holati, partiya izi (ixtiyoriy nomi), shaxsiy navbat. STABLE. */
        sklad_mjsh_holat_v1: 'obyekt_kompaniya_actor',
        sklad_partiya_izi_v1: 'obyekt_kompaniya_actor',
        sklad_navbatim_v1: 'kompaniya_actor',
        /* Xarid oddiy yo'li (20270212009300): rolga qarab navbat (tasdiqlash, sotib olish, kelishi, to'lash, mening so'rovlarim). STABLE; a'zolik + capability RPC ichida. */
        zayavka_navbatim_v1: 'kompaniya_actor',
        /* 20270303131000: smeta qatori -> xarid -> kirim -> M-29 zanjiri; oxirgi kelgan va to'langan xaridlar. STABLE; a'zolik, capability va narx ochiqligi RPC ichida. */
        zayavka_zanjir_v1: 'kompaniya_actor',
        zayavka_kirimlar_v1: 'kompaniya_actor',
        zayavka_tolangan_v1: 'kompaniya_actor',
        /* Moslash qutisi (2026-11-14): kunlik avtomat tekshiruvlar bitta ro'yxatda. FAQAT O'QISH; `stable`; a'zolik + financial.read ichida. */
        moslash_qutisi_v1: 'kompaniya_actor',
        /* Egasi 2026-10-02: token balansi, tarif, narxlar, harakatlar (sotiladigan PTO). */
        token_holat_v1: 'kompaniya_actor',
        /* Faollashtirish (2026-12-15): birinchi qadamlar cheklisti haqiqiy ma'lumotdan; `stable`, a'zolik RPC ichida. */
        faollik_holat_v1: 'kompaniya_actor',
        /* Egasi 04.12 (token qoidalari C): kompaniya kvitansiyalari (hash + narx + QQS; payload yo'q). `stable`; a'zolik RPC ichida. */
        token_kvitansiya_royxat_v1: 'kompaniya_actor',
        /* Egasi 04.12 (C9): o'z taklif kodi + referal holati; a'zolik RPC ichida. */
        token_referal_holat_v1: 'kompaniya_actor',
        /* Egasi 18.12: obuna + 5 soatlik / haftalik limit (Claude kabi halqa). Faqat foiz va vaqt; limit token soni / tannarx yo'q
           (javob tizim-maxfiy.ts oq ro'yxati bilan tozalanadi). `stable`; a'zolik RPC ichida. */
        obuna_holat_v1: 'kompaniya_actor',
        obuna_rejalar_v1: 'kompaniya_actor',
        /* Egasi 18.12 (USD): kompaniya yuki (a'zo, obyekt, disk, sarf) -> oylik narx; boss/admin RPC ichida. `stable`, yozmaydi; javob oq ro'yxat bilan tozalanadi. */
        obuna_yuk_hisob_v1: 'kompaniya_actor',
        /* Egasi 2026-10-21 («Telegram modeli»): kompaniyada qaysi modullar yoqilgan — menyu shundan (a'zolik ichida). */
        modul_holat_v1: 'kompaniya_actor',
        /* Egasi 2026-10-02: fayl menejeri — kompaniya fayllari loyiha/obyekt/tur bo'yicha (a'zolik ichida). */
        fayl_explorer_v1: 'kompaniya_actor',
        /* Egasi 2026-10-27: «Tizim xaritasi» — FAQAT platforma superadmini va u ruxsat bergan odamlar (kompaniya roli yetarli
           EMAS). Ruxsat bazada (`_t2_tizim_xaritasi_ruxsatmi`); actor SESSIYADAN; kompaniya_id — faqat ixtiyoriy filtr. `stable`. */
        tizim_xaritasi_v1: 'tizim_actor',
        tizim_xaritasi_ruxsat_tekshir_v1: 'tizim_actor',
        /* C11 PR-B (2026-10-29): markaziy ombor kirimi ro'yxati — qatorlar + material bo'yicha jami. `stable`
           (20261114400000), a'zolik + document.read RPC ichida; sklad kompaniyasi ham RPC da tekshiriladi. */
        sklad_kirim_royxat_v1: 'kompaniya_actor',
        /* C11 BERDIM (20261211110000): markaziy ombor qoldig'i (berish uchun material tanlovi). `stable`; a'zolik + document.read RPC ichida. */
        sklad_markaziy_qoldiq_v1: 'kompaniya_actor',
        /* TRANSPORT v1 (20261123000000): park, reyslar, tannarx, KPI. `stable`; a'zolik + logistics.read/machinery.read RPC ichida. */
        transport_ol_v1: 'kompaniya_actor',
        /* TEXNIKA TO VA TA'MIR (20270303164100): park, muddat, ta'mir jurnali. `stable`; a'zolik + machinery.read/logistics.read RPC ichida; pul yo'q. */
        tr_tamir_ol_v1: 'kompaniya_actor',
        /* MEXANIK «Bugun» (20270303210400): to'xtagan mashinalar, sababi, muddatlar - pulsiz. `stable`; a'zolik + machinery.read RPC ichida. */
        transport_mexanik_v1: 'kompaniya_actor',
        /* MASHINA ISHI -> OBYEKT XARAJATI (20270304110000): hujjatlar va yozilgan/yozilmagan yig'indisi. `stable`; pul nazorati ruxsati (rahbar, buxgalter, PTO + financial.read) RPC ichida. */
        tr_mashina_tannarx_v1: 'kompaniya_actor',
        /* SHINA HISOBI (20270304110200): bolim royxat | chiqimlar {qidir}. machinery.read yoki logistics.read RPC ichida; pul yo'q. */
        tr_shina_ol_v1: 'kompaniya_actor',
        /* YUK BIRJASI v1 (20261201000000): egasi tomoni ro'yxati/tafsiloti/narx sozlamasi. `stable`; a'zolik + procurement.read RPC ichida. */
        yb_ol_v1: 'kompaniya_actor',
        /* ISH KARTASI v1 (20261203000600): kartalar, bog'langan smeta qatorlari (+ qo'shnilar), smetadan ish qidirish. `stable`;
           a'zolik + smeta.read RPC ichida; smeta qatorlari faqat faol versiya va shu kompaniyaniki. */
        ish_kartasi_ol_v1: 'kompaniya_actor',
        /* NARYAD + LUG'AT (20261214800000): naryadlar ro'yxati/tafsiloti, kompaniya lug'ati. `stable`; a'zolik + smeta.read RPC ichida. */
        naryad_ol_v1: 'kompaniya_actor',
        /* Qurilish maydoni (20270212014100): brigada tarkibi, tabel, to'xtalish, talabnoma, imzo, kunlik hisobot (fakt.read RPC ichida). */
        maydon_ol_v1: 'kompaniya_actor',
        /* Ish jurnallari (20270222180000): kunlik qism + maxsus jurnal yozuvlari. stable; a'zolik + fakt.read + obyekt RPC ichida. */
        aosr_jurnal_ol_v1: 'kompaniya_actor',
        /* O'RGANISH HALQASI (20261217400000): taklif/mening tajribam/sozlama/ishqalanish (kompaniya); platforma — takliflar navbati, anonim ishqalanish, hafta. stable; ruxsat RPC ichida. */
        osuvchi_ol_v1: 'kompaniya_actor',
        osuvchi_platforma_ol_v1: 'tizim_actor',
        /* Egasi 2026-11-03: UY SOTISH (20261124000000) — shaxmatka, bitimlar, bitim kartasi, mijozlar, sotuv paneli. `stable`;
           a'zolik + sales.read/sales.write RPC ichida; obyekt/bitim kompaniyaga tegishliligi ham RPC da. */
        sotuv_shaxmatka_v1: 'kompaniya_actor',
        sotuv_bitimlar_v1: 'kompaniya_actor',
        sotuv_bitim_v1: 'kompaniya_actor',
        sotuv_mijozlar_v1: 'kompaniya_actor',
        sotuv_panel_v1: 'kompaniya_actor',
        /* TENDER (2026-11-03, 20261122000200): ro'yxat, tafsilot (muhr qoidasi RPC da), yetkazuvchilar, tahlil. `stable`; a'zolik + procurement.read/supply.* RPC ichida. */
        /* Yetkazuvchi ish joyi (20270302230000): prays-list, xaridor rekviziti, qabul qilingan buyurtmalar. `stable`, faqat o'qish. */
        yet_prays_v1: 'kompaniya_actor',
        yet_rekvizit_v1: 'kompaniya_actor',
        yet_qarz_v1: 'kompaniya_actor',
        tender_royxat_v1: 'kompaniya_actor',
        tender_tafsilot_v2: 'kompaniya_actor',
        tender_yetkazuvchilar_v1: 'kompaniya_actor',
        tender_tahlil_v1: 'kompaniya_actor',
        /* WP-06 (20270212011800): ehtimoliy dublikat to'lovlar ro'yxati va kiritish paytidagi tekshiruv. `stable`, faqat o'qish; a'zolik + financial.read RPC ichida. */
        tolov_dublikat_royxat_v1: 'kompaniya_actor',
        tolov_dublikat_tekshir_v1: 'kompaniya_actor',
      };
      const tur = OQISH_RPC[so.soro];
      if (!tur) {
        return Response.json({ ok: false, error: 'So\'rov ochiq emas: ' + so.soro });
      }

      /* ⚠️ GET bilan chaqiriladi, POST bilan EMAS — va bu ATAYLAB.
       * `/api/sb` ning bosh kafolati: u HECH QACHON yoza olmaydi. Buni
       * qo'riqchi test ham tekshiradi («faqat GET so'rov»). POST ga
       * o'tsak kafolat zaiflashardi: keyinchalik kimdir ro'yxatga
       * yozuvchi funksiyani qo'shsa, hech narsa to'smasdi.
       *
       * PostgREST `STABLE`/`IMMUTABLE` funksiyalarni GET bilan chaqirishga
       * ruxsat beradi, `VOLATILE` (yozuvchi) larni esa RAD ETADI. Ya'ni
       * cheklovni endi POSTGRESNING O'ZI majburlaydi — yozuvchi funksiya
       * bu yerga qo'shilsa, u GET da umuman ishlamaydi. */
      const q = new URLSearchParams();
      if (tur === 'obyekt' || tur === 'obyekt_kompaniya' || tur === 'obyekt_actor' || tur === 'obyekt_kompaniya_actor') {
        const id = Number(so.obyekt_id);
        if (!Number.isFinite(id) || id <= 0) {
          return Response.json({ ok: false, error: 'obyekt_id noto\'g\'ri' });
        }
        q.set('p_obyekt_id', String(id));
      }
      if (tur === 'akt_actor' || tur === 'akt_kompaniya_actor') {
        const id = Number(so.akt_id);
        if (!Number.isFinite(id) || id <= 0) {
          return Response.json({ ok: false, error: 'akt_id noto\'g\'ri' });
        }
        q.set('p_akt_id', String(id));
      }
      if (tur === 'job_actor') {
        const id = Number(so.job_id);
        if (!Number.isFinite(id) || id <= 0) {
          return Response.json({ ok: false, error: 'job_id noto\'g\'ri' });
        }
        q.set('p_job_id', String(id));
      }
      if (tur === 'shartnoma_actor') {
        const id = Number(so.shartnoma_id);
        if (!Number.isFinite(id) || id <= 0) {
          return Response.json({ ok: false, error: 'shartnoma_id noto\'g\'ri' });
        }
        q.set('p_shartnoma_id', String(id));
      }
      if (tur === 'obyekt_actor' || tur === 'obyekt_kompaniya_actor' || tur === 'obyekt_paket_actor' || tur === 'akt_actor' || tur === 'job_actor' || tur === 'kompaniya_actor' || tur === 'akt_kompaniya_actor' || tur === 'shartnoma_actor' || tur === 'tizim_actor') {
        if (!Number.isInteger(sess.foydalanuvchi_id) || (sess.foydalanuvchi_id as number) <= 0) {
          return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo\'q' }, { status: 401 });
        }
        q.set('p_actor_id', String(sess.foydalanuvchi_id));
      }
      if (tur === 'obyekt_paket_actor') {
        const k = rpcKompaniyasi(sess, so.kompaniya_id);
        if (!k.ok) return Response.json({ ok: false, code: 'TENANT_FORBIDDEN', error: k.error }, { status: k.status });
        const xom = (so as { juftlar?: unknown }).juftlar;
        if (!Array.isArray(xom) || xom.length < 1 || xom.length > 60) return Response.json({ ok: false, error: 'juftlar 1..60 ta bo\'lishi kerak' });
        const juftlar: Array<{ obyekt_id: number; shartnoma_id: number | null }> = [];
        for (const j of xom) {
          const o = Number((j as { obyekt_id?: unknown })?.obyekt_id);
          const sRaw = (j as { shartnoma_id?: unknown })?.shartnoma_id;
          const s = sRaw == null || sRaw === '' ? null : Number(sRaw);
          if (!Number.isSafeInteger(o) || o <= 0 || (s !== null && (!Number.isSafeInteger(s) || s <= 0))) return Response.json({ ok: false, error: 'juftlar noto\'g\'ri' });
          juftlar.push({ obyekt_id: o, shartnoma_id: s });
        }
        let egalar: Array<number | null>;
        try { egalar = await Promise.all([...new Set(juftlar.map((j) => j.obyekt_id))].map((id) => otaKompaniyasi(ctx.env, 't2_obyekt', id))); }
        catch { return Response.json({ ok: false, code: 'TENANT_CHECK_FAILED', error: 'Obyekt tegishliligini tekshirib bo\'lmadi' }, { status: 502 }); }
        if (egalar.some((e) => e !== k.id)) return Response.json({ ok: false, code: 'TENANT_FORBIDDEN', error: 'Bu obyektga ruxsat yo\'q' }, { status: 403 });
        q.set('p_juftlar', JSON.stringify(juftlar));
      }
      /* 2026-10-02 izolyatsiya auditi: avval `obyekt` turidagi RPC (ai_kontekst) obyektning kimga tegishliligini
         tekshirmasdi, `kompaniya` turida esa kompaniya berilmasa BARCHA kompaniyalar qaytardi. Endi:
         obyekt → uning kompaniyasi a'zolikda bo'lishi shart; kompaniya → majburiy va a'zo. */
      let obyektKid: number | null = null;
      if (tur === 'obyekt' || tur === 'obyekt_kompaniya' || tur === 'obyekt_kompaniya_actor') {
        if (!Array.isArray(sess.kompaniyalar)) {
          return Response.json({ ok: false, code: 'SESSION_STALE', error: 'Sessiyani yangilang — chiqib, qaytadan kiring.' }, { status: 401 });
        }
        let okid: number | null;
        try { okid = await otaKompaniyasi(ctx.env, 't2_obyekt', Number(so.obyekt_id)); }
        catch { return Response.json({ ok: false, code: 'TENANT_CHECK_FAILED', error: 'Obyekt tegishliligini tekshirib bo\'lmadi' }, { status: 502 }); }
        if (okid == null || !azoKompaniyalar(sess).includes(okid)) {
          return Response.json({ ok: false, code: 'TENANT_FORBIDDEN', error: 'Bu obyektga ruxsat yo\'q' }, { status: 403 });
        }
        obyektKid = okid;
      }
      if (tur === 'kompaniya' || tur === 'obyekt_kompaniya' || tur === 'obyekt_kompaniya_actor') {
        const k = rpcKompaniyasi(sess, so.kompaniya_id);
        if (!k.ok) return Response.json({ ok: false, code: 'TENANT_FORBIDDEN', error: k.error }, { status: k.status });
        q.set('p_kompaniya_id', String(k.id));
      }
      if (tur === 'kompaniya_actor' || tur === 'akt_kompaniya_actor') {
        const kid = Number(so.kompaniya_id);
        if (!Number.isFinite(kid) || kid <= 0) {
          return Response.json({ ok: false, error: 'kompaniya_id noto\'g\'ri' });
        }
        /* token_holat_v1: platforma superadmini a'zo bo'lmagan ish joyi balansini ham ko'radi (Qobiq «Kompaniya» hisobi); RPC
           t2_actor_kompaniya_azo_tekshir o'zi superadminni alohida tekshiradi — boshqa foydalanuvchi uchun bu yo'l OCHILMAYDI. */
        const superadminBalans = so.soro === 'token_holat_v1' && sess.rol === 'superadmin';
        if (!superadminBalans && (!Array.isArray(sess.kompaniyalar) ||
            !sess.kompaniyalar.some((a) => a.kompaniya_id === kid))) {
          return Response.json(
            { ok: false, error: 'Bu kompaniyaga ruxsat yo\'q' }, { status: 403 });
        }
        q.set('p_kompaniya_id', String(kid));
      }
      /* Tizim xaritasi: kompaniya a'zoligi TEKSHIRILMAYDI (platforma darajasi) — ruxsatni baza beradi. Filtr faqat raqam. */
      if (so.soro === 'tizim_xaritasi_v1' && so.kompaniya_id != null && String(so.kompaniya_id) !== '') {
        const kid = Number(so.kompaniya_id);
        if (!Number.isSafeInteger(kid) || kid <= 0) return Response.json({ ok: false, error: 'kompaniya_id noto\'g\'ri' });
        q.set('p_kompaniya_id', String(kid));
      }
      if (so.soro === 'akt_reestr_obyekt_v1' || so.soro === 'akt_reestr_kompaniya_v1') {
        const tur = (so as { tur?: unknown }).tur;
        if (tur != null && tur !== '') {
          if (tur !== 'f2' && tur !== 'fakt') return Response.json({ ok: false, error: 'tur f2 yoki fakt bo\'lishi kerak' });
          q.set('p_tur', tur);
        }
      }
      if (so.soro === 'yet_rekvizit_v1') {
        const bid = Number((so as { buyurtma_id?: unknown }).buyurtma_id);
        if (!Number.isSafeInteger(bid) || bid <= 0) return Response.json({ ok: false, error: 'buyurtma_id noto\'g\'ri' });
        q.set('p_buyurtma_id', String(bid));
      }
      if (so.soro === 'token_kvitansiya_royxat_v1') {
        const { limit, oldin } = so as { limit?: unknown; oldin?: unknown };
        if (limit != null) {
          const lim = Number(limit);
          if (!Number.isInteger(lim) || lim < 1 || lim > 200) return Response.json({ ok: false, error: 'limit 1..200' });
          q.set('p_limit', String(lim));
        }
        if (oldin != null && oldin !== '') {
          const o = Number(oldin);
          if (!Number.isSafeInteger(o) || o <= 0) return Response.json({ ok: false, error: "oldin noto'g'ri" });
          q.set('p_oldin', String(o));
        }
      }
      if (['aosr_slichitelniy_v1', 'aosr_bog_taklif_v1'].includes(String(so.soro)) && (so as { limit?: unknown }).limit != null) {
        const lim = Number((so as { limit?: unknown }).limit);
        if (!Number.isInteger(lim) || lim < 1 || lim > 1000) return Response.json({ ok: false, error: 'limit 1..1000' });
        q.set('p_limit', String(lim));
      }
      if (so.soro === 'aosr_sana_muammo_v1') {
        const { tur: muammoTuri, limit } = so as { tur?: unknown; limit?: unknown };
        if (muammoTuri != null) {
          if (typeof muammoTuri !== 'string' || !['buzuq', 'teskari', 'kelajak', 'sanasiz', 'hammasi'].includes(muammoTuri)) return Response.json({ ok: false, error: 'tur noto\'g\'ri' });
          q.set('p_tur', muammoTuri);
        }
        if (limit != null) {
          const lim = Number(limit);
          if (!Number.isInteger(lim) || lim < 1 || lim > 1000) return Response.json({ ok: false, error: 'limit 1..1000' });
          q.set('p_limit', String(lim));
        }
      }
      if (so.soro === 'korrektirovka_ol_v1' || so.soro === 'f2_ogoh_v1') {
        const kalit = so.soro === 'f2_ogoh_v1' ? 'akt_id' : 'korrektirovka_id';
        const v = (so as Record<string, unknown>)[kalit];
        const id = Number(v);
        const bor = v != null && v !== '';
        if ((bor || so.soro === 'f2_ogoh_v1') && (!Number.isSafeInteger(id) || id <= 0)) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
        if (bor) q.set(so.soro === 'f2_ogoh_v1' ? 'p_akt_id' : 'p_id', String(id));
      }
      if (so.soro === 'sklad_partiya_izi_v1') {
        const { nomi: nomiXom } = so as { nomi?: unknown };
        if (nomiXom != null && String(nomiXom).trim() !== '') {
          const nomi = String(nomiXom).trim();
          if (nomi.length > 500) return Response.json({ ok: false, error: 'nomi juda uzun' });
          q.set('p_nomi', nomi);
        }
      }
      if (so.soro === 'nakrutka_koef_ol_v1' || so.soro === 'obyekt_nakrutka_v1') {
        if (so.shartnoma_id != null && String(so.shartnoma_id) !== '') {
          const sid = Number(so.shartnoma_id);
          if (!Number.isFinite(sid) || sid <= 0) {
            return Response.json({ ok: false, error: 'shartnoma_id noto\'g\'ri' });
          }
          q.set('p_shartnoma_id', String(sid));
        }
      }
      if ((so.soro === 'f2_import_job_royxat_v1' || so.soro === 'bajarilmadi_royxat_v1' || so.soro === 'hr_hse_royxat_v1' || so.soro === 'hse_kengaytma_v1' || so.soro === 'hse_xabarlar_v1' || so.soro === 'narx_anomaliya_v1') && so.obyekt_id != null && String(so.obyekt_id) !== '') {
        const oid = Number(so.obyekt_id);
        if (!Number.isInteger(oid) || oid <= 0) return Response.json({ ok: false, error: 'obyekt_id noto\'g\'ri' });
        q.set('p_obyekt_id', String(oid));
      }
      if (so.soro === 'hse_kengaytma_v1') {
        const qism = (so as { qism?: unknown }).qism;
        if (qism != null && qism !== '') {
          if (qism !== 'hammasi' && qism !== 'choralar') return Response.json({ ok: false, error: "qism noto'g'ri" });
          q.set('p_qism', qism);
        }
      }
      if (so.soro === 'shartnoma_oylik_paket_royxat_v1' || so.soro === 'shartnoma_oylik_paket_tekshir_v1') {
        const oy = (so as { oy?: unknown }).oy;
        if (oy != null && oy !== '') {
          if (typeof oy !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(oy)) return Response.json({ ok: false, error: "oy noto'g'ri" });
          q.set('p_oy', oy);
        } else if (so.soro === 'shartnoma_oylik_paket_tekshir_v1') return Response.json({ ok: false, error: 'oy majburiy' });
        if (so.soro === 'shartnoma_oylik_paket_royxat_v1' && so.shartnoma_id != null && String(so.shartnoma_id) !== '') {
          const sid = Number(so.shartnoma_id);
          if (!Number.isSafeInteger(sid) || sid <= 0) return Response.json({ ok: false, error: "shartnoma_id noto'g'ri" });
          q.set('p_shartnoma_id', String(sid));
        }
      }
      if (so.soro === 'shartnoma_hujjat_royxat_v1' || so.soro === 'shartnoma_narx_shart_royxat_v1' || so.soro === 'shartnoma_karta_royxat_v1'
          || so.soro === 'tolov_zanjir_v1' || so.soro === 'shartnoma_tolov_qabul_holat_v1') {
        const sid = Number(so.shartnoma_id);
        if (!Number.isSafeInteger(sid) || sid <= 0) return Response.json({ ok: false, error: "shartnoma_id majburiy" });
        q.set('p_shartnoma_id', String(sid));
      }
      if (so.soro === 'shartnoma_pretenziya_royxat_v1' || so.soro === 'shartnoma_pretenziya_ol_v1' || so.soro === 'shartnoma_pretenziya_manba_v1') {
        const b = so as unknown as Record<string, unknown>; const kerak = so.soro === 'shartnoma_pretenziya_ol_v1' ? ['id'] : so.soro === 'shartnoma_pretenziya_manba_v1' ? ['shartnoma_id', 'obyekt_id'] : ['shartnoma_id'];
        for (const k of kerak) {
          if (b[k] == null || b[k] === '') { if (k === 'id') return Response.json({ ok: false, error: 'id majburiy' }); continue; }
          const n = Number(b[k]);
          if (!Number.isSafeInteger(n) || n <= 0) return Response.json({ ok: false, error: `${k} noto'g'ri` });
          q.set('p_' + k, String(n));
        }
      }
      if (so.soro === 'hr_oy_v1' || so.soro === 'hr_kpi_v1' || so.soro === 'hr_oylik_buxgalteriya_v1') {
        const oy = (so as { oy?: unknown }).oy;
        if (typeof oy !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(oy)) return Response.json({ ok: false, error: "oy majburiy (YYYY-MM)" });
        q.set('p_oy', oy);
      }
      if (so.soro === 'hr_men_v1' || so.soro === 'hr_taqsim_ol_v1' || so.soro === 'tomon_kunlik_hisobot_v1') {
        /* oy ixtiyoriy (sukut: joriy oy, serverda); berilsa YYYY-MM. */
        const oy = (so as { oy?: unknown }).oy;
        if (oy != null && oy !== '') {
          if (typeof oy !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(oy)) return Response.json({ ok: false, error: "oy YYYY-MM bo'lishi kerak" });
          q.set('p_oy', oy);
        }
      }
      if (typeof so.soro === 'string' && so.soro.startsWith('bux_')) {
        /* Buxgalteriya o'qishlari: umumiy filtr imzosi (dan, gacha, kontragent, shartnoma, hisob, limit) — qiymatlar qat'iy tekshiriladi. */
        for (const [kalit, param] of [['dan', 'p_dan'], ['gacha', 'p_gacha']] as const) {
          const v = (so as Record<string, unknown>)[kalit];
          if (v == null || v === '') continue;
          if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return Response.json({ ok: false, error: `${kalit} YYYY-MM-DD bo'lishi kerak` });
          q.set(param, v);
        }
        for (const [kalit, param] of [['kontragent_id', 'p_kontragent_id'], ['shartnoma_id', 'p_shartnoma_id']] as const) {
          const v = (so as Record<string, unknown>)[kalit];
          if (v == null || String(v) === '') continue;
          const id = Number(v);
          if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, String(id));
        }
        const hisob = (so as Record<string, unknown>).hisob;
        if (hisob != null && hisob !== '') {
          if (typeof hisob !== 'string' || !/^\d{4}$/.test(hisob)) return Response.json({ ok: false, error: "hisob 4 raqam bo'lishi kerak" });
          q.set('p_hisob', hisob);
        }
        const qarshi = (so as Record<string, unknown>).qarshi_kompaniya_id;
        if (qarshi != null && String(qarshi) !== '') {
          const qid = Number(qarshi);
          if (!Number.isSafeInteger(qid) || qid <= 0) return Response.json({ ok: false, error: "qarshi_kompaniya_id noto'g'ri" });
          q.set('p_qarshi_kompaniya_id', String(qid));
        }
        const forma = (so as Record<string, unknown>).forma;
        if (forma != null && forma !== '') {
          if (forma !== 'balans' && forma !== 'foyda_zarar') return Response.json({ ok: false, error: 'forma balans yoki foyda_zarar bo\'lishi kerak' });
          q.set('p_forma', forma);
        }
        const oid = (so as Record<string, unknown>).obyekt_id;
        if ((so.soro === 'bux_mat_sverka_v1' || so.soro === 'bux_m29_narxsiz_v1' || so.soro === 'bux_obyekt_pnl_v1') && oid != null && String(oid) !== '') {
          const id = Number(oid);
          if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ ok: false, error: "obyekt_id noto'g'ri" });
          q.set('p_obyekt_id', String(id));
        }
        const mat = (so as Record<string, unknown>).material;
        if (so.soro === 'bux_mat_sverka_v1' && mat != null) {
          if (typeof mat !== 'string' || mat.length > 200) return Response.json({ ok: false, error: "material matn (<=200) bo'lishi kerak" });
          q.set('p_material', mat === '__materialsiz__' ? '' : mat);
        }
        const qism = (so as Record<string, unknown>).qism;
        if (so.soro === 'bux_obyekt_pnl_v1' && qism != null && qism !== '') {
          if (typeof qism !== 'string' || !/^(daromad|NOMALUM|[A-Za-zЀ-ӿ]{2,8})$/.test(qism)) return Response.json({ ok: false, error: "qism noto'g'ri" });
          q.set('p_qism', qism);
        }
        if (so.soro === 'bux_oy_solishtir_v1') {
          const oy = (so as Record<string, unknown>).oy;
          if (typeof oy !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(oy)) return Response.json({ ok: false, error: 'oy majburiy (YYYY-MM)' });
          q.set('p_oy', `${oy}-01`);
        }
        const lim = (so as Record<string, unknown>).limit;
        if (lim != null && lim !== '') {
          const n = Number(lim);
          if (!Number.isInteger(n) || n < 1 || n > 2000) return Response.json({ ok: false, error: "limit 1..2000 bo'lishi kerak" });
          q.set('p_limit', String(n));
        }
      }
      if (so.soro === 'tolov_dublikat_royxat_v1' && so.limit != null && String(so.limit) !== '') {
        const lim = Number(so.limit);
        if (!Number.isInteger(lim) || lim < 1 || lim > 200) return Response.json({ ok: false, error: 'limit 1..200' });
        q.set('p_limit', String(lim));
      }
      if (so.soro === 'tolov_dublikat_tekshir_v1') {
        const sx = so as unknown as Record<string, unknown>;
        const sid = Number(sx.shartnoma_id);
        const summa = Number(sx.summa);
        if (!Number.isSafeInteger(sid) || sid <= 0) return Response.json({ ok: false, error: "shartnoma_id noto'g'ri" });
        if (!Number.isFinite(summa) || summa <= 0 || summa > 1e15) return Response.json({ ok: false, error: "summa noto'g'ri" });
        if (typeof sx.sana !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(sx.sana)) return Response.json({ ok: false, error: 'sana YYYY-MM-DD bo\'lishi kerak' });
        q.set('p_shartnoma_id', String(sid)); q.set('p_summa', String(summa)); q.set('p_sana', sx.sana);
        if (sx.hujjat_raqam != null && sx.hujjat_raqam !== '') {
          if (typeof sx.hujjat_raqam !== 'string' || sx.hujjat_raqam.length > 60) return Response.json({ ok: false, error: "hujjat_raqam noto'g'ri" });
          q.set('p_hujjat_raqam', sx.hujjat_raqam);
        }
        if (sx.tur != null && sx.tur !== '') {
          if (sx.tur !== 'tolov' && sx.tur !== 'avans' && sx.tur !== 'qaytarim') return Response.json({ ok: false, error: "tur noto'g'ri" });
          q.set('p_tur', sx.tur);
        }
      }
      if ((so.soro === 'moliya_tahlil_v1' || so.soro === 'solishtiruv_v1') && so.obyekt_id != null && String(so.obyekt_id) !== '') {
        const id = Number(so.obyekt_id);
        if (!Number.isInteger(id) || id <= 0) return Response.json({ ok: false, error: "obyekt_id noto'g'ri" });
        q.set('p_obyekt_id', String(id));
      }
      if (typeof so.soro === 'string' && so.soro.startsWith('sotuv_')) {
        const sx = so as unknown as Record<string, unknown>;
        const musbat = (v: unknown) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
        if (so.soro === 'sotuv_shaxmatka_v1' || so.soro === 'sotuv_bitim_v1') {
          const kalit = so.soro === 'sotuv_shaxmatka_v1' ? 'obyekt_id' : 'bitim_id';
          const id = musbat(sx[kalit]);
          if (!id) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(so.soro === 'sotuv_shaxmatka_v1' ? 'p_obyekt_id' : 'p_bitim_id', String(id));
        }
        if (so.soro === 'sotuv_panel_v1' && sx.loyiha_id != null && String(sx.loyiha_id) !== '') {
          const id = musbat(sx.loyiha_id);
          if (!id) return Response.json({ ok: false, error: "loyiha_id noto'g'ri" });
          q.set('p_loyiha_id', String(id));
        }
        if (so.soro === 'sotuv_mijozlar_v1' && sx.qidiruv != null && String(sx.qidiruv).trim() !== '') {
          q.set('p_qidiruv', String(sx.qidiruv).trim().slice(0, 100));
        }
        if (so.soro === 'sotuv_bitimlar_v1') {
          const f = sx.filtr;
          const r: Record<string, string | number> = {};
          if (f && typeof f === 'object' && !Array.isArray(f)) {
            for (const k of ['bosqich', 'qidiruv'] as const) {
              const v = (f as Record<string, unknown>)[k];
              if (typeof v === 'string' && v.trim()) r[k] = v.trim().slice(0, 100);
            }
            for (const k of ['loyiha_id', 'masul_actor_id'] as const) {
              const v = (f as Record<string, unknown>)[k];
              if (v == null || v === '') continue;
              const id = musbat(v);
              if (!id) return Response.json({ ok: false, error: `${k} noto'g'ri` });
              r[k] = id;
            }
            if ((f as Record<string, unknown>).yopilganlar === true) r.yopilganlar = 'true';
          }
          q.set('p_filtr', JSON.stringify(r));
        }
      }
      if (so.soro === 'rahbar_pult_pnl_v1') {
        const manba = (so as Record<string, unknown>).manba;
        if (manba != null && manba !== '') {
          if (typeof manba !== 'string' || !['smeta', 'katalog', 'birja', 'prixod', 'faktura'].includes(manba)) return Response.json({ ok: false, error: "manba noto'g'ri" });
          q.set('p_manba', manba);
        }
        const hudud = (so as Record<string, unknown>).hudud;
        if (typeof hudud === 'string' && hudud.trim()) q.set('p_hudud', hudud.trim().slice(0, 80));
        for (const [kalit, param, a, b] of [['yil', 'p_yil', 2000, 2100], ['kvartal', 'p_kvartal', 1, 4]] as const) {
          const v = (so as Record<string, unknown>)[kalit];
          if (v == null || v === '') continue;
          const n = Number(v);
          if (!Number.isInteger(n) || n < a || n > b) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, String(n));
        }
      }
      if (so.soro === 'aosr_ijro_geodezist_v1' && so.obyekt_id != null) {
        const id = Number(so.obyekt_id);
        if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ ok: false, error: "obyekt_id noto'g'ri" });
        q.set('p_obyekt_id', String(id));
      }
      const yozuvId = (so as Record<string, unknown>).yozuv_id;
      if (so.soro === 'aosr_ijro_geodezist_hajm_v1' && yozuvId != null) {
        const id = Number(yozuvId);
        if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ ok: false, error: "yozuv_id noto'g'ri" });
        q.set('p_yozuv_id', String(id));
      }
      if (so.soro === 'rahbar_panel_v1') {
        if (so.obyekt_id != null && String(so.obyekt_id) !== '') {
          const id = Number(so.obyekt_id);
          if (!Number.isInteger(id) || id <= 0) return Response.json({ ok: false, error: "obyekt_id noto'g'ri" });
          q.set('p_obyekt_id', String(id));
        }
        for (const [kalit, param] of [['davr_dan', 'p_davr_dan'], ['davr_gacha', 'p_davr_gacha']] as const) {
          const v = so[kalit];
          if (v == null || v === '') continue;
          if (typeof v !== 'string' || !/^\d{4}-\d{2}(-\d{2})?$/.test(v)) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, v.length === 7 ? `${v}-01` : v);
        }
      }
      if (so.soro === 'f2_portfel_v1') {
        for (const [kalit, param] of [['obyekt_id', 'p_obyekt_id'], ['shartnoma_id', 'p_shartnoma_id']] as const) {
          const v = so[kalit];
          if (v == null || String(v) === '') continue;
          const id = Number(v);
          if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, String(id));
        }
        if (so.obyekt_id == null && so.shartnoma_id == null) return Response.json({ ok: false, error: 'shartnoma_id yoki obyekt_id majburiy' });
        for (const [kalit, param] of [['oy_dan', 'p_oy_dan'], ['oy_gacha', 'p_oy_gacha']] as const) {
          const v = (so as Record<string, unknown>)[kalit];
          if (v == null || v === '') continue;
          if (typeof v !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(v)) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, v.length === 7 ? `${v}-01` : v);
        }
        const holat = (so as Record<string, unknown>).holat;
        if (holat != null && holat !== '') {
          if (holat !== 'tasdiqlangan' && holat !== 'qoralama' && holat !== 'bekor') return Response.json({ ok: false, error: "holat noto'g'ri" });
          q.set('p_holat', holat);
        }
        for (const [kalit, param, max] of [['limit', 'p_limit', 500], ['offset', 'p_offset', 1000000]] as const) {
          const v = (so as Record<string, unknown>)[kalit];
          if (v == null || v === '') continue;
          const n = Number(v);
          if (!Number.isSafeInteger(n) || n < 0 || n > max) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, String(n));
        }
      }
      if (so.soro === 'f2_portfel_summa_v1') {
        const idlar = (so as Record<string, unknown>).akt_idlar;
        if (!Array.isArray(idlar) || idlar.length === 0 || idlar.length > 12 || !idlar.every((x) => Number.isSafeInteger(x) && (x as number) > 0)) {
          return Response.json({ ok: false, error: "akt_idlar noto'g'ri (1-12 ta musbat butun son)" });
        }
        q.set('p_akt_ids', `{${idlar.join(',')}}`);
      }
      if (so.soro === 'obyekt_f2_bolim_paket_v1') {
        const idlar = (so as Record<string, unknown>).bolim_ids;
        if (!Array.isArray(idlar) || idlar.length === 0 || idlar.length > 60 || !idlar.every((x) => Number.isSafeInteger(x) && (x as number) > 0)) {
          return Response.json({ ok: false, error: "bolim_ids noto'g'ri (1-60 ta musbat butun son)" });
        }
        q.set('p_bolim_ids', `{${idlar.join(',')}}`);
      }
      if (so.soro === 'f2_oylik_paket_v1') {
        const sh = Number((so as Record<string, unknown>).shartnoma_id);
        if (!Number.isSafeInteger(sh) || sh <= 0) return Response.json({ ok: false, error: 'shartnoma_id majburiy' });
        const oy = (so as Record<string, unknown>).oy;
        if (typeof oy !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(oy)) return Response.json({ ok: false, error: "oy noto'g'ri" });
        q.set('p_shartnoma_id', String(sh)); q.set('p_oy', oy.length === 7 ? `${oy}-01` : oy);
      }
      if (so.soro === 'pul_tahlil_v2') {
        for (const [kalit, param] of [['obyekt_id', 'p_obyekt_id'], ['shartnoma_id', 'p_shartnoma_id']] as const) {
          const v = so[kalit];
          if (v == null || String(v) === '') continue;
          const id = Number(v);
          if (!Number.isInteger(id) || id <= 0) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, String(id));
        }
        for (const [kalit, param] of [['davr_gacha', 'p_davr_gacha'], ['davr_dan', 'p_davr_dan']] as const) {
          const v = so[kalit];
          if (v == null || v === '') continue;
          if (!/^\d{4}-\d{2}(-\d{2})?$/.test(v)) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, v.length === 7 ? `${v}-01` : v);
        }
        if (so.dalil_kat != null && so.dalil_kat !== '') {
          if (!['ЧЕЛ', 'МАШ', 'МАТ', 'МАТ_ODDIY', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ', 'KATSIZ'].includes(so.dalil_kat)) return Response.json({ ok: false, error: "dalil_kat noto'g'ri" });
          q.set('p_dalil_kat', so.dalil_kat);
        }
        if (so.dalil_turi != null && so.dalil_turi !== '') {
          if (so.dalil_turi !== 'xarajat') return Response.json({ ok: false, error: "dalil_turi noto'g'ri" });
          q.set('p_dalil_turi', 'xarajat');
        }
      }
      if (so.soro === 'mindmap_grafi_v2') {
        const mode = String((so as any).mode || 'overview');
        if (!['overview', 'taminot', 'obyekt'].includes(mode)) {
          return Response.json({ ok: false, error: 'mindmap mode noto\'g\'ri' });
        }
        q.set('p_mode', mode);
        if (mode !== 'overview') {
          const objectId = Number(so.obyekt_id);
          if (!Number.isInteger(objectId) || objectId <= 0) {
            return Response.json({ ok: false, error: 'drilldown uchun obyekt_id majburiy' });
          }
          q.set('p_obyekt_id', String(objectId));
        }
      }
      if (so.soro === 'ish_turi_qidir_v1' || so.soro === 'resurs_qidir_v1') {
        q.set('p_q', String(so.q ?? '').slice(0, 100));
        if (so.soro === 'resurs_qidir_v1') q.set('p_kat', String(so.kat ?? '').slice(0, 10));
      }
      if (so.soro === 'resurs_narx_taklif_v1') {
        const items = Array.isArray(so.items) ? so.items.slice(0, 80).map((x, i) => ({ i, nom: String(x?.nom ?? '').slice(0, 300), birlik: String(x?.birlik ?? '').slice(0, 30) })) : [];
        q.set('p_items', JSON.stringify(items));
      }
      if (so.soro === 'sklad_kirim_royxat_v1') {
        const sid = Number(so.sklad_id);
        if (!Number.isSafeInteger(sid) || sid <= 0) return Response.json({ ok: false, error: 'sklad_id noto\'g\'ri' });
        const lim = Number(so.limit ?? 50), off = Number(so.offset ?? 0);
        if (!Number.isInteger(lim) || lim < 1 || lim > 1000 || !Number.isInteger(off) || off < 0 || off > 10_000_000) {
          return Response.json({ ok: false, error: 'limit/offset noto\'g\'ri' });
        }
        const xf = (so as { filtr?: unknown }).filtr;
        const f = xf && typeof xf === 'object' && !Array.isArray(xf) ? xf as Record<string, unknown> : {};
        const filtr: Record<string, string> = {};
        for (const k of ['dan', 'gacha', 'qidir', 'tur', 'yetkazuvchi']) {
          const v = f[k];
          if (v == null || v === '') continue;
          if (typeof v !== 'string') return Response.json({ ok: false, error: 'filtr noto\'g\'ri' });
          if ((k === 'dan' || k === 'gacha') && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return Response.json({ ok: false, error: 'sana YYYY-MM-DD bo\'lishi kerak' });
          filtr[k] = v.slice(0, 200);
        }
        q.set('p_sklad_id', String(sid));
        q.set('p_filtr', JSON.stringify(filtr));
        q.set('p_limit', String(lim));
        q.set('p_offset', String(off));
      }
      if (so.soro === 'sklad_markaziy_qoldiq_v1') {
        const sid = Number(so.sklad_id);
        const lim = Number(so.limit ?? 50);
        if (!Number.isSafeInteger(sid) || sid <= 0) return Response.json({ ok: false, error: 'sklad_id noto\'g\'ri' });
        if (!Number.isInteger(lim) || lim < 1 || lim > 200) return Response.json({ ok: false, error: 'limit noto\'g\'ri' });
        q.set('p_sklad_id', String(sid));
        q.set('p_limit', String(lim));
        const qd = (so as { qidir?: unknown }).qidir;
        if (qd != null && qd !== '') {
          if (typeof qd !== 'string') return Response.json({ ok: false, error: 'qidir noto\'g\'ri' });
          q.set('p_qidir', qd.trim().slice(0, 200));
        }
      }
      if (so.soro === 'tr_shina_ol_v1') {
        const { bolim, filtr } = so as { bolim?: unknown; filtr?: { qidir?: unknown } | null };
        if (bolim !== 'royxat' && bolim !== 'chiqimlar') return Response.json({ ok: false, error: "bolim noto'g'ri" });
        const qidir = bolim === 'chiqimlar' && typeof filtr?.qidir === 'string' ? filtr.qidir.trim().slice(0, 100) : '';
        q.set('p_bolim', bolim);
        q.set('p_filtr', JSON.stringify(qidir ? { qidir } : {}));
      }
      if (so.soro === 'tr_mashina_tannarx_v1') {
        const oid = (so as { obyekt_id?: unknown }).obyekt_id;
        if (oid != null && String(oid) !== '') {
          const n = Number(oid);
          if (!Number.isSafeInteger(n) || n <= 0) return Response.json({ ok: false, error: "obyekt_id noto'g'ri" });
          q.set('p_obyekt_id', String(n));
        }
      }
      if (so.soro === 'transport_ol_v1') {
        const bolim = String((so as { bolim?: unknown }).bolim ?? '');
        if (!['park', 'sozlama', 'joylar', 'reyslar', 'reys', 'bugun', 'kpi'].includes(bolim)) return Response.json({ ok: false, error: "bolim noto'g'ri" });
        const xf = (so as { filtr?: unknown }).filtr;
        const f = xf && typeof xf === 'object' && !Array.isArray(xf) ? xf as Record<string, unknown> : {};
        const filtr: Record<string, string | number> = {};
        for (const [k, v] of Object.entries(f)) {
          if (v == null || v === '') continue;
          if (['dan', 'gacha', 'sana'].includes(k)) {
            if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return Response.json({ ok: false, error: `${k} YYYY-MM-DD bo'lishi kerak` });
            filtr[k] = v;
          } else if (['id', 'mashina_id', 'haydovchi_id', 'limit'].includes(k)) {
            const n = Number(v);
            if (!Number.isSafeInteger(n) || n <= 0) return Response.json({ ok: false, error: `${k} noto'g'ri` });
            filtr[k] = n;
          } else if (k === 'holat') {
            if (typeof v !== 'string' || !['reja', 'yolda', 'yetkazildi', 'yopildi', 'bekor'].includes(v)) return Response.json({ ok: false, error: "holat noto'g'ri" });
            filtr[k] = v;
          }
        }
        q.set('p_bolim', bolim);
        q.set('p_filtr', JSON.stringify(filtr));
      }
      if (so.soro === 'tr_tamir_ol_v1') {
        const k = texnikaTamirOlYuki(so as Record<string, unknown>);
        if (typeof k === 'string') return Response.json({ ok: false, error: k });
        q.set('p_bolim', k.bolim);
        q.set('p_filtr', JSON.stringify(k.filtr));
      }
      if (so.soro === 'tender_tafsilot_v2') {
        const xs = so as Record<string, unknown>;
        const rid = Number(xs.rfq_id);
        if (!Number.isSafeInteger(rid) || rid <= 0) return Response.json({ ok: false, error: 'rfq_id noto\'g\'ri' });
        q.set('p_rfq_id', String(rid));
      }
      if (so.soro === 'tender_royxat_v1') {
        const xs = so as Record<string, unknown>;
        const yon = String(xs.yonalish ?? 'meniki');
        if (!['meniki', 'menga', 'ochiq'].includes(yon)) return Response.json({ ok: false, error: 'yonalish noto\'g\'ri' });
        q.set('p_yonalish', yon);
        for (const [kalit, param] of [['tur', 'p_tur'], ['holat', 'p_holat']] as const) {
          const v = xs[kalit];
          if (v == null || v === '') continue;
          if (typeof v !== 'string' || !/^[a-z_]{2,40}$/.test(v)) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, v);
        }
        const lim = Number(xs.limit ?? 50);
        if (!Number.isInteger(lim) || lim < 1 || lim > 100) return Response.json({ ok: false, error: 'limit noto\'g\'ri' });
        q.set('p_limit', String(lim));
        if (xs.keyin_id != null && xs.keyin_id !== '') {
          const kid = Number(xs.keyin_id);
          if (!Number.isSafeInteger(kid) || kid <= 0) return Response.json({ ok: false, error: 'keyin_id noto\'g\'ri' });
          q.set('p_keyin_id', String(kid));
        }
      }
      if (so.soro === 'tender_tahlil_v1') {
        const xs = so as Record<string, unknown>;
        for (const [kalit, param] of [['dan', 'p_dan'], ['gacha', 'p_gacha']] as const) {
          const v = xs[kalit];
          if (v == null || v === '') continue;
          if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return Response.json({ ok: false, error: `${kalit} YYYY-MM-DD bo'lishi kerak` });
          q.set(param, v);
        }
      }
      if (so.soro === 'ish_kartasi_ol_v1') {
        const bolim = String((so as { bolim?: unknown }).bolim ?? '');
        if (!['kartalar', 'qatorlar', 'qidir'].includes(bolim)) return Response.json({ ok: false, error: "bolim noto'g'ri" });
        const xf = (so as { filtr?: unknown }).filtr;
        const f = xf && typeof xf === 'object' && !Array.isArray(xf) ? xf as Record<string, unknown> : {};
        const filtr: Record<string, unknown> = {};
        if (bolim === 'kartalar' && f.holat != null && f.holat !== '') {
          if (f.holat !== 'faol' && f.holat !== 'arxiv') return Response.json({ ok: false, error: "holat noto'g'ri" });
          filtr.holat = f.holat;
        }
        if (bolim === 'qatorlar') {
          const ids = Array.isArray(f.ids) ? f.ids : null;
          if (!ids || ids.length === 0 || ids.length > 200 || ids.some((x) => !Number.isSafeInteger(Number(x)) || Number(x) <= 0)) {
            return Response.json({ ok: false, error: "ids noto'g'ri (1–200 ta musbat butun son)" });
          }
          filtr.ids = ids.map(Number);
          filtr.qoshni = f.qoshni === true;
        }
        if (bolim === 'qidir') filtr.q = String(f.q ?? '').slice(0, 100);
        q.set('p_bolim', bolim);
        q.set('p_filtr', JSON.stringify(filtr));
      }
      if (so.soro === 'osuvchi_ol_v1' || so.soro === 'osuvchi_platforma_ol_v1') {
        const bolimlar = so.soro === 'osuvchi_ol_v1' ? ['taklif', 'mening', 'sozlama', 'friksiya'] : ['taklif', 'friksiya', 'hafta'];
        const bolim = String((so as { bolim?: unknown }).bolim ?? '');
        if (!bolimlar.includes(bolim)) return Response.json({ ok: false, error: "bolim noto'g'ri" });
        const xf = (so as { filtr?: unknown }).filtr;
        const f = xf && typeof xf === 'object' && !Array.isArray(xf) ? xf as Record<string, unknown> : {};
        const filtr: Record<string, string> = {};
        if (bolim === 'taklif' && so.soro === 'osuvchi_ol_v1') {
          const dm = String(f.domen ?? ''); const kl = String(f.kalit ?? '').slice(0, 160);
          if (!/^[a-z0-9_]{2,30}$/.test(dm) || kl.trim().length < 1) return Response.json({ ok: false, error: "domen/kalit noto'g'ri" });
          filtr.domen = dm; filtr.kalit = kl;
        }
        q.set('p_bolim', bolim);
        q.set('p_filtr', JSON.stringify(filtr));
      }
      if (so.soro === 'naryad_ol_v1') {
        const bolim = String((so as { bolim?: unknown }).bolim ?? '');
        if (!['royxat', 'bitta', 'lugat', 'tarix'].includes(bolim)) return Response.json({ ok: false, error: "bolim noto'g'ri" });
        const xf = (so as { filtr?: unknown }).filtr;
        const f = xf && typeof xf === 'object' && !Array.isArray(xf) ? xf as Record<string, unknown> : {};
        const filtr: Record<string, string | number> = {};
        for (const k of ['obyekt_id', 'id', 'limit']) {
          if (f[k] == null || f[k] === '') continue;
          const n = Number(f[k]);
          if (!Number.isSafeInteger(n) || n <= 0) return Response.json({ ok: false, error: `${k} noto'g'ri` });
          filtr[k] = n;
        }
        if (f.holat != null && f.holat !== '') {
          if (!['berildi', 'bajarildi', 'qabul', 'hisoblandi', 'bekor'].includes(String(f.holat))) return Response.json({ ok: false, error: "holat noto'g'ri" });
          filtr.holat = String(f.holat);
        }
        if (bolim === 'bitta' && filtr.id == null) return Response.json({ ok: false, error: 'id kerak' });
        if (bolim === 'tarix') {
          const ids = Array.isArray(f.qator_ids) ? f.qator_ids : [];
          const kodlar = Array.isArray(f.kodlar) ? f.kodlar : [];
          if (ids.length > 60 || kodlar.length > 60 || ids.some((x) => !Number.isSafeInteger(Number(x)) || Number(x) <= 0) || kodlar.some((x) => typeof x !== 'string')) return Response.json({ ok: false, error: 'tarix: ≤60 qator va shifr' });
          (filtr as Record<string, unknown>).qator_ids = ids.map(Number);
          (filtr as Record<string, unknown>).kodlar = kodlar.map((x) => String(x).slice(0, 100));
        }
        q.set('p_bolim', bolim);
        q.set('p_filtr', JSON.stringify(filtr));
      }
      if (so.soro === 'aosr_jurnal_ol_v1') {
        const s = so as { obyekt_id?: unknown; dan?: unknown; gacha?: unknown; qator_ids?: unknown };
        const oid = Number(s.obyekt_id);
        if (!Number.isSafeInteger(oid) || oid <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(s.dan)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(s.gacha))) return Response.json({ ok: false, error: 'obyekt_id va davr kerak' });
        const ids = Array.isArray(s.qator_ids) ? s.qator_ids.map(Number).filter((x) => Number.isSafeInteger(x) && x > 0).slice(0, 500) : [];
        q.set('p_filtr', JSON.stringify({ obyekt_id: oid, dan: s.dan, gacha: s.gacha, qator_ids: ids }));
      }
      if (so.soro === 'zayavka_zanjir_v1' || so.soro === 'zayavka_kirimlar_v1') {
        const xs = so as Record<string, unknown>;
        const zanjir = so.soro === 'zayavka_zanjir_v1';
        let soni = 0;
        for (const [kalit, param] of zanjir ? [['zayavka_id', 'p_zayavka_id'], ['smeta_qator_id', 'p_qator_id']] as const : [['obyekt_id', 'p_obyekt_id']] as const) {
          if (xs[kalit] == null || xs[kalit] === '') continue;
          const n = Number(xs[kalit]);
          if (!Number.isSafeInteger(n) || n <= 0) return Response.json({ ok: false, error: `${kalit} noto'g'ri` });
          q.set(param, String(n)); soni++;
        }
        if (zanjir && soni !== 1) return Response.json({ ok: false, error: 'zayavka_id yoki smeta_qator_id kerak (bittasi)' });
      }
      if (so.soro === 'zayavka_kirimlar_v1' || so.soro === 'zayavka_tolangan_v1') {
        const izla = (so as { qidiruv?: unknown }).qidiruv;
        if (typeof izla === 'string' && izla.trim()) q.set('p_qidiruv', izla.trim().slice(0, 100));
      }
      if (so.soro === 'maydon_ol_v1') {
        const bolim = String((so as { bolim?: unknown }).bolim ?? '');
        if (!['brigadalar', 'davomat', 'prostoy', 'ishlar', 'ish_resurs', 'material', 'naryad_imzo', 'hisobotlar', 'hisobot', 'obyekt_odamlar'].includes(bolim)) return Response.json({ ok: false, error: "bolim noto'g'ri" });
        const xf = (so as { filtr?: unknown }).filtr;
        const f = xf && typeof xf === 'object' && !Array.isArray(xf) ? xf as Record<string, unknown> : {};
        const filtr: Record<string, string | number> = {};
        for (const k of ['obyekt_id', 'qator_id', 'id']) {
          if (f[k] == null || f[k] === '') continue;
          const n = Number(f[k]);
          if (!Number.isSafeInteger(n) || n <= 0) return Response.json({ ok: false, error: `${k} noto'g'ri` });
          filtr[k] = n;
        }
        for (const k of ['sana', 'dan', 'gacha']) {
          if (f[k] == null || f[k] === '') continue;
          if (typeof f[k] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f[k] as string)) return Response.json({ ok: false, error: `${k} noto'g'ri` });
          filtr[k] = f[k] as string;
        }
        if (typeof f.qidiruv === 'string' && f.qidiruv.trim()) filtr.qidiruv = f.qidiruv.trim().slice(0, 80);
        q.set('p_bolim', bolim);
        q.set('p_filtr', JSON.stringify(filtr));
      }
      if (so.soro === 'yb_ol_v1') {
        const bolim = String((so as { bolim?: unknown }).bolim ?? '');
        if (!['yuklarim', 'yuk', 'sozlama'].includes(bolim)) return Response.json({ ok: false, error: "bolim noto'g'ri" });
        const xf = (so as { filtr?: unknown }).filtr;
        const f = xf && typeof xf === 'object' && !Array.isArray(xf) ? xf as Record<string, unknown> : {};
        const filtr: Record<string, string | number> = {};
        for (const [k, v] of Object.entries(f)) {
          if (v == null || v === '') continue;
          if (['id', 'limit'].includes(k)) {
            const n = Number(v);
            if (!Number.isSafeInteger(n) || n <= 0) return Response.json({ ok: false, error: `${k} noto'g'ri` });
            filtr[k] = n;
          } else if (k === 'holat') {
            if (typeof v !== 'string' || !['qoralama', 'elon', 'takliflar', 'bron', 'yolda', 'yetkazildi', 'yopildi', 'bekor', 'muddat_tugadi', 'nizo'].includes(v)) return Response.json({ ok: false, error: "holat noto'g'ri" });
            filtr[k] = v;
          }
        }
        q.set('p_bolim', bolim);
        q.set('p_filtr', JSON.stringify(filtr));
      }
      if (so.soro === 'hodisa_obyekt_lenta') {
        const lim = Math.min(100, Math.max(1, Number(so.limit || 20)));
        q.set('p_limit', String(Number.isFinite(lim) ? lim : 20));
      }

      const rr = await fetch(
        supabaseBaseUrl(ctx.env.SUPABASE_URL) +
          '/rest/v1/rpc/t2_' + so.soro + '?' + q.toString(),
        {
          headers: {
            apikey: ctx.env.SUPABASE_KEY,
            Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY,
          },
        });
      if (!rr.ok) {
        if (rr.status === 404 && ['prorab_bugun_v1', 'hr_taqsim_ol_v1', 'tomon_kunlik_hisobot_v1', 'aosr_yetishmaydi_v1', 'bux_yozilmagan_v1', 'smeta_navbat_v1'].includes(String(so.soro))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Bu hisob bazada hali yoqilmagan (server yangilanmagan).' });
        }
        /* Qurilish maydoni: migratsiya hali qo'llanmagan (PGRST202) — mijoz «server yangilanmagan» holatini ko'rsatadi. */
        if (so.soro === 'maydon_ol_v1' && rr.status === 404 && /PGRST202/.test(await rr.text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Qurilish maydoni yozuvlari bu bazada hali yoqilmagan (server yangilanmagan).' });
        }
        /* Xarid zanjiri (20270303131000): migratsiya hali qo'llanmagan — sahifa ishlaydi, sababini aytadi. */
        if ((so.soro === 'zayavka_zanjir_v1' || so.soro === 'zayavka_kirimlar_v1' || so.soro === 'zayavka_tolangan_v1') && rr.status === 404 && /PGRST202/.test(await rr.text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Bu ma\'lumot serverda hali yoqilmagan (server yangilanmagan).' });
        }
        if (so.soro === 'tr_tamir_ol_v1' && rr.status === 404 && /PGRST202/.test(await rr.text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Texnika TO va ta’mir jurnali bu bazada hali yoqilmagan.' });
        }
        if (so.soro === 'm29_manba_v1' && rr.status === 404 && /PGRST202/.test(await rr.text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'M-29 qo‘shimcha manbalari serverda hali yoqilmagan.' });
        }
        if (so.soro === 'tr_shina_ol_v1' && rr.status === 404 && /PGRST202/.test(await rr.clone().text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Shina hisobi serverda hali yoqilmagan.' });
        }
        if (so.soro === 'bux_oy_solishtir_v1' && rr.status === 404 && /PGRST202/.test(await rr.clone().text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Tannarx va jurnal solishtiruvi serverda hali yoqilmagan.' });
        }
        if (so.soro === 'tr_mashina_tannarx_v1' && rr.status === 404 && /PGRST202/.test(await rr.text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Mashina ishi hisobi serverda hali yoqilmagan.' });
        }
        if (so.soro === 'aosr_jurnal_ol_v1' && rr.status === 404 && /PGRST202/.test(await rr.text().catch(() => ''))) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Ish jurnali serverda hali yoqilmagan.' });
        }
        if (rr.status === 404 && String(so.soro).startsWith('shartnoma_pretenziya_')) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Pretenziyalar reestri bu bazada hali yoqilmagan.' });
        }
        if (rr.status === 404 && (so.soro === 'tolov_zanjir_v1' || so.soro === 'shartnoma_tolov_qabul_holat_v1')) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Ushlanma va yakuniy qabul hisobi bu bazada hali yoqilmagan.' });
        }
        if (rr.status === 404 && so.soro === 'aosr_ijro_reja_royxat_v1') {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Sifat rejasi va PPR reestri bu bazada hali yoqilmagan.' });
        }
        if (rr.status === 404 && (so.soro === 'korrektirovka_nomzod_v1' || so.soro === 'korrektirovka_ol_v1' || so.soro === 'f2_ogoh_v1')) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Korrektirovka bu bazada hali yoqilmagan (server yangilanmagan).' });
        }
        /* Sifat va geodeziya (20270212014200): migratsiya hali qo'llanmagan — FUNKSIYA_YOQ (UI eski «noma'lum» holatini sababi bilan ko'rsatadi). */
        if (rr.status === 404 && (so.soro.startsWith('aosr_ijro_geodezist_') || so.soro === 'sklad_kirish_nazorat_royxat_v1' || so.soro === 'yetkazuvchi_qaytarish_royxat_v1' || so.soro === 'aosr_ijro_royxat_v1' || so.soro === 'aosr_fayl_royxat_v1')) {
          return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Kirish nazorati va ijro hujjatlari bu bazada hali yoqilmagan.' });
        }
        return Response.json(
          { ok: false, error: 'So\'rov bajarilmadi (' + rr.status + ')' });
      }
      let natija: unknown = narxNiqob(await rr.json(), sess.narxYopiqObyektlar);
      /* Egasi 2026-10-27: token tannarxi, foyda foizi va platforma ustamasi — faqat platforma superadmini. Bayroq RPC ning
         o'zidan (t2_platforma_superadmin(actor)) — superadmin bo'lmaganga javob SERVERDA tozalanadi. */
      if (so.soro === 'token_holat_v1' && (natija as { superadmin?: unknown } | null)?.superadmin !== true) natija = tokenHolatTozala(natija);
      /* Egasi 18.12: obuna — mijozga faqat foiz, vaqt, reja nomi va narx (QQS siz). Limit token soni / tannarx hech kimga (oq ro'yxat). */
      /* Haydovchi o'z reysini ko'radi, narx va tannarxni emas. */
      natija = transportPulTozala(so.soro, natija, Number(q.get('p_kompaniya_id')), sess);
      if (so.soro === 'obuna_holat_v1') natija = obunaHolatTozala(natija);
      if (so.soro === 'obuna_rejalar_v1') natija = obunaRejalarTozala(natija);
      if (so.soro === 'obuna_yuk_hisob_v1') natija = obunaYukTozala(natija);
      /* Aktorni bilmaydigan RPC (xarita, hodisa lentasi): summa huquqsiz odamga ketmaydi. */
      natija = soroPulTozala(so.soro, natija, obyektKid ?? Number(q.get('p_kompaniya_id')), sess);
      if (NARXLI_SOROLAR.has(String(so.soro)) && !azoKompaniyalar(sess).every((k) => pulKorinadi(sess!, k))) {
        const kid = await otaKompaniyasi(ctx.env, 't2_akt', Number((so as { akt_id?: unknown }).akt_id)).catch(() => null);
        if (kid == null || !pulKorinadi(sess, kid)) natija = jsonPulsiz(natija);
      }
      /* F-2 ogohlantirishi: ilova va Telegram tayyor matn oladi (`matn_til`), F-2 sahifasi bilan bir xil yozuvdan. */
      if (so.soro === 'f2_ogoh_v1') natija = await f2OgohMatnBilan(natija, (so as Record<string, unknown>).matn_til);
      return Response.json({ ok: true, natija, ms: Date.now() - t0 });
    }

    const jadval = String(so.jadval || '');
    if (!RUXSAT_JADVALLAR.has(jadval)) {
      return Response.json({ ok: false, error: 'Jadval ochiq emas: ' + jadval });
    }
    /* ═══ TENANT IZOLYATSIYASI (o'qish) — 2026-10-02, DEFAULT DENY ═══
     * Har jadvalning aniq siyosati `_shared/tenant-oqish.ts` da. Kompaniya ustunli jadvalga server
     * `kompaniya_id=in.(a'zo kompaniyalar)` ni MAJBURAN qo'shadi; ustunsiz jadval aniq ota yozuv
     * (obyekt/loyiha/viborka) orqali tekshiriladi; eski TIZIM_01 ko'zgusi — faqat superadmin. */
    const qaror = oqishQarori(jadval, so, sess);
    if (!qaror.ok) {
      return Response.json({ ok: false, code: qaror.code, error: qaror.error }, { status: qaror.status });
    }
    let otaKid: number | null = null;
    let dalaKompaniyalar: number[] = [];
    if (qaror.ota) {
      let okid: number | null;
      try { okid = await otaKompaniyasi(ctx.env, qaror.ota.jadval, qaror.ota.id); }
      catch { return Response.json({ ok: false, code: 'TENANT_CHECK_FAILED', error: 'Tegishlilikni tekshirib bo\'lmadi' }, { status: 502 }); }
      if (okid == null || !azoKompaniyalar(sess).includes(okid)) {
        return Response.json({ ok: false, code: 'TENANT_FORBIDDEN', error: 'Bu ma\'lumotga ruxsat yo\'q' }, { status: 403 });
      }
      /* Hajm o'qishi: smeta.read yo'q odamga (usta, brigadir, omborchi, ta'minotchi) pul ustunlari UMUMAN o'qilmaydi. */
      if (hajmOqishi(so) && sess.rol !== 'superadmin' && sess.permissionsByCompany && !sess.permissionsByCompany[okid]?.includes('smeta.read')) so.ustunlar = hajmUstunlari(so.ustunlar);
      otaKid = okid;
      if (dalachimi(sess, okid)) {
        dalaKompaniyalar = [okid];
        /* Dala odami: obyekt unga biriktirilgan bo'lishi shart (bazadagi _t2_obyekt_doira_ok bilan bir xil). */
        if (qaror.ota.jadval === 't2_obyekt') {
          const ob = await biriktirilganObyektlar(ctx.env, Number(sess.foydalanuvchi_id));
          if (!ob) return Response.json({ ok: false, code: 'SCOPE_UNAVAILABLE', error: 'Server vaqtincha javob bermadi.' }, { status: 503 });
          if (!ob.includes(qaror.ota.id)) return Response.json({ ok: false, code: 'OBYEKT_BIRIKTIRILMAGAN', error: 'Siz bu obyektga biriktirilmagansiz. Rahbaringizga ayting.' }, { status: 403 });
        }
      }
    } else {
      const soralgan = Number((so.filtr || '').match(/(?:^|&)kompaniya_id=eq\.(\d+)(?=&|$)/)?.[1] ?? 0);
      const nishon = soralgan ? [soralgan] : azoKompaniyalar(sess);
      dalaKompaniyalar = nishon.filter((k) => dalachimi(sess, k));
      const ustun = DALA_DOIRA_USTUNI[jadval];
      if (dalaKompaniyalar.length && ustun) {
        const ob = await biriktirilganObyektlar(ctx.env, Number(sess.foydalanuvchi_id));
        if (!ob) return Response.json({ ok: false, code: 'SCOPE_UNAVAILABLE', error: 'Server vaqtincha javob bermadi.' }, { status: 503 });
        qaror.qoshimchaFiltr.push(doiraFiltri(ustun, ob, nishon.filter((k) => !dalachimi(sess, k))));
      }
    }
    /* Qator ochiq, summa yopiq bo'lgan jadvallar (obyekt jami, shartnoma, kirim narxi, maosh): _shared/oqish-darajasi.ts PUL_USTUNLARI. */
    const pul = pulYashirish(jadval, so, sess, otaKid);
    if (!pul.ok) return Response.json({ ok: false, code: pul.code, error: pul.error }, { status: pul.status });
    /* Dala odamida ustiga: pul mazmunli jadvallar va umumiy ro'yxatda yo'q pul ustunlari ham yopiq. */
    if (dalaKompaniyalar.length && (dalaYopiqJadval(jadval) || pulBoyichaSoro(so))) {
      return Response.json({ ok: false, code: 'PERMISSION_DENIED', error: 'Bu ma’lumot uchun ruxsatingiz yo‘q.' }, { status: 403 });
    }
    if (pul.ustunlar) so.ustunlar = pul.ustunlar;
    /* Pul huquqi yo'q a'zo (kuzatuvchi): qatorlar hajmi bilan, narx va summa null; pul ustuni bo'yicha filtr/tartib rad. */
    const birKompaniya = /(?:^|&)kompaniya_id=eq\.(\d+)(?=&|$)/.exec(so.filtr || '');
    const narxsiz = narxsizReja(sess, jadval, so, birKompaniya ? [Number(birKompaniya[1])] : azoKompaniyalar(sess), otaKid);
    if (!narxsiz.ok) return Response.json({ ok: false, code: narxsiz.code, error: narxsiz.error }, { status: narxsiz.status });
    so.ustunlar = narxsiz.ustunlar;
    /* SMETA VERSIYASI — markaziy qoida (har ekranda emas): t2_qator sukut bo'yicha faqat faol versiya. */
    const vq = versiyaFiltri(jadval, so);
    if (!vq.ok) return Response.json({ ok: false, code: 'VERSIYA_INVALID', error: vq.error }, { status: 400 });
    /* Subpudratchi prorabi: oyna obyekt qatorlarida pul ustunlari null (_shared/oyna-narx.ts). */
    const oyna = oynaJadval(jadval, so, sess.narxYopiqObyektlar, sess.narxYopiqKompaniyalar);
    if (oyna.rad) return Response.json({ ok: false, code: 'USTUN_YOPIQ', error: 'Narx bo‘yicha saralash yoki filtr sizga ochiq emas' }, { status: 403 });
    const majburiyFiltr = [...qaror.qoshimchaFiltr, ...(vq.filtr ? [vq.filtr] : []), ...(oyna.filtr ? [oyna.filtr] : [])].map((f) => {
      const i = f.indexOf('=');
      return encodeURIComponent(f.slice(0, i)) + '=' + encodeURIComponent(f.slice(i + 1));
    }).join('&');
    const mosObyekt = (so.filtr || '').match(/(?:^|&)obyekt_id=eq\.(-?\d+)/);

    /* ══════════════════════════════════════════════════════════════
     * ⚠️ 2026-08-17 — SAHIFALAB O'QISH (1000 QATOR CHEGARASI)
     *
     * Avval bitta so'rov yuborilardi va `limit=100000` deb yozilgandi.
     * LEKIN Supabase'ning REST qatlamida SERVER TOMONDA «Max rows»
     * chegarasi bor (standart 1000) — u so'ralgan limitdan qat'i nazar
     * javobni KESIB TASHLAYDI.
     *
     * Natijasi xatarli edi: 2765 qatorlik obyekt uchun 1000 qator
     * qaytardi va summa 50% kam chiqdi. Ya'ni javob TO'LIQ EMAS, lekin
     * xato ham chiqmaydi — jim yarim ma'lumot. Tezlik sinovi buni
     * «ko'zgu eskirgan» deb ko'rsatdi va foydalanuvchi 1000 raqamini
     * o'zi payqadi.
     *
     * ENDI: sahifalab o'qiymiz (offset bilan), to'liq yig'ilguncha.
     * Bu chegara qanday sozlanganidan QAT'I NAZAR ishlaydi — serverdagi
     * sozlamaga tayanmaymiz.
     *
     * `Content-Range` dan HAQIQIY jamini olamiz va agar biror sababga
     * ko'ra hammasini ololmasak — `toliq:false` deb OCHIQ aytamiz.
     * ══════════════════════════════════════════════════════════════ */
    const kerak = Math.min(Math.max(1, so.limit || 50000), 200000);

    /* ⚠️⚠️ 2026-08-17 (3-tuzatish) — SAHIFA HAJMI ENDI MOSLASHUVCHAN.
     *
     * O'lchov shuni ko'rsatdi: vaqt ma'lumot HAJMIGA emas, BORIB-KELISH
     * soniga ketadi. 1673 qator ham, 4937 qator ham bitta so'rovda
     * ~1000 ms. Ya'ni 5 so'rov = ~5 barobar kutish.
     *
     * Avval `SAHIFA = 1000` qattiq yozilgandi — Supabase'ning standart
     * «Max rows» sozlamasi shuncha. Lekin u sozlama O'ZGARTIRILISHI
     * mumkin. Agar u 10 000 ga ko'tarilsa, bizning kod baribir 1000
     * talab so'rayverardi va tezlik yaxshilanmasdi.
     *
     * ENDI: birinchi so'rovda KATTA limit so'raymiz. Server nechta
     * qaytarsa — haqiqiy chegara o'sha. Keyingi sahifalar ham o'sha
     * hajmda so'raladi. Ya'ni foydalanuvchi Supabase'da «Max rows» ni
     * ko'tarsa, KOD O'ZGARTIRMASDAN tezlashadi; ko'tarmasa avvalgidek
     * ishlaydi. Sozlamaga bog'liqlik yo'q — moslashuv bor. */
    const SORALADI = Math.min(kerak, 10000);
    let SAHIFA = SORALADI;        // birinchi javobdan keyin aniqlanadi
    /* ⚠️ Cloudflare Worker BITTA so'rov ichida chekli sonda tashqi so'rov
       qila oladi (bepul rejada 50 ta). Byudjetdan kattasi kerak bo'lsa
       `toliq:false` qaytadi va chaqiruvchi buni KO'RADI (jim kesilmaydi). */
    const MAX_SORO_OFFSET = 20;
    /* 2026-11-06 (egasi: katta obyekt sekin) — KALIT ORALIQLARI yo'li uchun byudjet 40. Hisob: PostgREST max-rows = 1000
       (prod log: `limit=10000` → `content-range 0-999/…`), ya'ni 26 475 qatorlik obyektga kamida 27 ta sahifa kerak.
       Cloudflare bepul rejada bir chaqiruvga 50 tashqi so'rov; sessiya/rol/ilova/ota tekshiruvlari ≤ 4 (va ular
       60/20/60 s keshda) — 40 + 4 = 44 < 50, zaxira qoladi. OFFSET yo'li (noyob kalitsiz tartib) eski 20 da qoladi:
       u moliyaviy view'da o'tkazib yuborilgan qatorlarni ham hisoblaydi — chuqurroq OFFSET bazaga og'ir. */
    const MAX_SORO_KALIT = 40;

    const baza = supabaseBaseUrl(ctx.env.SUPABASE_URL) + '/rest/v1/' + jadval;
    const boshHeaders = {
      apikey: ctx.env.SUPABASE_KEY,
      Authorization: 'Bearer ' + ctx.env.SUPABASE_KEY,
    };

    type SahifaNatija =
      | { bolak: unknown[]; jami: number | null }
      | { failed: true; status: number; detail: string };

    /** Bitta sahifani o'qiydi. Upstream tafsiloti faqat keyingi xavfsiz
     * boundaryga beriladi, brauzerga hech qachon qaytarilmaydi. */
    async function sahifaOl(offset: number, limit: number,
      q: { select?: string; order?: string; qoshimchaFiltr?: string; sana?: boolean } = {}): Promise<SahifaNatija> {
      const p = new URLSearchParams();
      p.set('select', q.select || so.ustunlar || '*');
      const order = q.order || so.tartib;
      if (order) p.set('order', order);
      p.set('limit', String(limit));
      p.set('offset', String(offset));
      // Majburiy tenant filtri (server qo'shadi) brauzer filtri bilan AND qilinadi.
      // 2026-10-03: filtrdagi kodlanmagan ASCII bo'lmagan belgilar (kirillcha qidiruv) shu yerda percent-kodlanadi —
      // aks holda so'rov Supabase ga yetmasdan yiqilardi (katalog qidiruvi "keyinroq urinib ko'ring").
      const filtrUrl = (so.filtr || '').replace(/[^\x20-\x7e]+/g, (m) => encodeURIComponent(m));
      const url = baza + '?' + p.toString() + (filtrUrl ? '&' + filtrUrl : '') + (q.qoshimchaFiltr ? '&' + q.qoshimchaFiltr : '')
        + (majburiyFiltr ? '&' + majburiyFiltr : '');
      // Точное количество нужно один раз. Повторный COUNT над финансовым view
      // на каждой параллельной странице нагружал БД без новой информации.
      const sana = q.sana ?? offset === 0;
      const r = await fetch(url, { headers: sana ? { ...boshHeaders, Prefer: 'count=exact' } : boshHeaders });
      const matn = await r.text();
      if (!r.ok) return { failed: true, status: r.status, detail: matn.slice(0, 500) };
      let bolak: unknown[];
      try { bolak = JSON.parse(matn); }
      catch { return { failed: true, status: 502, detail: matn.slice(0, 500) }; }
      const cr = r.headers.get('content-range') || '';
      const jm = cr.split('/')[1];
      return { bolak: Array.isArray(bolak) ? bolak : [],
               jami: (jm && jm !== '*') ? (Number(jm) || null) : null };
    }

    /* ⚠️ 2026-08-17 (2-tuzatish) — SAHIFALAR PARALLEL O'QILADI.
     *
     * Avval sahifalar BIRIN-KETIN so'ralardi. 4937 qatorlik obyektda bu
     * 5 marta borib-kelish demakdi va Supabase tomoni 7.8 soniya chiqdi.
     * Foydalanuvchi haqli savol berdi: «bu aldamayaptimi?».
     *
     * Aldov emas edi — o'lchov halol (Sheets birinchi, ketma-ket, bir xil
     * shart) — LEKIN raqam Postgres tezligini emas, MENING KODIMNING
     * sekinligini ko'rsatardi. Bu ham yomon: noto'g'ri xulosa chiqarish
     * mumkin («Supabase kutganchalik tez emas ekan»).
     *
     * ENDI: birinchi sahifadan `Content-Range` orqali HAQIQIY jamini
     * bilamiz, keyin qolgan sahifalarni BARAVARIGA so'raymiz. Ya'ni
     * kutish vaqti = eng sekin bitta so'rov, yig'indi emas. */
    let qatorlar: unknown[] = [];
    let jamiServerda: number | null = null;
    let soro = 0;
    /** Ketma-ket raundlar soni (kalit oraliqlari) — kutish vaqti shunga proporsional. */
    let raund = 0;

    /* Bosqichma-bosqich vaqt — sekinlik QAYERDA ekanini bilish uchun.
       Taxmin qilmaymiz: birinchi so'rov (aloqa o'rnatish + tarmoq yo'li)
       va qolgan sahifalar (parallel) alohida o'lchanadi. */
    const kalitM = /^(id|qator_id)\.asc$/.exec(so.tartib || '');
    const kalit = kalitM ? kalitM[1] : null;
    const MAX_SORO = kalit ? MAX_SORO_KALIT : MAX_SORO_OFFSET;
    const tBir = Date.now();
    /* Baza uzoqda (ap-southeast-2): har ketma-ket borib-kelish ~0.3 s. Eng katta kalit birinchi sahifa bilan
       PARALLEL so'raladi (arzon: faqat kalit ustuni, indeks bo'yicha teskari) — kerak bo'lmasa e'tiborsiz qoladi. */
    const maksP = kalit && kerak > 1000 ? sahifaOl(0, 1, { select: kalit, order: kalit + '.desc', sana: false }) : null;
    void maksP?.catch(() => undefined); // ishlatilmasa ham ushlanmagan rad etish qolmasin
    const birinchi = await sahifaOl(0, SORALADI);
    const msBirinchi = Date.now() - tBir;
    let msQolgan = 0;
    soro++;
    if (maksP) soro++;
    if ('failed' in birinchi) {
      return xavfsizUpstream(birinchi.status, birinchi.detail);
    }
    qatorlar = birinchi.bolak || [];
    jamiServerda = birinchi.jami ?? null;

    /* HAQIQIY sahifa hajmi — serverning o'zi nechta berganidan bilinadi.
       Kam bergan bo'lsa: yo hammasi shu (tugadi), yo server chegarasi shu. */
    if (qatorlar.length > 0 && qatorlar.length < SORALADI) SAHIFA = qatorlar.length;

    const olinishiKerak = jamiServerda != null ? Math.min(jamiServerda, kerak) : kerak;

    /* 2026-10-20 — KALIT ORALIQLARI (OFFSET o'rniga). Tartib noyob butun kalit bo'yicha o'sishda (`id.asc` /
       `qator_id.asc`) va hammasi kerak bo'lsa: qolgan qism kalit oraliqlariga bo'linib parallel o'qiladi — har so'rov
       faqat o'z qatorlarini hisoblaydi (OFFSET esa moliyaviy view'da o'tkazib yuborilganlarni ham hisoblardi).
       Natija uzluksiz prefiks; to'liq bo'lmasa `toliq:false` (chaqiruvchi `kalit=gt.oxirgi` bilan davom etadi). */
    const kalitQiymati = (r: unknown) => {
      const v = Number((r as Record<string, unknown> | null)?.[kalit as string]);
      return Number.isSafeInteger(v) ? v : null;
    };
    const oxirgiKalit = kalit && qatorlar.length ? kalitQiymati(qatorlar[qatorlar.length - 1]) : null;
    let prefiksToliqEmas = false;

    if (kalit && maksP && oxirgiKalit != null && jamiServerda != null && kerak >= jamiServerda
        && qatorlar.length >= SAHIFA && qatorlar.length < jamiServerda) {
      const tQol = Date.now();
      const maksJ = await maksP;
      if ('failed' in maksJ) return xavfsizUpstream(maksJ.status, maksJ.detail);
      const maks = maksJ.bolak.length ? kalitQiymati(maksJ.bolak[0]) : null;
      if (maks == null) return xavfsizUpstream(502, 'KALIT_MAKS_OQILMADI');
      /* Birinchi sahifaning mahalliy zichligi (qator / kalit birligi): zich blok boshidagi bo'laklar sahifaga sig'sin. */
      const birinchiKalit = kalitQiymati(qatorlar[0]);
      const mahalliy = birinchiKalit != null && oxirgiKalit > birinchiKalit
        ? qatorlar.length / (oxirgiKalit - birinchiKalit + 1) : null;
      const reja = boshlangichReja(oxirgiKalit, maks, jamiServerda - qatorlar.length, SAHIFA, MAX_SORO - soro, mahalliy);
      while (soro < MAX_SORO) {
        const ochiq = reja.oraliqlar.filter((o) => !o.tugadi).slice(0, MAX_SORO - soro);
        if (!ochiq.length) break;
        soro += ochiq.length;
        raund++;
        const boshlar = new Map(ochiq.map((o) => [o, o.kursor] as const));
        const natijalar = await Promise.all(ochiq.map((o) => sahifaOl(0, SAHIFA,
          { sana: false, qoshimchaFiltr: kalit + '=gt.' + o.kursor + '&' + kalit + '=lte.' + o.yuqori })));
        for (let i = 0; i < ochiq.length; i++) {
          const nat = natijalar[i];
          if ('failed' in nat) return xavfsizUpstream(nat.status, nat.detail);
          if (!oraliqgaQosh(ochiq[i], nat.bolak, kalit, SAHIFA)) return xavfsizUpstream(502, 'KALIT_TARTIBI_BUZILDI');
        }
        /* To'lib qolgan oraliqlar — qolgan qismi o'zi ko'rsatgan zichlik bo'yicha keyingi raundga bo'linadi. */
        const olingan = reja.oraliqlar.reduce((s, o) => s + o.qatorlar.length, qatorlar.length);
        qaytaBol(reja, boshlar, SAHIFA, MAX_SORO - soro, jamiServerda - olingan);
      }
      const yig = prefiksYigi(reja);
      qatorlar = qatorlar.concat(yig.qatorlar);
      prefiksToliqEmas = !yig.toliq;
      msQolgan = Date.now() - tQol;
    } else if (qatorlar.length >= SAHIFA && qatorlar.length < olinishiKerak) {
      /* Qolgan sahifalar ro'yxati — hammasi BIR VAQTDA */
      const vazifalar: Promise<SahifaNatija>[] = [];
      for (let off = qatorlar.length; off < olinishiKerak && vazifalar.length < MAX_SORO - 1;
           off += SAHIFA) {
        vazifalar.push(sahifaOl(off, Math.min(SAHIFA, olinishiKerak - off)));
      }
      soro += vazifalar.length;

      const tQol = Date.now();
      const natijalar = await Promise.all(vazifalar);
      msQolgan = Date.now() - tQol;
      for (const nat of natijalar) {
        if ('failed' in nat) return xavfsizUpstream(nat.status, nat.detail);
        if (nat.bolak?.length) qatorlar = qatorlar.concat(nat.bolak);
      }
    }

    const { qatorlar: korinadigan, yopildi: narxYopiq } = narxsiz.qoll(qatorlar);
    qatorlar = korinadigan;

    /* HALOL BAYROQ: hammasini oldikmi? Ko'zgu to'liq bo'lmasa
       chaqiruvchi buni bilishi SHART — yarim ma'lumot ustida
       hisob-kitob qilinmasin. */
    const toliq = prefiksToliqEmas ? false : jamiServerda === null
      ? soro < MAX_SORO
      : qatorlar.length >= jamiServerda;

    qatorlar = oyna.niqob(qatorlar); // subpudratchi prorabi (_shared/oyna-narx.ts)

    /* ⏱ TEZLIK BYUDJETI (2026-09-25, egasi: "har safar tezlatib berish yechim
       emas — tizim moslashishi kerak"). Byudjetdan oshgan o'qish jim qolmaydi:
       Cloudflare logiga tuzilgan yozuv (jadval, obyekt, qator soni, vaqt
       taqsimoti) va javobda `sekin: true`. Baza tomoni:
       supabase/tests/t2_obyekt_read_model_tezlik_contract.sql. */
    const ms = Date.now() - t0;
    const sekin = ms > TEZLIK_BYUDJETI_MS;
    if (sekin) {
      console.warn(JSON.stringify({
        hodisa: 'sb_sekin_oqish', jadval, obyekt_id: mosObyekt ? Number(mosObyekt[1]) : null,
        soni: qatorlar.length, soro, raund, msBirinchi, msQolgan, ms, byudjet: TEZLIK_BYUDJETI_MS,
      }));
    }

    const korinish = pul.qolla(qatorlar);
    return Response.json({
      ok: true,
      qatorlar: dalaKompaniyalar.length ? pulsiz(korinish.qatorlar, dalaKompaniyalar) : korinish.qatorlar,
      ...(korinish.yashirin.length ? { yashirin: korinish.yashirin } : {}),
      soni: qatorlar.length,
      jamiServerda,
      toliq,
      soro,
      raund,
      /* Vaqt taqsimoti — optimallashtirishni taxmin bilan emas, o'lchov
         bilan qilish uchun. msBirinchi katta bo'lsa muammo TARMOQ
         MASOFASIDA (Supabase regioni), msQolgan katta bo'lsa — HAJMDA. */
      msBirinchi,
      msQolgan,
      ms,
      ...(sekin ? { sekin: true } : {}),
      /* Ekran «0» yoki «narxsiz» o'rniga sababini ayta olsin. */
      ...(narxYopiq ? { pul_yopiq: true } : {}),
    });
  } catch (err: unknown) {
    return xavfsizUpstream(502, err);
  }
};
