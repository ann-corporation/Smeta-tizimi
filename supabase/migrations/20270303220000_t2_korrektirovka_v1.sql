-- 20270303220000 - KORREKTIROVKA PAKETI va F-2 CHEGARA OGOHLANTIRISHLARI. QO'LLANMAGAN: egasi tasdig'i kerak.
--
-- MUAMMO. «Qurilgan, lekin smetada yo'q» ish smetaga ADDITIONAL qator bo'lib tushadi va o'sha yerda to'xtaydi: asosi, hajmi va qaysi qo'shimcha kelishuv (ДС) bilan
-- kelishilgani hech qayerda bog'lanmagan; ortgan hajm va bajarilmagan ishlar alohida ro'yxatlarda. F-2 kelishilmagan ishni, bo'limning ekspertiza chegarasini
-- va ustama olinmaydigan bo'limdagi ustamani tasdiqdan oldin aytmaydi; shartnoma summasi hisoblanadi, lekin faqat bitta raqam sifatida.
--
-- QAYTA ISHLATILADI (parallel hisob yoki jadval yo'q): t2_qator (change_type), t2_qator_holat, t2_qator_bajarilmadi, t2_svod_yaxlit (ekspertiza svodi),
--   t2_shartnoma_ds (yangi JAMI summa, o'zgarmaydi), t2_document_registry, t2_fakt_smetadan_tashqari_v1, PUL YADROSI: _t2_summa_paket_v1 / _jam_v1 / _t2_pul_farq_v1,
--   _t2_f2_shartnoma_limit_v1.
-- YANGI: t2_korrektirovka (paket: qoralama -> kelishuvda -> kelishildi, bekor) va t2_korrektirovka_qator (farq hajm + asos + dalil), amal jurnali.
-- ASL SMETA (t2_qator) O'ZGARMAYDI: paket faqat farqni saqlaydi. F-2 tasdig'i hech qayerda TO'XTATILMAYDI (egasi 2026-12-08: faqat ogohlantirish).
-- Rollback: .rollback.sql (yozuv bo'lsa jadvallar saqlanadi).
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regprocedure('public._t2_f2_shartnoma_limit_v1(bigint,bigint,jsonb)') is null then raise exception '20270303220000: avval 20270212000700 qo''llanishi kerak'; end if;
  if to_regprocedure('public._t2_summa_paket_v1(bigint[],text,bigint[],date,date,jsonb)') is null then raise exception '20270303220000: avval 20270203000300 qo''llanishi kerak'; end if;
  if to_regprocedure('public._t2_tomon_pul_korinadi(bigint,bigint)') is null then raise exception '20270303220000: avval 20270219130000 qo''llanishi kerak'; end if;
  if to_regprocedure('public.t2_fakt_smetadan_tashqari_v1(bigint,bigint,bigint,text,bigint,bigint,text,text,text,numeric,date,text,jsonb,bigint,boolean,uuid,integer)') is null then raise exception '20270303220000: avval 20261105220000 qo''llanishi kerak'; end if;
end $$;

-- ===== 1. Jadvallar =====
create table if not exists public.t2_korrektirovka (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  obyekt_id     bigint not null references public.t2_obyekt(id),
  raqam         text not null check (length(btrim(raqam)) between 1 and 60),
  sana          date not null default current_date,
  nom           text not null check (length(btrim(nom)) between 1 and 300),
  izoh          text check (izoh is null or length(izoh) <= 2000),
  holat         text not null default 'qoralama' check (holat in ('qoralama', 'kelishuvda', 'kelishildi', 'bekor')),
  kelishgan_kim text check (kelishgan_kim is null or length(kelishgan_kim) <= 300),
  kelishuv_sana date,
  kelishuv_hujjat_id bigint references public.t2_document_registry(id),
  ds_id         bigint references public.t2_shartnoma_ds(id),
  muhr          jsonb check (muhr is null or jsonb_typeof(muhr) = 'object'),  -- kelishilgan paytdagi summa va o'sha paytdagi shartnoma jami: keyingi narx o'zgarishi kelishilganini o'zgartirmaydi
  versiya       integer not null default 1,
  actor_id      bigint not null,
  yaratildi     timestamptz not null default now(),
  yangilandi    timestamptz not null default now(),
  constraint t2_korrektirovka_kelishuv_ck check (holat <> 'kelishildi' or (kelishgan_kim is not null and kelishuv_sana is not null)),
  constraint t2_korrektirovka_ds_ck check (ds_id is null or holat = 'kelishildi')
);
create unique index if not exists t2_korrektirovka_raqam_uq on public.t2_korrektirovka (obyekt_id, lower(btrim(raqam))) where holat <> 'bekor';
create index if not exists t2_korrektirovka_komp_ix on public.t2_korrektirovka (kompaniya_id, obyekt_id);
create index if not exists t2_korrektirovka_ds_ix on public.t2_korrektirovka (ds_id) where ds_id is not null;
create index if not exists t2_korrektirovka_hujjat_ix on public.t2_korrektirovka (kelishuv_hujjat_id) where kelishuv_hujjat_id is not null;

create table if not exists public.t2_korrektirovka_qator (
  id            bigint generated always as identity primary key,
  korrektirovka_id bigint not null references public.t2_korrektirovka(id),
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  obyekt_id     bigint not null references public.t2_obyekt(id),
  tur           text not null check (tur in ('qoshimcha', 'zamena', 'oshgan', 'kamaygan', 'yozma')),
  qator_id      bigint references public.t2_qator(id) on delete set null,  -- smetadagi qator; 'yozma' da yo'q (o'chirilgan qator ham shunga qaytadi: pastdagi trigger)
  asl_qator_id  bigint references public.t2_qator(id) on delete set null,  -- zamena: almashtirilgan asl qator
  nom           text not null check (length(btrim(nom)) between 1 and 1000),
  birlik        text check (birlik is null or length(birlik) <= 60),
  joy           text check (joy is null or length(joy) <= 300),
  farq_hajm     numeric not null check (farq_hajm <> 0),      -- smetaga nisbatan farq, ishorasi bilan (smeta birligida)
  asl_farq_hajm numeric check (asl_farq_hajm is null or asl_farq_hajm <= 0),
  sabab_tur     text not null check (sabab_tur in ('smetada_yoq', 'loyihada_yoq', 'loyiha_ozgardi', 'buyurtmachi_talabi', 'joy_sharoiti', 'hajm_xatosi', 'boshqa')),
  asos_matn     text check (asos_matn is null or length(asos_matn) <= 2000),
  hujjat_id     bigint references public.t2_document_registry(id),
  surat         jsonb not null default '{}'::jsonb check (jsonb_typeof(surat) = 'object'),  -- qo'shilgan paytdagi smeta/fakt/F-2 hajmi
  actor_id      bigint not null,
  yaratildi     timestamptz not null default now(),
  yangilandi    timestamptz not null default now(),
  constraint t2_korrektirovka_qator_bog_ck check ((tur = 'yozma') = (qator_id is null)),
  constraint t2_korrektirovka_qator_asl_ck check ((asl_qator_id is null) = (asl_farq_hajm is null) and (asl_qator_id is null or tur = 'zamena')),
  constraint t2_korrektirovka_qator_ishora_ck check (case when tur = 'kamaygan' then farq_hajm < 0 when tur = 'yozma' then true else farq_hajm > 0 end)
);
create unique index if not exists t2_korrektirovka_qator_uq on public.t2_korrektirovka_qator (korrektirovka_id, qator_id) where qator_id is not null;
create index if not exists t2_korrektirovka_qator_paket_ix on public.t2_korrektirovka_qator (korrektirovka_id);
create index if not exists t2_korrektirovka_qator_qator_ix on public.t2_korrektirovka_qator (qator_id) where qator_id is not null;
create index if not exists t2_korrektirovka_qator_asl_ix on public.t2_korrektirovka_qator (asl_qator_id) where asl_qator_id is not null;
create index if not exists t2_korrektirovka_qator_obyekt_ix on public.t2_korrektirovka_qator (obyekt_id);
create index if not exists t2_korrektirovka_qator_komp_ix on public.t2_korrektirovka_qator (kompaniya_id);
create index if not exists t2_korrektirovka_qator_hujjat_ix on public.t2_korrektirovka_qator (hujjat_id) where hujjat_id is not null;

create table if not exists public.t2_korrektirovka_amal (
  operation_id  uuid primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  korrektirovka_id bigint references public.t2_korrektirovka(id),
  amal          text not null,
  yuk           jsonb not null default '{}'::jsonb,
  natija        jsonb not null,
  actor_id      bigint not null,
  yaratildi     timestamptz not null default now()
);
create index if not exists t2_korrektirovka_amal_paket_ix on public.t2_korrektirovka_amal (korrektirovka_id);
create index if not exists t2_korrektirovka_amal_komp_ix on public.t2_korrektirovka_amal (kompaniya_id);
alter table public.t2_korrektirovka enable row level security;
alter table public.t2_korrektirovka_qator enable row level security;
alter table public.t2_korrektirovka_amal enable row level security;
revoke all on table public.t2_korrektirovka, public.t2_korrektirovka_qator, public.t2_korrektirovka_amal from anon, authenticated;
comment on table public.t2_korrektirovka is 'Korrektirovka paketi: smetadan farq qiladigan ishlar ro''yxati, kelishuvi va qo''shimcha kelishuvga (t2_shartnoma_ds) bog''lanishi. Asl smeta o''zgarmaydi.';

-- Smeta qatori o'chirilsa: tuzilayotgan paketda ish «smetada yo'q» bo'lib qoladi; kelishuvdagi yoki kelishilgan paketdagi qatorni o'chirib bo'lmaydi (sababi oddiy gapda).
create or replace function public._t2_korrektirovka_qator_ochdi_v1()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k record;
begin
  if (old.qator_id is not null and new.qator_id is null) or (old.asl_qator_id is not null and new.asl_qator_id is null) then
    select z.raqam, z.holat into k from public.t2_korrektirovka z where z.id = old.korrektirovka_id;
    if k.holat in ('kelishuvda', 'kelishildi') then raise exception 'KORREKTIROVKADA_BOR: «%» % korrektirovkasida turibdi. Avval uni o''sha ro''yxatdan oling', left(old.nom, 80), k.raqam using errcode = '23503'; end if;
    new.surat := new.surat || jsonb_build_object('ochirilgan', jsonb_build_object('tur', old.tur, 'qator_id', old.qator_id, 'asl_qator_id', old.asl_qator_id, 'asl_farq_hajm', old.asl_farq_hajm));
    if new.qator_id is null then new.tur := 'yozma'; new.asl_qator_id := null; end if;
    if new.asl_qator_id is null then new.asl_farq_hajm := null; end if;
  end if;
  return new;
end $$;
revoke all on function public._t2_korrektirovka_qator_ochdi_v1() from public, anon, authenticated;
drop trigger if exists t2_korrektirovka_qator_ochdi on public.t2_korrektirovka_qator;
create trigger t2_korrektirovka_qator_ochdi before update of qator_id, asl_qator_id on public.t2_korrektirovka_qator for each row execute function public._t2_korrektirovka_qator_ochdi_v1();

-- Dalil: shu kompaniyaning amaldagi hujjati, shu obyektniki yoki umumiy; kadrlar va kompaniya hisobotlari dalil emas.
create or replace function public._t2_korrektirovka_hujjat_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_document_registry r where r.id = p_id and r.kompaniya_id = p_kompaniya_id and r.status = 'active'
    and (r.obyekt_id = p_obyekt_id or r.obyekt_id is null and r.document_type !~ '^(hr|kadr|kompaniya)_'))
$$;
revoke all on function public._t2_korrektirovka_hujjat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_korrektirovka_hujjat_v1(bigint, bigint, bigint) to service_role;

-- ===== 2. Hisob (pul: faqat yadro) =====
-- Paket qatorlari -> smeta barg qatorlari (resurslar) x ulush. Ulush = farq hajm / ishning smeta hajmi; hajmi yo'q yoki 0 qator narxlanmaydi (noma'lum, 0 emas).
create or replace function public._t2_korrektirovka_barg_v1(p_id bigint)
returns table(satr_id bigint, qator_id bigint, qty numeric, narx numeric, amt numeric, minus boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive s as (
    select k.id as satr_id, k.qator_id as ildiz, k.farq_hajm as farq from public.t2_korrektirovka_qator k
     where k.korrektirovka_id = p_id and k.qator_id is not null
    union all
    select k.id, k.asl_qator_id, k.asl_farq_hajm from public.t2_korrektirovka_qator k
     where k.korrektirovka_id = p_id and k.asl_qator_id is not null and k.asl_farq_hajm <> 0
  ),
  d(satr_id, ildiz, farq, ulush, id, chuq) as (
    select s.satr_id, s.ildiz, s.farq, case when q.hajm > 0 then s.farq / q.hajm end, q.id, 0 from s join public.t2_qator q on q.id = s.ildiz
    union all
    -- Ish ichida resurs almashtirilgan bo'lsa ortgan yoki kamaygan hajmda almashtirilgan qismi emas, o'rniga kelgani hisoblanadi (_t2_smeta_qatlam_qator_v1 qoidasi).
    select d.satr_id, d.ildiz, d.farq, case when oz.bor is null or not c.hajm > 0 then d.ulush * (1 - coalesce(al.ulush, 0))
             when d.ulush > 0 then greatest(least(1 + d.ulush - oz.bor / c.hajm, d.ulush), 0) else least(greatest(1 + d.ulush - oz.bor / c.hajm, d.ulush), 0) end, c.id, d.chuq + 1 from d join public.t2_qator c on c.ota_id = d.id
      left join lateral (
        select case when c.hajm > 0 then least(greatest(coalesce(sum(case when z.almashtirish_hajm is not null then z.almashtirish_hajm
                      when coalesce(z.birlik_key, lower(btrim(z.birlik))) is not distinct from coalesce(c.birlik_key, lower(btrim(c.birlik))) then z.hajm else c.hajm end), 0), 0) / c.hajm, 1) end as ulush
          from public.t2_qator z where z.replaces_line_id = c.id and z.obyekt_id = c.obyekt_id and z.versiya_holat = c.versiya_holat and (coalesce(z.zamena, false) or z.change_type = 'REPLACEMENT')
      ) al on true
      -- Ishga qo'shilgan resursning o'z qatori korrektirovkada bo'lsa, ish ichida faqat o'sha qator qoplamagan qismi sanaladi (bitta resurs ikki marta emas).
      left join lateral (select sum(x.farq_hajm) as bor from public.t2_korrektirovka_qator x join public.t2_korrektirovka k on k.id = x.korrektirovka_id and k.holat <> 'bekor'
                          where x.qator_id = c.id and not public.t2_qator_asl_v1(c.change_type, c.qoshimcha, c.zamena)) oz on true
     where d.chuq < 30
  )
  -- versiya: tarix - paketdagi qator id bo'yicha olinadi (almashtirilgan smeta qatori ham o'z narxida qoladi).
  select d.satr_id, q.id, q.hajm * d.ulush, q.narx, public._t2_pul_yaxlit_v1(q.summa * d.ulush), d.farq < 0
    from d join public.t2_qator q on q.id = d.id
   where not exists (select 1 from public.t2_qator c where c.ota_id = q.id) and d.ulush is distinct from 0
