-- Synthetic acceptance (runs on a disposable DB; never on prod). Expects public.t2_outbox_yoz to exist or be absent (both are valid).
do $$ declare a bigint; b bigint; ha text := repeat('a',64); hb text := repeat('b',64); hc text := repeat('c',64); hx text := repeat('d',64);
  now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint; exp bigint; r jsonb; op uuid := gen_random_uuid(); sid uuid; xid uuid;
begin
  exp := now_ms + 86400000;
  insert into public.t2_foydalanuvchi(login,ism,holat) values('veb_a','A','faol') returning id into a;
  insert into public.t2_foydalanuvchi(login,ism,holat) values('veb_b','B','faol') returning id into b;
  -- first session of a user: registered, never an alert; bad input refused
  r := public.t2_veb_seans_holat_v1(a, ha, 'Chrome', 'Windows', now_ms, exp);
  if r->>'ok' <> 'true' or r->>'bekor' <> 'false' or r->>'yangi' <> 'false' then raise exception 'first session: %', r; end if;
  if public.t2_veb_seans_holat_v1(a, 'xyz', 'Chrome', 'Windows', now_ms, exp)->>'code' <> 'TALAB_NOTOGRI' then raise exception 'bad hash'; end if;
  if public.t2_veb_seans_holat_v1(a, hb, 'Chrome', 'Windows', now_ms, now_ms - 1)->>'code' <> 'MUDDAT' then raise exception 'expired cookie'; end if;
  if public.t2_veb_seans_holat_v1(-5, hb, 'Chrome', 'Windows', now_ms, exp)->>'code' <> 'ACTOR' then raise exception 'unknown actor'; end if;
  -- same browser+OS again is a known device; another browser is new; an OLD cookie (pre-migration session) is registered silently
  if public.t2_veb_seans_holat_v1(a, hb, 'Chrome', 'Windows', now_ms, exp)->>'yangi' <> 'false' then raise exception 'known device alerted'; end if;
  r := public.t2_veb_seans_holat_v1(a, hc, 'Firefox', 'Linux', now_ms, exp);
  if to_regprocedure('public.t2_outbox_yoz(bigint,text,text,bigint,jsonb,bigint,uuid,bigint,bigint,bigint[],bigint[])') is not null
     and exists (select 1 from public.t2_azolik where foydalanuvchi_id = a and holat = 'faol') then
    if r->>'yangi' <> 'true' then raise exception 'new device not alerted: %', r; end if;
  end if;
  if public.t2_veb_seans_holat_v1(a, hx, 'Safari', 'macOS', now_ms - 86400000, exp)->>'yangi' <> 'false' then raise exception 'old cookie alerted'; end if;
  if public.t2_veb_seans_holat_v1(a, hc, 'Firefox', 'Linux', now_ms, exp)->>'yangi' <> 'false' then raise exception 'repeat alerted'; end if;
  if public.t2_veb_seans_holat_v1(a, repeat('e',64), null, null, now_ms, exp)->>'ok' <> 'true' then raise exception 'non-browser call'; end if;
  if exists (select 1 from public.t2_veb_seans where seans_hash = repeat('e',64)) then raise exception 'non-browser registered'; end if;
  if (select count(*) from public.t2_veb_seans where foydalanuvchi_id = a) <> 4 then raise exception 'row count'; end if;
  if exists (select 1 from public.t2_veb_seans where seans_hash !~ '^[0-9a-f]{64}$') then raise exception 'hash shape'; end if;
  -- last-used is written at most once an hour
  update public.t2_veb_seans set oxirgi_kirish = clock_timestamp() - interval '10 minutes' where foydalanuvchi_id = a and seans_hash = ha;
  perform public.t2_veb_seans_holat_v1(a, ha, 'Chrome', 'Windows', now_ms, exp);
  if (select oxirgi_kirish from public.t2_veb_seans where foydalanuvchi_id = a and seans_hash = ha) > clock_timestamp() - interval '9 minutes' then raise exception 'touched within the hour'; end if;
  update public.t2_veb_seans set oxirgi_kirish = clock_timestamp() - interval '2 hours' where foydalanuvchi_id = a and seans_hash = ha;
  perform public.t2_veb_seans_holat_v1(a, ha, 'Chrome', 'Windows', now_ms, exp);
  if (select oxirgi_kirish from public.t2_veb_seans where foydalanuvchi_id = a and seans_hash = ha) < clock_timestamp() - interval '1 minute' then raise exception 'not touched after an hour'; end if;
  -- list: own only, current first, no hash/token in the payload
  perform public.t2_veb_seans_holat_v1(b, hb, 'Edge', 'Windows', now_ms, exp);
  r := public.t2_veb_seans_royxat_v1(a, ha);
  if jsonb_array_length(r->'sessiyalar') <> 4 or (r->'sessiyalar'->0->>'joriy')::boolean is not true then raise exception 'list: %', r; end if;
  if r::text like '%' || ha || '%' or r::text ~ 'seans_hash|token' then raise exception 'hash leaked'; end if;
  select id into sid from public.t2_veb_seans where foydalanuvchi_id = a and seans_hash = hb;
  select id into xid from public.t2_veb_seans where foydalanuvchi_id = b and seans_hash = hb;
  -- end one: current protected, foreign hidden, unknown hidden, idempotent
  if public.t2_veb_seans_bekor_v1(a, ha, (select id from public.t2_veb_seans where foydalanuvchi_id = a and seans_hash = ha), gen_random_uuid())->>'code' <> 'CURRENT_SESSION' then raise exception 'current'; end if;
  if public.t2_veb_seans_bekor_v1(a, ha, xid, gen_random_uuid())->>'code' <> 'SEANS_NOT_FOUND' then raise exception 'foreign'; end if;
  if public.t2_veb_seans_bekor_v1(a, ha, gen_random_uuid(), gen_random_uuid())->>'code' <> 'SEANS_NOT_FOUND' then raise exception 'unknown'; end if;
  if public.t2_veb_seans_bekor_v1(a, ha, sid, null)->>'code' <> 'OPERATION_ID_REQUIRED' then raise exception 'op required'; end if;
  if (select bekor from public.t2_veb_seans where id = xid) is not null then raise exception 'foreign revoked'; end if;
  if public.t2_veb_seans_bekor_v1(a, ha, sid, op)->>'ok' <> 'true' then raise exception 'revoke'; end if;
  if public.t2_veb_seans_bekor_v1(a, ha, sid, op)->>'takror' <> 'true' then raise exception 'retry'; end if;
  if (public.t2_veb_seans_holat_v1(a, hb, 'Chrome', 'Windows', now_ms, exp)->>'bekor')::boolean is not true then raise exception 'ended session not reported'; end if;
  if jsonb_array_length(public.t2_veb_seans_royxat_v1(a, ha)->'sessiyalar') <> 3 then raise exception 'list after revoke'; end if;
  -- end others
  if public.t2_veb_seans_boshqalar_bekor_v1(a, hb, gen_random_uuid())->>'code' <> 'CURRENT_SESSION_INVALID' then raise exception 'revoked current'; end if;
  if public.t2_veb_seans_boshqalar_bekor_v1(a, null, gen_random_uuid())->>'code' <> 'CURRENT_SESSION_INVALID' then raise exception 'null current'; end if;
  if public.t2_veb_seans_boshqalar_bekor_v1(a, hx, gen_random_uuid())->>'ok' <> 'true' then raise exception 'others (hx is mine)'; end if;
  -- hx was kept, ha and hc ended
  if (select count(*) from public.t2_veb_seans where foydalanuvchi_id = a and bekor is null) <> 1 then raise exception 'others left'; end if;
  op := gen_random_uuid();
  if (public.t2_veb_seans_boshqalar_bekor_v1(b, hb, op)->>'soni')::int <> 0 then raise exception 'other user session ended'; end if;
  if (select bekor from public.t2_veb_seans where foydalanuvchi_id = a and seans_hash = hx) is not null then raise exception 'current ended'; end if;
  if (select bekor from public.t2_veb_seans where foydalanuvchi_id = b and seans_hash = hb) is not null then raise exception 'other user ended'; end if;
  -- the account-wide sign-out stamp hides older sessions from the list
  update public.t2_foydalanuvchi set sessiya_bekor_dan = to_timestamp((now_ms + 5000) / 1000.0) where id = a;
  if jsonb_array_length(public.t2_veb_seans_royxat_v1(a, hx)->'sessiyalar') <> 0 then raise exception 'stamp ignored'; end if;
  delete from public.t2_foydalanuvchi where id in (a, b);
  if exists (select 1 from public.t2_veb_seans) then raise exception 'cascade missing'; end if;
end $$;
