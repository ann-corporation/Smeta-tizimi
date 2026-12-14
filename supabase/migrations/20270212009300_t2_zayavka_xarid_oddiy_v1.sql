-- Xarid oddiy yo'li (egasi 2026-12-13/14: «oson va qulaylikka e'tibor berilsin; bugalterda ham, oddiy ishchida ham ishi bitsin;
-- sodda, aniq, to'g'ri yechim»). Mavjud zayavka (t2_erp_taminot), sklad (t2_skladga_yozish / t2_sklad_harakat) va material izi
-- (20270212009200: MJSh kirim tasdig'i) O'ZGARTIRILMAYDI — ular ustiga to'rt rol uchun bitta oddiy zanjir:
--
--   prorab «Material kerak» (procurement.write)  ->  ta'minotchi/rahbar «Tasdiqlash» (procurement.approve)
--   ->  ta'minotchi «Sotib oldim» (procurement.write; yetkazuvchi tizimda bo'lishi SHART EMAS — nomi yoziladi, kontragent ixtiyoriy)
--   ->  obyekt «Keldi» (warehouse.receive; mavjud t2_skladga_yozish orqali obyekt kirimi, material izi MJSh tasdig'iga tushadi)
--   ->  buxgalter «To'landi» belgisi (accounting.write).
--
-- Nega kerak: prodda zayavka holatini faqat erp_amal (control.company.write — admin) o'zgartirardi, buyurtma (t2_buyurtma) esa faqat
-- tizimga ULANGAN yetkazuvchi kompaniya bilan ishlaydi (aloqa_id NOT NULL). Bozordagi oddiy yetkazuvchidan xarid yozib bo'lmasdi,
-- shuning uchun modul ishlatilmagan. Bu migratsiya ikkalasiga ham tegmaydi: zayavka holati faqat mavjud
-- t2_procurement_request_transition orqali (o'tish matritsasi, versiya, idempotentlik o'sha yerda) o'zgaradi.
--
-- Pul: narx — bir birlik narxi QQS SIZ, NULL = noma'lum (0 emas). QQS stavkasi faqat yozib qo'yiladi, hisoblanmaydi.
-- «To'landi» — buxgalter belgisi, pul harakati EMAS: to'lov/kassa yozuvi buxgalteriya modulining o'z funksiyalarida qoladi
-- (ikki marta hisoblanmasin). Rollar ro'yxati qattiq yozilmaydi — faqat capability (t2_require_permission_v2).

-- ===================================================================== 1. Jadval
create table if not exists public.t2_zayavka_xarid (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  zayavka_id bigint not null references public.t2_erp_taminot(id) on delete restrict,
  obyekt_id bigint not null references public.t2_obyekt(id),
  nomi text not null check (length(btrim(nomi)) between 1 and 300),
  birligi text not null check (length(btrim(birligi)) between 1 and 30),
  miqdor numeric not null check (miqdor > 0),
  narx numeric check (narx is null or narx >= 0),
  qqs_foiz numeric check (qqs_foiz is null or (qqs_foiz >= 0 and qqs_foiz <= 100)),
  yetkazuvchi text not null check (length(btrim(yetkazuvchi)) between 1 and 200),
  kontragent_id bigint references public.t2_kontragent(id),
  izoh text check (izoh is null or length(izoh) <= 1000),
  holat text not null default 'olindi' check (holat in ('olindi', 'keldi', 'bekor')),
  tolov_holat text not null default 'tolanmagan' check (tolov_holat in ('tolanmagan', 'tolandi')),
  oldi bigint not null,
  olindi timestamptz not null default now(),
  keldi_miqdor numeric check (keldi_miqdor is null or keldi_miqdor > 0),
  keldi_kim bigint,
  keldi_vaqt timestamptz,
  sklad_harakat_id bigint references public.t2_sklad_harakat(id),
  tolagan bigint,
  tolandi timestamptz,
  tolov_izoh text check (tolov_izoh is null or length(tolov_izoh) <= 1000),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 1000),
  operation_id uuid not null,
  constraint t2_zayavka_xarid_op_uq unique (kompaniya_id, operation_id),
  constraint t2_zayavka_xarid_keldi_shape check (holat <> 'keldi' or (keldi_miqdor is not null and keldi_kim is not null and sklad_harakat_id is not null))
);
create index if not exists t2_zayavka_xarid_zayavka_ix on public.t2_zayavka_xarid(zayavka_id);
create index if not exists t2_zayavka_xarid_navbat_ix on public.t2_zayavka_xarid(kompaniya_id, holat, tolov_holat);

