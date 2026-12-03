# Og'ir so'rovlar tahlili — 2026-12-03 (OGIR-SOROVLAR-20261203)

**Muhim:** prod bazaga ULANILMAGAN (Micro, disk IO zaxirasi tugagan). Tahlil faqat kod va migratsiyalardan. Hech qanday vaqt/reja raqami **o'lchanmagan**; "kutilgan ta'sir" — taxmin. Quyidagi barcha farazlar bazani tiklangach `EXPLAIN (ANALYZE, BUFFERS)` bilan tasdiqlanadi (§6).

## 0. Xulosa
1. 28–90 s li «pastki/ortiqcha» so'rovning asosiy sababi **indeks yo'qligi emas**, balki so'rov shakli: `t2_qator_holat` ga faqat `h.qator_id = q.id` bilan ulanadi, `h.obyekt_id = $1` yo'q. View ichidagi `zm` quyi so'rovi (zamena) obyektga bog'lanmay, **butun bazadagi** (~140k qator) zamena qatorlari uchun `t2_almashtirilgan_hajm()` ni hisoblashi mumkin. Tuzatish — kod (8 joy), migratsiya emas.
2. Job 37 (ustama) va job 8 (outbox) "job startup timeout" — bazaning umumiy to'yinishi alomati; ikkalasi ham o'zi arzon (outbox) yoki o'zi yukni kuchaytiradi (ustama: xatoda butun funksiya rollback, ayni obyektdan qayta boshlanadi). Tuzatish — cron jadvali (PR tavsifida tavsiya).
3. `/api/object-financials` (36 obyekt) har chaqiruvda butun kompaniya `t2_qator` ini (~140k) o'qiydi, keshsiz (`no-store`). Normal bazada ~1 s (AUDIT_TEZLIK), yuklangan bazada 45 s dan oshadi. Indeks yordam bermaydi; kesh/chaqiruvlarni kamaytirish kerak.
4. Migratsiyada faqat bitta tor partial indeks (kichik ta'sir, "sug'urta"). t2_qator/t2_akt_qator ga yangi indeks **ataylab qo'shilmadi** (qurilish lock'i, disk chegarasi, mavjud indekslar yetarli).

## 1. «pastki» rekursiv so'rov (`with recursive pastki`)
- Joy: `mcp/smeta-mcp/src/tools/ish-oqimi.ts:113` (`ORTIQCHA_SQL`), `:100` (`MUMKIN_SQL`), `:139` (`bolimIdlari`).
- Rekursiya o'zi arzon: `c.ota_id = p.id and c.obyekt_id = $1` — `t2_qator_ota_idx` (6,5 mln skan, ishlayapti), bo'lim daraxti ming qator ichida. `$3` NULL bo'lsa anchor bo'sh.
- Sekin joy: `from t2_qator q join t2_qator_holat h on h.qator_id = q.id where q.obyekt_id = $1`. View (`20261203001600_t2_qator_holat_tezlik_v1.sql`) sarlavhasida aytilgani — «obyekt_id / id sharti ekvivalentlik orqali zm ichiga tushadi» — faqat **`h.obyekt_id = const`** bo'lganda to'g'ri. `q.obyekt_id = $1` view ichidagi `t2_qator q2` ga o'tmaydi (o'zaro tenglik sinfi yo'q) → `zm` (`id IN (replaces_line_id…) OR ota_id IN (…)` — OR ichidagi hashed SubPlan, indeks ishlamaydi, seq scan ~140k) butun baza bo'yicha, har zamena qatoriga plpgsql `t2_almashtirilgan_hajm` (ichida `t2_akt_qator`/`t2_akt` so'rovlari). Bu AUDIT_TEZLIK dagi «t2_qator seq scan ~104k qator/skan» bilan mos (faraz).
- Ayni naqsh boshqa joylarda ham (obyekt sharti faqat `q` da): `ish-oqimi.ts:102,122,672`, `tools/pto.ts:250,391`, `tools/qidiruv.ts:81`, `tools/obyekt.ts:104`.
- Tuzatish (kod, **bu PR da emas**: `ish-oqimi.ts`/`pto.ts` ANTIGRAVITY-MCP-AI-V040 / JARVIS-MCP-R2-NORMATIVES qulfida): har joyda `join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = $1`. Natija bir xil (`h.obyekt_id = q.obyekt_id`). Ko'rsatma: qulf egasi bilan kelishib alohida kichik PR.
- Migratsiya: indeks kerak emas. Xavf (kod tuzatishida): past.

