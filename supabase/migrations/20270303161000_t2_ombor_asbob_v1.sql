-- 20270303161000 t2_ombor_asbob_v1 - ASBOB VA USKUNALAR: kimga berildi, kim qaytardi, nima shikastlandi / yo'qoldi / hisobdan chiqdi, hozir kimda.
-- QO'LLANMAGAN: egasi tasdig'i kerak. Faqat qo'shimcha (additive): mavjud jadval va funksiyalarga tegmaydi.
--
-- NEGA YANGI JADVAL: t2_hse_siz - shaxsiy himoya vositalari kartasi (huquqiy, qaytarish/kimda yo'q); t2_bux_os - buxgalteriya asosiy vositasi (egasi yo'q, pul);
-- t2_ombor_qayd - sanoq/perasxod izohi; t2_sklad_harakat - sarflanadigan material (obyektga chiqadi va qaytmaydi). Asbob esa odamda turadi va qaytadi.
--
-- PUL YO'Q: bu modulda narx, summa, ish haqidan ushlash YO'Q. Hisobdan chiqarish buxgalteriyaga (t2_bux_*) hech narsa yozmaydi - bux_os_id faqat havola.
--
-- BITTA HAQIQAT: qayerda nechta - FAQAT harakatlardan hisoblanadi (_t2_ombor_asbob_satr_v1), alohida o'zgaruvchan qoldiq ustuni YO'Q.
--   Har harakat bir joydan ikkinchisiga ko'chiradi: tashqi -> ombor -> kadr -> ombor / yaroqsiz / yoqolgan; yaroqsiz -> tamir -> ombor; ... -> chiqarilgan.
--   Shuning uchun: jami = ombor + kadr + yaroqsiz + tamir + yoqolgan + chiqarilgan (har asbob uchun, har doim).
--   Har yozuvdan keyin tarix (sana, id) tartibida qayta yuritiladi: hech bir joyda, hech bir paytda manfiy bo'lmasligi shart. Orqaga sana va STORNO shu bilan tekshiriladi:
--   keyingi harakat bunga tayangan bo'lsa - KEYINGI_HARAKAT_BOR. Harakat o'chirilmaydi va o'zgartirilmaydi.
--
-- Ruxsat: a'zolik + faol ombor (t2_ombor_kirish_v1), va mavjud ruxsatlar bo'yicha:
--   ro'yxat (asbob, soni, holati) - ombor ko'radigan har kim;
--   KIMDA va harakatdagi odam (ism, lavozim, kim oldi/qaytardi, sabab matni) - warehouse.read | warehouse.write | hr.read; boshqalar faqat O'ZINIKINI ko'radi
--     (t2_kadr_mustaqil.foydalanuvchi_id). Javobda shaxs = false;
--   yozish - warehouse.write (omborchi) yoki warehouse.receive (prorab). document.write ning o'zi yetmaydi.
--   Faqat service_role (BFF /api/ombor-buyruq).
-- Obyekt doirasi (_t2_obyekt_doira_ok): faqat ayrim obyektlarga biriktirilgan xodim boshqa obyektdagi odam va yozuvni ko'rmaydi (soni qoladi, kimda ro'yxatida
--   `yashirin_soni` bilan aytiladi) va unga yozmaydi.
-- Ombor: harakat o'zi bo'lgan omborda qoladi (h.sklad_id), asbob boshqa omborga o'tsa eski akt va tarix o'zgarmaydi. Ombor yopilgan bo'lsa odamdagi asbob
--   shu kompaniyaning istalgan faol omboriga qaytariladi/topshiriladi - karta shu omborga o'tadi; ombordagilari `tahrir` bilan o'tkaziladi.
-- Rollback: .rollback.sql (yozuv bo'lsa jadvallar qoladi). Og'irlik: 3 kichik jadval, o'qish faqat bitta kompaniya/ombor bo'yicha indeks bilan.
begin;
set local lock_timeout = '3s';

do $pre$
begin
  if to_regprocedure('public.t2_ombor_kirish_v1(bigint,bigint,bigint,boolean)') is null or to_regprocedure('public.t2_ombor_kalit_v1(text)') is null
     or to_regclass('public.t2_kadr_mustaqil') is null or to_regclass('public.t2_hr_xodim') is null or to_regclass('public.t2_bux_os') is null
     or to_regclass('public.t2_document_registry') is null or to_regclass('public.t2_sklad_mustaqil') is null
     or to_regprocedure('public._t2_obyekt_doira_ok(bigint,bigint,bigint)') is null
     or not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 't2_kadr_mustaqil' and c.column_name = 'foydalanuvchi_id') then
    raise exception '20270303161000: oldingi migratsiyalar yetishmaydi (20261108000000, 20270101000000, 20261125000000, 20270204001500, 20270220100000)';
  end if;
end $pre$;

-- 1. Jadvallar ------------------------------------------------------------------------------------------------------------------------------
create table if not exists public.t2_ombor_asbob (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  sklad_id bigint not null references public.t2_sklad_mustaqil(id),
  nom text not null check (length(btrim(nom)) between 2 and 200),
  kategoriya text not null check (kategoriya ~ '^asbob_sarf(\.[a-z_]{2,40})?$'),
  inv_raqam text check (inv_raqam is null or length(btrim(inv_raqam)) between 1 and 60),
  zavod_raqam text check (zavod_raqam is null or length(btrim(zavod_raqam)) between 1 and 80),
  hisob_turi text not null check (hisob_turi in ('dona', 'soni')),
  birlik text not null default 'шт' check (length(btrim(birlik)) between 1 and 30),
  bux_os_id bigint references public.t2_bux_os(id) on delete set null,
  qiyoslash_muddat date,
  qiyoslash_hujjat text check (qiyoslash_hujjat is null or length(btrim(qiyoslash_hujjat)) between 1 and 120),
  izoh text check (izoh is null or length(izoh) <= 500),
  versiya integer not null default 1 check (versiya > 0),
  actor_id bigint not null,
  yaratilgan timestamptz not null default now(),
  yangilangan timestamptz not null default now()
);
comment on table public.t2_ombor_asbob is 'Asbob/uskuna kartasi. Soni va holati bu yerda SAQLANMAYDI - t2_ombor_asbob_harakat dan hisoblanadi. Pul yo''q.';
comment on column public.t2_ombor_asbob.hisob_turi is 'dona - alohida raqamli buyum (soni doim 1); soni - sanaladigan to''plam (masalan 200 ta xomut).';
comment on column public.t2_ombor_asbob.qiyoslash_muddat is 'Qiyoslash (poverka) shu kungacha amal qiladi. NULL - noma''lum (kiritilmagan), "muddatsiz" degani emas.';
create unique index if not exists t2_ombor_asbob_inv_uq on public.t2_ombor_asbob (kompaniya_id, lower(btrim(inv_raqam))) where inv_raqam is not null;
create index if not exists t2_ombor_asbob_sklad_idx on public.t2_ombor_asbob (kompaniya_id, sklad_id, id);

-- Idempotentlik jurnali (operation_id) va akt raqami: bitta bosish = bitta operatsiya = bitta qabul-topshirish akti (bir nechta harakat).
create table if not exists public.t2_ombor_asbob_operatsiya (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  operation_id uuid not null,
  amal text not null,
  sorov_hash text not null,
  natija jsonb,
  actor_id bigint not null,
  yaratilgan timestamptz not null default now(),
  unique (kompaniya_id, operation_id)
);

