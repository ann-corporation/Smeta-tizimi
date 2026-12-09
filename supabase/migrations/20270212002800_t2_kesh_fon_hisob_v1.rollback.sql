-- KESH FON HISOB qaytarish: nakopitelniy o'rami eski (faqat inline) ko'rinishga qaytadi; navbat, ishchi va cron olib tashlanadi.
do $c$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 't2_hisob_kesh_fon') then perform cron.unschedule('t2_hisob_kesh_fon'); end if; end $c$;

create or replace function public.t2_kesh_nakopitelniy_v1(p_obyekt_id bigint, p_actor_id bigint, p_davr date default null::date, p_limit integer default 500, p_faqat_faol boolean default true, p_offset integer default 0)
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_komp bigint; v_kalit text; v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  select kompaniya_id into v_komp from public.t2_obyekt where id = p_obyekt_id;
  if v_komp is null then return public.t2_nakopitelniy_v2(p_obyekt_id, p_actor_id, p_davr, p_limit, p_faqat_faol, p_offset); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  v_kalit := format('d=%s|l=%s|f=%s|o=%s', coalesce(p_davr::text, ''), coalesce(p_limit::text, ''), coalesce(p_faqat_faol::text, ''), coalesce(p_offset::text, ''));
  v_ver := public._t2_hisob_versiya_v1(v_komp, p_obyekt_id, public._t2_hisob_kod_v1(), 'oy');
  v_r := public._t2_kesh_ol('nakopitelniy', p_obyekt_id, v_kalit, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_nakopitelniy_v2(p_obyekt_id, p_actor_id, p_davr, p_limit, p_faqat_faol, p_offset);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('nakopitelniy', v_komp, p_obyekt_id, v_kalit, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $function$;

drop function if exists public.t2_kesh_fon_ishchi_v1(integer, integer, interval);
drop function if exists public.t2_kesh_navbatga_v1(bigint, bigint, jsonb, boolean);
drop function if exists public._t2_hisob_navbatga_v1(text, bigint, bigint, text, bigint, jsonb, boolean);
drop function if exists public._t2_kesh_ms_v1(text, bigint, text);
drop table if exists public.t2_hisob_navbat;
