-- 20270304110200 t2_tr_shina_v1 - MEXANIK: SHINA HISOBI (qaysi shina qaysi mashinaning qaysi joyida, qachondan, necha km yurdi).
-- QO'LLANMAGAN: egasi tasdig'i kerak. Faqat qo'shimcha: mavjud funksiya va jadval o'zgarmaydi.
-- MASHINA: kanonik park t2_tr_mashina. OMBOR: ikkinchi hisob YO'Q - shina mavjud ombor CHIQIM qatoriga bog'lanadi (ixtiyoriy: mashina bilan kelgan shina bog'lanmaydi); bitta chiqimdan
--   miqdoridan ortiq shina bog'lanmaydi; #1361 (t2_tr_tamir_qism) dagi ta'mir qismi bo'lib ketgan chiqim shina bo'lmaydi. Ehtiyot qismlar o'sha yerda, bu yerda takrorlanmaydi.
-- YURGAN KM: har o'rnatish davrining km farqi yig'indisi; davrning boshi yoki oxiri yozilmagan bo'lsa NOMA'LUM (0 emas). Hozirgi km - mashina kartasi (odometr_km; 0 - noma'lum).
-- ME'YOR (resurs_km) ni faqat odam yozadi, tizim o'ylab topmaydi. PUL YO'Q: narx va summa bu yerda yo'q.
-- Ruxsat: yozish machinery.write; o'qish machinery.read yoki logistics.read; ombor chiqimlari qo'shimcha warehouse.read yoki document.read va obyekt doirasi. Faqat service_role.
-- Rollback: .rollback.sql (yozuv bo'lsa jadvallar qoladi). Tekshiruv: .acceptance.sql, supabase/tests/shina-pglite.mjs.
begin;
set local lock_timeout = '3s';

do $pre$
begin
  if to_regclass('public.t2_tr_mashina') is null or to_regclass('public.t2_tr_operation') is null or to_regclass('public.t2_sklad_harakat') is null
     or to_regprocedure('public._t2_tr_son(jsonb,text)') is null or to_regprocedure('public._t2_tr_sana(jsonb,text)') is null or to_regprocedure('public._t2_topshiriq_doira(bigint,bigint,bigint)') is null
     or to_regprocedure('public.t2_ombor_kalit_v1(text)') is null then
    raise exception '20270304110200: oldingi migratsiyalar yetishmaydi (20261108600000, 20261123000000, 20270101000000)';
  end if;
end $pre$;

create table if not exists public.t2_tr_shina (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  olcham text not null check (length(btrim(olcham)) between 2 and 60),
  marka text check (marka is null or length(marka) <= 120),
  seriya text check (seriya is null or length(btrim(seriya)) between 1 and 60),
  harakat_id bigint references public.t2_sklad_harakat(id) on delete set null,
  resurs_km numeric(12,1) check (resurs_km > 0),
  holat text not null default 'zaxira' check (holat in ('zaxira', 'ornatilgan', 'chiqarilgan', 'bekor')),
  chiqarilgan_sana date,
  sabab text check (sabab is null or length(sabab) <= 500),
  versiya integer not null default 1,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_tr_shina_chiqdi_check check ((holat = 'chiqarilgan') = (chiqarilgan_sana is not null) and (holat not in ('chiqarilgan', 'bekor') or sabab is not null))
);
comment on table public.t2_tr_shina is 'Shina kartasi (dona). Ombordan chiqqani harakat_id bilan bog''lanadi; NULL - mashina bilan kelgan yoki ombordan oldin olingan. Pul yo''q.';
create unique index if not exists t2_tr_shina_seriya_uq on public.t2_tr_shina (kompaniya_id, lower(btrim(seriya))) where seriya is not null and holat <> 'bekor';
create index if not exists t2_tr_shina_k_idx on public.t2_tr_shina (kompaniya_id, holat);
create index if not exists t2_tr_shina_h_idx on public.t2_tr_shina (harakat_id) where harakat_id is not null;

create table if not exists public.t2_tr_shina_joy (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  shina_id bigint not null references public.t2_tr_shina(id) on delete cascade,
  mashina_id bigint not null references public.t2_tr_mashina(id),
  joy text not null check (length(btrim(joy)) between 1 and 40),
  dan date not null,
  km_dan numeric(12,1) check (km_dan >= 0),
  gacha date,
  km_gacha numeric(12,1) check (km_gacha >= 0),
  sabab text check (sabab is null or length(sabab) <= 500),
  holat text not null default 'amalda' check (holat in ('amalda', 'bekor')),
  actor_id bigint not null,
  yechgan_actor_id bigint,
  yaratildi timestamptz not null default now(),
  constraint t2_tr_shina_joy_sana_check check (gacha is null or gacha >= dan),
  constraint t2_tr_shina_joy_km_check check (km_gacha is null or (gacha is not null and (km_dan is null or km_gacha >= km_dan)))
);
comment on table public.t2_tr_shina_joy is 'Shina o''rnatilgan davr: mashina, joy (g''ildirak), kun va o''sha paytdagi odometr. gacha NULL - hozir turibdi. km NULL - noma''lum.';
create unique index if not exists t2_tr_shina_joy_bitta_uq on public.t2_tr_shina_joy (shina_id) where gacha is null and holat = 'amalda';
create unique index if not exists t2_tr_shina_joy_band_uq on public.t2_tr_shina_joy (mashina_id, lower(btrim(joy))) where gacha is null and holat = 'amalda';
create index if not exists t2_tr_shina_joy_s_idx on public.t2_tr_shina_joy (shina_id, dan desc, id desc);

do $rls$
declare t text;
begin
  foreach t in array array['t2_tr_shina', 't2_tr_shina_joy'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $rls$;

-- Shina uchun olsa bo'ladigan ombor chiqimlari: bekor va teskari yozuvsiz; qoldiq = chiqim - qaytgan - bog'langan shinalar.
create or replace function public._t2_tr_shina_chiqim_v1(p_kompaniya_id bigint, p_actor_id bigint, p_id bigint)
returns table (id bigint, sana date, nomi text, birligi text, miqdor numeric, qoldi numeric, ombor text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_tamir bigint[] := '{}';
begin
  -- Ta'mirga bog'langan ehtiyot qismlar (#1361 qo'llangan bo'lsa): bitta chiqim ikki joyda hisoblanmaydi
  if to_regclass('public.t2_tr_tamir_qism') is not null then
    execute 'select coalesce(array_agg(harakat_id), ''{}'') from public.t2_tr_tamir_qism where kompaniya_id = $1 and holat = ''faol'' and harakat_id is not null' into v_tamir using p_kompaniya_id;
  end if;
  return query
  select h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.obyomi - coalesce(q.v, 0) - coalesce(b.n, 0), w.nomi
    from public.t2_sklad_harakat h
    left join lateral (select sum(x.obyomi) as v from public.t2_sklad_harakat x where x.kompaniya_id = h.kompaniya_id and x.c11_juft_id = h.id and x.manba = 'ombor_chiqim_qaytarish_v1' and x.holat = 'faol') q on true
    left join lateral (select count(*)::numeric as n from public.t2_tr_shina s where s.harakat_id = h.id and s.holat <> 'bekor') b on true
    left join public.t2_sklad_mustaqil w on w.id = h.c11_sklad_id
   where h.kompaniya_id = p_kompaniya_id and (p_id is null or h.id = p_id) and h.operatsiya = 'rasxod' and h.holat = 'faol' and h.m29_hujjat_id is null and h.c11_storno_of_id is null
     and coalesce(h.manba, '') not in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and not h.id = any (v_tamir)
     and not exists (select 1 from public.t2_sklad_harakat x where x.kompaniya_id = h.kompaniya_id and x.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and x.holat = 'faol' and coalesce(x.c11_storno_of_id, x.c11_juft_id) = h.id)
     and (coalesce(h.obyekt_id, h.c11_hedef_obyekt_id) is null or public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, coalesce(h.obyekt_id, h.c11_hedef_obyekt_id)));
end $$;

-- Yozish. p_data.amal: qosh {olcham, marka, seriya, harakat_id, resurs_km, soni, mashina_id?, joy?, sana?, km?} | tahrir | ornat {id, versiya, mashina_id, joy, sana, km} |
--   yech {id, versiya, sana, km, sabab, chiqar} | chiqar {id, versiya, sana, sabab} | qaytar {id, versiya, sabab} (oxirgi amal xato bo'lsa: o'rnatishni yoki yechishni ortga)
create or replace function public.t2_tr_shina_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_amal text := p_data->>'amal'; v_hash text; v_old record; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; s public.t2_tr_shina; j public.t2_tr_shina_joy; m public.t2_tr_mashina; c record; v_natija jsonb; v_xato text; v_kons text;
  v_sana date; v_km numeric; v_sabab text; v_joy text; v_soni int; v_mid bigint; v_chiqar boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'machinery.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 20000 or coalesce(v_amal, '') not in ('qosh', 'tahrir', 'ornat', 'yech', 'chiqar', 'qaytar') then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_tr_shina:' || p_kompaniya_id || ':' || p_operation_id, 0));
  v_hash := md5(jsonb_build_object('a', p_actor_id, 'd', p_data)::text);
  select o.amal, o.natija into v_old from public.t2_tr_operation o where o.kompaniya_id = p_kompaniya_id and o.operation_id = p_operation_id;
  if found then
    if v_old.amal <> 'shina_' || v_hash then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return v_old.natija || jsonb_build_object('takror', true);
  end if;

  begin  -- xato bo'lsa shu blokdagi hamma yozuv qaytadi
    v_sana := public._t2_tr_sana(p_data, 'sana'); v_km := public._t2_tr_son(p_data, 'km'); v_sabab := public._t2_tr_matn(p_data, 'sabab', 500); v_joy := public._t2_tr_matn(p_data, 'joy', 40); v_mid := public._t2_tr_son(p_data, 'mashina_id')::bigint;
    if v_km < 0 then raise exception 'KOD:INVALID_INPUT'; end if;
    if v_sana > v_bugun then raise exception 'KOD:DATE_IN_FUTURE'; end if;
    if v_amal = 'qosh' then
      v_soni := coalesce(public._t2_tr_son(p_data, 'soni')::int, 1);
      if v_soni not between 1 and 40 or (v_soni > 1 and (v_mid is not null or public._t2_tr_matn(p_data, 'seriya', 60) is not null)) or public._t2_tr_matn(p_data, 'olcham', 60) is null then raise exception 'KOD:INVALID_INPUT'; end if;
      if public._t2_tr_son(p_data, 'harakat_id') is not null then
        if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read')) then raise exception 'KOD:OMBOR_RUXSAT_YOQ'; end if;
        perform 1 from public.t2_sklad_harakat h where h.id = public._t2_tr_son(p_data, 'harakat_id')::bigint and h.kompaniya_id = p_kompaniya_id for update;
        select * into c from public._t2_tr_shina_chiqim_v1(p_kompaniya_id, p_actor_id, public._t2_tr_son(p_data, 'harakat_id')::bigint);
        if not found then raise exception 'KOD:CHIQIM_TOPILMADI'; end if;
        if c.qoldi < v_soni then raise exception 'KOD:CHIQIM_YETMAYDI'; end if;
      end if;
      for i in 1..v_soni loop
        insert into public.t2_tr_shina (kompaniya_id, olcham, marka, seriya, harakat_id, resurs_km, actor_id)
          values (p_kompaniya_id, public._t2_tr_matn(p_data, 'olcham', 60), public._t2_tr_matn(p_data, 'marka', 120), public._t2_tr_matn(p_data, 'seriya', 60), public._t2_tr_son(p_data, 'harakat_id')::bigint, public._t2_tr_son(p_data, 'resurs_km'), p_actor_id) returning * into s;
      end loop;
    else
      select * into s from public.t2_tr_shina x where x.id = public._t2_tr_son(p_data, 'id')::bigint and x.kompaniya_id = p_kompaniya_id for update;
      if not found or s.holat = 'bekor' then raise exception 'KOD:SHINA_TOPILMADI'; end if;
      if s.versiya is distinct from public._t2_tr_son(p_data, 'versiya')::int then raise exception 'KOD:VERSIYA_ESKI'; end if;
    end if;

    if v_amal = 'tahrir' then
      if public._t2_tr_matn(p_data, 'olcham', 60) is null then raise exception 'KOD:INVALID_INPUT'; end if;
      update public.t2_tr_shina set olcham = public._t2_tr_matn(p_data, 'olcham', 60), marka = public._t2_tr_matn(p_data, 'marka', 120), seriya = public._t2_tr_matn(p_data, 'seriya', 60), resurs_km = public._t2_tr_son(p_data, 'resurs_km') where id = s.id;
    end if;
    if v_amal = 'ornat' or (v_amal = 'qosh' and v_mid is not null) then
      if s.holat <> 'zaxira' then raise exception 'KOD:SHINA_BAND'; end if;
      if v_sana is null then raise exception 'KOD:SANA_KERAK'; end if;
      if v_joy is null then raise exception 'KOD:JOY_KERAK'; end if;
      select * into m from public.t2_tr_mashina x where x.id = v_mid and x.kompaniya_id = p_kompaniya_id for update;
      if not found then raise exception 'KOD:MASHINA_TOPILMADI'; end if;
      if exists (select 1 from public.t2_tr_shina_joy x where x.shina_id = s.id and x.holat = 'amalda' and x.gacha > v_sana) then raise exception 'KOD:SANA_TARTIBI'; end if;
      if exists (select 1 from public.t2_tr_shina_joy x where x.mashina_id = m.id and lower(btrim(x.joy)) = lower(v_joy) and x.holat = 'amalda' and x.gacha > v_sana) then raise exception 'KOD:JOY_BAND'; end if;
      insert into public.t2_tr_shina_joy (kompaniya_id, shina_id, mashina_id, joy, dan, km_dan, actor_id) values (p_kompaniya_id, s.id, m.id, v_joy, v_sana, v_km, p_actor_id);
      update public.t2_tr_shina set holat = 'ornatilgan' where id = s.id;
    elsif v_amal = 'yech' then
      v_chiqar := coalesce((p_data->>'chiqar')::boolean, false);
      select * into j from public.t2_tr_shina_joy x where x.shina_id = s.id and x.holat = 'amalda' and x.gacha is null;
      if not found then raise exception 'KOD:SHINA_ORNATILMAGAN'; end if;
      if v_sana is null then raise exception 'KOD:SANA_KERAK'; end if;
      if v_sana < j.dan then raise exception 'KOD:SANA_TARTIBI'; end if;
      if v_km < j.km_dan then raise exception 'KOD:KM_KICHIK'; end if;
      if v_sabab is null or length(v_sabab) < 3 then raise exception 'KOD:SABAB_KERAK'; end if;
      update public.t2_tr_shina_joy set gacha = v_sana, km_gacha = v_km, sabab = v_sabab, yechgan_actor_id = p_actor_id where id = j.id;
      update public.t2_tr_shina set holat = case when v_chiqar then 'chiqarilgan' else 'zaxira' end, chiqarilgan_sana = case when v_chiqar then v_sana end, sabab = case when v_chiqar then v_sabab end where id = s.id;
    elsif v_amal = 'chiqar' then
      if s.holat <> 'zaxira' then raise exception 'KOD:SHINA_BAND'; end if;
      if v_sana is null then raise exception 'KOD:SANA_KERAK'; end if;
      if v_sabab is null or length(v_sabab) < 3 then raise exception 'KOD:SABAB_KERAK'; end if;
      if exists (select 1 from public.t2_tr_shina_joy x where x.shina_id = s.id and x.holat = 'amalda' and x.gacha > v_sana) then raise exception 'KOD:SANA_TARTIBI'; end if;
      update public.t2_tr_shina set holat = 'chiqarilgan', chiqarilgan_sana = v_sana, sabab = v_sabab where id = s.id;
    elsif v_amal = 'qaytar' then
      if v_sabab is null or length(v_sabab) < 3 then raise exception 'KOD:SABAB_KERAK'; end if;
      select * into j from public.t2_tr_shina_joy x where x.shina_id = s.id and x.holat = 'amalda' order by x.dan desc, x.id desc limit 1;
      if j.id is null and s.holat = 'zaxira' then   -- hech qachon o'rnatilmagan karta: karta o'zi xato
        update public.t2_tr_shina set holat = 'bekor', sabab = v_sabab where id = s.id;
      elsif s.holat = 'chiqarilgan' and (j.id is null or j.gacha < s.chiqarilgan_sana or j.sabab is distinct from s.sabab) then   -- zaxiradan chiqarilgani ortga
        update public.t2_tr_shina set holat = 'zaxira', chiqarilgan_sana = null, sabab = null where id = s.id;
      elsif s.holat = 'ornatilgan' then   -- o'rnatish xato: davr hisobdan chiqadi
        update public.t2_tr_shina_joy set holat = 'bekor', sabab = v_sabab where id = j.id;
        update public.t2_tr_shina set holat = 'zaxira' where id = s.id;
      else   -- yechish xato: shina yana o'z joyida
        update public.t2_tr_shina_joy set gacha = null, km_gacha = null, sabab = null, yechgan_actor_id = null where id = j.id;
        update public.t2_tr_shina set holat = 'ornatilgan', chiqarilgan_sana = null, sabab = null where id = s.id;
      end if;
    end if;
    update public.t2_tr_shina x set versiya = x.versiya + (case when v_amal = 'qosh' then 0 else 1 end), yangilandi = now() where x.id = s.id returning * into s;
    v_natija := jsonb_build_object('ok', true, 'id', s.id, 'versiya', s.versiya, 'holat', s.holat);
    insert into public.t2_tr_operation (kompaniya_id, operation_id, amal, natija) values (p_kompaniya_id, p_operation_id, 'shina_' || v_hash, v_natija);
  exception
    when unique_violation then
      get stacked diagnostics v_kons = constraint_name;
      return jsonb_build_object('ok', false, 'code', case v_kons when 't2_tr_shina_joy_band_uq' then 'JOY_BAND' when 't2_tr_shina_joy_bitta_uq' then 'SHINA_BAND' when 't2_tr_shina_seriya_uq' then 'SERIYA_BOR' else 'INVALID_INPUT' end);
    when check_violation or numeric_value_out_of_range or invalid_text_representation or invalid_parameter_value then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
    when raise_exception then
      get stacked diagnostics v_xato = message_text;
      if v_xato not like 'KOD:%' then raise; end if;
      return jsonb_build_object('ok', false, 'code', substr(v_xato, 5));
  end;
  perform public.t2_audit_yoz(p_kompaniya_id, 'shina_' || v_amal, 'tr_shina', null, format('shina_id=%s mashina_id=%s', s.id, coalesce(v_mid, j.mashina_id)), 'actor:' || p_actor_id, null);
  return v_natija;
end $$;

-- O'qish. bolim: royxat (mashinalar, shinalar, tarix) | chiqimlar {qidir}
create or replace function public.t2_tr_shina_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bolim text, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q text; v_ombor boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'machinery.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read')) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_ombor := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read');
  if p_bolim = 'royxat' then
    return jsonb_build_object('ok', true, 'bugun', (now() at time zone 'Asia/Tashkent')::date, 'yozish', public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'machinery.write'), 'ombor', v_ombor,
      'mashinalar', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nomi', m.nomi, 'davlat_raqami', m.davlat_raqami, 'km', nullif(m.odometr_km, 0), 'holat', m.holat) order by m.nomi, m.id) from public.t2_tr_mashina m where m.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
      'shinalar', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'olcham', s.olcham, 'marka', s.marka, 'seriya', s.seriya, 'resurs_km', s.resurs_km, 'holat', s.holat, 'chiqarilgan_sana', s.chiqarilgan_sana, 'sabab', s.sabab, 'versiya', s.versiya,
            'ombordan', s.harakat_id is not null, 'mashina_id', h.mashina_id, 'joy', h.joy, 'dan', h.dan, 'yurgan_km', y.km,
            'davrlar', coalesce(y.davrlar, '[]'::jsonb)) order by s.id desc)
          from (select * from public.t2_tr_shina x where x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor' order by (x.holat = 'chiqarilgan'), x.id desc limit 2000) s
          left join public.t2_tr_shina_joy h on h.shina_id = s.id and h.gacha is null and h.holat = 'amalda'
          left join lateral (
            select case when bool_and(q.km is not null) then sum(q.km) end as km,
                   jsonb_agg(jsonb_build_object('mashina', q.nomi, 'joy', q.joy, 'dan', q.dan, 'km_dan', q.km_dan, 'gacha', q.gacha, 'km_gacha', q.km_gacha, 'km', q.km, 'sabab', q.sabab) order by q.dan desc, q.id desc) as davrlar
              from (select x.id, m.nomi, x.joy, x.dan, x.km_dan, x.gacha, x.km_gacha, x.sabab,
                           case when x.gacha is not null then x.km_gacha - x.km_dan when nullif(m.odometr_km, 0) >= x.km_dan then m.odometr_km - x.km_dan end as km
                      from public.t2_tr_shina_joy x join public.t2_tr_mashina m on m.id = x.mashina_id where x.shina_id = s.id and x.holat = 'amalda') q) y on true), '[]'::jsonb));
  elsif p_bolim = 'chiqimlar' then
    if not v_ombor then return jsonb_build_object('ok', false, 'code', 'OMBOR_RUXSAT_YOQ'); end if;
    v_q := public.t2_ombor_kalit_v1(public._t2_tr_matn(coalesce(p_filtr, '{}'::jsonb), 'qidir', 100));
    return jsonb_build_object('ok', true, 'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'sana', c.sana, 'nomi', c.nomi, 'birligi', c.birligi, 'qoldi', c.qoldi, 'ombor', c.ombor) order by c.sana desc, c.id desc)
      from (select x.* from public._t2_tr_shina_chiqim_v1(p_kompaniya_id, p_actor_id, null) x where x.qoldi >= 1
              and (case when coalesce(v_q, '') = '' then x.nomi ~* '(шин|покрышк|shina|pokrishka|balon|баллон)' else position(v_q in public.t2_ombor_kalit_v1(x.nomi)) > 0 end) order by x.sana desc, x.id desc limit 50) c), '[]'::jsonb));
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_INVALID');
end $$;

revoke all on function public._t2_tr_shina_chiqim_v1(bigint, bigint, bigint), public.t2_tr_shina_yoz_v1(bigint, bigint, uuid, jsonb), public.t2_tr_shina_ol_v1(bigint, bigint, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.t2_tr_shina_yoz_v1(bigint, bigint, uuid, jsonb), public.t2_tr_shina_ol_v1(bigint, bigint, text, jsonb) to service_role;
comment on function public.t2_tr_shina_yoz_v1(bigint, bigint, uuid, jsonb) is 'Shina hisobi yozuvchisi: qosh, tahrir, ornat, yech, chiqar, qaytar. machinery.write; idempotent. Pul yo''q.';
comment on function public.t2_tr_shina_ol_v1(bigint, bigint, text, jsonb) is 'Shina hisobi: mashinalar, shinalar, yurgan km (noma''lum bo''lsa null), ombor chiqimlari. O''qish.';
commit;