create table if not exists public.t2_ombor_asbob_harakat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  asbob_id bigint not null references public.t2_ombor_asbob(id) on delete cascade,
  sklad_id bigint not null,
  operatsiya_id bigint not null references public.t2_ombor_asbob_operatsiya(id) on delete cascade,
  amal text not null check (amal in ('kirim', 'berish', 'qaytarish', 'topshirish', 'shikast', 'tamirga', 'tamirdan', 'yoqotish', 'topildi', 'chiqarish', 'storno')),
  soni integer not null check (soni between 1 and 1000000),
  dan text,
  ga text,
  dan_kadr_id bigint references public.t2_kadr_mustaqil(id),
  dan_obyekt_id bigint references public.t2_obyekt(id),
  ga_kadr_id bigint references public.t2_kadr_mustaqil(id),
  ga_obyekt_id bigint references public.t2_obyekt(id),
  sana date not null,
  qaytarish_muddati date,
  sabab text check (sabab is null or length(btrim(sabab)) between 3 and 500),
  izoh text check (izoh is null or length(izoh) <= 500),
  document_id bigint references public.t2_document_registry(id),
  storno_of bigint references public.t2_ombor_asbob_harakat(id) on delete cascade,
  actor_id bigint not null,
  yaratilgan timestamptz not null default now(),
  constraint t2_ombor_asbob_harakat_yol_check check (coalesce(case amal
      when 'kirim' then dan = 'tashqi' and ga = 'ombor'
      when 'berish' then dan = 'ombor' and ga = 'kadr'
      when 'qaytarish' then dan = 'kadr' and ga = 'ombor'
      when 'topshirish' then dan = 'kadr' and ga = 'kadr'
      when 'shikast' then dan in ('ombor', 'kadr') and ga = 'yaroqsiz'
      when 'tamirga' then dan in ('ombor', 'yaroqsiz') and ga = 'tamir'
      when 'tamirdan' then dan = 'tamir' and ga in ('ombor', 'yaroqsiz')
      when 'yoqotish' then dan in ('ombor', 'kadr') and ga = 'yoqolgan'
      when 'topildi' then dan = 'yoqolgan' and ga = 'ombor'
      when 'chiqarish' then dan in ('ombor', 'yaroqsiz', 'yoqolgan') and ga = 'chiqarilgan'
      when 'storno' then dan is null and ga is null and storno_of is not null end, false)),
  constraint t2_ombor_asbob_harakat_odam_check check ((coalesce(dan, '') = 'kadr') = (dan_kadr_id is not null) and (coalesce(ga, '') = 'kadr') = (ga_kadr_id is not null)
      and (dan_obyekt_id is null or dan_kadr_id is not null) and (ga_obyekt_id is null or ga_kadr_id is not null)),
  constraint t2_ombor_asbob_harakat_sabab_kerak_check check (amal not in ('shikast', 'yoqotish', 'chiqarish', 'storno') or sabab is not null),
  constraint t2_ombor_asbob_harakat_muddat_check check (qaytarish_muddati is null or (coalesce(ga, '') = 'kadr' and qaytarish_muddati >= sana)),
  constraint t2_ombor_asbob_harakat_storno_check check ((amal = 'storno') = (storno_of is not null))
);
comment on table public.t2_ombor_asbob_harakat is 'Asbob harakatlari - faqat qo''shiladi (append-only). Xato yozuv storno qatori bilan bekor bo''ladi. Pul yo''q.';
create unique index if not exists t2_ombor_asbob_harakat_storno_uq on public.t2_ombor_asbob_harakat (storno_of) where storno_of is not null;
create index if not exists t2_ombor_asbob_harakat_asbob_idx on public.t2_ombor_asbob_harakat (asbob_id, sana, id);
create index if not exists t2_ombor_asbob_harakat_dan_idx on public.t2_ombor_asbob_harakat (kompaniya_id, dan_kadr_id) where dan_kadr_id is not null;
create index if not exists t2_ombor_asbob_harakat_ga_idx on public.t2_ombor_asbob_harakat (kompaniya_id, ga_kadr_id) where ga_kadr_id is not null;
create index if not exists t2_ombor_asbob_harakat_op_idx on public.t2_ombor_asbob_harakat (operatsiya_id);

do $rls$
declare t text;
begin
  foreach t in array array['t2_ombor_asbob', 't2_ombor_asbob_operatsiya', 't2_ombor_asbob_harakat'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);   -- yozish faqat quyidagi funksiya orqali
  end loop;
end $rls$;

-- 2. Ichki hisob: YAGONA qoldiq manbasi -----------------------------------------------------------------------------------------------------
-- Amaldagi (storno qilinmagan) har harakat = ikki satr: bir joydan ayirildi, ikkinchisiga qo'shildi.
create or replace function public._t2_ombor_asbob_satr_v1(p_asbob_idlar bigint[])
returns table (asbob_id bigint, harakat_id bigint, sana date, joy text, kadr_id bigint, obyekt_id bigint, delta integer)
language sql stable set search_path = public, pg_temp as $$
  with f as (
    select h.* from public.t2_ombor_asbob_harakat h
     where h.asbob_id = any(p_asbob_idlar) and h.amal <> 'storno' and not exists (select 1 from public.t2_ombor_asbob_harakat s where s.storno_of = h.id))
  select f.asbob_id, f.id, f.sana, f.dan, f.dan_kadr_id, f.dan_obyekt_id, -f.soni from f where f.dan <> 'tashqi'
  union all
  select f.asbob_id, f.id, f.sana, f.ga, f.ga_kadr_id, f.ga_obyekt_id, f.soni from f
$$;

-- Kim qo'lida nechta, qachondan, qaysi muddat bilan. Qisman qaytarilganda ENG ESKI berish birinchi yopiladi (FIFO).
create or replace function public._t2_ombor_asbob_qolida_v1(p_kompaniya_id bigint, p_sklad_id bigint, p_kadr_id bigint)
returns table (asbob_id bigint, kadr_id bigint, obyekt_id bigint, soni integer, sana date, muddat date, kechikkan integer)
language sql stable set search_path = public, pg_temp as $$
  with ids as (select array_agg(a.id) as v from public.t2_ombor_asbob a where a.kompaniya_id = p_kompaniya_id and (p_sklad_id is null or a.sklad_id = p_sklad_id)
      and (p_kadr_id is null or exists (select 1 from public.t2_ombor_asbob_harakat x where x.asbob_id = a.id and x.kompaniya_id = p_kompaniya_id and x.ga_kadr_id = p_kadr_id))),
  s as (select x.* from ids, public._t2_ombor_asbob_satr_v1(ids.v) x where x.joy = 'kadr' and (p_kadr_id is null or x.kadr_id = p_kadr_id)),
  chiqdi as (select x.asbob_id, x.kadr_id, x.obyekt_id, -sum(x.delta) as jami from s x where x.delta < 0 group by 1, 2, 3),
  kirdi as (select x.*, sum(x.delta) over (partition by x.asbob_id, x.kadr_id, x.obyekt_id order by x.sana, x.harakat_id) as yigindi from s x where x.delta > 0),
  qoldi as (select k.asbob_id, k.kadr_id, k.obyekt_id, k.sana, h.qaytarish_muddati, greatest(0, least(k.delta, k.yigindi - coalesce(c.jami, 0)))::integer as soni
      from kirdi k join public.t2_ombor_asbob_harakat h on h.id = k.harakat_id
      left join chiqdi c on c.asbob_id = k.asbob_id and c.kadr_id = k.kadr_id and c.obyekt_id is not distinct from k.obyekt_id)
  select q.asbob_id, q.kadr_id, q.obyekt_id, sum(q.soni)::integer, min(q.sana), min(q.qaytarish_muddati),
         coalesce(sum(q.soni) filter (where q.qaytarish_muddati < (now() at time zone 'Asia/Tashkent')::date), 0)::integer
    from qoldi q where q.soni > 0 group by q.asbob_id, q.kadr_id, q.obyekt_id
$$;

-- Tarix (sana, id) tartibida qayta yuritilganda biror joy manfiy bo'ladimi.
create or replace function public._t2_ombor_asbob_manfiy_v1(p_asbob_id bigint)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from (
    select sum(s.delta) over (partition by s.joy, s.kadr_id, s.obyekt_id order by s.sana, s.harakat_id) as q from public._t2_ombor_asbob_satr_v1(array[p_asbob_id]) s) z where z.q < 0)
$$;

-- Shaxsga oid ma'lumot (kim oldi, kimda, lavozim): ombor yoki kadr ruxsati. Yozish: omborchi yoki qabul qiluvchi (prorab).
create or replace function public._t2_ombor_asbob_shaxs_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write')
      or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.read'), false)
