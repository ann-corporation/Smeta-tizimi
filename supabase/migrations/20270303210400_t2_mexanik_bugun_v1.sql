-- 20270303210400 - MEXANIK ISH JOYI v1: qaysi mashina to'xtab turibdi, nega, qachondan; mashina soati, ta'mir, yo'l varag'i.
--
-- NEGA: (1) ta'mir sababi va sanasi hech qayerda saqlanmasdi (faqat t2_tr_mashina.holat); (2) mexanik mashina soatini umuman yoza olmasdi: ijara jurnalida
--   roli ro'yxatda yo'q, yo'l varag'i (t2_tr_reys) faqat dispetcherga ochiq; (3) machinery.read bilan t2_transport_ol_v1 haydovchi haqi, ijara stavkasi,
--   tarif va tannarxni ham berardi - mexanik va bosh muhandis pulni ko'rmasligi kerak.
-- YANGI: jadval t2_tr_mashina_holat (holat jurnali); t2_tr_mashina_holat_v1, t2_tr_varaq_v1 (yozish, machinery.write, operation_id + t2_tr_operation + audit);
--   t2_transport_mexanik_v1 (bitta o'qish, 500 mashinagacha, pulsiz, machinery.read).
-- QAYTA YOZILGAN (oxirgi ta'rifidan, qolgan rollar uchun xulq o'zgarmagan): t2_transport_ol_v1 (pul maydonlari faqat logistics.read / logistics.dispatch /
--   financial.read bilan), _t2_texnika_ijara_rol_ok (mexanik soat yozadi), t2_texnika_ijara_royxat_v1 (mexanik va bosh muhandisga stavka va summa null),
--   t2_tr_mashina_saqla_v1, t2_tr_haydovchi_saqla_v1 (pulni ko'rmaydigan odam saqlasa stavkalar joyida qoladi).
-- Varaq va soat uchun yangi jadval YO'Q: o'sha t2_tr_reys, shuning uchun raport, GSM qaydnomasi, maydon ekrani va dispetcher yopishi o'zi ishlaydi.
-- Prodga QO'LLANMAGAN (egasi tasdiqlaydi). Mavjud ma'lumot o'zgarmaydi. Qaytarish: .rollback.sql.
begin;
set local lock_timeout = '3s';

-- ───────────── 1. To'xtash jurnali: nega va qachondan ─────────────
create table if not exists public.t2_tr_mashina_holat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  mashina_id bigint not null references public.t2_tr_mashina(id) on delete cascade,
  holat text not null check (holat in ('remontda', 'faol')),
  sabab text check (sabab is null or sabab in ('buzildi', 'ehtiyot_qism', 'texnik_xizmat', 'avariya', 'boshqa')),
  izoh text check (izoh is null or length(izoh) <= 500),
  sana date not null,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  check (holat = 'faol' or sabab is not null)
);
comment on table public.t2_tr_mashina_holat is 'Park mashinasi (t2_tr_mashina) holat jurnali: qachondan va nega ta''mirda, qachon ishga qaytdi. Eski yozuv o''zgarmaydi va o''chirilmaydi; joriy holat - t2_tr_mashina.holat.';
create index if not exists t2_tr_mashina_holat_m_idx on public.t2_tr_mashina_holat (mashina_id, id desc);
create index if not exists t2_tr_mashina_holat_k_idx on public.t2_tr_mashina_holat (kompaniya_id);
create index if not exists t2_texnika_ijara_mashina_idx on public.t2_texnika_ijara (mashina_id) where mashina_id is not null;
alter table public.t2_tr_mashina_holat enable row level security;
revoke all on table public.t2_tr_mashina_holat from public, anon, authenticated;
-- Mexanik ochgan varaq (reys) belgisi: dispetcher reysini mexanik yopib yubormaydi; bekor qilinsa hisoblagich oldingi ko'rsatkichiga qaytadi.
alter table public.t2_tr_reys add column if not exists varaq jsonb;
comment on column public.t2_tr_reys.varaq is 'Mexanik yo''l varag''i (20270303210400): {moto_oldin, km_oldin} - shu yozuvdan oldingi hisoblagich. NULL - dispetcher reysi.';

-- ───────────── 2. «Buzildi» / «Ishga qaytdi» ─────────────
create or replace function public.t2_tr_mashina_holat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; m public.t2_tr_mashina; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_holat text := public._t2_tr_matn(p_data, 'holat', 10); v_sabab text := public._t2_tr_matn(p_data, 'sabab', 20); v_izoh text := public._t2_tr_matn(p_data, 'izoh', 500);
  v_sana date := coalesce(public._t2_tr_sana(p_data, 'sana'), (now() at time zone 'Asia/Tashkent')::date);
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'machinery.write');
  perform pg_advisory_xact_lock(hashtextextended(p_operation_id::text, 0));
  v_t := public._t2_tr_takror(p_kompaniya_id, p_operation_id, 'mashina_holat'); if v_t is not null then return v_t; end if;
  if v_holat is null or v_holat not in ('remontda', 'faol') then return jsonb_build_object('ok', false, 'code', 'HOLAT_INVALID'); end if;
  if v_holat = 'remontda' and (v_sabab is null or v_sabab not in ('buzildi', 'ehtiyot_qism', 'texnik_xizmat', 'avariya', 'boshqa')) then
    return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if v_holat = 'remontda' and v_sabab = 'boshqa' and v_izoh is null then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK'); end if;
  if v_sana > v_bugun or v_sana < v_bugun - 366 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  select * into m from public.t2_tr_mashina where id = public._t2_tr_son(p_data, 'mashina_id')::bigint and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if m.holat = 'nofaol' then return jsonb_build_object('ok', false, 'code', 'MASHINA_NOFAOL'); end if;
  if m.holat = v_holat then return jsonb_build_object('ok', false, 'code', 'HOLAT_OZGARMADI', 'holat', m.holat); end if;
  insert into public.t2_tr_mashina_holat (kompaniya_id, mashina_id, holat, sabab, izoh, sana, actor_id)
  values (p_kompaniya_id, m.id, v_holat, case when v_holat = 'remontda' then v_sabab end, v_izoh, v_sana, p_actor_id);
  update public.t2_tr_mashina set holat = v_holat, versiya = versiya + 1, yangilandi = now() where id = m.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_holat', 'tr_mashina', null, format('mashina=%s %s -> %s%s', m.id, m.holat, v_holat, coalesce(' (' || v_sabab || ')', '')), 'actor:' || p_actor_id, null);
  return public._t2_tr_saqla_op(p_kompaniya_id, p_operation_id, 'mashina_holat', jsonb_build_object('ok', true, 'id', m.id, 'versiya', m.versiya + 1, 'holat', v_holat));
