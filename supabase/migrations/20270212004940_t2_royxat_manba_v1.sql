-- QO'LLANMAYDI (egasi tasdiqlaydi). Ro'yxat manbasi (first-touch acquisition): yangi foydalanuvchi qayerdan kelgani.
-- t2_ozi_royxat_log faqat ip_belgi/foydalanuvchi/operatsiyani saqlaydi - UTM, referrer, landing yo'q edi. Shu 1:1 jadval
-- (foydalanuvchi_id = PK) manbani saqlaydi; ro'yxat jadvaliga tegilmaydi (u 6 ta funksiyada yoziladi - ularni o'zgartirmaymiz).
-- Yozish: t2_royxat_manba_yoz_v1 (faqat service_role, ro'yxatdan keyin server chaqiradi, bir marta: first-touch qayta yozilmaydi).
-- O'qish: t2_boshqaruv_manba_v1 (faqat platforma superadmini, _t2_boshqaruv_tekshir) - kun x kanal x kampaniya + so'nggi ro'yxatlar.
-- Eski qatorlar BACKFILL QILINMAYDI: manbasiz ro'yxat = 'nomalum'. PII yo'q: referrer querysiz (serverda ham, bazada ham kesiladi).
-- "Nima qildi": mavjud ma'lumot - obyektlar (t2_obyekt, a'zo kompaniyalarda ro'yxatdan keyin), token sarfi (t2_token_harakat), oxirgi faollik.
begin;
set local lock_timeout = '3s';

create table if not exists public.t2_royxat_manba (
  foydalanuvchi_id bigint primary key references public.t2_foydalanuvchi(id) on delete cascade,
  yaratildi        timestamptz not null default now(),
  kanal            text not null default 'nomalum'
    check (kanal in ('google_ads','facebook','instagram','telegram','organic_search','direct','referral','ilova','boshqa','nomalum')),
  utm_source       text check (char_length(utm_source) <= 100),
  utm_medium       text check (char_length(utm_medium) <= 100),
  utm_campaign     text check (char_length(utm_campaign) <= 100),
  utm_content      text check (char_length(utm_content) <= 100),
  utm_term         text check (char_length(utm_term) <= 100),
  klik_turi        text check (klik_turi in ('gclid','fbclid','yclid','ttclid')),
  klik_id          text check (char_length(klik_id) <= 100),
  referrer         text check (char_length(referrer) <= 200),  -- host + yo'l, query yo'q
  landing          text check (char_length(landing) <= 200),
  birinchi_tashrif timestamptz,
  til              text check (char_length(til) <= 10),
  platforma        text check (platforma in ('veb','ilova')),
  ref_kod          text check (char_length(ref_kod) <= 100)   -- ?ref= / ?taklif=
);
create index if not exists t2_royxat_manba_yaratildi_idx on public.t2_royxat_manba (yaratildi desc);
alter table public.t2_royxat_manba enable row level security;
revoke all on public.t2_royxat_manba from public, anon, authenticated;

create or replace function public.t2_royxat_manba_yoz_v1(p_foydalanuvchi_id bigint, p_login text, p_manba jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid bigint; v_yaratildi timestamptz; v_kanal text; v_n integer;
  v_m jsonb := case when jsonb_typeof(p_manba) = 'object' then p_manba else '{}'::jsonb end;
  f constant text[] := array['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
begin
  select id, yaratildi into v_uid, v_yaratildi from public.t2_foydalanuvchi
   where id = coalesce(p_foydalanuvchi_id, (select x.id from public.t2_foydalanuvchi x where lower(x.login) = lower(btrim(coalesce(p_login, ''))) limit 1));
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'FOYDALANUVCHI_TOPILMADI'); end if;
  -- Faqat yangi ro'yxat: eski hisobga keyinroq manba "yopishtirilmaydi" (soxta first-touch yo'q).
  if v_yaratildi < now() - interval '1 day' then return jsonb_build_object('ok', false, 'code', 'ESKI_HISOB'); end if;
  v_kanal := coalesce(nullif(v_m->>'kanal', ''), 'nomalum');
  if v_kanal not in ('google_ads','facebook','instagram','telegram','organic_search','direct','referral','ilova','boshqa','nomalum') then v_kanal := 'boshqa'; end if;
  insert into public.t2_royxat_manba (foydalanuvchi_id, kanal, utm_source, utm_medium, utm_campaign, utm_content, utm_term, klik_turi, klik_id,
                                      referrer, landing, birinchi_tashrif, til, platforma, ref_kod)
  values (v_uid, v_kanal,
          left(nullif(btrim(v_m->>f[1]), ''), 100), left(nullif(btrim(v_m->>f[2]), ''), 100), left(nullif(btrim(v_m->>f[3]), ''), 100),
          left(nullif(btrim(v_m->>f[4]), ''), 100), left(nullif(btrim(v_m->>f[5]), ''), 100),
          case when v_m->>'klik_turi' in ('gclid','fbclid','yclid','ttclid') then v_m->>'klik_turi' end,
          left(nullif(btrim(v_m->>'klik_id'), ''), 100),
          left(split_part(split_part(nullif(btrim(v_m->>'referrer'), ''), '?', 1), '#', 1), 200),
          left(split_part(split_part(nullif(btrim(v_m->>'landing'), ''), '?', 1), '#', 1), 200),
          case when v_m->>'birinchi_tashrif' ~ '^\d{4}-\d{2}-\d{2}T' then (v_m->>'birinchi_tashrif')::timestamptz end,
          left(nullif(btrim(v_m->>'til'), ''), 10),
          case when v_m->>'platforma' in ('veb','ilova') then v_m->>'platforma' end,
          left(nullif(btrim(v_m->>'ref_kod'), ''), 100))
  on conflict (foydalanuvchi_id) do nothing;   -- first-touch: bir marta yoziladi, qayta yozilmaydi
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'yozildi', v_n = 1, 'kanal', v_kanal);
end $$;

