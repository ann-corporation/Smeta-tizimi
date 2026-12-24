-- 20270220210000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare
  f constant regprocedure := 'public.t2_akt_rekvizit_yoz_v1(bigint,bigint,bigint,integer,jsonb,text,uuid)'::regprocedure;
  d text := pg_get_functiondef(f);
begin
  if position('PTO tor yo''li (20270220210000)' in d) = 0 then raise exception 't2_akt_rekvizit_yoz_v1: yamoq yo''q'; end if;
  if position('''qogoz_vsego_manba''], false)) then' in d) = 0 or position('p_actor_id, ''financial.write'');' in d) = 0 then
    raise exception 't2_akt_rekvizit_yoz_v1: qog''oz jami himoyasi yo''q'; end if;
  if d ~* '(update|insert into|delete from)\s+public\.t2_akt(_qator|_podval)?\s' then raise exception 't2_akt_rekvizit_yoz_v1: aktga yozuv paydo bo''lgan'; end if;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 't2_akt_rekvizit_yoz_v1: brauzerga ochiq'; end if;
end $a$;
