-- T2 YUK-TAKSI — 2-bosqich (docs/YUK_TAKSI.md, kamchiliklar 8/9/10/11/15). 20261216410000 va 20270207000100 ustiga, ADDITIVE.
-- Nima qo'shiladi:
--   (a) t2_yb_manzil: obyekt (yetkazish nuqtasi) va kompaniya (yetkazuvchining yuklash nuqtasi) koordinatasi. So'rov/buyurtmadan ochilgan buyurtma
--       A va B ni xaritada bosmasdan oladi (t2_yb_p3_manzil_ol_v1). Yetkazuvchi nuqtasi faqat shu ikki kompaniya orasida buyurtma bo'lsa ko'rinadi.
--   (b) Taksidagidek navbat: yuk BITTA haydovchiga taklif qilinadi, javob muddati o'tsa yoki rad etsa — keyingisiga (t2_yb_navbat*). Qabul idempotent
--       (bir haydovchi ikki marta bossa — bitta bron). Rejim sozlamada: moslash_usuli = 'hammaga' (sukut, hozirgi xatti-harakat) | 'navbat';
--       navbat_taklif_soniya NULL bo'lsa navbat ISHLAMAYDI (egasi qarori) — hammaga yuboriladi. Navbat tugasa — qolgan mos haydovchilarga birdan.
--   (c) Joyi eskirgan (joy_yangi_daqiqa, sukut 10) haydovchiga yangi yuk bildirishnomasi BORMAYDI; nomzodda sig'im (tonna) va HAJM (m³) ham tekshiriladi.
-- Pul: narx hisoblash va saqlash O'ZGARMAYDI. Tarif, komissiya, bekor qilish to'lovi bu yerda belgilanmaydi: bekor_tolov_qoida = NULL (egasi qarori),
--      stavka_tkm / min_tarif / komissiya_foiz qiymatlariga tegilmaydi.
-- Muddat o'tishi «dangasa»: har kirishda (javob, menga_taklif, navbat_ol, qabul) va t2_yb_p3_navbat_muddat_v1() (worker/cron chaqiradi; cron bu faylda YO'Q).
-- Hamma yangi RPC faqat service_role. Rollback: .rollback.sql. BEGIN/COMMIT yo'q (qo'llovchi o'raydi).
set local statement_timeout = '300s';

-- 1. Sozlamalar (qiymat ustiga yozilmaydi)
insert into public.t2_yb_sozlama (kalit, qiymat, izoh) values
  ('moslash_usuli', '"hammaga"'::jsonb, 'Haydovchi topish: "hammaga" (yaqin onlayn haydovchilarga birdan) | "navbat" (bittadan, taksidagidek). Egasi qarori.'),
  ('navbat_taklif_soniya', 'null'::jsonb, 'Navbatda bitta haydovchiga javob muddati, soniya (15..600). NULL = navbat o''chiq. Egasi qarori.'),
  ('navbat_max_haydovchi', '10'::jsonb, 'Navbatdagi eng ko''p haydovchi (1..50); tugasa qolganlarga birdan.'),
  ('joy_yangi_daqiqa', '10'::jsonb, 'Haydovchi joyi shu daqiqadan eski bo''lsa — yangi yuk bildirishnomasi va navbat taklifi bormaydi (1..120).'),
  ('bekor_tolov_qoida', 'null'::jsonb, 'Bekor qilish to''lovi qoidasi. NULL = yo''q. Egasi qarori; kod bu qiymatni ishlatmaydi.')
on conflict (kalit) do nothing;

-- 2. Manzil nuqtalari: obyekt (obyekt_id bor) yoki kompaniyaning yuklash nuqtasi (obyekt_id NULL). Bitta egaga bitta nuqta.
create table if not exists public.t2_yb_manzil (
  id bigserial primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint references public.t2_obyekt(id) on delete cascade,
  nom text check (nom is null or length(nom) <= 200),
  lat numeric(9, 6) not null check (lat between -90 and 90),
  lng numeric(9, 6) not null check (lng between -180 and 180),
  manba text not null default 'xarita' check (manba in ('xarita', 'qidiruv', 'qolda')),
  versiya integer not null default 1,
  yangilagan_id bigint references public.t2_foydalanuvchi(id) on delete set null,
  yangilandi timestamptz not null default now()
);
create unique index if not exists t2_yb_manzil_obyekt_uniq on public.t2_yb_manzil (obyekt_id) where obyekt_id is not null;
create unique index if not exists t2_yb_manzil_kompaniya_uniq on public.t2_yb_manzil (kompaniya_id) where obyekt_id is null;

