-- Acceptance (BEGIN..ROLLBACK): yangi 8 vosita lug'atda va yorliqda; hajmga moslashish, ruxsat va vaqt mintaqasi saqlangan. Xulqi: node supabase/tests/jarvis-nazorat-lugat-pglite.mjs (sintetik).
begin;
do $acc$
declare f regprocedure := to_regprocedure('public.t2_jarvis_haftalik_taklif_v1(bigint,uuid)'); d text; n text;
begin
  if f is null then raise exception 'ACC1: funksiya yo''q'; end if;
  d := pg_get_functiondef(f);
  if strpos(d, 'tushirilgan_signallar') = 0 or strpos(d, 'TAKLIF_INVALID') = 0 then raise exception 'ACC0: hajmga moslashish yo''q'; end if;
  foreach n in array array['yuk_holat', 'pul_qotgan', 'obyekt_zarar', 'kim_kechiktiryapti', 'material_farq', 'oy_kerak', 'taminot_narx', 'imzo_nazorat', 'pto_qarz'] loop
    if (length(d) - length(replace(d, quote_literal('read.' || n), ''))) / length(quote_literal('read.' || n)) <> 2 then raise exception 'ACC2: read.% to''liq qo''shilmagan', n; end if;
  end loop;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute')
     or not has_function_privilege('service_role', f, 'execute') then raise exception 'ACC3: ruxsat noto''g''ri'; end if;
  if not exists (select 1 from pg_proc p where p.oid = f and 'TimeZone=UTC' = any(p.proconfig)) then raise exception 'ACC4: vaqt mintaqasi UTC emas'; end if;
  raise notice 'ACCEPTANCE OK 20270218130000_t2_jarvis_haftalik_nazorat_v1';
end $acc$;
rollback;
