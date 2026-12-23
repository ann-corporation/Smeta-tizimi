-- Qabul: 20270220100000_t2_darvoza_v1. FAQAT O'QIYDI (hech narsa yozmaydi); mos kelmasa xato bilan to'xtaydi.
do $$ declare f text; t text; r text; p text[]; k text[] := public.t2_permission_catalog_v2(); begin
  if not ('gate.write' = any(k)) then raise exception 'gate.write katalogda yo''q'; end if;
  p := public.t2_role_permissions_v2('qorovul');
  if not (p @> array['company.read','self.work.read','gate.write'] and cardinality(p) = 3) then raise exception 'qorovul ruxsatlari kutilmagan: %', p; end if;
  p := public.t2_role_permissions_v2('ishchi');
  if not (p @> array['company.read','self.work.read'] and cardinality(p) = 2) then raise exception 'ishchi ruxsatlari kutilmagan: %', p; end if;
  -- gate.write faqat boshqaruvda va qorovulda
  foreach r in array array['rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir','haydovchi','inspektor','loyihachi','sotuvchi','yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert'] loop
    if 'gate.write' = any(public.t2_role_permissions_v2(r)) then raise exception 'gate.write ortiqcha: %', r; end if;
  end loop;
  foreach f in array array['t2_dv_holat_v1(bigint,bigint,jsonb)','t2_dv_yoz_v1(bigint,bigint,uuid,jsonb)','t2_dv_ruxsat_v1(bigint,bigint,uuid,jsonb)','t2_dv_biriktir_v1(bigint,bigint,uuid,jsonb)','t2_dv_foto_v1(bigint,bigint,jsonb)','t2_ishchi_men_v1(bigint,bigint,jsonb)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'ochiq funksiya: %', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'service_role chaqira olmaydi: %', f; end if;
  end loop;
  f := '_t2_obyekt_xodim_biriktir_v1(bigint,bigint,bigint,bigint,boolean,uuid)';
  if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
  if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') or has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'ichki funksiya ochiq: %', f; end if;
  if not ('darvoza' = any(public._t2_bildirishnoma_guruhlar_v1())) then raise exception 'bildirishnoma guruhi yo''q: darvoza'; end if;
  foreach t in array array['t2_dv_yozuv','t2_dv_ruxsat'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'RLS o''chiq: %', t; end if;
    if has_table_privilege('service_role', 'public.' || t, 'insert') or has_table_privilege('anon', 'public.' || t, 'select') then raise exception 'jadval ochiq: %', t; end if;
    if not exists (select 1 from pg_trigger where tgrelid = ('public.' || t)::regclass and tgname = t || '_qotir' and tgenabled = 'O') then raise exception 'o''zgarmaslik triggeri yo''q: %', t; end if;
  end loop;
  if not exists (select 1 from public.t2_outbox_mavzu_ruxsat where mavzu_naqsh = 'darvoza.%') then raise exception 'mavzu ruxsati yo''q'; end if;
end $$;
select 'darvoza_v1 OK' as holat;
