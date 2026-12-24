-- 20270220220000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare r record; n bigint;
begin
  for r in select * from (values ('t2_forma3', 't2_forma3_tasdiqlanmagan_trg'), ('t2_forma3_akt', 't2_forma3_akt_tasdiqlanmagan_trg'), ('t2_topshiriq', 't2_topshiriq_forma3_trg')) v(j, tr) loop
    if not exists (select 1 from pg_trigger where tgrelid = ('public.' || r.j)::regclass and tgname = r.tr and tgenabled <> 'D' and not tgisinternal) then
      raise exception '%: trigger yo''q yoki o''chiq', r.tr; end if;
  end loop;
  for r in select * from (values ('t2_forma3_dastlabki_v1(bigint,bigint)', '''bugalter'',''pto'') then'), ('t2_forma3_shartnoma_royxat_v1(bigint,bigint)', '''bugalter'',''pto'') then'),
      ('t2_forma3_esf_holat_v1(bigint,bigint,text,text)', 'FORMA3_F2_TASDIQLANMAGAN'), ('t2_forma3_shartnoma_royxat_v2(bigint,bigint)', '''tasdiqlanmagan''')) v(fn, belgi) loop
    if position(r.belgi in pg_get_functiondef(('public.' || r.fn)::regprocedure)) = 0 then raise exception '%: yamoq yo''q', r.fn; end if;
  end loop;
  -- PTO tasdiqlay olmaydi: ESF va qayta hisoblash unga yopiq
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('t2_forma3_esf_holat_v1', 't2_forma3_qayta_hisobla_v1') loop
    if pg_get_functiondef(r.oid) ~ '''pto''' then raise exception '%: pto kirib qolgan', r.proname; end if;
  end loop;
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('_t2_forma3_tasdiqlanmagan_v1', 't2_forma3_dastlabki_v1', 't2_forma3_shartnoma_royxat_v1', 't2_forma3_shartnoma_royxat_v2') loop
    if has_function_privilege('anon', r.oid, 'execute') or has_function_privilege('authenticated', r.oid, 'execute') then raise exception '%: brauzerga ochiq', r.proname; end if;
  end loop;
  -- Eski yozuvlar: ESF belgisi bor, ichida tasdiqlanmagan F-2 qolgan Forma 3 lar (o'zgartirilmaydi, faqat soni aytiladi)
  select count(*) into n from public.t2_forma3 f where f.manba <> 'sotuv' and coalesce(f.holat, '') <> 'bekor'
     and coalesce(f.esf_holat, '') in ('tayyor', 'yuborildi', 'qabul') and public._t2_forma3_tasdiqlanmagan_v1(f.id, f.kompaniya_id) <> '[]'::jsonb;
  raise notice 'ESF belgisi bor va tasdiqlanmagan F-2 li eski Forma 3: %', n;
end $a$;
