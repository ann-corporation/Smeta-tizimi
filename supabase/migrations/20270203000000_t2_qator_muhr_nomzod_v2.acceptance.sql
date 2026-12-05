-- Acceptance: 20270203000000 — muhr sovutish nomzod v2. Faqat o'qish; BEGIN ... ROLLBACK.
begin;
do $acc$
declare v_n int; v_jami bigint; v_v2 bigint;
begin
  -- 1) funksiya bor, faqat service_role chaqira oladi
  if not exists (select 1 from pg_proc where proname = 't2_qator_muhr_sovuq_nomzod_v2') then raise exception 'v2 yo''q'; end if;
  if has_function_privilege('anon', 'public.t2_qator_muhr_sovuq_nomzod_v2(integer, integer)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_qator_muhr_sovuq_nomzod_v2(integer, integer)', 'execute') then
    raise exception 'v2: anon/authenticated kirishi bor';
  end if;
  -- 2) v2 jami = barcha issiq, yoshi yetgan qatorlar (v1 ning ustki to'plami: v1 faqat o'zgarmagan/yopilganlarni sanaydi)
  select coalesce(sum(qator_soni), 0) into v_v2 from public.t2_qator_muhr_sovuq_nomzod_v2(0, 1000);
  select count(*) into v_jami from public.t2_qator_muhr where sovuq_id is null;
  if v_v2 <> v_jami then raise exception 'v2 yig''indisi % <> issiq qatorlar %', v_v2, v_jami; end if;
  -- 3) noto'g'ri kun rad etiladi
  begin
    perform * from public.t2_qator_muhr_sovuq_nomzod_v2(-1, 5);
    raise exception 'manfiy kun rad etilmadi';
  exception when sqlstate '22023' then null; end;
  raise notice 'nomzod_v2 acceptance OK';
end $acc$;
rollback;
