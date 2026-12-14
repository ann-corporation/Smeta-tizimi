-- T2-F6-BOTLAR-001 (F6 «AI ishchilar va botlar», egasi 08.12): tizim signallari BOT bo'ladi, suhbatga karta bo'lib tushadi.
-- 1-bosqich: katalog (t2_bot), foydalanuvchi sozlamasi (yoqish/jadval/Telegram), natija jurnali (t2_bot_xabar: ko'rish + qabul ulushi),
-- kunlik kesh (t2_bot_kesh) va foydalanuvchi funksiyalari (ro'yxat/natija, yoqish, qabul belgisi).
-- Qonunlar: botlar LLM chaqirmaydi va token YECHMAYDI (narx_token=0; token yechish qoidalari o'zgarmadi); hisob kuniga BIR marta fon ishida
-- (t2_bot_hisob_v1), xabar kelganda og'ir hisob YO'Q (AGENTS.md §7). Yangi odam yozuvi YO'Q: bot id lari 9e9+ ajratilgan diapazon.
-- HAJM: t2_bot 3 qator; t2_bot_sozlama <= foydalanuvchi x 3; t2_bot_xabar faqat soni > 0 bo'lganda, 45 kunda o'chadi (<= ~3k qator, ~2 MB); t2_bot_kesh <= kompaniya x 2.
-- Faqat service_role (BFF /api/ai-ishchi orqali). BEGIN/COMMIT yo'q.

create table if not exists public.t2_bot (
  kod text primary key check (kod ~ '^[a-z0-9_]{3,40}$'),
  bot_id bigint not null unique check (bot_id >= 9000000000),
  nom text not null check (length(nom) between 3 and 80),
  tavsif text not null,
  narx_token integer not null default 0 check (narx_token >= 0),
  faol boolean not null default true
);
comment on table public.t2_bot is 'F6: xizmat botlari katalogi. bot_id — suhbat Worker aktor id si (>= 9e9, haqiqiy foydalanuvchi id lari bilan to''qnashmaydi); narx_token=0 — bepul (tugmada narx shu maydondan).';

insert into public.t2_bot (kod, bot_id, nom, tavsif, narx_token) values
  ('kutilmoqda', 9000000001, 'Kutilmoqda boti', 'Har kuni: sizdan nima kutilmoqda (imzo, tasdiq, javob, yuklash) — obyekt bo‘yicha, muddati o‘tganlari ajratilgan.', 0),
  ('f2_tayyor', 9000000002, 'F-2 tayyorlik boti', 'Bajarilgan (fakt) ishlar F-2 aktiga hali kirmagan obyektlar: qaysi obyektda nechta qator akt kutmoqda.', 0),
  ('ombor', 9000000003, 'Ombor boti', 'Ombor qoldig‘i minusga tushgan pozitsiyalar (chiqim kirimdan oshgan): M-29 / prixod xatosi belgisi. Muammo bo‘lmasa jim turadi.', 0)
on conflict (kod) do nothing;

create table if not exists public.t2_bot_sozlama (
  id bigint generated always as identity primary key,
  foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id),
  bot_kod text not null references public.t2_bot(kod),
  yoqilgan boolean not null default false,
  soat smallint not null default 3 check (soat between 0 and 23),
  telegram boolean not null default false,
  oxirgi_hisob date,
  yangilandi timestamptz not null default now(),
  unique (foydalanuvchi_id, bot_kod)
);
comment on table public.t2_bot_sozlama is 'F6: foydalanuvchining bot sozlamasi. sukut O''CHIQ (opt-in). soat — UTC (Toshkent = UTC+5); oxirgi_hisob — kunlik hisob belgisi (bir kunda bir marta).';

create table if not exists public.t2_bot_xabar (
  id bigint generated always as identity primary key,
  foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id),
  kompaniya_id bigint,
  bot_kod text not null references public.t2_bot(kod),
  sana date not null,
  sarlavha text not null,
  matn text not null check (length(matn) <= 3500),
  bandlar jsonb not null default '[]'::jsonb,
  soni integer not null check (soni > 0),
  imzo text not null,
  holat text not null default 'yangi' check (holat in ('yangi', 'ochildi', 'bajarildi', 'rad')),
  suhbat_yuborildi boolean not null default false,
  tg_kerak boolean not null default false,
  tg_yuborildi boolean not null default false,
  yaratildi timestamptz not null default now(),
  holat_vaqt timestamptz,
  unique (foydalanuvchi_id, bot_kod, sana)
);
create index if not exists t2_bot_xabar_foyd_idx on public.t2_bot_xabar (foydalanuvchi_id, id desc);
create index if not exists t2_bot_xabar_yetkaz_idx on public.t2_bot_xabar (yaratildi) where not suhbat_yuborildi or (tg_kerak and not tg_yuborildi);
comment on table public.t2_bot_xabar is 'F6: bot natijasi (karta). Qabul ulushi = (ochildi+bajarildi) / jami; rad = keraksiz. 45 kunda o''chadi (t2_bot_navbat_v1).';

create table if not exists public.t2_bot_kesh (
  kompaniya_id bigint not null,
  bot_kod text not null references public.t2_bot(kod),
  sana date not null,
  payload jsonb not null,
  hisoblandi timestamptz not null default now(),
  primary key (kompaniya_id, bot_kod)
);
comment on table public.t2_bot_kesh is 'F6: kompaniya darajasidagi kunlik fakt (F-2 tayyorlik, ombor): kuniga BIR marta hisoblanadi, shu kompaniyaning hamma foydalanuvchisi shundan o''qiydi (§7).';

alter table public.t2_bot enable row level security;
alter table public.t2_bot_sozlama enable row level security;
alter table public.t2_bot_xabar enable row level security;
alter table public.t2_bot_kesh enable row level security;
revoke all on public.t2_bot, public.t2_bot_sozlama, public.t2_bot_xabar, public.t2_bot_kesh from public, anon, authenticated;

-- Bot kimga ochiq: kutilmoqda — har faol a'zo; f2_tayyor / ombor — ijro va ombor rollari (yoki platforma superadmini).
create or replace function public._t2_bot_ruxsat_v1(p_user bigint, p_bot text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_bot = 'kutilmoqda' then exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_user and a.holat = 'faol')
    when p_bot = 'f2_tayyor' then public.t2_platforma_superadmin(p_user)
      or exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_user and a.holat = 'faol' and a.rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'prorab'))
    when p_bot = 'ombor' then public.t2_platforma_superadmin(p_user)
      or exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_user and a.holat = 'faol' and a.rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'bugalter', 'pto', 'prorab', 'ombor', 'omborchi'))
    else false end
