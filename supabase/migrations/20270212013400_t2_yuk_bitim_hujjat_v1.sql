-- T2-YUK-BITIM-HUJJAT-V1 (egasi 22.12.2026: «logistika taksi ilovasidek; tizim HAMMA narsada hujjat bilan; 2 yoki 3 tomonlama shartnoma»).
-- Hujjat: docs/YUK_TAKSI.md («Bitim va hujjatlar»). QO'LLANMAYDI (egasi tasdiqlaydi). Prodga yozuv YO'Q — faqat sxema + RPC.
-- Asos (mavjud, o'zgarmaydi): t2_yb_* (20261201000000, P1 20261216400000, P2 20261216410000) va bitim reestri t2_bitim* (20270212001900, 20270212003900).
--
-- NIMA QO'SHILADI (ma'lumot NUSXALANMAYDI — reys bitimi manbadan jonli hosil qilinadi):
--   * Bitim reestri: katalog qatori t2_bitim_turi 'yuk_tashish' + t2_bitim.manba_jadval ga 't2_yb_bron' (bitta reys = bitta bitim).
--     t2_yb_bitim_bogla_v1 — ikkala tomon KOMPANIYA bo'lsa (yuk egasi + logistika firmasi) reysni reestrga yozadi (idempotent: unique manba);
--     shundan keyin shartnoma imzosi mavjud bitim suhbati «imzo» kartalari orqali (t2_bitim_karta, yangi imzo mexanizmi YO'Q).
--     Yakka haydovchi kompaniya emas -> reestr tomoni bo'la olmaydi (t2_bitim_tomon: faol tomon = kompaniya); uning reysi t2_yb_* da qoladi.
--   * t2_yb_reys_hujjat — reysga xos, faqat odam kiritadigan qiymatlar (bir marta): shartnoma sxemasi (2/3 tomon), yuk jo'natuvchi va
--     yuk oluvchi (agar yuk egasidan farq qilsa), ishonchnoma kerakmi. Qolgan hammasi (tomon rekvizitlari, mashina, haydovchi, yo'nalish, yuk, narx,
--     qadam vaqtlari, dalil) — mavjud jadvallardan.
--   * Doimiy profil maydonlari (bir marta kiritiladi, keyingi reyslarda o'zi to'ladi): t2_yb_mashina.marka, tirkama_raqami;
--     t2_yb_haydovchi_hujjat (haydovchi guvohnomasi raqami/toifasi/sanasi — foydalanuvchi bo'yicha).
--   * O'qish: t2_yb_hujjat_ol_v1 (reys hujjat zanjiri uchun hamma manba, rolga qarab: pul faqat yuk egasi va tashuvchiga — firma haydovchisiga YO'Q),
--     t2_yb_sverka_v1 (davr bo'yicha ikki tomon reyslari ro'yxati; jami frontendda hisob-yadro bilan).
--   * Yozish: t2_yb_hujjat_saqla_v1 (reys / mashina / haydovchi maydonlari; operation_id idempotent; yopilgan/bekor reysda reys maydoni o'zgarmaydi).
-- TARIF, KOMISSIYA, TOKEN, NARX MANTIG'I TEGILMAGAN. Pul arifmetikasi YO'Q (narx manbadan o'zgarishsiz uzatiladi). Noma'lum = NULL.
-- Hamma yangi RPC faqat service_role (shlyuz /api/yuk-tashish). BEGIN/COMMIT yo'q (qo'llovchi o'raydi).
set local statement_timeout = '120s';

-- ───────────── 1. Bitim reestri: katalog qatori va manba ─────────────
insert into public.t2_bitim_turi (kalit, nom, nom_ru, buyurtmachi_rol, ijrochi_rol, bosqichlar, asboblar, manba_jadvallar, hayot_bosqichlari, tartib) values
  ('yuk_tashish', 'Yuk tashish', 'Перевозка груза', 'yuk_egasi', 'tashuvchi',
   '{"kelishuv":"Zayavka, shartnoma","ijro":"TTN, yo''l varag''i","topshirish":"Xizmat akti","tolov":"To''lov, sverka"}',
   '{"buyurtmachi":["yuk_tashish"],"ijrochi":["yuk_tashish"]}',
   array['t2_yb_bron'], array['qurilish'], 50)
on conflict (kalit) do nothing;

do $$ begin
  alter table public.t2_bitim drop constraint if exists t2_bitim_manba_jadval_check;
  alter table public.t2_bitim add constraint t2_bitim_manba_jadval_check
    check (manba_jadval in ('t2_shartnoma','t2_tomon_aloqa','t2_buyurtma','t2_lab_sinov_sorov','t2_sotuv_bitim','mustaqil','t2_yb_bron'));
end $$;

-- ───────────── 2. Doimiy profil maydonlari ─────────────
alter table public.t2_yb_mashina add column if not exists marka text;
alter table public.t2_yb_mashina add column if not exists tirkama_raqami text;
alter table public.t2_yb_mashina drop constraint if exists t2_yb_mashina_marka_chk;
alter table public.t2_yb_mashina add constraint t2_yb_mashina_marka_chk check (marka is null or length(btrim(marka)) between 2 and 100);
alter table public.t2_yb_mashina drop constraint if exists t2_yb_mashina_tirkama_chk;
alter table public.t2_yb_mashina add constraint t2_yb_mashina_tirkama_chk check (tirkama_raqami is null or length(btrim(tirkama_raqami)) between 3 and 30);

create table if not exists public.t2_yb_haydovchi_hujjat (
  foydalanuvchi_id bigint primary key references public.t2_foydalanuvchi(id) on delete cascade,
  guvohnoma_raqam text check (guvohnoma_raqam is null or length(btrim(guvohnoma_raqam)) between 4 and 30),
  guvohnoma_toifa text check (guvohnoma_toifa is null or guvohnoma_toifa ~ '^[A-Ea-e0-9, ]{1,20}$'),
  guvohnoma_sana date,
  yangiladi_actor_id bigint references public.t2_foydalanuvchi(id),
  yangilandi timestamptz not null default now()
);

-- ───────────── 3. Reysga xos qiymatlar (bir marta kiritiladi) ─────────────
create table if not exists public.t2_yb_reys_hujjat (
  bron_id bigint primary key references public.t2_yb_bron(id) on delete cascade,
  -- ikki_haydovchi: yuk egasi + yakka haydovchi; ikki_firma: yuk egasi + logistika firmasi (haydovchi — firma vakili);
  -- uch_firma_haydovchi: yuk egasi + firma + haydovchi (alohida tomon); uch_yetkazuvchi: yuk egasi + yuk jo'natuvchi (yetkazuvchi) + tashuvchi.
  -- NULL = tizim manbadan aniqlaydi (yetkazuvchi bor -> uch_yetkazuvchi; firma -> ikki_firma; aks holda ikki_haydovchi).
  sxema text check (sxema is null or sxema in ('ikki_haydovchi','ikki_firma','uch_firma_haydovchi','uch_yetkazuvchi')),
  yuk_jonatuvchi_nom text check (yuk_jonatuvchi_nom is null or length(btrim(yuk_jonatuvchi_nom)) between 2 and 300),
  yuk_oluvchi_nom text check (yuk_oluvchi_nom is null or length(btrim(yuk_oluvchi_nom)) between 2 and 300),
  ishonchnoma_kerak boolean,
  bitim_id bigint references public.t2_bitim(id) on delete set null,
  yangiladi_actor_id bigint references public.t2_foydalanuvchi(id),
  yangilandi timestamptz not null default now()
);

alter table public.t2_yb_haydovchi_hujjat enable row level security;
alter table public.t2_yb_reys_hujjat enable row level security;
revoke all on public.t2_yb_haydovchi_hujjat from public, anon, authenticated;
revoke all on public.t2_yb_reys_hujjat from public, anon, authenticated;

-- ───────────── 4. Yordamchilar ─────────────
-- Kompaniya rekvizitlari (kompaniya profilidan, nusxa emas). p_bank = false -> bank maydonlari berilmaydi (haydovchi roli uchun).
-- to_jsonb(k) orqali: ustun hali bo'lmasa NULL (UI «to'ldirilmagan» deydi), funksiya yiqilmaydi.
create or replace function public._t2_yb_rekvizit_v1(p_kompaniya_id bigint, p_bank boolean) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when k.id is null then null else jsonb_strip_nulls(jsonb_build_object(
    'id', k.id, 'nom', j ->> 'nom', 'toliq_nom', j ->> 'toliq_nom', 'inn', j ->> 'inn', 'manzil', j ->> 'manzil', 'telefon', j ->> 'telefon',
    'rahbar', j ->> 'rahbar', 'rahbar_lavozimi', j ->> 'rahbar_lavozimi', 'bosh_hisobchi', j ->> 'bosh_hisobchi')
    || case when p_bank then jsonb_strip_nulls(jsonb_build_object('bank', j ->> 'bank', 'hisob_raqam', j ->> 'hisob_raqam', 'mfo', j ->> 'mfo')) else '{}'::jsonb end) end
  from public.t2_kompaniya k cross join lateral (select to_jsonb(k) as j) x where k.id = p_kompaniya_id
$$;

-- Aktorning reysdagi roli: tashuvchi (yakka egasi yoki firma dispetcheri) > buyurtmachi (yuk egasi kompaniyasi, procurement.read) > haydovchi (tayinlangan).
create or replace function public._t2_yb_reys_rol_v1(p_b public.t2_yb_bron, p_actor bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_yb_tashuvchi; y public.t2_yb_yuk;
begin
  select * into t from public.t2_yb_tashuvchi where id = p_b.tashuvchi_id;
  if found and public._t2_yb_tashuvchi_ruxsat(t, p_actor) then return 'tashuvchi'; end if;
  select * into y from public.t2_yb_yuk where id = p_b.yuk_id;
  if found and public.t2_permission_allowed_v2(y.kompaniya_id, p_actor, 'procurement.read') then return 'buyurtmachi'; end if;
  if p_b.haydovchi_id is not null and p_b.haydovchi_id = p_actor then return 'haydovchi'; end if;
  return null;
end $$;

-- ───────────── 5. O'qish: reys hujjat zanjiri manbalari ─────────────
create or replace function public.t2_yb_hujjat_ol_v1(p_actor_id bigint, p_bron_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; y public.t2_yb_yuk; t public.t2_yb_tashuvchi; m public.t2_yb_mashina; r public.t2_yb_reys_hujjat;
  hh public.t2_yb_haydovchi_hujjat; v_rol text; v_pul boolean; v_bank boolean; v_haydovchi bigint; v_yetk bigint; v_bitim jsonb;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into b from public.t2_yb_bron where id = p_bron_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_rol := public._t2_yb_reys_rol_v1(b, p_actor_id);
  -- Ruxsatsiz aktorga reys borligi ham bildirilmaydi.
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_pul := v_rol in ('tashuvchi', 'buyurtmachi');
  v_bank := v_rol in ('tashuvchi', 'buyurtmachi');
  select * into y from public.t2_yb_yuk where id = b.yuk_id;
  select * into t from public.t2_yb_tashuvchi where id = b.tashuvchi_id;
  select * into m from public.t2_yb_mashina where id = b.mashina_id;
  select * into r from public.t2_yb_reys_hujjat where bron_id = b.id;
  -- Haydovchi: tayinlangan bo'lsa u, aks holda yakka tashuvchining o'zi.
  v_haydovchi := coalesce(b.haydovchi_id, case when t.tur = 'yakka' then t.foydalanuvchi_id end);
  select * into hh from public.t2_yb_haydovchi_hujjat where foydalanuvchi_id = v_haydovchi;
  if y.buyurtma_id is not null then
    select (to_jsonb(x) ->> 'ijrochi_kompaniya_id')::bigint into v_yetk from public.t2_buyurtma x where x.id = y.buyurtma_id;
  end if;
  if r.bitim_id is not null then
    select jsonb_build_object('id', bt.id, 'holat', bt.holat,
      'imzolar', coalesce((select jsonb_agg(jsonb_build_object('rol', k.bajardi_rol, 'vaqt', k.bajarildi) order by k.id)
        from public.t2_bitim_karta k where k.bitim_id = bt.id and k.turi = 'imzo' and k.qadam = 'kelishuv' and k.holat = 'bajarildi' and k.bajardi_usul = 'hisob'), '[]'::jsonb))
      into v_bitim from public.t2_bitim bt where bt.id = r.bitim_id;
  end if;
  return jsonb_build_object('ok', true, 'mening_rolim', v_rol, 'pul_korinadi', v_pul,
    'bron', jsonb_build_object('id', b.id, 'holat', b.holat, 'qadam', b.qadam, 'yaratildi', b.yaratildi, 'tayinlandi_vaqt', b.tayinlandi_vaqt,
      'keldi_vaqt', b.keldi_vaqt, 'yuklandi_vaqt', b.yuklandi_vaqt, 'yetkazildi_vaqt', b.yetkazildi_vaqt, 'qabul_nom', b.qabul_nom,
      'imzo_bor', b.imzo_r2_kalit is not null, 'tolov_shakli', b.tolov_shakli,
      'yuklash_dalil', exists (select 1 from public.t2_yb_dalil d where d.bron_id = b.id and d.tur = 'yuklash'),
      'yetkazish_dalil', exists (select 1 from public.t2_yb_dalil d where d.bron_id = b.id and d.tur = 'yetkazish'),
      'narx_qqs_siz', case when v_pul then b.narx_qqs_siz end, 'qqs_foiz', case when v_pul then b.qqs_foiz end),
    'yuk', jsonb_build_object('id', y.id, 'nom', y.nom, 'yuk_turi', y.yuk_turi, 'tonna', y.tonna, 'hajm_m3', y.hajm_m3, 'a_nom', y.a_nom, 'b_nom', y.b_nom,
      'masofa_km', y.masofa_km, 'sana_dan', y.sana_dan, 'sana_gacha', y.sana_gacha, 'elon_vaqt', y.elon_vaqt, 'yopildi_vaqt', y.yopildi_vaqt,
      'holat', y.holat, 'buyurtma_id', y.buyurtma_id, 'izoh', y.izoh),
    'buyurtmachi', public._t2_yb_rekvizit_v1(y.kompaniya_id, v_bank),
    'tashuvchi', jsonb_build_object('id', t.id, 'tur', t.tur, 'ism', t.ism, 'telefon', t.telefon,
      'kompaniya', case when t.kompaniya_id is not null then public._t2_yb_rekvizit_v1(t.kompaniya_id, v_bank) end),
    'haydovchi', case when v_haydovchi is null then null else jsonb_build_object('foydalanuvchi_id', v_haydovchi,
      'ism', (select f.ism from public.t2_foydalanuvchi f where f.id = v_haydovchi),
      'guvohnoma_raqam', hh.guvohnoma_raqam, 'guvohnoma_toifa', hh.guvohnoma_toifa, 'guvohnoma_sana', hh.guvohnoma_sana) end,
    'mashina', case when m.id is null then null else jsonb_build_object('id', m.id, 'davlat_raqami', m.davlat_raqami, 'turi', m.turi, 'yuk_t', m.yuk_t, 'yuk_m3', m.yuk_m3,
      'marka', m.marka, 'tirkama_raqami', m.tirkama_raqami) end,
    'yetkazuvchi', case when v_yetk is not null then public._t2_yb_rekvizit_v1(v_yetk, false) end,
    'reys_hujjat', case when r.bron_id is null then null else jsonb_build_object('sxema', r.sxema, 'yuk_jonatuvchi_nom', r.yuk_jonatuvchi_nom,
      'yuk_oluvchi_nom', r.yuk_oluvchi_nom, 'ishonchnoma_kerak', r.ishonchnoma_kerak, 'yangilandi', r.yangilandi) end,
    'bitim', v_bitim);
end $$;

-- ───────────── 6. Yozish: reys / mashina / haydovchi maydonlari (bir marta) ─────────────
create or replace function public.t2_yb_hujjat_saqla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_tur text := public._t2_yb_matn(p_data, 'tur', 20); b public.t2_yb_bron; m public.t2_yb_mashina; t public.t2_yb_tashuvchi;
  v_rol text; v_u bigint; v_sxema text := public._t2_yb_matn(p_data, 'sxema', 30); v_sana date;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'hujjat_saqla'); if v_t is not null then return v_t; end if;
  if v_tur = 'reys' then
    select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
    v_rol := public._t2_yb_reys_rol_v1(b, p_actor_id);
    if v_rol is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
    if v_rol = 'haydovchi' then return jsonb_build_object('ok', false, 'code', 'PERMISSION_DENIED'); end if;
    -- Yopilgan/bekor reys hujjatlari o'zgarmaydi (qoida 13).
    if b.holat in ('yopildi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'YOPILGAN', 'holat', b.holat); end if;
    if v_sxema is not null and v_sxema not in ('ikki_haydovchi','ikki_firma','uch_firma_haydovchi','uch_yetkazuvchi') then
      return jsonb_build_object('ok', false, 'code', 'SXEMA_NOTOGRI');
    end if;
    select * into t from public.t2_yb_tashuvchi where id = b.tashuvchi_id;
    if v_sxema in ('ikki_firma', 'uch_firma_haydovchi') and t.tur <> 'firma' then return jsonb_build_object('ok', false, 'code', 'SXEMA_FIRMA_EMAS'); end if;
    if v_sxema = 'ikki_haydovchi' and t.tur <> 'yakka' then return jsonb_build_object('ok', false, 'code', 'SXEMA_YAKKA_EMAS'); end if;
    insert into public.t2_yb_reys_hujjat as x (bron_id, sxema, yuk_jonatuvchi_nom, yuk_oluvchi_nom, ishonchnoma_kerak, yangiladi_actor_id)
    values (b.id, v_sxema, public._t2_yb_matn(p_data, 'yuk_jonatuvchi_nom', 300), public._t2_yb_matn(p_data, 'yuk_oluvchi_nom', 300),
      case when p_data ? 'ishonchnoma_kerak' then (p_data ->> 'ishonchnoma_kerak')::boolean end, p_actor_id)
    on conflict (bron_id) do update set
      sxema = case when p_data ? 'sxema' then excluded.sxema else x.sxema end,
      yuk_jonatuvchi_nom = case when p_data ? 'yuk_jonatuvchi_nom' then excluded.yuk_jonatuvchi_nom else x.yuk_jonatuvchi_nom end,
      yuk_oluvchi_nom = case when p_data ? 'yuk_oluvchi_nom' then excluded.yuk_oluvchi_nom else x.yuk_oluvchi_nom end,
      ishonchnoma_kerak = case when p_data ? 'ishonchnoma_kerak' then excluded.ishonchnoma_kerak else x.ishonchnoma_kerak end,
      yangiladi_actor_id = p_actor_id, yangilandi = now();
    perform public._t2_yb_hodisa(b.yuk_id, b.id, 'hujjat_malumot', p_actor_id, jsonb_build_object('rol', v_rol));
    return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'hujjat_saqla', jsonb_build_object('ok', true, 'tur', 'reys', 'bron_id', b.id));
  elsif v_tur = 'mashina' then
    select * into m from public.t2_yb_mashina where id = public._t2_yb_son(p_data, 'mashina_id')::bigint for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'MASHINA_TOPILMADI'); end if;
    select * into t from public.t2_yb_tashuvchi where id = m.tashuvchi_id;
    if not public._t2_yb_tashuvchi_ruxsat(t, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'PERMISSION_DENIED'); end if;
    update public.t2_yb_mashina set
      marka = case when p_data ? 'marka' then public._t2_yb_matn(p_data, 'marka', 100) else marka end,
      tirkama_raqami = case when p_data ? 'tirkama_raqami' then upper(public._t2_yb_matn(p_data, 'tirkama_raqami', 30)) else tirkama_raqami end
    where id = m.id;
    return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'hujjat_saqla', jsonb_build_object('ok', true, 'tur', 'mashina', 'mashina_id', m.id));
  elsif v_tur = 'haydovchi' then
    v_u := coalesce(public._t2_yb_son(p_data, 'foydalanuvchi_id')::bigint, p_actor_id);
    -- O'zi yoki o'z firmasining faol haydovchisi uchun dispetcher.
    if v_u <> p_actor_id and not exists (
      select 1 from public.t2_yb_haydovchi h join public.t2_yb_tashuvchi tt on tt.id = h.tashuvchi_id
       where h.foydalanuvchi_id = v_u and h.holat = 'faol' and public._t2_yb_tashuvchi_ruxsat(tt, p_actor_id)) then
      return jsonb_build_object('ok', false, 'code', 'PERMISSION_DENIED');
    end if;
    v_sana := public._t2_yb_sana(p_data, 'guvohnoma_sana');
    insert into public.t2_yb_haydovchi_hujjat as x (foydalanuvchi_id, guvohnoma_raqam, guvohnoma_toifa, guvohnoma_sana, yangiladi_actor_id)
    values (v_u, upper(public._t2_yb_matn(p_data, 'guvohnoma_raqam', 30)), upper(public._t2_yb_matn(p_data, 'guvohnoma_toifa', 20)), v_sana, p_actor_id)
    on conflict (foydalanuvchi_id) do update set
      guvohnoma_raqam = case when p_data ? 'guvohnoma_raqam' then excluded.guvohnoma_raqam else x.guvohnoma_raqam end,
      guvohnoma_toifa = case when p_data ? 'guvohnoma_toifa' then excluded.guvohnoma_toifa else x.guvohnoma_toifa end,
      guvohnoma_sana = case when p_data ? 'guvohnoma_sana' then excluded.guvohnoma_sana else x.guvohnoma_sana end,
      yangiladi_actor_id = p_actor_id, yangilandi = now();
    return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'hujjat_saqla', jsonb_build_object('ok', true, 'tur', 'haydovchi', 'foydalanuvchi_id', v_u));
  end if;
  return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI');
