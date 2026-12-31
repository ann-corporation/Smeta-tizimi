-- Qabul 20270303210000_t2_idora_rollar_v1 (BEGIN..ROLLBACK; iz qolmaydi). Yangi rollar AYNAN shu to'plamni oladi; tor rol keragidan ko'p narsa olmaydi; ulanish joylari taniydi.
begin;
do $t$ declare r text; e text[]; v text[]; x text; begin
  for r, e in select * from (values
    ('bosh_muhandis', array['company.read','project.read','object.read','document.read','document.write','smeta.read','narx.read','fakt.read','f2.read','f2.approve','quality.read','quality.inspect','quality.decide','design.read','warehouse.read','machinery.read']),
    ('smetachi', array['company.read','project.read','object.read','document.read','document.write','smeta.read','smeta.write','narx.read','narx.write','fakt.read','f2.read','design.read']),
    ('kassir', array['company.read','cash.read','cash.write']),
    ('geodezist', array['company.read','self.work.read','survey.write'])) z(a, b) loop
    v := public.t2_role_permissions_v2(r);
    if not (v @> e and e @> v) then raise exception 'ACCEPT_FAIL: % = %', r, v; end if;
    if not public._t2_kirish_taklif_rol_yaroqli_v1(r, 'boshqaruv') or public._t2_kirish_taklif_rol_yaroqli_v1(r, 'dala') then raise exception 'ACCEPT_FAIL: telefon-taklif %', r; end if;
    foreach x in array array['financial.read','financial.write','accounting.read','accounting.write','payroll.read','hr.pii.read','company.member.manage','control.company.read','fakt.write','f2.prepare','f2.cancel'] loop
      if x = any (v) then raise exception 'ACCEPT_FAIL: % ortiqcha %', r, x; end if;
    end loop;
  end loop;
  -- Yangi capability faqat boshqaruv va kassirda.
  for r in select unnest(array['rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir','haydovchi','inspektor',
      'loyihachi','sotuvchi','yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert','qorovul','ishchi','bosh_muhandis','smetachi','geodezist']) loop
    if public.t2_role_permissions_v2(r) && array['cash.read','cash.write'] then raise exception 'ACCEPT_FAIL: % ga cash.* tushgan', r; end if;
  end loop;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_t2_obyekt_doira_ok' and position('geodezist' in pg_get_functiondef(p.oid)) = 0) then raise exception 'ACCEPT_FAIL: obyekt doirasi'; end if;
  if cardinality(public.t2_role_permissions_v2('nomalum_rol')) <> 0 then raise exception 'ACCEPT_FAIL: noma''lum rol bo''sh emas'; end if;
  if public._t2_rol_daraja_v1('boss') <> 90 or public._t2_rol_daraja_v1('pto') <> 50 or public._t2_rol_daraja_v1('bosh_muhandis') <> 60 or public._t2_rol_daraja_v1('kassir') <> 30 then raise exception 'ACCEPT_FAIL: daraja'; end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_ish_joyi_taklif_yarat_v1','_t2_kutilmoqda_asos') and position('bosh_muhandis' in pg_get_functiondef(p.oid)) = 0) then raise exception 'ACCEPT_FAIL: ro''yxat yamalmagan'; end if;
  raise notice 'ACCEPT_OK: 20270303210000 idora rollari';
end $t$;
rollback;