$$;

-- Ro'yxat: botlar + mening sozlamam + 30 kunlik ko'rsatkich; natija: oxirgi 30 ta karta.
create or replace function public.t2_bot_ol_v1(p_actor_id bigint, p_bolim text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_tg boolean;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select exists (select 1 from public.t2_telegram_ulanish u where u.foydalanuvchi_id = p_actor_id and u.holat = 'faol') into v_tg;
  if p_bolim = 'royxat' then
    select coalesce(jsonb_agg(jsonb_build_object(
        'kod', b.kod, 'nom', b.nom, 'tavsif', b.tavsif, 'narx_token', b.narx_token, 'bot_id', b.bot_id,
        'yoqilgan', coalesce(s.yoqilgan, false), 'soat', coalesce(s.soat, 3), 'telegram', coalesce(s.telegram, false), 'oxirgi_hisob', s.oxirgi_hisob,
        'yuborildi_30k', st.n, 'qabul_30k', st.q, 'rad_30k', st.r, 'yangi', st.y,
        'qabul_ulushi', case when st.n > 0 then round(st.q::numeric / st.n, 3) end) order by b.bot_id), '[]'::jsonb)
      into v
      from public.t2_bot b
      left join public.t2_bot_sozlama s on s.bot_kod = b.kod and s.foydalanuvchi_id = p_actor_id
      left join lateral (select count(*) as n, count(*) filter (where x.holat in ('ochildi', 'bajarildi')) as q, count(*) filter (where x.holat = 'rad') as r,
                                count(*) filter (where x.holat = 'yangi') as y
                           from public.t2_bot_xabar x where x.foydalanuvchi_id = p_actor_id and x.bot_kod = b.kod and x.yaratildi >= now() - interval '30 days') st on true
     where b.faol and public._t2_bot_ruxsat_v1(p_actor_id, b.kod);
    return jsonb_build_object('ok', true, 'bolim', 'royxat', 'telegram_ulangan', v_tg, 'royxat', v);
  elsif p_bolim = 'natija' then
    select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'bot_kod', z.bot_kod, 'bot_nom', z.bot_nom, 'sana', z.sana, 'sarlavha', z.sarlavha, 'matn', z.matn,
        'soni', z.soni, 'holat', z.holat, 'suhbatga', z.suhbat_yuborildi, 'telegramga', z.tg_yuborildi, 'yaratildi', z.yaratildi) order by z.id desc), '[]'::jsonb)
      into v
      from (select x.*, b.nom as bot_nom from public.t2_bot_xabar x join public.t2_bot b on b.kod = x.bot_kod
             where x.foydalanuvchi_id = p_actor_id order by x.id desc limit 30) z;
    return jsonb_build_object('ok', true, 'bolim', 'natija', 'royxat', v);
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_NOMALUM');
end $$;

