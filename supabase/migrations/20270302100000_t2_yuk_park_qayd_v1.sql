-- LOGISTIKA: «Mening transportim» va reys qaydi (tashuvchi firma).
-- 1) Haydovchi kartochkasida: biriktirilgan mashina, dam belgisi, guvohnoma raqami va muddati (login-siz haydovchida ham).
-- 2) Mashina hujjatlari muddati (sug'urta, texko'rik, ruxsatnoma).
-- 3) Reys qaydi: ortilgan og'irlik/hajm va tushirish joyiga kelgan vaqt. Mavjud bron/qadam/pul mantig'i o'zgarmaydi.
-- Hamma RPC faqat service_role (shlyuz /api/yuk-tashish). Noma'lum = NULL (0 emas). Qaytarish: .rollback.sql

set local lock_timeout = '5s';

alter table public.t2_yb_haydovchi add column if not exists mashina_id bigint references public.t2_yb_mashina(id) on delete set null;
alter table public.t2_yb_haydovchi add column if not exists dam boolean not null default false;
alter table public.t2_yb_haydovchi add column if not exists guvohnoma_raqam text check (guvohnoma_raqam is null or length(btrim(guvohnoma_raqam)) between 4 and 30);
alter table public.t2_yb_haydovchi add column if not exists guvohnoma_muddat date;

create table if not exists public.t2_yb_mashina_hujjat (
  mashina_id bigint not null references public.t2_yb_mashina(id) on delete cascade,
  turi text not null check (turi in ('sugurta', 'texkoruv', 'ruxsatnoma')),
  muddat date not null,
  yangiladi_actor_id bigint references public.t2_foydalanuvchi(id),
  yangilandi timestamptz not null default now(),
  primary key (mashina_id, turi)
);

create table if not exists public.t2_yb_reys_qayd (
  bron_id bigint primary key references public.t2_yb_bron(id) on delete cascade,
  yuklangan_t numeric(10, 3) check (yuklangan_t is null or yuklangan_t > 0),
  yuklangan_m3 numeric(10, 3) check (yuklangan_m3 is null or yuklangan_m3 > 0),
  tushirishga_keldi timestamptz,
  yangiladi_actor_id bigint references public.t2_foydalanuvchi(id),
  yangilandi timestamptz not null default now()
);

alter table public.t2_yb_mashina_hujjat enable row level security;
alter table public.t2_yb_reys_qayd enable row level security;
revoke all on public.t2_yb_mashina_hujjat from public, anon, authenticated;
revoke all on public.t2_yb_reys_qayd from public, anon, authenticated;

-- Park qo'shimchasi: oz_park javobiga qo'shib o'qiladi (biriktirilgan mashina, dam, guvohnoma, baho, hujjat muddati).
create or replace function public.t2_yb_park_qayd_ol_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  return jsonb_build_object('ok', true,
    'haydovchilar', coalesce((select jsonb_agg(jsonb_build_object('haydovchi_karta_id', h.id, 'mashina_id', h.mashina_id, 'dam', h.dam,
        'guvohnoma_raqam', coalesce(hh.guvohnoma_raqam, h.guvohnoma_raqam), 'guvohnoma_muddat', h.guvohnoma_muddat,
        'reyting', b.reyting, 'reyting_soni', coalesce(b.soni, 0)) order by h.id)
      from public.t2_yb_haydovchi h
      left join public.t2_yb_haydovchi_hujjat hh on hh.foydalanuvchi_id = h.foydalanuvchi_id
      left join lateral (select round(avg(x.ball), 2) as reyting, count(*) as soni
          from public.t2_yb_baho x join public.t2_yb_bron br on br.id = x.bron_id
         where br.tashuvchi_id = tsh.id and br.haydovchi_id = h.foydalanuvchi_id and x.kimdan_turi = 'ega') b on true
      where h.tashuvchi_id = tsh.id), '[]'::jsonb),
    'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('mashina_id', d.mashina_id, 'turi', d.turi, 'muddat', d.muddat) order by d.muddat)
      from public.t2_yb_mashina_hujjat d join public.t2_yb_mashina m on m.id = d.mashina_id where m.tashuvchi_id = tsh.id), '[]'::jsonb));
