-- Qabul 20270215120000. Faqat tuzilma, huquq va rad javoblari tekshiriladi (ma'lumot yozilmaydi, hech bir kompaniya o'qilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare f text; v_oid oid; d text;
begin
  foreach f in array array['public.t2_nashr_holat_v1(text,bigint)', 'public.t2_nashr_manba_v1(bigint,text,text,bigint)', 'public._t2_nashr_manba_holat_v2(text,bigint)', 'public._t2_nashr_manba_tur_v1(text)',
      'public.t2_imzo_nazorat_v1(bigint,bigint,bigint,integer)', 'public.t2_nashr_qayta_reja_v1(bigint,bigint,bigint,integer)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'QR_KENGAYTMA: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'QR_KENGAYTMA: ochiq funksiya %', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'QR_KENGAYTMA: service_role ruxsati yo''q %', f; end if;
  end loop;
  foreach f in array array['public.t2_nashr_holat_v1(text,bigint)', 'public.t2_imzo_nazorat_v1(bigint,bigint,bigint,integer)', 'public.t2_nashr_qayta_reja_v1(bigint,bigint,bigint,integer)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if d ~* '(insert\s+into|update\s+public|delete\s+from)' then raise exception 'QR_KENGAYTMA: o''qish funksiyasi yozmasligi kerak %', f; end if;
    if d ~* '(hujjat_jami|sotuv_summa|jami_nds_bilan|baza_summa|''summa'')' then raise exception 'QR_KENGAYTMA: javobda summa bo''lmasligi kerak %', f; end if;
  end loop;
  if public._t2_nashr_manba_tur_v1('t2_foydalanuvchi') is not null or public._t2_nashr_manba_holat_v2('t2_foydalanuvchi', 1) is not null then raise exception 'QR_KENGAYTMA: begona jadval manba bo''lmasligi kerak'; end if;
  if public._t2_nashr_manba_tur_v1('hr_qabul')->>'ruxsat' is distinct from 'hr.read' then raise exception 'QR_KENGAYTMA: kadr hujjati hr.read talab qiladi'; end if;
  if public.t2_nashr_holat_v1(repeat('-', 22), null)->>'code' is distinct from 'TOPILMADI' or public.t2_imzo_nazorat_v1(null, 1)->>'code' is distinct from 'RUXSAT_YOQ'
     or public.t2_nashr_qayta_reja_v1(null, 1)->>'code' is distinct from 'RUXSAT_YOQ' then raise exception 'QR_KENGAYTMA: rad javobi noto''g''ri'; end if;
end $$;
rollback;
