-- Synthetic acceptance (runs in a transaction on a disposable DB; never on prod).
do $$ declare a bigint; b bigint; da uuid := gen_random_uuid(); db1 uuid := gen_random_uuid(); db2 uuid := gen_random_uuid(); dx uuid := gen_random_uuid();
  exp bigint := floor(extract(epoch from clock_timestamp())*1000)::bigint + 86400000; r jsonb; op uuid := gen_random_uuid();
begin
  insert into public.t2_foydalanuvchi(login,ism,holat) values('ses_a','A','faol') returning id into a;
  insert into public.t2_foydalanuvchi(login,ism,holat) values('ses_b','B','faol') returning id into b;
  perform public.t2_desktop_qurilma_yarat_v3(a,da,repeat('1',64),exp,gen_random_uuid(),'Pixel','Android 14','0.2.0','android');
  perform public.t2_desktop_qurilma_yarat_v3(a,db1,repeat('2',64),exp,gen_random_uuid(),'PC','Windows 11','0.2.0','windows');
  perform public.t2_desktop_qurilma_yarat_v2(a,db2,repeat('3',64),exp,gen_random_uuid(),'Old PC','Windows 10','0.1.0');
  perform public.t2_desktop_qurilma_yarat_v3(b,dx,repeat('4',64),exp,gen_random_uuid(),'Other','Android 13','0.2.0','junk');
  r := public.t2_desktop_sessiyalar_v1(a,da);
  if jsonb_array_length(r->'sessiyalar') <> 3 then raise exception 'list size %', r; end if;
  if (r->'sessiyalar'->0->>'device_id')::uuid <> da or (r->'sessiyalar'->0->>'joriy')::boolean is not true then raise exception 'current first'; end if;
  if exists(select 1 from jsonb_array_elements(r->'sessiyalar') e where e ? 'token_hash' or e->>'device_id'=dx::text) then raise exception 'leak'; end if;
  if (select e->>'platforma' from jsonb_array_elements(r->'sessiyalar') e where (e->>'device_id')::uuid=db2) <> 'windows' then raise exception 'os inference'; end if;
  if (select platforma from public.t2_desktop_qurilma where device_id=dx) is not null then raise exception 'junk platform stored'; end if;
  -- revoke: current protected, foreign hidden, one ok, idempotent
  if public.t2_desktop_sessiya_bekor_v1(a,da,da,gen_random_uuid())->>'code' <> 'CURRENT_DEVICE' then raise exception 'current'; end if;
  if public.t2_desktop_sessiya_bekor_v1(a,da,dx,gen_random_uuid())->>'code' <> 'DEVICE_NOT_FOUND' then raise exception 'foreign'; end if;
  if public.t2_desktop_sessiya_bekor_v1(a,da,gen_random_uuid(),gen_random_uuid())->>'code' <> 'DEVICE_NOT_FOUND' then raise exception 'unknown'; end if;
  if (select bekor from public.t2_desktop_qurilma where device_id=dx) is not null then raise exception 'foreign revoked'; end if;
  if public.t2_desktop_sessiya_bekor_v1(a,da,db1,op)->>'ok' <> 'true' then raise exception 'revoke'; end if;
  if public.t2_desktop_sessiya_bekor_v1(a,da,db1,op)->>'takror' <> 'true' then raise exception 'retry same op'; end if;
  if public.t2_desktop_sessiya_bekor_v1(a,da,db1,gen_random_uuid())->>'takror' <> 'true' then raise exception 'retry new op'; end if;
  if (select count(*) from public.t2_desktop_audit where amal='sessiya_bekor' and actor_id=a) <> 1 then raise exception 'audit count'; end if;
  if public.t2_desktop_qurilma_tekshir_v2(repeat('2',64),null)->>'ok' <> 'false' then raise exception 'revoked token accepted'; end if;
  -- revoke all others
  if public.t2_desktop_sessiya_boshqalar_bekor_v1(a,dx,gen_random_uuid())->>'code' <> 'CURRENT_DEVICE_INVALID' then raise exception 'foreign current'; end if;
  op := gen_random_uuid();
  if (public.t2_desktop_sessiya_boshqalar_bekor_v1(a,da,op)->>'soni')::int <> 1 then raise exception 'others count'; end if;
  if public.t2_desktop_sessiya_boshqalar_bekor_v1(a,da,op)->>'takror' <> 'true' then raise exception 'others retry'; end if;
  if (select (public.t2_desktop_sessiya_boshqalar_bekor_v1(a,da,gen_random_uuid()))->>'soni')::int <> 0 then raise exception 'others none'; end if;
  if (select bekor from public.t2_desktop_qurilma where device_id=da) is not null then raise exception 'current revoked'; end if;
  if (select bekor from public.t2_desktop_qurilma where device_id=dx) is not null then raise exception 'other user revoked'; end if;
  if jsonb_array_length(public.t2_desktop_sessiyalar_v1(a,da)->'sessiyalar') <> 1 then raise exception 'list after'; end if;
  delete from public.t2_desktop_audit where actor_id in (a,b);
  delete from public.t2_foydalanuvchi where id in (a,b);
end $$;