end $$;

-- ───────────── 7. Reysni bitim reestriga yozish (ikkala tomon kompaniya bo'lsa) ─────────────
create or replace function public.t2_yb_bitim_bogla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; b public.t2_yb_bron; y public.t2_yb_yuk; t public.t2_yb_tashuvchi; v_rol text; v_id bigint;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'bitim_bogla'); if v_t is not null then return v_t; end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_rol := public._t2_yb_reys_rol_v1(b, p_actor_id);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if v_rol = 'haydovchi' then return jsonb_build_object('ok', false, 'code', 'PERMISSION_DENIED'); end if;
  if b.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', b.holat); end if;
  select * into y from public.t2_yb_yuk where id = b.yuk_id;
  select * into t from public.t2_yb_tashuvchi where id = b.tashuvchi_id;
  if t.tur <> 'firma' or t.kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'YAKKA_KOMPANIYASIZ'); end if;
  select id into v_id from public.t2_bitim where manba_jadval = 't2_yb_bron' and manba_id = b.id;
  if v_id is null then
    insert into public.t2_bitim (turi, egasi_kompaniya_id, manba_jadval, manba_id, nom, yaratdi_actor_id, operation_id)
    values ('yuk_tashish', y.kompaniya_id, 't2_yb_bron', b.id, left('Перевозка: ' || y.nom || ' (рейс № ' || b.id || ')', 200), p_actor_id, p_operation_id)
    on conflict (manba_jadval, manba_id) do nothing returning id into v_id;
    if v_id is null then select id into v_id from public.t2_bitim where manba_jadval = 't2_yb_bron' and manba_id = b.id; end if;
    insert into public.t2_bitim_tomon (bitim_id, rol, kompaniya_id, holat) values (v_id, 'buyurtmachi', y.kompaniya_id, 'faol'), (v_id, 'ijrochi', t.kompaniya_id, 'faol')
    on conflict do nothing;
  end if;
  insert into public.t2_yb_reys_hujjat as x (bron_id, bitim_id, yangiladi_actor_id) values (b.id, v_id, p_actor_id)
  on conflict (bron_id) do update set bitim_id = excluded.bitim_id, yangilandi = now() where x.bitim_id is distinct from excluded.bitim_id;
  perform public._t2_yb_hodisa(b.yuk_id, b.id, 'bitim_bogla', p_actor_id, jsonb_build_object('bitim_id', v_id));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'bitim_bogla', jsonb_build_object('ok', true, 'bron_id', b.id, 'bitim_id', v_id));
