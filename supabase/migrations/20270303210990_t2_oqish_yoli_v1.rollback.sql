-- 20270303210990 orqaga: ikki funksiya avvalgi ta'rifiga qaytadi. Ma'lumot o'zgarmaydi. Buxgalterda obyekt tanlagichi yana bo'sh qoladi, kadrlar xodimi brigada tarkibini ko'rmaydi.
begin;
set local lock_timeout = '3s';
do $do$
declare r record; v_oid oid; d text; a text; b text; v_n integer;
begin
  for r in select * from (values
    ('t2_kesh_iyerarxiya_v1', $y$  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');$y$,
      $y$  if not (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false) and not exists (select 1 from public.t2_azolik z join public.t2_azolik_ruxsat_qoshimcha y on y.azolik_id = z.id
       where z.kompaniya_id = p_kompaniya_id and z.foydalanuvchi_id = p_actor_id and y.ruxsat = 'object.read' and not y.berilgan)) then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  end if;$y$),
    ('t2_kesh_iyerarxiya_v1', $y$  v_loyiha_ok := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.read'), false);$y$,
      $y$  v_loyiha_ok := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.read'), false)
    or (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false) and not exists (select 1 from public.t2_azolik z join public.t2_azolik_ruxsat_qoshimcha y on y.azolik_id = z.id
       where z.kompaniya_id = p_kompaniya_id and z.foydalanuvchi_id = p_actor_id and y.ruxsat = 'project.read' and not y.berilgan));$y$),
    ('t2_maydon_ol_v1', $y$  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');$y$,
      $y$  if p_bolim is distinct from 'brigadalar' or not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write'), false) then
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  end if;$y$)
  ) t(f, a, b) loop
    select p.oid into strict v_oid from pg_proc p where p.proname = r.f and p.pronamespace = 'public'::regnamespace;
    d := replace(pg_get_functiondef(v_oid), E'\r', ''); a := replace(r.a, E'\r', ''); b := replace(r.b, E'\r', '');
    v_n := (length(d) - length(replace(d, b, ''))) / length(b);
    if v_n = 0 then continue; end if;
    if v_n <> 1 then raise exception 'OQISH_YOLI_DRIFT: % langar % marta', r.f, v_n; end if;
    execute replace(d, b, a);
  end loop;
end $do$;
commit;