end $$;

-- ───────────── 3. Yo'l varag'i va mashina soati (o'sha t2_tr_reys: yangi jadval yo'q) ─────────────
-- harakat: och   - varaq ochiladi (reys 'yolda'); yop - soat/km/yoqilg'i yoziladi (reys 'yetkazildi', hisoblagich yangilanadi);
--          soat  - varaq ochilmagan kun uchun ish soati bitta yozuvda; bekor - o'zi ochgan, hali yopilmagan varaqni sabab bilan bekor qilish.
-- Pul maydoni qabul qilinmaydi: tannarx va narx dispetcher «yopish» qadamida (t2_tr_reys_yop_v1).
create or replace function public.t2_tr_varaq_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; m public.t2_tr_mashina; r public.t2_tr_reys; v_h text := public._t2_tr_matn(p_data, 'harakat', 10); v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_sana date := coalesce(public._t2_tr_sana(p_data, 'sana'), (now() at time zone 'Asia/Tashkent')::date);
  v_hid bigint := public._t2_tr_son(p_data, 'haydovchi_id')::bigint; v_oid bigint := public._t2_tr_son(p_data, 'obyekt_id')::bigint; v_onom text;
  v_soat numeric := public._t2_tr_son(p_data, 'soat'); v_moto numeric := public._t2_tr_son(p_data, 'moto'); v_km numeric := public._t2_tr_son(p_data, 'km');
  v_quy numeric := public._t2_tr_son(p_data, 'yoqilgi_quyildi_l'); v_sarf numeric := public._t2_tr_son(p_data, 'yoqilgi_sarfi_l'); v_kut numeric := public._t2_tr_son(p_data, 'kutish_daqiqa');
  v_id bigint; v_ver integer; v_bor numeric; v_kunlar integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'machinery.write');
  perform pg_advisory_xact_lock(hashtextextended(p_operation_id::text, 0));
  v_t := public._t2_tr_takror(p_kompaniya_id, p_operation_id, 'varaq'); if v_t is not null then return v_t; end if;
  if v_h is null or v_h not in ('och', 'yop', 'soat', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HARAKAT_INVALID'); end if;
  if coalesce(v_quy, 0) < 0 or coalesce(v_sarf, 0) < 0 or coalesce(v_kut, 0) < 0 or coalesce(v_km, 0) < 0 or coalesce(v_moto, 0) < 0 then return jsonb_build_object('ok', false, 'code', 'QIYMAT_MANFIY'); end if;

  if v_h in ('yop', 'bekor') then
    select * into r from public.t2_tr_reys where id = public._t2_tr_son(p_data, 'id')::bigint and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
    if r.versiya is distinct from public._t2_tr_son(p_data, 'versiya')::integer then return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT'); end if;
    if v_h = 'bekor' then
      if r.actor_id is distinct from p_actor_id then return jsonb_build_object('ok', false, 'code', 'BOSHQA_ODAM_VARAGI'); end if;
      if r.holat not in ('yolda', 'yetkazildi') or r.buyurtmachi_turi <> 'ichki' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', r.holat); end if;
      if public._t2_tr_matn(p_data, 'sabab', 500) is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
      -- Xato hisoblagich mashinani qulflab qolmasin: shu varaq qo'ygan oxirgi ko'rsatkich bo'lsa, oldingisiga qaytadi.
      update public.t2_tr_mashina z set
          motosoat = case when r.varaq ? 'moto_oldin' and z.motosoat = coalesce(r.moto_oxiri, r.moto_boshi) then (r.varaq ->> 'moto_oldin')::numeric else z.motosoat end,
          odometr_km = case when r.varaq ? 'km_oldin' and z.odometr_km = coalesce(r.km_oxiri, r.km_boshi) then (r.varaq ->> 'km_oldin')::numeric else z.odometr_km end,
          versiya = z.versiya + 1, yangilandi = now()
       where z.id = r.mashina_id and ((r.varaq ? 'moto_oldin' and z.motosoat = coalesce(r.moto_oxiri, r.moto_boshi)) or (r.varaq ? 'km_oldin' and z.odometr_km = coalesce(r.km_oxiri, r.km_boshi)));
      update public.t2_tr_reys set holat = 'bekor', bekor_sabab = public._t2_tr_matn(p_data, 'sabab', 500), versiya = versiya + 1, yangilandi = now() where id = r.id;
      perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_varaq_bekor', 'tr_reys', null, format('reys=%s', r.id), 'actor:' || p_actor_id, null);
      return public._t2_tr_saqla_op(p_kompaniya_id, p_operation_id, 'varaq', jsonb_build_object('ok', true, 'id', r.id, 'versiya', r.versiya + 1, 'raqam', r.raqam));
    end if;
    if r.holat <> 'yolda' or r.buyurtmachi_turi <> 'ichki' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', r.holat); end if;
    if r.varaq is null and not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.dispatch') then return jsonb_build_object('ok', false, 'code', 'DISPETCHER_REYSI'); end if;
    select * into m from public.t2_tr_mashina where id = r.mashina_id for update;
    if v_soat is null and v_moto is null and v_km is null then return jsonb_build_object('ok', false, 'code', 'OLCHOV_KERAK'); end if;
    if v_moto is not null and r.moto_boshi is not null and v_moto < r.moto_boshi then return jsonb_build_object('ok', false, 'code', 'MOTO_KICHIK', 'boshi', r.moto_boshi); end if;
    if v_km is not null and r.km_boshi is not null and v_km < r.km_boshi then return jsonb_build_object('ok', false, 'code', 'ODOMETR_KICHIK', 'boshi', r.km_boshi); end if;
    v_kunlar := greatest(1, v_bugun - r.sana + 1);
    if v_soat is null and v_moto is not null and r.moto_boshi is not null then v_soat := v_moto - r.moto_boshi; end if;
    if v_soat is not null and (v_soat <= 0 or v_soat > 24 * v_kunlar) then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end if;
    -- 24 soat chegarasi mashinaning o'sha kunidagi hamma yozuviga birga.
    select sum(case when moto_boshi is not null and moto_oxiri is not null then moto_oxiri - moto_boshi else ish_soat end) into v_bor
      from public.t2_tr_reys where mashina_id = r.mashina_id and sana = r.sana and id <> r.id and holat in ('yetkazildi', 'yopildi');
    if v_soat is not null and coalesce(v_bor, 0) + v_soat > 24 * v_kunlar then return jsonb_build_object('ok', false, 'code', 'SOAT_24', 'bor', v_bor); end if;
    -- Aytilgan soat hisoblagich farqiga teng bo'lmasa: boshlang'ich ko'rsatkich eskirgan - u olib tashlanadi, aytilgan soat hisobga kiradi.
    update public.t2_tr_reys set holat = 'yetkazildi', tugadi = now(), ish_soat = coalesce(v_soat, ish_soat), moto_oxiri = coalesce(v_moto, moto_oxiri),
      moto_boshi = case when v_moto - moto_boshi is distinct from v_soat and v_moto is not null then null else moto_boshi end, km_oxiri = coalesce(v_km, km_oxiri),
      yoqilgi_quyildi_l = coalesce(v_quy, yoqilgi_quyildi_l), yoqilgi_sarfi_l = coalesce(v_sarf, yoqilgi_sarfi_l), kutish_daqiqa = coalesce(v_kut::integer, kutish_daqiqa),
      varaq = case when varaq is null then null else case when v_moto is null then '{}'::jsonb else jsonb_build_object('moto_oldin', m.motosoat) end
        || case when v_km is null then '{}'::jsonb else jsonb_build_object('km_oldin', m.odometr_km) end || varaq end,
      izoh = coalesce(public._t2_tr_matn(p_data, 'ish_turi', 1000), izoh), versiya = versiya + 1, yangilandi = now() where id = r.id;
    update public.t2_tr_bekat set holat = 'bajarildi', ketish_vaqt = coalesce(ketish_vaqt, now()) where reys_id = r.id and holat in ('kutilmoqda', 'yetib_keldi');
    v_id := r.id; v_ver := r.versiya + 1;
  else
    select * into m from public.t2_tr_mashina where id = public._t2_tr_son(p_data, 'mashina_id')::bigint and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
    if m.holat <> 'faol' and (v_h = 'och' or m.holat = 'nofaol') then return jsonb_build_object('ok', false, 'code', 'MASHINA_TAMIRDA', 'holat', m.holat); end if;
    if v_sana > v_bugun or v_sana < v_bugun - 31 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
    v_hid := coalesce(v_hid, m.haydovchi_id);
    if v_hid is null then return jsonb_build_object('ok', false, 'code', 'HAYDOVCHI_YOQ'); end if;
    if not exists (select 1 from public.t2_tr_haydovchi where id = v_hid and kompaniya_id = p_kompaniya_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'HAYDOVCHI_INVALID'); end if;
    if v_oid is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
    select nom into v_onom from public.t2_obyekt where id = v_oid and kompaniya_id = p_kompaniya_id;
    if v_onom is null or not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_oid) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_SCOPE_MISMATCH'); end if;
    if exists (select 1 from public.t2_tr_reys where mashina_id = m.id and holat = 'yolda') then return jsonb_build_object('ok', false, 'code', 'VARAQ_OCHIQ'); end if;
    if v_h = 'soat' then
      if v_soat is null or v_soat <= 0 or v_soat > 24 then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end if;
      select sum(case when moto_boshi is not null and moto_oxiri is not null then moto_oxiri - moto_boshi else ish_soat end) into v_bor
        from public.t2_tr_reys where mashina_id = m.id and sana = v_sana and holat in ('yetkazildi', 'yopildi');
      if coalesce(v_bor, 0) + v_soat > 24 then return jsonb_build_object('ok', false, 'code', 'SOAT_24', 'bor', v_bor); end if;
      if v_bor is not null and coalesce(p_data ->> 'qoshimcha', '') <> 'true' then return jsonb_build_object('ok', false, 'code', 'SOAT_BOR', 'bor', v_bor); end if;
      if v_moto is not null and m.motosoat is not null and v_moto < m.motosoat then return jsonb_build_object('ok', false, 'code', 'MOTO_KICHIK', 'boshi', m.motosoat); end if;
    end if;
    insert into public.t2_tr_reys (kompaniya_id, sana, mashina_id, haydovchi_id, holat, buyurtmachi_turi, km_boshi, moto_boshi, ish_soat, boshlandi, yoqilgi_quyildi_l, yoqilgi_sarfi_l, kutish_daqiqa, izoh, actor_id, varaq, moto_oxiri, km_oxiri)
    values (p_kompaniya_id, v_sana, m.id, v_hid, case when v_h = 'och' then 'yolda' else 'yetkazildi' end, 'ichki',
      case when v_h = 'och' then coalesce(v_km, m.odometr_km) end, case when v_h = 'och' then coalesce(v_moto, m.motosoat) end, case when v_h = 'soat' then v_soat end,
      case when v_h = 'och' and v_sana = v_bugun then now() end, v_quy, v_sarf, v_kut::integer, public._t2_tr_matn(p_data, 'ish_turi', 1000), p_actor_id,
      case when v_moto is null then '{}'::jsonb else jsonb_build_object('moto_oldin', m.motosoat) end || case when v_km is null then '{}'::jsonb else jsonb_build_object('km_oldin', m.odometr_km) end,
      case when v_h = 'soat' then v_moto end, case when v_h = 'soat' then v_km end)
    returning id into v_id;
    update public.t2_tr_reys set raqam = 'R-' || to_char(sana, 'YYMM') || '-' || lpad(v_id::text, 5, '0') where id = v_id;
    insert into public.t2_tr_bekat (reys_id, kompaniya_id, tartib, turi, nom, obyekt_id, holat)
    values (v_id, p_kompaniya_id, 1, 'tushirish', left(v_onom, 200), v_oid, case when v_h = 'och' then 'kutilmoqda' else 'bajarildi' end);
    v_ver := 1;
  end if;

  -- Hisoblagich faqat oldinga yuradi; mashinaga haydovchi biriktirilmagan bo'lsa - shu varaqdagisi biriktiriladi.
  if v_moto is not null or v_km is not null or (m.haydovchi_id is null and v_hid is not null) then
    update public.t2_tr_mashina set motosoat = case when v_moto is null then motosoat else greatest(coalesce(motosoat, 0), v_moto) end,
      odometr_km = case when v_km is null then odometr_km else greatest(coalesce(odometr_km, 0), v_km) end,
      haydovchi_id = coalesce(haydovchi_id, v_hid), versiya = versiya + 1, yangilandi = now() where id = m.id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_varaq_' || v_h, 'tr_reys', v_oid, format('reys=%s mashina=%s sana=%s soat=%s', v_id, m.id, coalesce(r.sana, v_sana), coalesce(v_soat::text, '-')), 'actor:' || p_actor_id, null);
  return public._t2_tr_saqla_op(p_kompaniya_id, p_operation_id, 'varaq', jsonb_build_object('ok', true, 'id', v_id, 'versiya', v_ver, 'raqam', (select raqam from public.t2_tr_reys where id = v_id), 'soat', v_soat));
