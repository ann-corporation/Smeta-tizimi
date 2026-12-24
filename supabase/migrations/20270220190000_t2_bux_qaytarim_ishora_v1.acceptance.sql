-- 20270220190000 qabul tekshiruvi: FAQAT O'QISH. Provodka to'plami qaytarimni bir marta, o'sha hisoblarda minus summa bilan ayiradi.
do $a$
declare v text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into v from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname like '\_t2\_bux\_kerak%' and p.prosrc ~* '''qaytarim'' then -\s*\w+\.summa';
  if v is not null then raise exception 'provodkada qaytarim o''z ishorasi bilan ayirilmoqda: %', v; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_t2_bux_kerak_avto', '_t2_bux_kerak_v2')
        and position('''qaytarim'' then -abs(t.summa) else t.summa end' in p.prosrc) > 0) <> 2 then raise exception 'provodka funksiyalari: yamoq yo''q'; end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_t2_bux_kerak_avto', '_t2_bux_kerak_v2')
              and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) then
    raise exception 'provodka funksiyalari: brauzerga ochiq'; end if;
  -- Kutilgan provodka = yozuvlardan mustaqil hisob (faqat qaytarimi bor kompaniyalar)
  if exists (select 1 from (select distinct t.kompaniya_id from public.t2_tolov t where t.tur = 'qaytarim' and t.holat <> 'bekor') k
              cross join lateral jsonb_array_elements(public._t2_bux_kerak_v2(k.kompaniya_id)) e
              join public.t2_tolov t on t.id = (e ->> 'manba_id')::bigint and t.kompaniya_id = k.kompaniya_id
             where e ->> 'manba_tur' = 'tolov' and (e ->> 'summa')::numeric is distinct from case when t.tur = 'qaytarim' then -abs(t.summa) else t.summa end) then
    raise exception 'kutilgan provodka to''lov yozuviga teng emas'; end if;
end $a$;
