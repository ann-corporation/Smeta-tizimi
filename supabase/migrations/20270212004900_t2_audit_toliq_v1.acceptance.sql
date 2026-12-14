-- Qabul 20270212004900 (audit to'liq). psql -v ON_ERROR_STOP=1 -f ... ; hammasi BEGIN..ROLLBACK ichida, hech narsa saqlanmaydi.
-- A) Tuzilma: ustunlar, indeks, yagona trigger funksiya, 4 eski trigger yo'q (qo'sh yozuv yo'q), har jadvalda aynan BITTA t2_audit_toliq.
-- B) Append-only daftarlar: trigger YO'Q, lekin qatorlar aktor ustuniga ega (t2_bux_provodka.aktor_id; t2_token_harakat.operation_id) — NOTICE bilan hisobot.
-- C) DALIL: sintetik kompaniya + a'zolik (kompaniya 17 ga TEGILMAYDI) da BITTA tranzaksiyada UPDATE -> oldin/keyin faqat o'zgargan kalit; keyin ROLLBACK.
begin;
do $$
declare t text; n int;
begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_audit_log' and column_name in ('oldin', 'keyin')) <> 2 then
    raise exception 'AUDIT_TOLIQ: oldin/keyin ustunlari yo''q';
  end if;
  if to_regclass('public.t2_audit_log_komp_vaqt_idx') is null then raise exception 'AUDIT_TOLIQ: (kompaniya_id, yaratilgan_vaqt) indeksi yo''q'; end if;
  if to_regprocedure('public.t2_audit_toliq_trigger()') is null then raise exception 'AUDIT_TOLIQ: trigger funksiya yo''q'; end if;
  foreach t in array array['t2_akt','t2_erp_taminot','t2_shartnoma','t2_tolov'] loop
    select count(*) into n from pg_trigger where tgrelid = ('public.' || t)::regclass and tgfoid = 'public.t2_audit_trigger'::regproc and not tgisinternal;
    if n <> 0 then raise exception 'AUDIT_TOLIQ: % da eski audit trigger qolgan (qo''sh yozuv)', t; end if;
  end loop;
  foreach t in array array['t2_akt','t2_erp_taminot','t2_shartnoma','t2_tolov','t2_azolik','t2_forma3','t2_bitim','t2_aosr','t2_tolov_sorov','t2_hr_oylik',
                           't2_bux_bank_qator','t2_bux_davr','t2_bux_ish_haqi_hujjat','t2_bux_kassa_order','t2_bux_os','t2_bux_sozlama'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    select count(*) into n from pg_trigger where tgrelid = ('public.' || t)::regclass and tgfoid = 'public.t2_audit_toliq_trigger'::regproc and not tgisinternal;
    if n <> 1 then raise exception 'AUDIT_TOLIQ: % da t2_audit_toliq soni % (1 kerak)', t, n; end if;
  end loop;
  foreach t in array array['t2_bux_provodka','t2_token_harakat'] loop
    select count(*) into n from pg_trigger where tgrelid = ('public.' || t)::regclass and tgfoid = 'public.t2_audit_toliq_trigger'::regproc and not tgisinternal;
    if n <> 0 then raise exception 'AUDIT_TOLIQ: % append-only daftar, trigger bo''lmasligi kerak', t; end if;
  end loop;
  if has_function_privilege('anon', 'public.t2_audit_toliq_trigger()', 'execute') or has_function_privilege('authenticated', 'public.t2_audit_toliq_trigger()', 'execute') then
    raise exception 'AUDIT_TOLIQ: trigger funksiya anon/authenticated ga ochiq';
  end if;
  raise notice 'B) t2_bux_provodka aktor_id bor: %, operation_id bor: %',
    exists (select 1 from information_schema.columns where table_name = 't2_bux_provodka' and column_name = 'aktor_id'),
    exists (select 1 from information_schema.columns where table_name = 't2_bux_provodka' and column_name = 'operation_id');
  raise notice 'B) t2_token_harakat operation_id bor: %, aktor ustuni (foydalanuvchi_id) bor: %',
    exists (select 1 from information_schema.columns where table_name = 't2_token_harakat' and column_name = 'operation_id'),
    exists (select 1 from information_schema.columns where table_name = 't2_token_harakat' and column_name = 'foydalanuvchi_id');
end $$;

do $$
declare k bigint; u bigint; a bigint; r record; n0 bigint;
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('TEST_AUDIT_TOLIQ', 'TATQ', true) returning id into k;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('tatq_user', 'tatq', 'faol') returning id into u;
  select count(*) into n0 from public.t2_audit_log where kompaniya_id = k and modul = 'azolik';
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (u, k, 'kuzatuvchi', 'faol') returning id into a;
  perform set_config('t2.kim', 'actor:999999', true);
  update public.t2_azolik set rol = 'pto' where id = a;
  select * into r from public.t2_audit_log where kompaniya_id = k and modul = 'azolik' and amal_turi = 'ozgardi' order by id desc limit 1;
  if r.id is null then raise exception 'AUDIT_TOLIQ: UPDATE yozuvi yo''q'; end if;
  -- Prodda t2_azolik_role_permission_version_v2 rol o'zgarganda ruxsat_versiya ni oshiradi: u ham HAQIQIY o'zgargan kalit.
  -- Shuning uchun aniq 'rol' o'zgarishi + faqat ruxsat_versiya qo'shimcha kalit bo'lishi mumkin (boshqa kalit YO'Q), shovqin kaliti emas.
  if r.oldin ->> 'rol' is distinct from 'kuzatuvchi' or r.keyin ->> 'rol' is distinct from 'pto'
     or exists (select 1 from jsonb_object_keys(r.oldin) jk where jk not in ('rol', 'ruxsat_versiya'))
     or exists (select 1 from jsonb_object_keys(r.keyin) jk where jk not in ('rol', 'ruxsat_versiya'))
     or (select count(*) from jsonb_object_keys(r.oldin)) <> (select count(*) from jsonb_object_keys(r.keyin)) then
    raise exception 'AUDIT_TOLIQ: oldin/keyin noto''g''ri: % / %', r.oldin, r.keyin;
  end if;
  if r.kim <> 'actor:999999' then raise exception 'AUDIT_TOLIQ: aktor yozilmadi: %', r.kim; end if;
  if (select count(*) from public.t2_audit_log where kompaniya_id = k and modul = 'azolik') <> n0 + 2 then raise exception 'AUDIT_TOLIQ: yozuvlar soni noto''g''ri (insert + update kutilgan)'; end if;
  raise notice 'OK  C) sintetik UPDATE: oldin/keyin faqat o''zgargan kalit, aktor yozildi';
end $$;
rollback;