$$;
revoke all on function public._t2_korrektirovka_barg_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_korrektirovka_barg_v1(bigint) to service_role;

create or replace function public._t2_korrektirovka_hisob_v1(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob bigint; v_plus jsonb; v_minus jsonb; v_pp jsonb; v_pm jsonb; v_jami jsonb; v_narxsiz int; v_yozma int; v_qator jsonb;
begin
  select k.obyekt_id into v_ob from public.t2_korrektirovka k where k.id = p_id;
  if v_ob is null then return null; end if;
  select jsonb_agg(x.j) filter (where not x.minus), jsonb_agg(x.j) filter (where x.minus) into v_plus, v_minus
    from (select b.minus, jsonb_build_object('qator_id', b.qator_id, 'certified_quantity', sum(b.qty), 'certified_unit_price', min(b.narx), 'certified_amount', sum(b.amt)) as j
            from public._t2_korrektirovka_barg_v1(p_id) b where b.amt is not null group by b.minus, b.qator_id) x;
  if v_plus is not null then select x.paket into v_pp from public._t2_summa_paket_v1(array[v_ob], 'qoralama_yangi', null, null, null, v_plus) x limit 1; end if;
  if v_minus is not null then select x.paket into v_pm from public._t2_summa_paket_v1(array[v_ob], 'qoralama_yangi', null, null, null, v_minus) x limit 1; end if;
  v_jami := public._t2_summa_paket_jam_v1(jsonb_path_query_array(jsonb_build_array(v_pp, v_pm), '$[*] ? (@ != null)'));
  -- Narxi yo'q qator: birorta bargida summa bor, lekin hammasida emas -> to'liq emas; umuman yo'q -> summa NULL.
  select coalesce(jsonb_object_agg(z.satr_id, jsonb_build_object('ustamasiz', z.s, 'narxsiz', z.n)), '{}'::jsonb), count(*) filter (where z.n > 0) into v_qator, v_narxsiz
    from (select k.id as satr_id, sum(b.amt) as s, case when count(b.qator_id) = 0 then 1 else count(*) filter (where b.amt is null) end as n
            from public.t2_korrektirovka_qator k left join public._t2_korrektirovka_barg_v1(p_id) b on b.satr_id = k.id
           where k.korrektirovka_id = p_id and k.qator_id is not null group by k.id) z;
  select count(*) into v_yozma from public.t2_korrektirovka_qator k where k.korrektirovka_id = p_id and k.qator_id is null;
  return jsonb_build_object('qoshiladi', v_pp, 'ayriladi', v_pm, 'jami', v_jami, 'narxsiz_soni', v_narxsiz, 'smetasiz_soni', v_yozma, 'toliq', v_narxsiz = 0 and v_yozma = 0, 'qatorlar', v_qator);
end $$;
revoke all on function public._t2_korrektirovka_hisob_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_korrektirovka_hisob_v1(bigint) to service_role;

-- Kelishilgan hajm: paket kelishilgan VA faol qo'shimcha kelishuvga bog'langan.
create or replace function public._t2_korrektirovka_qamrov_v1(p_obyekt_id bigint)
returns table(qator_id bigint, kelishilgan numeric, kutilmoqda numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.qator_id, coalesce(sum(x.farq) filter (where k.holat = 'kelishildi' and d.id is not null), 0), coalesce(sum(x.farq) filter (where k.holat <> 'kelishildi' or d.id is null), 0)
    from public.t2_korrektirovka k join public.t2_korrektirovka_qator q on q.korrektirovka_id = k.id
    -- Almashtirilgan asl ish ham kamayadi: kelishuvdan keyin F-2 uni eski hajmida ololmaydi.
    cross join lateral (values (q.qator_id, q.farq_hajm), (q.asl_qator_id, q.asl_farq_hajm)) x(qator_id, farq)
    left join public.t2_shartnoma_ds d on d.id = k.ds_id and d.holat = 'faol'
   where k.obyekt_id = p_obyekt_id and k.holat <> 'bekor' and x.qator_id is not null group by x.qator_id
$$;
revoke all on function public._t2_korrektirovka_qamrov_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_korrektirovka_qamrov_v1(bigint) to service_role;

-- Bitta hajm ikki korrektirovkada kelishilmasin: kamaytirish hamma paketda jami smetadagidan oshmaydi; boshqa paketda bor ish esa haqiqiy farqdan ortiq qo'shilmaydi.
create or replace function public._t2_korrektirovka_hajm_xato_v1(p_satr_id bigint)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_korrektirovka_qator; q record; v_kam numeric; v_boshqa numeric; v_raqam text; v_chek numeric; v_ob bigint;
begin
  select * into s from public.t2_korrektirovka_qator where id = p_satr_id; v_ob := s.obyekt_id;
  for q in select t.id, t.nom, t.hajm from public.t2_qator t where t.id = case when s.farq_hajm < 0 then s.qator_id end or t.id = case when s.asl_farq_hajm < 0 then s.asl_qator_id end loop
    select -sum(case when z.qator_id = q.id then least(z.farq_hajm, 0) else 0 end + case when z.asl_qator_id = q.id then z.asl_farq_hajm else 0 end) into v_kam
      from public.t2_korrektirovka_qator z join public.t2_korrektirovka k on k.id = z.korrektirovka_id and k.holat <> 'bekor' where z.obyekt_id = v_ob and (z.qator_id = q.id or z.asl_qator_id = q.id);
    if q.hajm is not null and v_kam > q.hajm + greatest(0.0001, abs(q.hajm) * 0.00001) then
      return format('HAJM_KOP: «%s» smetada %s ta, korrektirovkalarda jami %s ta kamaytirilyapti', left(q.nom, 80), trim_scale(q.hajm), trim_scale(v_kam));
    end if;
  end loop;
  if s.qator_id is not null and s.farq_hajm > 0 then
    select sum(z.farq_hajm), string_agg(k.raqam, ', ' order by k.id) into v_boshqa, v_raqam from public.t2_korrektirovka_qator z join public.t2_korrektirovka k on k.id = z.korrektirovka_id and k.holat <> 'bekor'
     where z.obyekt_id = v_ob and z.qator_id = s.qator_id and z.korrektirovka_id <> s.korrektirovka_id and z.farq_hajm > 0;
    if v_boshqa > 0 then
      select case when public.t2_qator_asl_v1(t.change_type, t.qoshimcha, t.zamena) then greatest(coalesce(h.fakt_hajm, 0), coalesce(h.f2_hajm, 0)) - coalesce(h.smeta_hajm, 0) else greatest(t.hajm, h.fakt_hajm, h.f2_hajm) end into v_chek
        from public.t2_qator t left join public.t2_qator_holat h on h.id = t.id where t.id = s.qator_id;
      if v_boshqa + s.farq_hajm > coalesce(v_chek, 0) + greatest(0.0001, abs(coalesce(v_chek, 0)) * 0.00001) then
        return format('HAJM_BAND: «%s» %s korrektirovkasida %s ta bor. Bu bilan jami smetadan farqdan (%s) oshib ketadi', left(s.nom, 80), v_raqam, trim_scale(v_boshqa), trim_scale(greatest(coalesce(v_chek, 0), 0)));
      end if;
    end if;
  end if;
  return null;
end $$;
revoke all on function public._t2_korrektirovka_hajm_xato_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_korrektirovka_hajm_xato_v1(bigint) to service_role;

-- ===== 3. Nomzodlar: smeta, fakt va F-2 dan o'zi yig'iladi =====
create or replace function public.t2_korrektirovka_nomzod_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout to '20s' as $$
declare v jsonb; v_ish bigint[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  -- Ish darajasi: bo'lim (rz) emas, otasi ham bo'lim yoki yo'q. Asl ishga qo'shilgan resurs (otasi asl ish) ham alohida nomzod.
  -- Hajmlar (t2_qator_holat) faqat shu qatorlarga o'qiladi: katta obyektda resurslar 5 baravar ko'p.
  select array_agg(t.id) into v_ish from public.t2_qator t left join public.t2_qator p on p.id = t.ota_id
   where t.obyekt_id = p_obyekt_id and t.versiya_holat = 'faol' and t.tur <> 'rz'
     and (p.id is null or p.tur = 'rz' or (not public.t2_qator_asl_v1(t.change_type, t.qoshimcha, t.zamena) and public.t2_qator_asl_v1(p.change_type, p.qoshimcha, p.zamena)))
     and (not public.t2_qator_asl_v1(t.change_type, t.qoshimcha, t.zamena) or exists (select 1 from public.t2_akt_qator aq where aq.qator_id = t.id)
          or exists (select 1 from public.t2_qator_bajarilmadi b where b.qator_id = t.id and b.holat = 'faol'));
  with recursive h as materialized (
    select h.id, h.smeta_hajm, h.fakt_hajm, h.f2_hajm from public.t2_qator_holat h where h.id = any (coalesce(v_ish, '{}'::bigint[]))
  ),
  ish as materialized (
    select h.*, t.ota_id, t.tur, t.kod, t.nom, t.birlik, t.hajm, t.change_type, t.change_id, t.replaces_line_id, t.almashtirish_hajm, t.birlik_key,
           (coalesce(t.zamena, false) or t.change_type = 'REPLACEMENT') as zm, not public.t2_qator_asl_v1(t.change_type, t.qoshimcha, t.zamena) as yangi
      from h join public.t2_qator t on t.id = h.id
  ),
  band as (select x.qator_id, sum(x.farq_hajm) as s from public.t2_korrektirovka_qator x join public.t2_korrektirovka k on k.id = x.korrektirovka_id and k.holat <> 'bekor'
            where x.obyekt_id = p_obyekt_id and x.qator_id is not null group by x.qator_id),
  n as (
    select i.*, case when i.zm then 'zamena' else 'qoshimcha' end as sinf, greatest(i.hajm, nullif(i.fakt_hajm, 0), nullif(i.f2_hajm, 0)) as kerak
      from ish i where i.yangi and coalesce(greatest(i.hajm, nullif(i.fakt_hajm, 0), nullif(i.f2_hajm, 0)), 1) > 0
    union all
    select i.*, 'oshgan', greatest(coalesce(i.fakt_hajm, 0), coalesce(i.f2_hajm, 0)) - i.smeta_hajm from ish i
     -- Smeta hajmi yozilmagan ish ham ko'rinadi: farqi noma'lum (0 emas).
     where not i.yangi and greatest(coalesce(i.fakt_hajm, 0), coalesce(i.f2_hajm, 0)) > case when i.smeta_hajm is null then 0 when i.smeta_hajm >= 0 then i.smeta_hajm + greatest(0.0001, i.smeta_hajm * 0.00001) end
    union all
    select i.*, 'kamaygan', -coalesce(b.hajm, case when i.hajm is not null then greatest(i.hajm - coalesce(i.fakt_hajm, 0), 0) end) from ish i
      join public.t2_qator_bajarilmadi b on b.qator_id = i.id and b.holat = 'faol' and b.sabab_kod <> 'zamena' where not i.yangi
  ),
  r as (
    select n.*, n.kerak - coalesce(b.s, 0) as taklif, coalesce(b.s, 0) as paketda, a.id as asl_id, a.nom as asl_nom,
           -- Almashtirilgan asl hajm: smeta qatlami (_t2_smeta_qatlam_qator_v1) qoidasi bilan bir xil.
           case when a.id is not null and a.hajm is not null then -greatest(least(a.hajm - coalesce(ab.s, 0), case when n.almashtirish_hajm is not null then n.almashtirish_hajm
                when coalesce(n.birlik_key, lower(btrim(n.birlik))) is not distinct from coalesce(a.birlik_key, lower(btrim(a.birlik))) then coalesce(n.hajm, a.hajm) else a.hajm end - coalesce(zb.s, 0)), 0) end as asl_farq
      from n left join band b on b.qator_id = n.id left join public.t2_qator a on n.zm and a.id = n.replaces_line_id and a.obyekt_id = p_obyekt_id
           -- zb: shu almashtirish bo'yicha boshqa paketlarda olib tashlangan asl hajm; ab: asl qatordan hamma paketlarda olib tashlangan hajm.
           left join lateral (select -sum(x.asl_farq_hajm) as s from public.t2_korrektirovka_qator x join public.t2_korrektirovka k on k.id = x.korrektirovka_id and k.holat <> 'bekor' where x.qator_id = n.id and x.asl_qator_id = a.id) zb on true
           left join lateral (select -sum(case when x.asl_qator_id = a.id then x.asl_farq_hajm else least(x.farq_hajm, 0) end) as s from public.t2_korrektirovka_qator x join public.t2_korrektirovka k on k.id = x.korrektirovka_id and k.holat <> 'bekor'
                               where x.asl_qator_id = a.id or x.qator_id = a.id) ab on true
  ),
  yol(id, cur, d) as (
    select r.id, r.ota_id, 0 from r union all select y.id, q.ota_id, y.d + 1 from yol y join public.t2_qator q on q.id = y.cur where q.tur <> 'rz' and y.d < 30
  ),
  bolim as (select distinct on (y.id) y.id, q.nom from yol y join public.t2_qator q on q.id = y.cur and q.tur = 'rz' order by y.id, y.d),
  dalil as (select b.qator_id, count(distinct a.id) as n from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor' where b.qator_id in (select id from r) group by b.qator_id),
  f as (
    select r.*, row_number() over (partition by r.sinf order by abs(r.taklif) desc nulls last, r.id) as rn from r
     where r.kerak is null and r.paketda = 0 or abs(r.taklif) > 0.0001 and sign(r.taklif) = sign(r.kerak)
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'soni', coalesce((select jsonb_object_agg(s.sinf, s.n) from (select f.sinf, count(*) as n from f group by f.sinf) s), '{}'::jsonb),
    'cheklandi', exists (select 1 from f where f.rn > 1000),
    'nomzodlar', coalesce((select jsonb_agg(jsonb_build_object('tur', f.sinf, 'qator_id', f.id, 'kod', f.kod, 'nom', f.nom, 'birlik', f.birlik, 'bolim', bolim.nom,
        'smeta_hajm', case when f.yangi then null else f.smeta_hajm end, 'yozilgan_hajm', f.hajm, 'fakt_hajm', f.fakt_hajm, 'f2_hajm', f.f2_hajm, 'paketda', f.paketda, 'taklif_hajm', f.taklif,
        'asl_qator_id', f.asl_id, 'asl_nom', f.asl_nom, 'asl_farq_hajm', f.asl_farq, 'sabab', o.sabab, 'hujjat_id', dr.id, 'hujjat_nom', dr.original_filename, 'aosr_soni', coalesce(dalil.n, 0)) order by f.sinf, f.rn)
      from f left join bolim on bolim.id = f.id left join dalil on dalil.qator_id = f.id left join public.t2_smeta_ozgarish o on o.id = f.change_id and o.kompaniya_id = p_kompaniya_id
             left join public.t2_document_registry dr on dr.id = o.evidence_hujjat_id and dr.kompaniya_id = p_kompaniya_id and public._t2_korrektirovka_hujjat_v1(p_kompaniya_id, p_obyekt_id, dr.id)
     where f.rn <= 1000), '[]'::jsonb)) into v;
  return v;
end $$;
revoke all on function public.t2_korrektirovka_nomzod_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_korrektirovka_nomzod_v1(bigint, bigint, bigint) to service_role;

-- ===== 4. O'qish: ro'yxat yoki bitta paket =====
create or replace function public.t2_korrektirovka_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_sh jsonb; v jsonb; v_pul boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if p_id is not null and not exists (select 1 from public.t2_korrektirovka k where k.id = p_id and k.obyekt_id = p_obyekt_id and k.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Korrektirovka topilmadi');
  end if;
  v_sh := public._t2_shartnoma_qismlar_v1(p_kompaniya_id, p_obyekt_id);
  select jsonb_agg(jsonb_build_object('id', k.id, 'raqam', k.raqam, 'sana', k.sana, 'nom', k.nom, 'izoh', k.izoh, 'holat', k.holat, 'versiya', k.versiya,
           'kelishgan_kim', k.kelishgan_kim, 'kelishuv_sana', k.kelishuv_sana, 'kelishuv_hujjat_id', k.kelishuv_hujjat_id,
           'kelishuv_hujjat_nom', (select r.original_filename from public.t2_document_registry r where r.id = k.kelishuv_hujjat_id and r.kompaniya_id = p_kompaniya_id),
           'ds', (select jsonb_build_object('id', d.id, 'raqam', d.raqam, 'sana', d.sana, 'jami_nds_bilan', d.jami_nds_bilan, 'holat', d.holat) from public.t2_shartnoma_ds d where d.id = k.ds_id),
           'qator_soni', (select count(*) from public.t2_korrektirovka_qator q where q.korrektirovka_id = k.id),
           'hisob', coalesce(case when k.holat = 'kelishildi' then nullif(k.muhr->'hisob', 'null'::jsonb) end, public._t2_korrektirovka_hisob_v1(k.id)),
           'muhrlandi', k.holat = 'kelishildi' and jsonb_typeof(k.muhr->'hisob') = 'object', 'asos_shartnoma_jami', k.muhr->'shartnoma_jami')
         || case when p_id is null then '{}'::jsonb else jsonb_build_object('qatorlar', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'tur', q.tur, 'qator_id', q.qator_id, 'asl_qator_id', q.asl_qator_id,
             'asl_nom', a.nom, 'asl_birlik', a.birlik, 'kod', t.kod, 'nom', q.nom, 'birlik', q.birlik, 'joy', q.joy, 'farq_hajm', q.farq_hajm, 'asl_farq_hajm', q.asl_farq_hajm, 'sabab_tur', q.sabab_tur, 'asos_matn', q.asos_matn,
             'hujjat_id', q.hujjat_id, 'hujjat_nom', r.original_filename, 'surat', q.surat, 'smeta_hajm', case when q.tur in ('oshgan', 'kamaygan') then t.hajm end) order by q.id)
           from public.t2_korrektirovka_qator q left join public.t2_qator t on t.id = q.qator_id left join public.t2_qator a on a.id = q.asl_qator_id
                left join public.t2_document_registry r on r.id = q.hujjat_id and r.kompaniya_id = p_kompaniya_id
          where q.korrektirovka_id = k.id), '[]'::jsonb)) end order by k.id desc) into v
    from public.t2_korrektirovka k
   where k.obyekt_id = p_obyekt_id and k.kompaniya_id = p_kompaniya_id and (p_id is null or k.id = p_id);
  -- Pul ko'rish huquqi (narx.read yoki financial.read): kuzatuvchi hajm va asosni ko'radi, summani emas.
  v_pul := public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id);
  if not v_pul then
    -- Summa null (0 emas); shartnoma izohida ham summa bo'lishi mumkin.
    select jsonb_agg((e - 'asos_shartnoma_jami') || jsonb_build_object('hisob', (e->'hisob') || '{"qoshiladi": null, "ayriladi": null, "jami": null, "qatorlar": {}}'::jsonb,
             'ds', case when jsonb_typeof(e->'ds') = 'object' then (e->'ds') || '{"jami_nds_bilan": null}'::jsonb end) order by n) into v from jsonb_array_elements(v) with ordinality x(e, n);
    v_sh := v_sh || jsonb_build_object('jami_nds_bilan', null, 'boshqa_nds_bilan', null,
             'qismlar', coalesce((select jsonb_agg(e || '{"jami_nds_bilan": null, "izoh": null}'::jsonb order by n) from jsonb_array_elements(v_sh->'qismlar') with ordinality x(e, n)), '[]'::jsonb));
  end if;
  return jsonb_build_object('ok', true, 'paketlar', coalesce(v, '[]'::jsonb), 'shartnoma', v_sh, 'pul_yashirin', not v_pul);