end $$;

-- ───────────── 4. Mexanik ekrani: bitta o'qish, pulsiz ─────────────
create or replace function public.t2_transport_mexanik_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_b date := (now() at time zone 'Asia/Tashkent')::date; v_m jsonb; v_i jsonb; v_d jsonb; v_n integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'machinery.read');
  select count(*) into v_n from public.t2_tr_mashina where kompaniya_id = p_kompaniya_id and holat <> 'nofaol';
  select coalesce(jsonb_agg(z.j order by z.nomi, z.id), '[]'::jsonb) into v_m from (
    select m.id, m.nomi, jsonb_build_object('id', m.id, 'nomi', m.nomi, 'raqam', m.davlat_raqami, 'turi', m.turi, 'holat', m.holat, 'versiya', m.versiya,
        'motosoat', m.motosoat, 'odometr_km', m.odometr_km, 'haydovchi_id', h.id, 'haydovchi', h.ism,
        'tamir', case when m.holat = 'remontda' and s.holat = 'remontda' then jsonb_build_object('sabab', s.sabab, 'izoh', s.izoh, 'sana', s.sana) end,
        'varaq', case when v.id is not null then jsonb_build_object('id', v.id, 'versiya', v.versiya, 'raqam', v.raqam, 'sana', v.sana, 'obyekt', vo.nom, 'moto_boshi', v.moto_boshi, 'km_boshi', v.km_boshi, 'dispetcher', v.varaq is null) end,
        'bugun', jsonb_build_object('yozuv', b.n, 'soat', b.soat),
        'oxirgi', case when o.sana is not null then jsonb_build_object('sana', o.sana, 'obyekt_id', oo.id, 'obyekt', oo.nom) end,
        'ijara', case when i.id is not null then jsonb_build_object('id', i.id, 'obyekt', io.nom, 'bugun_soat', ik.soat, 'oxirgi_sana', il.sana) end) as j
      from (select * from public.t2_tr_mashina where kompaniya_id = p_kompaniya_id and holat <> 'nofaol' order by nomi, id limit 500) m
      left join public.t2_tr_haydovchi h on h.id = m.haydovchi_id and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol'
      left join lateral (select x.holat, x.sabab, x.izoh, x.sana from public.t2_tr_mashina_holat x where x.mashina_id = m.id order by x.id desc limit 1) s on true
      left join lateral (select x.id, x.versiya, x.raqam, x.sana, x.moto_boshi, x.km_boshi, x.varaq,
          (select k.obyekt_id from public.t2_tr_bekat k where k.reys_id = x.id and k.obyekt_id is not null order by k.tartib desc limit 1) as obyekt_id
          from public.t2_tr_reys x where x.mashina_id = m.id and x.holat = 'yolda' order by x.sana desc, x.id desc limit 1) v on true
      left join public.t2_obyekt vo on vo.id = v.obyekt_id and vo.kompaniya_id = p_kompaniya_id
      left join lateral (select count(*)::integer as n, sum(case when x.moto_boshi is not null and x.moto_oxiri is not null then x.moto_oxiri - x.moto_boshi else x.ish_soat end) as soat
          from public.t2_tr_reys x where x.mashina_id = m.id and x.sana = v_b and x.holat in ('yetkazildi', 'yopildi')) b on true
      left join lateral (select x.sana, (select k.obyekt_id from public.t2_tr_bekat k where k.reys_id = x.id and k.obyekt_id is not null order by k.tartib desc limit 1) as obyekt_id
          from public.t2_tr_reys x where x.mashina_id = m.id and x.sana <= v_b and x.holat in ('yolda', 'yetkazildi', 'yopildi') order by x.sana desc, x.id desc limit 1) o on true
      left join public.t2_obyekt oo on oo.id = o.obyekt_id and oo.kompaniya_id = p_kompaniya_id
      left join lateral (select x.id, x.obyekt_id from public.t2_texnika_ijara x where x.mashina_id = m.id and x.holat = 'faol' and x.boshlanish <= v_b and (x.tugash is null or x.tugash >= v_b)
          and (x.kompaniya_id = p_kompaniya_id or x.egasi_kompaniya_id = p_kompaniya_id) order by x.id desc limit 1) i on true
      left join public.t2_obyekt io on io.id = i.obyekt_id
      left join public.t2_texnika_ijara_kun ik on ik.ijara_id = i.id and ik.sana = v_b
      left join lateral (select max(x.sana) as sana from public.t2_texnika_ijara_kun x where x.ijara_id = i.id) il on true) z;
  -- Parkda yo'q, ijaraga olingan mashinalar (soati baribir yozilishi kerak).
  select coalesce(jsonb_agg(z.j order by z.id desc), '[]'::jsonb) into v_i from (
    select x.id, jsonb_build_object('id', x.id, 'nomi', x.mashina_nom, 'raqam', x.davlat_raqami, 'obyekt', o.nom, 'bugun_soat', k.soat,
        'oxirgi_sana', (select max(y.sana) from public.t2_texnika_ijara_kun y where y.ijara_id = x.id)) as j
      from public.t2_texnika_ijara x join public.t2_obyekt o on o.id = x.obyekt_id
      left join public.t2_texnika_ijara_kun k on k.ijara_id = x.id and k.sana = v_b
     where (x.kompaniya_id = p_kompaniya_id or x.egasi_kompaniya_id = p_kompaniya_id) and x.holat = 'faol' and x.boshlanish <= v_b and (x.tugash is null or x.tugash >= v_b)
       and not exists (select 1 from public.t2_tr_mashina m where m.id = x.mashina_id and m.kompaniya_id = p_kompaniya_id)
     order by x.id desc limit 200) z;
  -- Har egasi va tur uchun eng oxirgi muddat (yangilangan sug'urta eskisini yopadi).
  select coalesce(jsonb_agg(jsonb_build_object('egasi_turi', d.egasi_turi, 'egasi_id', d.egasi_id, 'nom', coalesce(m.nomi, h.ism), 'turi', d.turi, 'muddat', d.muddat, 'qolgan_kun', d.muddat - v_b) order by d.muddat, d.egasi_turi, d.egasi_id), '[]'::jsonb) into v_d
    from (select egasi_turi, egasi_id, turi, max(muddat) as muddat from public.t2_tr_hujjat where kompaniya_id = p_kompaniya_id and holat = 'faol' group by 1, 2, 3) d
    left join public.t2_tr_mashina m on d.egasi_turi = 'mashina' and m.id = d.egasi_id and m.kompaniya_id = p_kompaniya_id and m.holat <> 'nofaol'
    left join public.t2_tr_haydovchi h on d.egasi_turi = 'haydovchi' and h.id = d.egasi_id and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol'
   where coalesce(m.id, h.id) is not null and d.muddat <= v_b + 30;
  return jsonb_build_object('ok', true, 'bugun', v_b, 'mashinalar', v_m, 'mashina_soni', v_n, 'ijaralar', v_i, 'muddatlar', v_d,
    'haydovchilar', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'ism', q.ism) order by q.ism) from (select id, ism from public.t2_tr_haydovchi where kompaniya_id = p_kompaniya_id and holat = 'faol' order by ism limit 500) q), '[]'::jsonb),
    -- Muddat yozilgan mashinalar: yozilmaganini «joyida» deb ko'rsatmaslik uchun.
    'muddat_yozilgan', coalesce((select jsonb_agg(distinct egasi_id) from public.t2_tr_hujjat where kompaniya_id = p_kompaniya_id and holat = 'faol' and egasi_turi = 'mashina'), '[]'::jsonb));
