-- ROLLBACK 20270203000700_t2_kompaniya_taklif_onboard_v1: yamoqlar asl matnga qaytariladi, yangi RPC va ustunlar olib tashlanadi.
-- Eslatma: kutilayotgan (manba='taklif', holat='kutilmoqda') ko'rik qatorlari o'chiriladi; hal qilinganlar tarixda oddiy qator bo'lib qoladi.
-- Faol aloqa (t2_tomon_aloqa) qatorlari va ulangan t2_shartnoma_tomon.tomon_kompaniya_id O'ZGARMAYDI (qo'lda ajratish kerak bo'lsa alohida qaror).
drop function if exists public.t2_kompaniya_taklif_tekshiruv_qaror_v1(bigint, bigint, text, bigint, text, uuid);
drop function if exists public.t2_kompaniya_taklif_tekshiruv_royxat_v1(bigint);
drop function if exists public.t2_kompaniya_taklif_tomonlar_v1(bigint, bigint);
drop function if exists public.t2_kompaniya_taklif_bekor_v1(bigint, bigint, bigint);
drop function if exists public.t2_kompaniya_taklif_royxat_v1(bigint, bigint);
drop function if exists public.t2_kompaniya_taklif_qabul_v1(bigint, text, text, bigint, text, text, text, uuid);
drop function if exists public.t2_kompaniya_taklif_korish_v1(bigint, text);
drop function if exists public.t2_kompaniya_taklif_yarat_v1(bigint, bigint, bigint, text, text, text, text, integer, text, uuid);
drop function if exists public._t2_kompaniya_taklif_ulash(bigint, bigint, text, bigint);
create or replace function public.t2_tomon_kod_qabul_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kod_xesh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_xato integer; e jsonb; v_obyekt bigint; v_son integer := 0;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select count(*) into v_xato from public.t2_tomon_hodisa where actor_id = p_actor_id and tur = 'kod_xato' and vaqt > now() - interval '1 hour';
  if v_xato >= 10 then return jsonb_build_object('ok', false, 'code', 'KOP_XATO', 'error', 'Juda ko''p noto''g''ri urinish — bir soatdan keyin qayta urining'); end if;
  select * into a from public.t2_tomon_aloqa
   where kod_xesh = p_kod_xesh and holat = 'taklif' and qabul_kompaniya_id is null and kod_muddati > now() for update;
  if not found or a.taklif_kompaniya_id = p_kompaniya_id then
    perform public._t2_tomon_hodisa_yoz(null, null, p_kompaniya_id, p_actor_id, 'kod_xato', null);
    return jsonb_build_object('ok', false, 'code', 'KOD_NOTOGRI', 'error', 'Kod noto''g''ri yoki muddati o''tgan');
  end if;
  if exists (select 1 from public.t2_tomon_aloqa x
              where x.id <> a.id and x.holat in ('taklif','faol','toxtatilgan') and x.qabul_kompaniya_id is not null
                and least(x.taklif_kompaniya_id, x.qabul_kompaniya_id) = least(a.taklif_kompaniya_id, p_kompaniya_id)
                and greatest(x.taklif_kompaniya_id, x.qabul_kompaniya_id) = greatest(a.taklif_kompaniya_id, p_kompaniya_id)
                and lower(x.turi) = lower(a.turi) and lower(x.taklif_rol) = lower(a.taklif_rol) and lower(x.qabul_rol) = lower(a.qabul_rol)) then
    return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'error', 'Bu ish joyida shu aloqa allaqachon bor');
  end if;
  update public.t2_tomon_aloqa
     set qabul_kompaniya_id = p_kompaniya_id, holat = 'faol', javob_actor_id = p_actor_id, javob_vaqti = now(), kod_xesh = null, kod_muddati = null, versiya = versiya + 1, yangilandi = now()
   where id = a.id;
  perform public._t2_tomon_hodisa_yoz(a.id, null, p_kompaniya_id, p_actor_id, 'qabul', 'Taklif kodi orqali qabul qilindi');
  -- Ulashish havolasi: kutilgan grantlar (obyekt hali beruvchiniki va faol bo'lsa).
  for e in select * from jsonb_array_elements(coalesce(a.kutilgan_grantlar, '[]'::jsonb)) loop
    v_obyekt := nullif(e->>'obyekt_id', '')::bigint;
    continue when v_obyekt is null or not exists (select 1 from public.t2_obyekt o where o.id = v_obyekt and o.kompaniya_id = a.taklif_kompaniya_id and o.holat = 'faol');
    continue when not exists (select 1 from public.t2_tomon_resurs r where r.kalit = e->>'resurs' and r.faol and 'korish' = any (r.amallar));
    insert into public.t2_tomon_grant (aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id)
    values (a.id, a.taklif_kompaniya_id, p_kompaniya_id, e->>'resurs', array['korish'], v_obyekt, a.taklif_actor_id)
    on conflict do nothing;
    v_son := v_son + 1;
  end loop;
  if v_son > 0 then
    update public.t2_tomon_aloqa set kutilgan_grantlar = null where id = a.id;
    perform public._t2_tomon_hodisa_yoz(a.id, null, a.taklif_kompaniya_id, a.taklif_actor_id, 'grant', 'Ulashish havolasi qabul qilindi', jsonb_build_object('grantlar', v_son));
  end if;
  return jsonb_build_object('ok', true, 'id', a.id, 'holat', 'faol', 'ulashish', a.turi like 'obyekt:%', 'nom', a.nom);
end $$;
create or replace function public.t2_kompaniya_royxat_royxat_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_superadmin boolean; v_ro jsonb;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  v_superadmin := public.t2_platforma_superadmin(p_actor_id);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'actor_id', r.actor_id, 'login', u.login, 'nom', r.nom, 'inn', r.inn,
           'telefon', r.telefon, 'holat', r.holat, 'kompaniya_id', r.kompaniya_id,
           'sabab', r.sabab, 'created_at', r.created_at, 'decided_at', r.decided_at)
         order by r.created_at desc), '[]'::jsonb)
    into v_ro
  from public.t2_kompaniya_royxat r
  join public.t2_foydalanuvchi u on u.id = r.actor_id
  where v_superadmin or r.actor_id = p_actor_id
  limit 200;

  return jsonb_build_object('ok', true, 'superadmin', v_superadmin, 'royxatlar', v_ro);
