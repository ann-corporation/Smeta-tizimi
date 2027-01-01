-- 20270303100100 qaytarilishi: yo'nalish sharti olib tashlanadi (faqat shu migratsiya yamagan o'qish obyektlarida). Yozuvlar o'zgarmaydi.
do $p$
declare r record; d text; n text; v_opt text;
begin
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
             and p.proname in ('t2_rahbar_panel_v1', 't2_moliya_tahlil_v1', 't2_agent_fakt_v1', '_t2_grafik_json_v1') loop
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, ' and not exists \(select 1 from public\.t2_shartnoma yn where yn\.id = \w+\.shartnoma_id and not yn\.asosiy\) /\* tolov_yonalish_v1 \*/', '', 'g');
    if n <> d then execute n; end if;
  end loop;
  for r in select * from (values ('v_boss_init', 'FROM', 't2_tolov', 't2_tolov'), ('v_boss_data', 'JOIN', 'tl', 't2_tolov tl')) x(nom, soz, tx, eski) loop
    continue when to_regclass('public.' || r.nom) is null;
    d := pg_get_viewdef(('public.' || r.nom)::regclass);
    continue when d !~ 't2_shartnoma yn';
    n := regexp_replace(d, r.soz || ' \( SELECT yt\.kompaniya_id.*?LEFT JOIN t2_shartnoma yn ON \(\(yn\.id = yt\.shartnoma_id\)\)\)\) ' || r.tx || '\M', r.soz || ' ' || r.eski);
    if n = d or n ~ 't2_shartnoma yn' then raise exception 'TOLOV_YONALISH rollback: % manbasi topilmadi', r.nom; end if;
    v_opt := (select ' with (' || array_to_string(c.reloptions, ', ') || ')' from pg_class c where c.oid = ('public.' || r.nom)::regclass and c.reloptions is not null);
    execute format('create or replace view public.%I%s as %s', r.nom, coalesce(v_opt, ''), n);
  end loop;
end $p$;

notify pgrst, 'reload schema';