end $$;

-- ───────────── 8. Sverka: davr bo'yicha ikki tomon reyslari (summa hisoblanmaydi — frontend hisob-yadro bilan) ─────────────
-- data: { kompaniya_id, tashuvchi_id, dan, gacha }. kompaniya_id bor — yuk egasi ko'rinishi (procurement.read), aks holda tashuvchi (yakka/dispetcher).
create or replace function public.t2_yb_sverka_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_k bigint := public._t2_yb_son(p_data, 'kompaniya_id')::bigint; v_tsh bigint := public._t2_yb_son(p_data, 'tashuvchi_id')::bigint;
  v_qk bigint := public._t2_yb_son(p_data, 'qarshi_kompaniya_id')::bigint;
  v_dan date := public._t2_yb_sana(p_data, 'dan'); v_gacha date := public._t2_yb_sana(p_data, 'gacha'); t public.t2_yb_tashuvchi; v_rol text;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if v_dan is null or v_gacha is null or v_gacha < v_dan or v_gacha - v_dan > 366 then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if v_tsh is null then return jsonb_build_object('ok', false, 'code', 'TASHUVCHI_KERAK'); end if;
  select * into t from public.t2_yb_tashuvchi where id = v_tsh;
  if not found then return jsonb_build_object('ok', false, 'code', 'YB_TASHUVCHI_YOQ'); end if;
  if v_k is not null then
    if not public.t2_permission_allowed_v2(v_k, p_actor_id, 'procurement.read') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
    v_rol := 'buyurtmachi';
  else
    if not public._t2_yb_tashuvchi_ruxsat(t, p_actor_id) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
    if v_qk is null then return jsonb_build_object('ok', false, 'code', 'QARSHI_TOMON_KERAK'); end if;
    v_k := v_qk; v_rol := 'tashuvchi';
  end if;
  return jsonb_build_object('ok', true, 'rol', v_rol, 'dan', v_dan, 'gacha', v_gacha,
    'buyurtmachi', public._t2_yb_rekvizit_v1(v_k, false),
    'tashuvchi', jsonb_build_object('id', t.id, 'tur', t.tur, 'ism', t.ism, 'kompaniya', case when t.kompaniya_id is not null then public._t2_yb_rekvizit_v1(t.kompaniya_id, false) end),
    'reyslar', coalesce((select jsonb_agg(z order by z.sana, z.bron_id) from (
      select b.id as bron_id, (b.yetkazildi_vaqt at time zone 'Asia/Tashkent')::date as sana, y.nom as yuk, y.a_nom, y.b_nom, y.tonna,
        b.narx_qqs_siz, b.qqs_foiz, b.holat, m.davlat_raqami
      from public.t2_yb_bron b join public.t2_yb_yuk y on y.id = b.yuk_id left join public.t2_yb_mashina m on m.id = b.mashina_id
      where b.tashuvchi_id = t.id and y.kompaniya_id = v_k and b.holat in ('yetkazildi', 'yopildi') and b.yetkazildi_vaqt is not null
        and (b.yetkazildi_vaqt at time zone 'Asia/Tashkent')::date between v_dan and v_gacha
      order by b.yetkazildi_vaqt limit 500) z), '[]'::jsonb));