## 2. Cron 37 — `t2_obyekt_ustama_yangila` (`20261218100000_t2_obyekt_ustama_kesh_v1.sql:63`, hisob `:31`)
- Nima qiladi: asosiy kesh yangilangan har obyekt uchun har tasdiqlangan F2 akti bo'yicha `_t2_f2_ustamali` + jami (n+1 chaqiruv). Obyekt 153 (23 akt) ≈ 8 s+ (migratsiya sharhi).
- Allaqachon dirty-asosli (kesh versiyasi farqi) — butun jadval emas. Nomzod so'rovi arzon (38 obyekt, `t2_akt_obyekt_idx`; yangi partial indeks shuni qoplaydi).
- Muammo (yuk ostida): `for … order by o.id` tsiklida **exception bloki yo'q**. 60 s `statement_timeout` (20261225000000) bitta og'ir obyektda otilsa, butun funksiya rollback → keyingi ishga tushishda xuddi shu eng kichik id dan qayta; hech narsa saqlanmaydi, har urinish 60 s IO yeydi (o'z-o'zini kuchaytirish). `exception when others` statement_timeout (QUERY_CANCELED) ni ushlamaydi, shuning uchun funksiya almashtirish bu yerda ishonchli yechim emas va testlanmaydi → migratsiyaga kiritilmadi.
- Tavsiya (cron, PR tavsifida): tiklanguncha job 37 ni to'xtatib, kechasi qo'lda; `kunduz_tinch` (20270129000100) allaqachon `2-59/5` qiladi — qo'llanganini tekshiring. Keyingi bosqich (kod): obyekt bo'yicha `hisob_ms` yoki xato belgisi bilan og'ir obyektni navbat oxiriga surish.
- Kutilgan ta'sir (faraz): yuk ~2,5x kamayadi (5 daq vs 2 daq); xavf past.

## 3. Cron 8 — `t2_outbox_ishlov_v1` (`20261217700000_t2_tomon_uzilish_tuzatish_v1.sql:36`, cron `t2-outbox-bildirishnoma`)
- So'rovlar: kursor `for update`; `min(id) where id > kursor and yaratildi >= now()-60s` (pkey / `t2_outbox_yaratildi_idx`); partiya `id > kursor order by id limit 500` (pkey). `t2_azolik` ga `kompaniya_id = any(...)` — `ix_fk_t2_azolik_kompaniya_id_fkey` bor. Outbox ~46 qator (DB_HAJM_REJA). Indeks kerak emas.
- Qimmat qism faqat hodisa bor paytda: `t2_azolik_permissions_v2(a.id)` har (hodisa × a'zo) uchun. Bo'sh outbox'da funksiya deyarli bepul, lekin har ishga tushishda `insert … on conflict` va kursor `for update` (qulf). "job startup timeout" = pg_cron ishchi/ulanish yo'q — funksiya sababi emas, baza to'yinishi.
- Tavsiya: `*/5` (DB_HAJM_REJA tavsiyasi; `kunduz_tinch` `1-59/5` qiladi) + `set statement_timeout='60s'` buyrug'ida. Xavf: bildirishnoma 5 daq gacha kechikadi.

## 4. `/api/object-financials` → `t2_object_financials_v1`
- Joy: `frontend/functions/api/object-financials.ts` (RPC chaqiruvi, `Cache-Control: no-store`), SQL: `supabase/migrations/20261222000000_t2_object_financials_tez_v2.sql` (CTE `q materialized`: `kompaniya_id = ? and obyekt_id = any(ids)`).
- Reja (faraz): `t2_qator_komp_idx` bo'yicha 36 obyektning barcha qatori (~140k heap o'qish) + har qatorga `nom ~* 'ЗАТРАТЫ…МАШИНИСТ'` regex + `t2_akt_qator` (48k) agregati. Indekslar mavjud (`t2_akt_qator_akt_id_id_idx`, `t2_akt_qator_obyekt_idx`); yetishmayotgan indeks yo'q. `nom` kerak bo'lgani uchun covering/index-only skan ham yordam bermaydi.
- Sabab: ish hajmi (butun kompaniya) × har chaqiruvda × keshsiz; IO tugaganda 502.
- Tavsiya (kod, bu PR emas): (a) mijozda 36 obyektni 200 limitigacha bitta emas, ro'yxatdagi ko'rinadiganlarga cheklash/partiyalash; (b) shlyuzda 30–60 s kesh (`s-maxage`) yoki `t2_obyekt_kesh`/`t2_obyekt_jami_kesh` ga o'tkazish (pul qoidalari — alohida PR + acceptance); (c) `driver_labor` ni saqlanadigan belgi qilish (jadval qayta yozish — katta, tavsiya etilmaydi hozir).