end $$;

-- ───────────── 4a. Pulni ko'rmaydigan odam mashina yoki haydovchini saqlasa, stavkalar o'chmaydi va o'zgarmaydi ─────────────
create or replace function public._t2_tr_pul_saqla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb, p_nima text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_k text[] := array['tolov_turi','tolov_stavka','ijtimoiy_foiz','kadr_id','foydalanuvchi_id']; -- haydovchi yozuvining pul va shaxs ustunlari
  v_id bigint := public._t2_tr_son(p_data, 'id')::bigint; v_eski jsonb;
begin
  if public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.dispatch')
     or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read') then return p_data; end if;
  if p_nima = 'mashina' then v_k := array['ijara_km','ijara_soat','ijara_kun','amort_km','amort_soat','kutish_soat_narx']; end if;
  if v_id is not null then
    if p_nima = 'mashina' then select to_jsonb(m) into v_eski from public.t2_tr_mashina m where m.id = v_id and m.kompaniya_id = p_kompaniya_id;
    else select to_jsonb(h) into v_eski from public.t2_tr_haydovchi h where h.id = v_id and h.kompaniya_id = p_kompaniya_id; end if;
  end if;
  return (p_data - v_k) || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(v_eski) e where e.key = any (v_k)), '{}'::jsonb);
