-- 20270212014400_t2_f2_qaror_v1 — ROLLBACK.
-- Har yamalgan funksiyadan «f2_qaror_20270212014400 BOSH» ... «OXIR» bloklari olib tashlanadi va tana md5 si yamoqdan oldingi
-- asosga (t2_akt_yarat_v2 — 20270212013900 tanasi; t2_f2_qoralama_yangila_v1 — prod 22.12) teng ekani tekshiriladi — aynan avvalgi tana tiklanadi; teng bo'lmasa EXCEPTION.
-- So'ng yordamchilar o'chiriladi. ACL/ega/SECURITY/search_path/izoh saqlanishi tekshiriladi. Ma'lumotga tegmaydi.
-- Tartib: agar 20270212013900 ham orqaga qaytarilsa — avval SHU rollback (u yamalgan tanani tanimaydi).

begin;

create temp table _f2q_acl on commit drop as
  select p.oid, p.proacl::text as acl, p.proowner, p.prosecdef, p.proconfig::text as cfg, obj_description(p.oid, 'pg_proc') as izoh
    from pg_proc p
   where p.oid in (to_regprocedure('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)'),
                   to_regprocedure('public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text)'));

do $qaytar$
declare r record; d text; d2 text; h text;
begin
  for r in select * from (values
    ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)', 2,
     array['c74359b92bf37a2d80b04148f4517a34']),
    ('public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text)', 1,
     array['6d080e6bb4c76cc26ddf19baf73ddfe5'])) t(sig, bloklar, asos)
  loop
    if to_regprocedure(r.sig) is null then raise exception 'F2_QAROR_ROLLBACK: % bazada yo''q', r.sig; end if;
    d := pg_get_functiondef(to_regprocedure(r.sig));
    if (length(d) - length(replace(d, 'f2_qaror_20270212014400 BOSH', ''))) / length('f2_qaror_20270212014400 BOSH') <> r.bloklar then
      raise exception 'F2_QAROR_ROLLBACK: % da % ta blok kutilgan', r.sig, r.bloklar;
    end if;
    d2 := regexp_replace(d, '  -- f2_qaror_20270212014400 BOSH.*?  -- f2_qaror_20270212014400 OXIR\n', '', 'g');
    if position('f2_qaror_20270212014400' in d2) > 0 then raise exception 'F2_QAROR_ROLLBACK: % blok to''liq olinmadi', r.sig; end if;
    h := md5(regexp_replace(substring(d2 from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g'));
    if not (h = any (r.asos)) then
      raise exception 'F2_QAROR_ROLLBACK: % blokdan keyingi tana asosga teng emas (md5 %) — qo''lda tekshiring', r.sig, h;
    end if;
    execute d2;
  end loop;
end $qaytar$;

do $tekshir$
declare v_n int;
begin
  select count(*) into v_n from _f2q_acl o join pg_proc p on p.oid = o.oid
   where p.proacl::text is distinct from o.acl or p.proowner <> o.proowner or p.prosecdef <> o.prosecdef
      or p.proconfig::text is distinct from o.cfg or obj_description(p.oid, 'pg_proc') is distinct from o.izoh;
  if v_n > 0 or (select count(*) from _f2q_acl) <> 2 then
    raise exception 'F2_QAROR_ROLLBACK: ACL/ega/SECURITY/search_path/izoh o''zgardi (% ta)', v_n;
  end if;
end $tekshir$;

drop function if exists public._t2_f2_manfiy_ortiq_v1(jsonb, bigint);
drop function if exists public._t2_f2_oy_hujjat_bor_v1(bigint, date, uuid);
drop function if exists public._t2_f2_tuzatish_hujjatmi_v1(jsonb);

commit;
