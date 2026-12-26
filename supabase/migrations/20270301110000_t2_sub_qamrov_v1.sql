-- 20270301110000 - SUBPUDRAT 1-bosqich (server): qamrov (ajratish), kelishuv (taklif/qarshi taklif/qabul), «oyna obyekt», F-2 ni BP ga yuborish, BP marjasi.
-- Egasi (26.12): alohida «subpudratchi» firma turi yo'q; pul qoidalari 8 ta savolga «ha» - quyidagi `sozlama` parametrlarida.
-- Mavjud modelni kengaytiradi: t2_sub_topshiriq / t2_sub_akt / t2_sub_akt_qaror_v1 (yangi parallel registr yo'q).
-- Qo'llanmagan: faqat fayl. 20270212011300 (zanjir) QO'LLANMASIN - oyna modeli uni almashtiradi.
-- Oldingi shart: 20261216300000 (subpudratchi v1) va 20270227100000 (maxfiylik, prod'da qo'llangan).
-- Rollback: *.rollback.sql (qamrov yozuvi bo'lsa rad). Acceptance: *.acceptance.sql.
begin;
set local lock_timeout = '5s';

-- 1. Jadvallar
create table if not exists public.t2_sub_qamrov (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  sub_kompaniya_id bigint not null references public.t2_kompaniya(id),
  aloqa_id bigint not null references public.t2_tomon_aloqa(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  oyna_obyekt_id bigint references public.t2_obyekt(id),
  shartnoma_id bigint references public.t2_shartnoma(id),
  usul text not null check (usul in ('koef', 'birlik', 'foiz')),
  sozlama jsonb not null default '{}'::jsonb,
  qqs_foiz numeric not null default 12 check (qqs_foiz >= 0 and qqs_foiz <= 100),
  holat text not null default 'qoralama' check (holat in ('qoralama', 'taklif', 'qarshi', 'imzolangan', 'rad', 'bekor')),
  versiya integer not null default 1,
  oyna_xarita jsonb,
  operation_id uuid,
  kim_actor bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  check (sub_kompaniya_id <> kompaniya_id)
);
comment on table public.t2_sub_qamrov is 'Subpudrat qamrovi: BP obyektidan ajratilgan ishlar, narx usuli va kelishuv holati; imzolanganda SP kompaniyasida oyna obyekt. holat taklif = SP navbati, qarshi = BP navbati.';
create unique index if not exists t2_sub_qamrov_operation_uq on public.t2_sub_qamrov (kompaniya_id, operation_id) where operation_id is not null;
create index if not exists t2_sub_qamrov_obyekt_idx on public.t2_sub_qamrov (kompaniya_id, obyekt_id);
create index if not exists t2_sub_qamrov_sub_idx on public.t2_sub_qamrov (sub_kompaniya_id, holat);
create unique index if not exists t2_sub_qamrov_oyna_uq on public.t2_sub_qamrov (oyna_obyekt_id) where oyna_obyekt_id is not null;

create table if not exists public.t2_sub_qamrov_versiya (
  id bigint generated always as identity primary key,
  qamrov_id bigint not null references public.t2_sub_qamrov(id) on delete cascade,
  raqam integer not null,
  kim_tomon text not null check (kim_tomon in ('bp', 'sp')),
  holat text not null default 'qoralama' check (holat in ('qoralama', 'yuborilgan', 'qabul', 'eskirdi', 'rad')),
  param jsonb not null default '{}'::jsonb,
  qatorlar jsonb not null default '[]'::jsonb,
  xesh text,
  izoh text check (izoh is null or length(izoh) <= 1000),
  kim_actor bigint not null,
  operation_id uuid,
  yaratildi timestamptz not null default now(),
  unique (qamrov_id, raqam)
);
comment on table public.t2_sub_qamrov_versiya is 'Har yuborish o''zgarmas versiya. qatorlar faqat SP narxlarini saqlaydi (BP smeta/shartnoma narxi yozilmaydi).';

alter table public.t2_sub_topshiriq add column if not exists qamrov_id bigint references public.t2_sub_qamrov(id);
alter table public.t2_sub_topshiriq add column if not exists oyna_qator_id bigint;
alter table public.t2_sub_akt add column if not exists f2_akt_id bigint references public.t2_akt(id);
alter table public.t2_sub_akt add column if not exists summa_qqs_siz numeric;
alter table public.t2_sub_akt add column if not exists summa_qqs_bilan numeric;
comment on column public.t2_sub_akt.summa_qqs_siz is 'F-2 dan yuborilgan aktda: SP F-2 podvali jami (QQS siz, yadro _t2_f2_ustamali). NULL = hajm x narx.';

alter table public.t2_sub_qamrov enable row level security;
alter table public.t2_sub_qamrov_versiya enable row level security;
revoke all on table public.t2_sub_qamrov, public.t2_sub_qamrov_versiya from public, anon, authenticated;

-- Bitta qator - bir nechta SP (har SP bittadan faol yozuv); jami hajm smetadan oshmasligini trigger tekshiradi.
create unique index if not exists t2_sub_topshiriq_qator_sub_faol_uq on public.t2_sub_topshiriq (qator_id, sub_kompaniya_id) where holat = 'faol';
drop index if exists public.t2_sub_topshiriq_qator_faol_uq;
create index if not exists t2_sub_topshiriq_qamrov_idx on public.t2_sub_topshiriq (qamrov_id) where qamrov_id is not null;
create unique index if not exists t2_sub_akt_f2_uq on public.t2_sub_akt (f2_akt_id) where f2_akt_id is not null and holat <> 'bekor';

-- 2. Qorovullar
create or replace function public._t2_sub_topshiriq_qamrov_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_hajm numeric; v_band numeric;
begin
  if tg_op in ('UPDATE', 'DELETE') and old.qamrov_id is not null and coalesce(current_setting('t2.sub_qamrov', true), '') <> '1' then
    raise exception 'SUB_QAMROV_QULF: imzolangan qamrov qatori faqat qo''shimcha kelishuv bilan o''zgaradi' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.holat <> 'faol' then return new; end if;
  -- Bir obyekt bo'yicha yozuvlar ketma-ket (parallel ajratish smeta hajmidan oshib ketmasin).
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_obyekt:' || new.obyekt_id::text, 0));
  select q.hajm into v_hajm from public.t2_qator q where q.id = new.qator_id;
  if v_hajm is null then return new; end if;
  select coalesce(sum(t.hajm), 0) into v_band from public.t2_sub_topshiriq t
   where t.qator_id = new.qator_id and t.holat = 'faol' and t.id is distinct from new.id;
  if new.hajm + v_band > v_hajm + 0.000001 then
    raise exception 'SUB_HAJM_ORTIQ: qator % bo''yicha ajratmalar jami smeta hajmidan oshadi', new.qator_id using errcode = '23514';
  end if;
  return new;
end $$;
comment on function public._t2_sub_topshiriq_qamrov_qorovul() is 'versiya: tarix - qator hajmi id bo''yicha.';
drop trigger if exists t2_sub_topshiriq_qamrov_qorovul on public.t2_sub_topshiriq;
create trigger t2_sub_topshiriq_qamrov_qorovul before insert or update or delete on public.t2_sub_topshiriq
  for each row execute function public._t2_sub_topshiriq_qamrov_qorovul();

-- F-2 dan qurilgan akt qatorlari qo'lda o'zgarmaydi; qamrov qatoriga (akt_summa=f2) qo'lda akt yozilmaydi - jami F-2 dan olinadi.
create or replace function public._t2_sub_akt_qator_f2_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_f2 bigint; v_qulf boolean;
begin
  if coalesce(current_setting('t2.sub_f2', true), '') = '1' then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'UPDATE' and new.hajm is not distinct from old.hajm and new.topshiriq_id = old.topshiriq_id and new.sub_akt_id = old.sub_akt_id then return new; end if;
  select s.f2_akt_id into v_f2 from public.t2_sub_akt s where s.id = case when tg_op = 'DELETE' then old.sub_akt_id else new.sub_akt_id end;
  if v_f2 is not null then
    raise exception 'SUB_AKT_F2_QULF: F-2 dan yuborilgan akt qatorlari F-2 orqali o''zgartiriladi' using errcode = '42501';
  end if;
  if tg_op <> 'DELETE' then
    select coalesce(c.sozlama->>'akt_summa', 'f2') = 'f2' into v_qulf
      from public.t2_sub_topshiriq t join public.t2_sub_qamrov c on c.id = t.qamrov_id where t.id = new.topshiriq_id;
    if v_qulf then raise exception 'SUB_AKT_FAQAT_F2: bu ish bo''yicha akt F-2 dan «BP ga yuborish» orqali yuboriladi' using errcode = '42501'; end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists t2_sub_akt_qator_f2_qorovul on public.t2_sub_akt_qator;
create trigger t2_sub_akt_qator_f2_qorovul before insert or update or delete on public.t2_sub_akt_qator
  for each row execute function public._t2_sub_akt_qator_f2_qorovul();

-- 3. Yordamchilar
-- Pul qoidalari parametrlari (egasi 26.12 «ha»). Qo'llab-quvvatlanmagan qiymat rad etiladi.
create or replace function public._t2_sub_sozlama_v1(p_sozlama jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare s jsonb;
begin
  s := jsonb_build_object('birlik_yaxlit', true, 'akt_summa', 'f2', 'sp_smeta_narxi', true, 'genpodryad_ushlanma_foiz', null,
         'material_avto_ushlanma', false, 'tolov_buyurtmachiga_bogliq', false, 'imzodan_keyin', 'qoshimcha_kelishuv') || coalesce(p_sozlama, '{}'::jsonb);
  if jsonb_typeof(s->'birlik_yaxlit') <> 'boolean' or jsonb_typeof(s->'sp_smeta_narxi') <> 'boolean' or s->>'akt_summa' not in ('f2', 'hajm_narx')
     or jsonb_typeof(s->'genpodryad_ushlanma_foiz') <> 'null' or s->'material_avto_ushlanma' <> 'false'::jsonb
     or s->'tolov_buyurtmachiga_bogliq' <> 'false'::jsonb or s->>'imzodan_keyin' <> 'qoshimcha_kelishuv' then
    return null;
  end if;
  return s;
end $$;

-- SP kelishilgan ustama foizlari (oyna obyekt podvali): foiz usulida param.foizlar, koef/birlik da hammasi 0; НДС = shartnoma QQS i.
create or replace function public._t2_sub_qamrov_nk_v1(p_usul text, p_param jsonb, p_qqs numeric) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_object_agg(k, case when k = 'НДС' then p_qqs
                                  when p_usul = 'foiz' then coalesce((p_param->'foizlar'->>k)::numeric, 0) else 0 end)
    from jsonb_object_keys(public.t2_nakrutka_default_v1()) k
$$;

create or replace function public._t2_sub_param_xato(p_usul text, p_param jsonb) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare r record;
begin
  if p_usul = 'koef' then
    if jsonb_typeof(p_param->'k') is distinct from 'number' or (p_param->>'k')::numeric <= 0 or (p_param->>'k')::numeric > 10 then return 'k: 0 dan katta, 10 gacha son'; end if;
  elsif p_usul = 'foiz' then
    if jsonb_typeof(p_param->'foizlar') is distinct from 'object' then return 'foizlar: obyekt'; end if;
    for r in select key, value from jsonb_each(p_param->'foizlar') loop
      if r.key = 'НДС' or not public.t2_nakrutka_default_v1() ? r.key then return 'noma''lum foiz kodi: ' || r.key; end if;
      if jsonb_typeof(r.value) <> 'number' or r.value::text::numeric < 0 or r.value::text::numeric > 100 then return 'foiz 0..100: ' || r.key; end if;
    end loop;
  end if;
  return null;
end $$;

-- Ajratma qatorlarini SP narxida qurish. Kirish: [{qator_id|bolim_id, hajm?, ulush_foiz?, narx?}] (narx faqat 'birlik' usulida).
-- Natija: {ok, qatorlar:[...]} - qatorlarda BP smeta narxi YOZILMAYDI (koef/foiz da faqat undan hosil bo'lgan SP narxi).
create or replace function public._t2_sub_qamrov_qur_v1(
  p_gc bigint, p_sub bigint, p_obyekt_id bigint, p_usul text, p_param jsonb, p_sozlama jsonb, p_kir jsonb, p_qamrov_id bigint, p_narx_shart boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_bad jsonb; v_out jsonb := '[]'::jsonb; r record; c record; v_bolalar jsonb; v_hajm numeric; v_ulush numeric; v_narx numeric; v_birlik numeric;
  v_jami numeric; v_bch numeric; v_yax boolean := (p_sozlama->>'birlik_yaxlit')::boolean; v_bola_soni integer; v_norma numeric;
begin
  if p_kir is null or jsonb_typeof(p_kir) <> 'array' or jsonb_array_length(p_kir) = 0 then
    return jsonb_build_object('ok', false, 'code', 'BOSH', 'error', 'Ajratiladigan qator yo''q');
  end if;
  drop table if exists _t2_sub_qur;
  create temp table _t2_sub_qur on commit drop as
  with recursive kir as (
    select nullif(e->>'qator_id', '')::bigint as qator_id, nullif(e->>'bolim_id', '')::bigint as bolim_id,
           nullif(e->>'hajm', '')::numeric as hajm, nullif(e->>'ulush_foiz', '')::numeric as ulush, nullif(e->>'narx', '')::numeric as narx
      from jsonb_array_elements(p_kir) e
  ), d(id, tur, ulush, narx) as (
    select q.id, q.tur, k.ulush, k.narx from kir k join public.t2_qator q on q.id = k.bolim_id and q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
    union all
    select x.id, x.tur, d.ulush, d.narx from d join public.t2_qator x on x.ota_id = d.id and x.obyekt_id = p_obyekt_id and x.versiya_holat = 'faol'
     where d.tur not in ('bl', 'mat', 'ob')
  )
  select distinct on (z.qator_id) z.qator_id, z.hajm, z.ulush, z.narx from (
    select qator_id, hajm, ulush, narx, 1 as ustun from kir where qator_id is not null
    union all
    select d.id, null, d.ulush, d.narx, 2 from d join public.t2_qator q on q.id = d.id where d.tur in ('bl', 'mat', 'ob') and coalesce(q.hajm, 0) > 0
  ) z order by z.qator_id, z.ustun;

  if not exists (select 1 from _t2_sub_qur) then return jsonb_build_object('ok', false, 'code', 'BOSH', 'error', 'Ajratiladigan qator yo''q'); end if;

  select jsonb_agg(jsonb_build_object('qator_id', z.qator_id, 'sabab', z.sabab, 'qolgan_hajm', z.qolgan)) into v_bad from (
    select k.qator_id, x.qolgan,
      case when q.id is null or q.obyekt_id <> p_obyekt_id or q.kompaniya_id <> p_gc or q.versiya_holat <> 'faol' then 'QATOR_BEGONA'
           when q.tur not in ('bl', 'mat', 'ob') then 'TUR'
           when exists (with recursive u(id, ota_id, tur) as (
                          select p.id, p.ota_id, p.tur from public.t2_qator p where p.id = q.ota_id and p.versiya_holat = 'faol'
                          union all select p.id, p.ota_id, p.tur from u join public.t2_qator p on p.id = u.ota_id and p.versiya_holat = 'faol')
                        select 1 from u where u.tur in ('bl', 'mat', 'ob')) then 'QATOR_ICHKI'
           when coalesce(q.hajm, 0) <= 0 then 'HAJM'
           when k.ulush is not null and (k.ulush <= 0 or k.ulush > 100) then 'ULUSH'
           when coalesce(k.hajm, round(q.hajm * coalesce(k.ulush, 100) / 100, 6)) <= 0 then 'HAJM'
           when k.narx < 0 then 'NARX_MANFIY'
           when exists (select 1 from public.t2_sub_topshiriq t where t.qator_id = q.id and t.sub_kompaniya_id = p_sub and t.holat = 'faol') then 'QATOR_BAND'
           when coalesce(k.hajm, round(q.hajm * coalesce(k.ulush, 100) / 100, 6)) > x.qolgan + 0.000001 then 'HAJM_ORTIQ'
      end as sabab
    from _t2_sub_qur k
    left join public.t2_qator q on q.id = k.qator_id
    cross join lateral (
      -- qolgan = smeta - faol ajratmalar - boshqa yuborilgan (javob kutayotgan) takliflar
      select q.hajm
        - coalesce((select sum(t.hajm) from public.t2_sub_topshiriq t where t.qator_id = k.qator_id and t.holat = 'faol'), 0)
        - coalesce((select sum((e->>'hajm')::numeric) from public.t2_sub_qamrov m
                      join public.t2_sub_qamrov_versiya v on v.qamrov_id = m.id and v.raqam = m.versiya
                     cross join lateral jsonb_array_elements(v.qatorlar) e
                     where m.obyekt_id = p_obyekt_id and m.holat in ('taklif', 'qarshi') and m.id is distinct from p_qamrov_id
                       and (e->>'qator_id')::bigint = k.qator_id), 0) as qolgan) x
  ) z where z.sabab is not null;
  if v_bad is not null then
    return jsonb_build_object('ok', false, 'code', 'QATOR_NOTOGRI', 'error', 'Ba''zi qatorlarni ajratib bo''lmaydi', 'qatorlar', v_bad);
  end if;

  for r in
    select k.qator_id, k.hajm as kir_hajm, k.ulush, k.narx as kir_narx, q.hajm as smeta_hajm, q.narx as smeta_narx, q.tur, q.kod, q.nom, q.birlik, q.kat,
           q.transport_usul, q.tartib, q.ota_id,
           (with recursive u(ota_id, tur, nom) as (
              select p.ota_id, p.tur, p.nom from public.t2_qator p where p.id = q.ota_id and p.versiya_holat = 'faol'
              union all select p.ota_id, p.tur, p.nom from u join public.t2_qator p on p.id = u.ota_id and p.versiya_holat = 'faol' where u.tur <> 'rz')
            select u.nom from u where u.tur = 'rz' limit 1) as bolim
      from _t2_sub_qur k join public.t2_qator q on q.id = k.qator_id and q.versiya_holat = 'faol'
     order by q.tartib, q.id
  loop
    v_hajm := coalesce(r.kir_hajm, round(r.smeta_hajm * coalesce(r.ulush, 100) / 100, 6));
    v_ulush := v_hajm / r.smeta_hajm;
    v_birlik := case when p_usul = 'birlik' then public._t2_r2_v1(r.kir_narx, v_yax) end;
    v_bolalar := '[]'::jsonb; v_jami := 0; v_bola_soni := 0;
    for c in
      with recursive d(id) as (
        select x.id from public.t2_qator x where x.ota_id = r.qator_id and x.versiya_holat = 'faol'
        union all select x.id from d join public.t2_qator x on x.ota_id = d.id and x.versiya_holat = 'faol'
      )
      select x.id, x.tur, x.kod, x.nom, x.birlik, x.kat, x.transport_usul, x.hajm, x.narx, x.norma, x.tartib
        from d join public.t2_qator x on x.id = d.id and x.versiya_holat = 'faol' order by x.tartib, x.id
    loop
      v_bola_soni := v_bola_soni + 1;
      v_bch := coalesce(c.hajm * v_ulush, c.norma * v_hajm);
      v_norma := coalesce(c.norma, c.hajm / r.smeta_hajm);
      v_narx := case p_usul when 'koef' then public._t2_r2_v1(c.narx * (p_param->>'k')::numeric, v_yax) when 'foiz' then c.narx else 0 end;
      if v_narx is null then
        return jsonb_build_object('ok', false, 'code', 'NARX_YOQ', 'error', 'Smetada narxi yo''q resurs bor - bu usulda narx hisoblab bo''lmaydi', 'qator_id', r.qator_id, 'resurs_id', c.id);
      end if;
      v_bolalar := v_bolalar || jsonb_build_object('qator_id', c.id, 'tur', c.tur, 'kod', c.kod, 'nom', c.nom, 'birlik', c.birlik, 'kat', c.kat,
        'transport_usul', c.transport_usul, 'norma', v_norma, 'hajm', v_bch, 'narx', v_narx, 'summa', public._t2_r2_v1(v_bch * v_narx, true));
      v_jami := v_jami + coalesce(public._t2_r2_v1(v_bch * v_narx, true), 0);
    end loop;

    v_narx := null;
    if p_usul = 'birlik' then
      if v_birlik is null and p_narx_shart then
        return jsonb_build_object('ok', false, 'code', 'NARX_KERAK', 'error', 'Har ish qatoriga narx kiriting', 'qator_id', r.qator_id);
      end if;
      if v_bola_soni = 0 then v_narx := v_birlik;
      else
        v_bolalar := v_bolalar || jsonb_build_object('qator_id', null, 'tur', 'rs', 'kod', null, 'nom', 'Согласованная цена работ', 'birlik', r.birlik,
          'kat', 'ЧЕЛ', 'transport_usul', null, 'norma', 1, 'hajm', v_hajm, 'narx', v_birlik, 'summa', public._t2_r2_v1(v_hajm * v_birlik, true));
      end if;
      v_jami := public._t2_r2_v1(v_hajm * v_birlik, true);
    elsif v_bola_soni = 0 then
      v_narx := case p_usul when 'koef' then public._t2_r2_v1(r.smeta_narx * (p_param->>'k')::numeric, v_yax) else r.smeta_narx end;
      if v_narx is null then
        return jsonb_build_object('ok', false, 'code', 'NARX_YOQ', 'error', 'Smetada narxi yo''q qator bor - bu usulda narx hisoblab bo''lmaydi', 'qator_id', r.qator_id);
      end if;
      v_jami := public._t2_r2_v1(v_hajm * v_narx, true);
    end if;
    v_out := v_out || jsonb_build_object('qator_id', r.qator_id, 'hajm', v_hajm, 'bolim', r.bolim, 'tur', r.tur, 'kod', r.kod, 'nom', r.nom, 'birlik', r.birlik,
      'kat', r.kat, 'transport_usul', r.transport_usul, 'narx', v_narx, 'birlik_narx', v_birlik,
      'ish_narx', case when p_usul = 'birlik' then v_birlik else public._t2_r2_v1(v_jami / v_hajm, v_yax) end,
      'summa', v_jami, 'bolalar', v_bolalar);
  end loop;
  return jsonb_build_object('ok', true, 'qatorlar', v_out);
end $$;
comment on function public._t2_sub_qamrov_qur_v1(bigint, bigint, bigint, text, jsonb, jsonb, jsonb, bigint, boolean) is 'versiya: faqat faol smeta qatorlari ajratiladi (versiya_holat = faol).';

-- SMETA domeni: oyna obyektga qatorlarni yozish. FAQAT SP narxlari (versiya snapshotidan); BP narxi/ustamasi/mijoz ma'lumoti ko'chmaydi.
create or replace function public.t2_smeta_sub_oyna_qator_v1(p_obyekt_id bigint, p_kompaniya_id bigint, p_qatorlar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r jsonb; c jsonb; v_bolim jsonb := '{}'::jsonb; v_ota bigint; v_id bigint; v_cid bigint; v_t integer := 0; v_xar jsonb := '{}'::jsonb; v_ish jsonb := '{}'::jsonb;
begin
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    raise exception 'SUB_OYNA_OBYEKT' using errcode = '22023';
  end if;
  if exists (select 1 from public.t2_qator q where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol') then
    raise exception 'SUB_OYNA_BOSH_EMAS' using errcode = '22023';
  end if;
  for r in select value from jsonb_array_elements(p_qatorlar) loop
    v_ota := null;
    if r->>'bolim' is not null then
      v_ota := (v_bolim->>(r->>'bolim'))::bigint;
      if v_ota is null then
        v_t := v_t + 1;
        insert into public.t2_qator (obyekt_id, kompaniya_id, tur, nom, tartib, daraja, versiya_holat)
        values (p_obyekt_id, p_kompaniya_id, 'rz', r->>'bolim', v_t, 0, 'faol') returning id into v_ota;
        v_bolim := v_bolim || jsonb_build_object(r->>'bolim', v_ota);
      end if;
    end if;
    v_t := v_t + 1;
    insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, transport_usul, tartib, daraja, versiya_holat)
    values (p_obyekt_id, p_kompaniya_id, v_ota, r->>'tur', r->>'kod', r->>'nom', r->>'birlik', (r->>'hajm')::numeric, (r->>'narx')::numeric,
            case when r->>'narx' is not null then (r->>'summa')::numeric end, r->>'kat', r->>'transport_usul', v_t, 1, 'faol')
    returning id into v_id;
    v_ish := v_ish || jsonb_build_object(r->>'qator_id', v_id);
    v_xar := v_xar || jsonb_build_object(v_id::text, jsonb_build_object('ish', true, 'narx', (r->>'narx')::numeric));
    for c in select value from jsonb_array_elements(r->'bolalar') loop
      v_t := v_t + 1;
      insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, norma, transport_usul, tartib, daraja, versiya_holat)
      values (p_obyekt_id, p_kompaniya_id, v_id, c->>'tur', c->>'kod', c->>'nom', c->>'birlik', (c->>'hajm')::numeric, (c->>'narx')::numeric,
              (c->>'summa')::numeric, c->>'kat', (c->>'norma')::numeric, c->>'transport_usul', v_t, 2, 'faol')
      returning id into v_cid;
      v_xar := v_xar || jsonb_build_object(v_cid::text, jsonb_build_object('ish', false, 'ota', v_id, 'narx', (c->>'narx')::numeric,
                 'nisbat', (c->>'hajm')::numeric / (r->>'hajm')::numeric));
    end loop;
  end loop;
  return jsonb_build_object('ok', true, 'xarita', v_xar, 'ish', v_ish);
end $$;

-- Imzo: SP kompaniyasida oyna obyekt + qatorlar + podval + BP tomonidagi topshiriq yozuvlari. Idempotent (bitta tranzaksiya, qamrov bir marta imzolanadi).
create or replace function public._t2_sub_oyna_yarat_v1(p_qamrov_id bigint, p_sp_actor bigint)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.t2_sub_qamrov; v public.t2_sub_qamrov_versiya; v_ob jsonb; v_oid bigint; v_q jsonb; v_nk jsonb; v_pod jsonb; v_res jsonb; v_nom text; r jsonb;
begin
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id for update;
  if m.oyna_obyekt_id is not null then return m.oyna_obyekt_id; end if;
  select * into v from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = m.versiya;
  select o.nom into v_nom from public.t2_obyekt o where o.id = m.obyekt_id;
  v_ob := public.t2_obyekt_yarat_v1(m.sub_kompaniya_id, p_sp_actor, null, v_nom || ' (subpudrat ' || m.id::text || ')', md5('sub_oyna:' || m.id::text)::uuid);
  if not coalesce((v_ob->>'ok')::boolean, false) then raise exception 'SUB_OYNA_OBYEKT_YARATILMADI: %', v_ob->>'code' using errcode = 'P0001'; end if;
  v_oid := (v_ob->>'obyekt_id')::bigint;
  v_q := public.t2_smeta_sub_oyna_qator_v1(v_oid, m.sub_kompaniya_id, v.qatorlar);
  v_nk := public._t2_sub_qamrov_nk_v1(m.usul, v.param, m.qqs_foiz);
  select jsonb_agg(jsonb_build_object('kod', 'sub' || e.n::text, 'nom', e.key, 'tur', 'foiz', 'manba', 'smeta', 'koefKod', e.key, 'foiz', e.value) order by e.n)
    into v_pod from jsonb_each(v_nk) with ordinality e(key, value, n);
  v_res := public.t2_nakrutka_podval_saqla_v1(m.sub_kompaniya_id, v_oid, null, 'Subpudrat kelishuvi', v_pod, null, null, md5('sub_oyna_podval:' || m.id::text)::uuid, 'actor:' || p_sp_actor::text);
  if not coalesce((v_res->>'ok')::boolean, false) then raise exception 'SUB_OYNA_PODVAL: %', v_res using errcode = 'P0001'; end if;
  for r in select value from jsonb_array_elements(v.qatorlar) loop
    insert into public.t2_sub_topshiriq (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, shartnoma_id, hajm, narx, qqs_foiz, kim_actor, qamrov_id, oyna_qator_id)
    values (m.kompaniya_id, m.sub_kompaniya_id, m.aloqa_id, m.obyekt_id, (r->>'qator_id')::bigint, m.shartnoma_id, (r->>'hajm')::numeric, (r->>'ish_narx')::numeric,
            m.qqs_foiz, m.kim_actor, m.id, (v_q->'ish'->>(r->>'qator_id'))::bigint);
  end loop;
  update public.t2_sub_qamrov set oyna_obyekt_id = v_oid, oyna_xarita = v_q->'xarita', holat = 'imzolangan', yangilandi = now() where id = m.id;
  update public.t2_sub_qamrov_versiya set holat = 'qabul' where id = v.id;
  return v_oid;
end $$;

-- 4. BP: qoralama saqlash (yaratish yoki yangilash)
create or replace function public.t2_sub_qamrov_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint, p_usul text, p_param jsonb, p_qatorlar jsonb,
  p_qqs_foiz numeric default null, p_qamrov_id bigint default null, p_shartnoma_id bigint default null, p_sozlama jsonb default null,
  p_izoh text default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v_sub bigint; v_s jsonb; v_x text; v_b jsonb; v_id bigint; v_qqs numeric;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is not null and p_qamrov_id is null then
    select * into m from public.t2_sub_qamrov where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id, 'versiya', m.versiya, 'holat', m.holat); end if;
  end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi');
  end if;
  v_sub := public._t2_sub_qarshi_sub(p_aloqa_id, p_kompaniya_id);
  if v_sub is null then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Faol subpudratchi aloqasi topilmadi'); end if;
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ', 'error', 'Shartnoma topilmadi');
  end if;
  if coalesce(p_usul, '') not in ('koef', 'birlik', 'foiz') then return jsonb_build_object('ok', false, 'code', 'USUL_NOTOGRI', 'error', 'usul: koef | birlik | foiz'); end if;
  v_qqs := coalesce(p_qqs_foiz, 12);
  if v_qqs < 0 or v_qqs > 100 then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI', 'error', 'QQS foizi 0 dan 100 gacha'); end if;
  v_s := public._t2_sub_sozlama_v1(p_sozlama);
  if v_s is null then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_QOLLANMAYDI', 'error', 'Bu sozlama qiymati hali qo''llab-quvvatlanmaydi'); end if;
  if p_usul <> 'birlik' and not (v_s->>'sp_smeta_narxi')::boolean then
    return jsonb_build_object('ok', false, 'code', 'NARX_KORINMASLIK', 'error', 'SP smeta narxidan hosil bo''lgan narxni ko''rmasa, faqat birlik narx usuli mumkin');
  end if;
  v_x := public._t2_sub_param_xato(p_usul, coalesce(p_param, '{}'::jsonb));
  if v_x is not null then return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', v_x); end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_sub_obyekt:' || p_obyekt_id::text, 0));
  if p_qamrov_id is not null then
    select * into m from public.t2_sub_qamrov where id = p_qamrov_id and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi'); end if;
    if m.holat = 'imzolangan' then return jsonb_build_object('ok', false, 'code', 'IMZOLANGAN', 'error', 'Imzolangan qamrov faqat qo''shimcha kelishuv bilan o''zgaradi'); end if;
    if m.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Yuborilgan qamrovni tahrirlab bo''lmaydi'); end if;
    if m.obyekt_id <> p_obyekt_id or m.sub_kompaniya_id <> v_sub then
      return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Obyekt va subpudratchi o''zgarmaydi - yangi qamrov oching');
    end if;
  end if;
  v_b := public._t2_sub_qamrov_qur_v1(p_kompaniya_id, v_sub, p_obyekt_id, p_usul, coalesce(p_param, '{}'::jsonb), v_s, p_qatorlar, p_qamrov_id, false);
  if not (v_b->>'ok')::boolean then return v_b; end if;
  if p_qamrov_id is null then
    insert into public.t2_sub_qamrov (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, shartnoma_id, usul, sozlama, qqs_foiz, operation_id, kim_actor)
    values (p_kompaniya_id, v_sub, p_aloqa_id, p_obyekt_id, p_shartnoma_id, p_usul, v_s, v_qqs, p_operation_id, p_actor_id) returning id into v_id;
    insert into public.t2_sub_qamrov_versiya (qamrov_id, raqam, kim_tomon, param, qatorlar, izoh, kim_actor)
    values (v_id, 1, 'bp', coalesce(p_param, '{}'::jsonb), v_b->'qatorlar', nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id);
  else
    v_id := m.id;
    update public.t2_sub_qamrov set aloqa_id = p_aloqa_id, shartnoma_id = p_shartnoma_id, usul = p_usul, sozlama = v_s, qqs_foiz = v_qqs, kim_actor = p_actor_id, yangilandi = now() where id = v_id;
    update public.t2_sub_qamrov_versiya set param = coalesce(p_param, '{}'::jsonb), qatorlar = v_b->'qatorlar', izoh = nullif(btrim(coalesce(p_izoh, '')), ''), kim_actor = p_actor_id
     where qamrov_id = v_id and raqam = m.versiya;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'versiya', coalesce(m.versiya, 1), 'holat', 'qoralama', 'qatorlar', v_b->'qatorlar');
end $$;

-- 5. BP: taklif yuborish
create or replace function public.t2_sub_qamrov_yubor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v public.t2_sub_qamrov_versiya; v_b jsonb; v_kir jsonb; v_g jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_obyekt:' || m.obyekt_id::text, 0));
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id for update;
  select * into v from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = m.versiya;
  if m.holat = 'taklif' and p_operation_id is not null and v.operation_id = p_operation_id then
    return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id, 'versiya', m.versiya, 'holat', m.holat);
  end if;
  if m.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat qoralama yuboriladi'); end if;
  if public._t2_sub_qarshi_sub(m.aloqa_id, p_kompaniya_id) is distinct from m.sub_kompaniya_id then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Faol subpudratchi aloqasi topilmadi');
  end if;
  select jsonb_agg(jsonb_build_object('qator_id', e->'qator_id', 'hajm', e->'hajm', 'narx', e->'birlik_narx')) into v_kir from jsonb_array_elements(v.qatorlar) e;
  v_b := public._t2_sub_qamrov_qur_v1(m.kompaniya_id, m.sub_kompaniya_id, m.obyekt_id, m.usul, v.param, m.sozlama, v_kir, m.id, true);
  if not (v_b->>'ok')::boolean then return v_b; end if;
  -- Ko'rinish: SP ga obyekt doirasida 'sub_ish' va 'tolov_holati' (mavjud tomonlar yo'li orqali, faqat hali berilmagan bo'lsa -
  -- tomon ruxsatini boss/direktor/rahbar beradi; berilgandan keyin PTO ham yubora oladi).
  if not (public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'sub_ish', 'korish', m.obyekt_id)
          and public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'tolov_holati', 'korish', m.obyekt_id)) then
  v_g := public.t2_tomon_grant_saqla_v1(p_actor_id, p_kompaniya_id, m.aloqa_id, jsonb_build_array(
    jsonb_build_object('resurs', 'sub_ish', 'amallar', jsonb_build_array('korish'), 'obyekt_id', m.obyekt_id),
    jsonb_build_object('resurs', 'tolov_holati', 'amallar', jsonb_build_array('korish'), 'obyekt_id', m.obyekt_id)));
    if not coalesce((v_g->>'ok')::boolean, false) then return v_g; end if;
  end if;
  update public.t2_sub_qamrov_versiya set holat = 'yuborilgan', qatorlar = v_b->'qatorlar', xesh = md5((v_b->'qatorlar')::text || v.param::text), operation_id = p_operation_id, kim_actor = p_actor_id where id = v.id;
  update public.t2_sub_qamrov set holat = 'taklif', yangilandi = now() where id = m.id;
  return jsonb_build_object('ok', true, 'id', m.id, 'versiya', m.versiya, 'holat', 'taklif');
