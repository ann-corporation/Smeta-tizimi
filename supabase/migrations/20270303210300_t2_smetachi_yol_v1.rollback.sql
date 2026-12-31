-- ROLLBACK 20270303210300: 7 eshik avvalgi shartiga qaytadi, navbat funksiyasi va indeksi o'chadi. Ma'lumot o'zgarmaydi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_smeta_navbat_v1(bigint, bigint);
drop index if exists public.t2_qator_ozgarish_komp_ix;
do $do$
declare r record; f record; d text; a text; b text;
begin
  for r in select * from (values
    ('t2_smeta_import_ruxsat', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_addrepl_execute_v1', 'role_name', $s$'admin','superadmin','boss','director','pto'$s$, 'c, a', 'smeta.write'),
    ('t2_zamena_almashtirish_belgila_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_resurs_kategoriya_belgila_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_smeta_import_bulk_unlocked_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_nakrutka_koef_saqla_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'narx.write'),
    ('t2_smeta_narxla_res_v3', 'v_rol', $s$'admin', 'superadmin', 'boss', 'director', 'pto'$s$, 'p_kompaniya_id, p_actor_id', 'narx.write')
  ) z(nom, ozg, royxat, arg, cap) loop
    a := format('if %s not in (%s) then', r.ozg, r.royxat);
    b := format('if %s not in (%s) and not (%s = ''smetachi'' and public.t2_permission_allowed_v2(%s, ''%s'')) then', r.ozg, r.royxat, r.ozg, r.arg, r.cap);
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom loop
      d := pg_get_functiondef(f.oid);
      if position(b in d) > 0 then execute replace(d, b, a); end if;
    end loop;
  end loop;
end $do$;
commit;
