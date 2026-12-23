-- Qabul 20270218120000. Faqat tuzilma, huquq va rad javoblari (ma'lumot yozilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare f text; v_oid oid; d text;
begin
  foreach f in array array['public._t2_nashr_manba_holat_qolgan_v1(text,bigint)', 'public._t2_nashr_manba_holat_v2(text,bigint)', 'public._t2_nashr_manba_tur_v1(text)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'QR_QOLGAN: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'QR_QOLGAN: ochiq funksiya %', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'QR_QOLGAN: service_role ruxsati yo''q %', f; end if;
  end loop;
  d := pg_get_functiondef('public._t2_nashr_manba_holat_qolgan_v1(text,bigint)'::regprocedure);
  if d ~* '(insert\s+into|update\s+public|delete\s+from)' then raise exception 'QR_QOLGAN: o''qish funksiyasi yozmasligi kerak'; end if;
  foreach f in array array['hisobot_ostatka', 'hisobot_slichitelniy', 'bux_sverka', 'bux_sverka_tomon', 'hse_kirish', 'hse_ish_joyi', 'hr_karta', 't2_erp_taminot'] loop
    if public._t2_nashr_manba_tur_v1(f) is null then raise exception 'QR_QOLGAN: tur yo''q %', f; end if;
    if public._t2_nashr_manba_holat_v2(f, 0) is not null then raise exception 'QR_QOLGAN: 0 id manba bo''lmasligi kerak %', f; end if;
  end loop;
  if public._t2_nashr_manba_tur_v1('hr_karta')->>'ruxsat' is distinct from 'hr.read' then raise exception 'QR_QOLGAN: shaxsiy karta hr.read talab qiladi'; end if;
  if public._t2_nashr_manba_tur_v1('t2_foydalanuvchi') is not null then raise exception 'QR_QOLGAN: begona jadval manba bo''lmasligi kerak'; end if;
end $$;
rollback;
