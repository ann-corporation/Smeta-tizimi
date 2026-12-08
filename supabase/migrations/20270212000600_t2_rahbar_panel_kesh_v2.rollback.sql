-- Orqaga qaytarish: RAHBAR-PANEL-KESH-20261208. Eski o'qish funksiyasi (TTL 3 kun) tiklanadi, patchlar olib tashlanadi, yangi funksiyalar drop.
do $r$
declare v text;
begin
  select pg_get_functiondef('public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure) into v;
  if position(' ''kesh'', public._t2_kesh_panel_holat_v1(v_ob),' in v) > 0 then
    execute replace(v, ' ''kesh'', public._t2_kesh_panel_holat_v1(v_ob),', '');
  end if;
  select pg_get_functiondef('snapshot.qaytar(bigint,text,text)'::regprocedure) into v;
  if position('snapshot_qaytar' in v) > 0 then
    execute regexp_replace(v, E'\\n  perform public\\._t2_kesh_belgila_v1\\(\\n    array_cat\\(array\\[v_s\\.obyekt_id\\][^;]*;', '');
  end if;
end $r$;

create or replace function public._t2_summa_paket_kesh_v1(p_obyekt_ids bigint[], p_olchov text, p_dan date default null, p_gacha date default null)
 returns table(obyekt_id bigint, paket jsonb)
 language plpgsql stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_rejim text; v_kalit text; r record; v_toza bigint[] := '{}'; v_qolgan bigint[];
begin
  if p_olchov in ('smeta', 'smeta_joriy', 'fakt', 'f2', 'f2_qoralama') and p_dan is null and p_gacha is null then
    v_rejim := 'jami';
  elsif p_olchov = 'f2' and p_dan is not null and p_gacha is not null
        and p_dan = date_trunc('month', p_dan)::date
        and p_gacha >= p_dan and p_gacha <= (date_trunc('month', p_dan) + interval '1 month')::date - 1
        and not exists (
              select 1 from public.t2_akt a
               where a.obyekt_id = any(p_obyekt_ids) and a.tur = 'f2' and a.holat = 'tasdiqlangan'
                 and a.oy > p_gacha and a.oy <= (date_trunc('month', p_dan) + interval '1 month')::date - 1) then
    v_rejim := 'oy';
    v_kalit := to_char(p_dan, 'YYYY-MM');
  else
    return query select * from public._t2_summa_paket_v1(p_obyekt_ids, p_olchov, null, p_dan, p_gacha);
    return;
  end if;
  for r in
    select k.obyekt_id as oid,
           case when v_rejim = 'oy' then k.f2_oy->v_kalit
                else case p_olchov when 'smeta' then k.smeta when 'smeta_joriy' then k.smeta_joriy when 'fakt' then k.fakt when 'f2' then k.f2 else k.f2_qoralama end
           end as p
      from public.t2_obyekt_kesh k
     where k.obyekt_id = any(p_obyekt_ids)
       and k.hisoblandi > now() - interval '3 days'
       and not exists (select 1 from public.t2_obyekt_kesh_iflos i where i.obyekt_id = k.obyekt_id)
  loop
    if r.p is not null and jsonb_typeof(r.p) = 'object' then
      obyekt_id := r.oid; paket := r.p; return next;
      v_toza := v_toza || r.oid;
    end if;
  end loop;
  v_qolgan := array(select x from unnest(p_obyekt_ids) x where x <> all (v_toza));
  if cardinality(v_qolgan) > 0 then
    return query select * from public._t2_summa_paket_v1(v_qolgan, p_olchov, null, p_dan, p_gacha);
  end if;
end $function$;

drop function if exists public.t2_kesh_farq_v1(bigint, bigint, bigint[]);
drop function if exists public.t2_kesh_eskirgan_yangila_v1(integer, integer, integer);
drop function if exists public._t2_kesh_panel_holat_v1(bigint[]);
