-- GEODEZIST ROLI: ofis oqimining rol migratsiyasiga qo'shiladigan SQL (surveyor role patch). Bu fayl migratsiya EMAS: geodezist-pglite.mjs shu matnni
-- lokal bazaga qo'llab sinaydi. AMALDAGI funksiya tanasiga faqat 'geodezist' / 'survey.write' qo'shiladi (rol allaqachon bor bo'lsa - ruxsatlari shu ro'yxatga almashadi);
-- kutilgan joy topilmasa to'xtaydi; takror qo'llash xavfsiz.
do $do$
declare r record; d text; y text;
begin
  for r in select * from (values
    -- 1. capability katalogi
    ('t2_permission_catalog_v2', 'survey.write', $s$'gate.write'$s$, $s$'gate.write','survey.write'$s$),
    -- 2. rol ruxsatlari: hujjat, smeta, fakt, F-2, narx va pul YO'Q
    ('t2_role_permissions_v2', $s$when 'geodezist'$s$, $s$    when 'ishchi'          then array['company.read','self.work.read']$s$,
      $s$    when 'ishchi'          then array['company.read','self.work.read']
    when 'geodezist'       then array['company.read','self.work.read','survey.write']$s$),
    -- 3. taklif: faqat boshqaruv huquqi bilan (prorab o'zi taklif qilmaydi)
    ('t2_ish_joyi_taklif_yarat_v1', 'geodezist', $s$'qorovul', 'ishchi')$s$, $s$'qorovul', 'ishchi', 'geodezist')$s$),
    ('_t2_kirish_taklif_rol_yaroqli_v1', 'geodezist', $s$'ekspert', 'qorovul', 'ishchi')$s$, $s$'ekspert', 'qorovul', 'ishchi', 'geodezist')$s$),
    -- 4. daraja (laborant, sifat bilan teng)
    ('_t2_rol_daraja_v1', 'geodezist', $s$when 'mehnat_muhofaza' then 30$s$, $s$when 'mehnat_muhofaza' then 30 when 'geodezist' then 30$s$),
    -- 5. dala roli: faqat aniq biriktirilgan obyekt
    ('_t2_obyekt_doira_ok', 'geodezist', $s$'inspektor', 'qorovul', 'ishchi')$s$, $s$'inspektor', 'qorovul', 'ishchi', 'geodezist')$s$)
  ) v(fn, bor, eski, yangi) loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    if d is null then raise exception 'GEODEZIST_ROLI: % topilmadi', r.fn; end if;
    if r.fn = 't2_role_permissions_v2' and position(r.bor in d) > 0 then
      y := regexp_replace(d, $r$(when 'geodezist'\s+then) array\[[^\]]*\]$r$, $r$\1 array['company.read','self.work.read','survey.write']$r$);
      if y <> d then execute y; end if;
      continue;
    end if;
    if position(r.bor in d) > 0 then continue; end if;
    y := replace(d, r.eski, r.yangi);
    if y = d then raise exception 'GEODEZIST_ROLI: % tanasi kutilgandek emas', r.fn; end if;
    execute y;
  end loop;
  if to_regclass('public.t2_ish_joyi_taklif') is not null
     and not exists (select 1 from pg_constraint where conname = 't2_ish_joyi_taklif_rol_check' and pg_get_constraintdef(oid) like '%geodezist%') then
    alter table public.t2_ish_joyi_taklif drop constraint if exists t2_ish_joyi_taklif_rol_check;
    alter table public.t2_ish_joyi_taklif add constraint t2_ish_joyi_taklif_rol_check check (rol = any (array[
      'rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir',
      'haydovchi','inspektor','loyihachi','sotuvchi',
      'yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert','qorovul','ishchi','geodezist']::text[]));
  end if;
end $do$;