## 5. Migratsiya: `20270129000200_t2_ogir_sorovlar_indeks_v1.sql`
- `t2_akt_f2_tasdiq_obyekt_ix` — `t2_akt (obyekt_id, kompaniya_id) where tur='f2' and lifecycle_status='approved'`. Mos predikat: ustama yangilovchi nomzodi, `_t2_obyekt_ustama_hisobla_v1`, `t2_zakazchik_obyektlar_v2`.
- Lock: repo'da indekslar oddiy `create index if not exists` (tranzaksiya, `concurrently` yo'q). `t2_akt` kichik, SHARE lock ms; t2_qator/t2_akt_qator ga indeks qo'shilmadi.
- Funksiya/view/cron o'zgarmadi → SQL test talab etilmaydi; `.acceptance.sql` (faqat o'qish) va `.rollback.sql` bor. Lokal: `supabase/tests/*-pglite.mjs` to'liq prod sxemasiz bu migratsiyani qamramaydi (prod sxema/cron kerak); lokal SQL tekshiruvi o'tkazilmadi.
- Ta'sir: kichik; asosiy yutuq §1–§4 dagi kod/cron tuzatishlaridan.

## 6. Tiklangach o'lchash (egasi; avval/keyin, `EXPLAIN (ANALYZE, BUFFERS, SETTINGS)`; ish soatidan tashqarida, `begin; … rollback;`)
```sql
-- 6.1 Hozirgi (sekin) shakl, obyekt 151
explain (analyze, buffers) with recursive pastki as (
  select q.id from public.t2_qator q where q.id = :bolim_id and q.obyekt_id = 151
  union all select c.id from public.t2_qator c join pastki p on c.ota_id = p.id where c.obyekt_id = 151)
select q.id, h.f2_hajm, h.fakt_hajm from public.t2_qator q join public.t2_qator_holat h on h.qator_id = q.id
 where q.obyekt_id = 151 and coalesce(q.versiya_holat,'faol')='faol' and q.tur in ('bl','rs','mat','ob')
   and h.f2_hajm is not null and q.id in (select id from pastki);
-- 6.2 Tuzatilgan: faqat "and h.obyekt_id = 151" qo'shilgan (join ichida) — qiymatlar bir xilligini EXCEPT ALL bilan tekshiring
-- (… join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = 151 …). Qarang: Buffers (shared hit/read), "Seq Scan on t2_qator" yo'qligi, zm uchun rows.
-- 6.3 Financials (36 obyekt: kompaniya/ids ni o'zgartiring)
explain (analyze, buffers) select public.t2_object_financials_v1(:kompaniya_id, :actor_id, array[...36 id...]);
-- 6.4 Ustama nomzodlari + indeks
explain (analyze, buffers) select o.id from public.t2_obyekt o join public.t2_obyekt_kesh k on k.obyekt_id=o.id
 left join public.t2_obyekt_ustama_kesh u on u.obyekt_id=o.id
 where not exists (select 1 from public.t2_obyekt_kesh_iflos i where i.obyekt_id=o.id)
   and exists (select 1 from public.t2_akt t where t.obyekt_id=o.id and t.tur='f2' and t.lifecycle_status='approved')
   and (u.obyekt_id is null or u.kesh_hisoblandi is distinct from k.hisoblandi);
-- 6.5 Outbox (bo'sh va to'lgan holat)
explain (analyze, buffers) select public.t2_outbox_ishlov_v1('bildirishnoma', 500);   -- yozadi (kursor) — begin/rollback ichida
-- 6.6 Cron tarixi: job 37 va 8 haqiqatan timeout/xato bilan qayta boshlanyaptimi (faraz §2)
select jobid, status, count(*), avg(end_time-start_time), max(end_time-start_time), max(left(return_message,80))
  from cron.job_run_details where start_time > now() - interval '1 day' and jobid in (8,37,38,41) group by 1,2 order by 1,2;
select jobid, jobname, schedule, active, command from cron.job order by jobid;   -- 41 qaysi job: reponi'da jobid→nom xaritasi yo'q
select relname, seq_scan, seq_tup_read, idx_scan, n_dead_tup, last_autovacuum from pg_stat_user_tables where relname in ('t2_qator','t2_akt_qator','t2_akt') ;
```
Muvaffaqiyat mezoni (taxmin): 6.2 da `Seq Scan on t2_qator` yo'qoladi, `shared read` buffer 10x+ kamayadi, 6.1 ga nisbatan sekundlar → yuzlab ms. Bular tasdiqlanmagan.

## 7. Xavflar / cheklovlar
- Hech narsa prod'da tekshirilmagan; §1 sababi eng ehtimoliy faraz (view sarlavhasidagi izohga tayanadi), 6.1/6.2 bilan tasdiqlang.
- 41-job nomi repoda yo'q (6.6 so'rovi).
- Kod tuzatishlari qulflangan fayllarda — koordinatsiya kerak.