end $$;

-- 6. Javob: kim navbatida bo'lsa o'sha. taklif -> SP; qarshi -> BP. qabul | qarshi | rad
create or replace function public.t2_sub_qamrov_javob_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint, p_versiya integer, p_javob text,
  p_param jsonb default null, p_narxlar jsonb default null, p_izoh text default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.t2_sub_qamrov; v public.t2_sub_qamrov_versiya; v_bp boolean; v_b jsonb; v_kir jsonb; v_param jsonb; v_x text; v_sp_actor bigint; v_oid bigint; v_holat text; v_old record;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  if not found or (m.sub_kompaniya_id = p_kompaniya_id and m.holat = 'qoralama') then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi');
  end if;
  v_bp := (m.kompaniya_id = p_kompaniya_id);
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_obyekt:' || m.obyekt_id::text, 0));
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id for update;
  if p_operation_id is not null then
    select x.raqam into v_old from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.operation_id = p_operation_id and x.kim_actor = p_actor_id;
    if found then return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id, 'versiya', m.versiya, 'holat', m.holat, 'oyna_obyekt_id', case when not v_bp then m.oyna_obyekt_id end); end if;
  end if;
  if m.holat = 'imzolangan' and p_javob = 'qabul' and p_versiya = m.versiya then
    return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id, 'versiya', m.versiya, 'holat', m.holat, 'oyna_obyekt_id', case when not v_bp then m.oyna_obyekt_id end);
  end if;
  if m.holat not in ('taklif', 'qarshi') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Javob kutilayotgan taklif yo''q'); end if;
  if (m.holat = 'qarshi') is distinct from v_bp then return jsonb_build_object('ok', false, 'code', 'NAVBAT_EMAS', 'error', 'Hozir qarshi tomonning navbati'); end if;
  if p_versiya is distinct from m.versiya then return jsonb_build_object('ok', false, 'code', 'ESKIRGAN', 'error', 'Taklif o''zgargan - yangilang', 'versiya', m.versiya); end if;
  if public._t2_sub_qarshi_sub(m.aloqa_id, m.kompaniya_id) is distinct from m.sub_kompaniya_id then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Aloqa faol emas');
  end if;
  select * into v from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = m.versiya;

  if p_javob = 'rad' then
    update public.t2_sub_qamrov_versiya set holat = 'rad', izoh = coalesce(nullif(btrim(coalesce(p_izoh, '')), ''), izoh) where id = v.id;
    update public.t2_sub_qamrov set holat = 'rad', yangilandi = now() where id = m.id;
    return jsonb_build_object('ok', true, 'id', m.id, 'versiya', m.versiya, 'holat', 'rad');
  end if;

  if p_javob = 'qabul' then
    -- Ikki tomon rozi: joriy versiyani taklif qilgan tomon + hozir qabul qilayotgan. SP aktori: SP qabul qilsa o'zi, BP qabul qilsa qarshi taklif muallifi.
    v_sp_actor := case when v_bp then v.kim_actor else p_actor_id end;
    if exists (select 1 from jsonb_array_elements(v.qatorlar) e
                where not exists (select 1 from public.t2_qator q where q.id = (e->>'qator_id')::bigint and q.obyekt_id = m.obyekt_id and q.versiya_holat = 'faol')) then
      return jsonb_build_object('ok', false, 'code', 'SMETA_OZGARGAN', 'error', 'Smeta versiyasi o''zgargan - taklifni qayta tuzing');
    end if;
    begin
      perform set_config('t2.sub_qamrov', '1', true);
      v_oid := public._t2_sub_oyna_yarat_v1(m.id, v_sp_actor);
      perform set_config('t2.sub_qamrov', '', true);
    exception
      when check_violation then return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ', 'error', 'Qator hajmi boshqa subpudratchilarga ajratib bo''lingan');
      when unique_violation then return jsonb_build_object('ok', false, 'code', 'QATOR_BAND', 'error', 'Qator bu subpudratchiga allaqachon ajratilgan');
      when insufficient_privilege then return jsonb_build_object('ok', false, 'code', 'ROL_OBYEKT', 'error', 'Subpudratchi tomonida obyekt ochish huquqi bor xodim (admin, boss, direktor, PTO) qabul qilishi kerak');
    end;
    return jsonb_build_object('ok', true, 'id', m.id, 'versiya', m.versiya, 'holat', 'imzolangan', 'oyna_obyekt_id', case when not v_bp then v_oid end);
  end if;

  if p_javob <> 'qarshi' then return jsonb_build_object('ok', false, 'code', 'JAVOB_NOTOGRI', 'error', 'javob: qabul | qarshi | rad'); end if;
  if p_narxlar is not null and (m.usul <> 'birlik' or jsonb_typeof(p_narxlar) <> 'array') then
    return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', 'narxlar faqat birlik usulida: [{qator_id, narx}]');
  end if;
  v_param := coalesce(p_param, v.param);
  v_x := public._t2_sub_param_xato(m.usul, v_param);
  if v_x is not null then return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', v_x); end if;
  select jsonb_agg(jsonb_build_object('qator_id', e->'qator_id', 'hajm', e->'hajm',
           'narx', coalesce((select n->'narx' from jsonb_array_elements(coalesce(p_narxlar, '[]'::jsonb)) n where n->>'qator_id' = e->>'qator_id' limit 1), e->'birlik_narx')))
    into v_kir from jsonb_array_elements(v.qatorlar) e;
  v_b := public._t2_sub_qamrov_qur_v1(m.kompaniya_id, m.sub_kompaniya_id, m.obyekt_id, m.usul, v_param, m.sozlama, v_kir, m.id, true);
  if not (v_b->>'ok')::boolean then return v_b; end if;
  if md5((v_b->'qatorlar')::text || v_param::text) = v.xesh then
    return jsonb_build_object('ok', false, 'code', 'OZGARISH_YOQ', 'error', 'Qarshi taklifda o''zgarish yo''q - qabul qiling yoki narxni o''zgartiring');
  end if;
  update public.t2_sub_qamrov_versiya set holat = 'eskirdi' where id = v.id;
  insert into public.t2_sub_qamrov_versiya (qamrov_id, raqam, kim_tomon, holat, param, qatorlar, xesh, izoh, kim_actor, operation_id)
  values (m.id, m.versiya + 1, case when v_bp then 'bp' else 'sp' end, 'yuborilgan', v_param, v_b->'qatorlar', md5((v_b->'qatorlar')::text || v_param::text),
          nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id, p_operation_id);
  v_holat := case when v_bp then 'taklif' else 'qarshi' end;
  update public.t2_sub_qamrov set versiya = m.versiya + 1, holat = v_holat, yangilandi = now() where id = m.id;
  return jsonb_build_object('ok', true, 'id', m.id, 'versiya', m.versiya + 1, 'holat', v_holat);
