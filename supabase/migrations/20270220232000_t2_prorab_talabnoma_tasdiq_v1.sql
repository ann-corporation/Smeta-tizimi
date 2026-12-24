-- RUXSAT KENGAYISHI (egasi qarori kutiladi, alohida qaytariladi): PRORAB O'Z OBYEKTI talabnomasini tasdiqlaydi yoki rad etadi.
-- Shart (hammasi birga): procurement.write + warehouse.receive (dala rahbari imkoniyati) + shu obyektga ANIQ biriktirilgan + so'rov O'ZINIKI EMAS.
-- procurement.approve egalari uchun hech narsa o'zgarmaydi. Tasdiqlash «sotib oldim», narx va to'lovga ruxsat bermaydi.
-- Mavjud uch funksiya amaldagi ta'rifidan belgi (PZT-1..5) orasidagi yamoq bilan kengayadi; rollback shularni olib tashlaydi.

create or replace function public._t2_zayavka_dala_tasdiq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_sorovchi text)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce(p_sorovchi, '') <> 'actor:' || p_actor_id
     and exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r join public.t2_obyekt o on o.id = r.obyekt_id
                  where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = p_actor_id and r.holat = 'faol' and r.ruxsat = 'write' and o.kompaniya_id = p_kompaniya_id)
     and coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.write'), false)
     and coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive'), false)
$$;
revoke all on function public._t2_zayavka_dala_tasdiq_v1(bigint, bigint, bigint, text) from public, anon, authenticated, service_role;

do $p$
declare d text; n text;
begin
  d := pg_get_functiondef('public.t2_zayavka_tasdiq_v1(bigint,bigint,bigint,text,text,uuid)'::regprocedure);
  if position('PZT-1' in d) = 0 then
    n := replace(d, $q$  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.approve');$q$,
      $q$  /*PZT-1*/if not exists (select 1 from public.t2_erp_taminot s where s.id = p_zayavka_id and s.kompaniya_id = p_kompaniya_id
      and public._t2_zayavka_dala_tasdiq_v1(p_actor_id, p_kompaniya_id, s.obyekt_id, s.requested_by)) then/*/PZT-1*/
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.approve');/*PZT-2*/ end if;/*/PZT-2*/$q$);
    if n = d then raise exception 'zayavka_tasdiq: ruxsat langari topilmadi'; end if;
    execute n;
  end if;

  d := pg_get_functiondef('public.t2_zayavka_navbatim_v1(bigint,bigint)'::regprocedure);
  if position('PZT-3' in d) = 0 then
    n := replace(d, $q$  if v_tasdiq then
    select count(*) into n_tasdiq$q$, $q$  /*PZT-3*/if not coalesce(v_tasdiq, false) then
    select count(*), coalesce(jsonb_agg(r order by r->>'kerak_sana' nulls last, (r->>'id')::bigint) filter (where rn <= 50), '[]') into n_tasdiq, v_tasdiqlash from (
      select row_number() over (order by z.id) rn, jsonb_build_object('id', z.id, 'obyekt_id', z.obyekt_id, 'obyekt', o.nom, 'nomi', z.item_text, 'miqdor', z.requested_qty,
        'birligi', z.unit, 'kerak_sana', z.required_date, 'izoh', z.note, 'kim', z.requested_by, 'sana', z.created_at) r
      from public.t2_erp_taminot z join public.t2_obyekt o on o.id = z.obyekt_id
      where z.kompaniya_id = p_kompaniya_id and z.status = 'submitted' and public._t2_zayavka_dala_tasdiq_v1(p_actor_id, p_kompaniya_id, z.obyekt_id, z.requested_by)) s;
  end if;/*/PZT-3*/
  if v_tasdiq then
    select count(*) into n_tasdiq$q$);
    if n = d then raise exception 'navbatim: tasdiqlash langari topilmadi'; end if;
    d := n;
    n := replace(d, $q$'tasdiq', v_tasdiq$q$, $q$'tasdiq', v_tasdiq/*PZT-4*/ or n_tasdiq > 0/*/PZT-4*/$q$);
    if n = d then raise exception 'navbatim: imkon langari topilmadi'; end if;
    execute n;
  end if;

  d := pg_get_functiondef('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure);
  if position('PZT-5' in d) = 0 then
    n := replace(d, $q$and z.status in ('submitted', 'approved')
        and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.approve')$q$, $q$and z.status in ('submitted', 'approved')
        and /*PZT-5*/(z.status = 'submitted' and public._t2_zayavka_dala_tasdiq_v1(p_actor_id, p_kompaniya_id, z.obyekt_id, z.requested_by) or /*/PZT-5*/public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.approve')/*PZT-6*/)/*/PZT-6*/$q$);
    if n = d then raise exception 'kutilmoqda: talabnoma langari topilmadi'; end if;
    execute n;
  end if;
end $p$;
notify pgrst, 'reload schema';
