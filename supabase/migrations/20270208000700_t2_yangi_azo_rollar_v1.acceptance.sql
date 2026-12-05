-- Qabul 20270208000700_t2_yangi_azo_rollar_v1 (BEGIN..ROLLBACK; hech narsa yozilmaydi, prodda iz qolmaydi).
-- Tekshiradi: 7 yangi rol AYNAN egasi bergan ruxsatlarni oladi (ortiqcha f2/smeta kengaytmasi yo'q); mavjud 20 rolning ruxsatlari
-- O'ZGARMADI (md5 oltin qiymati migratsiyadan OLDIN prod t2_role_permissions_v2 dan olingan); noma'lum rol — bo'sh;
-- taklif cheklovi/RPC/telefon-taklif/daraja yangi rollarni taniydi; dala huquqi kengaymadi.
begin;
do $t$
declare r text; v text[]; e text[]; h text; d text;
begin
  -- 1. Mavjud rollar — o'zgarishsiz (oltin md5: prod, 2026-12-05, migratsiyadan oldin).
  select md5(string_agg(x.r || ':' || coalesce(array_to_string((select array_agg(y order by y) from unnest(public.t2_role_permissions_v2(x.r)) y), ','), ''), ';' order by x.o))
    into h from unnest(array['boss','admin','superadmin','rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr',
      'taminotchi','usta','brigadir','haydovchi','inspektor','loyihachi','sotuvchi','nomalum_rol','']) with ordinality x(r, o);
  if h is distinct from 'e52e6808b08ad75ef1b4f9207ca6f086' then raise exception 'ACCEPT_FAIL: mavjud rol ruxsatlari o''zgardi (md5 %)', h; end if;
  if cardinality(public.t2_role_permissions_v2('nomalum_rol')) <> 0 or cardinality(public.t2_role_permissions_v2(null)) <> 0 then
    raise exception 'ACCEPT_FAIL: noma''lum rol bo''sh emas'; end if;

  -- 2. Yangi rollar — aniq to'plam.
  for r, e in select * from (values
      ('yurist',          array['company.read','project.read','object.read','document.read','document.write']),
      ('laborant',        array['company.read','object.read','document.read','document.write','quality.read','quality.inspect']),
      ('dispetcher',      array['company.read','object.read','document.read','logistics.read','logistics.dispatch','machinery.read','machinery.log']),
      ('sifat',           array['company.read','object.read','document.read','fakt.read','quality.read','quality.inspect','quality.decide']),
      ('mehnat_muhofaza', array['company.read','object.read','document.read','document.write','quality.read','quality.inspect']),
      ('tender',          array['company.read','project.read','document.read','procurement.read','procurement.write','procurement.approve','narx.read','smeta.read']),
      ('ekspert',         array['company.read','project.read','object.read','document.read','document.write','smeta.read','narx.read'])) z(a, b) loop
    v := public.t2_role_permissions_v2(r);
    if not (v @> e and e @> v and cardinality(v) = cardinality(e)) then raise exception 'ACCEPT_FAIL: % = % (kutilgan %)', r, v, e; end if;
    if not (v <@ public.t2_permission_catalog_v2()) then raise exception 'ACCEPT_FAIL: % katalogdan tashqari', r; end if;
    -- 3. Ulanish joylari.
    if not public._t2_kirish_taklif_rol_yaroqli_v1(r, 'boshqaruv') then raise exception 'ACCEPT_FAIL: telefon-taklif %', r; end if;
    if public._t2_kirish_taklif_rol_yaroqli_v1(r, 'dala') then raise exception 'ACCEPT_FAIL: dala huquqi kengaydi %', r; end if;
    if public._t2_rol_daraja_v1(r) not in (30, 40) then raise exception 'ACCEPT_FAIL: daraja %', r; end if;
  end loop;

  select pg_get_constraintdef(c.oid) into d from pg_constraint c where c.conname = 't2_ish_joyi_taklif_rol_check';
  if d is null or position('mehnat_muhofaza' in d) = 0 or position('sotuvchi' in d) = 0 then raise exception 'ACCEPT_FAIL: taklif cheklovi %', d; end if;
  if exists (select 1 from pg_proc p where p.proname = 't2_ish_joyi_taklif_yarat_v1' and pg_get_functiondef(p.oid) not like
      $s$%'loyihachi', 'sotuvchi', 'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert')%$s$) then
    raise exception 'ACCEPT_FAIL: havola-taklif RPC rollari'; end if;
  -- Mavjud darajalar o'zgarmadi.
  if public._t2_rol_daraja_v1('boss') <> 90 or public._t2_rol_daraja_v1('sotuvchi') <> 30 or public._t2_rol_daraja_v1('usta') <> 15
     or public._t2_rol_daraja_v1('nomalum_rol') <> 10 then raise exception 'ACCEPT_FAIL: mavjud daraja o''zgardi'; end if;
  raise notice 'ACCEPT_OK: 20270208000700 yangi a''zo rollari';
end $t$;
rollback;