alter table public.t2_zayavka_xarid enable row level security;
revoke all on public.t2_zayavka_xarid from public, anon, authenticated;
comment on table public.t2_zayavka_xarid is
  'Zayavka bo''yicha oddiy xarid (yetkazuvchi tizimda bo''lishi shart emas): sotib oldim -> keldi (obyekt kirimi) -> to''landi belgisi. Faqat t2_zayavka_* funksiyalari yozadi. Narx QQS siz, NULL = noma''lum.';

-- ===================================================================== 2. Ichki yordamchilar
-- Takroriy chaqiruv: bir xil operation_id + bir xil buyruq bo'lsa oldingi natija qaytadi (t2_usta_zayavka_v1 bilan bir xil jurnal).
create or replace function public._t2_zayavka_takror(p_operation_id uuid, p_actor_id bigint, p_buyruq text)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v public.t2_onboarding_command_log;
begin
  select * into v from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if not found then return null; end if;
  if v.command <> p_buyruq or v.actor_id <> p_actor_id then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
  return v.natija || jsonb_build_object('takror', true);
end $function$;

create or replace function public._t2_zayavka_jurnal(p_operation_id uuid, p_actor_id bigint, p_buyruq text, p_natija jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, p_buyruq, p_natija);
  return p_natija;
end $function$;

