-- Qabul 20270303210900_t2_fayl_yollari_v1 (BEGIN..ROLLBACK; iz qolmaydi, ma'lumot o'qilmaydi).
begin;
do $t$ declare x text; r record; n integer; begin
  foreach x in array array['_t2_hujjat_azo_ochiq_v1(bigint,bigint,bigint)', '_t2_hujjat_tomon_ochiq_v1(bigint,bigint,bigint)', '_t2_hm_taqdim_yopiq_v1(bigint,bigint,boolean)', '_t2_hm_taqdim_fayl_ochiq_v1(bigint,bigint,text,text[],boolean)'] loop
    if to_regprocedure('public.' || x) is null then raise exception 'ACCEPT_FAIL: % yo''q', x; end if;
    if has_function_privilege('anon', 'public.' || x, 'execute') or has_function_privilege('authenticated', 'public.' || x, 'execute')
       or not has_function_privilege('service_role', 'public.' || x, 'execute') then raise exception 'ACCEPT_FAIL: % huquqi', x; end if;
  end loop;
  -- fayl kaliti beradigan har yo'l umumiy tekshiruvni necha marta chaqirishi (a'zolik sharti soni)
  for r in select * from (values ('t2_tomon_hujjat_ol_v1', '_t2_hujjat_azo_ochiq_v1(', 3), ('t2_tomon_hujjat_ol_v1', '_t2_hujjat_tomon_ochiq_v1(', 1), ('t2_hujjat_aylanish_hujjat_ol_v1', '_t2_hujjat_azo_ochiq_v1(', 2),
    ('t2_chizma_fayl_ol_v1', '_t2_hujjat_azo_ochiq_v1(', 2), ('t2_nashr_hujjat_ol_v1', '_t2_hujjat_azo_ochiq_v1(', 1), ('t2_foto_dalil_hujjat_ol_v1', '_t2_hujjat_azo_ochiq_v1(', 1), ('t2_nashr_nusxa_v1', '_t2_hujjat_azo_ochiq_v1(', 1),
    ('t2_hm_taqdim_royxat_v1', '_t2_hm_taqdim_fayl_ochiq_v1(', 1), ('t2_hm_taqdim_tafsilot_v1', '_t2_hm_taqdim_fayl_ochiq_v1(', 2), ('t2_hm_taqdim_yuklab_v1', '_t2_hm_taqdim_fayl_ochiq_v1(', 1)) z(nom, belgi, soni) loop
    select sum((length(p.prosrc) - length(replace(p.prosrc, r.belgi, ''))) / length(r.belgi)) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom;
    if n is distinct from r.soni then raise exception 'ACCEPT_FAIL: % da % % marta (kutilgan %)', r.nom, r.belgi, n, r.soni; end if;
    if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom
                and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then raise exception 'ACCEPT_FAIL: % ochiq', r.nom; end if;
  end loop;
  if public._t2_hujjat_azo_ochiq_v1(-1, -1, -1) or public._t2_hujjat_tomon_ochiq_v1(-1, -1, -1) or public._t2_hm_taqdim_yopiq_v1(-1, -1, true) is not null
     or public._t2_hm_taqdim_fayl_ochiq_v1(-1, -1, 'x', null, true) then raise exception 'ACCEPT_FAIL: begona odamga ochiq'; end if;
  raise notice 'ACCEPT_OK: 20270303210900 fayl yo''llari';
end $t$;
rollback;
