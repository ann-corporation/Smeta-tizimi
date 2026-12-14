-- Rollback: 20270212003900_t2_bitim_eshik_v1. DIQQAT: mustaqil bitimlar, takliflar, mehmonlar va kartalar O'CHADI (zanjir bo'ylab cascade).
-- Backfill qilingan bitimlar (manba t2_shartnoma / t2_tomon_aloqa) tegilmaydi. Avval o'zgargan 3 yordamchi funksiya asl (001900) holatiga qaytariladi.
drop function if exists public.t2_bitim_mehmon_talab_v1(bigint,bigint,text);
drop function if exists public.t2_bitim_karta_amal_v1(bigint,bigint,bigint,bigint,text);
drop function if exists public.t2_bitim_karta_qosh_v1(bigint,bigint,bigint,text,text,text,text,jsonb,text,bigint,uuid);
drop function if exists public.t2_bitim_suhbat_v1(bigint,bigint,bigint);
drop function if exists public.t2_bitim_eshik_karta_amal_v1(text,bigint,text);
drop function if exists public.t2_bitim_eshik_karta_qosh_v1(text,text,text,text,text,jsonb,bigint,uuid);
drop function if exists public.t2_bitim_eshik_ol_v1(text);
drop function if exists public.t2_bitim_eshik_kir_v1(text,text,text,bigint,bigint,text);
drop function if exists public.t2_bitim_taklif_bekor_v1(bigint,bigint,bigint);
drop function if exists public.t2_bitim_taklif_yarat_v1(bigint,bigint,bigint,text,text,integer,uuid);
drop function if exists public.t2_bitim_yangi_v1(bigint,bigint,text,text,text,bigint[],bigint,text,uuid);
drop function if exists public._t2_bitim_karta_amal_v1(bigint,bigint,text,text,text,boolean);
drop function if exists public.t2_bitim_mehmon_chiqar_v1(bigint,bigint,bigint,bigint);
drop function if exists public._t2_bitim_karta_yoz_v1(bigint,text,text,text,text,jsonb,text,bigint,bigint,bigint,text,text,bigint,uuid);
drop function if exists public._t2_bitim_kartalar_v1(bigint,integer);
drop function if exists public._t2_bitim_mehmon_v1(text);

