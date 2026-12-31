-- PRORAB O'Z OBYEKTIGA DALA ODAMINI O'ZI BIRIKTIRADI (egasi qarori, 2026-12-31).
-- OLDIN: odamni obyektga faqat rahbar yoki administrator biriktirardi (t2_mindmap_masul_v1, company.member.manage). Yangi usta rahbar bo'shagunicha hech narsa ko'rmasdi.
-- ENDI: prorab o'zi biriktirilgan obyektga kompaniyada BOR dala odamini qo'shadi va prorab qo'shganini chiqaradi. Rahbar yo'li va uning funksiyasi o'zgarmaydi.
-- CHEGARALAR (hammasi shu yerda, bazada):
--   * faqat prorab va faqat o'ziga aniq biriktirilgan obyekt (write | manage). Hech qayerga biriktirilmagan prorab hamma obyektni ko'radi, lekin biriktira olmaydi;
--   * faqat dala roli: usta, brigadir, ishchi, haydovchi, qorovul, geodezist. Idora xodimi, boshqa prorab va nazoratchi (inspektor) - yo'q, o'zini ham - yo'q;
--   * daraja doim write: manage berilmaydi, rahbar bergan daraja o'zgarmaydi;
--   * rahbar biriktirgan odamni prorab chiqarmaydi, rahbar chiqarganini prorab qaytarmaydi;
--   * kompaniyaga odam taklif qilish, rol berish, oylik va boshqa huquqlar bu yerda yo'q.
-- Jadval qo'shilmaydi: yozuv o'sha t2_obyekt_foydalanuvchi_ruxsat da.
begin;
set local lock_timeout = '3s';

create or replace function public._t2_obyekt_prorabmi_v1(p_kompaniya_id bigint, p_foydalanuvchi_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_foydalanuvchi_id and a.holat = 'faol' and a.rol = 'prorab') $$;

-- Shu prorab shu obyektga odam biriktira oladimi.
create or replace function public._t2_obyekt_prorabniki_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public._t2_obyekt_prorabmi_v1(p_kompaniya_id, p_actor_id)
     and exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r join public.t2_obyekt o on o.id = r.obyekt_id
                  where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = p_actor_id and r.holat = 'faol' and r.ruxsat in ('write', 'manage')
                    and o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor') $$;

-- Obyektdagi yozuvning oxirgi qarorini prorab yo'li bilan qabul qilinganmi. Yozgan odamning HOZIRGI roli emas, o'sha paytdagi amali qaraladi:
-- rahbar keyin prorab bo'lib qolsa ham u biriktirgan odam rahbar qarori bo'lib turadi (va aksincha).
create or replace function public._t2_obyekt_prorab_yozgani_v1(p_kompaniya_id bigint, p_operation_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_maydon_operation x where x.kompaniya_id = p_kompaniya_id and x.operation_id = p_operation_id and x.amal = 'odam_biriktir') $$;

-- Prorab biriktira oladigan odamning roli; null - bunday odam yo'q, faol emas yoki dala odami emas.
create or replace function public._t2_obyekt_dala_odami_v1(p_kompaniya_id bigint, p_foydalanuvchi_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_and(a.rol in ('usta', 'brigadir', 'ishchi', 'haydovchi', 'qorovul', 'geodezist')) then min(a.rol) end
    from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
   where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_foydalanuvchi_id and a.holat = 'faol' $$;

create or replace function public.t2_obyekt_odam_biriktir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_foydalanuvchi_id bigint, p_biriktir boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; r public.t2_obyekt_foydalanuvchi_ruxsat; v_rol text; v_yangi boolean := false;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  if p_obyekt_id is null or p_foydalanuvchi_id is null or p_biriktir is null then return jsonb_build_object('ok', false, 'code', 'SHAKL'); end if;
  -- Huquq takroriy so'rovda ham tekshiriladi: chiqarilgan prorab eski javobni ham olmaydi.
  if not public._t2_obyekt_prorabmi_v1(p_kompaniya_id, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'FAQAT_PRORAB'); end if;
  if not public._t2_obyekt_prorabniki_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_SIZGA_EMAS'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'odam_biriktir');
  if v_prev is not null then
    return case when (v_prev->>'obyekt_id')::bigint = p_obyekt_id and (v_prev->>'foydalanuvchi_id')::bigint = p_foydalanuvchi_id and (v_prev->>'biriktirilgan')::boolean = p_biriktir
                then v_prev else jsonb_build_object('ok', false, 'code', 'OPERATION_ID_ZIDDIYAT') end;
  end if;
  if p_foydalanuvchi_id = p_actor_id then return jsonb_build_object('ok', false, 'code', 'OZINI_MUMKIN_EMAS'); end if;
  v_rol := public._t2_obyekt_dala_odami_v1(p_kompaniya_id, p_foydalanuvchi_id);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'DALA_ODAMI_EMAS'); end if;

  if p_biriktir then
    insert into public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id, foydalanuvchi_id, ruxsat, holat, berilgan_by, operation_id)
      values (p_obyekt_id, p_foydalanuvchi_id, 'write', 'faol', p_actor_id, p_operation_id)
      on conflict (obyekt_id, foydalanuvchi_id) do nothing;
    v_yangi := found;
  end if;
  select * into r from public.t2_obyekt_foydalanuvchi_ruxsat x where x.obyekt_id = p_obyekt_id and x.foydalanuvchi_id = p_foydalanuvchi_id for update;
  if not v_yangi and (r.id is not null and (r.holat = 'faol') is distinct from p_biriktir) then
    -- Mavjud yozuvni o'zgartirish: oxirgi qarorni prorab qabul qilgan bo'lsa mumkin, rahbar (yoki noma'lum) bo'lsa - yo'q.
    if not public._t2_obyekt_prorab_yozgani_v1(p_kompaniya_id, r.operation_id) then
      return jsonb_build_object('ok', false, 'code', case when p_biriktir then 'RAHBAR_CHIQARGAN' else 'RAHBAR_BIRIKTIRGAN' end);
    end if;
    update public.t2_obyekt_foydalanuvchi_ruxsat x set holat = case when p_biriktir then 'faol' else 'bekor' end, ruxsat = case when p_biriktir then 'write' else x.ruxsat end,
        berilgan_by = p_actor_id, operation_id = p_operation_id, versiya = x.versiya + 1, yangilandi = now() where x.id = r.id;
    v_yangi := true;
  end if;
  if v_yangi then
    perform public.t2_audit_yoz(p_kompaniya_id, case when p_biriktir then 'prorab_odam_biriktirdi' else 'prorab_odam_chiqardi' end, 'obyekt', p_obyekt_id,
      format('foydalanuvchi=%s; rol=%s; actor_id=%s', p_foydalanuvchi_id, v_rol, p_actor_id), 'actor:' || p_actor_id, null);
  end if;
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'odam_biriktir', p_actor_id,
    jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'foydalanuvchi_id', p_foydalanuvchi_id, 'biriktirilgan', p_biriktir, 'ozgardi', v_yangi));
