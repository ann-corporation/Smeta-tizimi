-- 20270301230000_t2_ziddiyat_pt409_v1 — versiya/optimistik qulf ziddiyati endi 40001 EMAS, PT409 (HTTP 409).
--
-- Sabab (production, 2026-12-27): PostgREST 14 tranzaksiya qatlami SQLSTATE 40001 (serialization_failure) ni
-- cheksiz va pauzasiz qayta bajaradi. «version conflict: expected 1, actual 4» bitta so'rovi bitta sessiyada
-- soatlab aylandi (30 daqiqada 1 761 marta). Biznes ziddiyati hech qachon qayta urinib tuzalmaydi.
--
-- Usul: funksiya tanasi repo matnidan QAYTA YOZILMAYDI - public sxemadagi 40001 ko'taradigan HAR funksiyaning
-- joriy (production) ta'rifi pg_get_functiondef bilan olinadi va faqat `errcode='40001'` -> `errcode = 'PT409'`
-- almashtiriladi. Xabar matni o'zgarmaydi; 40001 yo'q funksiyaga tegilmaydi (production repodan farq qilishi mumkin).
-- Fail-closed: langar noaniq bo'lsa (40001/serialization_failure boshqa shaklda qolsa) - hammasi bekor bo'ladi.
-- Idempotent: qayta qo'llansa hech narsa o'zgarmaydi. Grantlar saqlanadi (create or replace).
begin;

do $do$
declare
  f record; qolgan text;
  re constant text := 'errcode\s*=\s*''40001''';
begin
  if to_regprocedure('public.t2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric)') is null then
    raise exception 'PT409_YAMA_DRIFT: t2_procurement_request_transition topilmadi';
  end if;
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind in ('f', 'p') and p.prosrc ~* re
     order by p.oid
  loop
    raise notice 'PT409_YAMA: %', f.oid::regprocedure;
    execute regexp_replace(pg_get_functiondef(f.oid), re, 'errcode = ''PT409''', 'gi');
  end loop;

  -- Nol qoldiq: boshqa shakldagi 40001 (raise sqlstate, when serialization_failure, ...) qo'lda ko'riladi.
  select string_agg(p.oid::regprocedure::text, ', ') into qolgan
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~* '40001|serialization_failure';
  if qolgan is not null then
    raise exception 'PT409_YAMA_NOANIQ: 40001 hali bor: %', qolgan;
  end if;
end $do$;

notify pgrst, 'reload schema';
commit;