-- Asl funksiyalar (mustaqil shoxsiz) — jadvallar o'chishidan OLDIN almashtiriladi.
create or replace function public._t2_bitim_obyektlar_v1(p_bitim_id bigint) returns bigint[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(case b.manba_jadval
      when 't2_shartnoma' then
        (select array_agg(g.obyekt_id order by g.obyekt_id) from public.t2_shartnoma_bog g
          where g.shartnoma_id = b.manba_id and g.holat = 'faol')
      when 't2_tomon_aloqa' then
        (select array_agg(distinct x.oid order by x.oid) from (
           select g.obyekt_id as oid from public.t2_tomon_grant g
            where g.aloqa_id = b.manba_id and g.holat = 'faol' and g.obyekt_id is not null
           union
           select o.id from public.t2_tomon_grant g join public.t2_obyekt o on o.loyiha_id = g.loyiha_id and o.kompaniya_id = g.beruvchi_kompaniya_id
            where g.aloqa_id = b.manba_id and g.holat = 'faol' and g.obyekt_id is null and g.loyiha_id is not null) x)
      when 't2_buyurtma' then (select array[x.obyekt_id] from public.t2_buyurtma x where x.id = b.manba_id and x.obyekt_id is not null)
      when 't2_lab_sinov_sorov' then (select array[x.obyekt_id] from public.t2_lab_sinov_sorov x where x.murojaat_id = b.manba_id and x.obyekt_id is not null)
    end, '{}'::bigint[])
    from public.t2_bitim b where b.id = p_bitim_id
$$;

create or replace function public._t2_bitim_nom_v1(p_bitim_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    case b.manba_jadval
      when 't2_shartnoma' then (select concat_ws(' — ', s.raqam, s.nom) from public.t2_shartnoma s where s.id = b.manba_id)
      when 't2_tomon_aloqa' then (select coalesce(nullif(btrim(a.nom), ''), a.taklif_rol || ' ↔ ' || a.qabul_rol) from public.t2_tomon_aloqa a where a.id = b.manba_id)
    end, t.nom)
    from public.t2_bitim b join public.t2_bitim_turi t on t.kalit = b.turi
   where b.id = p_bitim_id
$$;

create or replace function public._t2_bitim_holat_v1(p_bitim_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim; v_obs bigint[]; v_k boolean := false; v_i boolean := false; v_t boolean := false; v_p boolean := false;
        a public.t2_tomon_aloqa; s public.t2_shartnoma; v_qadam text[] := array['kelishuv','ijro','topshirish','tolov']; v_holat boolean[]; v_joriy text;
begin
  select * into b from public.t2_bitim where id = p_bitim_id;
  if not found then return null; end if;
  v_obs := public._t2_bitim_obyektlar_v1(p_bitim_id);
  if b.manba_jadval = 't2_shartnoma' then
    select * into s from public.t2_shartnoma where id = b.manba_id;
    if found then
      v_k := s.holat in ('faol', 'yopilgan');
      v_i := exists (select 1 from public.t2_akt x where x.kompaniya_id = s.kompaniya_id and x.holat <> 'bekor'
                       and (x.shartnoma_id = s.id or (x.shartnoma_id is null and x.obyekt_id = any (v_obs))));
      v_t := exists (select 1 from public.t2_akt x where x.kompaniya_id = s.kompaniya_id and x.tur = 'f2' and x.holat = 'tasdiqlangan'
                       and (x.shartnoma_id = s.id or (x.shartnoma_id is null and x.obyekt_id = any (v_obs))));
      v_p := exists (select 1 from public.t2_tolov x where x.shartnoma_id = s.id and x.holat = 'faol');
    end if;
  elsif b.manba_jadval = 't2_tomon_aloqa' then
    select * into a from public.t2_tomon_aloqa where id = b.manba_id;
    if found then
      v_k := a.holat in ('faol', 'toxtatilgan', 'yopilgan');
      v_p := exists (select 1 from public.t2_tomon_tolov x where x.aloqa_id = a.id and x.holat = 'tasdiqlangan');
      if b.turi = 'subpudrat' then
        v_i := exists (select 1 from public.t2_sub_topshiriq x where x.aloqa_id = a.id and x.holat = 'faol')
            or exists (select 1 from public.t2_sub_akt x where x.aloqa_id = a.id and x.holat <> 'bekor');
        v_t := exists (select 1 from public.t2_sub_akt x where x.aloqa_id = a.id and x.holat = 'qabul');
      elsif b.turi = 'yetkazib_berish' then
        v_i := exists (select 1 from public.t2_buyurtma x where x.aloqa_id = a.id
                         and x.holat in ('bajarilmoqda','tayyor','topshirildi','qabul_qilindi_yakuniy','qisman'));
        v_t := exists (select 1 from public.t2_buyurtma x where x.aloqa_id = a.id
                         and x.holat in ('topshirildi','qabul_qilindi_yakuniy','qisman'));
      elsif b.turi = 'laboratoriya' then
        v_i := exists (select 1 from public.t2_lab_sinov_sorov x
                        where x.kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and x.lab_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id));
        v_t := exists (select 1 from public.t2_lab_sinov_sorov x
                        where x.kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and x.lab_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)
                          and (x.natija in ('mos','mos_emas') or x.protokol_raqam is not null));
      end if;
    end if;
  end if;
  v_holat := array[v_k, v_i, v_t, v_p];
  for i in 1..4 loop
    if not v_holat[i] then v_joriy := v_qadam[i]; exit; end if;
  end loop;
  return jsonb_build_object('joriy', v_joriy, 'qadamlar', jsonb_build_array(
    jsonb_build_object('kalit', 'kelishuv', 'bajarildi', v_k), jsonb_build_object('kalit', 'ijro', 'bajarildi', v_i),
    jsonb_build_object('kalit', 'topshirish', 'bajarildi', v_t), jsonb_build_object('kalit', 'tolov', 'bajarildi', v_p)));
end $$;

drop table if exists public.t2_bitim_karta;
drop table if exists public.t2_bitim_mehmon;
drop table if exists public.t2_bitim_taklif;
drop table if exists public.t2_bitim_obyekt;
delete from public.t2_bitim where manba_jadval = 'mustaqil';
drop index if exists public.t2_bitim_mustaqil_op_uidx;
alter table public.t2_bitim drop constraint if exists t2_bitim_mustaqil_nom_check;
alter table public.t2_bitim drop constraint if exists t2_bitim_manba_jadval_check;
alter table public.t2_bitim add constraint t2_bitim_manba_jadval_check
  check (manba_jadval in ('t2_shartnoma','t2_tomon_aloqa','t2_buyurtma','t2_lab_sinov_sorov','t2_sotuv_bitim'));
alter table public.t2_bitim drop constraint if exists t2_bitim_nom_check;
alter table public.t2_bitim drop column if exists nom;
drop sequence if exists public.t2_bitim_mustaqil_seq;