end $$;

comment on function public.t2_yb_hujjat_ol_v1(bigint, bigint) is 'versiya: texnik. Reys hujjat zanjiri manbalari; pul faqat yuk egasi va tashuvchiga.';
comment on function public.t2_yb_hujjat_saqla_v1(bigint, uuid, jsonb) is 'versiya: texnik. Reys/mashina/haydovchi hujjat maydonlari (bir marta kiritish).';
comment on function public.t2_yb_bitim_bogla_v1(bigint, uuid, jsonb) is 'versiya: texnik. Reysni bitim reestriga yozish (ikkala tomon kompaniya).';
comment on function public.t2_yb_sverka_v1(bigint, jsonb) is 'versiya: texnik. Davr bo''yicha reyslar ro''yxati (sverka), summa hisoblanmaydi.';

do $grant$ declare f text; begin
  foreach f in array array[
    'public._t2_yb_rekvizit_v1(bigint,boolean)', 'public._t2_yb_reys_rol_v1(public.t2_yb_bron,bigint)',
    'public.t2_yb_hujjat_ol_v1(bigint,bigint)', 'public.t2_yb_hujjat_saqla_v1(bigint,uuid,jsonb)',
    'public.t2_yb_bitim_bogla_v1(bigint,uuid,jsonb)', 'public.t2_yb_sverka_v1(bigint,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;
