-- 20270303164000 t2_aosr_ijro_reja_v1 - rollback. Yozuvi bor jadval O'CHIRILMAYDI (PPR reestri, sifat rejasi); fayllar R2 da qoladi.
-- Ruxsatnomalar: yangi tur/holat yoki ariza sanasi yozilgan bo'lsa ustun va kengaytirilgan cheklov qoladi (ma'lumot yo'qolmasin); funksiyalar 20270212004980 holatiga qaytadi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_aosr_ijro_reja_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_aosr_ijro_nuqta_yoz_v1(bigint, bigint, bigint, text, bigint, jsonb, jsonb, uuid);
drop function if exists public.t2_aosr_ijro_ppr_yoz_v1(bigint, bigint, bigint, text, bigint, bigint, bigint[], jsonb, uuid);
drop function if exists public._t2_aosr_ijro_dalil_v1(bigint, bigint);
drop function if exists public._t2_aosr_ijro_ish_begona_v1(bigint, bigint[]);
drop function if exists public._t2_aosr_ijro_takror_v1(uuid, text);
drop function if exists public._t2_aosr_ijro_matn_v1(jsonb, text);
drop function if exists public.t2_obyekt_ruxsat_saqla_v2(bigint,bigint,bigint,bigint,text,text,text,date,date,text,bigint,bigint,text,uuid,date);

do $rb$
declare x text; v_bor boolean;
begin
  foreach x in array array['t2_aosr_ijro_ppr_ish', 't2_aosr_ijro_ppr', 't2_aosr_ijro_nuqta'] loop
    if to_regclass('public.' || x) is null then continue; end if;
    execute format('select exists (select 1 from public.%I)', x) into v_bor;
    if v_bor then raise warning '% da yozuv bor - jadval qoldirildi', x;
    else execute format('drop table public.%I', x); end if;
  end loop;
end $rb$;