end $$;
comment on function public.t2_sub_qamrov_javob_v1(bigint, bigint, bigint, integer, text, jsonb, jsonb, text, uuid) is 'versiya: faqat faol qatorlar (versiya_holat = faol).';

create or replace function public.t2_sub_qamrov_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi'); end if;
  if m.holat = 'bekor' then return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id, 'holat', 'bekor'); end if;
  if m.holat = 'imzolangan' then return jsonb_build_object('ok', false, 'code', 'IMZOLANGAN', 'error', 'Imzolangan qamrov bekor qilinmaydi - qo''shimcha kelishuv kerak'); end if;
  update public.t2_sub_qamrov set holat = 'bekor', yangilandi = now() where id = m.id;
  return jsonb_build_object('ok', true, 'id', m.id, 'holat', 'bekor');
end $$;

-- 7. O'qish (ikki tomon). SP qoralamani ko'rmaydi; javobda faqat SP narxlari.
create or replace function public.t2_sub_qamrov_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(z.r order by z.id desc), '[]'::jsonb) into v from (
    select m.id, jsonb_build_object('id', m.id, 'tomon', case when m.kompaniya_id = p_kompaniya_id then 'bp' else 'sp' end,
             'bp_nom', kg.nom, 'sp_nom', ks.nom, 'aloqa_id', m.aloqa_id,
             'obyekt_id', case when m.kompaniya_id = p_kompaniya_id then m.obyekt_id end, 'obyekt_nom', o.nom,
             'oyna_obyekt_id', case when m.sub_kompaniya_id = p_kompaniya_id then m.oyna_obyekt_id end,
             'usul', m.usul, 'qqs_foiz', m.qqs_foiz, 'holat', m.holat, 'versiya', m.versiya,
             'mening_navbatim', (m.holat = 'taklif' and m.sub_kompaniya_id = p_kompaniya_id) or (m.holat in ('qoralama', 'qarshi') and m.kompaniya_id = p_kompaniya_id),
             'yangilandi', m.yangilandi) as r
      from public.t2_sub_qamrov m
      join public.t2_obyekt o on o.id = m.obyekt_id
      join public.t2_kompaniya kg on kg.id = m.kompaniya_id
      join public.t2_kompaniya ks on ks.id = m.sub_kompaniya_id
     where m.kompaniya_id = p_kompaniya_id or (m.sub_kompaniya_id = p_kompaniya_id and m.holat <> 'qoralama'
             and exists (select 1 from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.holat <> 'qoralama'))
     order by m.id desc limit 200) z;
  return jsonb_build_object('ok', true, 'qamrovlar', v);