-- ===================================================================== 3. Prorab: «Material kerak»
-- Yangi zayavka darhol 'submitted' (tasdiqlashga) holatda — qoralama bosqichi yo'q. Usta uchun mavjud t2_usta_zayavka_v1 qoladi.
create or replace function public.t2_zayavka_sorov_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_nomi text,
  p_miqdor numeric, p_birligi text, p_kerak_sana date, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; v_id bigint; v_nomi text := nullif(btrim(coalesce(p_nomi, '')), ''); v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_zayavka_takror(p_operation_id, p_actor_id, 'zayavka_sorov_v1');
  if v_prev is not null then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  if v_nomi is null or length(v_nomi) > 300 or p_miqdor is null or p_miqdor <= 0 then
    return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_NOTOGRI'); end if;
  if length(coalesce(v_izoh, '')) > 500 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  insert into public.t2_erp_taminot (kompaniya_id, obyekt_id, item_text, requested_qty, unit, required_date, note, status, requested_by,
      delivered_qty, operation_id, version)
    values (p_kompaniya_id, p_obyekt_id, v_nomi, p_miqdor, nullif(left(btrim(coalesce(p_birligi, '')), 30), ''), p_kerak_sana, v_izoh,
      'submitted', 'actor:' || p_actor_id, 0, p_operation_id, 1)
    returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_sorov', 'taminot', p_obyekt_id,
    format('zayavka=%s; miqdor=%s; actor_id=%s', v_id, p_miqdor, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_sorov_v1', jsonb_build_object('ok', true, 'id', v_id, 'holat', 'submitted'));
end $function$;

-- ===================================================================== 4. Ta'minotchi / rahbar: «Tasdiqlash» yoki «Rad etish»
create or replace function public.t2_zayavka_tasdiq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_zayavka_id bigint, p_qaror text,
  p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; z public.t2_erp_taminot; r jsonb; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_zayavka_takror(p_operation_id, p_actor_id, 'zayavka_tasdiq_v1');
  if v_prev is not null then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.approve');
  if p_qaror not in ('tasdiq', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  if p_qaror = 'rad' and v_izoh is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if length(coalesce(v_izoh, '')) > 300 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  select * into z from public.t2_erp_taminot where id = p_zayavka_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
  if z.status <> 'submitted' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', z.status); end if;
  r := public.t2_procurement_request_transition(p_kompaniya_id, z.id, z.version, case p_qaror when 'tasdiq' then 'approved' else 'cancelled' end,
    p_operation_id, 'actor:' || p_actor_id, null);
  if p_qaror = 'rad' then
    update public.t2_erp_taminot set note = left(coalesce(note || E'\n', '') || 'Rad etildi: ' || v_izoh, 1000) where id = z.id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_' || p_qaror, 'taminot', z.obyekt_id,
    format('zayavka=%s; izoh=%s; actor_id=%s', z.id, coalesce(v_izoh, '-'), p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_tasdiq_v1',
    jsonb_build_object('ok', true, 'id', z.id, 'holat', r->>'status'));
end $function$;

-- ===================================================================== 5. Ta'minotchi: «Sotib oldim»
-- Bir zayavka bir necha xarid bilan yopilishi mumkin (qismlab). Miqdor qolgan (so'ralgan - bekor qilinmagan xaridlar) dan oshmaydi.
-- Zayavka 'approved' bo'lsa -> 'procurement' -> 'ordered' (mavjud matritsa bo'yicha ikki qadam), 'procurement' bo'lsa -> 'ordered'.
create or replace function public.t2_zayavka_xarid_oldim_v1(p_actor_id bigint, p_kompaniya_id bigint, p_zayavka_id bigint, p_miqdor numeric,
  p_narx numeric, p_qqs_foiz numeric, p_yetkazuvchi text, p_kontragent_id bigint, p_birligi text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare z public.t2_erp_taminot; x public.t2_zayavka_xarid; v_olingan numeric; v_qolgan numeric; v_holat text; v_ver int;
  v_yetk text := nullif(btrim(coalesce(p_yetkazuvchi, '')), ''); v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
  v_birlik text;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  select * into x from public.t2_zayavka_xarid where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if x.zayavka_id <> p_zayavka_id or x.miqdor <> p_miqdor then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'xarid_id', x.id);
  end if;
  if p_miqdor is null or p_miqdor <= 0 then return jsonb_build_object('ok', false, 'code', 'MIQDOR_NOTOGRI'); end if;
  if p_narx is not null and p_narx < 0 then return jsonb_build_object('ok', false, 'code', 'NARX_NOTOGRI'); end if;
  if p_qqs_foiz is not null and (p_qqs_foiz < 0 or p_qqs_foiz > 100) then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI'); end if;
  if v_yetk is null or length(v_yetk) > 200 then return jsonb_build_object('ok', false, 'code', 'YETKAZUVCHI_KERAK'); end if;
  if length(coalesce(v_izoh, '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  if p_kontragent_id is not null and not exists (select 1 from public.t2_kontragent k where k.id = p_kontragent_id and k.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'KONTRAGENT_BEGONA'); end if;

  select * into z from public.t2_erp_taminot where id = p_zayavka_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
  if z.status not in ('approved', 'procurement', 'ordered', 'partially_delivered') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', z.status); end if;
  v_birlik := coalesce(nullif(left(btrim(coalesce(p_birligi, '')), 30), ''), nullif(btrim(coalesce(z.unit, '')), ''));
  if v_birlik is null then return jsonb_build_object('ok', false, 'code', 'BIRLIK_KERAK'); end if;
  select coalesce(sum(miqdor), 0) into v_olingan from public.t2_zayavka_xarid where zayavka_id = z.id and holat <> 'bekor';
  v_qolgan := z.requested_qty - v_olingan;
  if p_miqdor > v_qolgan then return jsonb_build_object('ok', false, 'code', 'MIQDOR_KOP', 'qolgan', v_qolgan); end if;

  v_holat := z.status; v_ver := z.version;
  if v_holat = 'approved' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'procurement', gen_random_uuid(), 'actor:' || p_actor_id, null);
    v_holat := 'procurement'; v_ver := v_ver + 1;
  end if;
  if v_holat = 'procurement' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'ordered', gen_random_uuid(), 'actor:' || p_actor_id, null);
    v_holat := 'ordered';
  end if;

  insert into public.t2_zayavka_xarid (kompaniya_id, zayavka_id, obyekt_id, nomi, birligi, miqdor, narx, qqs_foiz, yetkazuvchi, kontragent_id,
      izoh, oldi, operation_id)
    values (p_kompaniya_id, z.id, z.obyekt_id, z.item_text, v_birlik, p_miqdor, p_narx, p_qqs_foiz, v_yetk, p_kontragent_id,
      v_izoh, p_actor_id, p_operation_id)
    returning * into x;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_xarid_oldim', 'taminot', z.obyekt_id,
    format('zayavka=%s; xarid=%s; miqdor=%s; narx=%s; actor_id=%s', z.id, x.id, p_miqdor, coalesce(p_narx::text, 'nomalum'), p_actor_id),
    'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'xarid_id', x.id, 'zayavka_holat', v_holat, 'qolgan', v_qolgan - p_miqdor);
end $function$;

-- ===================================================================== 6. Obyekt: «Keldi»
-- Haqiqatda kelgan miqdor yoziladi (hujjatdagidan farq qilishi mumkin). Kirim mavjud t2_skladga_yozish orqali obyekt omboriga tushadi
-- (manba 'zayavka_xarid'), so'ng shu kirim qatoriga narx, zayavka, kontragent va aktor bog'lanadi — partiya izi va MJSh kirim tasdig'i
-- (20270212009200) uni oddiy obyekt kirimi sifatida ko'radi. Zayavkaning yetkazilgan miqdori so'ralgandan oshmaydi.
create or replace function public.t2_zayavka_xarid_keldi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_xarid_id bigint, p_miqdor numeric,
  p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; x public.t2_zayavka_xarid; z public.t2_erp_taminot; v_miqdor numeric; r jsonb; v_harakat bigint;
  v_yangi numeric; v_holat text; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_zayavka_takror(p_operation_id, p_actor_id, 'zayavka_xarid_keldi_v1');
  if v_prev is not null then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive');
  if length(coalesce(v_izoh, '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  select * into x from public.t2_zayavka_xarid where id = p_xarid_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'XARID_TOPILMADI'); end if;
  if x.holat <> 'olindi' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', x.holat); end if;
  v_miqdor := coalesce(p_miqdor, x.miqdor);
  if v_miqdor <= 0 then return jsonb_build_object('ok', false, 'code', 'MIQDOR_NOTOGRI'); end if;

  r := public.t2_skladga_yozish(p_kompaniya_id, 'prixod', x.obyekt_id, 'mat', current_date, x.nomi, x.birligi, v_miqdor, x.yetkazuvchi,
    null, 'xarid', v_izoh, p_operation_id, 'zayavka_xarid', 'actor:' || p_actor_id);
  if coalesce((r->>'ok')::boolean, false) is not true then
    return jsonb_build_object('ok', false, 'code', 'SKLAD_XATO', 'error', r->>'error'); end if;
  v_harakat := (r->>'harakat_id')::bigint;
  update public.t2_sklad_harakat set narx = x.narx, c11_taminot_id = x.zayavka_id, c11_kontragent_id = x.kontragent_id, c11_actor_id = p_actor_id
   where id = v_harakat and kompaniya_id = p_kompaniya_id;

  update public.t2_zayavka_xarid set holat = 'keldi', keldi_miqdor = v_miqdor, keldi_kim = p_actor_id, keldi_vaqt = now(), sklad_harakat_id = v_harakat
   where id = x.id;

  select * into z from public.t2_erp_taminot where id = x.zayavka_id for update;
  v_holat := z.status;
  if z.status in ('ordered', 'partially_delivered') then
    v_yangi := least(z.requested_qty, z.delivered_qty + v_miqdor);
    if v_yangi >= z.requested_qty then
      perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, z.version, 'delivered', gen_random_uuid(), 'actor:' || p_actor_id, z.requested_qty);
      v_holat := 'delivered';
    elsif v_yangi > z.delivered_qty then
      perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, z.version, 'partially_delivered', gen_random_uuid(), 'actor:' || p_actor_id, v_yangi);
      v_holat := 'partially_delivered';
    end if;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_xarid_keldi', 'taminot', x.obyekt_id,
    format('xarid=%s; zayavka=%s; harakat=%s; hujjat=%s; keldi=%s; actor_id=%s', x.id, x.zayavka_id, v_harakat, x.miqdor, v_miqdor, p_actor_id),
    'actor:' || p_actor_id, null);
  return public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_xarid_keldi_v1',
    jsonb_build_object('ok', true, 'xarid_id', x.id, 'harakat_id', v_harakat, 'farq', v_miqdor - x.miqdor, 'zayavka_holat', v_holat));
