-- HISOB KESH qaytarish: o'ramlar olib tashlanadi, eski tanalar asl nomiga qaytadi (STABLE, asl ruxsatlar), kesh jadvallari/triggerlar/cron o'chadi.
do $c$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 't2_hisob_kesh_tozala') then perform cron.unschedule('t2_hisob_kesh_tozala'); end if; end $c$;

drop function if exists public.t2_nakopitelniy_v2(bigint, bigint, date, integer, boolean, integer);
drop function if exists public.t2_object_ostatka_paket_v1(bigint, bigint, bigint[]);
drop function if exists public.t2_object_financials_v1(bigint, bigint, bigint[]);
drop function if exists public.t2_rahbar_panel_v1(bigint, bigint, date, date, bigint);
alter function public._t2_nakopitelniy_v2_hisob(bigint, bigint, date, integer, boolean, integer) rename to t2_nakopitelniy_v2;
alter function public._t2_object_ostatka_paket_v1_hisob(bigint, bigint, bigint[]) rename to t2_object_ostatka_paket_v1;
alter function public._t2_object_financials_v1_hisob(bigint, bigint, bigint[]) rename to t2_object_financials_v1;
alter function public._t2_rahbar_panel_v1_hisob(bigint, bigint, date, date, bigint) rename to t2_rahbar_panel_v1;
grant execute on function public.t2_nakopitelniy_v2(bigint, bigint, date, integer, boolean, integer), public.t2_object_ostatka_paket_v1(bigint, bigint, bigint[]),
  public.t2_object_financials_v1(bigint, bigint, bigint[]), public.t2_rahbar_panel_v1(bigint, bigint, date, date, bigint) to service_role;

create or replace FUNCTION public.t2_akt_reestr_obyekt_v1(p_obyekt_id bigint, p_actor_id bigint, p_tur text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_k bigint; v_n jsonb;
begin
  select o.kompaniya_id into v_k from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_k is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_k, p_actor_id);
  perform public.t2_require_permission_v2(v_k, p_actor_id, 'f2.read');
  v_n := coalesce(public._t2_kesh_natija_oqi_v1(p_obyekt_id, 'akt_reestr'), public._t2_akt_reestr_hisob_v1(p_obyekt_id));
  if p_tur is null then return v_n; end if;
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((select jsonb_agg(t.e order by t.n) from jsonb_array_elements(v_n->'qatorlar') with ordinality t(e, n) where t.e->>'tur' = p_tur), '[]'::jsonb));
end $function$;

create or replace FUNCTION public.t2_akt_summa_paket_v1(p_akt_id bigint, p_actor_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_obyekt bigint; v_komp bigint; v_p jsonb;
begin
  select a.obyekt_id, a.kompaniya_id into v_obyekt, v_komp from public.t2_akt a where a.id = p_akt_id and a.tur in ('f2', 'fakt');
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'f2.read');
  select x.paket into v_p from public._t2_summa_paket_v1(array[v_obyekt], 'aktlar', array[p_akt_id]) x limit 1;
  return jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'paket', v_p);
end;
$function$;

do $$
declare r record; v_op text;
begin
  for r in select * from (values ('public.t2_qator_bajarilmadi'),('public.t2_smeta_ozgarish'),('public.t2_smeta_revision'),('public.t2_erp_taminot'),('public.t2_forma3'),
      ('public.t2_tolov'),('public.t2_xarajat'),('public.t2_sklad_qoldiq'),('public.t2_shartnoma'),('public.t2_shartnoma_ds'),('public.t2_loyiha'),
      ('public.t2_f2_reestr_jami'),('public.t2_signal'),('public.t2_nakrutka')) v(tbl)
  loop
    if to_regclass(r.tbl) is null then continue; end if;
    foreach v_op in array array['INSERT','UPDATE','DELETE'] loop
      execute format('drop trigger if exists %I on %s', 't2_hisob_oqim_' || lower(v_op), r.tbl);
    end loop;
  end loop;
end $$;
drop function if exists public._t2_hisob_oqim_obyekt_tr();
drop function if exists public._t2_hisob_oqim_komp_tr();
drop function if exists public.t2_hisob_kesh_tozala_v1(integer, bigint, integer);
drop function if exists public._t2_kesh_yoz(text, bigint, bigint, text, text, jsonb, integer);
drop function if exists public._t2_kesh_ol(text, bigint, text, text);
drop function if exists public._t2_hisob_versiya_v1(bigint, bigint, text, text, text);
drop function if exists public._t2_hisob_kod_v1();
drop table if exists public.t2_hisob_kesh;
drop table if exists public.t2_hisob_oqim;
-- t2_obyekt_jurnal indekslari F0 ga tegishli: tegilmaydi.
