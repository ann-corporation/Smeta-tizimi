-- BUXGALTERIYA S10 (hisobot qismi): Forma № 1 (balans) / Forma № 2 (moliyaviy natijalar) shakl tahriri ekrani uchun t2_bux_hisobot_v1 qator javobiga
-- ADDITIV maydonlar: tartib, jami_kodlar, ishora. Summa/qatorlar/xaritalanmagan/tekshiruv hisobi O'ZGARMAGAN (pglite: OLD-vs-NEW ekvivalentlik).
-- Qurilish F-2/F-3 bilan aloqasi yo'q. Jadval/ustun yo'q. Prodga qo'llanmagan.
create or replace function public.t2_bux_hisobot_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null, p_forma text default 'balans')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_forma text := coalesce(p_forma, 'balans'); v_dan date := coalesce(p_dan, date '1900-01-01'); v_gacha date := coalesce(p_gacha, current_date);
        v_oz boolean; v_net jsonb; v_val jsonb := '{}'::jsonb; v_q jsonb := '[]'::jsonb; v_x numeric; r record; v_xar text[]; v_map text[] := array[]::text[]; v_tek numeric;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if v_forma not in ('balans', 'foyda_zarar') then return jsonb_build_object('ok', false, 'code', 'FORMA_NOTOGRI'); end if;
  v_oz := exists (select 1 from public.t2_bux_hisobot_qator q where q.kompaniya_id = p_kompaniya_id and q.forma = v_forma);
  select coalesce(jsonb_object_agg(z.kod, z.net), '{}'::jsonb) into v_net from (
    select a.kod, sum(a.d) as net from (
      select pr.dt_kod as kod, pr.summa as d from public.t2_bux_provodka pr
       where pr.kompaniya_id = p_kompaniya_id and pr.sana <= v_gacha and (v_forma = 'balans' or pr.sana >= v_dan)
      union all
      select pr.kt_kod, -pr.summa from public.t2_bux_provodka pr
       where pr.kompaniya_id = p_kompaniya_id and pr.sana <= v_gacha and (v_forma = 'balans' or pr.sana >= v_dan)
    ) a group by a.kod) z;
  for r in select * from public.t2_bux_hisobot_qator q
            where q.forma = v_forma and ((v_oz and q.kompaniya_id = p_kompaniya_id) or (not v_oz and q.kompaniya_id is null)) order by q.tartib loop
    if r.tur = 'hisob' then
      v_x := r.ishora * coalesce((select sum((v_net ->> h)::numeric) from unnest(r.hisoblar) h), 0);
      v_map := v_map || r.hisoblar;
    else
      v_x := coalesce((select sum((v_val ->> c)::numeric) from unnest(r.jami_kodlar) c), 0);
    end if;
    v_val := v_val || jsonb_build_object(r.kod, v_x);
    v_q := v_q || jsonb_build_array(jsonb_build_object('kod', r.kod, 'nom_uz', r.nom_uz, 'nom_ru', r.nom_ru, 'tur', r.tur, 'hisoblar', to_jsonb(r.hisoblar),
                                    'summa', v_x, 'tekshirilsin', r.tekshirilsin,
                                    'tartib', r.tartib, 'jami_kodlar', to_jsonb(r.jami_kodlar), 'ishora', r.ishora));
  end loop;
  select coalesce(array_agg(e.key order by e.key), array[]::text[]) into v_xar from jsonb_each_text(v_net) e where e.value::numeric <> 0 and not (e.key = any (v_map));
  if v_forma = 'balans' and v_val ? 'A_JAMI' and v_val ? 'P_JAMI' then v_tek := (v_val ->> 'A_JAMI')::numeric - (v_val ->> 'P_JAMI')::numeric; end if;
  return jsonb_build_object('ok', true, 'manba', 'jurnal', 'forma', v_forma, 'dan', case when v_forma = 'balans' then null else v_dan end, 'gacha', v_gacha,
    'oz_xarita', v_oz, 'qatorlar', v_q, 'xaritalanmagan', to_jsonb(v_xar), 'tekshiruv', v_tek);
end $$;

revoke all on function public.t2_bux_hisobot_v1(bigint, bigint, date, date, text) from public, anon, authenticated;
grant execute on function public.t2_bux_hisobot_v1(bigint, bigint, date, date, text) to service_role;
