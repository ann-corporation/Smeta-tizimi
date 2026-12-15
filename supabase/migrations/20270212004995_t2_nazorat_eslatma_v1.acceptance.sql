-- Qabul 20270212004995. Faqat tuzilma va huquqlar tekshiriladi (ma'lumot yozilmaydi, hech qanday psql o'zgaruvchisi yo'q). Oxirida ROLLBACK.
begin;
do $$
declare v_oid oid; f text;
begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_tomon_murojaat' and column_name in ('qator_id', 'lab_protokol_id', 'manba')) <> 3 then
    raise exception 'NAZORAT_ESLATMA: murojaat ustunlari to''liq emas';
  end if;
  foreach f in array array['public.t2_tomon_eslatma_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,bigint,text,bigint[],uuid)',
                          'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', 'public.t2_f2_eslatma_bayroq_v1(bigint,bigint,bigint,bigint)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'NAZORAT_ESLATMA: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'NAZORAT_ESLATMA: anon/authenticated ochiq %', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'NAZORAT_ESLATMA: service_role yopiq %', f; end if;
  end loop;
  if to_regclass('public.t2_tomon_murojaat_lab_ochiq_uq') is null or to_regclass('public.t2_tomon_murojaat_qator_idx') is null then raise exception 'NAZORAT_ESLATMA: indeks yo''q'; end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgname in ('t2_lab_protokol_nomos_trg', 't2_lab_protokol_bog_nomos_trg')) <> 2 then raise exception 'NAZORAT_ESLATMA: trigger yo''q'; end if;
  -- F-2 bayrog'i faqat o'qiydi: funksiya hech qanday jadvalga yozmaydi (insert/update/delete yo'q).
  if pg_get_functiondef('public.t2_f2_eslatma_bayroq_v1(bigint,bigint,bigint,bigint)'::regprocedure) ~* '\m(insert into|update public|delete from)' then raise exception 'NAZORAT_ESLATMA: bayroq yozadi'; end if;
end $$;
rollback;