end $$;

-- Obyekt shartnomasi qaysi qismlardan hisoblangani. ДС summasi - yangi JAMI, shuning uchun asosiy shartnomada faqat oxirgisi olinadi; qolganlari va obyektning
-- boshqa shartnomalari (t2_shartnoma_qoshimcha_bog: boshqa yil shartnomasi, subpudrat, laboratoriya) olinmagan deb aniq aytiladi. `mos` - buyurtmachi bilan pudrat bo'lishi mumkin bo'lgani.
create or replace function public._t2_shartnoma_qismlar_v1(p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with asos as (
    select b.shartnoma_id as id from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id and s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor'
     where b.obyekt_id = p_obyekt_id and b.holat = 'faol' order by b.shartnoma_id limit 1
  ),
  bog as (
    select a.id, true as asosiy from asos a
    union all
    -- F-2 jami asosiy shartnomaning HAMMA obyektlari bo'yicha, shuning uchun boshqa shartnomalar ham shu obyektlardan.
    select distinct b.shartnoma_id, false from public.t2_shartnoma_qoshimcha_bog b
     where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and (b.obyekt_id = p_obyekt_id or b.obyekt_id in (select x.obyekt_id from public.t2_shartnoma_bog x join asos a on a.id = x.shartnoma_id where x.holat = 'faol'))
  ),
  sh as (
    select s.id, s.raqam, s.sana, s.turi, s.jami_nds_bilan, s.izoh, b.asosiy, b.asosiy or s.turi is null or (s.turi ilike '%pudrat%' and s.turi not ilike '%sub%') or s.turi ilike 'bosh%' as mos
      from bog b join public.t2_shartnoma s on s.id = b.id where s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor'
  ),
  ds as (
    select d.*, row_number() over (partition by d.shartnoma_id order by (d.jami_nds_bilan is null), d.sana desc nulls last, d.id desc) as rn
      from public.t2_shartnoma_ds d where d.kompaniya_id = p_kompaniya_id and d.holat = 'faol' and d.shartnoma_id in (select id from sh)
  ),
  qism as (
    select sh.id as sh_id, sh.asosiy, sh.mos, 0 as t, sh.jami_nds_bilan is not null and not exists (select 1 from ds where ds.shartnoma_id = sh.id and ds.jami_nds_bilan is not null) as joriy,
           jsonb_build_object('tur', case when sh.asosiy then 'shartnoma' else 'boshqa_shartnoma' end, 'id', sh.id, 'shartnoma_id', sh.id, 'raqam', sh.raqam, 'sana', sh.sana, 'turi', sh.turi, 'jami_nds_bilan', sh.jami_nds_bilan,
             'izoh', nullif(btrim(sh.izoh), '')) as j, sh.jami_nds_bilan as s, sh.id as id from sh
    union all
    select ds.shartnoma_id, sh.asosiy, sh.mos, 1, ds.rn = 1 and ds.jami_nds_bilan is not null,
           jsonb_build_object('tur', 'ds', 'id', ds.id, 'shartnoma_id', ds.shartnoma_id, 'raqam', ds.raqam, 'sana', ds.sana, 'jami_nds_bilan', ds.jami_nds_bilan, 'izoh', nullif(btrim(ds.izoh), '')), ds.jami_nds_bilan, ds.id
      from ds join sh on sh.id = ds.shartnoma_id
  )
  select jsonb_build_object('shartnoma_id', (select id from sh where asosiy), 'boshqa_soni', (select count(*) from sh where not asosiy and mos),
    'jami_nds_bilan', (select s from qism where asosiy and joriy limit 1), 'boshqa_nds_bilan', (select sum(s) from qism where not asosiy and mos and joriy),
    'qismlar', coalesce((select jsonb_agg(j || jsonb_build_object('olindi', asosiy and joriy, 'joriy', joriy, 'mos', mos) order by asosiy desc, sh_id, t, j->>'sana', id) from qism), '[]'::jsonb))
$$;
revoke all on function public._t2_shartnoma_qismlar_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_shartnoma_qismlar_v1(bigint, bigint) to service_role;
revoke all on function public.t2_korrektirovka_ol_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_korrektirovka_ol_v1(bigint, bigint, bigint, bigint) to service_role;

-- ===== 5. Yozish: bitta buyruq, amal bo'yicha =====
create or replace function public.t2_korrektirovka_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_id bigint, p_amal text, p_yuk jsonb, p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_korrektirovka; s public.t2_korrektirovka_qator; t public.t2_qator; a public.t2_korrektirovka_amal; x jsonb; v_n int := 0; v_holat text; v_ds record; v_son numeric; v_asl numeric; v_r jsonb;
        v_natija jsonb; y jsonb := coalesce(p_yuk, '{}'::jsonb); v_asos text; v_h bigint; v_ids jsonb := '[]'::jsonb; v_hol record; v_zm boolean; v_yangi boolean; v_xato text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if jsonb_typeof(y) <> 'object' then return jsonb_build_object('ok', false, 'code', 'YUK_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_korrektirovka:' || p_operation_id::text, 0));
  select * into a from public.t2_korrektirovka_amal where operation_id = p_operation_id;
  if found then
    if a.kompaniya_id <> p_kompaniya_id or a.amal is distinct from p_amal then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND', 'error', 'Bu amal raqami boshqa yozuvda ishlatilgan'); end if;
    return a.natija || '{"takror": true}'::jsonb;
  end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi'); end if;

  if p_amal = 'yarat' then
    if nullif(btrim(y->>'nom'), '') is null then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK', 'error', 'Korrektirovka nomini yozing'); end if;
    perform pg_advisory_xact_lock(hashtextextended('t2_korrektirovka_raqam:' || p_obyekt_id, 0));
    v_asos := coalesce(nullif(btrim(y->>'raqam'), ''), 'K-' || (select count(*) + 1 from public.t2_korrektirovka z where z.obyekt_id = p_obyekt_id));
    if exists (select 1 from public.t2_korrektirovka z where z.obyekt_id = p_obyekt_id and z.holat <> 'bekor' and lower(btrim(z.raqam)) = lower(v_asos)) then
      return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND', 'error', 'Bu raqamli korrektirovka bor: ' || v_asos);
    end if;
    insert into public.t2_korrektirovka (kompaniya_id, obyekt_id, raqam, sana, nom, izoh, actor_id)
    values (p_kompaniya_id, p_obyekt_id, v_asos, coalesce((y->>'sana')::date, current_date), btrim(y->>'nom'), nullif(btrim(y->>'izoh'), ''), p_actor_id) returning * into k;
  else
    perform pg_advisory_xact_lock(hashtextextended('t2_korrektirovka_hajm:' || p_obyekt_id, 0)); -- hajm hamma paketlar bo'yicha tekshiriladi
    select * into k from public.t2_korrektirovka z where z.id = p_id and z.obyekt_id = p_obyekt_id and z.kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Korrektirovka topilmadi'); end if;
    if p_kutilgan_versiya is distinct from k.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ZIDDIYAT', 'error', 'Korrektirovka oradan o''zgargan. Yangilab qayta urinib ko''ring', 'versiya', k.versiya); end if;
    if p_amal in ('sarlavha', 'qator_qosh', 'qator_tahrir', 'qator_olib_tashla', 'qator_ish', 'qator_bogla') and k.holat <> 'qoralama' then
      return jsonb_build_object('ok', false, 'code', 'QORALAMA_EMAS', 'error', 'Faqat qoralama o''zgartiriladi. Avval qoralamaga qaytaring');
    end if;

    if p_amal = 'sarlavha' then
      if nullif(btrim(y->>'nom'), '') is null or nullif(btrim(y->>'raqam'), '') is null then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK', 'error', 'Nom va raqam bo''sh bo''lmasin'); end if;
      if exists (select 1 from public.t2_korrektirovka z where z.obyekt_id = p_obyekt_id and z.id <> k.id and z.holat <> 'bekor' and lower(btrim(z.raqam)) = lower(btrim(y->>'raqam'))) then
        return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND', 'error', 'Bu raqamli korrektirovka bor');
      end if;
      update public.t2_korrektirovka set nom = btrim(y->>'nom'), raqam = btrim(y->>'raqam'), sana = coalesce((y->>'sana')::date, sana), izoh = nullif(btrim(y->>'izoh'), '') where id = k.id;

    elsif p_amal = 'qator_qosh' then
      if jsonb_typeof(y->'qatorlar') is distinct from 'array' or jsonb_array_length(y->'qatorlar') not between 1 and 500 then return jsonb_build_object('ok', false, 'code', 'QATORLAR_1_500', 'error', 'Bir martada 1 dan 500 tagacha ish qo''shiladi'); end if;
      begin -- bitta qator noto'g'ri bo'lsa hech biri yozilmaydi, sabab oddiy javob bo'lib qaytadi
        for x in select e from jsonb_array_elements(y->'qatorlar') e loop
          v_h := (x->>'hujjat_id')::bigint; v_son := (x->>'farq_hajm')::numeric; v_asl := null;
          if v_h is not null and not public._t2_korrektirovka_hujjat_v1(p_kompaniya_id, p_obyekt_id, v_h) then raise exception 'HUJJAT_YOQ: dalil hujjati topilmadi' using errcode = '22023'; end if;
          if v_son is null or v_son = 0 then raise exception 'HAJM_KERAK: «%» uchun farq hajmini yozing', left(coalesce(x->>'nom', '?'), 80) using errcode = '22023'; end if;
          if coalesce(x->>'tur', '') = 'yozma' then
            if nullif(btrim(x->>'nom'), '') is null or nullif(btrim(x->>'birlik'), '') is null or v_son <= 0 then raise exception 'YOZMA_NOTOGRI: ish nomi, birligi va hajmi kerak' using errcode = '22023'; end if;
            insert into public.t2_korrektirovka_qator (korrektirovka_id, kompaniya_id, obyekt_id, tur, nom, birlik, joy, farq_hajm, sabab_tur, asos_matn, hujjat_id, actor_id)
            values (k.id, p_kompaniya_id, p_obyekt_id, 'yozma', btrim(x->>'nom'), btrim(x->>'birlik'), nullif(btrim(x->>'joy'), ''), v_son, coalesce(nullif(x->>'sabab_tur', ''), 'smetada_yoq'), nullif(btrim(x->>'asos_matn'), ''), v_h, p_actor_id)
            returning * into s;
          else
            select * into t from public.t2_qator q where q.id = (x->>'qator_id')::bigint and q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.tur <> 'rz';
            if not found then raise exception 'QATOR_YOQ: smeta qatori topilmadi (%)', x->>'qator_id' using errcode = '22023'; end if;
            v_zm := coalesce(t.zamena, false) or t.change_type = 'REPLACEMENT'; v_yangi := not public.t2_qator_asl_v1(t.change_type, t.qoshimcha, t.zamena);
            -- Tur smetadan aniqlanadi, mijoz aytganidan emas.
            v_holat := case when v_zm then 'zamena' when v_yangi then 'qoshimcha' when v_son < 0 then 'kamaygan' else 'oshgan' end;
            if v_yangi and v_son < 0 then raise exception 'HAJM_MANFIY: qo''shimcha ish hajmi musbat bo''ladi («%»)', left(t.nom, 80) using errcode = '22023'; end if;
            if v_holat = 'kamaygan' and t.hajm is not null and v_son < -t.hajm then raise exception 'HAJM_KOP: «%» smetada % ta, undan ko''p kamaytirib bo''lmaydi', left(t.nom, 80), trim_scale(t.hajm) using errcode = '22023'; end if;
            if v_zm and t.replaces_line_id is not null and (x->>'asl_farq_hajm') is not null then
              v_asl := (x->>'asl_farq_hajm')::numeric;
              if v_asl > 0 or v_asl < -coalesce((select o.hajm from public.t2_qator o where o.id = t.replaces_line_id), 0) then raise exception 'ASL_HAJM_NOTOGRI: almashtirilgan asl hajm 0 bilan smeta hajmi orasida bo''ladi' using errcode = '22023'; end if;
            end if;
            if exists (select 1 from public.t2_korrektirovka_qator z where z.korrektirovka_id = k.id and z.qator_id = t.id) then continue; end if; -- ro'yxatda bor: takror qo'shilmaydi
            select h.smeta_hajm, h.fakt_hajm, h.f2_hajm into v_hol from public.t2_qator_holat h where h.id = t.id and h.obyekt_id = p_obyekt_id;
            insert into public.t2_korrektirovka_qator (korrektirovka_id, kompaniya_id, obyekt_id, tur, qator_id, asl_qator_id, asl_farq_hajm, nom, birlik, joy, farq_hajm, sabab_tur, asos_matn, hujjat_id, surat, actor_id)
            values (k.id, p_kompaniya_id, p_obyekt_id, v_holat, t.id, case when v_asl is not null then t.replaces_line_id end, v_asl, coalesce(nullif(btrim(t.nom), ''), 'Qator ' || t.id), t.birlik, nullif(btrim(x->>'joy'), ''), v_son,
                    coalesce(nullif(x->>'sabab_tur', ''), case v_holat when 'oshgan' then 'hajm_xatosi' when 'qoshimcha' then 'smetada_yoq' else 'loyiha_ozgardi' end), nullif(btrim(x->>'asos_matn'), ''), v_h,
                    jsonb_build_object('smeta_hajm', v_hol.smeta_hajm, 'fakt_hajm', v_hol.fakt_hajm, 'f2_hajm', v_hol.f2_hajm, 'vaqt', now()), p_actor_id)
            returning * into s;
            v_xato := public._t2_korrektirovka_hajm_xato_v1(s.id); if v_xato is not null then raise exception '%', v_xato using errcode = '22023'; end if;
          end if;
          v_n := v_n + 1; v_ids := v_ids || to_jsonb(s.id);
        end loop;
        if (select count(*) from public.t2_korrektirovka_qator z where z.korrektirovka_id = k.id) > 3000 then raise exception 'QATOR_KOP: bitta korrektirovkada 3000 tadan ko''p ish bo''lmaydi' using errcode = '22023'; end if;
      exception when invalid_parameter_value then
        return jsonb_build_object('ok', false, 'code', split_part(sqlerrm, ':', 1), 'error', btrim(substr(sqlerrm, strpos(sqlerrm, ':') + 1)));
      end;

    elsif p_amal in ('qator_tahrir', 'qator_olib_tashla', 'qator_ish', 'qator_bogla') then
      select * into s from public.t2_korrektirovka_qator z where z.id = (y->>'satr_id')::bigint and z.korrektirovka_id = k.id for update;
      if not found then return jsonb_build_object('ok', false, 'code', 'SATR_YOQ', 'error', 'Ro''yxatda bu ish topilmadi'); end if;
      if p_amal = 'qator_olib_tashla' then
        delete from public.t2_korrektirovka_qator where id = s.id; y := y || jsonb_build_object('_satr', to_jsonb(s)); -- o'chirilgan qator amal jurnalida qoladi
      elsif p_amal = 'qator_tahrir' then
        v_h := (y->>'hujjat_id')::bigint; v_son := coalesce((y->>'farq_hajm')::numeric, s.farq_hajm);
        if v_h is not null and not public._t2_korrektirovka_hujjat_v1(p_kompaniya_id, p_obyekt_id, v_h) then return jsonb_build_object('ok', false, 'code', 'HUJJAT_YOQ', 'error', 'Dalil hujjati topilmadi'); end if;
        if v_son = 0 or sign(v_son) <> sign(s.farq_hajm) then return jsonb_build_object('ok', false, 'code', 'HAJM_ISHORA', 'error', 'Farq hajmining ishorasi o''zgarmaydi va 0 bo''lmaydi'); end if;
        if s.tur = 'kamaygan' and v_son < -(select q.hajm from public.t2_qator q where q.id = s.qator_id) then return jsonb_build_object('ok', false, 'code', 'HAJM_KOP', 'error', 'Smetadagidan ko''p kamaytirib bo''lmaydi'); end if;
        -- Almashtirishda hajm o'zgarsa almashtirilgan asl hajm ham shu nisbatda o'zgaradi (smetadagidan ko'p emas).
        v_asl := case when s.asl_farq_hajm is null or v_son = s.farq_hajm then s.asl_farq_hajm else greatest(round(s.asl_farq_hajm * v_son / s.farq_hajm, 6), -coalesce((select q.hajm from public.t2_qator q where q.id = s.asl_qator_id), 0)) end;
        begin
          update public.t2_korrektirovka_qator set farq_hajm = v_son, asl_farq_hajm = v_asl, sabab_tur = coalesce(nullif(y->>'sabab_tur', ''), sabab_tur), asos_matn = case when y ? 'asos_matn' then nullif(btrim(y->>'asos_matn'), '') else asos_matn end,
               joy = case when y ? 'joy' then nullif(btrim(y->>'joy'), '') else joy end, hujjat_id = case when y ? 'hujjat_id' then v_h else hujjat_id end, yangilandi = now() where id = s.id;
          if v_son is distinct from s.farq_hajm then v_xato := public._t2_korrektirovka_hajm_xato_v1(s.id); if v_xato is not null then raise exception '%', v_xato using errcode = '22023'; end if; end if;
        exception when invalid_parameter_value then return jsonb_build_object('ok', false, 'code', split_part(sqlerrm, ':', 1), 'error', btrim(substr(sqlerrm, strpos(sqlerrm, ':') + 1))); end;
      elsif s.tur <> 'yozma' then return jsonb_build_object('ok', false, 'code', 'YOZMA_EMAS', 'error', 'Bu ish smetada allaqachon bor');
      else
        if p_amal = 'qator_ish' then
          if s.farq_hajm <= 0 then return jsonb_build_object('ok', false, 'code', 'HAJM_MANFIY', 'error', 'Bu ish smetadan o''chirilgan. Uni ro''yxatdan oling'); end if;
          -- Mavjud yo'l: «СМЕТАДАН ТАШҚАРИ ИШЛАР» bo'limi (yoki tanlangan bo'lim) + qo'shimcha ish + fakt, bitta tranzaksiyada.
          v_r := public.t2_fakt_smetadan_tashqari_v1(p_actor_id, p_kompaniya_id, p_obyekt_id, 'additional', (y->>'ota_qator_id')::bigint, null, s.nom, s.birlik, nullif(btrim(y->>'kod'), ''), s.farq_hajm,
                   coalesce((y->>'sana')::date, current_date), left('Korrektirovka ' || k.raqam || ': ' || coalesce(s.asos_matn, s.sabab_tur), 500), null, null, false, md5(p_operation_id::text || ':ish')::uuid,
                   (select q.versiya from public.t2_qator q where q.id = (y->>'ota_qator_id')::bigint and q.obyekt_id = p_obyekt_id));
          if coalesce((v_r->>'ok')::boolean, false) is not true or (v_r->>'qator_id') is null then return jsonb_build_object('ok', false, 'code', coalesce(v_r->>'code', 'ISH_YOZILMADI'), 'error', coalesce(v_r->>'error', case when v_r->>'code' like '%ROLE%' then 'Smetaga yangi ish kiritishga ruxsatingiz yo''q: PTO yoki rahbar kiritadi' else 'Ish smetaga yozilmadi' end)); end if;
          v_h := (v_r->>'qator_id')::bigint;
        else v_h := (y->>'qator_id')::bigint; end if;
        select * into t from public.t2_qator q where q.id = v_h and q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.tur <> 'rz';
        if not found then return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ', 'error', 'Smeta qatori topilmadi'); end if;
        if exists (select 1 from public.t2_korrektirovka_qator z where z.korrektirovka_id = k.id and z.qator_id = t.id) then return jsonb_build_object('ok', false, 'code', 'ROYXATDA_BOR', 'error', 'Bu smeta qatori ro''yxatda bor'); end if;
        v_zm := coalesce(t.zamena, false) or t.change_type = 'REPLACEMENT'; v_yangi := not public.t2_qator_asl_v1(t.change_type, t.qoshimcha, t.zamena);
        if s.farq_hajm <= 0 and (v_zm or v_yangi) then return jsonb_build_object('ok', false, 'code', 'HAJM_MANFIY', 'error', 'Kamaygan hajm faqat asl smeta ishiga bog''lanadi'); end if;
        begin
          update public.t2_korrektirovka_qator set qator_id = t.id, tur = case when v_zm then 'zamena' when v_yangi then 'qoshimcha' when s.farq_hajm < 0 then 'kamaygan' else 'oshgan' end, surat = surat || jsonb_build_object('yozma_nom', s.nom, 'yozma_birlik', s.birlik),
               nom = coalesce(nullif(btrim(t.nom), ''), s.nom), birlik = t.birlik, yangilandi = now() where id = s.id;
          v_xato := public._t2_korrektirovka_hajm_xato_v1(s.id); if v_xato is not null then raise exception '%', v_xato using errcode = '22023'; end if;
        exception when invalid_parameter_value then return jsonb_build_object('ok', false, 'code', split_part(sqlerrm, ':', 1), 'error', btrim(substr(sqlerrm, strpos(sqlerrm, ':') + 1))); end;
        v_ids := jsonb_build_array(t.id);
      end if;

    elsif p_amal = 'holat' then
      v_holat := y->>'holat';
      if v_holat is null or not ((k.holat, v_holat) in (('qoralama', 'kelishuvda'), ('qoralama', 'kelishildi'), ('kelishuvda', 'kelishildi'), ('kelishuvda', 'qoralama'), ('kelishildi', 'qoralama'), ('qoralama', 'bekor'), ('kelishuvda', 'bekor'))) then
        return jsonb_build_object('ok', false, 'code', 'HOLAT_OTISH', 'error', 'Bu holatdan unga o''tib bo''lmaydi');
      end if;
      if k.ds_id is not null then return jsonb_build_object('ok', false, 'code', 'DS_BOGLANGAN', 'error', 'Avval qo''shimcha kelishuvdan uzing'); end if;
      if v_holat in ('kelishuvda', 'kelishildi') then
        if not exists (select 1 from public.t2_korrektirovka_qator z where z.korrektirovka_id = k.id) then return jsonb_build_object('ok', false, 'code', 'ROYXAT_BOSH', 'error', 'Ro''yxatda ish yo''q'); end if;
        select count(*) into v_n from public.t2_korrektirovka_qator z where z.korrektirovka_id = k.id and z.asos_matn is null and z.hujjat_id is null;
        if v_n > 0 then return jsonb_build_object('ok', false, 'code', 'ASOS_YOQ', 'error', v_n || ' ta ishda asos yo''q: matn yoki dalil hujjatini qo''shing', 'soni', v_n); end if;
      end if;
      if v_holat = 'kelishildi' then
        select count(*) into v_n from public.t2_korrektirovka_qator z where z.korrektirovka_id = k.id and z.tur = 'yozma';
        if v_n > 0 then return jsonb_build_object('ok', false, 'code', 'SMETADA_YOQ', 'error', v_n || ' ta ish hali smetaga kiritilmagan: F-2 ga olinmaydi', 'soni', v_n); end if;
        if nullif(btrim(y->>'kelishgan_kim'), '') is null or (y->>'kelishuv_sana') is null then return jsonb_build_object('ok', false, 'code', 'KELISHUV_KERAK', 'error', 'Kim va qachon kelishganini yozing'); end if;
        v_h := (y->>'kelishuv_hujjat_id')::bigint;
        if v_h is not null and not public._t2_korrektirovka_hujjat_v1(p_kompaniya_id, p_obyekt_id, v_h) then return jsonb_build_object('ok', false, 'code', 'HUJJAT_YOQ', 'error', 'Kelishuv hujjati topilmadi'); end if;
        update public.t2_korrektirovka set holat = v_holat, kelishgan_kim = btrim(y->>'kelishgan_kim'), kelishuv_sana = (y->>'kelishuv_sana')::date, kelishuv_hujjat_id = v_h where id = k.id;
        -- Kelishilgan summa va o'sha paytdagi shartnoma jami muhrlanadi. Narxi to'liq bo'lmagan paket muhrlanmaydi (summasi hali noma'lum).
        v_r := public._t2_korrektirovka_hisob_v1(k.id);
        update public.t2_korrektirovka set muhr = jsonb_build_object('vaqt', now(), 'hisob', case when (v_r->>'toliq')::boolean then v_r end, 'shartnoma_jami', public._t2_shartnoma_qismlar_v1(p_kompaniya_id, p_obyekt_id)->'jami_nds_bilan') where id = k.id;
      else
        update public.t2_korrektirovka set holat = v_holat, kelishgan_kim = null, kelishuv_sana = null, kelishuv_hujjat_id = null, muhr = null where id = k.id;
      end if;

    elsif p_amal = 'ds_bogla' then
      if k.holat <> 'kelishildi' then return jsonb_build_object('ok', false, 'code', 'KELISHILMAGAN', 'error', 'Avval kelishilgan deb belgilang'); end if;
      if (y->>'ds_id') is not null then
        select d.id into v_ds from public.t2_shartnoma_ds d join public.t2_shartnoma_bog b on b.shartnoma_id = d.shartnoma_id and b.obyekt_id = p_obyekt_id and b.holat = 'faol'
         where d.id = (y->>'ds_id')::bigint and d.kompaniya_id = p_kompaniya_id and d.holat = 'faol' limit 1;
        if not found then return jsonb_build_object('ok', false, 'code', 'DS_YOQ', 'error', 'Bu obyekt shartnomasida bunday faol qo''shimcha kelishuv yo''q'); end if;
      end if;
      update public.t2_korrektirovka set ds_id = (y->>'ds_id')::bigint where id = k.id;
    else
      return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI', 'error', 'Noma''lum amal');
    end if;
    update public.t2_korrektirovka set versiya = versiya + 1, yangilandi = now() where id = k.id returning * into k;
  end if;

  v_natija := jsonb_build_object('ok', true, 'id', k.id, 'raqam', k.raqam, 'holat', k.holat, 'versiya', k.versiya, 'soni', v_n, 'idlar', v_ids);
  insert into public.t2_korrektirovka_amal (operation_id, kompaniya_id, korrektirovka_id, amal, yuk, natija, actor_id) values (p_operation_id, p_kompaniya_id, k.id, p_amal, y, v_natija, p_actor_id);
  return v_natija;
end $$;
revoke all on function public.t2_korrektirovka_yoz_v1(bigint, bigint, bigint, bigint, text, jsonb, integer, uuid) from public, anon, authenticated;
grant execute on function public.t2_korrektirovka_yoz_v1(bigint, bigint, bigint, bigint, text, jsonb, integer, uuid) to service_role;

-- ===== 6. F-2 tasdig'idan OLDIN ogohlantirishlar (faqat o'qish, hech narsani to'xtatmaydi) =====
create or replace function public._t2_akt_qator_yuk_v1(p_akt_id bigint, p_idlar bigint[] default null)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_agg(jsonb_build_object('qator_id', aq.qator_id, 'certified_quantity', coalesce(aq.certified_quantity, aq.hajm, 0), 'certified_unit_price', coalesce(aq.certified_unit_price, aq.narx),
           'certified_amount', coalesce(aq.certified_amount, aq.summa), 'raw_snapshot', aq.raw_snapshot) order by aq.id)
    from public.t2_akt_qator aq where aq.akt_id = p_akt_id and aq.qator_id is not null and (p_idlar is null or aq.qator_id = any (p_idlar))
$$;
revoke all on function public._t2_akt_qator_yuk_v1(bigint, bigint[]) from public, anon, authenticated;
grant execute on function public._t2_akt_qator_yuk_v1(bigint, bigint[]) to service_role;

create or replace function public.t2_f2_ogoh_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_akt_id bigint default null, p_qatorlar jsonb default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout to '20s' as $$
declare v_akt public.t2_akt; v_yuk jsonb := p_qatorlar; v_usul text := 'qoralama_yangi'; v_tasdiq boolean := false; v_ogoh jsonb := '[]'::jsonb; v_tekshirilmadi jsonb := '[]'::jsonb;
        v_lim jsonb; v_ozi jsonb; b record; v_idlar bigint[]; v_oz jsonb; v_p jsonb; v_yig jsonb; v_jam jsonb; r record; v_f numeric; v_old jsonb; v_x jsonb; v_soni int; v_aktlar bigint[]; v_nomalum int;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi'); end if;
  if p_akt_id is not null then
    select * into v_akt from public.t2_akt a where a.id = p_akt_id and a.obyekt_id = p_obyekt_id and a.tur = 'f2';
    if not found then return jsonb_build_object('ok', false, 'code', 'AKT_YOQ', 'error', 'F-2 topilmadi'); end if;
    v_tasdiq := v_akt.holat = 'tasdiqlangan'; v_usul := 'aktlar';
    if v_yuk is null then v_yuk := public._t2_akt_qator_yuk_v1(p_akt_id); end if;
  end if;
  if v_yuk is null or jsonb_typeof(v_yuk) <> 'array' or jsonb_array_length(v_yuk) = 0 then return jsonb_build_object('ok', true, 'ogohlar', '[]'::jsonb, 'tekshirilmadi', '[{"kod":"QATOR_YOQ"}]'::jsonb); end if;
  if jsonb_array_length(v_yuk) > 20000 then return jsonb_build_object('ok', false, 'code', 'QATOR_KOP'); end if;
  if exists (select 1 from public._t2_f2_qoralama_qator_v1(v_yuk) o left join public.t2_qator q on q.id = o.qator_id and q.obyekt_id = p_obyekt_id where q.id is null) then return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ'); end if;
  select x.paket into v_ozi from public._t2_summa_paket_v1(array[p_obyekt_id], v_usul, case when p_akt_id is null then null else array[p_akt_id] end, null, null, v_yuk) x limit 1;

  -- 1) Shartnoma. Raqam faqat QURAI ga KIRITILGAN qismlardan: qaysilari olingani va yana bo'lishi mumkinligi qaytariladi, «chegara oshdi» deb hukm qilinmaydi.
  v_lim := public._t2_f2_shartnoma_limit_v1(p_obyekt_id, case when v_tasdiq then null else p_akt_id end, case when v_tasdiq then null else v_ozi end);
  if coalesce((v_lim->>'tekshirildi')::boolean, false) then
    if (v_lim->>'oshdi')::boolean then
      v_ogoh := v_ogoh || (jsonb_build_object('kod', 'SHARTNOMA_SUMMASI', 'kiritilgan_qqs_bilan', v_lim->'shartnoma_summa_qqs_bilan', 'f2_jami_qqs_bilan', v_lim->'jami_qqs_bilan', 'shu_f2_qqs_bilan', v_ozi->'qqs_bilan',
        'farq_qqs_bilan', v_lim->'oshiq_qqs_bilan', 'obyekt_soni', jsonb_array_length(v_lim->'obyekt_idlar')) || public._t2_shartnoma_qismlar_v1(p_kompaniya_id, p_obyekt_id));
    end if;
  else v_tekshirilmadi := v_tekshirilmadi || jsonb_build_object('kod', 'SHARTNOMA_SUMMASI', 'sabab', v_lim->>'sabab'); end if;

  -- 2-3) Ekspertiza svodida summasi yakuniy yoki ustama olinmaydigan bo'limlar.
  for b in select y.*, q.nom as bolim_nom from public.t2_svod_yaxlit y join public.t2_qator q on q.id = y.qator_id where y.faol and y.obyekt_id = p_obyekt_id and y.turi in ('svod', 'ustamasiz') order by y.id loop
    -- versiya: tarix - bo'lim ostidagi hamma qator (almashtirilgan smetadagi F-2 ham shu bo'limniki).
    with recursive d(id) as (select b.qator_id union all select c.id from d join public.t2_qator c on c.ota_id = d.id) select array_agg(d.id) into v_idlar from d;
    select jsonb_agg(e) into v_oz from jsonb_array_elements(v_yuk) e where (e->>'qator_id')::bigint = any (v_idlar);
    if v_oz is null then continue; end if;
    select x.paket into v_p from public._t2_summa_paket_v1(array[p_obyekt_id], v_usul, case when p_akt_id is null then null else array[p_akt_id] end, null, null, v_oz) x limit 1;
    v_f := public._t2_pul_farq_v1((v_p->>'ustamali')::numeric, (v_p->>'ustamasiz')::numeric);
    if v_f > 1 then
      v_ogoh := v_ogoh || jsonb_build_object('kod', 'BOLIM_USTAMA', 'bolim_qator_id', b.qator_id, 'bolim', b.bolim_nom, 'turi', b.turi, 'ustamasiz', v_p->'ustamasiz', 'ustamali', v_p->'ustamali', 'ustama', v_f,
        'manba', b.dalil, 'sabab', b.sabab);
    end if;
    if b.svod_summa is not null then
      v_yig := '[]'::jsonb;
      -- Belgidan OLDIN tasdiqlangan F-2: imzolangan summada ustama bo'lishi mumkin, yadro esa uni ustamasiz ko'rsatadi.
      select coalesce(jsonb_agg(jsonb_build_object('akt_id', a.id, 'raqam', a.raqam, 'oy', a.oy) order by a.oy, a.id) filter (where a.lifecycle_approved_at < b.yaratildi), '[]'::jsonb), array_agg(a.id) into v_old, v_aktlar
        from public.t2_akt a where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and exists (select 1 from public.t2_akt_qator aq where aq.akt_id = a.id and aq.qator_id = any (v_idlar));
      -- Podvali (blok va koeffitsientlari) bir xil aktlar BITTA chaqiruvda hisoblanadi: akt boshiga chaqirish katta obyektda sekin.
      for r in select min(g.id) as vakil, array_agg(g.id) as idlar
                 from (select o.id, (select jsonb_agg(jsonb_build_array(ap.blok, ap.nk) order by ap.blok) from public.t2_akt_podval ap where ap.akt_id = o.id) as nk from unnest(v_aktlar) o(id)) g group by g.nk loop
        select jsonb_agg(e) into v_x from unnest(r.idlar) o(id) cross join lateral jsonb_array_elements(public._t2_akt_qator_yuk_v1(o.id, v_idlar)) e;
        select x.paket into v_x from public._t2_summa_paket_v1(array[p_obyekt_id], 'aktlar', array[r.vakil], null, null, v_x) x limit 1;
        if v_x is not null then v_yig := v_yig || jsonb_build_array(v_x); end if;
      end loop;
      v_jam := public._t2_summa_paket_jam_v1(case when v_tasdiq then v_yig else v_yig || jsonb_build_array(v_p) end);
      v_f := public._t2_pul_farq_v1((v_jam->>'qqs_bilan')::numeric, b.svod_summa);
      if v_f > 1 then
        v_ogoh := v_ogoh || jsonb_build_object('kod', 'BOLIM_EKSPERTIZA', 'bolim_qator_id', b.qator_id, 'bolim', b.bolim_nom, 'chegara_qqs_bilan', b.svod_summa, 'f2_jami_qqs_bilan', v_jam->'qqs_bilan', 'shu_f2_qqs_bilan', v_p->'qqs_bilan',
          'farq_qqs_bilan', v_f, 'manba', b.dalil, 'sabab', b.sabab);
      end if;
      if jsonb_array_length(v_old) > 0 then
        v_ogoh := v_ogoh || jsonb_build_object('kod', 'BOLIM_OLDINGI_F2', 'bolim_qator_id', b.qator_id, 'bolim', b.bolim_nom, 'belgi_vaqti', b.yaratildi, 'aktlar', v_old, 'chegara_qqs_bilan', b.svod_summa, 'manba', b.dalil);
      end if;
    end if;
  end loop;

  -- 4) Kelishuvsiz ish: qo'shimcha/zamena qator yoki smetadan ortgan hajm, faol qo'shimcha kelishuvga bog'langan korrektirovkada yetarli hajm yo'q.
  with oz as (select o.qator_id, sum(o.qty) as qty, sum(coalesce(o.amt, o.summa)) as amt from public._t2_f2_qoralama_qator_v1(v_yuk) o group by o.qator_id),
  l as (
    select oz.*, case when p.id is not null and p.tur <> 'rz' and (public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena) or not public.t2_qator_asl_v1(p.change_type, p.qoshimcha, p.zamena)) then p.id else q.id end as ish_id
      from oz join public.t2_qator q on q.id = oz.qator_id left join public.t2_qator p on p.id = q.ota_id
  ),
  i as (
    select q.id, q.nom, q.birlik, not public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena) as yangi, h.smeta_hajm, coalesce(h.f2_hajm, 0) + case when v_tasdiq then 0 else coalesce(ozi.qty, 0) end as f2_jami, ozi.qty as oz_hajm,
           coalesce(k.kelishilgan, 0) as kelishilgan, coalesce(k.kutilmoqda, 0) as kutilmoqda, s.amt
      from (select l.ish_id, sum(l.amt) as amt from l group by l.ish_id) s
      join public.t2_qator q on q.id = s.ish_id and q.tur <> 'rz'
      left join lateral (select h.smeta_hajm, h.f2_hajm from public.t2_qator_holat h where h.id = q.id) h on true
      left join oz ozi on ozi.qator_id = q.id
      left join (select * from public._t2_korrektirovka_qamrov_v1(p_obyekt_id)) k on k.qator_id = q.id
  ),
  t as (
    select i.*, case when i.yangi then i.f2_jami - i.kelishilgan else i.f2_jami - i.smeta_hajm - i.kelishilgan end as ortiq from i
     where case when i.yangi then i.oz_hajm is null and i.kelishilgan = 0 or i.oz_hajm > 0 and i.f2_jami > i.kelishilgan + greatest(0.0001, i.kelishilgan * 0.00001)
                else i.oz_hajm > 0 and i.smeta_hajm >= 0 and i.f2_jami > i.smeta_hajm + i.kelishilgan + greatest(0.0001, i.smeta_hajm * 0.00001) end
  )
  select count(*), jsonb_build_object('yangi_soni', count(*) filter (where t.yangi), 'oshgan_soni', count(*) filter (where not t.yangi), 'kutilmoqda_soni', count(*) filter (where t.kutilmoqda <> 0),
           'qatorlar', (select jsonb_agg(jsonb_build_object('qator_id', z.id, 'nom', z.nom, 'birlik', z.birlik, 'yangi', z.yangi, 'smeta_hajm', case when z.yangi then null else z.smeta_hajm end, 'f2_jami_hajm', z.f2_jami, 'kelishilgan_hajm', z.kelishilgan,
               'ortiq_hajm', z.ortiq, 'kutilmoqda_hajm', z.kutilmoqda, 'ustamasiz', z.amt) order by z.amt desc nulls last, z.id) from (select * from t order by t.amt desc nulls last, t.id limit 50) z)),
         (select jsonb_agg(e) from jsonb_array_elements(v_yuk) e where (e->>'qator_id')::bigint in (select l.qator_id from l join t on t.id = l.ish_id and t.yangi)),
         (select count(*) from i where not i.yangi and i.oz_hajm > 0 and i.smeta_hajm is null)
    into v_soni, v_x, v_oz, v_nomalum from t;
  if v_nomalum > 0 then v_tekshirilmadi := v_tekshirilmadi || jsonb_build_object('kod', 'HAJM_NOMALUM', 'soni', v_nomalum); end if;
  if v_soni > 0 then
    v_p := null;
    -- Summa faqat butunlay kelishuvsiz (yangi) ishlarga: ortgan hajmda smetadagi qismi ham shu qatorda.
    if v_oz is not null then select x.paket into v_p from public._t2_summa_paket_v1(array[p_obyekt_id], v_usul, case when p_akt_id is null then null else array[p_akt_id] end, null, null, v_oz) x limit 1; end if;
    v_ogoh := v_ogoh || (jsonb_build_object('kod', 'KELISHUVSIZ_ISH', 'soni', v_soni, 'yangi_qqs_bilan', v_p->'qqs_bilan') || v_x);
  end if;
  if not public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then
    -- Pul huquqi yo'q odamga faqat hajmga oid ogohlantirish, summasiz.
    select coalesce(jsonb_agg((e - 'yangi_qqs_bilan') || jsonb_build_object('yangi_qqs_bilan', null, 'qatorlar', (select jsonb_agg(z || '{"ustamasiz": null}'::jsonb) from jsonb_array_elements(e->'qatorlar') z))), '[]'::jsonb) into v_ogoh
      from jsonb_array_elements(v_ogoh) e where e->>'kod' = 'KELISHUVSIZ_ISH';
    return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'akt_id', p_akt_id, 'shu_f2_qqs_bilan', null, 'ogohlar', v_ogoh, 'tekshirilmadi', v_tekshirilmadi || '[{"kod": "PUL_YOPIQ"}]'::jsonb, 'pul_yashirin', true);
  end if;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'akt_id', p_akt_id, 'shu_f2_qqs_bilan', v_ozi->'qqs_bilan', 'ogohlar', v_ogoh, 'tekshirilmadi', v_tekshirilmadi);