end $$;

-- Haydovchi kartochkasi: faqat so'rovda BOR kalit o'zgaradi (null = tozalash).
create or replace function public.t2_yb_park_haydovchi_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; tsh public.t2_yb_tashuvchi; h public.t2_yb_haydovchi; v_m bigint := public._t2_yb_son(p_data, 'mashina_id')::bigint;
  v_raqam text := public._t2_yb_matn(p_data, 'guvohnoma_raqam', 40); v_muddat date := public._t2_yb_sana(p_data, 'guvohnoma_muddat');
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'park_haydovchi'); if v_t is not null then return v_t; end if;
  select * into h from public.t2_yb_haydovchi where id = public._t2_yb_son(p_data, 'haydovchi_karta_id')::bigint and tashuvchi_id = tsh.id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'HAYDOVCHI_FIRMANIKI_EMAS'); end if;
  if v_m is not null and not exists (select 1 from public.t2_yb_mashina where id = v_m and tashuvchi_id = tsh.id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'MASHINA_FIRMANIKI_EMAS');
  end if;
  if v_raqam is not null and length(btrim(v_raqam)) not between 4 and 30 then return jsonb_build_object('ok', false, 'code', 'GUVOHNOMA_NOTOGRI'); end if;
  -- Bitta mashina bitta haydovchida: boshqasidan olinadi.
  if v_m is not null then update public.t2_yb_haydovchi set mashina_id = null where tashuvchi_id = tsh.id and mashina_id = v_m and id <> h.id; end if;
  update public.t2_yb_haydovchi set
    mashina_id = case when p_data ? 'mashina_id' then v_m else mashina_id end,
    dam = case when p_data ? 'dam' then coalesce((p_data ->> 'dam')::boolean, false) else dam end,
    guvohnoma_raqam = case when p_data ? 'guvohnoma_raqam' then v_raqam else guvohnoma_raqam end,
    guvohnoma_muddat = case when p_data ? 'guvohnoma_muddat' then v_muddat else guvohnoma_muddat end
  where id = h.id;
  -- Akkauntga bog'langan haydovchida raqam TTN oladigan mavjud hujjat jadvaliga ham yoziladi.
  if h.foydalanuvchi_id is not null and v_raqam is not null then
    insert into public.t2_yb_haydovchi_hujjat (foydalanuvchi_id, guvohnoma_raqam, yangiladi_actor_id) values (h.foydalanuvchi_id, v_raqam, p_actor_id)
    on conflict (foydalanuvchi_id) do update set guvohnoma_raqam = excluded.guvohnoma_raqam, yangiladi_actor_id = excluded.yangiladi_actor_id, yangilandi = now();
  end if;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'park_haydovchi', jsonb_build_object('ok', true, 'haydovchi_karta_id', h.id));
end $$;

-- Mashina hujjati muddati. muddat = null — olib tashlash.
create or replace function public.t2_yb_park_mashina_hujjat_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; tsh public.t2_yb_tashuvchi; v_m bigint := public._t2_yb_son(p_data, 'mashina_id')::bigint;
  v_turi text := public._t2_yb_matn(p_data, 'turi', 20); v_muddat date := public._t2_yb_sana(p_data, 'muddat');
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'park_mashina_hujjat'); if v_t is not null then return v_t; end if;
  if v_turi is null or v_turi not in ('sugurta', 'texkoruv', 'ruxsatnoma') then return jsonb_build_object('ok', false, 'code', 'HUJJAT_TURI_NOTOGRI'); end if;
  if not exists (select 1 from public.t2_yb_mashina where id = v_m and tashuvchi_id = tsh.id) then return jsonb_build_object('ok', false, 'code', 'MASHINA_FIRMANIKI_EMAS'); end if;
  if v_muddat is null then
    delete from public.t2_yb_mashina_hujjat where mashina_id = v_m and turi = v_turi;
  else
    insert into public.t2_yb_mashina_hujjat (mashina_id, turi, muddat, yangiladi_actor_id) values (v_m, v_turi, v_muddat, p_actor_id)
    on conflict (mashina_id, turi) do update set muddat = excluded.muddat, yangiladi_actor_id = excluded.yangiladi_actor_id, yangilandi = now();
  end if;
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'park_mashina_hujjat', jsonb_build_object('ok', true, 'mashina_id', v_m, 'turi', v_turi));
end $$;