$$;
create or replace function public._t2_ombor_asbob_yozadi_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive'), false)
$$;
-- Aktorning shu kompaniyadagi o'z xodim kartasi(lari).
create or replace function public._t2_ombor_asbob_ozim_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns bigint[] language sql stable set search_path = public, pg_temp as $$
  select coalesce(array_agg(k.id), '{}'::bigint[]) from public.t2_kadr_mustaqil k where k.kompaniya_id = p_kompaniya_id and k.foydalanuvchi_id = p_actor_id
$$;
-- Aktorga ochiq obyektlar (mavjud yagona qoida: t2_obyekt_foydalanuvchi_ruxsat).
create or replace function public._t2_ombor_asbob_doira_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns bigint[] language sql stable set search_path = public, pg_temp as $$
  select coalesce(array_agg(o.id), '{}'::bigint[]) from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)
$$;
-- Asbobning ombori yopilgan (faol emas).
create or replace function public._t2_ombor_asbob_yopiq_v1(p_sklad_id bigint)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select not exists (select 1 from public.t2_sklad_mustaqil s where s.id = p_sklad_id and s.holat = 'faol')
$$;

-- Jsonb dan musbat butun son: yo'q yoki bo'sh bo'lsa NULL, noto'g'ri bo'lsa xato (INVALID_INPUT ga aylanadi).
create or replace function public._t2_ombor_asbob_son_v1(p jsonb, p_kalit text)
returns bigint language plpgsql immutable set search_path = public, pg_temp as $$
declare v text := nullif(btrim(p->>p_kalit), '');
begin
  if v is null then return null; end if;
  if v !~ '^[1-9][0-9]{0,15}$' then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'INVALID_INPUT', 'maydon', p_kalit)::text; end if;
  return v::bigint;
end $$;