end $$;
revoke all on function public.t2_f2_ogoh_v1(bigint, bigint, bigint, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.t2_f2_ogoh_v1(bigint, bigint, bigint, bigint, jsonb) to service_role;

-- Versiya qo'riqchisi (t2_versiya_xabardorlik_audit_v1): bular qatorni paket yoki akt orqali ID bo'yicha o'qiydi, almashtirilgan smeta qatori ham kerak.
comment on function public._t2_korrektirovka_hajm_xato_v1(bigint) is 'versiya: tarix - paketdagi qator ID bo''yicha; hajm hamma paketlar bo''yicha solishtiriladi';
comment on function public._t2_korrektirovka_barg_v1(bigint) is 'versiya: tarix - paketdagi qator va resurslari ID bo''yicha; almashtirilgan smeta qatori ham o''z narxida qoladi';
comment on function public.t2_korrektirovka_ol_v1(bigint, bigint, bigint, bigint) is 'versiya: tarix - paketdagi qatorning kod va nomi ID bo''yicha';
comment on function public.t2_f2_ogoh_v1(bigint, bigint, bigint, bigint, jsonb) is 'versiya: tarix - F-2 qatori akt orqali ID bo''yicha; bo''lim ostidagi eski versiya F-2 lari ham shu bo''limniki. F-2 tasdig''idan oldingi ogohlantirishlar, hech narsani to''xtatmaydi';

notify pgrst, 'reload schema';
commit;
