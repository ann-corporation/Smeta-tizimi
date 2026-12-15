-- T2-BITIM-KAFOLAT-TOPSHIRISH-V1: bank kafolati + sug'urta polisi reestri va UK (boshqaruv kompaniyasi) ga topshirish + nuqson (defekt) ro'yxati.
-- QO'LLANMAYDI (egasi tasdiqlaydi). Backfill YO'Q. Pul harakati YO'Q, pul arifmetikasi YO'Q: summa kiritilgani holda saqlanadi va uzatiladi.
--
-- QISM A  Bank kafolati (avans / bajarish / kafolat muddati) va sug'urta polisi (CMR / qurilish xavfi / javobgarlik): t2_bitim_kafolat.
--         Maydonlar: bank yoki sug'urtalovchi, summa (kafolat summasi / sug'urta summasi), shartnoma bog'i, obyekt, amal muddati, holat.
--         Muddat eslatmasi: t2_bitim_eslatma_v1 (kunlik pg_cron) -> MAVJUD t2_outbox -> t2_outbox_ishlov_v1 -> t2_bildirishnoma (yangi kanal yo'q).
-- QISM B  UK ga topshirish: yangi BITIM TURI 'uk_topshirish' (katalog qatori; mavjud bitim + taklif/havola eshigi qayta ishlatiladi, yangi taklif
--         mexanizmi YO'Q). Topshiruvchi (quruvchi) = bitim egasi ('buyurtmachi' o'rni), UK = 'ijrochi' o'rni (havola bilan chaqiriladi),
--         buyurtmachi vakili = 'nazoratchi' o'rni. t2_bitim_topshirish = dalolatnoma (+ chek-list t2_bitim_topshirish_band: kalit, hujjat, hisoblagich).
-- QISM C  Nuqson ro'yxati t2_bitim_nuqson: muddat, mas'ul tomon, holat; kafolat davrida UK ham, buyurtmachi tomoni ham yozadi.
--         KO'RINISH: faqat shu bitimning faol tomoni (_t2_bitim_korish_v1) yoki taklif havolasi mehmoni (t2_bitim_mehmon sessiyasi) — boshqa bitim/tomon yozuvi ko'rinmaydi.
--
-- HAJM [T, o'lchanmagan]: ~1500 kafolat/yil x ~500 B; topshirish ~ obyekt boshiga 1 + ~12 band + nuqsonlar (~400 B) — yiliga bir necha MB dan kam.
-- Faqat service_role (shlyuz /api/bitim, /api/bitim-eshik). Migratsiyada begin/commit yo'q.
set local statement_timeout = '120s';

-- ───────────── 0. Bitim turi katalogi: bitta qator (kod emas) ─────────────
insert into public.t2_bitim_turi (kalit, nom, nom_ru, buyurtmachi_rol, ijrochi_rol, bosqichlar, asboblar, manba_jadvallar, hayot_bosqichlari, tartib)
values ('uk_topshirish', 'UK ga topshirish', 'Передача управляющей компании', 'topshiruvchi', 'uk',
  '{"kelishuv":"Dalolatnoma qoralamasi","ijro":"Chek-list: kalit, hujjat, hisoblagich","topshirish":"UK qabuli","tolov":"Nuqsonlar (kafolat davri)"}',
  '{}'::jsonb, array['t2_bitim_topshirish'], array['qabul', 'ekspluatatsiya'], 50)
on conflict (kalit) do nothing;

-- ───────────── 1. Kafolat va sug'urta reestri ─────────────
create table if not exists public.t2_bitim_kafolat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  turi text not null check (turi in ('avans', 'bajarish', 'kafolat_muddati', 'cmr', 'qurilish_xavfi', 'javobgarlik')),
  emitent_nom text not null check (length(btrim(emitent_nom)) between 2 and 200),
  raqam text not null check (length(btrim(raqam)) between 1 and 80),
  summa numeric(20, 2) check (summa is null or summa >= 0),
  shartnoma_id bigint references public.t2_shartnoma(id),
  obyekt_id bigint references public.t2_obyekt(id),
  predmet text check (predmet is null or length(predmet) <= 200),
  muddat_boshi date,
  muddat_tugash date not null,
  holat text not null default 'faol' check (holat in ('faol', 'yopilgan', 'bekor')),
  izoh text check (izoh is null or length(izoh) <= 1000),
  versiya integer not null default 1,
  operation_id uuid not null,
  yaratdi_actor_id bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (kompaniya_id, operation_id),
  check (shartnoma_id is not null or obyekt_id is not null),
  check (turi not in ('cmr', 'qurilish_xavfi', 'javobgarlik') or obyekt_id is not null or predmet is not null),
  check (muddat_boshi is null or muddat_tugash >= muddat_boshi)
);
create index if not exists t2_bitim_kafolat_muddat_idx on public.t2_bitim_kafolat (kompaniya_id, muddat_tugash) where holat = 'faol';
create index if not exists t2_bitim_kafolat_obyekt_idx on public.t2_bitim_kafolat (obyekt_id) where obyekt_id is not null;
create index if not exists t2_bitim_kafolat_shartnoma_idx on public.t2_bitim_kafolat (shartnoma_id) where shartnoma_id is not null;
alter table public.t2_bitim_kafolat enable row level security;
revoke all on public.t2_bitim_kafolat from public, anon, authenticated;

-- Hosila (saqlanmaydi): bekor | yopilgan | tugagan | yaqin (<=30 kun) | amal.
create or replace function public._t2_bitim_kafolat_holat_v1(p_muddat date, p_holat text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when p_holat in ('bekor', 'yopilgan') then p_holat
              when p_muddat < current_date then 'tugagan'
              when p_muddat <= current_date + 30 then 'yaqin'
              else 'amal' end $$;

-- Yozish: p_id NULL = yangi, aks holda yangilash / yopish / bekor (versiya CAS). Ruxsat: financial.write; egalik va obyekt doirasi baza ichida.
create or replace function public.t2_bitim_kafolat_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_id bigint, p_turi text, p_emitent_nom text, p_raqam text, p_summa numeric,
  p_shartnoma_id bigint, p_obyekt_id bigint, p_predmet text, p_muddat_boshi date, p_muddat_tugash date, p_izoh text,
  p_kutilgan_versiya integer default null, p_holat text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old public.t2_bitim_kafolat; v_row public.t2_bitim_kafolat; v_predmet text := nullif(btrim(coalesce(p_predmet, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into v_old from public.t2_bitim_kafolat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'id', v_old.id, 'versiya', v_old.versiya); end if;
  if p_summa is not null and p_summa < 0 then return jsonb_build_object('ok', false, 'code', 'SUMMA_NOTOGRI'); end if;
  if p_holat is not null and p_holat not in ('faol', 'yopilgan', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if p_id is null then
    if p_turi is null or p_turi not in ('avans', 'bajarish', 'kafolat_muddati', 'cmr', 'qurilish_xavfi', 'javobgarlik') then return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
    if p_emitent_nom is null or length(btrim(p_emitent_nom)) not between 2 and 200 then return jsonb_build_object('ok', false, 'code', 'EMITENT_KERAK'); end if;
    if p_raqam is null or length(btrim(p_raqam)) not between 1 and 80 then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK'); end if;
    if p_muddat_tugash is null or (p_muddat_boshi is not null and p_muddat_tugash < p_muddat_boshi) then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
    if p_shartnoma_id is null and p_obyekt_id is null then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOKI_OBYEKT_KERAK'); end if;
    if p_turi in ('cmr', 'qurilish_xavfi', 'javobgarlik') and p_obyekt_id is null and v_predmet is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
    if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_BEGONA');
    end if;
    if p_obyekt_id is not null then
      if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
      if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
    end if;
    insert into public.t2_bitim_kafolat (kompaniya_id, turi, emitent_nom, raqam, summa, shartnoma_id, obyekt_id, predmet, muddat_boshi, muddat_tugash, izoh, operation_id, yaratdi_actor_id)
    values (p_kompaniya_id, p_turi, btrim(p_emitent_nom), btrim(p_raqam), p_summa, p_shartnoma_id, p_obyekt_id, left(v_predmet, 200), p_muddat_boshi, p_muddat_tugash,
            left(nullif(btrim(coalesce(p_izoh, '')), ''), 1000), p_operation_id, p_actor_id)
    returning * into v_row;
    return jsonb_build_object('ok', true, 'id', v_row.id, 'versiya', v_row.versiya);
  end if;
  select * into v_old from public.t2_bitim_kafolat where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v_old.obyekt_id is not null and not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_old.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_kutilgan_versiya is not null and p_kutilgan_versiya <> v_old.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKIRGAN', 'versiya', v_old.versiya); end if;
  if p_muddat_tugash is not null and p_muddat_tugash < coalesce(p_muddat_boshi, v_old.muddat_boshi, p_muddat_tugash) then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  update public.t2_bitim_kafolat k set
      raqam = coalesce(nullif(btrim(p_raqam), ''), k.raqam),
      emitent_nom = coalesce(nullif(btrim(p_emitent_nom), ''), k.emitent_nom),
      summa = coalesce(p_summa, k.summa),
      muddat_boshi = coalesce(p_muddat_boshi, k.muddat_boshi),
      muddat_tugash = coalesce(p_muddat_tugash, k.muddat_tugash),
      izoh = coalesce(left(nullif(btrim(coalesce(p_izoh, '')), ''), 1000), k.izoh),
      holat = coalesce(p_holat, k.holat),
      versiya = k.versiya + 1, yangilandi = now()
   where k.id = p_id
     and (coalesce(nullif(btrim(p_raqam), ''), k.raqam), coalesce(nullif(btrim(p_emitent_nom), ''), k.emitent_nom), coalesce(p_summa, k.summa),
          coalesce(p_muddat_boshi, k.muddat_boshi), coalesce(p_muddat_tugash, k.muddat_tugash), coalesce(left(nullif(btrim(coalesce(p_izoh, '')), ''), 1000), k.izoh), coalesce(p_holat, k.holat))
         is distinct from (k.raqam, k.emitent_nom, k.summa, k.muddat_boshi, k.muddat_tugash, k.izoh, k.holat)
   returning * into v_row;
  if not found then return jsonb_build_object('ok', true, 'id', p_id, 'versiya', v_old.versiya, 'o_zgarmadi', true); end if;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'versiya', v_row.versiya);
end $$;

-- Ro'yxat: company.read + obyekt doirasi. p_sinf: 'kafolat' | 'sugurta' | NULL (hammasi).
create or replace function public.t2_bitim_kafolat_royxat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_shartnoma_id bigint default null, p_sinf text default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select coalesce(jsonb_agg(x order by x.muddat_tugash, x.id), '[]'::jsonb) into v from (
    select k.id, k.turi, case when k.turi in ('avans', 'bajarish', 'kafolat_muddati') then 'kafolat' else 'sugurta' end as sinf,
           k.emitent_nom, k.raqam, k.summa, k.shartnoma_id, s.raqam as shartnoma_raqam, k.obyekt_id, o.nom as obyekt_nom, k.predmet,
           k.muddat_boshi, k.muddat_tugash, k.holat, k.izoh, k.versiya,
           public._t2_bitim_kafolat_holat_v1(k.muddat_tugash, k.holat) as holat_hosila, (k.muddat_tugash - current_date) as qolgan_kun
      from public.t2_bitim_kafolat k
      left join public.t2_obyekt o on o.id = k.obyekt_id
      left join public.t2_shartnoma s on s.id = k.shartnoma_id
     where k.kompaniya_id = p_kompaniya_id
       and (p_obyekt_id is null or k.obyekt_id = p_obyekt_id)
       and (p_shartnoma_id is null or k.shartnoma_id = p_shartnoma_id)
       and (p_sinf is null or (p_sinf = 'kafolat') = (k.turi in ('avans', 'bajarish', 'kafolat_muddati')))
       and (k.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, k.obyekt_id))
     order by k.muddat_tugash, k.id
     limit least(greatest(coalesce(p_limit, 100), 1), 200)) x;
  return jsonb_build_object('ok', true, 'kafolatlar', v);
end $$;

-- ───────────── 2. UK ga topshirish: dalolatnoma + chek-list ─────────────
create table if not exists public.t2_bitim_topshirish (
  id bigint generated always as identity primary key,
  bitim_id bigint not null unique references public.t2_bitim(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint references public.t2_obyekt(id),
  sana date not null default current_date,
  kafolat_oy integer not null default 24 check (kafolat_oy between 0 and 120),
  kafolat_tugash date,
  holat text not null default 'qoralama' check (holat in ('qoralama', 'yuborildi', 'qabul', 'rad')),
  izoh text check (izoh is null or length(izoh) <= 1000),
  qaror_izoh text check (qaror_izoh is null or length(qaror_izoh) <= 1000),
  qaror_nom text check (qaror_nom is null or length(qaror_nom) <= 200),
  qaror_usul text check (qaror_usul is null or qaror_usul in ('hisob', 'havola')),   -- 'havola' = hisobsiz mehmon (TASDIQLANMAGAN, yuridik imzo emas)
  qaror_vaqti timestamptz,
  versiya integer not null default 1,
  operation_id uuid not null,
  yaratdi_actor_id bigint references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (kompaniya_id, operation_id)
);
alter table public.t2_bitim_topshirish enable row level security;
revoke all on public.t2_bitim_topshirish from public, anon, authenticated;

create table if not exists public.t2_bitim_topshirish_band (
  id bigint generated always as identity primary key,
  topshirish_id bigint not null references public.t2_bitim_topshirish(id) on delete cascade,
  guruh text not null check (guruh in ('kalit', 'hujjat', 'hisoblagich')),
  nom text not null check (length(btrim(nom)) between 1 and 120),
  qiymat text check (qiymat is null or length(qiymat) <= 120),      -- kalit soni / hisoblagich ko'rsatkichi (matn: birlik bilan)
  izoh text check (izoh is null or length(izoh) <= 500),
  holat text not null default 'kutilmoqda' check (holat in ('kutilmoqda', 'topshirildi', 'yoq')),
  tartib integer not null default 0,
  operation_id uuid,
  yangilandi timestamptz not null default now()
);
create index if not exists t2_bitim_topshirish_band_idx on public.t2_bitim_topshirish_band (topshirish_id, tartib, id);
create unique index if not exists t2_bitim_topshirish_band_op_uidx on public.t2_bitim_topshirish_band (topshirish_id, operation_id) where operation_id is not null;
alter table public.t2_bitim_topshirish_band enable row level security;
revoke all on public.t2_bitim_topshirish_band from public, anon, authenticated;

-- ───────────── 3. Nuqson ro'yxati ─────────────
create table if not exists public.t2_bitim_nuqson (
  id bigint generated always as identity primary key,
  topshirish_id bigint not null references public.t2_bitim_topshirish(id) on delete cascade,
  bitim_id bigint not null references public.t2_bitim(id) on delete cascade,
  sarlavha text not null check (length(btrim(sarlavha)) between 3 and 200),
  tavsif text check (tavsif is null or length(tavsif) <= 2000),
  joy text check (joy is null or length(joy) <= 200),
  muddat date not null,
  masul_tomon text not null default 'buyurtmachi' check (masul_tomon in ('buyurtmachi', 'ijrochi', 'nazoratchi')),   -- buyurtmachi = topshiruvchi (quruvchi), ijrochi = UK, nazoratchi = buyurtmachi vakili
  masul_nom text check (masul_nom is null or length(masul_nom) <= 120),
  bildirgan_tomon text not null check (bildirgan_tomon in ('buyurtmachi', 'ijrochi', 'nazoratchi')),
  bildirgan_nom text not null,
  bildirgan_actor_id bigint references public.t2_foydalanuvchi(id),
  bildirgan_mehmon_id bigint references public.t2_bitim_mehmon(id) on delete set null,
  holat text not null default 'ochiq' check (holat in ('ochiq', 'jarayonda', 'bartaraf', 'tasdiqlandi', 'bekor')),
  izoh text check (izoh is null or length(izoh) <= 1000),
  versiya integer not null default 1,
  operation_id uuid not null,
  oxirgi_op uuid,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (bitim_id, operation_id)
);
create index if not exists t2_bitim_nuqson_bitim_idx on public.t2_bitim_nuqson (bitim_id, id desc);
create index if not exists t2_bitim_nuqson_ochiq_idx on public.t2_bitim_nuqson (muddat) where holat in ('ochiq', 'jarayonda');
alter table public.t2_bitim_nuqson enable row level security;
revoke all on public.t2_bitim_nuqson from public, anon, authenticated;

-- ───────────── 4. Ichki yordamchilar ─────────────
-- Tomon ruxsati: amal qiluvchi tomon kerakli tomon bilan bir xil; yoki kerakli tomon «nazoratchi» (buyurtmachi vakili) bo'lib, bitimda uning faol vakili yo'q
-- bo'lsa — topshiruvchi ('buyurtmachi' o'rni) uning nomidan harakat qiladi (buyurtmachi tizimda yo'q bo'lganda ham nuqson yuritiladi).
create or replace function public._t2_bitim_topshirish_taraf_ok_v1(p_bitim_id bigint, p_taraf text, p_kerak text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_taraf = p_kerak
      or (p_kerak = 'nazoratchi' and p_taraf = 'buyurtmachi'
          and not exists (select 1 from public.t2_bitim_tomon t where t.bitim_id = p_bitim_id and t.rol = 'nazoratchi' and t.holat = 'faol')
          and not exists (select 1 from public.t2_bitim_mehmon m join public.t2_bitim_tomon t on t.id = m.tomon_id
                           where m.bitim_id = p_bitim_id and m.holat = 'faol' and t.rol = 'nazoratchi')) $$;

-- Bitim tomonlari kompaniyalari (eslatma/xabar qabul qiluvchilari): egasi + faol tomonlar. Mehmonlar (hisobsiz) kirmaydi.
create or replace function public._t2_bitim_topshirish_kompaniyalar_v1(p_bitim_id bigint) returns bigint[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct x.k), '{}'::bigint[]) from (
    select b.egasi_kompaniya_id as k from public.t2_bitim b where b.id = p_bitim_id
    union select t.kompaniya_id from public.t2_bitim_tomon t where t.bitim_id = p_bitim_id and t.holat = 'faol' and t.kompaniya_id is not null) x $$;

create or replace function public._t2_bitim_nuqson_json_v1(n public.t2_bitim_nuqson) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('id', n.id, 'sarlavha', n.sarlavha, 'tavsif', n.tavsif, 'joy', n.joy, 'muddat', n.muddat,
    'masul_tomon', n.masul_tomon, 'masul_nom', n.masul_nom, 'bildirgan_tomon', n.bildirgan_tomon, 'bildirgan_nom', n.bildirgan_nom,
    'holat', n.holat, 'izoh', n.izoh, 'versiya', n.versiya, 'yaratildi', n.yaratildi, 'yangilandi', n.yangilandi,
    'kechikkan', n.holat in ('ochiq', 'jarayonda') and n.muddat < current_date) $$;

-- Dalolatnoma to'liq ko'rinishi (bitim bo'yicha). Faqat shu bitim; boshqa tomonlar kompaniya idlari yo'q.
create or replace function public._t2_bitim_topshirish_json_v1(p_bitim_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_bitim_topshirish; v_bandlar jsonb; v_nuqson jsonb; v_tomon jsonb; v_ob text;
begin
  select * into a from public.t2_bitim_topshirish where bitim_id = p_bitim_id;
  if not found then return null; end if;
  select o.nom into v_ob from public.t2_obyekt o where o.id = a.obyekt_id;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'guruh', x.guruh, 'nom', x.nom, 'qiymat', x.qiymat, 'izoh', x.izoh, 'holat', x.holat) order by x.tartib, x.id), '[]'::jsonb)
    into v_bandlar from public.t2_bitim_topshirish_band x where x.topshirish_id = a.id;
  select coalesce(jsonb_agg(public._t2_bitim_nuqson_json_v1(n) order by n.id desc), '[]'::jsonb)
    into v_nuqson from public.t2_bitim_nuqson n
   where n.id in (select i.id from public.t2_bitim_nuqson i where i.bitim_id = p_bitim_id order by i.id desc limit 300);
  select coalesce(jsonb_agg(jsonb_build_object('rol', t.rol, 'nom', public._t2_bitim_tomon_nom_v1(t.id), 'holat', t.holat) order by t.id), '[]'::jsonb)
    into v_tomon from public.t2_bitim_tomon t where t.bitim_id = p_bitim_id;
  return jsonb_build_object('id', a.id, 'bitim_id', a.bitim_id, 'obyekt_id', a.obyekt_id, 'obyekt_nom', v_ob, 'sana', a.sana, 'kafolat_oy', a.kafolat_oy,
    'kafolat_tugash', a.kafolat_tugash, 'holat', a.holat, 'izoh', a.izoh, 'qaror_izoh', a.qaror_izoh, 'qaror_nom', a.qaror_nom, 'qaror_usul', a.qaror_usul,
    'qaror_vaqti', a.qaror_vaqti, 'versiya', a.versiya,
    'kafolat_davomida', a.holat = 'qabul' and (a.kafolat_tugash is null or current_date <= a.kafolat_tugash),
    'bandlar', v_bandlar, 'nuqsonlar', v_nuqson, 'tomonlar', v_tomon);
end $$;

-- Chek-list: standart bandlar (kalit, hujjat, hisoblagich).
create or replace function public._t2_bitim_topshirish_standart_band_v1(p_topshirish_id bigint) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.t2_bitim_topshirish_band (topshirish_id, guruh, nom, tartib)
  select p_topshirish_id, v.g, v.n, v.t from (values
    ('kalit', 'Xonadon / xona kalitlari', 10), ('kalit', 'Kirish eshiklari va podyezd kalitlari', 20), ('kalit', 'Texnik xonalar kalitlari', 30),
    ('hujjat', 'Ijro hujjatlari (AOSR, ijro sxemalari)', 110), ('hujjat', 'Obyekt pasporti va kafolat hujjatlari', 120),
    ('hujjat', 'Uskunalar pasportlari va foydalanish yoʻriqnomalari', 130), ('hujjat', 'Ekspluatatsiyaga qabul dalolatnomasi', 140),
    ('hisoblagich', 'Elektr hisoblagichi (koʻrsatkich)', 210), ('hisoblagich', 'Suv hisoblagichi (koʻrsatkich)', 220),
    ('hisoblagich', 'Gaz hisoblagichi (koʻrsatkich)', 230), ('hisoblagich', 'Issiqlik hisoblagichi (koʻrsatkich)', 240)) v(g, n, t) $$;

-- Dalolatnoma bo'yicha xabar (mavjud outbox): topshirish.holat / nuqson.yangi / nuqson.holat — bitim tomonlari kompaniyalariga.
create or replace function public._t2_bitim_topshirish_xabar_v1(p_bitim_id bigint, p_mavzu text, p_entity text, p_entity_id bigint, p_payload jsonb, p_actor_id bigint, p_op uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim; a public.t2_bitim_topshirish;
begin
  select * into b from public.t2_bitim where id = p_bitim_id;
  if not found then return; end if;
  select * into a from public.t2_bitim_topshirish where bitim_id = p_bitim_id;
  perform public.t2_outbox_yoz(b.egasi_kompaniya_id, p_mavzu, p_entity, p_entity_id, coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('bitim_id', p_bitim_id),
    p_actor_id, p_op, a.obyekt_id, null, public._t2_bitim_topshirish_kompaniyalar_v1(p_bitim_id), '{}'::bigint[]);
end $$;

-- Band: yangi qo'shish (p_band_id NULL) yoki holat/qiymat/izoh yangilash. Tomon: topshiruvchi yoki UK; dalolatnoma qabul qilingach yopiq.
create or replace function public._t2_bitim_topshirish_band_ichki_v1(p_bitim_id bigint, p_taraf text, p_band_id bigint, p_guruh text, p_nom text, p_holat text,
  p_qiymat text, p_izoh text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_bitim_topshirish; x public.t2_bitim_topshirish_band; v_id bigint;
begin
  select * into a from public.t2_bitim_topshirish where bitim_id = p_bitim_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'DALOLATNOMA_YOQ'); end if;
  if p_taraf not in ('buyurtmachi', 'ijrochi') then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if a.holat = 'qabul' then return jsonb_build_object('ok', false, 'code', 'YOPIQ'); end if;
  if p_holat is not null and p_holat not in ('kutilmoqda', 'topshirildi', 'yoq') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if p_band_id is null then
    if p_taraf <> 'buyurtmachi' then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
    if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
    if p_guruh is null or p_guruh not in ('kalit', 'hujjat', 'hisoblagich') then return jsonb_build_object('ok', false, 'code', 'GURUH_NOTOGRI'); end if;
    if p_nom is null or length(btrim(p_nom)) not between 1 and 120 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK'); end if;
    if (select count(*) from public.t2_bitim_topshirish_band where topshirish_id = a.id) >= 60 then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
    select id into v_id from public.t2_bitim_topshirish_band where topshirish_id = a.id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'takror', true, 'band_id', v_id); end if;
    insert into public.t2_bitim_topshirish_band (topshirish_id, guruh, nom, qiymat, izoh, holat, tartib, operation_id)
    values (a.id, p_guruh, btrim(p_nom), left(nullif(btrim(coalesce(p_qiymat, '')), ''), 120), left(nullif(btrim(coalesce(p_izoh, '')), ''), 500), coalesce(p_holat, 'kutilmoqda'),
            (select coalesce(max(tartib), 0) + 10 from public.t2_bitim_topshirish_band where topshirish_id = a.id and guruh = p_guruh), p_operation_id)
    returning id into v_id;
    return jsonb_build_object('ok', true, 'band_id', v_id);
  end if;
  select * into x from public.t2_bitim_topshirish_band where id = p_band_id and topshirish_id = a.id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  update public.t2_bitim_topshirish_band set holat = coalesce(p_holat, holat),
         qiymat = case when p_qiymat is null then qiymat else left(nullif(btrim(p_qiymat), ''), 120) end,
         izoh = case when p_izoh is null then izoh else left(nullif(btrim(p_izoh), ''), 500) end, yangilandi = now()
   where id = x.id;
  return jsonb_build_object('ok', true, 'band_id', x.id);
end $$;

-- Dalolatnoma holat o'tishi: topshiruvchi: qoralama|rad -> yuborildi; UK: yuborildi -> qabul|rad. Qabulda kafolat muddati hisoblanadi (kafolat_oy oy).
create or replace function public._t2_bitim_topshirish_otish_ichki_v1(p_bitim_id bigint, p_taraf text, p_nom text, p_usul text, p_actor_id bigint, p_holat text,
  p_izoh text, p_kutilgan_versiya integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_bitim_topshirish; v_yangi integer; v_op uuid := p_operation_id;
begin
  select * into a from public.t2_bitim_topshirish where bitim_id = p_bitim_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'DALOLATNOMA_YOQ'); end if;
  if p_holat is null or p_holat not in ('yuborildi', 'qabul', 'rad') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if p_kutilgan_versiya is not null and p_kutilgan_versiya <> a.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKIRGAN', 'versiya', a.versiya); end if;
  if a.holat = p_holat then return jsonb_build_object('ok', true, 'takror', true, 'versiya', a.versiya); end if;
  if p_holat = 'yuborildi' then
    if p_taraf <> 'buyurtmachi' or a.holat not in ('qoralama', 'rad') then return jsonb_build_object('ok', false, 'code', case when p_taraf <> 'buyurtmachi' then 'RUXSAT_YOQ' else 'OTISH_NOTOGRI' end); end if;
    if not exists (select 1 from public.t2_bitim_topshirish_band where topshirish_id = a.id) then return jsonb_build_object('ok', false, 'code', 'CHEK_LIST_BOSH'); end if;
    update public.t2_bitim_topshirish set holat = 'yuborildi', izoh = coalesce(left(nullif(btrim(coalesce(p_izoh, '')), ''), 1000), izoh), qaror_izoh = null, qaror_nom = null,
           qaror_usul = null, qaror_vaqti = null, versiya = versiya + 1, yangilandi = now() where id = a.id;
  else
    if p_taraf <> 'ijrochi' then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
    if a.holat <> 'yuborildi' then return jsonb_build_object('ok', false, 'code', 'OTISH_NOTOGRI'); end if;
    if p_holat = 'rad' and nullif(btrim(coalesce(p_izoh, '')), '') is null then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK'); end if;
    update public.t2_bitim_topshirish set holat = p_holat, qaror_izoh = left(nullif(btrim(coalesce(p_izoh, '')), ''), 1000), qaror_nom = left(p_nom, 200),
           qaror_usul = p_usul, qaror_vaqti = now(),
           kafolat_tugash = case when p_holat = 'qabul' then (current_date + make_interval(months => a.kafolat_oy))::date else kafolat_tugash end,
           versiya = versiya + 1, yangilandi = now() where id = a.id;
  end if;
  select versiya into v_yangi from public.t2_bitim_topshirish where id = a.id;
  perform public._t2_bitim_topshirish_xabar_v1(p_bitim_id, 'topshirish.holat', 't2_bitim_topshirish', a.id,
    jsonb_build_object('topshirish_id', a.id, 'holat', p_holat), p_actor_id, coalesce(v_op, md5('top:' || a.id || ':' || p_holat || ':' || v_yangi)::uuid));
  return jsonb_build_object('ok', true, 'versiya', v_yangi, 'holat', p_holat);
end $$;

-- Nuqson yozish. Faqat QABUL qilingan dalolatnoma va kafolat davri ichida; har tomon (topshiruvchi, UK, buyurtmachi vakili) yoza oladi.
-- p_kim = 'nazoratchi' faqat topshiruvchi uchun va bitimda faol buyurtmachi vakili yo'q bo'lganda: «buyurtmachi bildirdi» (nomidan yozilgan).
create or replace function public._t2_bitim_nuqson_yoz_ichki_v1(p_bitim_id bigint, p_taraf text, p_nom text, p_actor_id bigint, p_mehmon_id bigint, p_kim text,
  p_sarlavha text, p_tavsif text, p_joy text, p_muddat date, p_masul_tomon text, p_masul_nom text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_bitim_topshirish; n public.t2_bitim_nuqson; v_taraf text := coalesce(p_kim, p_taraf); v_masul text := coalesce(nullif(p_masul_tomon, ''), 'buyurtmachi');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into a from public.t2_bitim_topshirish where bitim_id = p_bitim_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'DALOLATNOMA_YOQ'); end if;
  select * into n from public.t2_bitim_nuqson where bitim_id = p_bitim_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'nuqson_id', n.id); end if;
  if a.holat <> 'qabul' then return jsonb_build_object('ok', false, 'code', 'HALI_QABUL_EMAS'); end if;
  if a.kafolat_tugash is not null and current_date > a.kafolat_tugash then return jsonb_build_object('ok', false, 'code', 'KAFOLAT_TUGAGAN'); end if;
  if v_taraf not in ('buyurtmachi', 'ijrochi', 'nazoratchi') or v_masul not in ('buyurtmachi', 'ijrochi', 'nazoratchi') then return jsonb_build_object('ok', false, 'code', 'TOMON_NOTOGRI'); end if;
  if v_taraf <> p_taraf and not public._t2_bitim_topshirish_taraf_ok_v1(p_bitim_id, p_taraf, v_taraf) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if p_sarlavha is null or length(btrim(p_sarlavha)) not between 3 and 200 then return jsonb_build_object('ok', false, 'code', 'SARLAVHA_KERAK'); end if;
  if p_muddat is null then return jsonb_build_object('ok', false, 'code', 'MUDDAT_KERAK'); end if;
  if p_muddat < current_date - 1 or p_muddat > current_date + 3650 then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  if p_tavsif is not null and length(p_tavsif) > 2000 then return jsonb_build_object('ok', false, 'code', 'TAVSIF_UZUN'); end if;
  if (select count(*) from public.t2_bitim_nuqson where bitim_id = p_bitim_id) >= 1000 then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  insert into public.t2_bitim_nuqson (topshirish_id, bitim_id, sarlavha, tavsif, joy, muddat, masul_tomon, masul_nom, bildirgan_tomon, bildirgan_nom,
                                      bildirgan_actor_id, bildirgan_mehmon_id, operation_id)
  values (a.id, p_bitim_id, btrim(p_sarlavha), left(nullif(btrim(coalesce(p_tavsif, '')), ''), 2000), left(nullif(btrim(coalesce(p_joy, '')), ''), 200), p_muddat, v_masul,
          left(nullif(btrim(coalesce(p_masul_nom, '')), ''), 120), v_taraf, left(p_nom, 200), p_actor_id, p_mehmon_id, p_operation_id)
  returning * into n;
  perform public._t2_bitim_topshirish_xabar_v1(p_bitim_id, 'nuqson.yangi', 't2_bitim_nuqson', n.id,
    jsonb_build_object('nuqson_id', n.id, 'muddat', n.muddat), p_actor_id, md5('nuq:' || n.id || ':yangi')::uuid);
  return jsonb_build_object('ok', true, 'nuqson_id', n.id, 'versiya', n.versiya);
end $$;

-- Nuqson holati: ochiq -> jarayonda -> bartaraf (mas'ul tomon); bartaraf -> tasdiqlandi | ochiq (bildirgan tomon); ochiq|jarayonda -> bekor (bildirgan tomon).
create or replace function public._t2_bitim_nuqson_otish_ichki_v1(p_bitim_id bigint, p_taraf text, p_actor_id bigint, p_nuqson_id bigint, p_holat text, p_izoh text,
  p_kutilgan_versiya integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_bitim_nuqson; v_kerak text;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into n from public.t2_bitim_nuqson where id = p_nuqson_id and bitim_id = p_bitim_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if n.oxirgi_op = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'versiya', n.versiya, 'holat', n.holat); end if;
  if p_kutilgan_versiya is not null and p_kutilgan_versiya <> n.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKIRGAN', 'versiya', n.versiya); end if;
  v_kerak := case
    when n.holat = 'ochiq' and p_holat = 'jarayonda' then n.masul_tomon
    when n.holat in ('ochiq', 'jarayonda') and p_holat = 'bartaraf' then n.masul_tomon
    when n.holat = 'bartaraf' and p_holat in ('tasdiqlandi', 'ochiq') then n.bildirgan_tomon
    when n.holat in ('ochiq', 'jarayonda') and p_holat = 'bekor' then n.bildirgan_tomon
    else null end;
  if v_kerak is null then return jsonb_build_object('ok', false, 'code', 'OTISH_NOTOGRI'); end if;
  if not public._t2_bitim_topshirish_taraf_ok_v1(p_bitim_id, p_taraf, v_kerak) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  update public.t2_bitim_nuqson set holat = p_holat, izoh = coalesce(left(nullif(btrim(coalesce(p_izoh, '')), ''), 1000), izoh), versiya = versiya + 1,
         oxirgi_op = p_operation_id, yangilandi = now() where id = n.id returning * into n;
  perform public._t2_bitim_topshirish_xabar_v1(p_bitim_id, 'nuqson.holat', 't2_bitim_nuqson', n.id,
    jsonb_build_object('nuqson_id', n.id, 'holat', n.holat, 'muddat', n.muddat), p_actor_id, md5('nuq:' || n.id || ':' || n.holat || ':' || n.versiya)::uuid);
  return jsonb_build_object('ok', true, 'versiya', n.versiya, 'holat', n.holat);
end $$;

-- Hisobli aktor uchun umumiy kirish: ruxsat + tomonlik + tur tekshiruvi. Qaytaradi {taraf, nom} yoki {code}. Boshqa bitim mavjudligi bildirilmaydi (TOPILMADI).
create or replace function public._t2_bitim_topshirish_aktor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_ruxsat text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_nom text;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, p_ruxsat);
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  if v_rol is null or not exists (select 1 from public.t2_bitim where id = p_bitim_id and turi = 'uk_topshirish') then return jsonb_build_object('code', 'TOPILMADI'); end if;
  select coalesce(f.ism, 'Foydalanuvchi') || ' (' || coalesce(k.nom, '') || ')' into v_nom
    from public.t2_kompaniya k left join public.t2_foydalanuvchi f on f.id = p_actor_id where k.id = p_kompaniya_id;
  return jsonb_build_object('taraf', case when v_rol = 'vakil' then 'nazoratchi' else v_rol end, 'nom', v_nom);
end $$;

-- ───────────── 5. Hisobli (kompaniya) RPC lar ─────────────
-- Dalolatnoma yaratish: faqat topshiruvchi (bitim egasi) tomon. Standart chek-list bilan.
create or replace function public.t2_bitim_topshirish_yarat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_obyekt_id bigint, p_sana date,
  p_kafolat_oy integer, p_izoh text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; a public.t2_bitim_topshirish; v_id bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  g := public._t2_bitim_topshirish_aktor_v1(p_actor_id, p_kompaniya_id, p_bitim_id, 'document.write');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  select * into a from public.t2_bitim_topshirish where bitim_id = p_bitim_id;
  if found then
    return jsonb_build_object('ok', a.operation_id = p_operation_id and a.kompaniya_id = p_kompaniya_id, 'takror', a.operation_id = p_operation_id, 'code', case when a.operation_id = p_operation_id then null else 'ALLAQACHON' end, 'topshirish_id', a.id);
  end if;
  if not exists (select 1 from public.t2_bitim where id = p_bitim_id and egasi_kompaniya_id = p_kompaniya_id) or g ->> 'taraf' <> 'buyurtmachi' then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  if p_kafolat_oy is not null and p_kafolat_oy not between 0 and 120 then return jsonb_build_object('ok', false, 'code', 'KAFOLAT_OY_NOTOGRI'); end if;
  if p_obyekt_id is not null and not (p_obyekt_id = any (public._t2_bitim_obyektlar_v1(p_bitim_id))) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  insert into public.t2_bitim_topshirish (bitim_id, kompaniya_id, obyekt_id, sana, kafolat_oy, izoh, operation_id, yaratdi_actor_id)
  values (p_bitim_id, p_kompaniya_id, p_obyekt_id, coalesce(p_sana, current_date), coalesce(p_kafolat_oy, 24), left(nullif(btrim(coalesce(p_izoh, '')), ''), 1000), p_operation_id, p_actor_id)
  returning id into v_id;
  perform public._t2_bitim_topshirish_standart_band_v1(v_id);
  return jsonb_build_object('ok', true, 'topshirish_id', v_id);
end $$;

create or replace function public.t2_bitim_topshirish_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_aktor_v1(p_actor_id, p_kompaniya_id, p_bitim_id, 'company.read');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  return jsonb_build_object('ok', true, 'mening_tomonim', g ->> 'taraf', 'topshirish', public._t2_bitim_topshirish_json_v1(p_bitim_id));
end $$;

create or replace function public.t2_bitim_topshirish_band_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_band_id bigint, p_guruh text, p_nom text,
  p_holat text, p_qiymat text, p_izoh text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_aktor_v1(p_actor_id, p_kompaniya_id, p_bitim_id, 'document.write');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  return public._t2_bitim_topshirish_band_ichki_v1(p_bitim_id, g ->> 'taraf', p_band_id, p_guruh, p_nom, p_holat, p_qiymat, p_izoh, p_operation_id);
end $$;

create or replace function public.t2_bitim_topshirish_otish_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_holat text, p_izoh text,
  p_kutilgan_versiya integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  g := public._t2_bitim_topshirish_aktor_v1(p_actor_id, p_kompaniya_id, p_bitim_id, 'document.write');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  return public._t2_bitim_topshirish_otish_ichki_v1(p_bitim_id, g ->> 'taraf', g ->> 'nom', 'hisob', p_actor_id, p_holat, p_izoh, p_kutilgan_versiya, p_operation_id);
end $$;

create or replace function public.t2_bitim_nuqson_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_sarlavha text, p_tavsif text, p_joy text,
  p_muddat date, p_masul_tomon text, p_masul_nom text, p_kim text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_aktor_v1(p_actor_id, p_kompaniya_id, p_bitim_id, 'document.write');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  if not public._t2_kirish_limit_v1('bitim_nuqson_yoz', p_actor_id::text, interval '1 hour', 100) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  return public._t2_bitim_nuqson_yoz_ichki_v1(p_bitim_id, g ->> 'taraf', g ->> 'nom', p_actor_id, null, nullif(p_kim, ''), p_sarlavha, p_tavsif, p_joy, p_muddat, p_masul_tomon, p_masul_nom, p_operation_id);
end $$;

create or replace function public.t2_bitim_nuqson_otish_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_nuqson_id bigint, p_holat text, p_izoh text,
  p_kutilgan_versiya integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_aktor_v1(p_actor_id, p_kompaniya_id, p_bitim_id, 'document.write');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  return public._t2_bitim_nuqson_otish_ichki_v1(p_bitim_id, g ->> 'taraf', p_actor_id, p_nuqson_id, p_holat, p_izoh, p_kutilgan_versiya, p_operation_id);
end $$;

-- «Mening nuqsonlarim»: kompaniya tomon bo'lgan HAMMA UK topshirish bitimlari bo'yicha (faqat o'ziniki). p_holat NULL = ochiq (ochiq|jarayonda|bartaraf).
create or replace function public.t2_bitim_nuqsonlar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_holat text default null, p_limit integer default 100) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select coalesce(jsonb_agg(x.j order by x.muddat, x.id), '[]'::jsonb) into v from (
    select n.id, n.muddat, public._t2_bitim_nuqson_json_v1(n) || jsonb_build_object('bitim_id', n.bitim_id, 'bitim_nom', public._t2_bitim_nom_v1(n.bitim_id)) as j
      from public.t2_bitim_nuqson n
     where (p_holat is null and n.holat in ('ochiq', 'jarayonda', 'bartaraf') or n.holat = p_holat)
       and public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, n.bitim_id, null) is not null
     order by n.muddat, n.id limit least(greatest(coalesce(p_limit, 100), 1), 200)) x;
  return jsonb_build_object('ok', true, 'nuqsonlar', v);