-- 3. Yozish ---------------------------------------------------------------------------------------------------------------------------------
-- p_amal: qosh | tahrir | kirim | berish | qaytarish | topshirish | shikast | tamirga | tamirdan | yoqotish | topildi | chiqarish | storno.
-- p_yuk (umumiy): sana, qatorlar[{asbob_id, soni, obyekt_id, holat, dan, ga, sabab}], kadr_id, obyekt_id, ga_kadr_id, ga_obyekt_id, qaytarish_muddati, sabab, izoh, document_id.
--   qaytarish qatoridagi holat: yaroqli (omborga) | shikastlangan (yaroqsizga) | yoqolgan. Ko'p asbob bitta operatsiyada: bittasi o'tmasa HECH BIRI yozilmaydi.
create or replace function public.t2_ombor_asbob_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_amal text, p_yuk jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_kirish text; v_hash text; v_old public.t2_ombor_asbob_operatsiya; v_op bigint; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_sana date; v_muddat date; v_doc bigint; v_kadr bigint; v_ga_kadr bigint; v_obyekt bigint; v_ga_obyekt bigint; v_x bigint;
  a public.t2_ombor_asbob; h public.t2_ombor_asbob_harakat; r jsonb; v_soni integer; v_bor integer; v_amal text; v_dan text; v_ga text; v_dk bigint; v_do bigint; v_gk bigint; v_go bigint;
  v_sabab text; v_holat text; v_id bigint; v_os bigint; v_ids bigint[]; v_harakatlar jsonb := '[]'::jsonb; v_natija jsonb; v_bosh date; v_kh text; v_matn text; v_constr text; v_doira bigint[];
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, false);
  if not public._t2_ombor_asbob_yozadi_v1(p_actor_id, p_kompaniya_id) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_doira := public._t2_ombor_asbob_doira_v1(p_actor_id, p_kompaniya_id);
  if p_amal is null or p_amal not in ('qosh', 'tahrir', 'kirim', 'berish', 'qaytarish', 'topshirish', 'shikast', 'tamirga', 'tamirdan', 'yoqotish', 'topildi', 'chiqarish', 'storno')
     or p_yuk is null or jsonb_typeof(p_yuk) <> 'object' or length(p_yuk::text) > 100000 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_ombor_asbob:' || p_kompaniya_id || ':' || p_operation_id, 0));
  v_hash := md5(jsonb_build_object('a', p_actor_id, 's', p_sklad_id, 'm', p_amal, 'y', p_yuk)::text);
  select * into v_old from public.t2_ombor_asbob_operatsiya o where o.kompaniya_id = p_kompaniya_id and o.operation_id = p_operation_id;
  if found then
    if v_old.sorov_hash <> v_hash then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return v_old.natija || jsonb_build_object('takror', true);
  end if;

  begin  -- xato bo'lsa shu blokdagi hamma yozuv qaytadi (operatsiya qatori ham)
    v_sana := coalesce(nullif(p_yuk->>'sana', '')::date, v_bugun);
    if v_sana > v_bugun then raise exception 'T2ASBOB' using detail = '{"code":"DATE_IN_FUTURE"}'; end if;
    if v_sana < date '2000-01-01' then raise exception 'T2ASBOB' using detail = '{"code":"INVALID_INPUT","maydon":"sana"}'; end if;
    insert into public.t2_ombor_asbob_operatsiya (kompaniya_id, operation_id, amal, sorov_hash, actor_id)
      values (p_kompaniya_id, p_operation_id, p_amal, v_hash, p_actor_id) returning id into v_op;

    if p_amal in ('qosh', 'tahrir') then
      -- Buxgalteriya asosiy vositasi: faqat havola, inventar raqami bo'yicha (pul o'qilmaydi va yozilmaydi).
      if nullif(btrim(p_yuk->>'os_inv_raqam'), '') is not null then
        select o.id into v_os from public.t2_bux_os o where o.kompaniya_id = p_kompaniya_id and lower(btrim(o.inv_raqam)) = lower(btrim(p_yuk->>'os_inv_raqam'));
        if v_os is null then raise exception 'T2ASBOB' using detail = '{"code":"OS_TOPILMADI"}'; end if;
      end if;
    end if;

    if p_amal = 'qosh' then
      if nullif(btrim(p_yuk->>'nom'), '') is null or coalesce(p_yuk->>'hisob_turi', '') not in ('dona', 'soni') then raise exception 'T2ASBOB' using detail = '{"code":"INVALID_INPUT","maydon":"nom"}'; end if;
      v_x := public._t2_ombor_asbob_son_v1(p_yuk, 'soni');
      if (p_yuk->>'hisob_turi' = 'dona' and coalesce(v_x, 1) <> 1) or (p_yuk->>'hisob_turi' = 'soni' and (v_x is null or v_x > 1000000)) then
        raise exception 'T2ASBOB' using detail = '{"code":"INVALID_INPUT","maydon":"soni"}'; end if;
      insert into public.t2_ombor_asbob (kompaniya_id, sklad_id, nom, kategoriya, inv_raqam, zavod_raqam, hisob_turi, birlik, bux_os_id, qiyoslash_muddat, qiyoslash_hujjat, izoh, actor_id)
        values (p_kompaniya_id, p_sklad_id, btrim(p_yuk->>'nom'), coalesce(nullif(p_yuk->>'kategoriya', ''), 'asbob_sarf'), nullif(btrim(p_yuk->>'inv_raqam'), ''), nullif(btrim(p_yuk->>'zavod_raqam'), ''),
          p_yuk->>'hisob_turi', coalesce(nullif(btrim(p_yuk->>'birlik'), ''), 'шт'), v_os, nullif(p_yuk->>'qiyoslash_muddat', '')::date, nullif(btrim(p_yuk->>'qiyoslash_hujjat'), ''),
          nullif(btrim(p_yuk->>'izoh'), ''), p_actor_id) returning * into a;
      insert into public.t2_ombor_asbob_harakat (kompaniya_id, asbob_id, sklad_id, operatsiya_id, amal, soni, dan, ga, sana, actor_id)
        values (p_kompaniya_id, a.id, p_sklad_id, v_op, 'kirim', coalesce(v_x, 1)::integer, 'tashqi', 'ombor', v_sana, p_actor_id) returning id into v_id;
      v_harakatlar := jsonb_build_array(jsonb_build_object('id', v_id, 'asbob_id', a.id, 'amal', 'kirim', 'soni', coalesce(v_x, 1)));

    elsif p_amal = 'tahrir' then
      select * into a from public.t2_ombor_asbob x where x.id = public._t2_ombor_asbob_son_v1(p_yuk, 'asbob_id') and x.kompaniya_id = p_kompaniya_id
         and (x.sklad_id = p_sklad_id or public._t2_ombor_asbob_yopiq_v1(x.sklad_id)) for update;
      if not found then raise exception 'T2ASBOB' using detail = '{"code":"ASBOB_TOPILMADI"}'; end if;
      if a.versiya is distinct from public._t2_ombor_asbob_son_v1(p_yuk, 'versiya') then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'VERSIYA_ESKI', 'versiya', a.versiya)::text; end if;
      -- p_sklad_id faol (yuqorida tekshirilgan): yopiq ombordagi karta shu omborga o'tadi.
      v_x := coalesce(public._t2_ombor_asbob_son_v1(p_yuk, 'yangi_sklad_id'), p_sklad_id);
      if v_x <> p_sklad_id and public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, v_x, false) is distinct from 'OK' then raise exception 'T2ASBOB' using detail = '{"code":"WAREHOUSE_SCOPE_MISMATCH"}'; end if;
      update public.t2_ombor_asbob x set
        sklad_id = v_x,
        nom = case when p_yuk ? 'nom' then btrim(p_yuk->>'nom') else x.nom end,
        kategoriya = coalesce(nullif(p_yuk->>'kategoriya', ''), x.kategoriya),
        inv_raqam = case when p_yuk ? 'inv_raqam' then nullif(btrim(p_yuk->>'inv_raqam'), '') else x.inv_raqam end,
        zavod_raqam = case when p_yuk ? 'zavod_raqam' then nullif(btrim(p_yuk->>'zavod_raqam'), '') else x.zavod_raqam end,
        birlik = coalesce(nullif(btrim(p_yuk->>'birlik'), ''), x.birlik),
        bux_os_id = case when p_yuk ? 'os_inv_raqam' then v_os else x.bux_os_id end,
        qiyoslash_muddat = case when p_yuk ? 'qiyoslash_muddat' then nullif(p_yuk->>'qiyoslash_muddat', '')::date else x.qiyoslash_muddat end,
        qiyoslash_hujjat = case when p_yuk ? 'qiyoslash_hujjat' then nullif(btrim(p_yuk->>'qiyoslash_hujjat'), '') else x.qiyoslash_hujjat end,
        izoh = case when p_yuk ? 'izoh' then nullif(btrim(p_yuk->>'izoh'), '') else x.izoh end,
        versiya = x.versiya + 1, yangilangan = now()
       where x.id = a.id returning * into a;

    elsif p_amal = 'storno' then
      v_sabab := nullif(btrim(p_yuk->>'sabab'), '');
      if v_sabab is null or length(v_sabab) < 3 then raise exception 'T2ASBOB' using detail = '{"code":"SABAB_KERAK"}'; end if;
      select x.asbob_id into v_x from public.t2_ombor_asbob_harakat x where x.id = public._t2_ombor_asbob_son_v1(p_yuk, 'harakat_id') and x.kompaniya_id = p_kompaniya_id;
      -- Yozuv shu omborda bo'lgan yoki asbob hozir shu omborda (yoki uning ombori yopilgan).
      select * into a from public.t2_ombor_asbob x where x.id = v_x and (x.sklad_id = p_sklad_id or public._t2_ombor_asbob_yopiq_v1(x.sklad_id)
         or exists (select 1 from public.t2_ombor_asbob_harakat z where z.id = public._t2_ombor_asbob_son_v1(p_yuk, 'harakat_id') and z.sklad_id = p_sklad_id)) for update;
      if not found then raise exception 'T2ASBOB' using detail = '{"code":"HARAKAT_TOPILMADI"}'; end if;
      select * into h from public.t2_ombor_asbob_harakat x where x.id = public._t2_ombor_asbob_son_v1(p_yuk, 'harakat_id');
      if not (coalesce(h.dan_obyekt_id = any(v_doira), true) and coalesce(h.ga_obyekt_id = any(v_doira), true)) then raise exception 'T2ASBOB' using detail = '{"code":"OBYEKT_BEGONA"}'; end if;
      if h.amal = 'storno' then raise exception 'T2ASBOB' using detail = '{"code":"STORNO_BOLMAYDI"}'; end if;
      if exists (select 1 from public.t2_ombor_asbob_harakat s where s.storno_of = h.id) then raise exception 'T2ASBOB' using detail = '{"code":"ALREADY_REVERSED"}'; end if;
      insert into public.t2_ombor_asbob_harakat (kompaniya_id, asbob_id, sklad_id, operatsiya_id, amal, soni, sana, sabab, storno_of, actor_id)
        values (p_kompaniya_id, a.id, p_sklad_id, v_op, 'storno', h.soni, v_bugun, v_sabab, h.id, p_actor_id) returning id into v_id;
      if public._t2_ombor_asbob_manfiy_v1(a.id) then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'KEYINGI_HARAKAT_BOR', 'asbob_id', a.id, 'nom', a.nom)::text; end if;
      v_harakatlar := jsonb_build_array(jsonb_build_object('id', v_id, 'asbob_id', a.id, 'amal', 'storno', 'soni', h.soni, 'storno_of', h.id));

    else
      if jsonb_typeof(p_yuk->'qatorlar') is distinct from 'array' or jsonb_array_length(p_yuk->'qatorlar') not between 1 and 200 then
        raise exception 'T2ASBOB' using detail = '{"code":"INVALID_INPUT","maydon":"qatorlar"}'; end if;
      if exists (select 1 from jsonb_array_elements(p_yuk->'qatorlar') e where jsonb_typeof(e) <> 'object') then raise exception 'T2ASBOB' using detail = '{"code":"INVALID_INPUT","maydon":"qatorlar"}'; end if;
      v_kadr := public._t2_ombor_asbob_son_v1(p_yuk, 'kadr_id'); v_ga_kadr := public._t2_ombor_asbob_son_v1(p_yuk, 'ga_kadr_id');
      v_obyekt := public._t2_ombor_asbob_son_v1(p_yuk, 'obyekt_id'); v_ga_obyekt := public._t2_ombor_asbob_son_v1(p_yuk, 'ga_obyekt_id');
      if p_amal in ('berish', 'qaytarish', 'topshirish') and v_kadr is null or p_amal = 'topshirish' and v_ga_kadr is null then raise exception 'T2ASBOB' using detail = '{"code":"KADR_KERAK"}'; end if;
      v_muddat := nullif(p_yuk->>'qaytarish_muddati', '')::date;
      if v_muddat < v_sana then raise exception 'T2ASBOB' using detail = '{"code":"MUDDAT_NOTOGRI"}'; end if;
      v_doc := public._t2_ombor_asbob_son_v1(p_yuk, 'document_id');
      if v_doc is not null and not exists (select 1 from public.t2_document_registry d where d.id = v_doc and d.kompaniya_id = p_kompaniya_id and d.status = 'active') then
        raise exception 'T2ASBOB' using detail = '{"code":"HUJJAT_TOPILMADI"}'; end if;
      if v_kadr is not null and not exists (select 1 from public.t2_kadr_mustaqil k where k.id = v_kadr and k.kompaniya_id = p_kompaniya_id) then raise exception 'T2ASBOB' using detail = '{"code":"KADR_BEGONA"}'; end if;
      -- Oluvchi: shu kompaniyaning ISHLAYOTGAN xodimi (bo'shagan sana - oxirgi ish kuni, HR bilan bir xil). Qaytaruvchi bo'shagan bo'lishi mumkin.
      if p_amal in ('berish', 'topshirish') then
        select k.holat, x.bosh_sana into v_kh, v_bosh from public.t2_kadr_mustaqil k left join public.t2_hr_xodim x on x.kadr_id = k.id
         where k.id = case when p_amal = 'berish' then v_kadr else v_ga_kadr end and k.kompaniya_id = p_kompaniya_id;
        if not found then raise exception 'T2ASBOB' using detail = '{"code":"KADR_BEGONA"}'; end if;
        if coalesce(v_kh, 'faol') <> 'faol' or v_bosh < v_sana then raise exception 'T2ASBOB' using detail = '{"code":"KADR_BOSHAGAN"}'; end if;
        v_x := case when p_amal = 'berish' then v_obyekt else v_ga_obyekt end;
        if v_x is not null and not v_x = any(v_doira) then raise exception 'T2ASBOB' using detail = '{"code":"OBYEKT_BEGONA"}'; end if;
      end if;

      select array_agg(distinct public._t2_ombor_asbob_son_v1(e, 'asbob_id')) into v_ids from jsonb_array_elements(p_yuk->'qatorlar') e;
      perform 1 from public.t2_ombor_asbob x where x.id = any(v_ids) and x.kompaniya_id = p_kompaniya_id order by x.id for update;

      for r in select e from jsonb_array_elements(p_yuk->'qatorlar') e loop
        select * into a from public.t2_ombor_asbob x where x.id = public._t2_ombor_asbob_son_v1(r, 'asbob_id') and x.kompaniya_id = p_kompaniya_id;
        if not found then raise exception 'T2ASBOB' using detail = '{"code":"ASBOB_TOPILMADI"}'; end if;
        if a.sklad_id <> p_sklad_id then
          if not public._t2_ombor_asbob_yopiq_v1(a.sklad_id) then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'ASBOB_BOSHQA_OMBOR', 'asbob_id', a.id, 'nom', a.nom)::text; end if;
          -- Ombori yopilgan: odamdagi asbob shu faol omborda qabul qilinadi/topshiriladi va karta shu omborga o'tadi. Ombordan harakat - avval `tahrir` bilan o'tkaziladi.
          if p_amal not in ('qaytarish', 'topshirish') then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'ASBOB_OMBORI_YOPIQ', 'asbob_id', a.id, 'nom', a.nom)::text; end if;
          update public.t2_ombor_asbob x set sklad_id = p_sklad_id, versiya = x.versiya + 1, yangilangan = now() where x.id = a.id returning * into a;
        end if;
        v_x := coalesce(public._t2_ombor_asbob_son_v1(r, 'soni'), case when a.hisob_turi = 'dona' then 1 end);
        if v_x is null or v_x > 1000000 or (a.hisob_turi = 'dona' and v_x <> 1) then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'INVALID_INPUT', 'maydon', 'soni', 'asbob_id', a.id, 'nom', a.nom)::text; end if;
        v_soni := v_x::integer;
        v_sabab := coalesce(nullif(btrim(r->>'sabab'), ''), nullif(btrim(p_yuk->>'sabab'), ''));
        v_amal := p_amal; v_dan := null; v_ga := null; v_dk := null; v_do := null; v_gk := null; v_go := null;
        case p_amal
          when 'kirim' then v_dan := 'tashqi'; v_ga := 'ombor';
          when 'berish' then v_dan := 'ombor'; v_ga := 'kadr'; v_gk := v_kadr; v_go := v_obyekt;
          when 'topshirish' then v_dan := 'kadr'; v_ga := 'kadr'; v_dk := v_kadr; v_do := public._t2_ombor_asbob_son_v1(r, 'obyekt_id'); v_gk := v_ga_kadr; v_go := v_ga_obyekt;
          when 'qaytarish' then
            v_dan := 'kadr'; v_dk := v_kadr; v_do := public._t2_ombor_asbob_son_v1(r, 'obyekt_id'); v_holat := coalesce(nullif(r->>'holat', ''), 'yaroqli');
            if v_holat = 'yaroqli' then v_ga := 'ombor';
            elsif v_holat = 'shikastlangan' then v_amal := 'shikast'; v_ga := 'yaroqsiz';
            elsif v_holat = 'yoqolgan' then v_amal := 'yoqotish'; v_ga := 'yoqolgan'; end if;
          when 'shikast' then v_dan := 'ombor'; v_ga := 'yaroqsiz';
          when 'yoqotish' then v_dan := 'ombor'; v_ga := 'yoqolgan';
          when 'tamirga' then v_dan := coalesce(nullif(r->>'dan', ''), 'yaroqsiz'); v_ga := 'tamir';
          when 'tamirdan' then v_dan := 'tamir'; v_ga := coalesce(nullif(r->>'ga', ''), 'ombor');
          when 'topildi' then v_dan := 'yoqolgan'; v_ga := 'ombor';
          when 'chiqarish' then v_dan := coalesce(nullif(r->>'dan', ''), 'yaroqsiz'); v_ga := 'chiqarilgan';
        end case;
        if v_ga is null or (p_amal = 'tamirga' and v_dan not in ('yaroqsiz', 'ombor')) or (p_amal = 'tamirdan' and v_ga not in ('ombor', 'yaroqsiz')) or (p_amal = 'chiqarish' and v_dan not in ('ombor', 'yaroqsiz', 'yoqolgan')) then
          raise exception 'T2ASBOB' using detail = '{"code":"INVALID_INPUT","maydon":"holat"}'; end if;
        if v_amal in ('shikast', 'yoqotish', 'chiqarish') and (v_sabab is null or length(v_sabab) < 3) then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'SABAB_KERAK', 'asbob_id', a.id, 'nom', a.nom)::text; end if;
        if p_amal = 'topshirish' and v_dk = v_gk and v_do is not distinct from v_go then raise exception 'T2ASBOB' using detail = '{"code":"OZIGA_TOPSHIRISH"}'; end if;
        if p_amal in ('berish', 'topshirish') and a.qiyoslash_muddat < v_sana then
          raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'QIYOSLASH_OTGAN', 'asbob_id', a.id, 'nom', a.nom, 'muddat', a.qiyoslash_muddat)::text; end if;

        if v_do is not null and not v_do = any(v_doira) then raise exception 'T2ASBOB' using detail = '{"code":"OBYEKT_BEGONA"}'; end if;

        if v_dan = 'tashqi' then
          if a.hisob_turi = 'dona' and exists (select 1 from public._t2_ombor_asbob_satr_v1(array[a.id])) then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'ASBOB_ALLAQACHON_BOR', 'asbob_id', a.id, 'nom', a.nom)::text; end if;
        else
          select coalesce(sum(s.delta), 0)::integer into v_bor from public._t2_ombor_asbob_satr_v1(array[a.id]) s
           where s.joy = v_dan and s.kadr_id is not distinct from v_dk and s.obyekt_id is not distinct from v_do;
          if v_bor < v_soni then
            v_kh := null;
            if a.hisob_turi = 'dona' then select s.joy into v_kh from public._t2_ombor_asbob_satr_v1(array[a.id]) s group by s.joy having sum(s.delta) > 0 limit 1; end if;
            raise exception 'T2ASBOB' using detail = jsonb_build_object('asbob_id', a.id, 'nom', a.nom, 'bor', v_bor, 'kerak', v_soni, 'joy', v_dan, 'hozir', v_kh, 'code', case
              when v_dan = 'kadr' then 'QOLIDA_YETMAYDI'
              when v_dan = 'ombor' and v_kh = 'kadr' then 'ASBOB_ODAMDA' when v_dan = 'ombor' and v_kh = 'yaroqsiz' then 'ASBOB_YAROQSIZ' when v_dan = 'ombor' and v_kh = 'tamir' then 'ASBOB_TAMIRDA'
              when v_dan = 'ombor' and v_kh = 'yoqolgan' then 'ASBOB_YOQOLGAN' when v_dan = 'ombor' and v_kh = 'chiqarilgan' then 'ASBOB_CHIQARILGAN'
              when v_dan = 'ombor' then 'OMBORDA_YETMAYDI' else 'HOLATDA_YETMAYDI' end)::text;
          end if;
        end if;

        insert into public.t2_ombor_asbob_harakat (kompaniya_id, asbob_id, sklad_id, operatsiya_id, amal, soni, dan, ga, dan_kadr_id, dan_obyekt_id, ga_kadr_id, ga_obyekt_id, sana, qaytarish_muddati, sabab, izoh, document_id, actor_id)
          values (p_kompaniya_id, a.id, p_sklad_id, v_op, v_amal, v_soni, v_dan, v_ga, v_dk, v_do, v_gk, v_go, v_sana, case when v_ga = 'kadr' then v_muddat end, v_sabab,
            coalesce(nullif(btrim(r->>'izoh'), ''), nullif(btrim(p_yuk->>'izoh'), '')), v_doc, p_actor_id) returning id into v_id;
        -- Orqaga sana: hozir yetadi, lekin o'sha kundan keyingi harakatlarga to'g'ri kelmaydi.
        if public._t2_ombor_asbob_manfiy_v1(a.id) then raise exception 'T2ASBOB' using detail = jsonb_build_object('code', 'SANA_TARTIBI', 'asbob_id', a.id, 'nom', a.nom)::text; end if;
        v_harakatlar := v_harakatlar || jsonb_build_object('id', v_id, 'asbob_id', a.id, 'amal', v_amal, 'soni', v_soni);
      end loop;
    end if;

    v_natija := jsonb_build_object('ok', true, 'takror', false, 'operatsiya_id', v_op, 'sana', v_sana, 'harakatlar', v_harakatlar)
      || case when p_amal in ('qosh', 'tahrir') then jsonb_build_object('asbob_id', a.id, 'versiya', a.versiya) else '{}'::jsonb end;
    update public.t2_ombor_asbob_operatsiya set natija = v_natija where id = v_op;
    perform public.t2_audit_yoz(p_kompaniya_id, 'ombor_asbob_' || p_amal, 'sklad', coalesce(v_obyekt, v_ga_obyekt),
      format('operatsiya_id=%s; sklad_id=%s; harakat=%s; actor_id=%s', v_op, p_sklad_id, jsonb_array_length(v_harakatlar), p_actor_id), 'actor:' || p_actor_id, null);
    return v_natija;
  exception
    when raise_exception then
      get stacked diagnostics v_matn = message_text, v_kh = pg_exception_detail;
      if v_matn is distinct from 'T2ASBOB' then raise; end if;
      return jsonb_build_object('ok', false) || v_kh::jsonb;
    when unique_violation then
      get stacked diagnostics v_constr = constraint_name;
      if v_constr is distinct from 't2_ombor_asbob_inv_uq' then raise; end if;
      return jsonb_build_object('ok', false, 'code', 'INV_RAQAM_BAND');
    when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
      return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end;
