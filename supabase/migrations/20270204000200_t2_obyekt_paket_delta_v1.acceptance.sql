-- Read-only staging acceptance (production'da faqat SELECT; yozuv sinovi staging'da alohida).
begin transaction read only;
do $$
declare v_actor bigint; v_o bigint; v_n int := 0; v_d json;
begin
  if has_function_privilege('anon','public.t2_obyekt_paket_delta_v1(bigint,bigint,text,text)','execute')
     or has_function_privilege('authenticated','public.t2_obyekt_paket_delta_v1(bigint,bigint,text,text)','execute')
     or has_function_privilege('authenticated','public.t2_obyekt_paket_toliq_v1(bigint,bigint)','execute')
     or has_table_privilege('anon','public.t2_obyekt_jurnal','select') or has_table_privilege('authenticated','public.t2_obyekt_jurnal','select')
  then raise exception 'P0 grants'; end if;
  if not has_function_privilege('service_role','public.t2_obyekt_paket_delta_v1(bigint,bigint,text,text)','execute') then raise exception 'P0 service_role'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_obyekt_jurnal'::regclass) then raise exception 'P0 rls'; end if;
  if (select count(*) from pg_trigger where tgname in ('t2_obyekt_jurnal_insert','t2_obyekt_jurnal_update','t2_obyekt_jurnal_delete') and not tgisinternal) < 24
  then raise exception 'P0 triggers missing'; end if;
  select f.id into v_actor from public.t2_foydalanuvchi f where f.holat='faol' and public.t2_platforma_superadmin(f.id) order by f.id limit 1;
  if v_actor is null then raise exception 'acceptance actor missing (not skipped)'; end if;
  for v_o in select obyekt_id from public.t2_qator where versiya_holat='faol' group by obyekt_id order by count(*) desc limit 3 loop
    v_n := v_n + 1;
    -- Gorizont yo'q / eski gorizont -> toliq_kerak (hech qachon jim bo'sh delta emas).
    v_d := public.t2_obyekt_paket_delta_v1(v_o, v_actor, null, null);
    if not (v_d->>'toliq_kerak')::boolean then raise exception 'null horizon must be full'; end if;
    v_d := public.t2_obyekt_paket_delta_v1(v_o, v_actor, '1', public.t2_obyekt_paket_kod_v1());
    if (v_d->>'sabab') is distinct from 'gorizont_eski' then raise exception 'old horizon must be full: %', v_d->>'sabab'; end if;
    -- Joriy gorizontdan keyin o'zgarish yo'q -> bo'sh delta, yaxlitlik soni paket bilan teng.
    v_d := public.t2_obyekt_paket_delta_v1(v_o, v_actor, pg_snapshot_xmin(pg_current_snapshot())::text, public.t2_obyekt_paket_kod_v1());
    if (v_d->>'toliq_kerak')::boolean then raise exception 'fresh horizon must be delta: %', v_d->>'sabab'; end if;
    if (v_d->>'soni')::bigint <> (select (public.t2_obyekt_paket_v1(v_o, v_actor)::jsonb->>'soni')::bigint) then raise exception 'soni mismatch'; end if;
  end loop;
  if v_n = 0 then raise exception 'no object for acceptance (not skipped)'; end if;
end $$;
rollback;
