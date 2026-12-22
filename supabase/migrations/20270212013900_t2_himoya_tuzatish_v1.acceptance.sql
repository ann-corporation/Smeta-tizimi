-- Qabul 20270212013900_t2_himoya_tuzatish_v1. Faqat tuzilma, huquq, tana va ma'lumot YOZMAYDIGAN rad yo'llari tekshiriladi. Oxirida ROLLBACK.
begin;
do $$
declare r record; v_h text; v_oid oid; d text; j jsonb;
begin
  for r in select * from (values
      ('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)', '75cef3f6af14e9a4ab200a2a86540a0e', false, false),
      ('public.t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)',              '9dc889403a3f99db4aaf8eef2f6a3493', true, true),
      ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)',                  'c74359b92bf37a2d80b04148f4517a34', true, true),
      ('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)',              'c58be09c3fc257377f96f70c15e03ad5', true, true)) t(sig, md5, definer, yopiq)
  loop
    v_oid := to_regprocedure(r.sig);
    if v_oid is null then raise exception 'HIMOYA_QABUL: funksiya yo''q %', r.sig; end if;
    select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h from pg_proc p where p.oid = v_oid;
    if v_h is distinct from r.md5 then raise exception 'HIMOYA_QABUL: % tanasi kutilgan emas (%)', r.sig, v_h; end if;
    if (select prosecdef from pg_proc where oid = v_oid) is distinct from r.definer then raise exception 'HIMOYA_QABUL: % SECURITY o''zgargan', r.sig; end if;
    if not exists (select 1 from pg_proc where oid = v_oid and 'search_path=public, pg_temp' = any(proconfig)) then
      raise exception 'HIMOYA_QABUL: % search_path yo''q', r.sig;
    end if;
    if r.yopiq and (has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')) then
      raise exception 'HIMOYA_QABUL: anon/authenticated ochiq %', r.sig;
    end if;
    if not r.yopiq then
      raise notice 'HIMOYA_QABUL: % ACL = %', r.sig, (select proacl::text from pg_proc where oid = v_oid);
    end if;
  end loop;

  d := pg_get_functiondef('public.t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)'::regprocedure);
  if d !~ '''fakt\.write''' or d !~ 't2_sub_akt_qaror_v1' then raise exception 'HIMOYA_QABUL: t2_fakt_yoz_v2 fakt.write yo''q'; end if;
  d := pg_get_functiondef('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)'::regprocedure);
  if d !~ '''f2\.prepare''' then raise exception 'HIMOYA_QABUL: t2_akt_yarat_v2 f2.prepare yo''q'; end if;
  if position('pg_advisory_xact_lock' in d) > position('_t2_f2_qator_kesish_v1' in d) then
    raise exception 'HIMOYA_QABUL: takror qidiruvi kesishdan keyin';
  end if;

  -- Yozmaydigan rad yo'llari (mavjud bo'lmagan id lar).
  j := public.t2_tolov_yoz(-1, -5, 'tolov');
  if j->>'code' is distinct from 'SUMMA_MANFIY' then raise exception 'HIMOYA_QABUL: manfiy to''lov rad etilmadi: %', j; end if;
  j := public.t2_tolov_yoz(-1, 5, 'tolov');
  if j->>'sabab' is distinct from 'shartnoma' then raise exception 'HIMOYA_QABUL: shartnoma xatosi o''zgargan: %', j; end if;
  j := public.t2_aosr_yoz_v2(-1, -1, '{}'::jsonb);
  if j->>'code' is distinct from 'OBYEKT_BEGONA' or j->>'error' is distinct from 'Obyekt bu kompaniyaga tegishli emas' then
    raise exception 'HIMOYA_QABUL: AOSR kodi yo''q: %', j;
  end if;
  j := public.t2_akt_yarat_v2(-1, date '2026-01-01', '[]'::jsonb, -1);
  if j->>'code' is distinct from 'OBYEKT_NOT_FOUND' then raise exception 'HIMOYA_QABUL: akt_yarat_v2 javobi o''zgargan: %', j; end if;
end $$;
rollback;
