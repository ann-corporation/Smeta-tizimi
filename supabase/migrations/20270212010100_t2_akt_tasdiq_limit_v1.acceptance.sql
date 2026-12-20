-- Qabul 20270212010100. Faqat tuzilma, huquq va tana tekshiriladi (ma'lumot yozilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare v_oid oid; f text; d text;
begin
  foreach f in array array['public._t2_akt_tasdiqlash_yadro_v1(bigint,integer,text,uuid)', 'public._t2_akt_asl_aktlar_v1(bigint)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'AKT_TASDIQ_LIMIT: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'AKT_TASDIQ_LIMIT: anon/authenticated ochiq %', f;
    end if;
  end loop;
  d := pg_get_functiondef('public._t2_akt_tasdiqlash_yadro_v1(bigint,integer,text,uuid)'::regprocedure);
  if d !~ 'order by q\.id for no key update' then raise exception 'AKT_TASDIQ_LIMIT: qator qulfi (id tartibi) yo''q'; end if;
  if d !~ '_t2_akt_asl_aktlar_v1' then raise exception 'AKT_TASDIQ_LIMIT: tuzatish zanjiri hisobga olinmagan'; end if;
  d := pg_get_functiondef('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)'::regprocedure);
  if d !~ 'pg_advisory_xact_lock' or d !~ 'unique_violation' then raise exception 'AKT_TASDIQ_LIMIT: t2_akt_yarat takror himoyasi yo''q'; end if;
  -- mavjud tasdiqlangan aktlar o'zgarmaydi: yangi funksiya ularga yozmaydi (faqat tasdiqlanayotgan aktni o'zgartiradi)
  if (select count(*) from public.t2_akt where holat = 'tasdiqlangan' and lifecycle_approved_at > now() - interval '1 minute') > 0 then
    raise exception 'AKT_TASDIQ_LIMIT: migratsiya paytida akt tasdiqlangan';
  end if;
end $$;
rollback;
