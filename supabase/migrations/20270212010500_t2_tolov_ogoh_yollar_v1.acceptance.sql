-- Qabul 20270212010500. Faqat tuzilma, huquq va tana tekshiriladi (ma'lumot yozilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare f text; d text;
begin
  foreach f in array array['public.t2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)', 'public.t2_sverka_import_v1(bigint,bigint,jsonb,uuid)',
                           'public.t2_bux_bank_qabul_v1(bigint,bigint,bigint,bigint,bigint,uuid)',
                           'public.t2_sotuv_tolov_yoz_v1(bigint,bigint,bigint,date,numeric,text,text,text,text,uuid)'] loop
    if to_regprocedure(f) is null then raise exception 'TOLOV_YOLLAR: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', to_regprocedure(f), 'execute') or has_function_privilege('authenticated', to_regprocedure(f), 'execute') then
      raise exception 'TOLOV_YOLLAR: anon/authenticated ochiq %', f;
    end if;
    d := pg_get_functiondef(to_regprocedure(f));
    if d !~* 'security definer' then raise exception 'TOLOV_YOLLAR: SECURITY DEFINER emas %', f; end if;
    if d !~ '_t2_tolov_ogoh_(v1|qur_v1)' or d !~ 'ogohlantirish' then raise exception 'TOLOV_YOLLAR: ogohlantirish chaqiruvi yo''q %', f; end if;
    -- ogohlantirish xatosi to'lovni yiqitmaydi
    if d !~* 'exception when others then v_o := null' then raise exception 'TOLOV_YOLLAR: ogohlantirish xatosi himoyalanmagan %', f; end if;
    -- rad etish kodi qo'shilmagan: ogohlantirish yozuvni o'zgartirmaydi
    if d ~ 'OVERPAY|ORTIQCHA_TOLOV|ORTIQCHA' then raise exception 'TOLOV_YOLLAR: rad kodi qo''shilgan %', f; end if;
  end loop;
  d := pg_get_functiondef('public.t2_sverka_import_v1(bigint,bigint,jsonb,uuid)'::regprocedure);
  if d !~ 'jsonb_array_length\(v_oq\) < 5' then raise exception 'TOLOV_YOLLAR: sverka yig''ma cheklovi (5 qator) yo''q'; end if;
  if d ~ 'values \(p_operation_id, p_actor_id, ''sverka_import_v1'', v_res \|\|' then raise exception 'TOLOV_YOLLAR: ogohlantirish jurnalga tushgan'; end if;
end $$;
rollback;