end $$;

-- 4. O'qish ---------------------------------------------------------------------------------------------------------------------------------
-- Ro'yxat. p_filtr: {qidir, joy: ombor|kadr|yaroqsiz|tamir|yoqolgan|chiqarilgan, kategoriya, belgi: kechikkan|qiyoslash|yopiq_ombor}.
--   belgi=yopiq_ombor: kompaniyaning YOPILGAN omborlarida qolgan asboblar (shu omborga o'tkazish uchun), aks holda - faqat shu ombor.
--   belgi=qiyoslash: qiyoslash muddati kiritilgan va hisobda turgan asboblar, eng yaqin muddat birinchi (o'tgani ham shu yerda).
create or replace function public.t2_ombor_asbob_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_filtr jsonb default '{}'::jsonb, p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kirish text; v_ids bigint[]; v jsonb; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; f jsonb := coalesce(p_filtr, '{}'::jsonb); v_q text; v_kalit text;
  v_shaxs boolean; v_ozim bigint[]; v_skl bigint[]; v_doira bigint[];
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, false);
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  if p_limit is null or p_limit not between 1 and 500 or p_offset is null or p_offset < 0 or jsonb_typeof(f) <> 'object' then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  v_q := lower(btrim(coalesce(f->>'qidir', ''))); v_kalit := case when v_q <> '' then public.t2_ombor_kalit_v1(v_q) end;
  v_shaxs := public._t2_ombor_asbob_shaxs_v1(p_actor_id, p_kompaniya_id); v_ozim := public._t2_ombor_asbob_ozim_v1(p_actor_id, p_kompaniya_id);
  v_doira := public._t2_ombor_asbob_doira_v1(p_actor_id, p_kompaniya_id);
  if f->>'belgi' = 'yopiq_ombor' then select coalesce(array_agg(z.id), '{}'::bigint[]) into v_skl from public.t2_sklad_mustaqil z where z.kompaniya_id = p_kompaniya_id and z.holat is distinct from 'faol';
  else v_skl := array[p_sklad_id]; end if;
  select array_agg(x.id) into v_ids from public.t2_ombor_asbob x where x.kompaniya_id = p_kompaniya_id and x.sklad_id = any(v_skl);
  with s as (
    select z.asbob_id, sum(z.delta)::integer as jami, coalesce(sum(z.delta) filter (where z.joy = 'ombor'), 0)::integer as ombor, coalesce(sum(z.delta) filter (where z.joy = 'kadr'), 0)::integer as kadr,
           coalesce(sum(z.delta) filter (where z.joy = 'yaroqsiz'), 0)::integer as yaroqsiz, coalesce(sum(z.delta) filter (where z.joy = 'tamir'), 0)::integer as tamir,
           coalesce(sum(z.delta) filter (where z.joy = 'yoqolgan'), 0)::integer as yoqolgan, coalesce(sum(z.delta) filter (where z.joy = 'chiqarilgan'), 0)::integer as chiqarilgan
      from public._t2_ombor_asbob_satr_v1(v_ids) z group by z.asbob_id),
  q as (select x.*, k.ism_sharif, o.nom as obyekt, ((v_shaxs or x.kadr_id = any(v_ozim)) and coalesce(x.obyekt_id = any(v_doira), true)) as korinadi from unnest(v_skl) z(id) cross join lateral public._t2_ombor_asbob_qolida_v1(p_kompaniya_id, z.id, null) x
      join public.t2_kadr_mustaqil k on k.id = x.kadr_id left join public.t2_obyekt o on o.id = x.obyekt_id),
  t as (
    select a.*, coalesce(s.jami, 0) as jami, coalesce(s.ombor, 0) as ombor, coalesce(s.kadr, 0) as kadr, coalesce(s.yaroqsiz, 0) as yaroqsiz, coalesce(s.tamir, 0) as tamir,
           coalesce(s.yoqolgan, 0) as yoqolgan, coalesce(s.chiqarilgan, 0) as chiqarilgan, coalesce(s.jami - s.yoqolgan - s.chiqarilgan, 0) as mavjud, os.inv_raqam as os_inv_raqam, sk.nomi as sklad,
           coalesce((select sum(q.kechikkan) from q where q.asbob_id = a.id), 0)::integer as kechikkan
      from public.t2_ombor_asbob a left join s on s.asbob_id = a.id left join public.t2_bux_os os on os.id = a.bux_os_id left join public.t2_sklad_mustaqil sk on sk.id = a.sklad_id
     where a.kompaniya_id = p_kompaniya_id and a.sklad_id = any(v_skl)),
  y as (
    select * from t where (v_q = '' or position(v_q in lower(coalesce(t.inv_raqam, ''))) > 0 or position(v_q in lower(coalesce(t.zavod_raqam, ''))) > 0 or position(v_q in lower(t.nom)) > 0
        or (coalesce(v_kalit, '') <> '' and position(v_kalit in public.t2_ombor_kalit_v1(t.nom)) > 0))
      and (nullif(f->>'kategoriya', '') is null or t.kategoriya = f->>'kategoriya')
      and case coalesce(f->>'joy', '') when 'ombor' then t.ombor > 0 when 'kadr' then t.kadr > 0 when 'yaroqsiz' then t.yaroqsiz > 0 when 'tamir' then t.tamir > 0
            when 'yoqolgan' then t.yoqolgan > 0 when 'chiqarilgan' then t.chiqarilgan > 0 else true end
      and case coalesce(f->>'belgi', '') when 'kechikkan' then t.kechikkan > 0 when 'qiyoslash' then t.qiyoslash_muddat is not null and t.mavjud > 0 else true end),
  b as (select y.*, row_number() over (order by case when f->>'belgi' = 'qiyoslash' then y.qiyoslash_muddat end nulls last, (y.mavjud = 0), lower(y.nom), y.id) as n from y)
  select jsonb_build_object('ok', true, 'bugun', v_bugun, 'shaxs', v_shaxs, 'jami', (select count(*) from y), 'limit', p_limit, 'offset', p_offset,
    'xulosa', (select jsonb_build_object('asboblar', count(*), 'mavjud', coalesce(sum(t.mavjud), 0), 'qolda', coalesce(sum(t.kadr), 0), 'kechikkan', coalesce(sum(t.kechikkan), 0), 'yaroqsiz', coalesce(sum(t.yaroqsiz + t.tamir), 0),
        'qiyoslash_otgan', count(*) filter (where t.qiyoslash_muddat < v_bugun and t.mavjud > 0)) from t),
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'nom', b.nom, 'kategoriya', b.kategoriya, 'inv_raqam', b.inv_raqam, 'zavod_raqam', b.zavod_raqam, 'hisob_turi', b.hisob_turi, 'birlik', b.birlik,
        'qiyoslash_muddat', b.qiyoslash_muddat, 'qiyoslash_hujjat', b.qiyoslash_hujjat, 'qiyoslash_otgan', case when b.qiyoslash_muddat is not null then b.qiyoslash_muddat < v_bugun end,
        'os_inv_raqam', b.os_inv_raqam, 'izoh', b.izoh, 'versiya', b.versiya, 'sklad_id', b.sklad_id, 'sklad', b.sklad, 'kechikkan', b.kechikkan,
        'soni', jsonb_build_object('jami', b.jami, 'ombor', b.ombor, 'kadr', b.kadr, 'yaroqsiz', b.yaroqsiz, 'tamir', b.tamir, 'yoqolgan', b.yoqolgan, 'chiqarilgan', b.chiqarilgan),
        'kimda', coalesce((select jsonb_agg(jsonb_build_object('kadr_id', q.kadr_id, 'ism', q.ism_sharif, 'obyekt', q.obyekt, 'soni', q.soni) order by q.ism_sharif, q.obyekt) from q where q.asbob_id = b.id and q.korinadi), '[]'::jsonb)) order by b.n)
      from b where b.n > p_offset and b.n <= p_offset + p_limit), '[]'::jsonb)) into v;
  return v;