end $$;

-- ───────────── 6. Mehmon (taklif havolasi) RPC lari: FAQAT o'z bitimi ─────────────
create or replace function public._t2_bitim_topshirish_mehmon_v1(p_sessiya_xesh text, p_ruxsat_kalit text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m public.t2_bitim_mehmon; v_rol text;
begin
  m := public._t2_bitim_mehmon_v1(p_sessiya_xesh);
  if m.id is null then return jsonb_build_object('code', 'SESSIYA_YOQ'); end if;
  if not exists (select 1 from public.t2_bitim where id = m.bitim_id and turi = 'uk_topshirish') then return jsonb_build_object('code', 'TOPILMADI'); end if;
  select t.rol into v_rol from public.t2_bitim_tomon t where t.id = m.tomon_id;
  return jsonb_build_object('mehmon_id', m.id, 'bitim_id', m.bitim_id, 'taraf', v_rol, 'nom', left(m.ism, 80) || ' (havola)');
end $$;

create or replace function public.t2_bitim_eshik_topshirish_ol_v1(p_sessiya_xesh text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_mehmon_v1(p_sessiya_xesh, 'ol');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  return jsonb_build_object('ok', true, 'mening_tomonim', g ->> 'taraf', 'topshirish', public._t2_bitim_topshirish_json_v1((g ->> 'bitim_id')::bigint));
end $$;

create or replace function public.t2_bitim_eshik_topshirish_band_v1(p_sessiya_xesh text, p_band_id bigint, p_holat text, p_qiymat text, p_izoh text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_mehmon_v1(p_sessiya_xesh, 'band');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  if p_band_id is null then return jsonb_build_object('ok', false, 'code', 'BAND_KERAK'); end if;
  if not public._t2_kirish_limit_v1('bitim_eshik_yoz', (g ->> 'mehmon_id'), interval '1 hour', 200) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  return public._t2_bitim_topshirish_band_ichki_v1((g ->> 'bitim_id')::bigint, g ->> 'taraf', p_band_id, null, null, p_holat, p_qiymat, p_izoh, null);
end $$;

create or replace function public.t2_bitim_eshik_topshirish_otish_v1(p_sessiya_xesh text, p_holat text, p_izoh text, p_kutilgan_versiya integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  g := public._t2_bitim_topshirish_mehmon_v1(p_sessiya_xesh, 'otish');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  if not public._t2_kirish_limit_v1('bitim_eshik_yoz', (g ->> 'mehmon_id'), interval '1 hour', 200) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  return public._t2_bitim_topshirish_otish_ichki_v1((g ->> 'bitim_id')::bigint, g ->> 'taraf', g ->> 'nom', 'havola', null, p_holat, p_izoh, p_kutilgan_versiya, p_operation_id);
end $$;

create or replace function public.t2_bitim_eshik_nuqson_yoz_v1(p_sessiya_xesh text, p_sarlavha text, p_tavsif text, p_joy text, p_muddat date, p_masul_tomon text,
  p_masul_nom text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_mehmon_v1(p_sessiya_xesh, 'nuqson');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  if not public._t2_kirish_limit_v1('bitim_eshik_yoz', (g ->> 'mehmon_id'), interval '1 hour', 200) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  return public._t2_bitim_nuqson_yoz_ichki_v1((g ->> 'bitim_id')::bigint, g ->> 'taraf', g ->> 'nom', null, (g ->> 'mehmon_id')::bigint, null, p_sarlavha, p_tavsif, p_joy, p_muddat,
    p_masul_tomon, p_masul_nom, p_operation_id);
end $$;

create or replace function public.t2_bitim_eshik_nuqson_otish_v1(p_sessiya_xesh text, p_nuqson_id bigint, p_holat text, p_izoh text, p_kutilgan_versiya integer,
  p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public._t2_bitim_topshirish_mehmon_v1(p_sessiya_xesh, 'nuqson_otish');
  if g ->> 'code' is not null then return jsonb_build_object('ok', false, 'code', g ->> 'code'); end if;
  if not public._t2_kirish_limit_v1('bitim_eshik_yoz', (g ->> 'mehmon_id'), interval '1 hour', 200) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  return public._t2_bitim_nuqson_otish_ichki_v1((g ->> 'bitim_id')::bigint, g ->> 'taraf', null, p_nuqson_id, p_holat, p_izoh, p_kutilgan_versiya, p_operation_id);
end $$;

-- ───────────── 7. Muddat eslatmalari: MAVJUD notification mexanizmi (t2_outbox -> t2_bildirishnoma) ─────────────
-- Kunlik (pg_cron). Idempotent: operation_id = md5(kalit:mavzu:chelak) — har chelak (30/14/7/1 kun) bitta xabar; muddati o'tgan — bir marta (kafolat) / haftada bir (nuqson).
create or replace function public.t2_bitim_eslatma_v1(p_kun_oldin integer default 30) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_oldin integer := least(greatest(coalesce(p_kun_oldin, 30), 1), 90); v_n integer := 0; v_chelak integer; v_hafta text := to_char(current_date, 'IYYY-IW');
begin
  for r in select k.id, k.kompaniya_id, k.obyekt_id, k.turi, k.muddat_tugash from public.t2_bitim_kafolat k
            where k.holat = 'faol' and k.muddat_tugash <= current_date + v_oldin and k.muddat_tugash >= current_date - 30 loop
    if r.muddat_tugash < current_date then
      perform public.t2_outbox_yoz(r.kompaniya_id, 'kafolat.muddat_otdi', 't2_bitim_kafolat', r.id, jsonb_build_object('kafolat_id', r.id, 'turi', r.turi, 'muddat', r.muddat_tugash),
        null, md5('kaf:' || r.id || ':otdi')::uuid, r.obyekt_id, null, array[r.kompaniya_id], '{}'::bigint[]);
    else
      v_chelak := case when r.muddat_tugash - current_date <= 1 then 1 when r.muddat_tugash - current_date <= 7 then 7 when r.muddat_tugash - current_date <= 14 then 14 else 30 end;
      perform public.t2_outbox_yoz(r.kompaniya_id, 'kafolat.muddat_yaqin', 't2_bitim_kafolat', r.id, jsonb_build_object('kafolat_id', r.id, 'turi', r.turi, 'muddat', r.muddat_tugash),
        null, md5('kaf:' || r.id || ':yaqin:' || v_chelak)::uuid, r.obyekt_id, null, array[r.kompaniya_id], '{}'::bigint[]);
    end if;
    v_n := v_n + 1;
  end loop;
  -- Nuqson muddati: ochiq/jarayondagi nuqson muddatiga 3 kun qolgan yoki o'tgan; mas'ul va bildirgan tomon xabardor.
  for r in select n.id, n.bitim_id, n.muddat, n.holat from public.t2_bitim_nuqson n
            where n.holat in ('ochiq', 'jarayonda') and n.muddat <= current_date + 3 and n.muddat >= current_date - 90 loop
    perform public._t2_bitim_topshirish_xabar_v1(r.bitim_id, case when r.muddat < current_date then 'nuqson.muddat_otdi' else 'nuqson.muddat_yaqin' end, 't2_bitim_nuqson', r.id,
      jsonb_build_object('nuqson_id', r.id, 'muddat', r.muddat), null,
      md5('nuq:' || r.id || ':' || case when r.muddat < current_date then 'otdi:' || v_hafta else 'yaqin' end)::uuid);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n);
end $$;

-- Mavzu -> ruxsat (mavjud jadval): rolga bog'liq qabul qiluvchilar (boshqaruv rollari doim oladi).
insert into public.t2_outbox_mavzu_ruxsat (mavzu_naqsh, ruxsatlar, izoh) values
  ('kafolat.%', array['financial.read', 'financial.write'], 'bank kafolati / sug''urta polisi muddati: moliya ruxsati borlar'),
  ('nuqson.%', array['document.write', 'quality.read'], 'UK ga topshirilgan obyektdagi nuqson: hujjat/sifat ruxsati borlar'),
  ('topshirish.%', array['document.write'], 'UK ga topshirish dalolatnomasi holati')
on conflict (mavzu_naqsh) do nothing;

do $cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise warning 'pg_cron yoqilmagan — t2-bitim-eslatma-kunlik yaratilmadi; tashqi scheduler public.t2_bitim_eslatma_v1() ni chaqirishi kerak';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 't2-bitim-eslatma-kunlik') then perform cron.unschedule('t2-bitim-eslatma-kunlik'); end if;
  perform cron.schedule('t2-bitim-eslatma-kunlik', '10 3 * * *', 'select public.t2_bitim_eslatma_v1(30)');
end $cron$;

-- ───────────── 8. Ruxsatlar (faqat service_role) va versiya izohlari ─────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public._t2_bitim_kafolat_holat_v1(date,text)',
    'public.t2_bitim_kafolat_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,numeric,bigint,bigint,text,date,date,text,integer,text)',
    'public.t2_bitim_kafolat_royxat_v1(bigint,bigint,bigint,bigint,text,integer)',
    'public._t2_bitim_topshirish_taraf_ok_v1(bigint,text,text)',
    'public._t2_bitim_topshirish_kompaniyalar_v1(bigint)',
    'public._t2_bitim_nuqson_json_v1(public.t2_bitim_nuqson)',
    'public._t2_bitim_topshirish_json_v1(bigint)',
    'public._t2_bitim_topshirish_standart_band_v1(bigint)',
    'public._t2_bitim_topshirish_xabar_v1(bigint,text,text,bigint,jsonb,bigint,uuid)',
    'public._t2_bitim_topshirish_band_ichki_v1(bigint,text,bigint,text,text,text,text,text,uuid)',
    'public._t2_bitim_topshirish_otish_ichki_v1(bigint,text,text,text,bigint,text,text,integer,uuid)',
    'public._t2_bitim_nuqson_yoz_ichki_v1(bigint,text,text,bigint,bigint,text,text,text,text,date,text,text,uuid)',
    'public._t2_bitim_nuqson_otish_ichki_v1(bigint,text,bigint,bigint,text,text,integer,uuid)',
    'public._t2_bitim_topshirish_aktor_v1(bigint,bigint,bigint,text)',
    'public.t2_bitim_topshirish_yarat_v1(bigint,bigint,bigint,bigint,date,integer,text,uuid)',
    'public.t2_bitim_topshirish_ol_v1(bigint,bigint,bigint)',
    'public.t2_bitim_topshirish_band_v1(bigint,bigint,bigint,bigint,text,text,text,text,text,uuid)',
    'public.t2_bitim_topshirish_otish_v1(bigint,bigint,bigint,text,text,integer,uuid)',
    'public.t2_bitim_nuqson_yoz_v1(bigint,bigint,bigint,text,text,text,date,text,text,text,uuid)',
    'public.t2_bitim_nuqson_otish_v1(bigint,bigint,bigint,bigint,text,text,integer,uuid)',
    'public.t2_bitim_nuqsonlar_v1(bigint,bigint,text,integer)',
    'public._t2_bitim_topshirish_mehmon_v1(text,text)',
    'public.t2_bitim_eshik_topshirish_ol_v1(text)',
    'public.t2_bitim_eshik_topshirish_band_v1(text,bigint,text,text,text)',
    'public.t2_bitim_eshik_topshirish_otish_v1(text,text,text,integer,uuid)',
    'public.t2_bitim_eshik_nuqson_yoz_v1(text,text,text,text,date,text,text,uuid)',
    'public.t2_bitim_eshik_nuqson_otish_v1(text,bigint,text,text,integer,uuid)',
    'public.t2_bitim_eslatma_v1(integer)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
    execute format('comment on function %s is %L', f, 'versiya: texnik. UK ga topshirish, nuqson va kafolat/sug''urta reestri (T2-BITIM-KAFOLAT-TOPSHIRISH-V1); smeta qatorlariga tegmaydi.');
  end loop;
end $$;