-- 3. Navbat: bitta yuk — bitta navbat; har haydovchi — bitta qator (tartib bilan)
create table if not exists public.t2_yb_navbat (
  yuk_id bigint primary key references public.t2_yb_yuk(id) on delete cascade,
  holat text not null default 'faol' check (holat in ('faol', 'qabul', 'tugadi')),
  sabab text check (sabab is null or sabab ~ '^[a-z_]{2,40}$'),
  raund integer not null default 1,
  joriy_tartib integer,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create table if not exists public.t2_yb_navbat_taklif (
  id bigserial primary key,
  yuk_id bigint not null references public.t2_yb_navbat(yuk_id) on delete cascade,
  tashuvchi_id bigint not null references public.t2_yb_tashuvchi(id) on delete cascade,
  tartib integer not null check (tartib >= 1),
  km numeric(10, 2),
  holat text not null default 'kutilmoqda' check (holat in ('kutilmoqda', 'yuborildi', 'qabul', 'rad', 'muddati_otdi', 'otkazildi', 'bekor')),
  yuborildi_vaqt timestamptz,
  muddat timestamptz,
  javob_vaqt timestamptz,
  bron_id bigint references public.t2_yb_bron(id) on delete set null,
  unique (yuk_id, tashuvchi_id),
  unique (yuk_id, tartib),
  check (holat <> 'yuborildi' or muddat is not null)
);
create index if not exists t2_yb_navbat_taklif_tashuvchi_idx on public.t2_yb_navbat_taklif (tashuvchi_id) where holat = 'yuborildi';
create index if not exists t2_yb_navbat_taklif_muddat_idx on public.t2_yb_navbat_taklif (muddat) where holat = 'yuborildi';

do $rls$ declare t text; begin
  foreach t in array array['t2_yb_manzil', 't2_yb_navbat', 't2_yb_navbat_taklif'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $rls$;

-- 4. Yordamchilar
-- Joy yangimi (joy_yangi_daqiqa ichida). NULL vaqt — eskirgan.
create or replace function public._t2_yb_p3_joy_yangi(p_vaqt timestamptz) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_vaqt is not null and p_vaqt >= now() - make_interval(mins => least(120, greatest(1, public._t2_yb_joy_param_v1('joy_yangi_daqiqa', 10)::integer)))
$$;

-- Navbat yoqilganmi: moslash_usuli = navbat VA muddat (soniya) kiritilgan. Qaytaradi muddat soniyasi yoki NULL.
create or replace function public._t2_yb_p3_navbat_soniya() returns integer
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_s numeric;
begin
  if coalesce(public._t2_yb_param('moslash_usuli') #>> '{}', 'hammaga') <> 'navbat' then return null; end if;
  begin v_s := (public._t2_yb_param('navbat_taklif_soniya') #>> '{}')::numeric; exception when others then v_s := null; end;
  if v_s is null or v_s < 15 or v_s > 600 then return null; end if;
  return v_s::integer;
end $$;

-- Mos haydovchilar: onlayn, faol, joyi YANGI, radius ichida, o'z yuki emas, sig'im (tonna) va hajm (m³) yetadi (noma'lum — o'tadi), qat'iy narxda
-- qabul qila oladi (daraja >= 1, faol mashina). Masofa bo'yicha. p_istisno — chiqarib tashlanadigan tashuvchilar.
create or replace function public._t2_yb_p3_nomzodlar(p_yuk public.t2_yb_yuk, p_limit integer, p_istisno bigint[] default '{}'::bigint[])
returns table (tashuvchi_id bigint, foydalanuvchi_id bigint, km numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id, t.foydalanuvchi_id, public._t2_yb_masofa_km(t.joy_lat, t.joy_lng, p_yuk.a_lat, p_yuk.a_lng) as km
  from public.t2_yb_tashuvchi t
  left join lateral (select max(m.yuk_t) as yt, max(m.yuk_m3) as ym, count(*) as n from public.t2_yb_mashina m where m.tashuvchi_id = t.id and m.holat = 'faol') mm on true
  where t.onlayn and t.holat = 'faol' and t.daraja >= 1 and mm.n > 0
    and t.joy_lat is not null and t.joy_lng is not null and public._t2_yb_p3_joy_yangi(t.joy_vaqt)
    and t.foydalanuvchi_id <> p_yuk.yaratuvchi_id
    and (t.kompaniya_id is null or t.kompaniya_id <> p_yuk.kompaniya_id)
    and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_yuk.kompaniya_id and a.foydalanuvchi_id = t.foydalanuvchi_id and a.holat = 'faol')
    and (p_yuk.tonna is null or mm.yt is null or mm.yt >= p_yuk.tonna)
    and (p_yuk.hajm_m3 is null or mm.ym is null or mm.ym >= p_yuk.hajm_m3)
    and not (t.id = any (coalesce(p_istisno, '{}'::bigint[])))
    and p_yuk.a_lat is not null and p_yuk.a_lng is not null
    and public._t2_yb_masofa_km(t.joy_lat, t.joy_lng, p_yuk.a_lat, p_yuk.a_lng) <= coalesce((public._t2_yb_param('yaqin_radius_km') #>> '{}')::numeric, 150)
  order by 3, t.id
  limit greatest(coalesce(p_limit, 30), 1)
$$;

-- Hammaga (yoki navbat tugagach qolganlarga) bildirishnoma
create or replace function public._t2_yb_p3_hammaga(p_yuk public.t2_yb_yuk, p_istisno bigint[], p_op uuid) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ids bigint[];
begin
  select coalesce(array_agg(n.foydalanuvchi_id), '{}'::bigint[]) into v_ids from public._t2_yb_p3_nomzodlar(p_yuk, 30, p_istisno) n;
  if coalesce(array_length(v_ids, 1), 0) > 0 then
    perform public._t2_yb_outbox(p_yuk, 'yuk.yaqin_yangi', p_yuk.yaratuvchi_id, p_op, v_ids, jsonb_build_object('nom', p_yuk.nom));
  end if;
  return coalesce(array_length(v_ids, 1), 0);
end $$;

-- Navbatni oldinga suradi: joriy taklif yo'q bo'lsa keyingi mos (hali onlayn, joyi yangi) haydovchiga yuboradi; hech kim qolmasa — tugadi + qolganlarga birdan.
create or replace function public._t2_yb_p3_navbat_keyingi(p_yuk_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_yb_navbat; y public.t2_yb_yuk; k public.t2_yb_navbat_taklif; t public.t2_yb_tashuvchi; v_s integer; v_ist bigint[];
begin
  select * into n from public.t2_yb_navbat where yuk_id = p_yuk_id for update;
  if not found or n.holat <> 'faol' then return; end if;
  select * into y from public.t2_yb_yuk where id = p_yuk_id;
  if y.holat not in ('elon', 'takliflar') then
    update public.t2_yb_navbat_taklif set holat = 'bekor' where yuk_id = p_yuk_id and holat in ('kutilmoqda', 'yuborildi');
    update public.t2_yb_navbat set holat = 'tugadi', sabab = 'yuk_holati', joriy_tartib = null, yangilandi = now() where yuk_id = p_yuk_id;
    return;
  end if;
  if exists (select 1 from public.t2_yb_navbat_taklif where yuk_id = p_yuk_id and holat = 'yuborildi') then return; end if;
  v_s := public._t2_yb_p3_navbat_soniya();
  loop
    select * into k from public.t2_yb_navbat_taklif where yuk_id = p_yuk_id and holat = 'kutilmoqda' order by tartib limit 1 for update;
    exit when not found;
    select * into t from public.t2_yb_tashuvchi where id = k.tashuvchi_id;
    if v_s is null or not (t.onlayn and t.holat = 'faol' and public._t2_yb_p3_joy_yangi(t.joy_vaqt)) then
      update public.t2_yb_navbat_taklif set holat = 'otkazildi', javob_vaqt = now() where id = k.id;
      continue;
    end if;
    update public.t2_yb_navbat_taklif set holat = 'yuborildi', yuborildi_vaqt = now(), muddat = now() + make_interval(secs => v_s) where id = k.id;
    update public.t2_yb_navbat set joriy_tartib = k.tartib, yangilandi = now() where yuk_id = p_yuk_id;
    perform public._t2_yb_outbox(y, 'yuk.navbat_taklif', y.yaratuvchi_id, md5('navbat:' || p_yuk_id || ':' || n.raund || ':' || k.tartib)::uuid, array[t.foydalanuvchi_id],
      jsonb_build_object('nom', y.nom, 'muddat_soniya', v_s));
    return;
  end loop;
  update public.t2_yb_navbat set holat = 'tugadi', sabab = case when v_s is null then 'navbat_ochiq_emas' else 'navbat_tugadi' end, joriy_tartib = null, yangilandi = now() where yuk_id = p_yuk_id;
  -- Navbat tugadi: rad etganlardan boshqa mos haydovchilarga birdan (hozirgi «hammaga» xatti-harakati).
  select coalesce(array_agg(tashuvchi_id), '{}'::bigint[]) into v_ist from public.t2_yb_navbat_taklif where yuk_id = p_yuk_id and holat = 'rad';
  perform public._t2_yb_p3_hammaga(y, v_ist, md5('navbat_tugadi:' || p_yuk_id || ':' || n.raund)::uuid);
end $$;

-- Muddati o'tgan joriy taklifni yopadi va navbatni suradi (dangasa muddat).
create or replace function public._t2_yb_p3_navbat_sur(p_yuk_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.t2_yb_navbat where yuk_id = p_yuk_id and holat = 'faol') then return; end if;
  update public.t2_yb_navbat_taklif set holat = 'muddati_otdi', javob_vaqt = now() where yuk_id = p_yuk_id and holat = 'yuborildi' and muddat <= now();
  perform public._t2_yb_p3_navbat_keyingi(p_yuk_id);
end $$;

-- Navbat qurish (e'londa). Qayta e'lon (haydovchi bronni bekor qilgan) — yangi raund; bekor qilgan tashuvchi chiqarib tashlanadi.
create or replace function public._t2_yb_p3_navbat_qur(p_yuk public.t2_yb_yuk) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_max integer := least(50, greatest(1, public._t2_yb_joy_param_v1('navbat_max_haydovchi', 10)::integer)); v_ist bigint[]; n public.t2_yb_navbat;
begin
  select coalesce(array_agg(distinct b.tashuvchi_id), '{}'::bigint[]) into v_ist from public.t2_yb_bron b where b.yuk_id = p_yuk.id and b.holat = 'bekor';
  select * into n from public.t2_yb_navbat where yuk_id = p_yuk.id for update;
  if found then
    if n.holat = 'faol' then return; end if;
    delete from public.t2_yb_navbat_taklif where yuk_id = p_yuk.id;
    update public.t2_yb_navbat set holat = 'faol', sabab = null, raund = raund + 1, joriy_tartib = null, yangilandi = now() where yuk_id = p_yuk.id;
  else
    insert into public.t2_yb_navbat (yuk_id) values (p_yuk.id);
  end if;
  insert into public.t2_yb_navbat_taklif (yuk_id, tashuvchi_id, tartib, km)
  select p_yuk.id, c.tashuvchi_id, row_number() over (order by c.km, c.tashuvchi_id), c.km from public._t2_yb_p3_nomzodlar(p_yuk, v_max, v_ist) c;
  perform public._t2_yb_p3_navbat_keyingi(p_yuk.id);
end $$;

-- 5. E'lon triggeri (P2 dagi _t2_yb_p2_yaqin_trg o'rniga, nomi o'sha): joyi eskirgan haydovchiga yuborilmaydi; navbat rejimida — navbat.
create or replace function public._t2_yb_p2_yaqin_trg() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.a_lat is null or new.a_lng is null then return new; end if;
  if new.narx_rejim = 'qat_iy' and public._t2_yb_p3_navbat_soniya() is not null then
    perform public._t2_yb_p3_navbat_qur(new);
  else
    perform public._t2_yb_p3_hammaga(new, '{}'::bigint[], md5('yaqin:' || new.id::text || ':' || new.versiya::text)::uuid);
  end if;
  return new;
exception when others then
  raise warning 't2_yb yaqin bildirishnoma xatosi: %', sqlerrm;
  return new;
end $$;
drop trigger if exists t2_yb_p2_yaqin on public.t2_yb_yuk;
create trigger t2_yb_p2_yaqin after update of holat on public.t2_yb_yuk for each row when (new.holat = 'elon' and old.holat is distinct from 'elon') execute function public._t2_yb_p2_yaqin_trg();

-- 6. Qabul (P2 o'rniga, imzo o'sha): faol navbatda faqat hozir taklif qilingan haydovchi bron qila oladi. Qolgani P2 bilan bir xil.
create or replace function public.t2_yb_p2_qabul_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare y public.t2_yb_yuk; v_tid bigint := public._t2_yb_son(p_data, 'tashuvchi_id')::bigint;
begin
  select * into y from public.t2_yb_yuk where id = public._t2_yb_son(p_data, 'yuk_id')::bigint;
  if found then
    if y.yaratuvchi_id = p_actor_id
       or exists (select 1 from public.t2_azolik a where a.kompaniya_id = y.kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol')
       or exists (select 1 from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor_id and t.kompaniya_id = y.kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'OZ_YUKI');
    end if;
    perform public._t2_yb_p3_navbat_sur(y.id);
    if exists (select 1 from public.t2_yb_navbat n where n.yuk_id = y.id and n.holat = 'faol') then
      if v_tid is null then select id into v_tid from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id; end if;
      if not exists (select 1 from public.t2_yb_navbat_taklif k where k.yuk_id = y.id and k.tashuvchi_id = v_tid and k.holat = 'yuborildi' and k.muddat > now()) then
        return jsonb_build_object('ok', false, 'code', 'NAVBAT_BOSHQADA');
      end if;
    end if;
  end if;
  return public.t2_yb_p1_qabul_v1(p_actor_id, p_operation_id, p_data);
end $$;

-- 7. Yaqin yuklar (P1 o'rniga, imzo o'sha): + hajm (m³) filtri; faol navbatdagi yuk boshqa haydovchiga ro'yxatda ko'rinmaydi.
create or replace function public.t2_yb_p1_yaqin_v1(p_actor_id bigint, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v_lat numeric := public._t2_yb_son(p_filtr, 'lat'); v_lng numeric := public._t2_yb_son(p_filtr, 'lng');
  v_rad numeric := least(greatest(coalesce(public._t2_yb_son(p_filtr, 'radius_km'), 150), 1), 1500);
  v_lim integer := least(greatest(coalesce(public._t2_yb_son(p_filtr, 'limit')::integer, 30), 1), 100); v_t numeric; v_m3 numeric;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'YB_TASHUVCHI_YOQ'); end if;
  v_lat := coalesce(v_lat, tsh.joy_lat); v_lng := coalesce(v_lng, tsh.joy_lng);
  if v_lat is null or v_lng is null then return jsonb_build_object('ok', false, 'code', 'JOY_KERAK'); end if;
  select max(yuk_t), max(yuk_m3) into v_t, v_m3 from public.t2_yb_mashina where tashuvchi_id = tsh.id and holat = 'faol';
  return jsonb_build_object('ok', true, 'bolim', 'yaqin', 'yuklar', coalesce((
    select jsonb_agg(to_jsonb(z) order by z.joydan_km, z.id) from (
      select q.id, q.nom, q.yuk_turi, q.a_nom, q.b_nom, round(q.a_lat, 2) as a_lat, round(q.a_lng, 2) as a_lng, q.masofa_km, q.tonna, q.hajm_m3, q.sana_dan, q.sana_gacha,
        q.tolov_shakli, q.narx_rejim, q.mashina_sinf, q.narx_taklif_qqs_siz, q.qqs_foiz, q.holat, q.km as joydan_km
      from (select y.*, public._t2_yb_masofa_km(v_lat, v_lng, y.a_lat, y.a_lng) as km from public.t2_yb_yuk y
            where y.holat in ('elon', 'takliflar') and y.a_lat is not null and (y.sana_gacha is null or y.sana_gacha >= current_date)
              and (v_t is null or y.tonna is null or y.tonna <= v_t)
              and (v_m3 is null or y.hajm_m3 is null or y.hajm_m3 <= v_m3)
              and not exists (select 1 from public.t2_yb_navbat n where n.yuk_id = y.id and n.holat = 'faol')) q
      where q.km <= v_rad order by q.km, q.id limit v_lim) z), '[]'::jsonb));
end $$;

-- 8. Haydovchi: navbat taklifiga javob (qabul | rad). Qabul idempotent: shu haydovchi qayta bossa — o'sha bron.
create or replace function public.t2_yb_p3_navbat_javob_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; tsh public.t2_yb_tashuvchi; k public.t2_yb_navbat_taklif; v_yid bigint := public._t2_yb_son(p_data, 'yuk_id')::bigint;
  v_j text := public._t2_yb_matn(p_data, 'javob', 10); v_r jsonb; v_bid bigint;
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'p3_navbat_javob'); if v_t is not null then return v_t; end if;
  if v_j is null or v_j not in ('qabul', 'rad') then return jsonb_build_object('ok', false, 'code', 'JAVOB_NOTOGRI'); end if;
  perform public._t2_yb_p3_navbat_sur(v_yid);
  perform 1 from public.t2_yb_navbat where yuk_id = v_yid for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NAVBAT_YOQ'); end if;
  select * into k from public.t2_yb_navbat_taklif where yuk_id = v_yid and tashuvchi_id = tsh.id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TAKLIF_SIZGA_EMAS'); end if;
  if k.holat = 'qabul' then return jsonb_build_object('ok', true, 'takror', true, 'yuk_id', v_yid, 'bron_id', k.bron_id); end if;
  if k.holat = 'muddati_otdi' then return jsonb_build_object('ok', false, 'code', 'MUDDAT_OTDI'); end if;
  if k.holat = 'rad' then return jsonb_build_object('ok', false, 'code', 'RAD_ETILGAN'); end if;
  if k.holat <> 'yuborildi' then return jsonb_build_object('ok', false, 'code', 'TAKLIF_SIZGA_EMAS'); end if;
  if v_j = 'rad' then
    update public.t2_yb_navbat_taklif set holat = 'rad', javob_vaqt = now() where id = k.id;
    perform public._t2_yb_p3_navbat_keyingi(v_yid);
    return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p3_navbat_javob', jsonb_build_object('ok', true, 'yuk_id', v_yid, 'javob', 'rad'));
  end if;
  begin
    v_r := public.t2_yb_p2_qabul_v1(p_actor_id, md5(p_operation_id::text || ':navbat')::uuid,
      jsonb_strip_nulls(jsonb_build_object('yuk_id', v_yid, 'harakat', 'bron', 'tashuvchi_id', tsh.id, 'mashina_id', public._t2_yb_son(p_data, 'mashina_id'))));
  exception when others then
    return jsonb_build_object('ok', false, 'code', coalesce(nullif(split_part(sqlerrm, ':', 2), ''), 'BRON_RAD'));
  end;
  if not coalesce((v_r ->> 'ok')::boolean, false) then return v_r; end if;
  v_bid := (v_r ->> 'bron_id')::bigint;
  update public.t2_yb_navbat_taklif set holat = 'qabul', javob_vaqt = now(), bron_id = v_bid where id = k.id;
  update public.t2_yb_navbat_taklif set holat = 'bekor' where yuk_id = v_yid and holat = 'kutilmoqda';
  update public.t2_yb_navbat set holat = 'qabul', sabab = null, joriy_tartib = k.tartib, yangilandi = now() where yuk_id = v_yid;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p3_navbat_javob', jsonb_build_object('ok', true, 'yuk_id', v_yid, 'javob', 'qabul', 'bron_id', v_bid));
end $$;

-- 9. Haydovchi: menga hozir taklif qilingan yuklar (muddat bilan). Yuk egasi kontakti YO'Q; A nuqta ~1 km aniqlikda (yaqin bilan bir xil).
create or replace function public.t2_yb_p3_menga_taklif_v1(p_actor_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; r record;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then return jsonb_build_object('ok', true, 'takliflar', '[]'::jsonb); end if;
  for r in select k.yuk_id from public.t2_yb_navbat_taklif k where k.tashuvchi_id = tsh.id and k.holat = 'yuborildi' and k.muddat <= now() loop
    perform public._t2_yb_p3_navbat_sur(r.yuk_id);
  end loop;
  return jsonb_build_object('ok', true, 'takliflar', coalesce((select jsonb_agg(to_jsonb(z) order by z.muddat) from (
    select y.id as yuk_id, y.nom, y.yuk_turi, y.a_nom, y.b_nom, round(y.a_lat, 2) as a_lat, round(y.a_lng, 2) as a_lng, y.masofa_km, y.tonna, y.hajm_m3, y.sana_dan,
      y.mashina_sinf, y.narx_taklif_qqs_siz, y.qqs_foiz, k.km as joydan_km, k.muddat, greatest(0, extract(epoch from (k.muddat - now()))::int) as soniya_qoldi
    from public.t2_yb_navbat_taklif k join public.t2_yb_yuk y on y.id = k.yuk_id
    where k.tashuvchi_id = tsh.id and k.holat = 'yuborildi' and k.muddat > now()) z), '[]'::jsonb));
end $$;

-- 10. Yuk egasi: navbat holati (haydovchi kimligi YO'Q — faqat nechanchi va qancha vaqt qoldi)
create or replace function public.t2_yb_p3_navbat_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_yuk_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_yb_navbat; k public.t2_yb_navbat_taklif;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  if not exists (select 1 from public.t2_yb_yuk where id = p_yuk_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'YUK_TOPILMADI'); end if;
  perform public._t2_yb_p3_navbat_sur(p_yuk_id);
  select * into n from public.t2_yb_navbat where yuk_id = p_yuk_id;
  if not found then return jsonb_build_object('ok', true, 'navbat', null); end if;
  select * into k from public.t2_yb_navbat_taklif where yuk_id = p_yuk_id and holat = 'yuborildi' limit 1;
  return jsonb_build_object('ok', true, 'navbat', jsonb_build_object('holat', n.holat, 'sabab', n.sabab, 'raund', n.raund,
    'jami', (select count(*) from public.t2_yb_navbat_taklif where yuk_id = p_yuk_id),
    'qolgan', (select count(*) from public.t2_yb_navbat_taklif where yuk_id = p_yuk_id and holat = 'kutilmoqda'),
    'joriy_tartib', case when k.id is null then null else k.tartib end,
    'soniya_qoldi', case when k.id is null then null else greatest(0, extract(epoch from (k.muddat - now()))::int) end));
end $$;

-- 11. Texnik xizmat: hamma muddati o'tgan navbat takliflari (worker/cron chaqiradi; cron bu migratsiyada qo'yilmaydi)
create or replace function public.t2_yb_p3_navbat_muddat_v1()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_n integer := 0;
begin
  for r in select distinct k.yuk_id from public.t2_yb_navbat_taklif k join public.t2_yb_navbat n on n.yuk_id = k.yuk_id and n.holat = 'faol'
           where k.holat = 'yuborildi' and k.muddat <= now() limit 500 loop
    perform public._t2_yb_p3_navbat_sur(r.yuk_id); v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'surildi', v_n);
end $$;

-- 12. Obyektni mijoz bermaydi: u buyurtma (t2_buyurtma.obyekt_id) yoki ta'minot so'rovidan (t2_erp_taminot.obyekt_id) SHU kompaniya doirasida olinadi.
--     Qaytaradi: obyekt_id (NULL — havola yo'q) yoki xato kodi.
create or replace function public._t2_yb_p3_havola_obyekt(p_kompaniya_id bigint, p_data jsonb, out obyekt_id bigint, out xato text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_bid bigint := public._t2_yb_son(p_data, 'buyurtma_id')::bigint; v_zid bigint := public._t2_yb_son(p_data, 'zayavka_id')::bigint;
begin
  if v_bid is not null then
    select b.obyekt_id into obyekt_id from public.t2_buyurtma b where b.id = v_bid and b.kompaniya_id = p_kompaniya_id;
    if not found then xato := 'BUYURTMA_SCOPE_MISMATCH'; return; end if;
  end if;
  if obyekt_id is null and v_zid is not null then
    select z.obyekt_id into obyekt_id from public.t2_erp_taminot z where z.id = v_zid and z.kompaniya_id = p_kompaniya_id;
    if not found then xato := 'ZAYAVKA_SCOPE_MISMATCH'; return; end if;
  end if;
  if obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    obyekt_id := null; xato := 'OBYEKT_SCOPE_MISMATCH';
  end if;
end $$;

-- 13. Manzil nuqtasini saqlash (bir marta). nuqta = 'obyekt' (buyurtma_id yoki zayavka_id orqali) | 'kompaniya' (shu kompaniyaning yuklash nuqtasi —
--     yetkazuvchi sifatida). Bor nuqta faqat versiya bilan o'zgartiriladi (CAS); versiyasiz qayta yozish — BOR (ustiga yozilmaydi).
create or replace function public.t2_yb_p3_manzil_saqla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; m public.t2_yb_manzil; v_oid bigint; v_xato text; v_ver integer := public._t2_yb_son(p_data, 'versiya')::integer;
  v_lat numeric := public._t2_yb_son(p_data, 'lat'); v_lng numeric := public._t2_yb_son(p_data, 'lng'); v_nom text := public._t2_yb_matn(p_data, 'nom', 200);
  v_manba text := coalesce(public._t2_yb_matn(p_data, 'manba', 20), 'xarita'); v_nuqta text := public._t2_yb_matn(p_data, 'nuqta', 20);
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'p3_manzil_saqla'); if v_t is not null then return v_t; end if;
  if v_nuqta is null or v_nuqta not in ('obyekt', 'kompaniya') then return jsonb_build_object('ok', false, 'code', 'NUQTA_NOTOGRI'); end if;
  if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'code', 'KOORDINATA_NOTOGRI'); end if;
  if v_manba not in ('xarita', 'qidiruv', 'qolda') then return jsonb_build_object('ok', false, 'code', 'MANBA_NOTOGRI'); end if;
  if v_nuqta = 'obyekt' then
    select h.obyekt_id, h.xato into v_oid, v_xato from public._t2_yb_p3_havola_obyekt(p_kompaniya_id, p_data) h;
    if v_xato is not null then return jsonb_build_object('ok', false, 'code', v_xato); end if;
    if v_oid is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  end if;
  if v_oid is null then select * into m from public.t2_yb_manzil where kompaniya_id = p_kompaniya_id and obyekt_id is null for update;
  else select * into m from public.t2_yb_manzil where obyekt_id = v_oid for update; end if;
  if m.id is null then
    insert into public.t2_yb_manzil (kompaniya_id, obyekt_id, nom, lat, lng, manba, yangilagan_id) values (p_kompaniya_id, v_oid, v_nom, round(v_lat, 6), round(v_lng, 6), v_manba, p_actor_id) returning * into m;
  elsif v_ver is null then
    return jsonb_build_object('ok', false, 'code', 'BOR', 'versiya', m.versiya);
  elsif v_ver <> m.versiya then
    return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'versiya', m.versiya);
  else
    update public.t2_yb_manzil set nom = coalesce(v_nom, nom), lat = round(v_lat, 6), lng = round(v_lng, 6), manba = v_manba, versiya = versiya + 1, yangilagan_id = p_actor_id, yangilandi = now()
    where id = m.id returning * into m;
  end if;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p3_manzil_saqla', jsonb_build_object('ok', true, 'id', m.id, 'versiya', m.versiya));
end $$;

-- 14. Buyurtma/so'rov uchun ma'lum nuqtalar: B = buyurtma shartidagi nuqta > obyekt nuqtasi; A = yetkazuvchining yuklash nuqtasi (faqat buyurtma orqali).
--     Har nuqta manbasi bilan (buyurtma | obyekt | yetkazuvchi). Topilmasa — null (taxminiy nuqta YO'Q). Obyekt mijozdan olinmaydi (12-band).
create or replace function public.t2_yb_p3_manzil_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_oid bigint; v_xato text; v_bid bigint := public._t2_yb_son(p_data, 'buyurtma_id')::bigint;
  bu public.t2_buyurtma; v_a jsonb; v_b jsonb; m public.t2_yb_manzil; v_lat numeric; v_lng numeric; v_onom text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  select h.obyekt_id, h.xato into v_oid, v_xato from public._t2_yb_p3_havola_obyekt(p_kompaniya_id, p_data) h;
  if v_xato is not null then return jsonb_build_object('ok', false, 'code', v_xato); end if;
  if v_bid is not null then
    select * into bu from public.t2_buyurtma where id = v_bid and kompaniya_id = p_kompaniya_id;
    begin v_lat := (bu.shart ->> 'lat')::numeric; v_lng := (bu.shart ->> 'lng')::numeric; exception when others then v_lat := null; v_lng := null; end;
    if v_lat between -90 and 90 and v_lng between -180 and 180 then
      v_b := jsonb_build_object('lat', v_lat, 'lng', v_lng, 'nom', left(bu.shart ->> 'manzil', 200), 'manba', 'buyurtma');
    end if;
    select * into m from public.t2_yb_manzil where kompaniya_id = bu.ijrochi_kompaniya_id and obyekt_id is null;
    if found then v_a := jsonb_build_object('lat', m.lat, 'lng', m.lng, 'nom', m.nom, 'manba', 'yetkazuvchi'); end if;
  end if;
  if v_b is null and v_oid is not null then
    select * into m from public.t2_yb_manzil where obyekt_id = v_oid;
    if found then
      select coalesce(nullif(btrim(o.manzil), ''), o.nom) into v_onom from public.t2_obyekt o where o.id = v_oid;
      v_b := jsonb_build_object('lat', m.lat, 'lng', m.lng, 'nom', coalesce(m.nom, left(v_onom, 200)), 'manba', 'obyekt', 'obyekt_id', v_oid, 'versiya', m.versiya);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'a', v_a, 'b', v_b, 'obyekt_id', v_oid);
end $$;

-- 15. Platforma sozlamasi (20270207000100 dagi so'nggi ta'rif + yangi kalitlar). Pul kalitlari ro'yxati O'ZGARMAGAN.
create or replace function public.t2_yb_p2_sozlama_saqla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_k text := public._t2_yb_matn(p_data, 'kalit', 60); v_q jsonb := p_data -> 'qiymat';
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'p2_sozlama'); if v_t is not null then return v_t; end if;
  if v_k is null or v_k not in ('stavka_tkm', 'min_tarif', 'narx_baza', 'narx_km_sinf', 'yuklash_narx', 'kutish_soat_narx', 'yaqin_radius_km', 'diapazon_foiz',
       'joy_siyrak', 'joy_min_soniya', 'joy_min_metr', 'joy_iz_max', 'joy_ttl_kun',
       'moslash_usuli', 'navbat_taklif_soniya', 'navbat_max_haydovchi', 'joy_yangi_daqiqa', 'bekor_tolov_qoida') then return jsonb_build_object('ok', false, 'code', 'KALIT_NOTOGRI'); end if;
  if not jsonb_exists(p_data, 'qiymat') then return jsonb_build_object('ok', false, 'code', 'QIYMAT_KERAK'); end if;
  if v_k = 'joy_siyrak' and jsonb_typeof(v_q) <> 'boolean' then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_k in ('joy_min_soniya', 'joy_min_metr', 'joy_iz_max', 'joy_ttl_kun') and (jsonb_typeof(v_q) <> 'number' or (p_data ->> 'qiymat')::numeric < 0) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_k = 'moslash_usuli' and (jsonb_typeof(v_q) <> 'string' or (v_q #>> '{}') not in ('hammaga', 'navbat')) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_k = 'navbat_taklif_soniya' and not (jsonb_typeof(v_q) = 'null' or (jsonb_typeof(v_q) = 'number' and (v_q #>> '{}')::numeric between 15 and 600)) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_k = 'navbat_max_haydovchi' and not (jsonb_typeof(v_q) = 'number' and (v_q #>> '{}')::numeric between 1 and 50) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_k = 'joy_yangi_daqiqa' and not (jsonb_typeof(v_q) = 'number' and (v_q #>> '{}')::numeric between 1 and 120) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_k = 'bekor_tolov_qoida' and jsonb_typeof(v_q) not in ('null', 'object') then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  update public.t2_yb_sozlama set qiymat = v_q, yangilandi = now() where kalit = v_k;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p2_sozlama', jsonb_build_object('ok', true, 'kalit', v_k));
end $$;

do $grant$ declare f text; begin
  foreach f in array array[
    'public._t2_yb_p3_joy_yangi(timestamptz)', 'public._t2_yb_p3_navbat_soniya()', 'public._t2_yb_p3_nomzodlar(public.t2_yb_yuk,integer,bigint[])',
    'public._t2_yb_p3_hammaga(public.t2_yb_yuk,bigint[],uuid)', 'public._t2_yb_p3_navbat_keyingi(bigint)', 'public._t2_yb_p3_navbat_sur(bigint)',
    'public._t2_yb_p3_navbat_qur(public.t2_yb_yuk)', 'public._t2_yb_p2_yaqin_trg()',
    'public.t2_yb_p2_qabul_v1(bigint,uuid,jsonb)', 'public.t2_yb_p1_yaqin_v1(bigint,jsonb)', 'public.t2_yb_p2_sozlama_saqla_v1(bigint,uuid,jsonb)',
    'public.t2_yb_p3_navbat_javob_v1(bigint,uuid,jsonb)', 'public.t2_yb_p3_menga_taklif_v1(bigint)', 'public.t2_yb_p3_navbat_ol_v1(bigint,bigint,bigint)',
    'public.t2_yb_p3_navbat_muddat_v1()', 'public._t2_yb_p3_havola_obyekt(bigint,jsonb)', 'public.t2_yb_p3_manzil_saqla_v1(bigint,bigint,uuid,jsonb)', 'public.t2_yb_p3_manzil_ol_v1(bigint,bigint,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;
