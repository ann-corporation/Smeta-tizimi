-- Qabul tekshiruvi (faqat o'qish, sintetik qator yozmaydi): yiqilsa - migratsiya to'liq qo'llanmagan.
do $$
begin
  if has_function_privilege('anon', 'public.t2_suhbat_hujjat_karta_v1(bigint,jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_suhbat_hujjat_tanla_v1(bigint,bigint,text,text,integer)', 'execute')
     or has_function_privilege('service_role', 'public._t2_suhbat_hujjat_karta_v1(bigint,text,bigint)', 'execute') then raise exception 'FUNKSIYA_OCHIQ'; end if;
  if not has_function_privilege('service_role', 'public.t2_suhbat_hujjat_karta_v1(bigint,jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_suhbat_hujjat_tanla_v1(bigint,bigint,text,text,integer)', 'execute') then raise exception 'GRANT_YOQ'; end if;
  if public.t2_suhbat_hujjat_karta_v1(null, '[{"jadval":"t2_akt","id":1}]'::jsonb) ->> 'code' is distinct from 'RUXSAT_YOQ' then raise exception 'AKTORSIZ_OCHIQ'; end if;
  if public.t2_suhbat_hujjat_tanla_v1(null, 1, 't2_akt', null, 1) ->> 'code' is distinct from 'RUXSAT_YOQ' then raise exception 'AKTORSIZ_TANLOV'; end if;
end $$;