end $f$;
revoke all on function public._t2_tr_pul_saqla_v1(bigint, bigint, jsonb, text) from public, anon, authenticated;
do $mig$ declare x record; d text; begin
  for x in select * from (values ('public.t2_tr_mashina_saqla_v1(bigint,bigint,uuid,jsonb)', 'mashina'), ('public.t2_tr_haydovchi_saqla_v1(bigint,bigint,uuid,jsonb)', 'haydovchi')) v(imzo, nima) loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position('_t2_tr_pul_saqla_v1' in d) > 0;
    if position(format($s$'%s'); if v_t is not null then return v_t; end if;$s$, x.nima) in d) = 0 then raise exception 'KUTILMAGAN_TANA: %', x.imzo; end if;
    execute replace(d, format($s$'%s'); if v_t is not null then return v_t; end if;$s$, x.nima),
      format($s$'%s'); if v_t is not null then return v_t; end if;
  p_data := public._t2_tr_pul_saqla_v1(p_kompaniya_id, p_actor_id, p_data, '%s');$s$, x.nima, x.nima));
  end loop;
end $mig$;

-- ───────────── 5. Mavjud funksiyalar: pul mexanikka chiqmaydi, soatni mexanik yozadi ─────────────
create or replace function public.t2_transport_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bolim text, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_dan date; v_gacha date; v_disp boolean; v_res jsonb; v_id bigint; v_hol text; v_lim int;
  v_kunlar int; v_pul boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_disp := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.dispatch');
  if p_bolim = 'bugun' then
    if not (v_disp or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.trip') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read')) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  elsif not (v_disp or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'machinery.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  -- Pul (ijara va amortizatsiya stavkasi, haydovchi haqi, tarif, tannarx) faqat machinery.read bilan kelganga (mexanik, bosh muhandis) berilmaydi.
  v_pul := p_bolim = 'bugun' or v_disp or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if not v_pul and p_bolim in ('sozlama', 'kpi') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_dan := coalesce(public._t2_tr_sana(coalesce(p_filtr, '{}'::jsonb), 'dan'), date_trunc('month', current_date)::date);
  v_gacha := coalesce(public._t2_tr_sana(coalesce(p_filtr, '{}'::jsonb), 'gacha'), current_date);
  p_filtr := coalesce(p_filtr, '{}'::jsonb);

  if p_bolim = 'park' then
    return jsonb_build_object('ok', true, 'bolim', 'park',
      'mashinalar', coalesce((select jsonb_agg(case when v_pul then to_jsonb(m) else to_jsonb(m) - array['ijara_km','ijara_soat','ijara_kun','amort_km','amort_soat','kutish_soat_narx'] end order by m.nomi) from public.t2_tr_mashina m where m.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
      'haydovchilar', coalesce((select jsonb_agg(case when v_pul then to_jsonb(h) else to_jsonb(h) - array['tolov_turi','tolov_stavka','ijtimoiy_foiz','kadr_id','foydalanuvchi_id'] end order by h.ism) from public.t2_tr_haydovchi h where h.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
      'hujjatlar', coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object('qolgan_kun', d.muddat - current_date,
          'signal', case when d.muddat < current_date then 'otgan' when d.muddat - current_date <= 30 then 'yaqin' else 'ok' end) order by d.muddat)
          from public.t2_tr_hujjat d where d.kompaniya_id = p_kompaniya_id and d.holat = 'faol'), '[]'::jsonb));
  elsif p_bolim = 'sozlama' then
    return jsonb_build_object('ok', true, 'bolim', 'sozlama',
      'tariflar', coalesce((select jsonb_agg(to_jsonb(t) order by t.nom) from public.t2_tr_tarif t where t.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
      'yoqilgi_narxlari', coalesce((select jsonb_agg(to_jsonb(n) order by n.yoqilgi_turi, n.sana desc) from (select * from public.t2_tr_yoqilgi_narx where kompaniya_id = p_kompaniya_id order by sana desc limit 200) n), '[]'::jsonb));
  elsif p_bolim = 'joylar' then
    return jsonb_build_object('ok', true, 'bolim', 'joylar',
      'obyektlar', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'lat', o.lat, 'lng', o.lng) order by o.nom) from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
  elsif p_bolim in ('reyslar', 'bugun', 'reys') then
    v_lim := least(greatest(coalesce(public._t2_tr_son(p_filtr, 'limit')::int, 300), 1), 500);
    v_id := public._t2_tr_son(p_filtr, 'id')::bigint; v_hol := public._t2_tr_matn(p_filtr, 'holat', 12);
    if p_bolim = 'bugun' then v_dan := coalesce(public._t2_tr_sana(p_filtr, 'sana'), current_date); v_gacha := v_dan; end if;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'reyslar', coalesce((
      select jsonb_agg(case when v_pul then to_jsonb(x) else to_jsonb(x) - array['yoqilgi_narx_fakt','yol_haqi','boshqa_xarajat','boshqa_izoh','narx_qqs_siz','qqs_foiz','tarif_id','tannarx'] end order by x.sana desc, x.id desc) from (
        select r.id, r.raqam, r.holat, r.sana, r.versiya, r.mashina_id, m.nomi as mashina_nomi, m.davlat_raqami, r.haydovchi_id, h.ism as haydovchi_ism, r.buyurtmachi_turi, r.kontragent_id, r.mijoz_nom,
          r.talab_turi, r.talab_ref, r.tarif_id, r.reja_km, r.reja_daqiqa, r.marshrut_manba, r.km_boshi, r.km_oxiri, r.moto_boshi, r.moto_oxiri, r.fakt_km, r.bosh_km, r.ish_soat, r.boshlandi, r.tugadi,
          r.kutish_daqiqa, r.yoqilgi_sarfi_l, r.yoqilgi_quyildi_l, r.yoqilgi_narx_fakt, r.norma_koef, r.yol_haqi, r.boshqa_xarajat, r.boshqa_izoh, r.narx_qqs_siz, r.qqs_foiz, r.bekor_sabab, r.izoh,
          case when not v_pul then null when r.holat = 'yopildi' then r.tannarx when r.holat in ('yetkazildi', 'yolda', 'reja') then public._t2_tr_tannarx_v1(r.id) else null end as tannarx,
          coalesce((select jsonb_agg(to_jsonb(b) - 'reys_id' - 'kompaniya_id' order by b.tartib) from public.t2_tr_bekat b where b.reys_id = r.id), '[]'::jsonb) as bekatlar,
          coalesce((select jsonb_agg(to_jsonb(y) - 'reys_id' - 'kompaniya_id' order by y.id) from public.t2_tr_yuk y where y.reys_id = r.id), '[]'::jsonb) as yuklar,
          coalesce((select jsonb_agg(to_jsonb(q) - 'reys_id' - 'kompaniya_id' - case when v_pul then '' else 'summa_qqs_siz' end order by q.obyekt_id) from public.t2_tr_taqsim q where q.reys_id = r.id), '[]'::jsonb) as taqsimot
        from public.t2_tr_reys r join public.t2_tr_mashina m on m.id = r.mashina_id left join public.t2_tr_haydovchi h on h.id = r.haydovchi_id
        where r.kompaniya_id = p_kompaniya_id and (v_id is null or r.id = v_id) and r.sana between case when v_id is null then v_dan else date '1900-01-01' end and case when v_id is null then v_gacha else date '2999-12-31' end
          and (v_hol is null or r.holat = v_hol)
          and (public._t2_tr_son(p_filtr, 'mashina_id') is null or r.mashina_id = public._t2_tr_son(p_filtr, 'mashina_id')::bigint)
          and (public._t2_tr_son(p_filtr, 'haydovchi_id') is null or r.haydovchi_id = public._t2_tr_son(p_filtr, 'haydovchi_id')::bigint)
          and (p_bolim <> 'bugun' or v_disp or h.foydalanuvchi_id = p_actor_id)
        order by r.sana desc, r.id desc limit v_lim) x), '[]'::jsonb));
  elsif p_bolim = 'kpi' then
    v_kunlar := greatest(1, (v_gacha - v_dan) + 1);
    with t as (
      select r.*, m.nomi as mashina_nomi, h.ism as haydovchi_ism,
        case when r.holat = 'yopildi' then r.tannarx else public._t2_tr_tannarx_v1(r.id) end as tn,
        (select sum(ogirlik_t) from public.t2_tr_yuk y where y.reys_id = r.id) as yuk_t,
        (select nom from public.t2_tr_bekat b where b.reys_id = r.id order by tartib limit 1) as dan_nom,
        (select nom from public.t2_tr_bekat b where b.reys_id = r.id order by tartib desc limit 1) as gacha_nom
      from public.t2_tr_reys r join public.t2_tr_mashina m on m.id = r.mashina_id left join public.t2_tr_haydovchi h on h.id = r.haydovchi_id
      where r.kompaniya_id = p_kompaniya_id and r.sana between v_dan and v_gacha and r.holat in ('yetkazildi', 'yopildi')
    ), s as (
      select t.*, (tn ->> 'km')::numeric as km, (tn ->> 'jami')::numeric as jami, (tn ->> 'toliq')::boolean as toliq,
        (tn -> 'yoqilgi' ->> 'ogish_foiz')::numeric as ogish, (tn -> 'yoqilgi' ->> 'norma_l')::numeric as norma_l, (tn -> 'yoqilgi' ->> 'fakt_l')::numeric as fakt_l,
        case when yuk_t is not null and (tn ->> 'km') is not null then yuk_t * (tn ->> 'km')::numeric end as tonna_km
      from t
    ), agg as (
      select 'jami'::text as guruh, null::text as kalit, null::text as nom, count(*) as reys, sum(km) as km, sum(bosh_km) filter (where km is not null and bosh_km is not null) as bosh_km,
        sum(km) filter (where bosh_km is not null) as km_bosh_bilan, sum(jami) as xarajat, sum(narx_qqs_siz) as daromad_qqs_siz,
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null) as daromad_qqs_bilan,
        sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null) as foyda,
        sum(jami) filter (where narx_qqs_siz is not null) as xarajat_daromadli, sum(tonna_km) as tonna_km, sum(jami) filter (where tonna_km is not null) as xarajat_tonna_km,
        sum(fakt_l) filter (where fakt_l is not null and norma_l is not null) as fakt_l, sum(norma_l) filter (where fakt_l is not null and norma_l is not null) as norma_l,
        count(*) filter (where not coalesce(toliq, false)) as toliq_emas, count(*) filter (where narx_qqs_siz is null) as narxsiz, sum(yuk_t) as yuk_t
      from s
      union all
      select 'mashina', mashina_id::text, max(mashina_nomi), count(*), sum(km), sum(bosh_km) filter (where km is not null and bosh_km is not null), sum(km) filter (where bosh_km is not null), sum(jami), sum(narx_qqs_siz),
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null), sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null), sum(jami) filter (where narx_qqs_siz is not null),
        sum(tonna_km), sum(jami) filter (where tonna_km is not null), sum(fakt_l) filter (where fakt_l is not null and norma_l is not null), sum(norma_l) filter (where fakt_l is not null and norma_l is not null),
        count(*) filter (where not coalesce(toliq, false)), count(*) filter (where narx_qqs_siz is null), sum(yuk_t)
      from s group by mashina_id
      union all
      select 'haydovchi', haydovchi_id::text, max(haydovchi_ism), count(*), sum(km), sum(bosh_km) filter (where km is not null and bosh_km is not null), sum(km) filter (where bosh_km is not null), sum(jami), sum(narx_qqs_siz),
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null), sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null), sum(jami) filter (where narx_qqs_siz is not null),
        sum(tonna_km), sum(jami) filter (where tonna_km is not null), sum(fakt_l) filter (where fakt_l is not null and norma_l is not null), sum(norma_l) filter (where fakt_l is not null and norma_l is not null),
        count(*) filter (where not coalesce(toliq, false)), count(*) filter (where narx_qqs_siz is null), sum(yuk_t)
      from s where haydovchi_id is not null group by haydovchi_id
      union all
      select 'marshrut', coalesce(dan_nom, '?') || ' → ' || coalesce(gacha_nom, '?'), coalesce(dan_nom, '?') || ' → ' || coalesce(gacha_nom, '?'), count(*), sum(km), sum(bosh_km) filter (where km is not null and bosh_km is not null), sum(km) filter (where bosh_km is not null), sum(jami), sum(narx_qqs_siz),
        sum(narx_qqs_siz * (1 + qqs_foiz / 100.0)) filter (where narx_qqs_siz is not null), sum(narx_qqs_siz - jami) filter (where narx_qqs_siz is not null), sum(jami) filter (where narx_qqs_siz is not null),
        sum(tonna_km), sum(jami) filter (where tonna_km is not null), sum(fakt_l) filter (where fakt_l is not null and norma_l is not null), sum(norma_l) filter (where fakt_l is not null and norma_l is not null),
        count(*) filter (where not coalesce(toliq, false)), count(*) filter (where narx_qqs_siz is null), sum(yuk_t)
      from s group by dan_nom, gacha_nom
    )
    select jsonb_build_object('ok', true, 'bolim', 'kpi', 'dan', v_dan, 'gacha', v_gacha, 'kunlar', v_kunlar,
      'qqs_izoh', 'Xarajat — ichki tannarx QQS siz; daromad QQS siz va QQS bilan alohida. Noma''lum — null (kiritilmagan).',
      'qatorlar', coalesce(jsonb_agg(jsonb_build_object('guruh', guruh, 'kalit', kalit, 'nom', nom, 'reys', reys, 'km', km, 'bosh_km', bosh_km, 'km_bosh_bilan', km_bosh_bilan,
        'xarajat', xarajat, 'daromad_qqs_siz', daromad_qqs_siz, 'daromad_qqs_bilan', round(daromad_qqs_bilan, 2), 'foyda', foyda, 'xarajat_daromadli', xarajat_daromadli,
        'tonna_km', tonna_km, 'xarajat_tonna_km', xarajat_tonna_km, 'fakt_l', fakt_l, 'norma_l', norma_l, 'yuk_t', yuk_t, 'toliq_emas', toliq_emas, 'narxsiz', narxsiz)), '[]'::jsonb))
    into v_res from agg;
    -- Mashina bandligi: reys bo'lgan kunlar / davr kunlari (faol mashinalar uchun).
    v_res := v_res || jsonb_build_object(
      'bandlik', coalesce((select jsonb_agg(jsonb_build_object('mashina_id', m.id, 'nom', m.nomi, 'band_kun', coalesce(k.kun, 0), 'foiz', round(coalesce(k.kun, 0)::numeric / v_kunlar * 100, 1)) order by m.nomi)
          from public.t2_tr_mashina m left join (select mashina_id, count(distinct sana) as kun from public.t2_tr_reys where kompaniya_id = p_kompaniya_id and sana between v_dan and v_gacha and holat in ('yolda', 'yetkazildi', 'yopildi') group by mashina_id) k on k.mashina_id = m.id
          where m.kompaniya_id = p_kompaniya_id and m.holat = 'faol'), '[]'::jsonb),
      'holatlar', coalesce((select jsonb_object_agg(holat, soni) from (select holat, count(*) as soni from public.t2_tr_reys where kompaniya_id = p_kompaniya_id and sana between v_dan and v_gacha group by holat) z), '{}'::jsonb),
      'hujjat_signal', jsonb_build_object(
        'otgan', (select count(*) from public.t2_tr_hujjat where kompaniya_id = p_kompaniya_id and holat = 'faol' and muddat < current_date),
        'yaqin', (select count(*) from public.t2_tr_hujjat where kompaniya_id = p_kompaniya_id and holat = 'faol' and muddat between current_date and current_date + 30)));
    return v_res;
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_INVALID');
end $$;

