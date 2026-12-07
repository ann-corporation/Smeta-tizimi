-- 20270204000300 acceptance (BEGIN..ROLLBACK, ma'lumot yozmaydi): migratsiyadan keyin ishga tushiring.
begin;
do $$
declare f text;
begin
  foreach f in array array['tashabbus', 'taqdim_id', 'namuna'] loop
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_lab_sinov_sorov' and column_name = f) then raise exception 'ACC1 % ustuni yo''q', f; end if;
  end loop;
  if not exists (select 1 from public.t2_tomon_resurs where kalit = 'lab_protokol' and faol and not taqdim_mumkin and 'taqdim' = any (amallar)) then raise exception 'ACC2 lab_protokol resursi yo''q yoki noto''g''ri'; end if;
  foreach f in array array['t2_lab_protokol_yukla_v1', 't2_lab_protokol_qayta_yubor_v1', 't2_lab_obyektlar_v1', 't2_lab_stol_v1', 't2_aosr_lab_v1', 't2_nazorat_aosr_stol_v1',
                           't2_lab_sorov_natija_v1', 't2_lab_sorov_yarat_v1', '_t2_lab_taqdim_yoz', '_t2_lab_aosr_holat'] loop
    if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f) then raise exception 'ACC3 % yo''q', f; end if;
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f
               and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then raise exception 'ACC4 % anon/authenticated ga ochiq', f; end if;
  end loop;
  if position('AOSR_LAB_MOS_EMAS' in pg_get_functiondef('public._t2_aosr_tasdiq_qorovul()'::regprocedure)) = 0 then raise exception 'ACC5 tasdiq qorovuli yangilanmagan'; end if;
  if position('nomalum' in pg_get_functiondef('public._t2_lab_aosr_holat(bigint)'::regprocedure)) = 0 then raise exception 'ACC6 noma''lum natija АОСР ni to''smaydi'; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.t2_tomon_taqdim'::regclass and pg_get_constraintdef(oid) like '%t2_lab_sinov_sorov%') then raise exception 'ACC7 taqdim manba_jadval cheklovi kengaymagan'; end if;
end $$;
rollback;
