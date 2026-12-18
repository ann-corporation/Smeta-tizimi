-- OBUNA-USD-YUK-20261218 (egasi 18.12.2026): obuna narxi DOLLARDA; limit narxdan kelib chiqadi; kompaniya narxi = baza + YUK bo'yicha qo'shimcha.
-- Egasi so'zi (18.12): «dollarda hisoblanishi kerakda. 5$ oylik bo'lsin oddiyroq tarif 20$ kuchliroq 100$ to'liq tizimlashgan ekotizim.
--   kompaniya uchun xuddi shu stil faqat boshqacha korporativ xizmat bilan. yani tizimga nagruzkasiga qarab hisoblab berishi kerakda.
--   har taraflama qilinadigan va ishlatiladigan narsalaridan qarab narx berilshi kerak masalan 500mb datadrive obyektlar sonlariga.»
-- 20270212009500 (obuna + 5 soatlik/haftalik oyna) ustiga quriladi; o'sha fayl O'ZGARMAGAN.
--
-- Nima o'zgaradi:
--   1) t2_obuna_reja: oylik_usd, yillik_usd, limit_asos_usd. Shaxsiy: bepul $0, oddiy $5, kuchli $20, ekotizim $100 (yillik default = oylik x 12 x 0.8,
--      pultda o'zgaradi). Kompaniya: jamoa_oddiy / jamoa_kuchli / jamoa_ekotizim (baza narx + yuk). Eski pro/max/jamoa_pro/jamoa_max NOFAOL (o'chirilmaydi).
--      narx_belgilandi=true FAQAT narx qo'yilgan rejalarda. To'lov so'mda: so'm = USD x t2_token_sozlama.usd_kurs, QQS (12%) ustiga.
--   2) Limit (QURAI token): haftalik = asos_usd x usd_kurs / token_som / hafta_oy(4.33) x k; 5 soatlik = haftalik / 4. k, hafta_oy — pultdagi
--      t2_obuna_sozlama. Limit ustuni null bo'lsa formula, qo'lda qo'yilgan bo'lsa — qo'lda qiymat. Formula FAQAT serverda (mijozga foiz).
--      asos_usd: kompaniya rejasida har a'zoning o'rin limiti (limit_asos_usd), shaxsiyda oylik_usd. _t2_obuna_yech_v1 / t2_obuna_holat_v1 shu
--      yagona _t2_obuna_limit_v1 dan o'qiydi (boshqa o'zgarish yo'q; faol obuna bo'lmasa xatti-harakat avvalgidek).
--   3) Yuk: faol a'zolar (o'rin), faol obyektlar, disk (Disk xizmatining _t2_hm_kvota_v1 ishlatilgan bayti), oylik sarf (t2_token_harakat).
--      BIR MARTA o'lchanib t2_obuna_yuk_kesh da saqlanadi (muddat: sozlama.yuk_kesh_soat); o'qish RPC si (GET, stable) yangi kesh bor bo'lsa
--      faqat keshdan o'qiydi, eskirgan bo'lsa jonli o'lchaydi (YOZMAYDI); keshni t2_obuna_yuk_kesh_yangila_v1 (service_role, cron/pult) yangilaydi.
--      Har reja uchun kvota va ortiq birlik narxi: t2_obuna_yuk_narx (pultda tahrir). Boshlang'ich qiymatlar — NAMUNA; egasi o'zgartiradi.
--   4) RPC: t2_obuna_yuk_hisob_v1 (boss/admin), t2_obuna_rejalar_v1 va t2_obuna_sorov_v1 USD ga o'tadi; pult: t2_boshqaruv_obuna_usd_v1,
--      _narx_saqla_v1, _yuk_saqla_v1, _sozlama_saqla_v1.
-- Mavjud disk 100/300 MB bepul qoidasi va «o'chirilmaydi» qoidasi O'ZGARMAYDI (disk funksiyalariga tegilmaydi; faqat o'qiladi).
-- Prod'ga egasi «ha» desagina qo'llanadi. Qaytarish: .rollback.sql. Qabul: .acceptance.sql. BEGIN/COMMIT yo'q.
set local statement_timeout = '60s';

-- ═══ 1. Ustunlar va jadvallar ═══
alter table public.t2_obuna_reja add column if not exists oylik_usd numeric(12,2) check (oylik_usd is null or oylik_usd >= 0);   -- QQS siz; kompaniyada = baza
alter table public.t2_obuna_reja add column if not exists yillik_usd numeric(12,2) check (yillik_usd is null or yillik_usd >= 0);
alter table public.t2_obuna_reja add column if not exists limit_asos_usd numeric(12,2) check (limit_asos_usd is null or limit_asos_usd >= 0); -- limit formulasi asosi (null = oylik_usd)

create table if not exists public.t2_obuna_sozlama (
  id integer primary key check (id = 1),
  k numeric(8,4) not null default 1.0 check (k > 0),                       -- limit koeffitsiyenti (pultda)
  hafta_oy numeric(6,3) not null default 4.33 check (hafta_oy > 0),         -- oyda necha hafta
  yuk_kesh_soat integer not null default 6 check (yuk_kesh_soat between 0 and 168),
  yangilandi timestamptz not null default now());
insert into public.t2_obuna_sozlama(id) values (1) on conflict (id) do nothing;

create table if not exists public.t2_obuna_yuk_narx (
  reja_kod text not null references public.t2_obuna_reja(kod),
  ulchov text not null check (ulchov in ('azo', 'obyekt', 'disk_mb', 'sarf')),
  kvota numeric(14,2) not null default 0 check (kvota >= 0),               -- bazaga kiritilgan miqdor
  qadam numeric(14,2) not null default 1 check (qadam > 0),                -- ortiqcha birlik hajmi (azo=1, disk=MB, sarf=token)
  qadam_usd numeric(12,4) not null default 0 check (qadam_usd >= 0),       -- har ortiq qadam narxi, USD (QQS siz)
  yangilandi timestamptz not null default now(),
  primary key (reja_kod, ulchov));

create table if not exists public.t2_obuna_yuk_kesh (
  kompaniya_id bigint primary key references public.t2_kompaniya(id) on delete cascade,
  azo integer not null,
  obyekt integer not null,
  disk_bayt bigint not null,
  oylik_sarf numeric(18,2) not null,
  hisoblandi timestamptz not null default now());

alter table public.t2_obuna_sozlama enable row level security;
alter table public.t2_obuna_yuk_narx enable row level security;
alter table public.t2_obuna_yuk_kesh enable row level security;
revoke all on public.t2_obuna_sozlama, public.t2_obuna_yuk_narx, public.t2_obuna_yuk_kesh from public, anon, authenticated;
comment on table public.t2_obuna_yuk_narx is 'Kompaniya obunasi: har reja uchun kvota va ortiq birlik narxi (USD, QQS siz). Boshlang''ich qiymatlar NAMUNA; egasi pultdan o''zgartiradi.';
comment on table public.t2_obuna_yuk_kesh is 'Kompaniya yuki (a''zo, obyekt, disk, oylik sarf): bir marta o''lchanadi, muddat ichida keshdan o''qiladi.';

-- ═══ 2. Seed (NAMUNA qiymatlar; mavjud qo'lda qiymat ustidan yozilmaydi) ═══
insert into public.t2_obuna_reja(kod, nom, daraja, tavsif, oylik_usd, yillik_usd, limit_asos_usd, narx_belgilandi, tartib) values
  ('bepul', 'Bepul', 'shaxsiy', 'Boshlang''ich shaxsiy reja', 0, 0, null, true, 10),
  ('oddiy', 'Oddiy', 'shaxsiy', 'Oddiyroq tarif', 5, 48, null, true, 20),
  ('kuchli', 'Kuchli', 'shaxsiy', 'Kuchliroq tarif', 20, 192, null, true, 30),
  ('ekotizim', 'Ekotizim', 'shaxsiy', 'To''liq tizimlashgan ekotizim', 100, 960, null, true, 40),
  ('jamoa_oddiy', 'Jamoa Oddiy', 'kompaniya', 'Kompaniya: asosiy xizmatlar, yukka qarab hisob', 15, 144, 5, true, 50),
  ('jamoa_kuchli', 'Jamoa Kuchli', 'kompaniya', 'Kompaniya: kuchliroq xizmat, yukka qarab hisob', 60, 576, 20, true, 60),
  ('jamoa_ekotizim', 'Jamoa Ekotizim', 'kompaniya', 'Kompaniya: to''liq tizimlashgan ekotizim, yukka qarab hisob', 300, 2880, 100, true, 70)
on conflict (kod) do update set
  oylik_usd = coalesce(public.t2_obuna_reja.oylik_usd, excluded.oylik_usd),
  yillik_usd = coalesce(public.t2_obuna_reja.yillik_usd, excluded.yillik_usd),
  limit_asos_usd = coalesce(public.t2_obuna_reja.limit_asos_usd, excluded.limit_asos_usd),
  narx_belgilandi = case when public.t2_obuna_reja.oylik_usd is null then true else public.t2_obuna_reja.narx_belgilandi end;
-- eski placeholder rejalar (narx hech qachon qo'yilmagan): nofaol, o'chirilmaydi
update public.t2_obuna_reja set faol = false, yangilandi = now() where kod in ('pro', 'max', 'jamoa_pro', 'jamoa_max') and oylik_usd is null and faol;

-- Yuk narxlari: NAMUNA (egasi o'zgartiradi). azo = a'zo (o'rin), obyekt, disk_mb = Disk xizmati hajmi (MB), sarf = oylik token sarfi.
insert into public.t2_obuna_yuk_narx(reja_kod, ulchov, kvota, qadam, qadam_usd) values
  ('jamoa_oddiy', 'azo', 3, 1, 4), ('jamoa_oddiy', 'obyekt', 5, 1, 2), ('jamoa_oddiy', 'disk_mb', 1000, 500, 1), ('jamoa_oddiy', 'sarf', 20000, 1000, 0.5),
  ('jamoa_kuchli', 'azo', 10, 1, 8), ('jamoa_kuchli', 'obyekt', 25, 1, 2), ('jamoa_kuchli', 'disk_mb', 5000, 1000, 2), ('jamoa_kuchli', 'sarf', 100000, 1000, 0.4),
  ('jamoa_ekotizim', 'azo', 30, 1, 25), ('jamoa_ekotizim', 'obyekt', 100, 1, 2), ('jamoa_ekotizim', 'disk_mb', 50000, 10000, 15), ('jamoa_ekotizim', 'sarf', 500000, 1000, 0.3)
on conflict (reja_kod, ulchov) do nothing;

-- ═══ 3. Limit: narxdan (yagona manba) ═══
-- Natija: [5 soatlik, haftalik] (QURAI token). Ustun null bo'lsa formula (asos_usd > 0 bo'lsa), aks holda null (obuna qoplamaydi — avvalgidek).
create or replace function public._t2_obuna_limit_v1(j public.t2_obuna_reja) returns numeric[]
language plpgsql stable set search_path = public, pg_temp as $$
declare v_asos numeric := coalesce(j.limit_asos_usd, j.oylik_usd); v_h numeric; t public.t2_token_sozlama%rowtype; s public.t2_obuna_sozlama%rowtype;
begin
  if v_asos is not null and v_asos > 0 then
    select * into t from public.t2_token_sozlama where id = 1;
    select * into s from public.t2_obuna_sozlama where id = 1;
    if t.token_som is not null and t.token_som > 0 and t.usd_kurs is not null then
      v_h := round(v_asos * t.usd_kurs / t.token_som / s.hafta_oy * s.k, 2);
    end if;
  end if;
  return array[coalesce(j.limit_5soat, round(v_h / 4, 2)), coalesce(j.limit_hafta, v_h)];
end $$;

-- ═══ 3b. Yagona helper: limit endi _t2_obuna_limit_v1 dan (qolgani 20270212009500 bilan bir xil) ═══
create or replace function public._t2_obuna_yech_v1(p_kompaniya_id bigint, p_actor_id bigint, p_token numeric,
  p_majburiy boolean default false, p_sinov boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype; r public.t2_obuna_oyna%rowtype; j public.t2_obuna_reja%rowtype; v_hamyon bigint := p_kompaniya_id;
  v5b timestamptz; v5s numeric; vhb timestamptz; vhs numeric; v_sig5 boolean; v_sigh boolean; v_tik timestamptz; v_lim numeric[];
begin
  if p_actor_id is null or p_token is null or p_token <= 0 then return jsonb_build_object('manba', 'balans', 'hamyon', p_kompaniya_id); end if;
  o := public._t2_obuna_kontekst_v1(p_kompaniya_id, p_actor_id, not coalesce(p_sinov, false));
  if o.id is null then return jsonb_build_object('manba', 'balans', 'hamyon', p_kompaniya_id); end if;
  if o.daraja = 'shaxsiy' then
    v_hamyon := coalesce((select k.id from public.t2_kompaniya k where k.shaxsiy_egasi_id = p_actor_id), p_kompaniya_id);
  end if;
  select * into j from public.t2_obuna_reja where kod = o.reja_kod;
  v_lim := public._t2_obuna_limit_v1(j);   -- narxdan (USD) yoki qo'lda qo'yilgan limit
  if coalesce(p_sinov, false) then
    select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
  else
    perform pg_advisory_xact_lock(hashtextextended('t2_obuna_oyna:' || o.id || ':' || p_actor_id, 0));
    insert into public.t2_obuna_oyna(obuna_id, foydalanuvchi_id) values (o.id, p_actor_id) on conflict do nothing;
    select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id for update;
  end if;
  v5b := case when r.oyna5_boshlandi is not null and now() < r.oyna5_boshlandi + interval '5 hours' then r.oyna5_boshlandi end;
  v5s := case when v5b is not null then r.oyna5_sarf else 0 end;
  vhb := public._t2_obuna_hafta_boshi_v1(o.boshlandi, now());
  vhs := case when r.hafta_boshlandi = vhb then r.hafta_sarf else 0 end;
  v_sig5 := v_lim[1] is not null and v5s + p_token <= v_lim[1];
  v_sigh := v_lim[2] is not null and vhs + p_token <= v_lim[2];
  if (v_sig5 and v_sigh) or (coalesce(p_majburiy, false) and not o.ortiqcha_ruxsat) then
    if not coalesce(p_sinov, false) then
      update public.t2_obuna_oyna set oyna5_boshlandi = coalesce(v5b, now()), oyna5_sarf = v5s + p_token, hafta_boshlandi = vhb, hafta_sarf = vhs + p_token
       where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
    end if;
    return jsonb_build_object('manba', 'obuna', 'obuna_id', o.id, 'hamyon', v_hamyon);
  end if;
  if o.ortiqcha_ruxsat then return jsonb_build_object('manba', 'balans', 'ortiqcha', true, 'obuna_id', o.id, 'hamyon', v_hamyon); end if;
  v_tik := greatest(case when not v_sig5 then v5b + interval '5 hours' end, case when not v_sigh then vhb + interval '7 days' end);
  return jsonb_build_object('manba', null, 'code', 'LIMIT_TUGADI', 'tiklanadi', v_tik, 'oyna', case when not v_sigh then 'hafta' else '5soat' end, 'obuna_id', o.id);
end $$;
create or replace function public.t2_obuna_holat_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype; j public.t2_obuna_reja%rowtype; r public.t2_obuna_oyna%rowtype; v5b timestamptz; v5s numeric; vhb timestamptz; vhs numeric;
  v_sorov jsonb; v_foiz5 integer; v_foizh integer; v_lim numeric[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select jsonb_build_object('reja_kod', s.reja_kod, 'davr', s.davr, 'holat', s.holat, 'yaratildi', s.yaratildi) into v_sorov
    from public.t2_obuna_sorov s where s.foydalanuvchi_id = p_actor_id and s.holat = 'kutilmoqda' order by s.id desc limit 1;
  o := public._t2_obuna_kontekst_v1(p_kompaniya_id, p_actor_id, false);
  if o.id is null then
    return jsonb_build_object('ok', true, 'obuna', null, 'oyna_5soat', null, 'hafta', null, 'balans', public.t2_token_balans(p_kompaniya_id), 'sorov', v_sorov);
  end if;
  select * into j from public.t2_obuna_reja where kod = o.reja_kod;
  v_lim := public._t2_obuna_limit_v1(j);
  select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
  v5b := case when r.oyna5_boshlandi is not null and now() < r.oyna5_boshlandi + interval '5 hours' then r.oyna5_boshlandi end;
  v5s := case when v5b is not null then r.oyna5_sarf else 0 end;
  vhb := public._t2_obuna_hafta_boshi_v1(o.boshlandi, now());
  vhs := case when r.hafta_boshlandi = vhb then r.hafta_sarf else 0 end;
  v_foiz5 := case when v_lim[1] is null then null when v_lim[1] <= 0 then 100 else least(100, floor(v5s * 100 / v_lim[1]))::integer end;
  v_foizh := case when v_lim[2] is null then null when v_lim[2] <= 0 then 100 else least(100, floor(vhs * 100 / v_lim[2]))::integer end;
  return jsonb_build_object('ok', true,
    'obuna', jsonb_build_object('reja_kod', o.reja_kod, 'nom', j.nom, 'daraja', o.daraja, 'davr', o.davr, 'tugaydi', o.tugaydi,
      'ortiqcha_ruxsat', o.ortiqcha_ruxsat, 'ortiqcha_kim', o.daraja,
      'boshqara_oladi', case when o.daraja = 'kompaniya' then public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) else true end),
    'oyna_5soat', case when v_foiz5 is null then null else jsonb_build_object('foiz', v_foiz5, 'tiklanadi', v5b + interval '5 hours') end,
    'hafta', case when v_foizh is null then null else jsonb_build_object('foiz', v_foizh, 'tiklanadi', vhb + interval '7 days') end,
    'balans', public.t2_token_balans(p_kompaniya_id), 'sorov', v_sorov);
end $$;

-- ═══ 4. Yuk o'lchash va kesh ═══
create or replace function public._t2_obuna_yuk_olchash_v1(p_kompaniya_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'azo', (select count(*) from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol'),
    'obyekt', (select count(*) from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol'),
    'disk_bayt', coalesce((public._t2_hm_kvota_v1(p_kompaniya_id, null)->>'ishlatilgan')::bigint, 0),
    'oylik_sarf', greatest(coalesce((select sum(-h.miqdor) from public.t2_token_harakat h
        where h.kompaniya_id = p_kompaniya_id and h.tur in ('sarf', 'qaytarish') and h.amal is distinct from 'hujjat_xotira'
          and h.yaratildi >= date_trunc('month', now())), 0), 0)) $$;

-- O'qish (stable): kesh yangi bo'lsa faqat keshdan; eskirgan/yo'q bo'lsa jonli o'lchaydi (yozmaydi).
create or replace function public._t2_obuna_yuk_ol_v1(p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.t2_obuna_yuk_kesh%rowtype; v_soat integer; v jsonb;
begin
  select yuk_kesh_soat into v_soat from public.t2_obuna_sozlama where id = 1;
  select * into c from public.t2_obuna_yuk_kesh where kompaniya_id = p_kompaniya_id;
  if found and c.hisoblandi > now() - make_interval(hours => coalesce(v_soat, 6)) then
    return jsonb_build_object('azo', c.azo, 'obyekt', c.obyekt, 'disk_bayt', c.disk_bayt, 'oylik_sarf', c.oylik_sarf, 'keshdan', true, 'hisoblandi', c.hisoblandi);
  end if;
  v := public._t2_obuna_yuk_olchash_v1(p_kompaniya_id);
  return v || jsonb_build_object('keshdan', false, 'hisoblandi', now());
end $$;

-- Yozish (volatile; cron yoki pult): bitta kompaniya yoki eskirgan keshlar + faol kompaniya obunalari. Qaytadi: yangilangan soni.
create or replace function public.t2_obuna_yuk_kesh_yangila_v1(p_kompaniya_id bigint default null, p_majbur boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare k bigint; v jsonb; v_soat integer; v_n integer := 0;
begin
  select yuk_kesh_soat into v_soat from public.t2_obuna_sozlama where id = 1;
  for k in
    select x.kid from (
      select p_kompaniya_id as kid where p_kompaniya_id is not null
      union
      select f.kompaniya_id from public.t2_obuna_faol f where p_kompaniya_id is null and f.holat = 'faol' and f.daraja = 'kompaniya' and f.kompaniya_id is not null) x
     where coalesce(p_majbur, false) or not exists (select 1 from public.t2_obuna_yuk_kesh c where c.kompaniya_id = x.kid and c.hisoblandi > now() - make_interval(hours => coalesce(v_soat, 6)))
  loop
    v := public._t2_obuna_yuk_olchash_v1(k);
    insert into public.t2_obuna_yuk_kesh(kompaniya_id, azo, obyekt, disk_bayt, oylik_sarf, hisoblandi)
    values (k, (v->>'azo')::integer, (v->>'obyekt')::integer, (v->>'disk_bayt')::bigint, (v->>'oylik_sarf')::numeric, now())
    on conflict (kompaniya_id) do update set azo = excluded.azo, obyekt = excluded.obyekt, disk_bayt = excluded.disk_bayt,
      oylik_sarf = excluded.oylik_sarf, hisoblandi = excluded.hisoblandi;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'yangilandi', v_n);
end $$;

-- ═══ 5. Kompaniya: yukka qarab oylik narx (boss/admin) ═══
-- p_reja_kod null: faol kompaniya obunasi, bo'lmasa eng arzon kompaniya rejasi (kalkulyator). Javobda token limit va USD yo'q; faqat so'm, kvota, yuk.
create or replace function public.t2_obuna_yuk_hisob_v1(p_kompaniya_id bigint, p_actor_id bigint, p_reja_kod text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kod text := p_reja_kod; v_faol boolean := false; j public.t2_obuna_reja%rowtype; t public.t2_token_sozlama%rowtype; v_y jsonb;
  v_yuk jsonb; v_kvota jsonb := '{}'::jsonb; v_qosh jsonb := '[]'::jsonb; n record; v_val numeric; v_ort numeric; v_qadamlar numeric; v_usd numeric; v_baza_som numeric; v_jami_som numeric; v_som numeric;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if v_kod is null then
    select reja_kod into v_kod from public.t2_obuna_faol
     where kompaniya_id = p_kompaniya_id and daraja = 'kompaniya' and holat = 'faol' and boshlandi <= now() and tugaydi > now();
    v_faol := v_kod is not null;
    if v_kod is null then v_kod := (select kod from public.t2_obuna_reja where daraja = 'kompaniya' and faol and oylik_usd is not null order by oylik_usd, tartib limit 1); end if;
  end if;
  select * into j from public.t2_obuna_reja where kod = v_kod and daraja = 'kompaniya' and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI'); end if;
  if not coalesce(j.narx_belgilandi, false) or j.oylik_usd is null then return jsonb_build_object('ok', false, 'code', 'NARX_BELGILANMAGAN'); end if;
  select * into t from public.t2_token_sozlama where id = 1;
  v_y := public._t2_obuna_yuk_ol_v1(p_kompaniya_id);
  v_yuk := jsonb_build_object('azo', (v_y->>'azo')::integer, 'obyekt', (v_y->>'obyekt')::integer,
    'disk_mb', round((v_y->>'disk_bayt')::numeric / 1048576.0, 1), 'oylik_sarf', round((v_y->>'oylik_sarf')::numeric, 0));
  -- Mijozga FAQAT so'm chiqadi (egasi 18.12): USD x usd_kurs; USD javobga kirmaydi. Jami = baza + qatorlar yig'indisi (so'mda, QQS siz).
  v_baza_som := public._t2_pul_yaxlit_v1(j.oylik_usd * t.usd_kurs); v_jami_som := v_baza_som;
  for n in select * from public.t2_obuna_yuk_narx where reja_kod = j.kod order by case ulchov when 'azo' then 1 when 'obyekt' then 2 when 'disk_mb' then 3 else 4 end loop
    v_val := case n.ulchov when 'azo' then (v_yuk->>'azo')::numeric when 'obyekt' then (v_yuk->>'obyekt')::numeric
                           when 'disk_mb' then (v_yuk->>'disk_mb')::numeric else (v_yuk->>'oylik_sarf')::numeric end;
    v_kvota := v_kvota || jsonb_build_object(case n.ulchov when 'sarf' then 'oylik_sarf' else n.ulchov end, n.kvota);
    v_ort := greatest(v_val - n.kvota, 0);
    if v_ort > 0 then
      v_qadamlar := ceil(v_ort / n.qadam);
      v_usd := round(v_qadamlar * n.qadam_usd, 2);
      v_som := public._t2_pul_yaxlit_v1(v_usd * t.usd_kurs); v_jami_som := v_jami_som + v_som;
      v_qosh := v_qosh || jsonb_build_array(jsonb_build_object('ulchov', n.ulchov, 'nom', case n.ulchov when 'azo' then 'Qo''shimcha a''zo' when 'obyekt' then 'Qo''shimcha obyekt'
          when 'disk_mb' then 'Qo''shimcha disk' else 'Qo''shimcha AI/hujjat sarfi' end,
        'ortiqcha', v_ort, 'qadam', n.qadam, 'birlik_soni', v_qadamlar, 'qadam_som', public._t2_pul_yaxlit_v1(n.qadam_usd * t.usd_kurs), 'som', v_som));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'reja_kod', j.kod, 'nom', j.nom, 'obuna_faol', v_faol, 'baza_som', v_baza_som, 'yuk', v_yuk, 'kvota', v_kvota,
    'qoshimcha', v_qosh, 'jami_som', v_jami_som, 'qqs_foiz', t.qqs_foiz, 'keshdan', (v_y->>'keshdan')::boolean);
end $$;

-- ═══ 6. Reja ro'yxati va so'rov: USD (so'm = USD x usd_kurs; QQS ustiga) ═══
create or replace function public.t2_obuna_rejalar_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kurs numeric; v_qqs numeric;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select usd_kurs, qqs_foiz into v_kurs, v_qqs from public.t2_token_sozlama where id = 1;
  return jsonb_build_object('ok', true, 'qqs_foiz', v_qqs,
    'rejalar', coalesce((select jsonb_agg(jsonb_build_object('kod', r.kod, 'nom', r.nom, 'daraja', r.daraja, 'tavsif', r.tavsif,
        'oylik_som', case when coalesce(r.narx_belgilandi, false) and r.oylik_usd is not null then public._t2_pul_yaxlit_v1(r.oylik_usd * v_kurs) end,
        'yillik_som', case when coalesce(r.narx_belgilandi, false) and r.yillik_usd is not null then public._t2_pul_yaxlit_v1(r.yillik_usd * v_kurs) end,
        'narx_belgilandi', coalesce(r.narx_belgilandi, false) and r.oylik_usd is not null, 'imkoniyatlar', r.imkoniyatlar) order by r.tartib, r.kod)
      from public.t2_obuna_reja r where r.faol), '[]'::jsonb));
end $$;

create or replace function public.t2_obuna_sorov_v1(p_kompaniya_id bigint, p_actor_id bigint, p_reja_kod text, p_davr text, p_orinlar integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_obuna_sorov%rowtype; j public.t2_obuna_reja%rowtype; v_id bigint; v_orin integer; v_kid bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v_prev from public.t2_obuna_sorov where operation_id = p_operation_id;
  if found then
    if v_prev.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'sorov_id', v_prev.id, 'holat', v_prev.holat);
  end if;
  select * into j from public.t2_obuna_reja where kod = p_reja_kod and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI'); end if;
  if p_davr is null or p_davr not in ('oylik', 'yillik') then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if not coalesce(j.narx_belgilandi, false) or (case when p_davr = 'oylik' then j.oylik_usd else j.yillik_usd end) is null then
    return jsonb_build_object('ok', false, 'code', 'NARX_BELGILANMAGAN');
  end if;
  if j.oylik_usd = 0 then return jsonb_build_object('ok', false, 'code', 'BEPUL_REJA'); end if;
  if j.daraja = 'kompaniya' then
    if not public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
    if p_orinlar is null or p_orinlar < 1 or p_orinlar > 1000 then return jsonb_build_object('ok', false, 'code', 'ORINLAR_NOTOGRI'); end if;
    v_orin := p_orinlar; v_kid := p_kompaniya_id;
  else
    v_orin := 1; v_kid := null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_obuna_sorov:' || p_actor_id, 0));
  update public.t2_obuna_sorov set holat = 'bekor', sabab = 'yangi so''rov', hal_qilindi = now()
   where foydalanuvchi_id = p_actor_id and holat = 'kutilmoqda' and kompaniya_id is not distinct from v_kid;
  insert into public.t2_obuna_sorov(foydalanuvchi_id, kompaniya_id, reja_kod, davr, orinlar, operation_id)
  values (p_actor_id, v_kid, j.kod, p_davr, v_orin, p_operation_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'obuna_sorov', 'obuna', v_id, format('reja=%s davr=%s orinlar=%s', j.kod, p_davr, v_orin), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'sorov_id', v_id, 'holat', 'kutilmoqda');
end $$;

-- ═══ 7. Pult (faqat platforma superadmini) ═══
-- O'qish: sozlama, yuk narxlari, joriy samarali limitlar (token raqamlari FAQAT shu yerda).
create or replace function public.t2_boshqaruv_obuna_usd_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return jsonb_build_object('ok', true,
    'sozlama', (select jsonb_build_object('k', s.k, 'hafta_oy', s.hafta_oy, 'yuk_kesh_soat', s.yuk_kesh_soat, 'usd_kurs', t.usd_kurs, 'token_som', t.token_som, 'qqs_foiz', t.qqs_foiz)
                  from public.t2_obuna_sozlama s, public.t2_token_sozlama t where s.id = 1 and t.id = 1),
    'yuk_narx', coalesce((select jsonb_agg(to_jsonb(y) - 'yangilandi' order by y.reja_kod, case y.ulchov when 'azo' then 1 when 'obyekt' then 2 when 'disk_mb' then 3 else 4 end)
                            from public.t2_obuna_yuk_narx y), '[]'::jsonb),
    'limitlar', coalesce((select jsonb_agg(jsonb_build_object('kod', r.kod, 'limit_5soat', (public._t2_obuna_limit_v1(r))[1], 'limit_hafta', (public._t2_obuna_limit_v1(r))[2]) order by r.tartib, r.kod)
                            from public.t2_obuna_reja r), '[]'::jsonb));
end $$;

create or replace function public.t2_boshqaruv_obuna_narx_saqla_v1(p_actor_id bigint, p_kod text, p_oylik_usd numeric, p_yillik_usd numeric, p_limit_asos_usd numeric,
  p_limit_5soat numeric, p_limit_hafta numeric, p_narx_belgilandi boolean, p_operation_id uuid, p_faol boolean default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint; v_bor public.t2_obuna_reja%rowtype; v_yil numeric := p_yillik_usd;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_bor from public.t2_obuna_reja where kod = p_kod;
  if not found then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI'); end if;
  if (p_oylik_usd is not null and p_oylik_usd < 0) or (p_yillik_usd is not null and p_yillik_usd < 0) or (p_limit_asos_usd is not null and p_limit_asos_usd < 0)
     or (p_limit_5soat is not null and p_limit_5soat < 0) or (p_limit_hafta is not null and p_limit_hafta < 0) then
    return jsonb_build_object('ok', false, 'code', 'MANFIY_QIYMAT');
  end if;
  if v_yil is null and p_oylik_usd is not null then v_yil := round(p_oylik_usd * 12 * 0.8, 2); end if;   -- yillik default: oylik x 12 x 0.8
  if coalesce(p_narx_belgilandi, false) and (p_oylik_usd is null or v_yil is null) then
    return jsonb_build_object('ok', false, 'code', 'NARX_TOLIQ_EMAS', 'xato', 'Sotish uchun oylik narx (USD) kerak.');
  end if;
  update public.t2_obuna_reja set oylik_usd = p_oylik_usd, yillik_usd = v_yil, limit_asos_usd = p_limit_asos_usd, limit_5soat = p_limit_5soat, limit_hafta = p_limit_hafta,
         narx_belgilandi = coalesce(p_narx_belgilandi, false), faol = coalesce(p_faol, faol), yangilandi = now() where kod = p_kod;
  perform public.t2_audit_yoz(v_adm, 'obuna_narx_saqla', 'obuna', null,
    format('kod=%s oylik_usd=%s yillik_usd=%s asos=%s l5=%s lh=%s sotuv=%s op=%s', p_kod, p_oylik_usd, v_yil, p_limit_asos_usd, p_limit_5soat, p_limit_hafta, p_narx_belgilandi, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'kod', p_kod, 'yillik_usd', v_yil);
end $$;

create or replace function public.t2_boshqaruv_obuna_yuk_saqla_v1(p_actor_id bigint, p_kod text, p_ulchov text, p_kvota numeric, p_qadam numeric, p_qadam_usd numeric, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_ulchov is null or p_ulchov not in ('azo', 'obyekt', 'disk_mb', 'sarf') then return jsonb_build_object('ok', false, 'code', 'ULCHOV_NOTOGRI'); end if;
  if not exists (select 1 from public.t2_obuna_reja where kod = p_kod and daraja = 'kompaniya') then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI'); end if;
  if p_kvota is null or p_kvota < 0 or p_qadam is null or p_qadam <= 0 or p_qadam_usd is null or p_qadam_usd < 0 then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  insert into public.t2_obuna_yuk_narx(reja_kod, ulchov, kvota, qadam, qadam_usd) values (p_kod, p_ulchov, p_kvota, p_qadam, p_qadam_usd)
  on conflict (reja_kod, ulchov) do update set kvota = excluded.kvota, qadam = excluded.qadam, qadam_usd = excluded.qadam_usd, yangilandi = now();
  perform public.t2_audit_yoz(v_adm, 'obuna_yuk_saqla', 'obuna', null, format('kod=%s ulchov=%s kvota=%s qadam=%s usd=%s op=%s', p_kod, p_ulchov, p_kvota, p_qadam, p_qadam_usd, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.t2_boshqaruv_obuna_sozlama_saqla_v1(p_actor_id bigint, p_k numeric, p_hafta_oy numeric, p_yuk_kesh_soat integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_k is null or p_k <= 0 or p_hafta_oy is null or p_hafta_oy <= 0 or p_yuk_kesh_soat is null or p_yuk_kesh_soat < 0 or p_yuk_kesh_soat > 168 then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end if;
  update public.t2_obuna_sozlama set k = p_k, hafta_oy = p_hafta_oy, yuk_kesh_soat = p_yuk_kesh_soat, yangilandi = now() where id = 1;
  perform public.t2_audit_yoz(v_adm, 'obuna_sozlama_saqla', 'obuna', null, format('k=%s hafta_oy=%s kesh_soat=%s op=%s', p_k, p_hafta_oy, p_yuk_kesh_soat, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

-- ═══ 8. Huquqlar ═══
revoke all on function public._t2_obuna_limit_v1(public.t2_obuna_reja), public._t2_obuna_yuk_olchash_v1(bigint), public._t2_obuna_yuk_ol_v1(bigint),
  public.t2_obuna_yuk_kesh_yangila_v1(bigint, boolean), public.t2_obuna_yuk_hisob_v1(bigint, bigint, text),
  public.t2_boshqaruv_obuna_usd_v1(bigint),
  public.t2_boshqaruv_obuna_narx_saqla_v1(bigint, text, numeric, numeric, numeric, numeric, numeric, boolean, uuid, boolean),
  public.t2_boshqaruv_obuna_yuk_saqla_v1(bigint, text, text, numeric, numeric, numeric, uuid),
  public.t2_boshqaruv_obuna_sozlama_saqla_v1(bigint, numeric, numeric, integer, uuid) from public, anon, authenticated;
revoke all on function public._t2_obuna_yech_v1(bigint, bigint, numeric, boolean, boolean), public.t2_obuna_holat_v1(bigint, bigint),
  public.t2_obuna_rejalar_v1(bigint, bigint), public.t2_obuna_sorov_v1(bigint, bigint, text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.t2_obuna_holat_v1(bigint, bigint), public.t2_obuna_rejalar_v1(bigint, bigint), public.t2_obuna_sorov_v1(bigint, bigint, text, text, integer, uuid),
  public.t2_obuna_yuk_hisob_v1(bigint, bigint, text), public.t2_obuna_yuk_kesh_yangila_v1(bigint, boolean), public.t2_boshqaruv_obuna_usd_v1(bigint),
  public.t2_boshqaruv_obuna_narx_saqla_v1(bigint, text, numeric, numeric, numeric, numeric, numeric, boolean, uuid, boolean),
  public.t2_boshqaruv_obuna_yuk_saqla_v1(bigint, text, text, numeric, numeric, numeric, uuid),
  public.t2_boshqaruv_obuna_sozlama_saqla_v1(bigint, numeric, numeric, integer, uuid) to service_role;
