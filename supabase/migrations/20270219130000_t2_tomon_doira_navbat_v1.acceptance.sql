-- 20270219130000 qabul tekshiruvi. FAQAT O'QIYDI (sintetik qator yaratmaydi): funksiya bor-yo'qligi, huquqlar, xavfsizlik belgilari.
-- To'liq zanjir va sizish testlari: supabase/tests/tomon-doira-navbat-pglite.mjs (bir martalik baza; never prod).
do $a$
declare f text; o regprocedure; s text;
begin
  foreach f in array array[
    't2_tomon_doira_variant_v1(bigint,bigint,text)', 't2_kompaniya_taklif_yarat_v2(bigint,bigint,bigint,text,text,text,text,integer,text,bigint[],bigint,uuid)',
    't2_tomon_doira_ber_v1(bigint,bigint,bigint,bigint[],bigint,uuid)', 't2_tomon_yol_v1(bigint,bigint,bigint)', 't2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)',
    't2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', 't2_kompaniya_taklif_korish_v1(bigint,text)'] loop
    o := to_regprocedure('public.' || f);
    if o is null then raise exception 'QABUL: funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', o, 'execute') or has_function_privilege('authenticated', o, 'execute') or not has_function_privilege('service_role', o, 'execute') then
      raise exception 'QABUL: huquq noto''g''ri: %', f;
    end if;
    select p.prosecdef::text || coalesce(array_to_string(p.proconfig, ','), '') into s from pg_proc p where p.oid = o;
    if s not like 'true%search_path=%' then raise exception 'QABUL: security definer/search_path: %', f; end if;
  end loop;
  foreach f in array array['t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer)', 't2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)'] loop
    s := pg_get_functiondef(('public.' || f)::regprocedure);
    if position('_t2_tomon_pul_korinadi' in s) = 0 then raise exception 'QABUL: summa qoidasi yo''q: %', f; end if;
    if position('_t2_nazorat_vakil_korish' in s) = 0 then raise exception 'QABUL: vakil yamog''i yo''qolgan: %', f; end if;
  end loop;
  if (select count(*) from public.t2_tomon_grant_shablon where (qabul_rol, resurs) in (('buyurtmachi','aosr'), ('loyihachi','aosr')) and faol) <> 2 then raise exception 'QABUL: rol shabloni'; end if;
  raise notice 'QABUL: tomon doira/navbat OK';
end $a$;
