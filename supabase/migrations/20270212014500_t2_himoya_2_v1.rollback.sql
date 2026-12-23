-- 20270212014500_t2_himoya_2_v1 — ROLLBACK. Yamalgan to'rt funksiyadan bloklar olinadi va tana md5 si ma'lum asosga teng ekani tekshiriladi.
-- Tartib: avval SHU rollback, keyin (kerak bo'lsa) 20270212014400 va 20270212013900 rollbacklari. Ma'lumotga tegmaydi.
-- Shlyuz: v2/v3 funksiyalar yo'qolsa sb-yoz.ts o'zi v1/v2 ga qaytadi (PGRST202).
-- Huquqlar Supabase sukut holatiga qaytadi (migratsiyadan oldin shunday edi): trigger funksiyalari EXECUTE, uch jadvalda service_role yozuvi.
begin;

create temp table _himoya2_acl on commit drop as
  select p.oid, p.proacl::text as acl, p.proowner, p.prosecdef, p.proconfig::text as cfg, obj_description(p.oid, 'pg_proc') as izoh
    from pg_proc p
   where p.oid in (to_regprocedure('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)'),
                   to_regprocedure('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)'),
                   to_regprocedure('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)'),
                   to_regprocedure('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)'));

do $qaytar$
declare r record; d text; d2 text; h text; k constant text := 'himoya_2_20270212014500 BOSH';
begin
  for r in select * from (values
    ('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)', 1, array['75cef3f6af14e9a4ab200a2a86540a0e']),
    ('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)', 1, array['c58be09c3fc257377f96f70c15e03ad5']),
    ('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)', 3, array['aab0d084641a854911e0d0ca1f2bd667']),
    ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)', 1, array['c74359b92bf37a2d80b04148f4517a34', 'a92b7e24bc1d1d80a45d1dd67a8ef2fd'])) t(sig, bloklar, asos)
  loop
    if to_regprocedure(r.sig) is null then raise exception 'HIMOYA_2_ROLLBACK: % bazada yo''q', r.sig; end if;
    d := pg_get_functiondef(to_regprocedure(r.sig));
    if (length(d) - length(replace(d, k, ''))) / length(k) <> r.bloklar then
      raise exception 'HIMOYA_2_ROLLBACK: % da % ta blok kutilgan', r.sig, r.bloklar;
    end if;
    -- « *?»: birinchi kvantor ochko'z bo'lmasin - Postgres butun ifodani shunga qarab ochko'z qiladi.
    d2 := regexp_replace(d, ' *?-- himoya_2_20270212014500 BOSH.*? *?-- himoya_2_20270212014500 OXIR\n', '', 'g');
    if position('himoya_2_20270212014500' in d2) > 0 then raise exception 'HIMOYA_2_ROLLBACK: % blok to''liq olinmadi', r.sig; end if;
    h := md5(regexp_replace(substring(d2 from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g'));
    if not (h = any (r.asos)) then
      raise exception 'HIMOYA_2_ROLLBACK: % blokdan keyingi tana asosga teng emas (md5 %) — qo''lda tekshiring', r.sig, h;
    end if;
    execute d2;
  end loop;
end $qaytar$;

do $tekshir$
declare v_n int;
begin
  select count(*) into v_n from _himoya2_acl o join pg_proc p on p.oid = o.oid
   where p.proacl::text is distinct from o.acl or p.proowner <> o.proowner or p.prosecdef <> o.prosecdef
      or p.proconfig::text is distinct from o.cfg or obj_description(p.oid, 'pg_proc') is distinct from o.izoh;
  if v_n > 0 or (select count(*) from _himoya2_acl) <> 4 then
    raise exception 'HIMOYA_2_ROLLBACK: ACL/ega/SECURITY/search_path/izoh o''zgardi (% ta)', v_n;
  end if;
end $tekshir$;

drop function public.t2_tolov_yoz_v2(bigint, bigint, numeric, text, date, bigint, text, uuid, bigint, text, text);
drop function public.t2_aosr_yoz_v3(bigint, bigint, bigint, jsonb, bigint, integer, uuid, text);
drop function public._t2_f2_eski_yol_rad_v1(bigint, date, jsonb, uuid);

grant insert, update, delete, truncate on table public.t2_shartnoma_karta, public.t2_grafik_kalendar, public.t2_sorov_hujjat to service_role;
grant execute on function public.t2_ozi_royxat_shaxsiy_trg_v1() to public, anon, authenticated;
grant execute on function public.t2_shartnoma_bog_izchil_trg() to public, anon, authenticated;

commit;