end $$;

-- Hozir kimda + asbob berish mumkin bo'lgan xodimlar (maosh va boshqa shaxsiy ma'lumot qaytarilmaydi). Ombori yopilgan asboblar har faol omborda ko'rinadi
-- (sklad_yopiq = true) - qaytarib olish uchun. Shaxs ruxsati bo'lmasa: faqat o'zi olgani, xodimlar ro'yxati bo'sh.
create or replace function public.t2_ombor_asbob_kimda_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kirish text; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_shaxs boolean; v_ozim bigint[]; v_doira bigint[];
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, false);
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  v_shaxs := public._t2_ombor_asbob_shaxs_v1(p_actor_id, p_kompaniya_id); v_ozim := public._t2_ombor_asbob_ozim_v1(p_actor_id, p_kompaniya_id);
  v_doira := public._t2_ombor_asbob_doira_v1(p_actor_id, p_kompaniya_id);
  return jsonb_build_object('ok', true, 'bugun', v_bugun, 'shaxs', v_shaxs,
    -- Odamda, lekin aktorga ochiq bo'lmagan obyektda (ro'yxatga kirmagan) yozuvlar soni: «hech kimda yo'q» deb o'qilmasin.
    'yashirin_soni', (select count(*) from public.t2_sklad_mustaqil z cross join lateral public._t2_ombor_asbob_qolida_v1(p_kompaniya_id, z.id, null) q
       where z.kompaniya_id = p_kompaniya_id and (z.id = p_sklad_id or z.holat is distinct from 'faol') and (v_shaxs or q.kadr_id = any(v_ozim)) and q.obyekt_id is not null and not q.obyekt_id = any(v_doira)),
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('asbob_id', a.id, 'nom', a.nom, 'inv_raqam', a.inv_raqam, 'zavod_raqam', a.zavod_raqam, 'hisob_turi', a.hisob_turi, 'birlik', a.birlik, 'kadr_id', k.id, 'ism', k.ism_sharif, 'lavozim', k.lavozim,
          'kadr_faol', coalesce(k.holat, 'faol') = 'faol' and (h.bosh_sana is null or h.bosh_sana >= v_bugun), 'obyekt_id', q.obyekt_id, 'obyekt', o.nom, 'soni', q.soni, 'sana', q.sana, 'muddat', q.muddat, 'kechikkan', q.kechikkan,
          'sklad_id', a.sklad_id, 'sklad', z.nomi, 'sklad_yopiq', z.id <> p_sklad_id)
          order by k.ism_sharif, k.id, o.nom nulls first, a.nom, a.id)
        from public.t2_sklad_mustaqil z cross join lateral public._t2_ombor_asbob_qolida_v1(p_kompaniya_id, z.id, null) q
        join public.t2_ombor_asbob a on a.id = q.asbob_id join public.t2_kadr_mustaqil k on k.id = q.kadr_id
        left join public.t2_hr_xodim h on h.kadr_id = k.id left join public.t2_obyekt o on o.id = q.obyekt_id
       where z.kompaniya_id = p_kompaniya_id and (z.id = p_sklad_id or z.holat is distinct from 'faol') and (v_shaxs or q.kadr_id = any(v_ozim)) and coalesce(q.obyekt_id = any(v_doira), true)), '[]'::jsonb),
    'xodimlar', coalesce((select jsonb_agg(jsonb_build_object('kadr_id', x.id, 'ism', x.ism_sharif, 'lavozim', x.lavozim) order by x.ism_sharif, x.id) from (
        select k.id, k.ism_sharif, k.lavozim from public.t2_kadr_mustaqil k left join public.t2_hr_xodim h on h.kadr_id = k.id
         where v_shaxs and k.kompaniya_id = p_kompaniya_id and coalesce(k.holat, 'faol') = 'faol' and (h.bosh_sana is null or h.bosh_sana >= v_bugun) order by k.ism_sharif, k.id limit 3000) x), '[]'::jsonb));
