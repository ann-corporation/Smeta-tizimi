-- ACCEPTANCE: 20270212011300 - subpudrat zanjiri. BEGIN..ROLLBACK, sintetik ma'lumot (hech narsa qolmaydi). Prod'da ISHLATILMAYDI.
-- Talab: 20261216300000 va 20270212011300 qo'llangan. Zanjir: A (bosh pudratchi) -> B (sub) -> C (sub-sub).
begin;
set local statement_timeout = '300s';

do $acc$
declare
  ka bigint; kb bigint; kc bigint; ua bigint; ub bigint; uc bigint; ob bigint; q1 bigint; al_ab bigint; al_bc bigint; al_ca bigint;
  t1 bigint; t2 bigint; s1 bigint; s2 bigint; r jsonb; v_oy date := date_trunc('month', current_date)::date; m text;
begin
  -- Katalog: ustun, indekslar, triggerlar, faqat service_role
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_sub_topshiriq' and column_name = 'ota_topshiriq_id') then
    raise exception 'FAIL ota_topshiriq_id yo''q';
  end if;
  if to_regclass('public.t2_sub_topshiriq_qator_faol_uq') is not null then raise exception 'FAIL eski qator indeksi qolgan'; end if;
  if to_regclass('public.t2_sub_topshiriq_qator_ildiz_faol_uq') is null or to_regclass('public.t2_sub_topshiriq_ota_sub_faol_uq') is null then
    raise exception 'FAIL yangi indekslar yo''q';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 't2_sub_zanjir_qorovul') or not exists (select 1 from pg_trigger where tgname = 't2_sub_zanjir_qabul_qorovul') then
    raise exception 'FAIL qorovul triggerlari yo''q';
  end if;
  if has_function_privilege('authenticated', 'public.t2_sub_zanjir_v1(bigint,bigint,bigint)', 'execute')
     or has_function_privilege('anon', 'public.t2_sub_zanjir_v1(bigint,bigint,bigint)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_sub_zanjir_v1(bigint,bigint,bigint)', 'execute') then
    raise exception 'FAIL t2_sub_zanjir_v1 faqat service_role bo''lishi kerak';
  end if;

  update public.t2_tomon_resurs set faol = true where kalit in ('sub_ish', 'sub_akt');
  insert into public.t2_kompaniya (nom, kod, inn, faol) values ('ACCZ_A', 'ACCZ-A', '920001131', true) returning id into ka;
  insert into public.t2_kompaniya (nom, kod, inn, faol) values ('ACCZ_B', 'ACCZ-B', '920001132', true) returning id into kb;
  insert into public.t2_kompaniya (nom, kod, inn, faol) values ('ACCZ_C', 'ACCZ-C', '920001133', true) returning id into kc;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('accz_a', 'A', 'faol') returning id into ua;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('accz_b', 'B', 'faol') returning id into ub;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('accz_c', 'C', 'faol') returning id into uc;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'boss', 'faol'), (ub, kb, 'boss', 'faol'), (uc, kc, 'boss', 'faol');
  insert into public.t2_obyekt (nom, kompaniya_id) values ('ACCZ-obyekt', ka) returning id into ob;
  insert into public.t2_qator (obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx, summa, tartib)
    values (ob, ka, 'bl', 'ACCZ-1', 'ACCZ ish', 'm3', 100, 50, 5000, 1) returning id into q1;
  insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id)
    values (ka, kb, 'pudratchi', 'subpudratchi', 'subpudrat', 'faol', ua) returning id into al_ab;
  insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id)
    values (kb, kc, 'pudratchi', 'subpudratchi', 'subpudrat', 'faol', ub) returning id into al_bc;
  insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id)
    values (kc, ka, 'pudratchi', 'subpudratchi', 'subpudrat', 'faol', uc) returning id into al_ca;
  insert into public.t2_tomon_grant (aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id)
    values (al_ab, ka, kb, 'sub_ish', array['korish'], ob, ua);

  insert into public.t2_sub_topshiriq (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, hajm, narx, kim_actor)
    values (ka, kb, al_ab, ob, q1, 100, 40, ua) returning id into t1;
  insert into public.t2_sub_topshiriq (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, ota_topshiriq_id, hajm, narx, kim_actor)
    values (kb, kc, al_bc, ob, q1, t1, 60, 30.55, ub) returning id into t2;

  -- Qorovul: hajm, halqa, qo'shni, bekor
  begin
    insert into public.t2_sub_topshiriq (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, ota_topshiriq_id, hajm, kim_actor)
      values (kb, ka, al_ab, ob, q1, t1, 1, ub);
    raise exception 'FAIL halqa o''tdi';
  exception when check_violation then get stacked diagnostics m = message_text; if m not like 'ZANJIR_HALQA%' then raise exception 'FAIL halqa: %', m; end if;
  end;
  begin
    insert into public.t2_sub_topshiriq (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, ota_topshiriq_id, hajm, kim_actor)
      values (kc, ka, al_ca, ob, q1, t2, 1, uc);
    raise exception 'FAIL halqa (C->A) o''tdi';
  exception when check_violation then get stacked diagnostics m = message_text; if m not like 'ZANJIR_HALQA%' then raise exception 'FAIL halqa C->A: %', m; end if;
  end;
  begin
    update public.t2_sub_topshiriq set hajm = 59 where id = t1;
    raise exception 'FAIL ota hajmi kamaydi';
  exception when check_violation then get stacked diagnostics m = message_text; if m not like 'ZANJIR_HAJM_PAST%' then raise exception 'FAIL hajm past: %', m; end if;
  end;
  begin
    update public.t2_sub_topshiriq set holat = 'bekor' where id = t1;
    raise exception 'FAIL bolali topshiriq bekor bo''ldi';
  exception when check_violation then get stacked diagnostics m = message_text; if m not like 'ZANJIR_BOLA_BOR%' then raise exception 'FAIL bola bor: %', m; end if;
  end;

  -- Pul qorovuli: 2-daraja akti qabulga o'tmaydi; ildiz akti o'tadi
  insert into public.t2_sub_akt (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, oy, holat, kim_actor) values (kb, kc, al_bc, ob, v_oy, 'yuborilgan', uc) returning id into s2;
  insert into public.t2_sub_akt_qator (sub_akt_id, topshiriq_id, hajm, narx) values (s2, t2, 10, 30.55);
  begin
    update public.t2_sub_akt set holat = 'qabul' where id = s2;
    raise exception 'FAIL 2-daraja akti qabul bo''ldi';
  exception when check_violation then get stacked diagnostics m = message_text; if m not like 'ZANJIR_QABUL_QAROR_KERAK%' then raise exception 'FAIL qabul qorovuli: %', m; end if;
  end;
  insert into public.t2_sub_akt (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, oy, holat, kim_actor) values (ka, kb, al_ab, ob, v_oy, 'yuborilgan', ub) returning id into s1;
  insert into public.t2_sub_akt_qator (sub_akt_id, topshiriq_id, hajm, narx) values (s1, t1, 12.5, 40);
  update public.t2_sub_akt set holat = 'qabul' where id = s1;

  -- Ko'rinish: C faqat o'z bog'inini (B -> C) ko'radi, A narxi/nomi yo'q
  r := public.t2_sub_zanjir_v1(uc, kc, al_bc);
  if r->>'ok' <> 'true' or jsonb_array_length(r->'tugunlar') <> 1 then raise exception 'FAIL C zanjiri: %', r; end if;
  if (r->'tugunlar'->0->'yuqori'->>'narx')::numeric <> 30.55 or r::text like '%ACCZ_A%' or r::text like '%"narx": 40%' then raise exception 'FAIL C begona narx/nom: %', r; end if;
  if (r->'tugunlar'->0->'yuqori'->>'kutilayotgan_hajm')::numeric <> 10 then raise exception 'FAIL C kutilayotgan: %', r; end if;
  -- B: yuqori (A -> B) va pastki (B -> C); hisob aniq
  r := public.t2_sub_zanjir_v1(ub, kb, al_ab);
  if (r->'tugunlar'->0->'hisob'->>'ozimda')::numeric <> 40 or (r->'tugunlar'->0->'hisob'->>'yuqoriga_qabul')::numeric <> 12.5
     or (r->'tugunlar'->0->'hisob'->>'farq')::numeric <> 12.5 or (r->'tugunlar'->0->'yuqori'->>'qabul_summa_qqs_siz')::numeric <> 500 then
    raise exception 'FAIL B hisob: %', r;
  end if;
  -- A: C ni ko'rmaydi
  r := public.t2_sub_zanjir_v1(ua, ka, al_ab);
  if r::text like '%ACCZ_C%' or r::text like '%30.55%' then raise exception 'FAIL A uchinchi tomonni ko''rdi: %', r; end if;
  -- Aloqa tomoni bo'lmagan
  if public.t2_sub_zanjir_v1(ua, ka, al_bc)->>'code' <> 'TOPILMADI' then raise exception 'FAIL begona aloqa ochildi'; end if;
end $acc$;

rollback;
