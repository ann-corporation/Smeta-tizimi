-- ROLLBACK 20270303210800: yamalar teskarisiga, _t2_f2_tekshiruv_rol_v1 20270119000100 dagi tanaga qaytadi, yangi yordamchilar o'chadi. Ma'lumot o'zgarmaydi.
-- Yangi rolga o'tkazilgan a'zolar o'z rolida qoladi (rol 20270208000700/20270303210000 niki).
begin;
set local lock_timeout = '3s';
do $rb$
declare x record; f record; d text;
begin
  for x in select * from (values
    ('t2_shartnoma_oylik_paket_saqla_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'shartnoma');$s$),
    ('t2_shartnoma_hujjat_bogla_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'shartnoma');$s$),
    ('t2_shartnoma_hujjat_ajrat_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'shartnoma');$s$),
    ('t2_aosr_yoz_v3', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'aosr');$s$),
    ('t2_sklad_markaziy_prixod_import_v1', $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); PERFORM public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'ombor');$s$),
    ('t2_sklad_markaziy_prixod_storno_v1', $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); PERFORM public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'ombor');$s$),
    ('t2_sklad_markaziy_berdim_v1', $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write'))$s$,
      $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') AND public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor'))$s$),
    ('t2_ombor_kirish_v1', $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) THEN$s$,
      $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') AND public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor')) THEN$s$),
    ('t2_haqiqiy_narx_yoz_v1', $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') and public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor');$s$),
    ('t2_narx_nom_juft_yoz_v1', $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) then$s$,
      $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') and public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor')) then$s$),
    ('_t2_sklad_kochirish_ruxsat', $s$where coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, x.p), false)) then$s$,
      $s$where coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, x.p), false))
     or (p_yozish and not public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor')) then$s$),
    ('t2_sklad_kirish_nazorat_yoz_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'kirish_nazorati');$s$),
    ('t2_sklad_kirish_nazorat_yop_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'kirish_nazorati');$s$),
    ('_t2_kutilmoqda_asos', $s$case when v_qaror then '["ochish","tasdiqlash"]'::jsonb$s$,
      $s$case when v_qaror and (select public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write')) then '["ochish","tasdiqlash"]'::jsonb$s$),
    ('_t2_kutilmoqda_asos', $s$'["ochish","javob"]'::jsonb, null::numeric, r.yaratildi$s$,
      $s$case when public.t2_platforma_superadmin(p_actor_id) or public._t2_tomon_rol_ok(v_rol, 'murojaat') then '["ochish","javob"]'::jsonb else '["ochish"]'::jsonb end, null::numeric, r.yaratildi$s$),
    ('_t2_kutilmoqda_asos', $s$'["ochish","izoh"]'::jsonb, null::numeric, i.yaratildi$s$,
      $s$case when public.t2_platforma_superadmin(p_actor_id) or public._t2_tomon_rol_ok(v_rol, 'izoh') then '["ochish","izoh"]'::jsonb else '["ochish"]'::jsonb end, null::numeric, i.yaratildi$s$),
    ('t2_membership_command_v3', $s$requested_role not in ('boss','admin','rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi')) then return jsonb_build_object('ok',false,'code','ROLE_INVALID'); end if;$s$,
      $s$not (case when p_command='azolik_qosh' then requested_role in ('boss','admin','rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi') else requested_role in ('boss','admin') or public._t2_kirish_taklif_rol_yaroqli_v1(requested_role,'boshqaruv') end)) then return jsonb_build_object('ok',false,'code','ROLE_INVALID'); end if;
 if p_command<>'azolik_ochir' and not public._t2_azo_daraja_yetadi_v1(company_id,p_actor_id,requested_role) then return jsonb_build_object('ok',false,'code','ROLE_RANK_LIMIT'); end if;$s$),
    ('t2_membership_command_v3', $s$  if p_command='azolik_ochir' then
   update public.t2_azolik set holat='bekor'$s$,
      $s$  if not (p_command='azolik_ochir' and member.foydalanuvchi_id=p_actor_id) and not public._t2_azo_daraja_yetadi_v1(company_id,p_actor_id,member.rol) then return jsonb_build_object('ok',false,'code','PROTECTED_AUTHORITY'); end if;
  if p_command='azolik_ochir' then
   update public.t2_azolik set holat='bekor'$s$),
    ('t2_f2_tekshiruv_saqla_v1', $s$if v_rol is null then$s$, $s$if v_rol is null or v_rol = 'azo' then$s$),
    ('t2_f2_tekshiruv_holat_v1', $s$if v_rol is null then$s$, $s$if v_rol is null or v_rol = 'azo' then$s$),
    ('t2_f2_tekshiruv_akt_takliflari_v1', $s$and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol') then$s$,
      $s$and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol')
     or not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.read') then$s$)
  ) v(nom, eski, yangi) loop
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.nom loop
      d := pg_get_functiondef(f.oid);
      if position(x.yangi in d) > 0 then execute replace(d, x.yangi, x.eski); end if;
    end loop;
  end loop;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname not in ('_t2_yozuv_soha_talab_v1', 't2_shartnoma_saqla_v3')
               and p.prokind = 'f' and pg_get_functiondef(p.oid) ~ '_t2_yozuv_soha_(v1|talab_v1)|_t2_azo_daraja_yetadi_v1' and p.proname not in ('_t2_yozuv_soha_v1', '_t2_azo_daraja_yetadi_v1')) then
    raise exception 'ROLLBACK_TOLIQ_EMAS';
  end if;
end $rb$;
create or replace function public._t2_f2_tekshiruv_rol_v1(p_actor bigint, p_bog_id bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_f2_tekshiruv_bog%rowtype;
begin
  if p_actor is null or p_actor <= 0 then return null; end if;
  select * into b from public.t2_f2_tekshiruv_bog where id = p_bog_id;
  if not found then return null; end if;
  if not exists (select 1 from public.t2_foydalanuvchi u where u.id = p_actor and u.holat = 'faol') then return null; end if;
  if exists (select 1 from public.t2_azolik a where a.kompaniya_id = b.kompaniya_id and a.foydalanuvchi_id = p_actor and a.holat = 'faol') then return 'pto'; end if;
  if public._t2_imzo_grant_v1(p_actor, b.kompaniya_id, b.obyekt_id) then return 'tekshiruvchi'; end if;
  if exists (select 1 from public.t2_f2_tekshiruv_ruxsat r where r.bog_id = b.id and r.foydalanuvchi_id = p_actor and r.bekor is null and r.muddat > now()) then return 'tekshiruvchi'; end if;
  return null;
end $$;
drop function if exists public.t2_shartnoma_saqla_v3(bigint, text, text, text, numeric, numeric, numeric, numeric, text, integer, bigint, text, text, text, text, text, text, text, text, text, text, bigint, uuid);
drop function if exists public._t2_yozuv_soha_talab_v1(bigint, bigint, text);
drop function if exists public._t2_yozuv_soha_v1(bigint, bigint, text);
drop function if exists public._t2_azo_daraja_yetadi_v1(bigint, bigint, text);
commit;