end $$;

create or replace function public.t2_sub_qamrov_tafsilot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v_bp boolean; v_v jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  v_bp := found and m.kompaniya_id = p_kompaniya_id;
  if not found or (not v_bp and not exists (select 1 from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.holat <> 'qoralama')) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('raqam', x.raqam, 'kim_tomon', x.kim_tomon, 'holat', x.holat, 'param', x.param, 'qatorlar', x.qatorlar,
           'izoh', x.izoh, 'vaqt', x.yaratildi) order by x.raqam), '[]'::jsonb)
    into v_v from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and (v_bp or x.holat <> 'qoralama');
  return jsonb_build_object('ok', true,
    'qamrov', jsonb_build_object('id', m.id, 'tomon', case when v_bp then 'bp' else 'sp' end, 'usul', m.usul, 'sozlama', m.sozlama, 'qqs_foiz', m.qqs_foiz,
      'holat', m.holat, 'versiya', m.versiya, 'obyekt_id', case when v_bp then m.obyekt_id end, 'obyekt_nom', (select nom from public.t2_obyekt where id = m.obyekt_id),
      'oyna_obyekt_id', case when not v_bp then m.oyna_obyekt_id end, 'shartnoma_id', m.shartnoma_id),
    'versiyalar', v_v);
end $$;

