-- 20270220160000 qabul tekshiruvi: FAQAT O'QISH. Qaytarimni o'z ishorasi bilan ayiradigan o'qish funksiyasi qolmagan bo'lsin.
do $a$
declare v text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into v from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosrc ~* '''qaytarim'' then -\s*\w+\.summa'
     and p.proname not in ('_t2_bux_kerak_avto', '_t2_bux_kerak_v2') -- provodka: alohida qaror, bu migratsiya tegmaydi
     and p.proname not in ('t2_sotuv_panel_v1', 't2_sotuv_tolov_yoz_v1'); -- uy sotuvi: boshqa jadval (t2_sotuv_tolov), summa doim musbat
  if v is not null then raise exception 'qaytarim o''z ishorasi bilan ayirilmoqda: %', v; end if;
  if pg_get_viewdef('public.t2_bux_dashboard'::regclass) !~ 'sum\(abs\((t2_tolov\.)?summa\)\) FILTER' then raise exception 't2_bux_dashboard: yamoq yo''q'; end if;
  if position('then -abs(summa) else summa end' in pg_get_functiondef('public.t2_agent_fakt_v1(bigint,bigint,text[],bigint)'::regprocedure)) = 0 then
    raise exception 't2_agent_fakt_v1: yamoq yo''q'; end if;
  if has_table_privilege('anon', 'public.t2_bux_dashboard', 'select') or has_table_privilege('authenticated', 'public.t2_bux_dashboard', 'select') then
    raise exception 't2_bux_dashboard: brauzerga ochiq'; end if;
  -- Ko'rinish = yozuvlardan mustaqil hisob
  if exists (select 1 from public.t2_bux_dashboard b
              where b.tolangan is distinct from coalesce((select sum(case when t.tur = 'qaytarim' then -abs(t.summa) else t.summa end) from public.t2_tolov t
                                                           where t.shartnoma_id = b.shartnoma_id and t.holat <> 'bekor'), 0)) then
    raise exception 't2_bux_dashboard: to''langan summa yozuvlarga teng emas'; end if;
end $a$;
