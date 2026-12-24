-- RUXSAT KENGAYISHI (egasi qarori kutiladi, alohida qaytariladi): PRORAB kompaniyada BOR usta/brigadir/ishchini O'Z obyektiga qo'yadi yoki oladi.
-- Yangi odam qo'shish, rol berish, boshqa obyekt va idora rollari (prorab, PTO, buxgalter...) - YO'Q: ularga biriktirish ko'rish doirasini toraytiradi, bu rahbar ishi.
-- Kim: company.member.manage (rahbar) yoki object.write + hr.tabel.write (dala rahbari) VA shu obyektga aniq biriktirilgan ('write').
-- Yozuv faqat mavjud ichki funksiya _t2_obyekt_xodim_biriktir_v1 orqali; har o'zgarish auditda.

create or replace function public._t2_obyekt_usta_huquq_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns boolean language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return false; end if;
  if coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'company.member.manage'), false) then return true; end if;
  return coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'object.write'), false)
     and coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write'), false)
     and exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r
                  where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = p_actor_id and r.holat = 'faol' and r.ruxsat = 'write');
end $$;

-- O'qish: kompaniyaning dala odamlari va qaysi biri shu obyektda. Telefon, maosh va boshqa obyektlar ro'yxati berilmaydi.
create or replace function public.t2_obyekt_ustalar_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
begin
  if not public._t2_obyekt_usta_huquq_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'odamlar', coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'ism', coalesce(nullif(btrim(f.ism), ''), f.login), 'rol', a.rol,
             'bor', exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = f.id and r.holat = 'faol'))
             order by coalesce(nullif(btrim(f.ism), ''), f.login), f.id)
      from public.t2_azolik a join public.t2_foydalanuvchi f on f.id = a.foydalanuvchi_id
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and f.holat = 'faol' and a.rol in ('usta', 'brigadir', 'ishchi')), '[]'::jsonb));
end $$;

create or replace function public.t2_obyekt_usta_biriktir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_foydalanuvchi_id bigint, p_bor boolean, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_bor boolean := coalesce(p_bor, true); v_hozir boolean;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not public._t2_obyekt_usta_huquq_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_foydalanuvchi_id and a.holat = 'faol' and a.rol in ('usta', 'brigadir', 'ishchi')) then
    return jsonb_build_object('ok', false, 'code', 'DALA_ODAMI_EMAS'); end if;
  -- Natija holat bilan aniqlanadi (bor/yo'q): qayta yuborish hech narsa yozmaydi.
  v_hozir := exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = p_foydalanuvchi_id and r.holat = 'faol');
  if v_hozir = v_bor then return jsonb_build_object('ok', true, 'bor', v_bor, 'takror', true); end if;
  perform public._t2_obyekt_xodim_biriktir_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_foydalanuvchi_id, v_bor, p_operation_id);
  perform public.t2_audit_yoz(p_kompaniya_id, case when v_bor then 'obyekt_usta_biriktirildi' else 'obyekt_usta_olindi' end, 'obyekt', p_obyekt_id,
    format('foydalanuvchi_id=%s; operation_id=%s', p_foydalanuvchi_id, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'bor', v_bor, 'takror', false);
end $$;

revoke all on function public._t2_obyekt_usta_huquq_v1(bigint, bigint, bigint) from public, anon, authenticated, service_role;
revoke all on function public.t2_obyekt_ustalar_v1(bigint, bigint, bigint), public.t2_obyekt_usta_biriktir_v1(bigint, bigint, bigint, bigint, boolean, uuid) from public, anon, authenticated;
grant execute on function public.t2_obyekt_ustalar_v1(bigint, bigint, bigint), public.t2_obyekt_usta_biriktir_v1(bigint, bigint, bigint, bigint, boolean, uuid) to service_role;
notify pgrst, 'reload schema';