-- Reys qaydi: haydovchi yoki tashuvchi tomoni yozadi. Og'irlik yo'lga chiqquncha, «tushirishga keldim» faqat yo'lda.
create or replace function public.t2_yb_reys_qayd_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; b public.t2_yb_bron; v_rol text; v_qadam text; v_kg numeric := public._t2_yb_son(p_data, 'yuklangan_t');
  v_m3 numeric := public._t2_yb_son(p_data, 'yuklangan_m3'); v_keldi boolean := coalesce((p_data ->> 'tushirishga_keldi')::boolean, false);
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'reys_qayd'); if v_t is not null then return v_t; end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_rol := public._t2_yb_reys_rol_v1(b, p_actor_id);
  if not (coalesce(v_rol, '') = 'tashuvchi' or b.haydovchi_id is not distinct from p_actor_id) then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'REYS_FAOL_EMAS'); end if;
  v_qadam := b.qadam;
  if (v_kg is not null and v_kg <= 0) or (v_m3 is not null and v_m3 <= 0) or (v_kg is null and v_m3 is null and not v_keldi) then
    return jsonb_build_object('ok', false, 'code', 'MIQDOR_NOTOGRI');
  end if;
  if (v_kg is not null or v_m3 is not null) and v_qadam not in ('bron', 'keldi', 'yuklandi') then return jsonb_build_object('ok', false, 'code', 'QADAM_TARTIB'); end if;
  if v_keldi and v_qadam <> 'yolda' then return jsonb_build_object('ok', false, 'code', 'QADAM_TARTIB'); end if;
  insert into public.t2_yb_reys_qayd (bron_id, yuklangan_t, yuklangan_m3, tushirishga_keldi, yangiladi_actor_id)
  values (b.id, v_kg, v_m3, case when v_keldi then now() end, p_actor_id)
  on conflict (bron_id) do update set
    yuklangan_t = coalesce(excluded.yuklangan_t, t2_yb_reys_qayd.yuklangan_t),
    yuklangan_m3 = coalesce(excluded.yuklangan_m3, t2_yb_reys_qayd.yuklangan_m3),
    tushirishga_keldi = coalesce(t2_yb_reys_qayd.tushirishga_keldi, excluded.tushirishga_keldi),
    yangiladi_actor_id = excluded.yangiladi_actor_id, yangilandi = now();
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'reys_qayd', jsonb_build_object('ok', true, 'bron_id', b.id));
end $$;

-- Reys qaydini o'qish: reys ishtirokchisi (tashuvchi, haydovchi, yuk egasi).
create or replace function public.t2_yb_reys_qayd_ol_v1(p_actor_id bigint, p_bron_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; q public.t2_yb_reys_qayd;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into b from public.t2_yb_bron where id = p_bron_id;
  if not found or public._t2_yb_reys_rol_v1(b, p_actor_id) is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  select * into q from public.t2_yb_reys_qayd where bron_id = b.id;
  return jsonb_build_object('ok', true, 'bron_id', b.id, 'yuklangan_t', q.yuklangan_t, 'yuklangan_m3', q.yuklangan_m3, 'tushirishga_keldi', q.tushirishga_keldi);
end $$;

do $g$ declare f text; begin
  foreach f in array array['t2_yb_park_qayd_ol_v1(bigint,jsonb)', 't2_yb_park_haydovchi_v1(bigint,uuid,jsonb)',
    't2_yb_park_mashina_hujjat_v1(bigint,uuid,jsonb)', 't2_yb_reys_qayd_v1(bigint,uuid,jsonb)', 't2_yb_reys_qayd_ol_v1(bigint,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