end $$;
create or replace function public.t2_kompaniya_royxat_tasdiqla_v1(
  p_actor_id bigint, p_royxat_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_prev jsonb; v_ro public.t2_kompaniya_royxat%rowtype; v_natija jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;

  if not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok',false,'code','SUPERADMIN_REQUIRED');
  end if;

  select * into v_ro from public.t2_kompaniya_royxat where id = p_royxat_id for update;
  if not found then return jsonb_build_object('ok',false,'code','REQUEST_NOT_FOUND'); end if;
  if v_ro.holat <> 'kutilmoqda' then
    return jsonb_build_object('ok',false,'code','REQUEST_NOT_PENDING','holat',v_ro.holat);
  end if;

  -- Kompaniya SO'ROVNI YUBORGAN foydalanuvchi (v_ro.actor_id) nomiga
  -- yaratiladi va u boss bo'ladi — tasdiqlovchi superadmin emas.
  v_natija := public._t2_kompaniya_yarat_asosiy(v_ro.actor_id, v_ro.nom, v_ro.inn, v_ro.telefon);
  if not (v_natija->>'ok')::boolean then return v_natija; end if;

  update public.t2_kompaniya_royxat
     set holat = 'tasdiqlandi', kompaniya_id = (v_natija->>'kompaniya_id')::bigint,
         decided_by = p_actor_id, decided_at = now()
   where id = p_royxat_id;

  -- ⚠️ `t2_audit_log.obyekt_id` HAQIQIY qurilish obyektiga (t2_obyekt) FK —
  -- so'rov IDsi bu yerga YOZILMAYDI (FK buzilishiga olib keladi). ID
  -- matn ichida.
  perform public.t2_audit_yoz((v_natija->>'kompaniya_id')::bigint, 'kompaniya_royxat_tasdiqla', 'onboarding', null,
    format('royxat_id=%s nom=%s so''ragan=actor:%s tasdiqlagan=actor:%s', p_royxat_id, v_ro.nom, v_ro.actor_id, p_actor_id),
    'actor:'||p_actor_id, null);

  v_prev := v_natija || jsonb_build_object('royxat_id', p_royxat_id);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'kompaniya_royxat_tasdiqla', v_prev);
  return v_prev;
