-- 20270303220000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare v text; f text;
begin
  -- 1) Jadvallar bor, RLS yoqilgan, brauzer roliga yopiq.
  foreach f in array array['t2_korrektirovka', 't2_korrektirovka_qator', 't2_korrektirovka_amal'] loop
    if to_regclass('public.' || f) is null then raise exception '% yo''q', f; end if;
    if not (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.' || f)) then raise exception '%: RLS yoqilmagan', f; end if;
    if has_table_privilege('anon', 'public.' || f, 'select') or has_table_privilege('authenticated', 'public.' || f, 'select')
       or has_table_privilege('authenticated', 'public.' || f, 'insert') then raise exception '%: brauzer roliga ochiq', f; end if;
  end loop;
  -- 2) Funksiyalar faqat service_role ga ochiq.
  foreach f in array array['public._t2_korrektirovka_barg_v1(bigint)', 'public._t2_korrektirovka_hisob_v1(bigint)', 'public._t2_korrektirovka_qamrov_v1(bigint)', 'public._t2_korrektirovka_hajm_xato_v1(bigint)',
      'public._t2_korrektirovka_hujjat_v1(bigint,bigint,bigint)', 'public._t2_shartnoma_qismlar_v1(bigint,bigint)',
      'public._t2_akt_qator_yuk_v1(bigint,bigint[])', 'public.t2_korrektirovka_nomzod_v1(bigint,bigint,bigint)', 'public.t2_korrektirovka_ol_v1(bigint,bigint,bigint,bigint)',
      'public.t2_korrektirovka_yoz_v1(bigint,bigint,bigint,bigint,text,jsonb,integer,uuid)', 'public.t2_f2_ogoh_v1(bigint,bigint,bigint,bigint,jsonb)'] loop
    if to_regprocedure(f) is null then raise exception '% yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception '%: brauzer roliga ochiq', f; end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception '%: service_role chaqira olmaydi', f; end if;
  end loop;
  -- 3) O'qish funksiyalari STABLE (shlyuz ularni GET bilan chaqiradi).
  select string_agg(p.proname, ', ') into v from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('t2_korrektirovka_nomzod_v1', 't2_korrektirovka_ol_v1', 't2_f2_ogoh_v1') and p.provolatile <> 's';
  if v is not null then raise exception 'STABLE emas: %', v; end if;
  -- 4) Versiya qo'riqchisi bu funksiyalarni sababli deb biladi.
  select string_agg(a.nom, ', ' order by a.nom) into v from public.t2_versiya_xabardorlik_audit_v1() a where a.nom ~ 'korrektirovka' or a.nom in ('t2_f2_ogoh_v1', '_t2_akt_qator_yuk_v1', '_t2_shartnoma_qismlar_v1');
  if v is not null then raise exception 'versiya qo''riqchisi: %', v; end if;
  -- 5) Kelishilgan paketda kelishuv ma'lumoti bor; ДС faqat shu kompaniyaniki.
  if exists (select 1 from public.t2_korrektirovka k join public.t2_shartnoma_ds d on d.id = k.ds_id where d.kompaniya_id <> k.kompaniya_id) then raise exception 'begona kompaniya kelishuvi bog''langan'; end if;
end $a$;