end $function$;

-- ===================================================================== 7. Buxgalter: «To'landi» (belgi)
create or replace function public.t2_zayavka_xarid_tolandi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_xarid_id bigint, p_izoh text,
  p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; x public.t2_zayavka_xarid; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_zayavka_takror(p_operation_id, p_actor_id, 'zayavka_xarid_tolandi_v1');
  if v_prev is not null then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'accounting.write');
  if length(coalesce(v_izoh, '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  select * into x from public.t2_zayavka_xarid where id = p_xarid_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'XARID_TOPILMADI'); end if;
  if x.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', x.holat); end if;
  if x.tolov_holat = 'tolandi' then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_TOLANGAN'); end if;
  update public.t2_zayavka_xarid set tolov_holat = 'tolandi', tolagan = p_actor_id, tolandi = now(), tolov_izoh = v_izoh where id = x.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_xarid_tolandi', 'taminot', x.obyekt_id,
    format('xarid=%s; zayavka=%s; actor_id=%s', x.id, x.zayavka_id, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_xarid_tolandi_v1', jsonb_build_object('ok', true, 'xarid_id', x.id));
end $function$;

-- ===================================================================== 8. Ta'minotchi: xato xaridni bekor qilish (faqat kelmagan bo'lsa)
create or replace function public.t2_zayavka_xarid_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_xarid_id bigint, p_sabab text,
  p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_prev jsonb; x public.t2_zayavka_xarid; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_zayavka_takror(p_operation_id, p_actor_id, 'zayavka_xarid_bekor_v1');
  if v_prev is not null then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  if v_sabab is null or length(v_sabab) > 1000 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  select * into x from public.t2_zayavka_xarid where id = p_xarid_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'XARID_TOPILMADI'); end if;
  if x.holat <> 'olindi' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', x.holat); end if;
  if x.tolov_holat = 'tolandi' then return jsonb_build_object('ok', false, 'code', 'TOLANGAN'); end if;
  update public.t2_zayavka_xarid set holat = 'bekor', bekor_sabab = v_sabab where id = x.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_xarid_bekor', 'taminot', x.obyekt_id,
    format('xarid=%s; zayavka=%s; sabab=%s; actor_id=%s', x.id, x.zayavka_id, v_sabab, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_zayavka_jurnal(p_operation_id, p_actor_id, 'zayavka_xarid_bekor_v1', jsonb_build_object('ok', true, 'xarid_id', x.id));
end $function$;

-- ===================================================================== 9. O'qish: «Mening navbatim»
-- Har ro'yxat faqat actorda tegishli capability bo'lsa to'ldiriladi; aks holda bo'sh. Har ro'yxat 50 ta bilan cheklanadi,
-- «jami» haqiqiy sonni beradi. Og'ir agregat yo'q: indekslangan holat filtri.
create or replace function public.t2_zayavka_navbatim_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_tasdiq boolean; v_xarid boolean; v_qabul boolean; v_tolov boolean; v_sorov boolean; v_kim text := 'actor:' || p_actor_id;
  v_tasdiqlash jsonb := '[]'; v_sotib jsonb := '[]'; v_kelishi jsonb := '[]'; v_tolash jsonb := '[]'; v_meniki jsonb := '[]';
  n_tasdiq int := 0; n_sotib int := 0; n_kelishi int := 0; n_tolash int := 0; n_meniki int := 0;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_tasdiq := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.approve');
  v_xarid := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  v_qabul := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive');
  v_tolov := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'accounting.write');
  v_sorov := v_xarid or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'self.work.write');

  if v_tasdiq then
    select count(*) into n_tasdiq from public.t2_erp_taminot z where z.kompaniya_id = p_kompaniya_id and z.status = 'submitted';
    select coalesce(jsonb_agg(r order by r->>'kerak_sana' nulls last, (r->>'id')::bigint), '[]') into v_tasdiqlash from (
      select jsonb_build_object('id', z.id, 'obyekt_id', z.obyekt_id, 'obyekt', o.nom, 'nomi', z.item_text, 'miqdor', z.requested_qty,
        'birligi', z.unit, 'kerak_sana', z.required_date, 'izoh', z.note, 'kim', z.requested_by, 'sana', z.created_at) r
      from public.t2_erp_taminot z join public.t2_obyekt o on o.id = z.obyekt_id
      where z.kompaniya_id = p_kompaniya_id and z.status = 'submitted' order by z.id limit 50) s;
  end if;

  if v_xarid then
    with q as (
      select z.*, o.nom obyekt_nom, z.requested_qty - coalesce((select sum(x.miqdor) from public.t2_zayavka_xarid x
        where x.zayavka_id = z.id and x.holat <> 'bekor'), 0) qolgan
      from public.t2_erp_taminot z join public.t2_obyekt o on o.id = z.obyekt_id
      where z.kompaniya_id = p_kompaniya_id and z.status in ('approved', 'procurement', 'ordered', 'partially_delivered'))
    select count(*) filter (where qolgan > 0),
      coalesce(jsonb_agg(jsonb_build_object('id', id, 'obyekt_id', obyekt_id, 'obyekt', obyekt_nom, 'nomi', item_text, 'miqdor', requested_qty,
        'qolgan', qolgan, 'birligi', unit, 'kerak_sana', required_date, 'izoh', note, 'holat', status)
        order by required_date nulls last, id) filter (where qolgan > 0), '[]')
      into n_sotib, v_sotib from q;
    if jsonb_array_length(v_sotib) > 50 then
      select jsonb_agg(e) into v_sotib from (select e from jsonb_array_elements(v_sotib) e limit 50) t;
    end if;
  end if;

  if v_qabul then
    select count(*) into n_kelishi from public.t2_zayavka_xarid x where x.kompaniya_id = p_kompaniya_id and x.holat = 'olindi';
    select coalesce(jsonb_agg(r order by (r->>'id')::bigint), '[]') into v_kelishi from (
      select jsonb_build_object('id', x.id, 'zayavka_id', x.zayavka_id, 'obyekt_id', x.obyekt_id, 'obyekt', o.nom, 'nomi', x.nomi,
        'miqdor', x.miqdor, 'birligi', x.birligi, 'yetkazuvchi', x.yetkazuvchi, 'olindi', x.olindi) r
      from public.t2_zayavka_xarid x join public.t2_obyekt o on o.id = x.obyekt_id
      where x.kompaniya_id = p_kompaniya_id and x.holat = 'olindi' order by x.id limit 50) s;
  end if;

  if v_tolov then
    select count(*) into n_tolash from public.t2_zayavka_xarid x
      where x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor' and x.tolov_holat = 'tolanmagan';
    select coalesce(jsonb_agg(r order by (r->>'id')::bigint), '[]') into v_tolash from (
      select jsonb_build_object('id', x.id, 'zayavka_id', x.zayavka_id, 'obyekt_id', x.obyekt_id, 'obyekt', o.nom, 'nomi', x.nomi,
        'miqdor', coalesce(x.keldi_miqdor, x.miqdor), 'birligi', x.birligi, 'narx', x.narx, 'qqs_foiz', x.qqs_foiz,
        'summa', case when x.narx is null then null else x.narx * coalesce(x.keldi_miqdor, x.miqdor) end,
        'yetkazuvchi', x.yetkazuvchi, 'kontragent_id', x.kontragent_id, 'holat', x.holat, 'olindi', x.olindi) r
      from public.t2_zayavka_xarid x join public.t2_obyekt o on o.id = x.obyekt_id
      where x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor' and x.tolov_holat = 'tolanmagan' order by x.id limit 50) s;
  end if;

  select count(*) into n_meniki from public.t2_erp_taminot z
    where z.kompaniya_id = p_kompaniya_id and z.requested_by = v_kim and z.status not in ('closed', 'cancelled', 'delivered');
  select coalesce(jsonb_agg(r order by (r->>'id')::bigint desc), '[]') into v_meniki from (
    select jsonb_build_object('id', z.id, 'obyekt_id', z.obyekt_id, 'obyekt', o.nom, 'nomi', z.item_text, 'miqdor', z.requested_qty,
      'yetkazildi', z.delivered_qty, 'birligi', z.unit, 'holat', z.status, 'kerak_sana', z.required_date, 'izoh', z.note) r
    from public.t2_erp_taminot z join public.t2_obyekt o on o.id = z.obyekt_id
    where z.kompaniya_id = p_kompaniya_id and z.requested_by = v_kim
      and (z.status not in ('closed', 'cancelled', 'delivered') or z.updated_at > now() - interval '7 days')
    order by z.id desc limit 50) s;

  return jsonb_build_object('ok', true,
    'imkon', jsonb_build_object('sorov', v_sorov, 'tasdiq', v_tasdiq, 'xarid', v_xarid, 'qabul', v_qabul, 'tolov', v_tolov),
    'tasdiqlash', v_tasdiqlash, 'sotib_olish', v_sotib, 'kelishi', v_kelishi, 'tolash', v_tolash, 'meniki', v_meniki,
    'jami', jsonb_build_object('tasdiqlash', n_tasdiq, 'sotib_olish', n_sotib, 'kelishi', n_kelishi, 'tolash', n_tolash, 'meniki', n_meniki));
end $function$;

comment on function public.t2_zayavka_navbatim_v1(bigint, bigint) is
  'Xarid navbati: har rol faqat o''z ishini ko''radi (capability bo''yicha) — tasdiqlash, sotib olish, kelishi kutilayotgan, to''lanmagan, mening so''rovlarim. STABLE, 50 tadan.';

-- ===================================================================== 10. Grantlar
revoke all on function public._t2_zayavka_takror(uuid, bigint, text) from public, anon, authenticated;
revoke all on function public._t2_zayavka_jurnal(uuid, bigint, text, jsonb) from public, anon, authenticated;
revoke all on function public.t2_zayavka_sorov_v1(bigint, bigint, bigint, text, numeric, text, date, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_tasdiq_v1(bigint, bigint, bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_xarid_oldim_v1(bigint, bigint, bigint, numeric, numeric, numeric, text, bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_xarid_keldi_v1(bigint, bigint, bigint, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_xarid_tolandi_v1(bigint, bigint, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_xarid_bekor_v1(bigint, bigint, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_zayavka_navbatim_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_zayavka_sorov_v1(bigint, bigint, bigint, text, numeric, text, date, text, uuid) to service_role;
grant execute on function public.t2_zayavka_tasdiq_v1(bigint, bigint, bigint, text, text, uuid) to service_role;
grant execute on function public.t2_zayavka_xarid_oldim_v1(bigint, bigint, bigint, numeric, numeric, numeric, text, bigint, text, text, uuid) to service_role;
grant execute on function public.t2_zayavka_xarid_keldi_v1(bigint, bigint, bigint, numeric, text, uuid) to service_role;
grant execute on function public.t2_zayavka_xarid_tolandi_v1(bigint, bigint, bigint, text, uuid) to service_role;
grant execute on function public.t2_zayavka_xarid_bekor_v1(bigint, bigint, bigint, text, uuid) to service_role;
grant execute on function public.t2_zayavka_navbatim_v1(bigint, bigint) to service_role;
