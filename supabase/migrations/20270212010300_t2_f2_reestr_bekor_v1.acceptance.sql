-- Qabul 20270212010300. Faqat tuzilma va huquq tekshiriladi (ma'lumot yozilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare v_oid oid; f text; d text;
begin
  foreach f in array array['public.t2_f2_reestr_bekor_v1(bigint,bigint,bigint,integer,text,uuid)', 'public.t2_f2_reestr_bekor_korish_v1(bigint,bigint,bigint)',
                           'public._t2_f2_reestr_yopish_qoida_v1(bigint)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'REESTR_BEKOR: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'REESTR_BEKOR: anon/authenticated ochiq %', f;
    end if;
  end loop;
  d := pg_get_functiondef('public.t2_f2_reestr_bekor_v1(bigint,bigint,bigint,integer,text,uuid)'::regprocedure);
  if d !~ 'financial\.write' or d !~ 't2_onboarding_command_log' or d !~ 't2_audit_log' then raise exception 'REESTR_BEKOR: ruxsat/idempotentlik/audit yo''q'; end if;
  if d ~* 'set\s+(qqssiz|qqs|qqs_bilan|akt_id|kim)\s*=' then raise exception 'REESTR_BEKOR: summa/akt/kim o''zgartirilmasligi kerak'; end if;
end $$;
rollback;
