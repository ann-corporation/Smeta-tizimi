-- ROLLBACK: 20270204001200_t2_bux_analitika_mat_sverka_v1. Funksiyalar olib tashlanadi, _t2_bux_sync yadro_v2 holatiga, _t2_bux_kerak_v3 P4 holatiga qaytadi.
-- DIQQAT: kat/material/qator_id ustunlaridagi ma'lumot YO'QOLADI (provodka summalari, Dt/Kt, sana qoladi). Avval kerak bo'lsa nusxa oling.
begin;

drop function if exists public.t2_bux_mat_sverka_v1(bigint, bigint, bigint, date, date, text, integer);
drop function if exists public.t2_bux_mat_manba_v1(bigint, bigint, text, uuid);
drop function if exists public._t2_bux_mat_farq(numeric, numeric, integer, boolean);
drop function if exists public._t2_bux_kerak_v3(bigint);
alter function public._t2_bux_kerak_v3_s1asos(bigint) rename to _t2_bux_kerak_v3;
drop function if exists public._t2_bux_mat_kalit(text);
drop function if exists public._t2_sklad_summa_v1(numeric, numeric);

create or replace function public._t2_bux_sync(p_kompaniya_id bigint, p_actor_id bigint, p_turlar text[], p_kerak jsonb, p_dry boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_yangi integer; v_storno integer; v_yopiq integer; v_otk integer; v_oylar text[]; v_blok boolean;
begin
  v_blok := coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true);
  with d0 as (
    select * from jsonb_to_recordset(coalesce(p_kerak, '[]'::jsonb))
      as x(manba_tur text, manba_id bigint, qism text, sana date, dt_kod text, kt_kod text, summa numeric, kontragent_id bigint, shartnoma_id bigint, obyekt_id bigint)
  ), d as (
    select manba_tur, manba_id, qism, sana, dt_kod, kt_kod, coalesce(kontragent_id, 0) as k0, coalesce(shartnoma_id, 0) as s0, coalesce(obyekt_id, 0) as o0, sum(summa) as summa
      from d0 group by 1, 2, 3, 4, 5, 6, 7, 8, 9
  ), c as (
    select manba_tur, manba_id, qism, sana, dt_kod, kt_kod, coalesce(kontragent_id, 0) as k0, coalesce(shartnoma_id, 0) as s0, coalesce(obyekt_id, 0) as o0, sum(summa) as summa
      from public.t2_bux_provodka where kompaniya_id = p_kompaniya_id and manba_tur = any (p_turlar) group by 1, 2, 3, 4, 5, 6, 7, 8, 9
  ), delta0 as (
    select coalesce(d.manba_tur, c.manba_tur) as manba_tur, coalesce(d.manba_id, c.manba_id) as manba_id, coalesce(d.qism, c.qism) as qism,
           coalesce(d.sana, c.sana) as sana, coalesce(d.dt_kod, c.dt_kod) as dt_kod, coalesce(d.kt_kod, c.kt_kod) as kt_kod,
           nullif(coalesce(d.k0, c.k0), 0) as kontragent_id, nullif(coalesce(d.s0, c.s0), 0) as shartnoma_id, nullif(coalesce(d.o0, c.o0), 0) as obyekt_id,
           coalesce(d.summa, 0) - coalesce(c.summa, 0) as farq
      from d full join c on d.manba_tur = c.manba_tur and d.manba_id = c.manba_id and d.qism = c.qism and d.sana = c.sana
                        and d.dt_kod = c.dt_kod and d.kt_kod = c.kt_kod and d.k0 = c.k0 and d.s0 = c.s0 and d.o0 = c.o0
     where coalesce(d.summa, 0) <> coalesce(c.summa, 0)
  ), delta as (
    select x.*, exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', x.sana)::date) as yopiq
      from delta0 x
  ), ins as (
    insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, aktor_id)
    select p_kompaniya_id, sana, dt_kod, kt_kod, farq, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, 'avto', p_actor_id
      from delta where not p_dry and not (v_blok and yopiq)
    returning 1
  )
  select count(*) filter (where farq > 0 and not (v_blok and yopiq)), count(*) filter (where farq < 0 and not (v_blok and yopiq)),
         count(*) filter (where yopiq and not v_blok), count(*) filter (where yopiq and v_blok),
         coalesce(array_agg(distinct to_char(date_trunc('month', delta.sana), 'YYYY-MM')), array[]::text[])
    into v_yangi, v_storno, v_yopiq, v_otk, v_oylar
    from delta;
  return jsonb_build_object('yangi', v_yangi, 'storno', v_storno, 'yopiq_davr_ogohlantirish', v_yopiq, 'yopiq_davr_otkazildi', v_otk, 'oylar', to_jsonb(v_oylar));
end $$;

drop index if exists public.t2_bux_provodka_obyekt_kat_idx;
alter table public.t2_bux_provodka drop constraint if exists t2_bux_provodka_kat_chk;
alter table public.t2_bux_provodka drop column if exists qator_id;
alter table public.t2_bux_provodka drop column if exists material;
alter table public.t2_bux_provodka drop column if exists kat;
alter table public.t2_bux_sozlama drop constraint if exists t2_bux_sozlama_mat_manba_a_chk;
alter table public.t2_bux_sozlama drop column if exists mat_manba_a;

commit;
