-- 20270303100100 qabul tekshiruvi: FAQAT O'QISH. Buyurtmachi pulini yig'adigan har obyektda yo'nalish sharti kutilgan sonda bor.
do $a$
declare r record; v_soni int;
begin
  for r in select x.*, p.prosrc from (values ('t2_rahbar_panel_v1', 4), ('t2_moliya_tahlil_v1', 1), ('t2_agent_fakt_v1', 2), ('_t2_grafik_json_v1', 1)) x(nom, soni)
             left join pg_proc p on p.proname = x.nom and p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    v_soni := (select count(*) from regexp_matches(coalesce(r.prosrc, ''), 'tolov_yonalish_v1', 'g'));
    if v_soni <> r.soni then raise exception 'TOLOV_YONALISH: % da shart % marta (kutilgan %)', r.nom, v_soni, r.soni; end if;
  end loop;
  for r in select * from (values ('v_boss_init'), ('v_boss_data')) x(nom) where to_regclass('public.' || x.nom) is not null loop
    if pg_get_viewdef(('public.' || r.nom)::regclass) !~ 't2_shartnoma yn' then raise exception 'TOLOV_YONALISH: % sharti yo''q', r.nom; end if;
    if has_table_privilege('anon', 'public.' || r.nom, 'select') or has_table_privilege('authenticated', 'public.' || r.nom, 'select') then
      raise exception 'TOLOV_YONALISH: % brauzerga ochiq', r.nom; end if;
  end loop;
  -- Ko'rinish = yozuvlardan mustaqil hisob: daromadda kreditor shartnomaga to'lagan pulimiz yo'q
  if to_regclass('public.v_boss_init') is not null then
    execute $q$ select count(*) from public.v_boss_init b where b.daromad is distinct from coalesce((
        select sum(case when coalesce(s.asosiy, true) then greatest(t.summa, 0) when t.tur = 'qaytarim' then abs(t.summa) else greatest(-t.summa, 0) end)
          from public.t2_tolov t left join public.t2_shartnoma s on s.id = t.shartnoma_id
         where t.kompaniya_id = b.kompaniya_id and t.holat = 'faol'), 0) $q$ into v_soni;
    if v_soni > 0 then raise exception 'TOLOV_YONALISH: v_boss_init daromadi yozuvlarga teng emas (% kompaniya)', v_soni; end if;
  end if;
end $a$;
