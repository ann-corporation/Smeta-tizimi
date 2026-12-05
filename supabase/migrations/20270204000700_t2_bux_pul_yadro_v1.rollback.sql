-- ROLLBACK: 20270204000700_t2_bux_pul_yadro_v1. _t2_bux_kerak_v3 avvalgi (round bilan) tanasiga qaytadi, yadro o'chiriladi.
-- Raqamlar o'zgarmaydi (ikkala shakl bir xil yaxlitlaydi). Yadroni ishlatuvchi keyingi migratsiyalar avval qaytarilishi shart.
begin;

create or replace function public._t2_bux_kerak_v3(p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_asos jsonb; v_ish jsonb := '[]'::jsonb; v_h_dt text; v_h_kt text; v_n_dt text; v_n_kt text; v_i_dt text; v_i_kt text; v_e_dt text; v_e_kt text; v_foiz numeric;
begin
  v_asos := public._t2_bux_kerak_v3_asos(p_kompaniya_id);
  select m.dt_kod, m.kt_kod into v_h_dt, v_h_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'ish_haqi.hisoblash' and m.dt_kod is not null and m.kt_kod is not null;
  if v_h_dt is null then return v_asos; end if;
  select m.dt_kod, m.kt_kod into v_n_dt, v_n_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'ish_haqi.ndfl' and m.dt_kod is not null and m.kt_kod is not null;
  select m.dt_kod, m.kt_kod into v_i_dt, v_i_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'ish_haqi.inps' and m.dt_kod is not null and m.kt_kod is not null;
  select m.dt_kod, m.kt_kod into v_e_dt, v_e_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'ish_haqi.ish_beruvchi' and m.dt_kod is not null and m.kt_kod is not null;
  select m.qiymat into v_foiz from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'param.ish_beruvchi_foiz';
  select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb) into v_ish from (
    -- hisoblash: taqsimlangan ulushlar obyektga, qolgani (yoki taqsim yo'q bo'lsa hammasi) obyektsiz
    select 'ish_haqi'::text as manba_tur, y.id as manba_id, 'asosiy'::text as qism, (y.oy + interval '1 month' - interval '1 day')::date as sana, v_h_dt as dt_kod, v_h_kt as kt_kod,
           round(y.hisoblangan * s.ulush / 100, 2) as summa, null::bigint as kontragent_id, null::bigint as shartnoma_id, s.obyekt_id
      from public.t2_hr_oylik y join public.t2_bux_ish_haqi_taqsim s on s.kompaniya_id = y.kompaniya_id and s.kadr_id = y.kadr_id
     where y.kompaniya_id = p_kompaniya_id and y.holat = 'tasdiqlangan' and y.hisoblangan is not null and y.hisoblangan <> 0 and round(y.hisoblangan * s.ulush / 100, 2) <> 0
    union all
    select 'ish_haqi', y.id, 'asosiy', (y.oy + interval '1 month' - interval '1 day')::date, v_h_dt, v_h_kt,
           y.hisoblangan - coalesce((select sum(round(y.hisoblangan * s.ulush / 100, 2)) from public.t2_bux_ish_haqi_taqsim s where s.kompaniya_id = y.kompaniya_id and s.kadr_id = y.kadr_id), 0), null, null, null
      from public.t2_hr_oylik y
     where y.kompaniya_id = p_kompaniya_id and y.holat = 'tasdiqlangan' and y.hisoblangan is not null and y.hisoblangan <> 0
       and y.hisoblangan - coalesce((select sum(round(y.hisoblangan * s.ulush / 100, 2)) from public.t2_bux_ish_haqi_taqsim s where s.kompaniya_id = y.kompaniya_id and s.kadr_id = y.kadr_id), 0) <> 0
    union all
    select 'ish_haqi', y.id, 'asosiy', (y.oy + interval '1 month' - interval '1 day')::date, v_n_dt, v_n_kt, y.ndfl, null, null, null
      from public.t2_hr_oylik y where v_n_dt is not null and y.kompaniya_id = p_kompaniya_id and y.holat = 'tasdiqlangan' and y.ndfl is not null and y.ndfl <> 0
    union all
    select 'ish_haqi', y.id, 'asosiy', (y.oy + interval '1 month' - interval '1 day')::date, v_i_dt, v_i_kt, y.inps, null, null, null
      from public.t2_hr_oylik y where v_i_dt is not null and y.kompaniya_id = p_kompaniya_id and y.holat = 'tasdiqlangan' and y.inps is not null and y.inps <> 0
    union all
    select 'ish_haqi', y.id, 'asosiy', (y.oy + interval '1 month' - interval '1 day')::date, v_e_dt, v_e_kt, round(y.hisoblangan * v_foiz / 100, 2), null, null, null
      from public.t2_hr_oylik y where v_e_dt is not null and coalesce(v_foiz, 0) > 0 and y.kompaniya_id = p_kompaniya_id and y.holat = 'tasdiqlangan'
       and y.hisoblangan is not null and round(y.hisoblangan * v_foiz / 100, 2) <> 0
  ) q;
  return (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(v_asos) e where e ->> 'manba_tur' <> 'ish_haqi') || v_ish;
end $$;

revoke all on function public._t2_bux_kerak_v3(bigint) from public, anon, authenticated;
drop function if exists public._t2_bux_pul_v1(numeric, numeric, numeric);

commit;