end $$;

-- Harakat satri (o'qish uchun): kimdan/kimga, holat, bekor qilinganmi, qaysi omborda bo'lgan.
create or replace function public._t2_ombor_asbob_harakat_json_v1(h public.t2_ombor_asbob_harakat)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('id', h.id, 'operatsiya_id', h.operatsiya_id, 'amal', h.amal, 'soni', h.soni, 'dan', h.dan, 'ga', h.ga, 'sana', h.sana, 'qaytarish_muddati', h.qaytarish_muddati,
    'dan_obyekt_id', h.dan_obyekt_id, 'ga_obyekt_id', h.ga_obyekt_id, 'dan_kadr_id', h.dan_kadr_id, 'dan_ism', (select k.ism_sharif from public.t2_kadr_mustaqil k where k.id = h.dan_kadr_id), 'dan_obyekt', (select o.nom from public.t2_obyekt o where o.id = h.dan_obyekt_id),
    'ga_kadr_id', h.ga_kadr_id, 'ga_ism', (select k.ism_sharif from public.t2_kadr_mustaqil k where k.id = h.ga_kadr_id), 'ga_obyekt', (select o.nom from public.t2_obyekt o where o.id = h.ga_obyekt_id),
    'sabab', h.sabab, 'izoh', h.izoh, 'document_id', h.document_id, 'sklad_id', h.sklad_id, 'sklad', (select z.nomi from public.t2_sklad_mustaqil z where z.id = h.sklad_id), 'storno_of', h.storno_of, 'bekor', exists (select 1 from public.t2_ombor_asbob_harakat s where s.storno_of = h.id), 'vaqt', h.yaratilgan)
$$;

-- Ko'ruvchiga moslash: soni, holati va sanasi doim qoladi; shaxs ruxsati bo'lmasa odam (o'zi emas) va erkin matn (ichida ism bo'lishi mumkin),
-- ochiq bo'lmagan obyekt yozuvida esa odam, obyekt va matn yashiriladi.
create or replace function public._t2_ombor_asbob_niqob_v1(p_j jsonb, p_shaxs boolean, p_ozim bigint[], p_doira bigint[])
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select case
    when not coalesce((p_j->>'dan_obyekt_id')::bigint = any(p_doira), true) or not coalesce((p_j->>'ga_obyekt_id')::bigint = any(p_doira), true)
      then p_j || jsonb_build_object('sabab', null, 'izoh', null, 'dan_kadr_id', null, 'dan_ism', null, 'ga_kadr_id', null, 'ga_ism', null, 'dan_obyekt', null, 'ga_obyekt', null, 'obyekt_yopiq', true)
    when p_shaxs then p_j
    else p_j || jsonb_build_object('sabab', null, 'izoh', null)
      || case when (p_j->>'dan_kadr_id')::bigint = any(p_ozim) then '{}'::jsonb else jsonb_build_object('dan_kadr_id', null, 'dan_ism', null) end
      || case when (p_j->>'ga_kadr_id')::bigint = any(p_ozim) then '{}'::jsonb else jsonb_build_object('ga_kadr_id', null, 'ga_ism', null) end
    end - 'dan_obyekt_id' - 'ga_obyekt_id'
$$;

-- Tarix: bitta asbob (p_asbob_id), bitta operatsiya - akt uchun to'liq (p_operatsiya_id) yoki omborning oxirgi harakatlari (ikkalasi NULL). Eng yangi yozuv birinchi.
-- Harakat o'zi bo'lgan omborning tarixida qoladi: asbob keyin boshqa omborga o'tsa ham eski akt o'sha tarkibda chiqadi. Asbobning o'z tarixi - hamma omborlardagi.
create or replace function public.t2_ombor_asbob_tarix_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_asbob_id bigint default null, p_operatsiya_id bigint default null, p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kirish text; v_jami bigint; v_q jsonb; v_shaxs boolean; v_ozim bigint[]; v_doira bigint[];
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, false);
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  if p_limit is null or p_limit not between 1 and 500 or p_offset is null or p_offset < 0 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if p_asbob_id is not null and not exists (select 1 from public.t2_ombor_asbob a where a.id = p_asbob_id and a.kompaniya_id = p_kompaniya_id
       and (a.sklad_id = p_sklad_id or public._t2_ombor_asbob_yopiq_v1(a.sklad_id) or exists (select 1 from public.t2_ombor_asbob_harakat h where h.asbob_id = a.id and h.sklad_id = p_sklad_id))) then
    return jsonb_build_object('ok', false, 'code', 'ASBOB_TOPILMADI'); end if;
  v_shaxs := public._t2_ombor_asbob_shaxs_v1(p_actor_id, p_kompaniya_id); v_ozim := public._t2_ombor_asbob_ozim_v1(p_actor_id, p_kompaniya_id);
  v_doira := public._t2_ombor_asbob_doira_v1(p_actor_id, p_kompaniya_id);
  select count(*) into v_jami from public.t2_ombor_asbob_harakat h
   where h.kompaniya_id = p_kompaniya_id and case when p_asbob_id is not null then h.asbob_id = p_asbob_id when p_operatsiya_id is not null then true else h.sklad_id = p_sklad_id end
     and (p_operatsiya_id is null or h.operatsiya_id = p_operatsiya_id);
  select coalesce(jsonb_agg(x.j order by x.id desc), '[]'::jsonb) into v_q from (
    select h.id, public._t2_ombor_asbob_niqob_v1(z.j, v_shaxs, v_ozim, v_doira) || jsonb_build_object('asbob_id', a.id, 'nom', a.nom, 'inv_raqam', a.inv_raqam, 'zavod_raqam', a.zavod_raqam, 'birlik', a.birlik) as j
      from public.t2_ombor_asbob_harakat h join public.t2_ombor_asbob a on a.id = h.asbob_id cross join lateral (select public._t2_ombor_asbob_harakat_json_v1(h) as j) z
     where h.kompaniya_id = p_kompaniya_id and case when p_asbob_id is not null then h.asbob_id = p_asbob_id when p_operatsiya_id is not null then true else h.sklad_id = p_sklad_id end
       and (p_operatsiya_id is null or h.operatsiya_id = p_operatsiya_id)
     order by h.id desc limit p_limit offset p_offset) x;
  return jsonb_build_object('ok', true, 'shaxs', v_shaxs, 'jami', v_jami, 'qatorlar', v_q);