-- 8. BP marjasi (FAQAT BP): smeta to'g'ri narxi - subpudrat narxi, qator va razdel bo'yicha. Ustamali summani mijoz hisob-yadro bilan hisoblaydi (ikki nk qaytadi).
create or replace function public.t2_sub_qamrov_hisob_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v public.t2_sub_qamrov_versiya; v_q jsonb; v_r jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi'); end if;
  select * into v from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = m.versiya;
  with s as (
    select e.n, e.x->>'bolim' as bolim, (e.x->>'qator_id')::bigint as qator_id, (e.x->>'hajm')::numeric as hajm, (e.x->>'summa')::numeric as sp
      from jsonb_array_elements(v.qatorlar) with ordinality e(x, n)
  ), g as (
    select s.n, s.bolim, s.qator_id, s.hajm, s.sp, q.kod, q.nom, q.birlik,
           (with recursive d(id) as (
              select q.id union all select x.id from d join public.t2_qator x on x.ota_id = d.id and x.versiya_holat = 'faol')
            select case when count(*) filter (where b.summa is null and coalesce(b.hajm, 0) <> 0) = 0 then sum(b.summa) * (s.hajm / q.hajm) end
              from d join public.t2_qator b on b.id = d.id and b.versiya_holat = 'faol'
             where not exists (select 1 from public.t2_qator c where c.ota_id = b.id and c.versiya_holat = 'faol')) as bp
      from s join public.t2_qator q on q.id = s.qator_id and q.versiya_holat = 'faol'
  )
  select coalesce(jsonb_agg(jsonb_build_object('qator_id', g.qator_id, 'bolim', g.bolim, 'kod', g.kod, 'nom', g.nom, 'birlik', g.birlik, 'hajm', g.hajm,
           'bp_summa', g.bp, 'sp_summa', g.sp, 'marja', g.bp - g.sp) order by g.n), '[]'::jsonb) into v_q from g;
  select coalesce(jsonb_agg(jsonb_build_object('bolim', z.bolim, 'bp_summa', z.bp, 'sp_summa', z.sp, 'marja', z.bp - z.sp) order by z.bolim), '[]'::jsonb) into v_r
    from (select e->>'bolim' as bolim,
                 case when count(*) = count(e->>'bp_summa') then sum((e->>'bp_summa')::numeric) end as bp,
                 case when count(*) = count(e->>'sp_summa') then sum((e->>'sp_summa')::numeric) end as sp
            from jsonb_array_elements(v_q) e group by e->>'bolim') z;
  return jsonb_build_object('ok', true, 'id', m.id, 'versiya', m.versiya, 'holat', m.holat, 'qatorlar', v_q, 'razdellar', v_r,
    'bp_nk', public._t2_obyekt_nk_v1(m.obyekt_id)->'nk', 'sp_nk', public._t2_sub_qamrov_nk_v1(m.usul, v.param, m.qqs_foiz));