end $$;

-- Tanlash ro'yxati: faqat biriktira oladigan prorabga; ism va rol xolos (login, telefon, boshqa obyektlari yo'q).
create or replace function public._t2_obyekt_dala_odamlari_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when public._t2_obyekt_prorabniki_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then
    jsonb_build_object('ok', true, 'bolim', 'obyekt_odamlar', 'biriktiradi', true, 'odamlar', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'rol', o.rol, 'biriktirilgan', coalesce(r.holat = 'faol', false),
               'ozgartira_oladi', r.id is null or public._t2_obyekt_prorab_yozgani_v1(p_kompaniya_id, r.operation_id)) order by o.nom, o.id)
        from (select u.id, coalesce(nullif(btrim(u.ism), ''), 'Foydalanuvchi ' || u.id) as nom, public._t2_obyekt_dala_odami_v1(p_kompaniya_id, u.id) as rol
                from public.t2_foydalanuvchi u where u.id <> p_actor_id and u.id in (select a.foydalanuvchi_id from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol')) o
        left join public.t2_obyekt_foydalanuvchi_ruxsat r on r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = o.id
       where o.rol is not null), '[]'::jsonb))
  else jsonb_build_object('ok', true, 'bolim', 'obyekt_odamlar', 'biriktiradi', false, 'odamlar', '[]'::jsonb) end $$;

do $p$
declare d text := pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure); l constant text := $l$  return jsonb_build_object('ok', false, 'code', 'BOLIM_NOMALUM');$l$;
begin
  if position('/*POB*/' in d) = 0 then
    if (length(d) - length(replace(d, l, ''))) / length(l) <> 1 then raise exception 'POB langari bitta emas'; end if;
    execute replace(d, l, $l$/*POB*/  if p_bolim = 'obyekt_odamlar' then
    if v_obj is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
    return public._t2_obyekt_dala_odamlari_v1(p_kompaniya_id, p_actor_id, v_obj);
  end if;
/*/POB*/$l$ || l);
  end if;
end $p$;

revoke all on function public._t2_obyekt_prorabmi_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_obyekt_prorab_yozgani_v1(bigint, uuid) from public, anon, authenticated;
revoke all on function public._t2_obyekt_prorabniki_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_obyekt_dala_odami_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_obyekt_dala_odamlari_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_obyekt_odam_biriktir_v1(bigint, bigint, uuid, bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function public._t2_obyekt_prorabmi_v1(bigint, bigint) to service_role;
grant execute on function public._t2_obyekt_prorab_yozgani_v1(bigint, uuid) to service_role;
grant execute on function public._t2_obyekt_prorabniki_v1(bigint, bigint, bigint) to service_role;
grant execute on function public._t2_obyekt_dala_odami_v1(bigint, bigint) to service_role;
grant execute on function public._t2_obyekt_dala_odamlari_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_obyekt_odam_biriktir_v1(bigint, bigint, uuid, bigint, bigint, boolean) to service_role;
commit;