end $$;

-- Bitta xodim: hozir qo'lidagi asboblar (HAMMA omborlardan) va harakatlari - HR kartasi, ishdan bo'shash tekshiruvi, hisob kartochkasi. Kompaniya darajasida, faqat o'qish.
-- Ruxsat: warehouse.read | warehouse.write | hr.read yoki xodimning o'zi.
create or replace function public.t2_ombor_asbob_kadr_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kadr_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare k public.t2_kadr_mustaqil; v_doira bigint[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_ombor_asbob_shaxs_v1(p_actor_id, p_kompaniya_id) and not coalesce(p_kadr_id = any(public._t2_ombor_asbob_ozim_v1(p_actor_id, p_kompaniya_id)), false) then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.read'); end if;
  select * into k from public.t2_kadr_mustaqil x where x.id = p_kadr_id and x.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'KADR_BEGONA'); end if;
  v_doira := public._t2_ombor_asbob_doira_v1(p_actor_id, p_kompaniya_id);   -- ochiq bo'lmagan obyekt nomi yashiriladi, asbob borligi - yo'q
  return jsonb_build_object('ok', true, 'bugun', (now() at time zone 'Asia/Tashkent')::date, 'kadr', jsonb_build_object('kadr_id', k.id, 'ism', k.ism_sharif, 'lavozim', k.lavozim),
    'asboblar', coalesce((select jsonb_agg(jsonb_build_object('asbob_id', a.id, 'nom', a.nom, 'inv_raqam', a.inv_raqam, 'zavod_raqam', a.zavod_raqam, 'birlik', a.birlik, 'sklad_id', a.sklad_id, 'sklad', s.nomi,
          'obyekt_id', case when d.ochiq then q.obyekt_id end, 'obyekt', case when d.ochiq then o.nom end, 'obyekt_yopiq', not d.ochiq, 'soni', q.soni, 'sana', q.sana, 'muddat', q.muddat, 'kechikkan', q.kechikkan) order by q.sana, a.nom, a.id)
        from public._t2_ombor_asbob_qolida_v1(p_kompaniya_id, null, p_kadr_id) q join public.t2_ombor_asbob a on a.id = q.asbob_id
        left join public.t2_sklad_mustaqil s on s.id = a.sklad_id left join public.t2_obyekt o on o.id = q.obyekt_id cross join lateral (select coalesce(q.obyekt_id = any(v_doira), true) as ochiq) d), '[]'::jsonb),
    'harakatlar_jami', (select count(*) from public.t2_ombor_asbob_harakat h where h.kompaniya_id = p_kompaniya_id and p_kadr_id in (h.dan_kadr_id, h.ga_kadr_id)),
    'harakatlar', coalesce((select jsonb_agg(x.j order by x.sana, x.id) from (
      select h.id, h.sana, public._t2_ombor_asbob_niqob_v1(public._t2_ombor_asbob_harakat_json_v1(h), true, '{}'::bigint[], v_doira) || jsonb_build_object('asbob_id', a.id, 'nom', a.nom, 'inv_raqam', a.inv_raqam, 'zavod_raqam', a.zavod_raqam, 'birlik', a.birlik) as j
        from public.t2_ombor_asbob_harakat h join public.t2_ombor_asbob a on a.id = h.asbob_id
       where h.kompaniya_id = p_kompaniya_id and p_kadr_id in (h.dan_kadr_id, h.ga_kadr_id) order by h.sana desc, h.id desc limit 500) x), '[]'::jsonb));
end $$;

-- 5. Huquqlar -------------------------------------------------------------------------------------------------------------------------------
do $grant$
declare r record;
begin
  for r in select p.oid::regprocedure as sig, p.proname like '\_%' as ichki from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 't2\_ombor\_asbob\_%' or p.proname like '\_t2\_ombor\_asbob\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.sig);
    if not r.ichki then execute format('grant execute on function %s to service_role', r.sig); end if;
  end loop;
end $grant$;
commit;