end $$;
comment on function public.t2_sub_qamrov_hisob_v1(bigint, bigint, bigint) is 'versiya: faqat faol smeta qatorlari (versiya_holat = faol).';

-- 9. SP: oyna obyektdagi tasdiqlangan F-2 ni BP ga yuborish -> t2_sub_akt (mavjud qabul yo'li). Akt jami = F-2 podvali (yadro _t2_f2_ustamali).
create or replace function public.t2_sub_f2_yubor_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint, p_f2_akt_id bigint, p_izoh text default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.t2_sub_qamrov; a public.t2_akt; s public.t2_sub_akt; v public.t2_sub_qamrov_versiya; v_bad jsonb; v_nk jsonb; v_pak jsonb; v_id bigint; v_res jsonb; v_f2 boolean;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and sub_kompaniya_id = p_kompaniya_id for update;
  if not found or m.holat <> 'imzolangan' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Imzolangan subpudrat topilmadi'); end if;
  select * into a from public.t2_akt where id = p_f2_akt_id and kompaniya_id = p_kompaniya_id and obyekt_id = m.oyna_obyekt_id and tur = 'f2';
  if not found then return jsonb_build_object('ok', false, 'code', 'F2_TOPILMADI', 'error', 'F-2 topilmadi'); end if;
  select * into s from public.t2_sub_akt where f2_akt_id = a.id and holat <> 'bekor' for update;
  if found and s.holat in ('yuborilgan', 'qabul') then
    return jsonb_build_object('ok', true, 'qayta', true, 'sub_akt_id', s.id, 'taqdim_id', s.taqdim_id, 'holat', s.holat, 'summa_qqs_siz', s.summa_qqs_siz);
  end if;
  if a.holat <> 'tasdiqlangan' then return jsonb_build_object('ok', false, 'code', 'F2_TASDIQLANMAGAN', 'error', 'Avval F-2 ni tasdiqlang'); end if;
  if a.oy is null then return jsonb_build_object('ok', false, 'code', 'F2_OY_YOQ', 'error', 'F-2 oyi ko''rsatilmagan'); end if;
  select * into v from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = m.versiya;

  -- Narx va hajm kelishuvga mos (SP oynani tahrirlagan bo'lsa ham BP puliga ta'sir qilmaydi).
  drop table if exists _t2_sub_f2;
  create temp table _t2_sub_f2 on commit drop as
    select aq.qator_id, sum(coalesce(aq.certified_quantity, aq.hajm)) as hajm, m.oyna_xarita->(aq.qator_id::text) as x,
           bool_or(coalesce(aq.certified_quantity, aq.hajm, 0) < 0) as manfiy,
           bool_or(coalesce(aq.certified_unit_price, aq.narx) is distinct from (m.oyna_xarita->(aq.qator_id::text)->>'narx')::numeric
                   and (coalesce(aq.certified_unit_price, aq.narx) is not null or coalesce(aq.certified_amount, aq.summa, 0) <> 0)) as narx_farq,
           bool_or(abs(coalesce(aq.certified_amount, aq.summa, 0)
                     - coalesce(aq.certified_quantity, aq.hajm, 0) * coalesce(aq.certified_unit_price, aq.narx, 0)) > 1) as summa_farq
      from public.t2_akt_qator aq where aq.akt_id = a.id group by aq.qator_id;
  select jsonb_agg(jsonb_build_object('qator_id', f.qator_id, 'sabab', z.sabab)) into v_bad
    from _t2_sub_f2 f
   cross join lateral (select case
       when f.x is null then 'BEGONA_QATOR'
       when f.manfiy or f.hajm is null then 'HAJM'
       when f.narx_farq then 'NARX_FARQ'
       when f.summa_farq then 'SUMMA_FARQ'
       when not (f.x->>'ish')::boolean and not exists (select 1 from _t2_sub_f2 p where p.qator_id = (f.x->>'ota')::bigint) then 'ISH_QATORI_YOQ'
       when not (f.x->>'ish')::boolean and f.hajm > (select p.hajm from _t2_sub_f2 p where p.qator_id = (f.x->>'ota')::bigint) * (f.x->>'nisbat')::numeric + 0.001 then 'RESURS_HAJM_ORTIQ'
     end as sabab) z
   where z.sabab is not null;
  if v_bad is not null then return jsonb_build_object('ok', false, 'code', 'F2_KELISHUVGA_MOS_EMAS', 'error', 'F-2 kelishilgan qatorlar/narxlarga mos emas', 'qatorlar', v_bad); end if;
  if not exists (select 1 from _t2_sub_f2 f where (f.x->>'ish')::boolean and f.hajm > 0) then
    return jsonb_build_object('ok', false, 'code', 'BOSH', 'error', 'F-2 da ish qatori yo''q');
  end if;
  v_nk := public._t2_sub_qamrov_nk_v1(m.usul, v.param, m.qqs_foiz);
  if exists (select 1 from jsonb_each_text(v_nk) k
              where (public._t2_obyekt_nk_v1(m.oyna_obyekt_id)->'nk'->>k.key)::numeric is distinct from k.value::numeric
                 or exists (select 1 from public.t2_akt_podval p where p.akt_id = a.id and coalesce((p.nk->>k.key)::numeric, 0) is distinct from k.value::numeric)) then
    return jsonb_build_object('ok', false, 'code', 'F2_PODVAL_FARQ', 'error', 'F-2 podval foizlari kelishilganidan farq qiladi');
  end if;
  v_f2 := coalesce(m.sozlama->>'akt_summa', 'f2') = 'f2';
  if v_f2 then v_pak := public._t2_f2_ustamali(p_kompaniya_id, null, array[a.id]); end if;
  v_id := s.id;

  begin
    perform set_config('t2.sub_f2', '1', true);
    if v_id is null then
      insert into public.t2_sub_akt (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, oy, raqam, f2_akt_id, kim_actor)
      values (m.kompaniya_id, p_kompaniya_id, m.aloqa_id, m.obyekt_id, date_trunc('month', a.oy)::date, left(a.raqam::text, 60), a.id, p_actor_id)
      returning id into v_id;
    end if;
    update public.t2_sub_akt set summa_qqs_siz = (v_pak->>'ustamali')::numeric, summa_qqs_bilan = (v_pak->'paket'->>'qqs_bilan')::numeric,
           versiya = versiya + 1, yangilandi = now() where id = v_id;
    delete from public.t2_sub_akt_qator l where l.sub_akt_id = v_id;
    insert into public.t2_sub_akt_qator (sub_akt_id, topshiriq_id, hajm)
      select v_id, t.id, f.hajm from _t2_sub_f2 f join public.t2_sub_topshiriq t on t.oyna_qator_id = f.qator_id and t.qamrov_id = m.id and t.holat = 'faol'
       where f.hajm > 0;
    v_res := public.t2_sub_akt_yubor_v1(p_actor_id, p_kompaniya_id, v_id, p_izoh, p_operation_id);
    if not coalesce((v_res->>'ok')::boolean, false) then
      raise exception using errcode = 'QS001', message = v_res::text;
    end if;
    perform set_config('t2.sub_f2', '', true);
  exception when sqlstate 'QS001' then
    return sqlerrm::jsonb;
  end;
  return jsonb_build_object('ok', true, 'sub_akt_id', v_id, 'taqdim_id', (v_res->>'id')::bigint, 'holat', 'yuborilgan',
    'summa_qqs_siz', (v_pak->>'ustamali')::numeric, 'summa_qqs_bilan', (v_pak->'paket'->>'qqs_bilan')::numeric);
end $$;

comment on function public.t2_sub_f2_yubor_v1(bigint, bigint, bigint, bigint, text, uuid) is 'versiya: tarix - smeta qatorini o''qimaydi (akt qatorlari id bo''yicha, narx/hajm imzolangan qamrovdan).';

-- 10. Mavjud funksiyalarga F-2 jami va qator darajasi nazorati (joriy ta'rif ustidan aniq almashtirish; F-2 siz aktlarda natija AYNAN avvalgidek).
create or replace function pg_temp.sub_yama(p_fn regprocedure, p_juft text[]) returns void language plpgsql as $y$
declare d text := replace(pg_get_functiondef(p_fn), chr(13), ''); i integer;
begin
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'SUB_YAMA_DRIFT: % - langar topilmadi: %', p_fn, p_juft[i][1];
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

select pg_temp.sub_yama('public.t2_sub_akt_yubor_v1(bigint,bigint,bigint,text,uuid)', array[
  array['select sum(l.hajm * l.narx) into v_jami from', 'select coalesce(a.summa_qqs_siz, sum(l.hajm * l.narx)) into v_jami from']]);

select pg_temp.sub_yama('public.t2_sub_akt_royxat_v1(bigint,bigint,text)', array[
  array['''jami_qqs_siz'', case when j.narxsiz = 0 then j.jami end', '''jami_qqs_siz'', coalesce(s.summa_qqs_siz, case when j.narxsiz = 0 then j.jami end)']]);

select pg_temp.sub_yama('public.t2_sub_akt_tafsilot_v1(bigint,bigint,bigint)', array[
  array['''jami_qqs_siz'', case when v_narxsiz = 0 then v_jami end', '''jami_qqs_siz'', coalesce(a.summa_qqs_siz, case when v_narxsiz = 0 then v_jami end)']]);

select pg_temp.sub_yama('public._t2_sub_tolov_asos(bigint,bigint)', array[
  array['select sum(l.hajm * l.narx) as jami,', 'select coalesce(s.summa_qqs_siz, sum(l.hajm * l.narx)) as jami,'],
  array['(select sum(l2.hajm * l2.narx) from public.t2_sub_akt s2 join public.t2_sub_akt_qator l2 on l2.sub_akt_id = s2.id join public.t2_sub_topshiriq t2x on t2x.id = l2.topshiriq_id',
        '(select sum(coalesce(s2.summa_qqs_siz, x2.j)) from public.t2_sub_akt s2 cross join lateral (select sum(l2.hajm * l2.narx) as j, count(*) as n from public.t2_sub_akt_qator l2 join public.t2_sub_topshiriq t2x on t2x.id = l2.topshiriq_id where l2.sub_akt_id = s2.id and t2x.shartnoma_id = j.sh) x2'],
  array['where s2.sub_kompaniya_id = p_kompaniya_id and s2.holat = ''qabul'' and t2x.shartnoma_id = j.sh) as sh_qabul',
        'where x2.n > 0 and s2.sub_kompaniya_id = p_kompaniya_id and s2.holat = ''qabul'') as sh_qabul']]);

select pg_temp.sub_yama('public.t2_sub_akt_qaror_v1(bigint,bigint,bigint,text,text)', array[
  -- F-2 bekor qilingan bo'lsa qabul qilinmaydi.
  array['    -- Bir ish = bitta fakt:', '    if a.f2_akt_id is not null and not exists (select 1 from public.t2_akt f where f.id = a.f2_akt_id and f.holat = ''tasdiqlangan'') then
      return jsonb_build_object(''ok'', false, ''code'', ''F2_BEKOR'', ''error'', ''Subpudratchi F-2 si bekor qilingan - qayta yuborishni so''''rang'');
    end if;
    -- Bir ish = bitta fakt:'],
  -- Qamrov qatorlarida nazorat qator darajasida: BP o'z fakti + HAMMA SP qabuli <= smeta hajmi (eski yozuvlar - avvalgi formula).
  array['             t.hajm - public._t2_sub_gc_fakt(t.qator_id)
               - (select coalesce(sum(l2.hajm), 0) from public.t2_sub_akt_qator l2 join public.t2_sub_akt s2 on s2.id = l2.sub_akt_id where l2.topshiriq_id = t.id and s2.holat = ''qabul'' and s2.id <> a.id) as qolgan,',
        '             case when t.qamrov_id is null then t.hajm - public._t2_sub_gc_fakt(t.qator_id)
               - (select coalesce(sum(l2.hajm), 0) from public.t2_sub_akt_qator l2 join public.t2_sub_akt s2 on s2.id = l2.sub_akt_id where l2.topshiriq_id = t.id and s2.holat = ''qabul'' and s2.id <> a.id)
             else least(
               t.hajm - (select coalesce(sum(l2.hajm), 0) from public.t2_sub_akt_qator l2 join public.t2_sub_akt s2 on s2.id = l2.sub_akt_id where l2.topshiriq_id = t.id and s2.holat = ''qabul'' and s2.id <> a.id),
               coalesce((select q9.hajm from public.t2_qator q9 where q9.id = t.qator_id), t.hajm) - public._t2_sub_gc_fakt(t.qator_id)
                 - (select coalesce(sum(l3.hajm), 0) from public.t2_sub_akt_qator l3 join public.t2_sub_akt s3 on s3.id = l3.sub_akt_id join public.t2_sub_topshiriq t3 on t3.id = l3.topshiriq_id
                     where t3.qator_id = t.qator_id and s3.holat = ''qabul'' and s3.id <> a.id)) end as qolgan,'],
  array['select sum(l.hajm * l.narx) into v_summa from', 'select coalesce(a.summa_qqs_siz, sum(l.hajm * l.narx)) into v_summa from'],
  array['sum(round(l.hajm * l.narx * (1 + t.qqs_foiz / 100), 2)), ''QQS bilan''', 'coalesce(a.summa_qqs_bilan, sum(round(l.hajm * l.narx * (1 + t.qqs_foiz / 100), 2))), ''QQS bilan''']]);

-- Kompaniya rahbari (rahbar roli) SP tomonda taklifni qabul qila olishi uchun: obyekt faqat oyna yaratuvchi ichki funksiyadan
-- chaqirilganda ochiladi (PG_CONTEXT - PostgREST chaqiruvchisi soxtalashtira olmaydi; 20270212013900 dagi usul). Boshqa chaqiruvda rollar o'zgarmaydi.
-- Repodagi ikki ta'rifga ham mos: ruxsat tekshiruvisiz (20261021090000) va object.write tekshiruvli (20261017100629, productiondagi).
-- Tekshiruv O'CHIRILMAYDI: faqat rahbar + oyna yaratish chaqiruvi uchun tor istisno.
select pg_temp.sub_yama('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)', array[
  array[$a$v_prev jsonb; v_rol text;$a$, $b$v_prev jsonb; v_ctx text; v_sub boolean; v_rol text;$b$],
  array[$a$v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);$a$,
        $b$v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  get diagnostics v_ctx = pg_context;
  v_sub := v_rol = 'rahbar' and coalesce((regexp_match(v_ctx, '\nPL/pgSQL function (?:public\.)?([A-Za-z0-9_]+)\('))[1], '') = '_t2_sub_oyna_yarat_v1';$b$],
  array[$a$if v_rol not in ('admin','superadmin','boss','director','pto')$a$,
        $b$if v_sub is not true and v_rol not in ('admin','superadmin','boss','director','pto')$b$]]);
select pg_temp.sub_yama('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)', array[
  array[$a$perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.write');$a$,
        $b$if v_sub is not true then perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.write'); end if;$b$]])
  where position('t2_require_permission_v2' in pg_get_functiondef('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)'::regprocedure)) > 0;

-- 11. Saqlash reyestri (arxiv-siyosat.ts bilan bir xil yozuv).
do $seed$ begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_sub_qamrov_versiya', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'subpudrat kelishuvining o''zgarmas versiyalari (tomonlar rozilik dalili): o''chirilmaydi; egasi 2026-12-26 tasdiqladi')
    on conflict (jadval) do nothing;
  end if;
end $seed$;

-- 12. Ruxsatlar: faqat service_role
revoke all on function public._t2_sub_topshiriq_qamrov_qorovul(), public._t2_sub_akt_qator_f2_qorovul(), public._t2_sub_sozlama_v1(jsonb),
  public._t2_sub_qamrov_nk_v1(text, jsonb, numeric), public._t2_sub_param_xato(text, jsonb),
  public._t2_sub_qamrov_qur_v1(bigint, bigint, bigint, text, jsonb, jsonb, jsonb, bigint, boolean),
  public.t2_smeta_sub_oyna_qator_v1(bigint, bigint, jsonb), public._t2_sub_oyna_yarat_v1(bigint, bigint)
  from public, anon, authenticated, service_role;
revoke all on function public.t2_sub_qamrov_saqla_v1(bigint, bigint, bigint, bigint, text, jsonb, jsonb, numeric, bigint, bigint, jsonb, text, uuid),
  public.t2_sub_qamrov_yubor_v1(bigint, bigint, bigint, uuid), public.t2_sub_qamrov_javob_v1(bigint, bigint, bigint, integer, text, jsonb, jsonb, text, uuid),
  public.t2_sub_qamrov_bekor_v1(bigint, bigint, bigint), public.t2_sub_qamrov_royxat_v1(bigint, bigint), public.t2_sub_qamrov_tafsilot_v1(bigint, bigint, bigint),
  public.t2_sub_qamrov_hisob_v1(bigint, bigint, bigint), public.t2_sub_f2_yubor_v1(bigint, bigint, bigint, bigint, text, uuid)
  from public, anon, authenticated;
grant execute on function public.t2_sub_qamrov_saqla_v1(bigint, bigint, bigint, bigint, text, jsonb, jsonb, numeric, bigint, bigint, jsonb, text, uuid),
  public.t2_sub_qamrov_yubor_v1(bigint, bigint, bigint, uuid), public.t2_sub_qamrov_javob_v1(bigint, bigint, bigint, integer, text, jsonb, jsonb, text, uuid),
  public.t2_sub_qamrov_bekor_v1(bigint, bigint, bigint), public.t2_sub_qamrov_royxat_v1(bigint, bigint), public.t2_sub_qamrov_tafsilot_v1(bigint, bigint, bigint),
  public.t2_sub_qamrov_hisob_v1(bigint, bigint, bigint), public.t2_sub_f2_yubor_v1(bigint, bigint, bigint, bigint, text, uuid)
  to service_role;
commit;