create or replace function public.t2_obyekt_ruxsat_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_ruxsat_id bigint, p_tur text, p_beruvchi_nom text, p_raqam text,
  p_sana date, p_muddat date, p_holat text, p_masul_id bigint, p_fayl_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_nom text := nullif(btrim(coalesce(p_beruvchi_nom, '')), ''); v_raqam text := nullif(btrim(coalesce(p_raqam, '')), '');
  v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_holat text := coalesce(nullif(p_holat, ''), 'amalda');
  r public.t2_obyekt_ruxsat; v_id bigint; v_yangi integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if not public._t2_obyekt_ruxsat_tahrir_ok_v1(p_actor_id, p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_RUXSATSIZ', 'error', 'Tahrir faqat direktor, PTO va admin uchun.');
  end if;
  if p_ruxsat_id is null and p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_tur is null or p_tur not in ('qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat',
                                    'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh') then
    return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
  if v_holat not in ('ariza', 'amalda', 'rad', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if (v_nom is not null and length(v_nom) not between 2 and 160) or (v_raqam is not null and length(v_raqam) > 60) or length(coalesce(v_izoh, '')) > 500 then
    return jsonb_build_object('ok', false, 'code', 'MATN_NOTOGRI'); end if;
  if p_muddat is not null and p_sana is not null and p_muddat < p_sana then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  if p_ruxsat_id is not null then
    select * into r from public.t2_obyekt_ruxsat where id = p_ruxsat_id and kompaniya_id = p_kompaniya_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if p_obyekt_id is distinct from r.obyekt_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_OZGARMAYDI'); end if;
  elsif not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_masul_id is not null and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_masul_id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'MASUL_BEGONA'); end if;
  if p_fayl_id is not null and not exists (select 1 from public.t2_hm_fayl f where f.id = p_fayl_id and f.kompaniya_id = p_kompaniya_id and f.savatda is null) then
    return jsonb_build_object('ok', false, 'code', 'FAYL_BEGONA'); end if;

  if p_ruxsat_id is null then
    insert into public.t2_obyekt_ruxsat (kompaniya_id, obyekt_id, tur, beruvchi_nom, raqam, sana, muddat, holat, masul_id, fayl_id, izoh, yaratdi_id, operation_id)
      values (p_kompaniya_id, p_obyekt_id, p_tur, v_nom, v_raqam, p_sana, p_muddat, v_holat, p_masul_id, p_fayl_id, v_izoh, p_actor_id, p_operation_id)
      on conflict (kompaniya_id, operation_id) where operation_id is not null do nothing
      returning id into v_id;
    if v_id is null then
      select id into v_id from public.t2_obyekt_ruxsat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
      return jsonb_build_object('ok', true, 'id', v_id, 'takror', true);
    end if;
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_ruxsat_yarat', 'obyekt_ruxsat', p_obyekt_id, format('ruxsat=%s tur=%s', v_id, p_tur), 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'id', v_id);
  end if;
  -- Yangilash: faqat o'zgargan qatorga tegiladi.
  update public.t2_obyekt_ruxsat set tur = p_tur, beruvchi_nom = v_nom, raqam = v_raqam, sana = p_sana, muddat = p_muddat, holat = v_holat,
         masul_id = p_masul_id, fayl_id = p_fayl_id, izoh = v_izoh, yangiladi_id = p_actor_id, yangilandi = now()
   where id = p_ruxsat_id and kompaniya_id = p_kompaniya_id
     and (tur, beruvchi_nom, raqam, sana, muddat, holat, masul_id, fayl_id, izoh)
         is distinct from (p_tur, v_nom, v_raqam, p_sana, p_muddat, v_holat, p_masul_id, p_fayl_id, v_izoh);
  get diagnostics v_yangi = row_count;
  if v_yangi > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_ruxsat_yangila', 'obyekt_ruxsat', p_obyekt_id, format('ruxsat=%s tur=%s holat=%s', p_ruxsat_id, p_tur, v_holat), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'id', p_ruxsat_id, 'ozgarmadi', v_yangi = 0);
end $$;

create or replace function public.t2_obyekt_ruxsat_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 200); v_q jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select coalesce(jsonb_agg(x.j order by (x.muddat is null), x.muddat, x.id desc), '[]'::jsonb) into v_q from (
    select r.id, r.muddat, jsonb_build_object(
      'id', r.id, 'obyekt_id', r.obyekt_id, 'obyekt_nom', o.nom, 'tur', r.tur, 'guruh', public._t2_obyekt_ruxsat_guruh_v1(r.tur),
      'beruvchi_nom', r.beruvchi_nom, 'raqam', r.raqam, 'sana', r.sana, 'muddat', r.muddat,
      'holat', r.holat, 'holat_hosila', public._t2_obyekt_ruxsat_holat_v1(r.holat, r.muddat),
      'kun_qoldi', case when r.holat = 'amalda' and r.muddat is not null then r.muddat - current_date end,
      'masul_id', r.masul_id, 'masul_nom', coalesce(f.ism, f.login), 'fayl_id', r.fayl_id, 'fayl_nom', hf.nom, 'izoh', r.izoh) as j
      from public.t2_obyekt_ruxsat r
      join public.t2_obyekt o on o.id = r.obyekt_id
      left join public.t2_foydalanuvchi f on f.id = r.masul_id
      left join public.t2_hm_fayl hf on hf.id = r.fayl_id
     where r.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or r.obyekt_id = p_obyekt_id)
       and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, r.obyekt_id)
     order by (r.muddat is null), r.muddat, r.id desc limit v_lim) x;
  return jsonb_build_object('ok', true, 'qatorlar', v_q, 'tahrir', public._t2_obyekt_ruxsat_tahrir_ok_v1(p_actor_id, p_kompaniya_id));
end $$;

do $rx$
begin
  if to_regclass('public.t2_obyekt_ruxsat') is null then return; end if;
  if exists (select 1 from public.t2_obyekt_ruxsat where ariza_sana is not null) then raise warning 'ariza_sana yozilgan - ustun qoldirildi';
  else alter table public.t2_obyekt_ruxsat drop column if exists ariza_sana; end if;
  if exists (select 1 from public.t2_obyekt_ruxsat where holat = 'tayyorlanmoqda' or tur not in ('qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat',
       'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh')) then
    raise warning 'yangi tur yoki holatdagi ruxsatnoma bor - kengaytirilgan cheklov qoldirildi';
  else
    alter table public.t2_obyekt_ruxsat drop constraint if exists t2_obyekt_ruxsat_tur_check;
    alter table public.t2_obyekt_ruxsat add constraint t2_obyekt_ruxsat_tur_check check (tur in ('qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat',
      'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh'));
    alter table public.t2_obyekt_ruxsat drop constraint if exists t2_obyekt_ruxsat_holat_check;
    alter table public.t2_obyekt_ruxsat add constraint t2_obyekt_ruxsat_holat_check check (holat in ('ariza', 'amalda', 'rad', 'bekor'));
  end if;
end $rx$;
commit;
