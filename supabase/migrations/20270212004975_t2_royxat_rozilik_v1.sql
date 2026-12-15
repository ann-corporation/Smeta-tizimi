-- QO'LLANMAYDI (egasi tasdiqlaydi). Huquqiy rozilik (clickwrap) daftari: har foydalanuvchi shartlar, maxfiylik siyosati va shaxsga doir ma'lumotlarni
-- qayta ishlashga ALOHIDA roziligini beradi; qaysi hujjat, qaysi versiya va matn xeshi, qachon, qaysi kanalda (web|android|windows) - isbotlanadi.
-- Egasi nomlagan jadval `t2_huquqiy_rozilik`; prefiks `t2_huquqiy` domen reestrida (domen.ts PREFIKS) yo'q - reestrni tahrir qilmaslik uchun
-- mavjud platforma prefiksi `t2_royxat` ishlatildi (egasi `t2_huquqiy` ni tasdiqlasa - nomni almashtirish bitta migratsiya).
--
-- t2_royxat_hujjat_versiya  : hujjat versiyalari + matn xeshi (sha256; frontend/scripts/huquqiy-yigish.mjs bilan bir xil). joriy = amaldagi versiya.
-- t2_royxat_rozilik         : INSERT-ONLY daftar (UPDATE/DELETE/TRUNCATE trigger bilan taqiqlangan; qator o'zi audit izi - t2_token_harakat kabi).
--                             foydalanuvchi_id ataylab FK siz: hisob o'chirilsa ham rozilik isboti saqlanadi (siyosat 6-band: 3 yil).
-- Yozish/o'qish faqat service_role funksiyalari orqali (RLS yoqilgan, jadvallar anon/authenticated ga yopiq).
-- Rozilik "joriy" hisoblanadi: hujjat bo'yicha OXIRGI qator harakat='qabul' va versiya = joriy versiya. Versiya oshsa yoki qaytarib olinsa - qayta rozilik kerak.
begin;
set local lock_timeout = '3s';

create table if not exists public.t2_royxat_hujjat_versiya (
  hujjat       text not null check (hujjat in ('shartlar', 'maxfiylik', 'shaxsiy_malumot')),
  versiya      text not null check (versiya ~ '^\d{4}-\d{2}-\d{2}(-[a-z0-9]+)?$'),
  matn_hash    text not null check (matn_hash ~ '^[0-9a-f]{64}$'),
  kuchga_kirgan timestamptz not null default now(),
  joriy        boolean not null default true,
  primary key (hujjat, versiya)
);
create unique index if not exists t2_royxat_hujjat_versiya_joriy_uq on public.t2_royxat_hujjat_versiya (hujjat) where joriy;
alter table public.t2_royxat_hujjat_versiya enable row level security;
revoke all on public.t2_royxat_hujjat_versiya from public, anon, authenticated;
comment on table public.t2_royxat_hujjat_versiya is 'Huquqiy hujjat versiyalari va matn xeshi (isbot). Yangi versiya = yangi qator, eskisi joriy=false; xesh qayta yozilmaydi.';

-- 2026-12-16 v1: xeshlar frontend/src/lib/huquqiy/versiyalar.generated.json bilan bir xil bo'lishi shart (repo testi tekshiradi).
insert into public.t2_royxat_hujjat_versiya (hujjat, versiya, matn_hash) values
  ('shartlar',        '2026-12-16', '4ebd627e464903756e51b8b72018f5a1b6539d3fd5a240a25115d4bc723ccac5'),
  ('maxfiylik',       '2026-12-16', '39431a4db33a4db3e86efca725abce10d902501500a4e577be288d0d15f95204'),
  ('shaxsiy_malumot', '2026-12-16', '5db42356607fb350b9a75cb565ddd60a8a5c2504f141e12d8afe5ac668feaf86')
on conflict (hujjat, versiya) do nothing;

create table if not exists public.t2_royxat_rozilik (
  id               bigint generated always as identity primary key,
  foydalanuvchi_id bigint not null check (foydalanuvchi_id > 0),
  hujjat           text not null,
  versiya          text not null,
  matn_hash        text not null check (matn_hash ~ '^[0-9a-f]{64}$'),
  harakat          text not null default 'qabul' check (harakat in ('qabul', 'qaytarish')),
  rejim            text not null check (rejim in ('sinov', 'ishchi')),
  vaqt             timestamptz not null default now(),
  ip_belgi         text check (char_length(ip_belgi) <= 32),          -- IP ning qaytarib bo'lmaydigan qisqa xeshi (ipBelgi); IP o'zi saqlanmaydi
  user_agent       text check (char_length(user_agent) <= 160),
  kanal            text not null check (kanal in ('web', 'android', 'windows')),
  operation_id     uuid,
  foreign key (hujjat, versiya) references public.t2_royxat_hujjat_versiya (hujjat, versiya)
);
create unique index if not exists t2_royxat_rozilik_op_uq on public.t2_royxat_rozilik (operation_id, hujjat, harakat) where operation_id is not null;
create index if not exists t2_royxat_rozilik_fuid_idx on public.t2_royxat_rozilik (foydalanuvchi_id, hujjat, id desc);
alter table public.t2_royxat_rozilik enable row level security;
revoke all on public.t2_royxat_rozilik from public, anon, authenticated;
comment on table public.t2_royxat_rozilik is 'INSERT-ONLY rozilik daftari (qabul / qaytarib olish). O''zgartirish va o''chirish taqiqlangan (trigger).';

create or replace function public._t2_royxat_rozilik_ozgarmas_v1() returns trigger language plpgsql as $$
begin
  raise exception 'ROZILIK_DAFTARI_OZGARMAS: % taqiqlangan (faqat INSERT)', tg_op using errcode = '42501';
end $$;
drop trigger if exists t2_royxat_rozilik_ozgarmas on public.t2_royxat_rozilik;
create trigger t2_royxat_rozilik_ozgarmas before update or delete on public.t2_royxat_rozilik for each row execute function public._t2_royxat_rozilik_ozgarmas_v1();
drop trigger if exists t2_royxat_rozilik_truncate on public.t2_royxat_rozilik;
create trigger t2_royxat_rozilik_truncate before truncate on public.t2_royxat_rozilik for each statement execute function public._t2_royxat_rozilik_ozgarmas_v1();

-- Foydalanuvchining joriy rozilik holati (ichki): hujjat -> oxirgi qator.
create or replace function public._t2_royxat_rozilik_holat_v1(p_uid bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'joriy', coalesce(jsonb_agg(jsonb_build_object('hujjat', v.hujjat, 'versiya', v.versiya, 'hash', v.matn_hash) order by v.hujjat), '[]'::jsonb),
    'yetishmaydi', coalesce(jsonb_agg(v.hujjat order by v.hujjat) filter (where o.id is null or o.harakat <> 'qabul' or o.versiya <> v.versiya), '[]'::jsonb))
  from public.t2_royxat_hujjat_versiya v
  left join lateral (select x.id, x.harakat, x.versiya from public.t2_royxat_rozilik x where x.foydalanuvchi_id = p_uid and x.hujjat = v.hujjat order by x.id desc limit 1) o on true
  where v.joriy
$$;

create or replace function public.t2_royxat_rozilik_holat_v1(p_foydalanuvchi_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_h jsonb;
begin
  if p_foydalanuvchi_id is null or p_foydalanuvchi_id <= 0 then return jsonb_build_object('ok', false, 'code', 'FOYDALANUVCHI_KERAK'); end if;
  v_h := public._t2_royxat_rozilik_holat_v1(p_foydalanuvchi_id);
  return jsonb_build_object('ok', true, 'kerak', jsonb_array_length(v_h -> 'yetishmaydi') > 0) || v_h;
end $$;

-- Rozilikni yozadi: p_versiyalar = {hujjat: versiya} - uchala hujjat JORIY versiyada bo'lishi shart (eskirgan matnga rozilik yozilmaydi).
-- Xesh mijozdan olinmaydi: bazadagi joriy qator xeshi yoziladi. Takror (operation_id) - qayta yozilmaydi.
create or replace function public.t2_royxat_rozilik_yoz_v1(p_foydalanuvchi_id bigint, p_versiyalar jsonb, p_kanal text, p_rejim text,
  p_ip_belgi text, p_user_agent text, p_operation_id uuid, p_login text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_r record; v_n integer := 0; v_k integer; v_joriy jsonb; v_uid bigint;
begin
  -- yangi hisob (login bo'yicha, id hali noma'lum bo'lsa) - id bo'yicha yoki login bo'yicha topiladi
  select f.id into v_uid from public.t2_foydalanuvchi f
   where f.id = coalesce(p_foydalanuvchi_id, (select x.id from public.t2_foydalanuvchi x where lower(x.login) = lower(btrim(coalesce(p_login, ''))) limit 1));
  p_foydalanuvchi_id := v_uid;
  if p_foydalanuvchi_id is null then
    return jsonb_build_object('ok', false, 'code', 'FOYDALANUVCHI_TOPILMADI'); end if;
  if p_kanal not in ('web', 'android', 'windows') then return jsonb_build_object('ok', false, 'code', 'KANAL_NOTOGRI'); end if;
  if p_rejim not in ('sinov', 'ishchi') then return jsonb_build_object('ok', false, 'code', 'REJIM_NOTOGRI'); end if;
  if jsonb_typeof(p_versiyalar) is distinct from 'object' then return jsonb_build_object('ok', false, 'code', 'VERSIYA_KERAK'); end if;
  v_joriy := public._t2_royxat_rozilik_holat_v1(p_foydalanuvchi_id) -> 'joriy';
  for v_r in select v.hujjat, v.versiya, v.matn_hash from public.t2_royxat_hujjat_versiya v where v.joriy order by v.hujjat loop
    if p_versiyalar ->> v_r.hujjat is distinct from v_r.versiya then
      return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKIRGAN', 'hujjat', v_r.hujjat, 'joriy', v_joriy);
    end if;
  end loop;
  for v_r in select v.hujjat, v.versiya, v.matn_hash from public.t2_royxat_hujjat_versiya v where v.joriy order by v.hujjat loop
    -- allaqachon shu versiyada joriy qabul bo'lsa - qayta yozilmaydi
    if exists (select 1 from (select x.harakat, x.versiya from public.t2_royxat_rozilik x where x.foydalanuvchi_id = p_foydalanuvchi_id and x.hujjat = v_r.hujjat order by x.id desc limit 1) o
                where o.harakat = 'qabul' and o.versiya = v_r.versiya) then continue; end if;
    insert into public.t2_royxat_rozilik (foydalanuvchi_id, hujjat, versiya, matn_hash, harakat, rejim, ip_belgi, user_agent, kanal, operation_id)
    values (p_foydalanuvchi_id, v_r.hujjat, v_r.versiya, v_r.matn_hash, 'qabul', p_rejim, left(p_ip_belgi, 32), left(p_user_agent, 160), p_kanal, p_operation_id)
    on conflict (operation_id, hujjat, harakat) where operation_id is not null do nothing;
    get diagnostics v_k = row_count; v_n := v_n + v_k;
  end loop;
  return jsonb_build_object('ok', true, 'yozildi', v_n) || public._t2_royxat_rozilik_holat_v1(p_foydalanuvchi_id) || jsonb_build_object('kerak', jsonb_array_length(public._t2_royxat_rozilik_holat_v1(p_foydalanuvchi_id) -> 'yetishmaydi') > 0);
end $$;

-- Rozilikni qaytarib olish: har hujjat uchun oxirgi 'qabul' bo'lsa 'qaytarish' qatori yoziladi (daftar o'zgarmaydi, yangi qator qo'shiladi).
create or replace function public.t2_royxat_rozilik_qaytar_v1(p_foydalanuvchi_id bigint, p_kanal text, p_rejim text, p_ip_belgi text, p_user_agent text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_r record; v_n integer := 0; v_k integer;
begin
  if p_foydalanuvchi_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_foydalanuvchi_id) then
    return jsonb_build_object('ok', false, 'code', 'FOYDALANUVCHI_TOPILMADI'); end if;
  if p_kanal not in ('web', 'android', 'windows') then return jsonb_build_object('ok', false, 'code', 'KANAL_NOTOGRI'); end if;
  if p_rejim not in ('sinov', 'ishchi') then return jsonb_build_object('ok', false, 'code', 'REJIM_NOTOGRI'); end if;
  for v_r in
    select o.hujjat, o.versiya, o.matn_hash from (
      select distinct on (x.hujjat) x.hujjat, x.versiya, x.matn_hash, x.harakat from public.t2_royxat_rozilik x
       where x.foydalanuvchi_id = p_foydalanuvchi_id order by x.hujjat, x.id desc) o
     where o.harakat = 'qabul'
  loop
    insert into public.t2_royxat_rozilik (foydalanuvchi_id, hujjat, versiya, matn_hash, harakat, rejim, ip_belgi, user_agent, kanal, operation_id)
    values (p_foydalanuvchi_id, v_r.hujjat, v_r.versiya, v_r.matn_hash, 'qaytarish', p_rejim, left(p_ip_belgi, 32), left(p_user_agent, 160), p_kanal, p_operation_id)
    on conflict (operation_id, hujjat, harakat) where operation_id is not null do nothing;
    get diagnostics v_k = row_count; v_n := v_n + v_k;
  end loop;
  return jsonb_build_object('ok', true, 'yozildi', v_n);
end $$;

-- Superadmin: rozilik statistikasi + foydalanuvchi bo'yicha versiya va vaqt.
create or replace function public.t2_boshqaruv_rozilik_v1(p_actor_id bigint, p_limit integer default 50, p_qidiruv text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout to '5s' as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200); v_q text := nullif(btrim(coalesce(p_qidiruv, '')), ''); v_res jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  with joriy as (select hujjat, versiya from public.t2_royxat_hujjat_versiya where joriy),
  oxirgi as (   -- har (foydalanuvchi, hujjat) bo'yicha oxirgi qator
    select distinct on (x.foydalanuvchi_id, x.hujjat) x.foydalanuvchi_id, x.hujjat, x.versiya, x.harakat, x.vaqt, x.kanal
      from public.t2_royxat_rozilik x order by x.foydalanuvchi_id, x.hujjat, x.id desc),
  holat as (   -- foydalanuvchi uchun: nechta hujjat joriy versiyada qabul qilingan
    select o.foydalanuvchi_id, count(*) filter (where o.harakat = 'qabul' and o.versiya = j.versiya) as joriy_soni,
           count(*) filter (where o.harakat = 'qaytarish') as qaytargan
      from oxirgi o join joriy j on j.hujjat = o.hujjat group by o.foydalanuvchi_id),
  jami as (select count(*) as n from public.t2_foydalanuvchi),
  toliq as (select count(*) as n from holat where joriy_soni = (select count(*) from joriy)),
  ro as (select count(*) as n from holat where qaytargan > 0)
  select jsonb_build_object(
    'foydalanuvchi_jami', (select n from jami),
    'rozilik_toliq', (select n from toliq),
    'rozilik_yoq', (select n from jami) - (select n from toliq),
    'qaytargan', (select n from ro),
    'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('hujjat', j.hujjat, 'versiya', j.versiya,
        'qabul', (select count(*) from oxirgi o where o.hujjat = j.hujjat and o.harakat = 'qabul' and o.versiya = j.versiya),
        'eski_versiya', (select count(*) from oxirgi o where o.hujjat = j.hujjat and o.harakat = 'qabul' and o.versiya <> j.versiya),
        'qaytargan', (select count(*) from oxirgi o where o.hujjat = j.hujjat and o.harakat = 'qaytarish')) order by j.hujjat) from joriy j), '[]'::jsonb),
    'foydalanuvchilar', coalesce((select jsonb_agg(q order by (q ->> 'id')::bigint desc) from (
        select jsonb_build_object('id', f.id, 'login', f.login, 'ism', f.ism,
          'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('hujjat', o.hujjat, 'versiya', o.versiya, 'harakat', o.harakat, 'vaqt', o.vaqt, 'kanal', o.kanal) order by o.hujjat)
                                   from oxirgi o where o.foydalanuvchi_id = f.id), '[]'::jsonb)) as q
          from public.t2_foydalanuvchi f
         where v_q is null or f.login ilike '%' || v_q || '%' or f.ism ilike '%' || v_q || '%'
         order by f.id desc limit v_lim) s), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

revoke all on function public._t2_royxat_rozilik_ozgarmas_v1() from public, anon, authenticated;
revoke all on function public._t2_royxat_rozilik_holat_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_royxat_rozilik_holat_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_royxat_rozilik_yoz_v1(bigint, jsonb, text, text, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.t2_royxat_rozilik_qaytar_v1(bigint, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_boshqaruv_rozilik_v1(bigint, integer, text) from public, anon, authenticated;
grant execute on function public.t2_royxat_rozilik_holat_v1(bigint) to service_role;
grant execute on function public.t2_royxat_rozilik_yoz_v1(bigint, jsonb, text, text, text, text, uuid, text) to service_role;
grant execute on function public.t2_royxat_rozilik_qaytar_v1(bigint, text, text, text, text, uuid) to service_role;
grant execute on function public.t2_boshqaruv_rozilik_v1(bigint, integer, text) to service_role;
-- Saqlash siyosati reyestri (egasi 2026-12-16 tasdiqladi): hujjat versiyalari dalil, o'chirilmaydi.
do $$ begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
    ('t2_royxat_hujjat_versiya', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'huquqiy hujjat versiyalari/xeshi: dalil, o''chirilmaydi')
    on conflict (jadval) do nothing;
  end if;
end $$;

commit;
