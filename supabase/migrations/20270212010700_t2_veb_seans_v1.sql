-- 20270212010700_t2_veb_seans_v1 — veb brauzer sessiyalari ro'yxati: foydalanuvchi o'z sessiyalarini ko'radi, bittasini yoki boshqalarini yopadi,
-- yangi qurilmadan kirilganda xabar oladi. File only: never applied by the author (L0 tests and applies).
-- Depends on: 20261108000000_t2_ekotizim_f1_yadro_v1 (t2_outbox_yoz, optional: absent => no notice, nothing else changes).
--
-- WHY A NEW TABLE (and not t2_desktop_qurilma): a web session is a stateless signed cookie; its only identity is the random `jti` inside it.
-- t2_desktop_qurilma is keyed by a native bearer token and carries a 10-device enrolment cap, the superadmin desktop console, kill-switch and
-- update-policy counters; web rows there would eat the cap and pollute the console. The LIST/REVOKE API (/api/sessiyalar) and the screen are the
-- same ones the native devices use: one mechanism for the user, two stores underneath.
--
-- WHAT IS STORED: sha256('veb-seans:'||jti) (hex) — never the cookie, never the jti; browser and OS as plain words; sign-in time (cookie iat),
-- expiry, last-used (written at most once an hour), revoke stamp. No IP and no city: the web login code does not store them today either.
-- NOTHING CHANGES UNTIL APPLIED: a cookie without a row is simply valid (every cookie issued before this migration stays signed in);
-- a row is created the first time the session is seen by /api/* (t2_veb_seans_holat_v1). Revocation = row.bekor; the edge asks at most
-- once per 60 s per session per isolate.

create table if not exists public.t2_veb_seans (
  id                 uuid primary key default gen_random_uuid(),     -- public handle used by the screen (not derived from any token)
  n                  bigint generated always as identity,
  foydalanuvchi_id   bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  seans_hash         text   not null check (seans_hash ~ '^[0-9a-f]{64}$'),
  brauzer            text   check (brauzer is null or length(brauzer) between 1 and 40),
  os                 text   check (os is null or length(os) between 1 and 40),
  iat                bigint not null,                                  -- cookie issue time, ms
  tugaydi            bigint not null,                                  -- cookie expiry, ms
  yaratildi          timestamptz not null default clock_timestamp(),   -- first seen by the server
  oxirgi_kirish      timestamptz,
  bekor              timestamptz,
  bekor_operation_id uuid,
  unique (foydalanuvchi_id, seans_hash)
);
alter table public.t2_veb_seans enable row level security;
revoke all on public.t2_veb_seans from public, anon, authenticated, service_role;
grant select on public.t2_veb_seans to service_role;

-- Edge check + registration. Called by the API gate at most once per 60 s per session per isolate.
-- Returns { ok, bekor, yangi }. `bekor` true => the session was ended by its owner. `yangi` true => a "new device" notice was queued.
create or replace function public.t2_veb_seans_holat_v1(
  p_actor_id bigint, p_seans_hash text, p_brauzer text, p_os text, p_iat bigint, p_exp bigint
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_now bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  r public.t2_veb_seans%rowtype; v_id uuid; v_n bigint; v_yangi boolean := false; v_kom bigint;
  v_br text := nullif(left(btrim(regexp_replace(coalesce(p_brauzer,''),'[[:cntrl:]]','','g')),40),'');
  v_os text := nullif(left(btrim(regexp_replace(coalesce(p_os,''),'[[:cntrl:]]','','g')),40),'');
begin
  if p_actor_id is null or p_seans_hash is null or p_seans_hash !~ '^[0-9a-f]{64}$' or p_iat is null or p_exp is null then
    return jsonb_build_object('ok', false, 'code', 'TALAB_NOTOGRI');
  end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR');
  end if;
  if p_exp <= v_now then return jsonb_build_object('ok', false, 'code', 'MUDDAT'); end if;

  select * into r from public.t2_veb_seans where foydalanuvchi_id = p_actor_id and seans_hash = p_seans_hash;
  if found then
    if r.bekor is null and (r.oxirgi_kirish is null or r.oxirgi_kirish < clock_timestamp() - interval '1 hour') then
      update public.t2_veb_seans set oxirgi_kirish = clock_timestamp() where id = r.id;
    end if;
    return jsonb_build_object('ok', true, 'bekor', r.bekor is not null, 'yangi', false);
  end if;

  -- Not a browser (no recognisable browser or OS: curl, server-side calls that mint their own cookie, e.g. the Telegram bot): never registered,
  -- so such calls cannot fill the list or raise notices. An EXISTING row is still honoured above, so hiding the User-Agent cannot dodge a revoke.
  if v_br is null and v_os is null then return jsonb_build_object('ok', true, 'bekor', false, 'yangi', false); end if;

  -- First sight of this session. Serialise per user so two parallel first requests make one row and one notice.
  perform pg_advisory_xact_lock(hashtextextended('veb-seans:' || p_actor_id::text, 0));
  insert into public.t2_veb_seans (foydalanuvchi_id, seans_hash, brauzer, os, iat, tugaydi, oxirgi_kirish)
    values (p_actor_id, p_seans_hash, v_br, v_os, p_iat, p_exp, clock_timestamp())
    on conflict (foydalanuvchi_id, seans_hash) do nothing
    returning id, n into v_id, v_n;
  if v_id is null then
    select * into r from public.t2_veb_seans where foydalanuvchi_id = p_actor_id and seans_hash = p_seans_hash;
    return jsonb_build_object('ok', true, 'bekor', coalesce(r.bekor is not null, false), 'yangi', false);
  end if;

  -- "New device": a FRESH sign-in (cookie issued in the last 15 min — sessions that already existed when this migration was applied are
  -- registered silently), the user already has other sessions on record (a first-ever session is not an alert), and none of them had this
  -- browser + OS (revoked and expired rows count as known, so signing in again from the same device does not alert).
  if p_iat >= v_now - 900000
     and exists (select 1 from public.t2_veb_seans o where o.foydalanuvchi_id = p_actor_id and o.id <> v_id)
     and not exists (select 1 from public.t2_veb_seans o where o.foydalanuvchi_id = p_actor_id and o.id <> v_id
                       and o.brauzer is not distinct from v_br and o.os is not distinct from v_os) then
    begin
      select a.kompaniya_id into v_kom from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' order by a.id limit 1;
      if v_kom is not null and to_regprocedure('public.t2_outbox_yoz(bigint,text,text,bigint,jsonb,bigint,uuid,bigint,bigint,bigint[],bigint[])') is not null then
        -- EXISTING producer. actor_id stays NULL on purpose: the outbox consumer skips the actor, and this notice is FOR the actor.
        perform public.t2_outbox_yoz(v_kom, 'xavfsizlik.yangi_qurilma', 't2_veb_seans', v_n,
          jsonb_strip_nulls(jsonb_build_object('brauzer', v_br, 'os', v_os)), null, v_id, null, null, '{}'::bigint[], array[p_actor_id]);
        v_yangi := true;
      end if;
    exception when others then
      raise warning 'T2_VEB_SEANS: yangi qurilma xabari yozilmadi: %', sqlerrm;
    end;
  end if;

  -- Housekeeping, only on insert: this user's rows that expired more than 30 days ago.
  delete from public.t2_veb_seans where foydalanuvchi_id = p_actor_id and tugaydi < v_now - 2592000000 and id <> v_id;
  return jsonb_build_object('ok', true, 'bekor', false, 'yangi', v_yangi);
end $$;

-- The user's OWN active web sessions. Same activity predicate as the native list (not revoked, not expired, owner active,
-- not swept by the account-wide "sign out everywhere" stamp sessiya_bekor_dan).
create or replace function public.t2_veb_seans_royxat_v1(p_actor_id bigint, p_joriy_hash text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_now bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint; v_rows jsonb;
begin
  if p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'ACTOR_INVALID'); end if;
  select coalesce(jsonb_agg(x.j order by x.joriy desc, x.oxirgi desc nulls last), '[]'::jsonb) into v_rows from (
    select (s.seans_hash = p_joriy_hash) as joriy, coalesce(floor(extract(epoch from s.oxirgi_kirish) * 1000)::bigint, s.iat) as oxirgi,
      jsonb_build_object('id', s.id, 'brauzer', s.brauzer, 'os', s.os, 'yaratildi', s.iat,
        'oxirgi_kirish', case when s.oxirgi_kirish is null then null else floor(extract(epoch from s.oxirgi_kirish) * 1000)::bigint end,
        'tugaydi', s.tugaydi, 'joriy', coalesce(s.seans_hash = p_joriy_hash, false)) as j
    from public.t2_veb_seans s
    where s.foydalanuvchi_id = p_actor_id and s.bekor is null and s.tugaydi > v_now
      and exists (select 1 from public.t2_foydalanuvchi f where f.id = s.foydalanuvchi_id and f.holat = 'faol'
        and (f.sessiya_bekor_dan is null or s.iat + 2000 >= extract(epoch from f.sessiya_bekor_dan) * 1000))
    order by 1 desc nulls last, 2 desc nulls last limit 50) x;
  return jsonb_build_object('ok', true, 'sessiyalar', v_rows);
end $$;

-- End ONE own session (never the current one: that is "log out"). A foreign/unknown id answers SEANS_NOT_FOUND, same as a missing one.
create or replace function public.t2_veb_seans_bekor_v1(p_actor_id bigint, p_joriy_hash text, p_id uuid, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_veb_seans%rowtype;
begin
  if p_actor_id is null or p_id is null then return jsonb_build_object('ok', false, 'code', 'SEANS_NOT_FOUND'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('veb-seans:' || p_actor_id::text, 0));
  select * into s from public.t2_veb_seans where id = p_id and foydalanuvchi_id = p_actor_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'SEANS_NOT_FOUND'); end if;
  if p_joriy_hash is not null and s.seans_hash = p_joriy_hash then return jsonb_build_object('ok', false, 'code', 'CURRENT_SESSION'); end if;
  if s.bekor is not null then return jsonb_build_object('ok', true, 'takror', true); end if;
  update public.t2_veb_seans set bekor = clock_timestamp(), bekor_operation_id = p_operation_id where id = s.id and bekor is null;
  return jsonb_build_object('ok', true, 'soni', 1);
end $$;

-- End every OTHER own session on record. Sessions never seen by the server yet (no row) are covered by the existing account-wide
-- "boshqa_sessiyalar_chiqish" (profil API), which this does not replace.
create or replace function public.t2_veb_seans_boshqalar_bekor_v1(p_actor_id bigint, p_joriy_hash text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer; v_now bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'ACTOR_INVALID'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('veb-seans:' || p_actor_id::text, 0));
  if exists (select 1 from public.t2_veb_seans where foydalanuvchi_id = p_actor_id and bekor_operation_id = p_operation_id) then
    return jsonb_build_object('ok', true, 'takror', true);
  end if;
  -- The claimed current session must be one of the caller's own live rows, otherwise the guard below protects nothing.
  if p_joriy_hash is null or not exists (select 1 from public.t2_veb_seans where foydalanuvchi_id = p_actor_id and seans_hash = p_joriy_hash and bekor is null) then
    return jsonb_build_object('ok', false, 'code', 'CURRENT_SESSION_INVALID');
  end if;
  update public.t2_veb_seans set bekor = clock_timestamp(), bekor_operation_id = p_operation_id
    where foydalanuvchi_id = p_actor_id and bekor is null and tugaydi > v_now and seans_hash <> p_joriy_hash;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'soni', v_n);
end $$;

do $$ declare f text; begin
  foreach f in array array[
    'public.t2_veb_seans_holat_v1(bigint,text,text,text,bigint,bigint)',
    'public.t2_veb_seans_royxat_v1(bigint,text)',
    'public.t2_veb_seans_bekor_v1(bigint,text,uuid,uuid)',
    'public.t2_veb_seans_boshqalar_bekor_v1(bigint,text,uuid)']
  loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $$;