create or replace function public.t2_boshqaruv_manba_v1(p_actor_id bigint, p_kun integer default 30, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout to '5s' as $$
declare v_kun integer := least(greatest(coalesce(p_kun, 30), 1), 365); v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_dan timestamptz; v_res jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  v_dan := now() - make_interval(days => v_kun);
  with lg as (
    select foydalanuvchi_id, min(yaratildi) as yaratildi from public.t2_ozi_royxat_log
     where yaratildi >= v_dan and foydalanuvchi_id is not null group by foydalanuvchi_id
  ), s as (   -- ro'yxatlar: log (manbasiz = nomalum) + manbasi bor lekin logda yo'qlar (taklif orqali)
    select coalesce(lg.foydalanuvchi_id, m.foydalanuvchi_id) as uid, coalesce(lg.yaratildi, m.yaratildi) as vaqt,
           coalesce(m.kanal, 'nomalum') as kanal, m.utm_source, m.utm_medium, m.utm_campaign, m.referrer, m.landing, m.klik_turi, m.platforma, m.ref_kod
      from lg full join (select * from public.t2_royxat_manba where yaratildi >= v_dan) m on m.foydalanuvchi_id = lg.foydalanuvchi_id
  ), oxirgi as (
    select * from s order by vaqt desc, uid desc limit v_lim
  ), tok as (
    select h.foydalanuvchi_id as uid, coalesce(-sum(h.miqdor) filter (where h.tur in ('sarf', 'qaytarish')), 0) as sarf, max(h.yaratildi) as oxirgi
      from public.t2_token_harakat h where h.foydalanuvchi_id in (select uid from oxirgi) group by h.foydalanuvchi_id
  ), oby as (
    select o2.uid, count(*) as soni, max(o2.yangilandi) as oxirgi
      from (select x.uid, ob.yangilandi from oxirgi x join public.t2_azolik a on a.foydalanuvchi_id = x.uid and a.holat = 'faol'
              join public.t2_obyekt ob on ob.kompaniya_id = a.kompaniya_id and ob.yaratildi >= x.vaqt) o2 group by o2.uid
  )
  select jsonb_build_object(
    'kun', v_kun, 'jami', (select count(*) from s),
    'kanal', coalesce((select jsonb_agg(jsonb_build_object('kanal', q.kanal, 'soni', q.n) order by q.n desc, q.kanal)
                         from (select kanal, count(*) as n from s group by kanal) q), '[]'::jsonb),
    'jadval', coalesce((select jsonb_agg(jsonb_build_object('kun', q.kun, 'kanal', q.kanal, 'utm_campaign', q.utm_campaign, 'soni', q.n) order by q.kun desc, q.n desc, q.kanal)
                          from (select (vaqt at time zone 'Asia/Tashkent')::date as kun, kanal, utm_campaign, count(*) as n
                                  from s group by 1, 2, 3) q), '[]'::jsonb),
    'oxirgi', coalesce((select jsonb_agg(jsonb_build_object(
        'foydalanuvchi_id', x.uid, 'login', f.login, 'ism', f.ism, 'vaqt', x.vaqt, 'kanal', x.kanal, 'utm_source', x.utm_source, 'utm_medium', x.utm_medium,
        'utm_campaign', x.utm_campaign, 'referrer', x.referrer, 'landing', x.landing, 'klik_turi', x.klik_turi, 'platforma', x.platforma, 'ref_kod', x.ref_kod,
        'obyekt_soni', coalesce(ob.soni, 0), 'token_sarf', coalesce(t.sarf, 0),
        'oxirgi_faollik', greatest(t.oxirgi, ob.oxirgi)) order by x.vaqt desc, x.uid desc)
        from oxirgi x left join public.t2_foydalanuvchi f on f.id = x.uid left join tok t on t.uid = x.uid left join oby ob on ob.uid = x.uid), '[]'::jsonb))
  into v_res;
  return v_res;
end $$;

revoke all on function public.t2_royxat_manba_yoz_v1(bigint, text, jsonb) from public, anon, authenticated;
revoke all on function public.t2_boshqaruv_manba_v1(bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.t2_royxat_manba_yoz_v1(bigint, text, jsonb) to service_role;
grant execute on function public.t2_boshqaruv_manba_v1(bigint, integer, integer) to service_role;
commit;
