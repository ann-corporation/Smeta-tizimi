-- Acceptance: yamoqlar bor, yordamchilar tashqi rollarga yopiq, mavjud kalitlar joyida. Faqat o'qish.
do $a$
declare f text; v jsonb;
begin
  foreach f in array array['t2_rahbar_panel_v1', 't2_pul_qotgan_v1'] loop
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosrc like '%rahbar_halol_raqam_v1%') <> 1 then
      raise exception 'ACCEPTANCE: % yamog''i yo''q', f; end if;
  end loop;
  foreach f in array array['public._t2_rentabellik_toliqlik_v1(bigint,bigint[],date,date,jsonb)', 'public._t2_pul_qotgan_oldindan_v1(bigint,bigint[],jsonb)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ACCEPTANCE: % tashqariga ochiq', f; end if;
  end loop;
  v := public._t2_rentabellik_toliqlik_v1(-1, '{}'::bigint[], null, null, null);
  if v is distinct from '{"toliq": true, "yetishmaydi": [], "narxsiz_kirim_soni": 0, "material_yozilmagan": 0}'::jsonb then raise exception 'ACCEPTANCE: bo''sh qamrov %', v; end if;
  v := public._t2_pul_qotgan_oldindan_v1(-1, '{}'::bigint[], '{"qatorlar": []}'::jsonb);
  if v is distinct from '{"soni": 0, "ustamali": 0, "qqs_bilan": 0, "nomalum_soni": 0}'::jsonb then raise exception 'ACCEPTANCE: bo''sh svod %', v; end if;
end $a$;