create or replace function public._t2_texnika_ijara_rol_ok(p_rol text, p_amal text) returns boolean
language sql immutable as $$
  select case p_amal
    when 'boshqarish' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto')
    when 'imzo' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'prorab', 'master')
    when 'yozish' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'prorab', 'master', 'brigadir', 'usta', 'haydovchi', 'operator', 'mexanik')
    when 'korish' then p_rol is not null
    else false end
$$;

create or replace function public.t2_texnika_ijara_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ijara_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i public.t2_texnika_ijara; v jsonb; v_kun jsonb; v_akt jsonb; v_pul boolean;
begin
  -- Mexanik soat yozadi; u va bosh muhandis stavka va summani ko'rmaydi (null = ko'rsatilmaydi). Boshqa rollar uchun avvalgidek.
  v_pul := public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'korish') not in ('mexanik', 'bosh_muhandis') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if p_ijara_id is null then
    select coalesce(jsonb_agg(z.r order by z.id desc), '[]'::jsonb) into v from (
      select x.id, jsonb_build_object(
        'id', x.id, 'obyekt_id', x.obyekt_id, 'obyekt_nom', o.nom, 'mashina_nom', x.mashina_nom, 'davlat_raqami', x.davlat_raqami,
        'tarif_birlik', x.tarif_birlik, 'narx', case when v_pul then x.narx end, 'smena_soat', x.smena_soat, 'qqs_foiz', x.qqs_foiz, 'boshlanish', x.boshlanish, 'tugash', x.tugash,
        'holat', x.holat, 'ijarachi_nom', kr.nom, 'egasi_nom', ke.nom,
        'tomon', case when x.kompaniya_id = p_kompaniya_id then 'ijarachi' else 'egasi' end,
        'kun_soni', (select count(*) from public.t2_texnika_ijara_kun k where k.ijara_id = x.id),
        'imzosiz_soni', (select count(*) from public.t2_texnika_ijara_kun k where k.ijara_id = x.id and k.imzolandi is null)) as r
        from public.t2_texnika_ijara x
        join public.t2_obyekt o on o.id = x.obyekt_id
        join public.t2_kompaniya kr on kr.id = x.kompaniya_id
        join public.t2_kompaniya ke on ke.id = x.egasi_kompaniya_id
       where (x.kompaniya_id = p_kompaniya_id or x.egasi_kompaniya_id = p_kompaniya_id) and x.holat <> 'bekor'
       order by x.id desc limit 200) z;
    return jsonb_build_object('ok', true, 'ijaralar', v);
  end if;
  select * into i from public.t2_texnika_ijara where id = p_ijara_id and (kompaniya_id = p_kompaniya_id or egasi_kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ijara topilmadi'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'sana', k.sana, 'soat', k.soat, 'izoh', k.izoh, 'yozgan_actor', k.yozgan_actor,
      'imzolandi', k.imzolandi, 'imzolagan_actor', k.imzolagan_actor) order by k.sana desc), '[]'::jsonb) into v_kun
    from (select * from public.t2_texnika_ijara_kun where ijara_id = i.id order by sana desc limit 93) k;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'oy', a.oy, 'soat_jami', a.soat_jami, 'kunlar', a.kunlar, 'miqdor', a.miqdor,
      'tarif_birlik', a.tarif_birlik, 'narx', case when v_pul then a.narx end, 'summa_qqs_siz', case when v_pul then a.summa end, 'qqs_foiz', a.qqs_foiz, 'holat', a.holat, 'qaror_izoh', a.qaror_izoh) order by a.oy desc), '[]'::jsonb) into v_akt
    from public.t2_texnika_ijara_akt a where a.ijara_id = i.id;
  return jsonb_build_object('ok', true, 'ijara', jsonb_build_object('id', i.id, 'obyekt_id', i.obyekt_id, 'mashina_nom', i.mashina_nom, 'tarif_birlik', i.tarif_birlik,
      'narx', case when v_pul then i.narx end, 'smena_soat', i.smena_soat, 'qqs_foiz', i.qqs_foiz, 'boshlanish', i.boshlanish, 'tugash', i.tugash, 'holat', i.holat,
      'tomon', case when i.kompaniya_id = p_kompaniya_id then 'ijarachi' else 'egasi' end),
    'kunlar', v_kun, 'aktlar', v_akt);
end $$;

do $grant$ declare f text; begin
  foreach f in array array['public.t2_tr_mashina_holat_v1(bigint,bigint,uuid,jsonb)', 'public.t2_tr_varaq_v1(bigint,bigint,uuid,jsonb)', 'public.t2_transport_mexanik_v1(bigint,bigint)',
    'public.t2_transport_ol_v1(bigint,bigint,text,jsonb)', 'public.t2_texnika_ijara_royxat_v1(bigint,bigint,bigint)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;

commit;
