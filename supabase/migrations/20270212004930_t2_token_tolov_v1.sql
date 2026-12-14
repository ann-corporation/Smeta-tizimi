-- 20270212004930 — TOKEN ONLAYN TO'LOV v1 (Payme Merchant API + Click SHOP API): buyurtma (= mavjud t2_tolov_sorov) + provayder tranzaksiyalari.
-- Mavjudni KENGAYTIRADI, takrorlamaydi: t2_tolov_sorov (buyurtma, holat kutilmoqda/tasdiqlandi/rad/bekor), t2_token_paket (paket narxi),
--   t2_token_harakat (o'zgarmas daftar; 'toldirish', operation_id), t2_tolov_sorov_yarat_v1 (buyurtma yaratish), umumiy audit trigger (t2_audit_toliq_trigger).
-- Pul/token: yangi hisob-kitob YO'Q. Token miqdori = buyurtmadagi token (paketdan); summa = buyurtma summasi (so'm -> tiyin faqat birlik almashtirish x100).
-- Kredit: to'lov bajarilganda daftarga BITTA 'toldirish' qatori (operation_id = md5('<provayder>:<tranzaksiya id>')::uuid, meta.sorov_id) —
--   AYNAN t2_tolov_hal_qil_v1 (qo'lda tasdiq) yozadigan shakl (referal triggeri meta.sorov_id ga tayanadi). t2_token_toldir_v1 ishlatilmadi:
--   u faqat superadmin aktorga, meta siz yozadi — provayder callbackida aktor yo'q. Qo'lda tasdiq bilan IKKI MARTA kredit bo'lmaydi (buyurtma qatori qulflanadi, holat tekshiriladi).
-- Bekor qilish BAJARILGANDAN KEYIN: daftarda 'toldirish' ni qaytaradigan mavjud funksiya YO'Q (t2_token_qaytar_v1 faqat 'sarf' uchun) — yangi pul funksiyasi
--   YOZILMADI: Payme CancelTransaction bajarilgan tranzaksiyada -31007 qaytaradi, so'rov auditga yoziladi; qaytarish — superadmin qo'lda ('tuzatish', bogliq_operation_id).
-- Narx: paketlar t2_token_paket da, placeholder=true (egasi haqiqiy narxni qo'yguncha onlayn buyurtma YARATILMAYDI). Barcha funksiyalar FAQAT service_role.
begin;

-- ═══ 1. Paket: placeholder belgisi (egasi haqiqiy narxni qo'yadi) ═══
alter table public.t2_token_paket add column if not exists placeholder boolean not null default true;
alter table public.t2_token_paket add column if not exists narx_belgilandi timestamptz;
comment on column public.t2_token_paket.placeholder is 'true: narx vaqtinchalik (egasi tasdiqlamagan) — onlayn (Payme/Click) buyurtma yaratilmaydi. t2_token_tolov_paket_narx_v1 bilan false qilinadi.';

-- ═══ 2. Provayder tranzaksiyalari (holat mashinasi: yaratildi -> bajarildi | bekor; boshqa o'tish YO'Q) ═══
create table if not exists public.t2_token_tolov_tranzaksiya (
  id bigint generated always as identity primary key,
  sorov_id bigint not null references public.t2_tolov_sorov(id) on delete restrict,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete restrict,
  provayder text not null check (provayder in ('payme', 'click')),
  tashqi_id text not null check (length(tashqi_id) between 1 and 100),
  holat text not null default 'yaratildi' check (holat in ('yaratildi', 'bajarildi', 'bekor')),
  summa_tiyin bigint not null check (summa_tiyin > 0),
  provayder_vaqt_ms bigint,
  yaratildi_ms bigint not null,
  bajarildi_ms bigint,
  bekor_ms bigint,
  sabab integer,
  provayder_hujjat text,
  operation_id uuid,
  yaratildi timestamptz not null default now(),
  constraint t2_token_tolov_tr_tashqi_uq unique (provayder, tashqi_id),
  constraint t2_token_tolov_tr_holat_vaqt check ((holat <> 'bajarildi' or bajarildi_ms is not null) and (holat <> 'bekor' or bekor_ms is not null)));
create unique index if not exists t2_token_tolov_tr_faol_uq on public.t2_token_tolov_tranzaksiya(sorov_id) where holat in ('yaratildi', 'bajarildi');
create index if not exists t2_token_tolov_tr_vaqt_idx on public.t2_token_tolov_tranzaksiya(provayder, yaratildi_ms);
create index if not exists t2_token_tolov_tr_komp_idx on public.t2_token_tolov_tranzaksiya(kompaniya_id);
alter table public.t2_token_tolov_tranzaksiya enable row level security;
revoke all on public.t2_token_tolov_tranzaksiya from anon, authenticated;

create or replace function public._t2_token_tolov_tr_trg() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'TOLOV_TRANZAKSIYA_OCHIRILMAYDI'; end if;
  if tg_op = 'UPDATE' then
    if new.sorov_id is distinct from old.sorov_id or new.kompaniya_id is distinct from old.kompaniya_id or new.provayder is distinct from old.provayder
       or new.tashqi_id is distinct from old.tashqi_id or new.summa_tiyin is distinct from old.summa_tiyin or new.yaratildi_ms is distinct from old.yaratildi_ms then
      raise exception 'TOLOV_TRANZAKSIYA_OZGARMAS_MAYDON';
    end if;
    if not (old.holat = 'yaratildi' and new.holat in ('bajarildi', 'bekor')) and new.holat is distinct from old.holat then
      raise exception 'TOLOV_HOLAT_NOMUMKIN: % -> %', old.holat, new.holat;
    end if;
    if old.holat <> 'yaratildi' and (new.bajarildi_ms is distinct from old.bajarildi_ms or new.bekor_ms is distinct from old.bekor_ms or new.operation_id is distinct from old.operation_id) then
      raise exception 'TOLOV_YAKUNIY_HOLAT_OZGARMAYDI';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists t2_token_tolov_tr_holat on public.t2_token_tolov_tranzaksiya;
create trigger t2_token_tolov_tr_holat before update or delete on public.t2_token_tolov_tranzaksiya for each row execute function public._t2_token_tolov_tr_trg();
-- Har yozuv auditga (oldin/keyin) — mavjud umumiy trigger; aktor: t2.kim (funksiyalar o'rnatadi).
drop trigger if exists t2_audit_toliq on public.t2_token_tolov_tranzaksiya;
create trigger t2_audit_toliq after insert or update or delete on public.t2_token_tolov_tranzaksiya for each row execute function public.t2_audit_toliq_trigger('token_tolov_tranzaksiya');

-- ═══ 3. Yordamchilar ═══
create or replace function public._t2_token_tolov_ms() returns bigint language sql volatile set search_path = public, pg_temp as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

/* so'm (numeric 14,2) -> tiyin: faqat birlik almashtirish (x100), butun son. */
create or replace function public._t2_token_tolov_tiyin_v1(p_som numeric) returns bigint language sql immutable set search_path = public, pg_temp as $$
  select round(p_som * 100)::bigint $$;

/* Buyurtma tekshiruvi (qulfsiz o'qish; yozuvchi funksiyalar avval buyurtmani qulflaydi). null = to'lash mumkin. */
create or replace function public._t2_token_tolov_sorov_kod_v1(p_order bigint, p_usul text, p_tiyin bigint) returns text
language plpgsql stable set search_path = public, pg_temp as $$
declare s public.t2_tolov_sorov%rowtype;
begin
  if p_order is null then return 'ORDER_YOQ'; end if;
  select * into s from public.t2_tolov_sorov where id = p_order;
  if not found or s.usul <> p_usul then return 'ORDER_YOQ'; end if;
  if s.holat = 'tasdiqlandi' then return 'TOLANGAN'; end if;
  if s.holat <> 'kutilmoqda' then return 'BEKOR'; end if;
  if p_tiyin is distinct from public._t2_token_tolov_tiyin_v1(s.summa_som) then return 'SUMMA_NOTOGRI'; end if;
  return null;
end $$;

create or replace function public._t2_token_tolov_tr_json_v1(t public.t2_token_tolov_tranzaksiya) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'tr', t.id::text, 'tashqi_id', t.tashqi_id, 'sorov_id', t.sorov_id, 'holat', t.holat, 'summa_tiyin', t.summa_tiyin,
    'provayder_vaqt_ms', t.provayder_vaqt_ms, 'yaratildi_ms', t.yaratildi_ms, 'bajarildi_ms', coalesce(t.bajarildi_ms, 0), 'bekor_ms', coalesce(t.bekor_ms, 0), 'sabab', t.sabab) $$;

/* Buyurtma (t2_tolov_sorov) egasi — to'lov domeni: holatni FAQAT shu nomli funksiyalar yozadi (domen shartnomasi, AGENTS §6.6). */
create or replace function public._t2_tolov_sorov_holat_yoz_v1(p_sorov_id bigint, p_holat text, p_sabab text, p_tashqi_id text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.t2_tolov_sorov set holat = p_holat, hal_qilindi = now(), kim_hal_qildi = null, tashqi_id = coalesce(p_tashqi_id, tashqi_id), sabab = left(p_sabab, 300) where id = p_sorov_id;
end $$;

/* Tashlab ketilgan onlayn buyurtmalar (24 soat, faol tranzaksiyasiz) yopiladi — «kutilayotgan juda ko'p» chegarasi to'lmasin. */
create or replace function public._t2_tolov_sorov_eskirt_v1(p_kompaniya_id bigint) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  with y as (
    update public.t2_tolov_sorov s set holat = 'bekor', hal_qilindi = now(), sabab = 'onlayn buyurtma muddati tugadi'
     where s.kompaniya_id = p_kompaniya_id and s.usul in ('payme', 'click') and s.holat = 'kutilmoqda' and s.yaratildi < now() - interval '24 hours'
       and not exists (select 1 from public.t2_token_tolov_tranzaksiya t where t.sorov_id = s.id and t.holat in ('yaratildi', 'bajarildi'))
    returning 1)
  select count(*) into v_n from y;
  return v_n;
end $$;

/* Kredit: daftarga BITTA 'toldirish' (idempotent: operation_id). Buyurtma 'tasdiqlandi' ga o'tadi (to'lov domeni funksiyasi orqali). Chaqiruvchi buyurtmani qulflagan bo'lishi shart. */
create or replace function public._t2_token_tolov_kredit_v1(p_sorov_id bigint, p_provayder text, p_tashqi_id text, p_op uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_tolov_sorov%rowtype;
begin
  select * into s from public.t2_tolov_sorov where id = p_sorov_id;
  insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, izoh, meta, operation_id)
  values (s.kompaniya_id, s.foydalanuvchi_id, s.token, 'toldirish',
    format('Toʻlov #%s: %s soʻm (%s)', s.id, s.summa_som, s.usul),
    jsonb_build_object('sorov_id', s.id, 'summa_som', s.summa_som, 'usul', s.usul, 'paket', s.paket_kod, 'provayder', p_provayder, 'tashqi_id', p_tashqi_id),
    p_op)
  on conflict (operation_id) do nothing;
  perform public._t2_tolov_sorov_holat_yoz_v1(s.id, 'tasdiqlandi', p_provayder || ' tranzaksiya ' || p_tashqi_id, p_tashqi_id);
end $$;

-- ═══ 4. Buyurtma yaratish / holat / paket narxi (veb-sessiya aktori) ═══
create or replace function public.t2_token_tolov_onlayn_yarat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_paket_kod text, p_usul text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p public.t2_token_paket%rowtype; v_r jsonb; v_s public.t2_tolov_sorov%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_usul not in ('payme', 'click') then return jsonb_build_object('ok', false, 'code', 'USUL_NOTOGRI'); end if;
  select * into v_p from public.t2_token_paket where kod = p_paket_kod and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'PAKET_YOQ'); end if;
  if v_p.placeholder then return jsonb_build_object('ok', false, 'code', 'PAKET_NARX_PLACEHOLDER', 'xabar', 'Paket narxi hali tasdiqlanmagan'); end if;
  perform public._t2_tolov_sorov_eskirt_v1(p_kompaniya_id);
  v_r := public.t2_tolov_sorov_yarat_v1(p_actor_id, p_kompaniya_id, p_paket_kod, p_usul, null, p_operation_id);
  if coalesce((v_r->>'ok')::boolean, false) is not true then return v_r; end if;
  select * into v_s from public.t2_tolov_sorov where id = (v_r->>'sorov_id')::bigint;
  return v_r || jsonb_build_object('summa_som', v_s.summa_som, 'summa_tiyin', public._t2_token_tolov_tiyin_v1(v_s.summa_som), 'token', v_s.token, 'usul', v_s.usul, 'holat', v_s.holat);
end $$;

/* Qaytish sahifasi: buyurtma holati (faqat kompaniya a'zosi). */
create or replace function public.t2_token_tolov_holat_v1(p_actor_id bigint, p_sorov_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_tolov_sorov%rowtype; v_tr text;
begin
  select * into s from public.t2_tolov_sorov where id = p_sorov_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(s.kompaniya_id, p_actor_id);
  select t.holat into v_tr from public.t2_token_tolov_tranzaksiya t where t.sorov_id = s.id order by t.id desc limit 1;
  return jsonb_build_object('ok', true, 'sorov_id', s.id, 'holat', s.holat, 'usul', s.usul, 'token', s.token, 'summa_som', s.summa_som,
    'tranzaksiya_holat', v_tr, 'balans', public.t2_token_balans(s.kompaniya_id));
end $$;

/* Paketlar: placeholder holati (UI «narx tasdiqlanmagan» ko'rsatadi). Aktorsiz — faqat kod va belgi. */
create or replace function public.t2_token_tolov_paket_holat_v1() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('kod', kod, 'placeholder', placeholder) order by tartib), '[]'::jsonb) from public.t2_token_paket where faol $$;

/* Egasi: haqiqiy paket narxi (placeholder=false). Eski/yangi qiymat auditda. */
create or replace function public.t2_token_tolov_paket_narx_v1(p_actor_id bigint, p_kod text, p_token numeric, p_narx_som numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ak bigint; v_e public.t2_token_paket%rowtype;
begin
  v_ak := public._t2_boshqaruv_tekshir(p_actor_id);
  select * into v_e from public.t2_token_paket where kod = p_kod for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p_token is null or p_token <= 0 or p_narx_som is null or p_narx_som <= 0 then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  update public.t2_token_paket set token = p_token, narx_som = p_narx_som, placeholder = false, narx_belgilandi = now() where kod = p_kod;
  perform public.t2_audit_yoz(v_ak, 'token_paket_narx', 'boshqaruv', null,
    format('paket=%s token %s->%s narx_som %s->%s placeholder %s->false', p_kod, v_e.token, p_token, v_e.narx_som, p_narx_som, v_e.placeholder), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

-- ═══ 5. Payme Merchant API ═══
-- Kodlar (TS ularni Payme xato kodlariga o'giradi): ORDER_YOQ -31050, TOLANGAN/BEKOR -31051, ORDER_BAND -31099, SUMMA_NOTOGRI -31001,
-- TR_YOQ -31003, BEKOR_MUMKIN_EMAS -31007, BAJARIB_BOLMAYDI -31008.
create or replace function public.t2_token_payme_tekshir_v1(p_order bigint, p_tiyin bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kod text;
begin
  v_kod := public._t2_token_tolov_sorov_kod_v1(p_order, 'payme', p_tiyin);
  if v_kod is not null then return jsonb_build_object('ok', false, 'code', v_kod); end if;
  return jsonb_build_object('ok', true, 'allow', true);
end $$;

create or replace function public.t2_token_payme_yarat_v1(p_id text, p_vaqt bigint, p_order bigint, p_tiyin bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tx public.t2_token_tolov_tranzaksiya%rowtype; v_s public.t2_tolov_sorov%rowtype; v_now bigint := public._t2_token_tolov_ms(); v_kod text;
begin
  if coalesce(p_id, '') = '' or p_order is null or p_tiyin is null then return jsonb_build_object('ok', false, 'code', 'SOROV_NOTOGRI'); end if;
  perform set_config('t2.kim', 'provayder:payme', true);
  select * into v_s from public.t2_tolov_sorov where id = p_order for update;
  select * into v_tx from public.t2_token_tolov_tranzaksiya where provayder = 'payme' and tashqi_id = p_id;
  if found then
    if v_tx.sorov_id <> p_order then return jsonb_build_object('ok', false, 'code', 'ORDER_BAND'); end if;
    if v_tx.holat <> 'yaratildi' then return jsonb_build_object('ok', false, 'code', 'BAJARIB_BOLMAYDI'); end if;
    if v_now - v_tx.yaratildi_ms > 43200000 then   -- 12 soat: muddati o'tgan (sabab 4)
      update public.t2_token_tolov_tranzaksiya set holat = 'bekor', bekor_ms = v_now, sabab = 4 where id = v_tx.id;
      return jsonb_build_object('ok', false, 'code', 'BAJARIB_BOLMAYDI');
    end if;
    return public._t2_token_tolov_tr_json_v1(v_tx);
  end if;
  v_kod := public._t2_token_tolov_sorov_kod_v1(p_order, 'payme', p_tiyin);
  if v_kod is not null then return jsonb_build_object('ok', false, 'code', v_kod); end if;
  if exists (select 1 from public.t2_token_tolov_tranzaksiya t where t.sorov_id = p_order and t.holat in ('yaratildi', 'bajarildi')) then
    return jsonb_build_object('ok', false, 'code', 'ORDER_BAND');
  end if;
  insert into public.t2_token_tolov_tranzaksiya(sorov_id, kompaniya_id, provayder, tashqi_id, summa_tiyin, provayder_vaqt_ms, yaratildi_ms)
  values (p_order, v_s.kompaniya_id, 'payme', p_id, p_tiyin, p_vaqt, v_now) returning * into v_tx;
  return public._t2_token_tolov_tr_json_v1(v_tx);
end $$;

create or replace function public.t2_token_payme_bajar_v1(p_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tx public.t2_token_tolov_tranzaksiya%rowtype; v_s public.t2_tolov_sorov%rowtype; v_now bigint := public._t2_token_tolov_ms();
begin
  perform set_config('t2.kim', 'provayder:payme', true);
  select * into v_tx from public.t2_token_tolov_tranzaksiya where provayder = 'payme' and tashqi_id = p_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TR_YOQ'); end if;
  select * into v_s from public.t2_tolov_sorov where id = v_tx.sorov_id for update;      -- avval buyurtma, keyin tranzaksiya (qulf tartibi)
  select * into v_tx from public.t2_token_tolov_tranzaksiya where id = v_tx.id for update;
  if v_tx.holat = 'bajarildi' then return public._t2_token_tolov_tr_json_v1(v_tx); end if;       -- takror: o'sha javob, kredit YO'Q
  if v_tx.holat <> 'yaratildi' then return jsonb_build_object('ok', false, 'code', 'BAJARIB_BOLMAYDI'); end if;
  if v_now - v_tx.yaratildi_ms > 43200000 then
    update public.t2_token_tolov_tranzaksiya set holat = 'bekor', bekor_ms = v_now, sabab = 4 where id = v_tx.id;
    return jsonb_build_object('ok', false, 'code', 'BAJARIB_BOLMAYDI');
  end if;
  if v_s.holat <> 'kutilmoqda' or v_tx.summa_tiyin <> public._t2_token_tolov_tiyin_v1(v_s.summa_som) then return jsonb_build_object('ok', false, 'code', 'BAJARIB_BOLMAYDI'); end if;
  perform public._t2_token_tolov_kredit_v1(v_s.id, 'payme', v_tx.tashqi_id, md5('payme:' || v_tx.tashqi_id)::uuid);
  update public.t2_token_tolov_tranzaksiya set holat = 'bajarildi', bajarildi_ms = v_now, operation_id = md5('payme:' || v_tx.tashqi_id)::uuid where id = v_tx.id returning * into v_tx;
  return public._t2_token_tolov_tr_json_v1(v_tx);
end $$;

create or replace function public.t2_token_payme_bekor_v1(p_id text, p_sabab integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tx public.t2_token_tolov_tranzaksiya%rowtype; v_now bigint := public._t2_token_tolov_ms();
begin
  perform set_config('t2.kim', 'provayder:payme', true);
  select * into v_tx from public.t2_token_tolov_tranzaksiya where provayder = 'payme' and tashqi_id = p_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TR_YOQ'); end if;
  perform 1 from public.t2_tolov_sorov where id = v_tx.sorov_id for update;
  select * into v_tx from public.t2_token_tolov_tranzaksiya where id = v_tx.id for update;
  if v_tx.holat = 'bekor' then return public._t2_token_tolov_tr_json_v1(v_tx); end if;
  if v_tx.holat = 'bajarildi' then
    -- Daftarda 'toldirish' ni qaytaradigan mavjud funksiya yo'q (yangi pul funksiyasi yozilmaydi): rad + audit; qaytarishni superadmin qo'lda qiladi.
    perform public.t2_audit_yoz(v_tx.kompaniya_id, 'tolov_bekor_rad', 'token', null,
      format('payme tr=%s sorov=%s summa_tiyin=%s: bajarilgan to''lov bekor so''raldi (sabab %s) — qo''lda qaytarish kerak', v_tx.tashqi_id, v_tx.sorov_id, v_tx.summa_tiyin, p_sabab), 'provayder:payme', null);
    return jsonb_build_object('ok', false, 'code', 'BEKOR_MUMKIN_EMAS');
  end if;
  update public.t2_token_tolov_tranzaksiya set holat = 'bekor', bekor_ms = v_now, sabab = p_sabab where id = v_tx.id returning * into v_tx;
  return public._t2_token_tolov_tr_json_v1(v_tx);
end $$;

create or replace function public.t2_token_payme_holat_v1(p_id text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_tx public.t2_token_tolov_tranzaksiya%rowtype;
begin
  select * into v_tx from public.t2_token_tolov_tranzaksiya where provayder = 'payme' and tashqi_id = p_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TR_YOQ'); end if;
  return public._t2_token_tolov_tr_json_v1(v_tx);
end $$;

create or replace function public.t2_token_payme_royxat_v1(p_from bigint, p_to bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'tranzaksiyalar', coalesce(jsonb_agg(public._t2_token_tolov_tr_json_v1(t) order by t.yaratildi_ms, t.id), '[]'::jsonb))
    from public.t2_token_tolov_tranzaksiya t where t.provayder = 'payme' and t.yaratildi_ms between p_from and p_to $$;

-- ═══ 6. Click SHOP API (Prepare / Complete) ═══
-- Kodlar: ORDER_YOQ -5, SUMMA_NOTOGRI -2, TOLANGAN -4, BEKOR/BEKOR_QILINDI -9, TR_YOQ -6.
create or replace function public.t2_token_click_tayyorla_v1(p_click_trans_id text, p_paydoc text, p_order bigint, p_tiyin bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tx public.t2_token_tolov_tranzaksiya%rowtype; v_s public.t2_tolov_sorov%rowtype; v_now bigint := public._t2_token_tolov_ms(); v_kod text;
begin
  if coalesce(p_click_trans_id, '') = '' or p_order is null or p_tiyin is null then return jsonb_build_object('ok', false, 'code', 'SOROV_NOTOGRI'); end if;
  perform set_config('t2.kim', 'provayder:click', true);
  select * into v_s from public.t2_tolov_sorov where id = p_order for update;
  select * into v_tx from public.t2_token_tolov_tranzaksiya where provayder = 'click' and tashqi_id = p_click_trans_id;
  if found then
    if v_tx.sorov_id <> p_order then return jsonb_build_object('ok', false, 'code', 'ORDER_YOQ'); end if;
    if v_tx.holat = 'bajarildi' then return jsonb_build_object('ok', false, 'code', 'TOLANGAN'); end if;
    if v_tx.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'BEKOR'); end if;
    if v_tx.summa_tiyin <> p_tiyin then return jsonb_build_object('ok', false, 'code', 'SUMMA_NOTOGRI'); end if;
    return public._t2_token_tolov_tr_json_v1(v_tx);                                 -- takror Prepare: o'sha prepare id
  end if;
  v_kod := public._t2_token_tolov_sorov_kod_v1(p_order, 'click', p_tiyin);
  if v_kod is not null then return jsonb_build_object('ok', false, 'code', v_kod); end if;
  -- Avvalgi tugallanmagan (Prepare dan keyin Complete kelmagan) urinish yopiladi: foydalanuvchi qayta to'laydi.
  update public.t2_token_tolov_tranzaksiya set holat = 'bekor', bekor_ms = v_now, sabab = 4 where sorov_id = p_order and holat = 'yaratildi';
  insert into public.t2_token_tolov_tranzaksiya(sorov_id, kompaniya_id, provayder, tashqi_id, summa_tiyin, yaratildi_ms, provayder_hujjat)
  values (p_order, v_s.kompaniya_id, 'click', p_click_trans_id, p_tiyin, v_now, left(p_paydoc, 100)) returning * into v_tx;
  return public._t2_token_tolov_tr_json_v1(v_tx);
end $$;

create or replace function public.t2_token_click_yakunla_v1(p_click_trans_id text, p_prepare_id bigint, p_order bigint, p_tiyin bigint, p_click_xato integer) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tx public.t2_token_tolov_tranzaksiya%rowtype; v_s public.t2_tolov_sorov%rowtype; v_now bigint := public._t2_token_tolov_ms();
begin
  perform set_config('t2.kim', 'provayder:click', true);
  select * into v_tx from public.t2_token_tolov_tranzaksiya where provayder = 'click' and tashqi_id = p_click_trans_id;
  if not found or v_tx.id is distinct from p_prepare_id or v_tx.sorov_id is distinct from p_order then return jsonb_build_object('ok', false, 'code', 'TR_YOQ'); end if;
  select * into v_s from public.t2_tolov_sorov where id = v_tx.sorov_id for update;
  select * into v_tx from public.t2_token_tolov_tranzaksiya where id = v_tx.id for update;
  if v_tx.summa_tiyin <> p_tiyin then return jsonb_build_object('ok', false, 'code', 'SUMMA_NOTOGRI'); end if;
  if v_tx.holat = 'bajarildi' then return jsonb_build_object('ok', false, 'code', 'TOLANGAN'); end if;  -- takror Complete: kredit YO'Q
  if v_tx.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'BEKOR'); end if;
  if coalesce(p_click_xato, 0) < 0 then
    update public.t2_token_tolov_tranzaksiya set holat = 'bekor', bekor_ms = v_now, sabab = p_click_xato where id = v_tx.id;
    return jsonb_build_object('ok', false, 'code', 'BEKOR');
  end if;
  if v_s.holat <> 'kutilmoqda' then return jsonb_build_object('ok', false, 'code', case when v_s.holat = 'tasdiqlandi' then 'TOLANGAN' else 'BEKOR' end); end if;
  perform public._t2_token_tolov_kredit_v1(v_s.id, 'click', v_tx.tashqi_id, md5('click:' || v_tx.tashqi_id)::uuid);
  update public.t2_token_tolov_tranzaksiya set holat = 'bajarildi', bajarildi_ms = v_now, operation_id = md5('click:' || v_tx.tashqi_id)::uuid where id = v_tx.id returning * into v_tx;
  return public._t2_token_tolov_tr_json_v1(v_tx);
end $$;

-- ═══ 7. Huquqlar — faqat service_role ═══
do $do$
declare f text;
begin
  foreach f in array array[
    'public._t2_token_tolov_tr_trg()', 'public._t2_token_tolov_ms()', 'public._t2_token_tolov_tiyin_v1(numeric)', 'public._t2_token_tolov_sorov_kod_v1(bigint, text, bigint)',
    'public._t2_token_tolov_tr_json_v1(public.t2_token_tolov_tranzaksiya)', 'public._t2_token_tolov_kredit_v1(bigint, text, text, uuid)',
    'public._t2_tolov_sorov_holat_yoz_v1(bigint, text, text, text)', 'public._t2_tolov_sorov_eskirt_v1(bigint)',
    'public.t2_token_tolov_onlayn_yarat_v1(bigint, bigint, text, text, uuid)', 'public.t2_token_tolov_holat_v1(bigint, bigint)', 'public.t2_token_tolov_paket_holat_v1()',
    'public.t2_token_tolov_paket_narx_v1(bigint, text, numeric, numeric)',
    'public.t2_token_payme_tekshir_v1(bigint, bigint)', 'public.t2_token_payme_yarat_v1(text, bigint, bigint, bigint)', 'public.t2_token_payme_bajar_v1(text)',
    'public.t2_token_payme_bekor_v1(text, integer)', 'public.t2_token_payme_holat_v1(text)', 'public.t2_token_payme_royxat_v1(bigint, bigint)',
    'public.t2_token_click_tayyorla_v1(text, text, bigint, bigint)', 'public.t2_token_click_yakunla_v1(text, bigint, bigint, bigint, integer)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f not like 'public.\_%' then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $do$;

commit;
