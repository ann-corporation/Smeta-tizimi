-- 20270203000900_t2_desktop_sessiyalar_ozi_xizmat_v1 — o'z-o'ziga xizmat: foydalanuvchi O'ZINING faol qurilma-sessiyalarini ko'radi va yopadi.
-- File only: never applied by the author (L0 tests and applies). Depends on 20261203001200_t2_desktop_boshqaruv_v1.
--
-- EXTENDS the existing device store public.t2_desktop_qurilma (no second session table):
--   * column `platforma` ('android' | 'windows'): the native client names itself at enrolment. Before this, the shared ApiClient sent the
--     Android Origin for the Windows app too, so Windows devices were indistinguishable from Android ones. NULL = old row (list infers from `os`).
--   * t2_desktop_qurilma_yarat_v3 = v2 + platforma (v2 body untouched; v3 calls it in the same transaction).
--   * t2_desktop_sessiyalar_v1        — list of the actor's OWN active devices. No token hash, no IP (none is stored), no other user's rows.
--   * t2_desktop_sessiya_bekor_v1     — revoke ONE own device (never the current one: that is "log out").
--   * t2_desktop_sessiya_boshqalar_bekor_v1 — revoke every OTHER own device.
-- Revocations are idempotent (operation id + already-revoked = ok/takror) and write t2_desktop_audit (amal sessiya_bekor / sessiya_boshqalar_bekor).
-- A foreign or unknown device id answers DEVICE_NOT_FOUND, identical to a missing one (no enumeration of other users' devices).
-- Web cookie sessions are stateless signed cookies and cannot be listed; "sign out everywhere" for those stays profil.boshqa_sessiyalar_chiqish.

alter table public.t2_desktop_qurilma add column if not exists platforma text;
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.t2_desktop_qurilma'::regclass and conname='t2_desktop_qurilma_platforma_chk') then
    alter table public.t2_desktop_qurilma add constraint t2_desktop_qurilma_platforma_chk check (platforma is null or platforma in ('android','windows'));
  end if;
end $$;

do $$ begin
  alter table public.t2_desktop_audit drop constraint if exists t2_desktop_audit_amal_check;
  alter table public.t2_desktop_audit add constraint t2_desktop_audit_amal_check
    check (amal in ('bekor','foydalanuvchi_bekor','muddat','siyosat','siyosat_rad','sessiya_bekor','sessiya_boshqalar_bekor'));
end $$;

-- Enrolment with the client's self-reported platform (display metadata only, never an authority).
create or replace function public.t2_desktop_qurilma_yarat_v3(
  p_actor_id bigint, p_device_id uuid, p_token_hash text, p_sessiya_exp bigint, p_operation_id uuid,
  p_qurilma_nomi text, p_os text, p_ilova_versiya text, p_platforma text
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare r jsonb; v_pl text := case when lower(btrim(coalesce(p_platforma,''))) in ('android','windows') then lower(btrim(p_platforma)) end;
begin
  r := public.t2_desktop_qurilma_yarat_v2(p_actor_id,p_device_id,p_token_hash,p_sessiya_exp,p_operation_id,p_qurilma_nomi,p_os,p_ilova_versiya);
  if (r->>'ok')::boolean is true and v_pl is not null then
    update public.t2_desktop_qurilma set platforma=v_pl where device_id=p_device_id and foydalanuvchi_id=p_actor_id;
  end if;
  return r;
end $$;

-- Active = not revoked, not expired, owner active and not globally signed out (same predicate as t2_desktop_qurilma_tekshir_v2).
create or replace function public.t2_desktop_sessiyalar_v1(p_actor_id bigint, p_joriy_device_id uuid default null)
returns jsonb language plpgsql stable security invoker set search_path = public, pg_temp as $$
declare v_now bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint; v_rows jsonb;
begin
  if p_actor_id is null then return jsonb_build_object('ok',false,'code','ACTOR_INVALID'); end if;
  select coalesce(jsonb_agg(x.j order by x.joriy desc, x.oxirgi desc nulls last), '[]'::jsonb) into v_rows from (
    select (d.device_id = p_joriy_device_id) as joriy, coalesce(d.oxirgi_kirish, d.yaratildi) as oxirgi,
      jsonb_build_object(
        'device_id', d.device_id,
        'platforma', coalesce(d.platforma, case when d.os ilike 'windows%' then 'windows' when d.os ilike 'android%' then 'android' end, 'noma''lum'),
        'qurilma_nomi', d.qurilma_nomi, 'os', d.os, 'ilova_versiya', d.ilova_versiya,
        'yaratildi', floor(extract(epoch from d.yaratildi)*1000)::bigint,
        'oxirgi_kirish', case when d.oxirgi_kirish is null then null else floor(extract(epoch from d.oxirgi_kirish)*1000)::bigint end,
        'tugaydi', d.tugaydi, 'joriy', (d.device_id = p_joriy_device_id)) as j
    from public.t2_desktop_qurilma d
    where d.foydalanuvchi_id = p_actor_id and d.bekor is null and d.tugaydi > v_now
      and exists (select 1 from public.t2_foydalanuvchi f where f.id = d.foydalanuvchi_id and f.holat = 'faol'
        and (f.sessiya_bekor_dan is null or d.sessiya_exp - 7776000000 + 2000 >= extract(epoch from f.sessiya_bekor_dan)*1000))
    order by 1 desc, 2 desc nulls last limit 50) x;
  return jsonb_build_object('ok',true,'sessiyalar',v_rows);
end $$;

create or replace function public.t2_desktop_sessiya_bekor_v1(p_actor_id bigint, p_joriy_device_id uuid, p_device_id uuid, p_operation_id uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare d public.t2_desktop_qurilma%rowtype;
begin
  if p_actor_id is null or p_device_id is null then return jsonb_build_object('ok',false,'code','DEVICE_NOT_FOUND'); end if;
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('desktop-sessiya:'||p_actor_id::text,0));
  if exists(select 1 from public.t2_desktop_audit where actor_id=p_actor_id and operation_id=p_operation_id) then
    return jsonb_build_object('ok',true,'takror',true);
  end if;
  if p_joriy_device_id is not null and p_device_id = p_joriy_device_id then
    return jsonb_build_object('ok',false,'code','CURRENT_DEVICE');
  end if;
  select * into d from public.t2_desktop_qurilma where device_id=p_device_id and foydalanuvchi_id=p_actor_id;
  if not found then return jsonb_build_object('ok',false,'code','DEVICE_NOT_FOUND'); end if;
  if d.bekor is not null then return jsonb_build_object('ok',true,'takror',true); end if;
  update public.t2_desktop_qurilma set versiya=versiya+1, bekor=clock_timestamp(), bekor_operation_id=coalesce(bekor_operation_id,p_operation_id),
    bekor_sabab='ozi_xizmat', bekor_qildi=p_actor_id where device_id=d.device_id and foydalanuvchi_id=p_actor_id and bekor is null;
  insert into public.t2_desktop_audit(actor_id,kompaniya_id,amal,device_id,nishon_foydalanuvchi_id,sabab,meta,operation_id)
    values(p_actor_id,null,'sessiya_bekor',d.device_id,p_actor_id,'ozi_xizmat',
      jsonb_build_object('ozi',true,'platforma',coalesce(d.platforma,case when d.os ilike 'windows%' then 'windows' when d.os ilike 'android%' then 'android' end)),p_operation_id);
  return jsonb_build_object('ok',true,'soni',1);
end $$;

create or replace function public.t2_desktop_sessiya_boshqalar_bekor_v1(p_actor_id bigint, p_joriy_device_id uuid, p_operation_id uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare v_n integer;
begin
  if p_actor_id is null then return jsonb_build_object('ok',false,'code','ACTOR_INVALID'); end if;
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('desktop-sessiya:'||p_actor_id::text,0));
  if exists(select 1 from public.t2_desktop_audit where actor_id=p_actor_id and operation_id=p_operation_id) then
    return jsonb_build_object('ok',true,'takror',true);
  end if;
  -- A claimed "current" device must be one of the caller's own active devices, otherwise the guard below protects nothing.
  if p_joriy_device_id is not null and not exists(select 1 from public.t2_desktop_qurilma where device_id=p_joriy_device_id and foydalanuvchi_id=p_actor_id and bekor is null) then
    return jsonb_build_object('ok',false,'code','CURRENT_DEVICE_INVALID');
  end if;
  update public.t2_desktop_qurilma set versiya=versiya+1, bekor=clock_timestamp(), bekor_operation_id=p_operation_id,
    bekor_sabab='ozi_xizmat', bekor_qildi=p_actor_id
    where foydalanuvchi_id=p_actor_id and bekor is null and (p_joriy_device_id is null or device_id <> p_joriy_device_id);
  get diagnostics v_n = row_count;
  if v_n > 0 then
    insert into public.t2_desktop_audit(actor_id,kompaniya_id,amal,device_id,nishon_foydalanuvchi_id,sabab,meta,operation_id)
      values(p_actor_id,null,'sessiya_boshqalar_bekor',null,p_actor_id,'ozi_xizmat',jsonb_build_object('ozi',true,'soni',v_n),p_operation_id);
  end if;
  return jsonb_build_object('ok',true,'soni',v_n);
end $$;

do $$ declare f text; begin
  foreach f in array array[
    'public.t2_desktop_qurilma_yarat_v3(bigint,uuid,text,bigint,uuid,text,text,text,text)',
    'public.t2_desktop_sessiyalar_v1(bigint,uuid)',
    'public.t2_desktop_sessiya_bekor_v1(bigint,uuid,uuid,uuid)',
    'public.t2_desktop_sessiya_boshqalar_bekor_v1(bigint,uuid,uuid)']
  loop
    execute 'revoke all on function '||f||' from public, anon, authenticated';
    execute 'grant execute on function '||f||' to service_role';
  end loop;
end $$;
