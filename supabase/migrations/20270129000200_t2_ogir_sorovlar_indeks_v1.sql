-- OGIR-SOROVLAR-20261203 — og'ir so'rovlar tahlili (faqat kod/migratsiyadan; prod'ga ULANILMAGAN, raqamlar O'LCHANMAGAN).
-- Hujjat: docs/ops/OGIR_SOROVLAR_2026-12-03.md. Bu migratsiya ATAYLAB MINIMAL: tahlil ko'rsatdiki, 28-90 s so'rovning asosiy sababi
-- yetishmayotgan indeks EMAS (t2_qator/t2_akt_qator/t2_outbox/t2_azolik/t2_qator_muhr da kerakli indekslar bor), balki
--   (1) MCP so'rovlarida `t2_qator_holat` ga `h.obyekt_id = $1` sharti yo'qligi (zm quyi so'rovi butun bazani hisoblaydi) — kod o'zgarishi, doc §2;
--   (2) kunduzgi cron'lar va yuk ostida o'z-o'zini kuchaytiruvchi job 37 / 8 — cron o'zgarishi, PR tavsifida tavsiya;
--   (3) /api/object-financials har chaqiruvda butun kompaniya t2_qator'ini (~140k) qayta o'qishi — keshsiz, doc §4.
-- Shu sabab bu yerda faqat bitta TOR (partial) indeks: cron (t2_obyekt_ustama_yangila_v1 — job 37,
-- _t2_obyekt_ustama_hisobla_v1, t2_zakazchik_obyektlar_v2) dagi `t2_akt where obyekt_id = ? and tur = 'f2' and lifecycle_status = 'approved'`
-- predikatiga aynan mos. Hajmi: faqat tasdiqlangan F2 aktlari (o'nlab-yuzlab qator) — bir necha KB; yozishga ta'siri ~0.
-- LOCK: Supabase migratsiyasi tranzaksiyada ishlaydi, `create index concurrently` mumkin emas (repo'da ham shunday: oddiy `create index if not exists`).
--   Oddiy create index t2_akt'da SHARE lock oladi (yozishni to'xtatadi, o'qishni emas); t2_akt kichik jadval (ming qator tartibida) — qurilish ms.
--   t2_qator/t2_akt_qator (140k/48k) ga INDEKS QO'SHILMAGAN — o'sha jadvallarda qurilish lock'i va disk (500 MB chegara) xavfi bor.
-- Funksiya/view/cron o'zgarmaydi. Migratsiyada o'z begin/commit YO'Q. Qaytarish: .rollback.sql.

create index if not exists t2_akt_f2_tasdiq_obyekt_ix
  on public.t2_akt (obyekt_id, kompaniya_id)
  where tur = 'f2' and lifecycle_status = 'approved';

comment on index public.t2_akt_f2_tasdiq_obyekt_ix is
  'OGIR-SOROVLAR-20261203: tasdiqlangan F2 aktlari obyekt bo''yicha (ustama keshi cron + zakazchik_obyektlar). Tor partial indeks.';