-- Yoqish/o'chirish, soat, Telegramga ham yuborish (idempotent: operation_id).
create or replace function public.t2_bot_sozlama_v1(p_actor_id bigint, p_bot_kod text, p_yoqilgan boolean, p_soat integer, p_telegram boolean, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_res jsonb; v_soat smallint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_agent_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if not exists (select 1 from public.t2_bot b where b.kod = p_bot_kod and b.faol) then return jsonb_build_object('ok', false, 'code', 'BOT_YOQ'); end if;
  if not public._t2_bot_ruxsat_v1(p_actor_id, p_bot_kod) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if p_soat is not null and (p_soat < 0 or p_soat > 23) then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end if;
  v_soat := coalesce(p_soat, 3);
  insert into public.t2_bot_sozlama (foydalanuvchi_id, bot_kod, yoqilgan, soat, telegram)
  values (p_actor_id, p_bot_kod, coalesce(p_yoqilgan, false), v_soat, coalesce(p_telegram, false))
  on conflict (foydalanuvchi_id, bot_kod) do update
    set yoqilgan = excluded.yoqilgan, soat = excluded.soat, telegram = excluded.telegram, yangilandi = now()
    where (t2_bot_sozlama.yoqilgan, t2_bot_sozlama.soat, t2_bot_sozlama.telegram) is distinct from (excluded.yoqilgan, excluded.soat, excluded.telegram);
  v_res := jsonb_build_object('ok', true, 'bot_kod', p_bot_kod, 'yoqilgan', coalesce(p_yoqilgan, false), 'soat', v_soat, 'telegram', coalesce(p_telegram, false),
    'telegram_ulangan', exists (select 1 from public.t2_telegram_ulanish u where u.foydalanuvchi_id = p_actor_id and u.holat = 'faol'));
  insert into public.t2_agent_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bot_sozlama', v_res);
  return v_res;
end $$;

-- Qabul belgisi: faqat o'z kartasi; yangi -> ochildi|bajarildi|rad, ochildi -> bajarildi|rad (orqaga qaytmaydi).
create or replace function public.t2_bot_xabar_holat_v1(p_actor_id bigint, p_xabar_id bigint, p_holat text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_res jsonb; x public.t2_bot_xabar%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_agent_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  if p_holat is null or p_holat not in ('ochildi', 'bajarildi', 'rad') then return jsonb_build_object('ok', false, 'code', 'HOLAT_INVALID'); end if;
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into x from public.t2_bot_xabar where id = p_xabar_id and foydalanuvchi_id = p_actor_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  update public.t2_bot_xabar set holat = p_holat, holat_vaqt = now()
   where id = x.id and holat is distinct from p_holat and (holat = 'yangi' or (holat = 'ochildi' and p_holat in ('bajarildi', 'rad')));
  v_res := jsonb_build_object('ok', true, 'id', x.id, 'holat', (select holat from public.t2_bot_xabar where id = x.id));
  insert into public.t2_agent_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bot_xabar_holat', v_res);
  return v_res;
end $$;

do $grant$ declare f text; begin
  foreach f in array array['public._t2_bot_ruxsat_v1(bigint,text)', 'public.t2_bot_ol_v1(bigint,text)', 'public.t2_bot_sozlama_v1(bigint,text,boolean,integer,boolean,uuid)',
                           'public.t2_bot_xabar_holat_v1(bigint,bigint,text,uuid)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $grant$;
