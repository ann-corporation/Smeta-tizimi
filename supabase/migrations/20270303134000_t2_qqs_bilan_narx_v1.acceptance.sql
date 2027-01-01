-- Acceptance 20270303134000: faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK. Ishlab turgan ma'lumotga tegmaydi.
begin;
do $a$
declare f text; n int;
begin
  foreach f in array array['t2_tender_taklif_ber_v1', 't2_tender_golib_v1', 't2_tender_golib_v2', 't2_tender_tafsilot_v2', '_t2_buyurtma_yarat_ichki',
    't2_buyurtma_tafsilot_v1', 't2_buyurtma_qabul_yakunla_v1', 't2_yet_qarz_v1'] loop
    select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname = f and prosrc like '%narx_qqs_bilan%' and prosecdef;
    if n <> 1 then raise exception '% yamalmagan', f; end if;
    select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
    if n <> 0 then raise exception '% anon yoki authenticated ga ochiq', f; end if;
  end loop;
  select count(*) into n from information_schema.columns where table_schema = 'public' and column_name = 'narx_qqs_bilan' and table_name in ('t2_birja_taklif_qator', 't2_buyurtma_qator')
     and numeric_precision = 20 and numeric_scale = 2 and is_nullable = 'YES';
  if n <> 2 then raise exception 'ustunlar: 2 o''rniga %', n; end if;
  if public._t2_pul_yaxlit_v1(25 * 1150000.00) <> 28750000.00 or public._t2_pul_yaxlit_v1(28750000.00 * 100 / 112) <> 25669642.86 then raise exception 'yaxlitlash kutilgandek emas'; end if;
end $a$;
rollback;