end $$;
create or replace function public.t2_kompaniya_royxat_rad_et_v1(
  p_actor_id bigint, p_royxat_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_prev jsonb; v_ro public.t2_kompaniya_royxat%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;

  if not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok',false,'code','SUPERADMIN_REQUIRED');
  end if;

  select * into v_ro from public.t2_kompaniya_royxat where id = p_royxat_id for update;
  if not found then return jsonb_build_object('ok',false,'code','REQUEST_NOT_FOUND'); end if;
  if v_ro.holat <> 'kutilmoqda' then
    return jsonb_build_object('ok',false,'code','REQUEST_NOT_PENDING','holat',v_ro.holat);
  end if;

  update public.t2_kompaniya_royxat
     set holat = 'rad_etildi', sabab = nullif(btrim(coalesce(p_sabab,'')),''),
         decided_by = p_actor_id, decided_at = now()
   where id = p_royxat_id;

  -- Kompaniya yaratilmagani uchun umumiy audit jurnaliga yozilmaydi (yuqoridagi
  -- izohga qarang) — qaror `t2_kompaniya_royxat.decided_by/decided_at/sabab`da.

  v_prev := jsonb_build_object('ok',true,'royxat_id',p_royxat_id,'holat','rad_etildi');
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'kompaniya_royxat_rad_et', v_prev);
  return v_prev;
end $$;

revoke all on function public.t2_tomon_kod_qabul_v1(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_royxat_royxat_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_royxat_tasdiqla_v1(bigint, bigint, uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_royxat_rad_et_v1(bigint, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_tomon_kod_qabul_v1(bigint, bigint, text) to service_role;
grant execute on function public.t2_kompaniya_royxat_royxat_v1(bigint) to service_role;
grant execute on function public.t2_kompaniya_royxat_tasdiqla_v1(bigint, bigint, uuid) to service_role;
grant execute on function public.t2_kompaniya_royxat_rad_et_v1(bigint, bigint, text, uuid) to service_role;

delete from public.t2_kompaniya_royxat where manba = 'taklif' and holat = 'kutilmoqda';
drop index if exists public.t2_kompaniya_royxat_aloqa_uq;
drop index if exists public.ix_fk_t2_kompaniya_royxat_aloqa_id_fkey;
drop index if exists public.ix_fk_t2_kompaniya_royxat_nishon_fkey;
alter table public.t2_kompaniya_royxat drop constraint if exists t2_kompaniya_royxat_sabab_turi_check;
alter table public.t2_kompaniya_royxat drop constraint if exists t2_kompaniya_royxat_manba_check;
alter table public.t2_kompaniya_royxat drop column if exists kandidatlar, drop column if exists sabab_turi, drop column if exists nishon_kompaniya_id, drop column if exists aloqa_id, drop column if exists manba;
drop index if exists public.t2_tomon_aloqa_shtomon_ochiq_uq;
drop index if exists public.t2_tomon_aloqa_shtomon_idx;
alter table public.t2_tomon_aloqa drop constraint if exists t2_tomon_aloqa_havola_holat_check;
alter table public.t2_tomon_aloqa drop column if exists havola_holat, drop column if exists shartnoma_tomon_id;
notify pgrst, 'reload schema';
