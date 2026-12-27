-- Rollback 20270301230000: PT409 -> 40001.
-- DIQQAT: bu PostgREST 14 dagi cheksiz qayta urinishni QAYTA YOQADI. Faqat PostgREST yangilangandan keyin yoki
-- majburiy zaruratda qo'llang.
begin;

create or replace function pg_temp.pt409_qaytar(p_fn text, p_soni integer) returns void language plpgsql as $y$
declare
  f regprocedure := to_regprocedure(p_fn);
  d text; n integer;
  re constant text := 'errcode\s*=\s*''PT409''';
begin
  if f is null then return; end if;
  d := pg_get_functiondef(f);
  select count(*) into n from regexp_matches(d, re, 'gi');
  if n = 0 then return; end if;
  if n <> p_soni then raise exception 'PT409_QAYTAR_DRIFT: % - % ta kutilgan, % ta topildi', p_fn, p_soni, n; end if;
  execute regexp_replace(d, re, 'errcode = ''40001''', 'gi');
end $y$;

select pg_temp.pt409_qaytar('public.t2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric)', 1);
select pg_temp.pt409_qaytar('public.t2_mindmap_command_ol(bigint,uuid)', 1);
select pg_temp.pt409_qaytar('public.t2_mindmap_command_boshlash(bigint,uuid,text,bigint,jsonb)', 1);
select pg_temp.pt409_qaytar('public.t2_mindmap_command_yakunla(bigint,uuid,jsonb)', 1);
select pg_temp.pt409_qaytar('public.t2_mindmap_bog_v2_legacy_contract(bigint,bigint,text,bigint,bigint,text,integer,uuid,text)', 4);
select pg_temp.pt409_qaytar('public.t2_mindmap_bog_ochir_v2_legacy_contract(bigint,bigint,text,bigint,bigint,text,integer,uuid,text)', 3);
select pg_temp.pt409_qaytar('public.t2_mindmap_tugun_ochir_v2(bigint,bigint,text,bigint,integer,uuid,text)', 1);
select pg_temp.pt409_qaytar('public.t2_resurs_command_boshlash(bigint,uuid,text,bigint,jsonb)', 1);
select pg_temp.pt409_qaytar('public.t2_resurs_command_yakunla(bigint,uuid,jsonb)', 1);
select pg_temp.pt409_qaytar('public.t2_resurs_yangila_v2(bigint,bigint,text,bigint,jsonb,integer,uuid,text)', 1);
select pg_temp.pt409_qaytar('public.t2_resurs_bekor_v2(bigint,bigint,text,bigint,integer,uuid,text)', 1);
select pg_temp.pt409_qaytar('public.t2_loyiha_qatnashchi_biriktir_v2(bigint,bigint,bigint,bigint,bigint,text,integer,uuid,text,text)', 2);
select pg_temp.pt409_qaytar('public.t2_loyiha_qatnashchi_ochir_v2(bigint,bigint,bigint,integer,uuid,text)', 2);
select pg_temp.pt409_qaytar('public.t2_addrepl_execute_v1(jsonb)', 1);

notify pgrst, 'reload schema';
commit;
