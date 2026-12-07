-- T2-TOKEN-KVITANSIYA-001 (egasi qarori C, 04.12 — token qoidalari): har pullik hujjat/katak eksporti uchun ISBOTLI KVITANSIYA.
-- Mavjud tizim USTIGA quriladi (yangi daftar emas): t2_token_harakat (o'zgarmas daftar), t2_token_narx/t2_token_hisobla_v2 (narx),
-- t2_token_sarfla_v1 (yechish, mazmun xeshi bo'yicha bepul takror), t2_token_saga (yakunlash/qaytarish), f2_excel preview/tasdiq.
--
--  1. t2_token_kvitansiya — MINIMAL o'zgarmas jadval (faqat xesh, hech qanday payload/blob YO'Q; ~100 bayt/qator): har 'sarf'
--     daftar yozuviga trigger bilan BITTA kvitansiya (hujjat turi, mazmun xeshi, token, so'm, QQS foizi, foydalanuvchi, kompaniya, vaqt).
--     Hujjat/AI-hisob/disk amallari (ai_*, disk_reja, hujjat_xotira, hujjat_trafik) kvitansiyaga kirmaydi.
--     Mazmun xeshi: mavjud meta.xesh (fayl mazmuni SHA-256, docProps'siz); paket (fayl_xeshlar_yangi) — xeshlar ro'yxatining
--     kanonik JSON SHA-256 i (TS: kanonikJson + sha256, kvitansiya-xesh.ts bilan bir xil). Xesh noma'lum bo'lsa NULL (0/bo'sh emas).
--  2. t2_token_sarfla_v1 — FAQAT javobga 'kvitansiya_id' va 'qqs_foiz' qo'shildi (pul mantig'i/narx/balans O'ZGARMAGAN;
--     OLD-vs-NEW ekvivalentlik testi: supabase/tests/token-kvitansiya-pglite.mjs). O'zgarmagan mazmun (shu kompaniya + amal + xesh,
--     qaytarilmagan to'lov bor) — qayta yechilmaydi, MAVJUD kvitansiya qaytariladi; mazmun o'zgarsa — yangi xesh = yangi yechim.
--  3. t2_token_kvitansiya_qaytar_v1 — FAQAT superadmin: kvitansiyani to'liq qaytarish; sabab (>= 10 belgi) va tizim xatosi dalili
--     (xato dalil id, majburiy) shart; foydalanuvchi bekor qilishi uchun qaytarish YO'Q. Qaytarish daftarga 'qaytarish' (bogliq_operation_id)
--     sifatida yoziladi — mavjud bepul-takror/saga mantig'i qaytarilgan kvitansiyani «to'lanmagan» deb hisoblaydi.
--  4. t2_token_kvitansiya_royxat_v1 — foydalanuvchi o'z kompaniyasi kvitansiyalarini ko'radi (Kvitansiyalar ro'yxati, sahifalash).
--  5. Sinov tokeni — BIR HISOBGA BIR MARTA, server tomonida: t2_token_sinov_bonus_hisob (foydalanuvchi_id PK) + daftar BEFORE INSERT
--     trigger (faqat sinov bonusi qatorlari); eski berilganlar shu jadvalga ko'chiriladi (qayta berilmaydi).
--  6. QQS: t2_token_sozlama.qqs_foiz — yagona manba (barcha tomonlar uchun bir xil, rolga qarab istisno YO'Q). Narxlar QQS siz saqlanadi
--     (yakuniy_som), UI «QQS bilan» ko'rsatadi. Qiymat 12 — egasi tasdig'ini kutadi (PR savollari).
--  7. REFERAL (foydalanuvchi -> foydalanuvchi; egasi javobi C9): konservativ, suiiste'molga chidamli, HAMMA raqamlar t2_token_sozlama da
--     (referal_yoqilgan DEFAULT false — raqamlarni egasi tasdiqlaguncha o'chiq). Bonus FAQAT taklif qilinganning BIRINCHI PULLIK xaridi
--     (t2_tolov_hal_qil_v1 'toldirish') tasdiqlangach: taklif qiluvchiga xarid tokenining referal_foiz% i (butun token, pastga), 1 referal uchun
--     <= referal_max_token, oyiga <= referal_oy_limit. Faqat ro'yxatdan o'tish uchun bonus yo'q; taklif qilinganga sinov tokenidan boshqa bonus yo'q.
--     Bonus yo'q: o'zini taklif, bir kompaniya/INN, bir telefon/e-mail; har akkaunt hayotida bir marta taklif qilinadi (taklif_qilingan_id UNIQUE).
--     Bonus daftarda alohida 'bonus' qatori (amal='referal') + kvitansiya (tur='referal_bonus'). Birinchi xarid qaytarilsa (bogliq_operation_id bilan
--     manfiy tuzatish/qaytarish yoki superadmin RPC) bonus bekor: daftarga manfiy 'tuzatish' (balans minusga tushmaydi; yechilmagan qismi bekor_qoldiq da).
--     Kompaniya->kompaniya referal: referal_kompaniya_yoqilgan=false (o'chirilgan; RPC REFERAL_KOMPANIYA_OCHIQ_EMAS qaytaradi).
--     Referal triggeri to'lovni HECH QACHON to'smaydi (xato — ogohlantirish, referal 'kutilmoqda' qoladi).
-- Qaytarish: .rollback.sql (kvitansiya ma'lumoti o'chadi; daftar va narxlar tegilmaydi).

-- ═══ 1. QQS sozlamasi ═══
alter table public.t2_token_sozlama add column if not exists qqs_foiz numeric(5,2) check (qqs_foiz is null or (qqs_foiz >= 0 and qqs_foiz <= 100));
update public.t2_token_sozlama set qqs_foiz = 12 where id = 1 and qqs_foiz is null;

-- ═══ 2. Kvitansiya jadvali (o'zgarmas, xesh-only) ═══
create table if not exists public.t2_token_kvitansiya (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  foydalanuvchi_id bigint,
  tur text not null default 'sarf' check (tur in ('sarf', 'referal_bonus')),
  operation_id uuid not null unique,                  -- yechilgan 'sarf' (yoki referal bonus) daftar yozuvi
  amal text not null,                                 -- token amali (f2_hujjat / hujjat / smeta_import ...)
  hujjat_turi text,                                   -- meta.hujjat (F-2, AOSR, ...) — nom, payload emas
  mazmun_xesh text,                                   -- NULL = xesh noma'lum (0 emas)
  token numeric(14,2) not null check (token > 0),
  narx_som numeric(14,2),                             -- QQS siz yakuniy narx (hisob.yakuniy_som); NULL = noma'lum
  qqs_foiz numeric(5,2),                              -- yechilgan paytdagi QQS; NULL = noma'lum
  yaratildi timestamptz not null default now());
create index if not exists t2_token_kvitansiya_komp_idx on public.t2_token_kvitansiya(kompaniya_id, id desc);
create index if not exists t2_token_kvitansiya_xesh_idx on public.t2_token_kvitansiya(kompaniya_id, amal, mazmun_xesh) where mazmun_xesh is not null;
alter table public.t2_token_kvitansiya enable row level security;
revoke all on public.t2_token_kvitansiya from anon, authenticated;
comment on table public.t2_token_kvitansiya is 'Token yechish kvitansiyasi: faqat xesh va narx (payload/blob yoq). Ozgarmas. Qaytarish — daftardagi qaytarish yozuvi orqali.';

create or replace function public._t2_token_kvitansiya_ozgarmas_trg() returns trigger language plpgsql as $$
begin raise exception 'KVITANSIYA_OZGARMAS: kvitansiya faqat yoziladi (qaytarish — daftarda yangi harakat bilan)'; end $$;
drop trigger if exists t2_token_kvitansiya_ozgarmas on public.t2_token_kvitansiya;
create trigger t2_token_kvitansiya_ozgarmas before update or delete on public.t2_token_kvitansiya
  for each row execute function public._t2_token_kvitansiya_ozgarmas_trg();

-- Daftar -> kvitansiya. Hujjat/eksport sarflari; AI, disk, saqlash/trafik haqlari kvitansiyaga kirmaydi.
create or replace function public._t2_token_kvitansiya_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_xesh text; v_som numeric; v_qqs numeric;
begin
  if new.tur = 'bonus' then
    insert into public.t2_token_kvitansiya(kompaniya_id, foydalanuvchi_id, tur, operation_id, amal, hujjat_turi, token, yaratildi)
    values (new.kompaniya_id, new.foydalanuvchi_id, 'referal_bonus', new.operation_id, new.amal, 'referal', new.miqdor, new.yaratildi) on conflict (operation_id) do nothing;
    return new;
  end if;
  if new.amal in ('ai_kirish', 'ai_chiqish', 'ai_sarf', 'disk_reja', 'hujjat_xotira', 'hujjat_trafik') then return new; end if;
  v_xesh := nullif(new.meta->>'xesh', '');
  if v_xesh is null and jsonb_typeof(new.meta->'fayl_xeshlar_yangi') = 'array' and jsonb_array_length(new.meta->'fayl_xeshlar_yangi') > 0 then
    -- paket: yangi xeshlar ro'yxatining kanonik JSON (bo'shliqsiz) SHA-256 i
    v_xesh := encode(sha256(convert_to('[' || (select string_agg(to_json(e.value)::text, ',' order by e.ord)
                from jsonb_array_elements_text(new.meta->'fayl_xeshlar_yangi') with ordinality as e(value, ord)) || ']', 'UTF8')), 'hex');
  end if;
  if jsonb_typeof(new.meta->'hisob') = 'object' and new.meta->'hisob' ? 'yakuniy_som' then v_som := (new.meta->'hisob'->>'yakuniy_som')::numeric; end if;
  select qqs_foiz into v_qqs from public.t2_token_sozlama where id = 1;
  insert into public.t2_token_kvitansiya(kompaniya_id, foydalanuvchi_id, operation_id, amal, hujjat_turi, mazmun_xesh, token, narx_som, qqs_foiz, yaratildi)
  values (new.kompaniya_id, new.foydalanuvchi_id, new.operation_id, new.amal, left(nullif(new.meta->>'hujjat', ''), 80), left(v_xesh, 128),
          -new.miqdor, v_som, v_qqs, new.yaratildi)
  on conflict (operation_id) do nothing;
  return new;
end $$;
revoke all on function public._t2_token_kvitansiya_trg() from public, anon, authenticated;
drop trigger if exists t2_token_kvitansiya_trg on public.t2_token_harakat;
create trigger t2_token_kvitansiya_trg after insert on public.t2_token_harakat
  for each row when (new.operation_id is not null and ((new.tur = 'sarf' and new.miqdor < 0) or (new.tur = 'bonus' and new.amal = 'referal' and new.miqdor > 0))) execute function public._t2_token_kvitansiya_trg();

-- Mavjud (qaytarilmagan) kvitansiya: shu kompaniya + amal + xesh. Topilmasa NULL (kvitansiyagacha to'langan eski sarf).
create or replace function public._t2_token_kvitansiya_mavjud_v1(p_kompaniya_id bigint, p_amal text, p_xesh text) returns bigint
language sql stable set search_path = public, pg_temp as $$
  select k.id from public.t2_token_kvitansiya k
   where k.kompaniya_id = p_kompaniya_id and k.amal = p_amal and k.mazmun_xesh = left(p_xesh, 128)
     and not exists (select 1 from public.t2_token_harakat q where q.tur = 'qaytarish' and q.bogliq_operation_id = k.operation_id)
   order by k.id desc limit 1 $$;
revoke all on function public._t2_token_kvitansiya_mavjud_v1(bigint, text, text) from public, anon, authenticated;

-- ═══ 3. Sarf: OLD (20270111200000) tanasi + javobga kvitansiya_id va qqs_foiz. Pul mantig'i O'ZGARMAGAN. ═══
create or replace function public.t2_token_sarfla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_amal text, p_birlik_soni numeric,
  p_operation_id uuid, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_token_harakat%rowtype; v_h jsonb; v_narx numeric; v_balans numeric; v_xesh text := nullif(p_meta->>'xesh', '');
  v_fy numeric[]; v_fx text[]; v_yangi text[]; v_yy numeric[] := '{}'; v_qolgan text[]; v_i int; v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
  v_kv bigint; v_qqs numeric;
begin
  select qqs_foiz into v_qqs from public.t2_token_sozlama where id = 1;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v_prev from public.t2_token_harakat where operation_id = p_operation_id;
  if found then
    if v_prev.kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'sarflandi', -v_prev.miqdor, 'balans', public.t2_token_balans(p_kompaniya_id),
      'kvitansiya_id', (select k.id from public.t2_token_kvitansiya k where k.operation_id = p_operation_id), 'qqs_foiz', v_qqs);
  end if;
  if jsonb_typeof(v_meta->'fayl_yacheykalar') = 'array' and jsonb_array_length(v_meta->'fayl_yacheykalar') between 1 and 2000 then
    v_fy := array(select e.value::numeric from jsonb_array_elements_text(v_meta->'fayl_yacheykalar') as e);
    v_h := public.t2_token_hisobla_paket_v1(p_amal, v_fy);
  else
    v_h := public.t2_token_hisobla_v2(p_amal, p_birlik_soni);
  end if;
  if v_h is null then return jsonb_build_object('ok', false, 'code', 'AMAL_NOMALUM'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || p_kompaniya_id, 0));
  -- PAKET: hujjat bo'yicha dedup. fayl_xeshlar[i] = fayl_yacheykalar[i] hujjatining xeshi; faqat to'lanmagan (va takrorlanmagan) hujjatlar to'lanadi.
  if v_fy is not null and jsonb_typeof(v_meta->'fayl_xeshlar') = 'array' and jsonb_array_length(v_meta->'fayl_xeshlar') = cardinality(v_fy) then
    v_fx := array(select e.value from jsonb_array_elements_text(v_meta->'fayl_xeshlar') as e);
    v_yangi := public.t2_token_yangi_xeshlar_v1(p_kompaniya_id, p_amal, v_fx);
    if cardinality(v_yangi) = 0 then
      return jsonb_build_object('ok', true, 'sarflandi', 0, 'bepul_takror', true, 'hisob', v_h, 'balans', public.t2_token_balans(p_kompaniya_id), 'qqs_foiz', v_qqs);
    end if;
    v_qolgan := v_yangi;
    for v_i in 1 .. cardinality(v_fx) loop
      if v_fx[v_i] = any(v_qolgan) then
        v_yy := v_yy || v_fy[v_i];
        v_qolgan := array_remove(v_qolgan, v_fx[v_i]); -- takror xesh ikkinchi marta hisoblanmaydi
      end if;
    end loop;
    v_h := public.t2_token_hisobla_paket_v1(p_amal, v_yy);
    if v_h is null then return jsonb_build_object('ok', false, 'code', 'AMAL_NOMALUM'); end if;
    v_meta := v_meta || jsonb_build_object('fayl_xeshlar_yangi', to_jsonb(v_yangi), 'fayl_yacheykalar', to_jsonb(v_yy));
  end if;
  v_narx := (v_h->>'token')::numeric;
  -- Bir xil hujjat (mazmun xeshi) shu kompaniyada allaqachon to'langan va qaytarilmagan bo'lsa — qayta to'lov yo'q.
  if v_xesh is not null and exists (
       select 1 from public.t2_token_harakat h
        where h.kompaniya_id = p_kompaniya_id and h.tur = 'sarf' and h.amal = p_amal and h.meta->>'xesh' = v_xesh
          and not exists (select 1 from public.t2_token_harakat q where q.tur = 'qaytarish' and q.bogliq_operation_id = h.operation_id)) then
    return jsonb_build_object('ok', true, 'sarflandi', 0, 'bepul_takror', true, 'hisob', v_h, 'balans', public.t2_token_balans(p_kompaniya_id),
      'kvitansiya_id', public._t2_token_kvitansiya_mavjud_v1(p_kompaniya_id, p_amal, v_xesh), 'qqs_foiz', v_qqs);
  end if;
  v_balans := public.t2_token_balans(p_kompaniya_id);
  if v_narx > 0 and v_balans < v_narx then
    return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'kerak', v_narx, 'balans', v_balans, 'hisob', v_h, 'qqs_foiz', v_qqs);
  end if;
  if v_narx > 0 then
    insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (p_kompaniya_id, p_actor_id, -v_narx, 'sarf', p_amal, p_birlik_soni, v_meta || jsonb_build_object('hisob', v_h), p_operation_id);
  end if;
  if v_narx > 0 then select k.id into v_kv from public.t2_token_kvitansiya k where k.operation_id = p_operation_id; end if;
  return jsonb_build_object('ok', true, 'sarflandi', v_narx, 'hisob', v_h, 'balans', v_balans - v_narx, 'kvitansiya_id', v_kv, 'qqs_foiz', v_qqs);
end $$;

-- ═══ 4. Sinov tokeni: bir hisobga bir marta (server tomonida) ═══
create table if not exists public.t2_token_sinov_bonus_hisob (
  foydalanuvchi_id bigint primary key,
  kompaniya_id bigint not null,
  operation_id uuid,
  yaratildi timestamptz not null default now());
alter table public.t2_token_sinov_bonus_hisob enable row level security;
revoke all on public.t2_token_sinov_bonus_hisob from anon, authenticated;
comment on table public.t2_token_sinov_bonus_hisob is 'Sinov bonusi bir hisobga bir marta (PK=foydalanuvchi). Referal (taklif) krediti hali YOQ: kelajakda alohida bonus yozuvi (meta.sabab=taklif); bu yerda pul mantigi yoq.';
-- Eski berilganlar: shu foydalanuvchilarga sinov bonusi qayta berilmaydi.
insert into public.t2_token_sinov_bonus_hisob(foydalanuvchi_id, kompaniya_id, operation_id)
select distinct on (h.foydalanuvchi_id) h.foydalanuvchi_id, h.kompaniya_id, h.operation_id
  from public.t2_token_harakat h
 where h.tur = 'bonus' and h.foydalanuvchi_id is not null and (h.izoh = 'Sinov bonusi (bir marta)' or h.amal = 'sinov_boshlangich')
 order by h.foydalanuvchi_id, h.id
on conflict (foydalanuvchi_id) do nothing;

create or replace function public._t2_token_sinov_bonus_bir_marta_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.t2_token_sinov_bonus_hisob(foydalanuvchi_id, kompaniya_id, operation_id)
  values (new.foydalanuvchi_id, new.kompaniya_id, new.operation_id) on conflict (foydalanuvchi_id) do nothing;
  if not found then return null; end if;   -- bu hisob sinov bonusini allaqachon olgan: qator yozilmaydi (ON CONFLICT DO NOTHING chaqiruvchilarga mos)
  return new;
end $$;
revoke all on function public._t2_token_sinov_bonus_bir_marta_trg() from public, anon, authenticated;
drop trigger if exists t2_sinov_bonus_bir_marta on public.t2_token_harakat;
create trigger t2_sinov_bonus_bir_marta before insert on public.t2_token_harakat
  for each row when (new.tur = 'bonus' and new.foydalanuvchi_id is not null and (new.izoh = 'Sinov bonusi (bir marta)' or new.amal = 'sinov_boshlangich'))
  execute function public._t2_token_sinov_bonus_bir_marta_trg();

-- ═══ 5. Qaytarish — FAQAT superadmin, sabab + tizim xatosi dalili majburiy ═══
create or replace function public.t2_token_kvitansiya_qaytar_v1(p_actor_id bigint, p_kvitansiya_id bigint, p_sabab text, p_dalil_id text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_k public.t2_token_kvitansiya%rowtype; v_adm bigint; v_sabab text := btrim(coalesce(p_sabab, '')); v_dalil text := btrim(coalesce(p_dalil_id, ''));
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);                       -- superadmin bo'lmasa SUPERADMIN_KERAK (42501)
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if length(v_sabab) < 10 or length(v_sabab) > 500 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'xato', 'Sabab kamida 10 belgi.'); end if;
  if v_dalil !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{5,63}$' then return jsonb_build_object('ok', false, 'code', 'DALIL_KERAK', 'xato', 'Tizim xatosi dalili (xato id) majburiy.'); end if;
  if exists (select 1 from public.t2_token_harakat where operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
  select * into v_k from public.t2_token_kvitansiya where id = p_kvitansiya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'KVITANSIYA_TOPILMADI'); end if;
  if v_k.tur <> 'sarf' then return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI', 'xato', 'Referal bonusi alohida bekor qilinadi.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || v_k.kompaniya_id, 0));
  if exists (select 1 from public.t2_token_harakat where tur = 'qaytarish' and bogliq_operation_id = v_k.operation_id) then
    return jsonb_build_object('ok', true, 'takror', true, 'code', 'ALLAQACHON_QAYTARILGAN', 'balans', public.t2_token_balans(v_k.kompaniya_id));
  end if;
  insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, meta, operation_id, bogliq_operation_id)
  values (v_k.kompaniya_id, p_actor_id, v_k.token, 'qaytarish', v_k.amal, left(v_sabab, 300),
          jsonb_build_object('manba', 'kvitansiya_qaytar', 'kvitansiya_id', v_k.id, 'dalil_id', v_dalil, 'sabab', v_sabab, 'tur', 'tizim_xatosi'),
          p_operation_id, v_k.operation_id);
  perform public.t2_audit_yoz(v_adm, 'token_kvitansiya_qaytar', 'token', v_k.id, format('kvitansiya=%s kompaniya=%s token=%s dalil=%s', v_k.id, v_k.kompaniya_id, v_k.token, v_dalil), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'qaytarildi', v_k.token, 'kvitansiya_id', v_k.id, 'balans', public.t2_token_balans(v_k.kompaniya_id));
end $$;
revoke all on function public.t2_token_kvitansiya_qaytar_v1(bigint, bigint, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_token_kvitansiya_qaytar_v1(bigint, bigint, text, text, uuid) to service_role;

-- ═══ 6. Kvitansiyalar ro'yxati (kompaniya a'zosi; sahifalash: p_oldin = oxirgi ko'rilgan id) ═══
create or replace function public.t2_token_kvitansiya_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_limit integer default 50, p_oldin bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  return jsonb_build_object('ok', true,
    'qqs_foiz', (select qqs_foiz from public.t2_token_sozlama where id = 1),
    'kvitansiyalar', (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) from (
      select jsonb_build_object('id', k.id, 'amal', k.amal, 'hujjat', k.hujjat_turi, 'xesh', k.mazmun_xesh, 'token', k.token, 'narx_som', k.narx_som,
               'qqs_foiz', k.qqs_foiz, 'vaqt', k.yaratildi, 'mening', k.foydalanuvchi_id = p_actor_id,
               'tur', k.tur, 'holat', case when q.id is null then (case when k.tur = 'sarf' then 'tolangan' else 'berilgan' end) else (case when k.tur = 'sarf' then 'qaytarilgan' else 'bekor' end) end, 'qaytarildi', q.yaratildi) x
        from public.t2_token_kvitansiya k
        left join public.t2_token_harakat q on q.bogliq_operation_id = k.operation_id and ((k.tur = 'sarf' and q.tur = 'qaytarish') or (k.tur = 'referal_bonus' and q.tur = 'tuzatish'))
       where k.kompaniya_id = p_kompaniya_id and (p_oldin is null or k.id < p_oldin)
       order by k.id desc limit v_lim) z));
end $$;
revoke all on function public.t2_token_kvitansiya_royxat_v1(bigint, bigint, integer, bigint) from public, anon, authenticated;
grant execute on function public.t2_token_kvitansiya_royxat_v1(bigint, bigint, integer, bigint) to service_role;

-- ═══ 7. REFERAL (foydalanuvchi -> foydalanuvchi). Raqamlar sozlamada; standart: o'chiq ═══
alter table public.t2_token_sozlama add column if not exists referal_yoqilgan boolean not null default false;
alter table public.t2_token_sozlama add column if not exists referal_foiz numeric(5,2) not null default 10 check (referal_foiz >= 0 and referal_foiz <= 100);
alter table public.t2_token_sozlama add column if not exists referal_max_token numeric(12,2) not null default 500 check (referal_max_token >= 0);
alter table public.t2_token_sozlama add column if not exists referal_oy_limit integer not null default 5 check (referal_oy_limit >= 0);
alter table public.t2_token_sozlama add column if not exists referal_kompaniya_yoqilgan boolean not null default false;

create table if not exists public.t2_token_referal_kod (
  foydalanuvchi_id bigint primary key, kod text not null unique, yaratildi timestamptz not null default now());
alter table public.t2_token_referal_kod enable row level security;
revoke all on public.t2_token_referal_kod from anon, authenticated;

create table if not exists public.t2_token_referal (
  id bigint generated always as identity primary key,
  taklif_qiluvchi_id bigint not null,
  taklif_qilingan_id bigint not null unique,           -- har akkaunt hayotida faqat bir marta taklif qilinadi
  kod text not null,
  holat text not null default 'kutilmoqda' check (holat in ('kutilmoqda', 'bonus_berilgan', 'rad', 'bekor')),
  sabab text,
  xarid_operation_id uuid,                             -- birinchi pullik xarid (daftar 'toldirish')
  xarid_token numeric(14,2),
  bonus_token numeric(14,2),
  bonus_operation_id uuid unique,
  bekor_token numeric(14,2),                           -- bekor qilishda haqiqatda yechilgan
  bekor_qoldiq numeric(14,2),                          -- yechib bo'lmagan qism (taklif qiluvchi sarflab bo'lgan) — operator ko'radi
  yaratildi timestamptz not null default now(),
  hal_qilindi timestamptz,
  check (taklif_qiluvchi_id <> taklif_qilingan_id));
create index if not exists t2_token_referal_oy_idx on public.t2_token_referal(taklif_qiluvchi_id, hal_qilindi) where holat = 'bonus_berilgan';
create index if not exists t2_token_referal_xarid_idx on public.t2_token_referal(xarid_operation_id) where xarid_operation_id is not null;
alter table public.t2_token_referal enable row level security;
revoke all on public.t2_token_referal from anon, authenticated;
comment on table public.t2_token_referal is 'Referal (foydalanuvchi->foydalanuvchi): bonus faqat taklif qilinganning birinchi pullik xaridi tasdiqlangach. Raqamlar t2_token_sozlama.referal_*; standart OCHIQ EMAS.';

-- To'qnashuv: o'zini taklif, bir kompaniya, bir INN, bir telefon (oxirgi 9 raqam), bir e-mail. NULL/bo'sh = noma'lum: moslik hisoblanmaydi.
create or replace function public._t2_token_referal_toqnashuv_v1(p_a bigint, p_b bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ta text; v_tb text; v_ea text; v_eb text;
begin
  if p_a is null or p_b is null then return 'NOMALUM'; end if;
  if p_a = p_b then return 'OZINI_TAKLIF'; end if;
  if exists (select 1 from public.t2_azolik x join public.t2_azolik y on y.kompaniya_id = x.kompaniya_id
              where x.foydalanuvchi_id = p_a and y.foydalanuvchi_id = p_b and x.holat = 'faol' and y.holat = 'faol') then return 'BIR_KOMPANIYA'; end if;
  if exists (select 1 from public.t2_azolik x join public.t2_kompaniya kx on kx.id = x.kompaniya_id and nullif(btrim(kx.inn), '') is not null
              join public.t2_azolik y on y.foydalanuvchi_id = p_b and y.holat = 'faol'
              join public.t2_kompaniya ky on ky.id = y.kompaniya_id and btrim(ky.inn) = btrim(kx.inn)
              where x.foydalanuvchi_id = p_a and x.holat = 'faol') then return 'BIR_INN'; end if;
  select nullif(right(regexp_replace(coalesce(telefon, ''), '\D', '', 'g'), 9), ''), nullif(lower(btrim(coalesce(email, ''))), '') into v_ta, v_ea from public.t2_foydalanuvchi where id = p_a;
  select nullif(right(regexp_replace(coalesce(telefon, ''), '\D', '', 'g'), 9), ''), nullif(lower(btrim(coalesce(email, ''))), '') into v_tb, v_eb from public.t2_foydalanuvchi where id = p_b;
  if v_ta is not null and length(v_ta) >= 7 and v_ta = v_tb then return 'BIR_TELEFON'; end if;
  if v_ea is not null and v_ea = v_eb then return 'BIR_EMAIL'; end if;
  return null;
end $$;
revoke all on function public._t2_token_referal_toqnashuv_v1(bigint, bigint) from public, anon, authenticated;

-- Taklif kodi (bir foydalanuvchi — bitta barqaror kod; takror chaqiruv bir xil kodni qaytaradi)
create or replace function public.t2_token_referal_kod_ol_v1(p_actor_id bigint, p_operation_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kod text; v_i int := 0; v_k bigint;
begin
  if p_actor_id is null or p_actor_id <= 0 or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_referal_kod:' || p_actor_id, 0));
  select kod into v_kod from public.t2_token_referal_kod where foydalanuvchi_id = p_actor_id;
  if found then return jsonb_build_object('ok', true, 'kod', v_kod); end if;
  loop
    v_kod := upper(substr(encode(sha256(convert_to('referal:' || p_actor_id || ':' || clock_timestamp()::text || ':' || random()::text || ':' || v_i, 'UTF8')), 'hex'), 1, 8));
    begin
      insert into public.t2_token_referal_kod(foydalanuvchi_id, kod) values (p_actor_id, v_kod);
      exit;
    exception when unique_violation then v_i := v_i + 1; if v_i > 5 then raise; end if;
    end;
  end loop;
  select kompaniya_id into v_k from public.t2_azolik where foydalanuvchi_id = p_actor_id and holat = 'faol' order by id limit 1;  -- per-user amal: audit foydalanuvchining birinchi faol kompaniyasiga (yo'q bo'lsa null)
  perform public.t2_audit_yoz(v_k, 'token_referal_kod_ol', 'token', null, format('foydalanuvchi=%s kod=%s', p_actor_id, v_kod), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'kod', v_kod);
end $$;
revoke all on function public.t2_token_referal_kod_ol_v1(bigint, uuid) from public, anon, authenticated;
grant execute on function public.t2_token_referal_kod_ol_v1(bigint, uuid) to service_role;

-- Kodni bog'lash (taklif qilingan foydalanuvchi o'zi; faqat BIRINCHI pullik xariddan OLDIN; bir marta)
create or replace function public.t2_token_referal_bogla_v1(p_actor_id bigint, p_kod text, p_tur text default 'foydalanuvchi', p_operation_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_token_sozlama%rowtype; v_inv bigint; v_r public.t2_token_referal%rowtype; v_t text; v_kod text := upper(btrim(coalesce(p_kod, ''))); v_k bigint;
begin
  if p_actor_id is null or p_actor_id <= 0 or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into s from public.t2_token_sozlama where id = 1;
  if coalesce(p_tur, 'foydalanuvchi') = 'kompaniya' then
    return jsonb_build_object('ok', false, 'code', case when coalesce(s.referal_kompaniya_yoqilgan, false) then 'HALI_YOQ' else 'REFERAL_KOMPANIYA_OCHIQ_EMAS' end);
  end if;
  if not coalesce(s.referal_yoqilgan, false) then return jsonb_build_object('ok', false, 'code', 'REFERAL_OCHIQ_EMAS'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_referal_bogla:' || p_actor_id, 0));
  select k.foydalanuvchi_id into v_inv from public.t2_token_referal_kod k where k.kod = v_kod;
  select * into v_r from public.t2_token_referal where taklif_qilingan_id = p_actor_id;
  if found then
    if v_inv is not null and v_r.taklif_qiluvchi_id = v_inv then return jsonb_build_object('ok', true, 'takror', true, 'holat', v_r.holat); end if;
    return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_TAKLIF_QILINGAN');
  end if;
  if v_inv is null then return jsonb_build_object('ok', false, 'code', 'KOD_TOPILMADI'); end if;
  v_t := public._t2_token_referal_toqnashuv_v1(v_inv, p_actor_id);
  if v_t is not null then return jsonb_build_object('ok', false, 'code', v_t); end if;
  if exists (select 1 from public.t2_token_harakat h join public.t2_azolik a on a.kompaniya_id = h.kompaniya_id and a.foydalanuvchi_id = p_actor_id
              where h.tur = 'toldirish' and h.meta ? 'sorov_id') then return jsonb_build_object('ok', false, 'code', 'XARID_BOR'); end if;
  insert into public.t2_token_referal(taklif_qiluvchi_id, taklif_qilingan_id, kod) values (v_inv, p_actor_id, v_kod);
  select kompaniya_id into v_k from public.t2_azolik where foydalanuvchi_id = p_actor_id and holat = 'faol' order by id limit 1;  -- per-user amal: audit foydalanuvchining birinchi faol kompaniyasiga (yo'q bo'lsa null)
  perform public.t2_audit_yoz(v_k, 'token_referal_bogla', 'token', v_inv, format('taklif_qilingan=%s taklif_qiluvchi=%s', p_actor_id, v_inv), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'holat', 'kutilmoqda');
end $$;
revoke all on function public.t2_token_referal_bogla_v1(bigint, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_token_referal_bogla_v1(bigint, text, text, uuid) to service_role;

-- Bekor qilish (ichki): bonus_berilgan -> bekor; manfiy 'tuzatish' (balans minusga tushmaydi, yechilmagani bekor_qoldiq da). Idempotent.
create or replace function public._t2_token_referal_bekor_v1(p_referal_id bigint, p_sabab text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.t2_token_referal%rowtype; v_k bigint; v_bal numeric; v_yech numeric;
begin
  select * into r from public.t2_token_referal where id = p_referal_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if r.holat = 'bekor' then return jsonb_build_object('ok', true, 'takror', true); end if;
  if r.holat <> 'bonus_berilgan' then return jsonb_build_object('ok', false, 'code', 'BONUS_YOQ', 'holat', r.holat); end if;
  select h.kompaniya_id into v_k from public.t2_token_harakat h where h.operation_id = r.bonus_operation_id;
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || v_k, 0));
  v_bal := public.t2_token_balans(v_k);
  v_yech := least(r.bonus_token, greatest(v_bal, 0));
  if v_yech > 0 then
    insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, izoh, meta, operation_id, bogliq_operation_id)
    values (v_k, -v_yech, 'tuzatish', 'referal', left('Referal bonusi bekor qilindi: ' || coalesce(p_sabab, ''), 300),
            jsonb_build_object('referal_id', r.id, 'manba', 'referal_bekor'), md5('t2_referal_bekor:' || r.id)::uuid, r.bonus_operation_id)
    on conflict (operation_id) do nothing;
  end if;
  update public.t2_token_referal set holat = 'bekor', sabab = left(p_sabab, 300), bekor_token = v_yech, bekor_qoldiq = bonus_token - v_yech, hal_qilindi = now() where id = r.id;
  return jsonb_build_object('ok', true, 'bekor_token', v_yech, 'qoldiq', r.bonus_token - v_yech);
end $$;
revoke all on function public._t2_token_referal_bekor_v1(bigint, text) from public, anon, authenticated;

-- Birinchi pullik xarid tasdiqlandi (daftar 'toldirish', meta.sorov_id) -> bonus. To'lovni HECH QACHON to'smaydi.
create or replace function public._t2_token_referal_xarid_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid bigint; r public.t2_token_referal%rowtype; s public.t2_token_sozlama%rowtype; v_t text; v_k bigint; v_bonus numeric; v_op uuid;
begin
  begin
    select foydalanuvchi_id into v_uid from public.t2_tolov_sorov where id = nullif(new.meta->>'sorov_id', '')::bigint;
    if v_uid is null then return new; end if;
    select * into r from public.t2_token_referal where taklif_qilingan_id = v_uid and holat = 'kutilmoqda' for update;
    if not found then return new; end if;
    select * into s from public.t2_token_sozlama where id = 1;
    perform pg_advisory_xact_lock(hashtextextended('t2_referal:' || r.taklif_qiluvchi_id, 0));
    v_t := case
      when not coalesce(s.referal_yoqilgan, false) then 'REFERAL_OCHIQ_EMAS'
      else public._t2_token_referal_toqnashuv_v1(r.taklif_qiluvchi_id, r.taklif_qilingan_id) end;
    if v_t is null then
      select a.kompaniya_id into v_k from public.t2_azolik a where a.foydalanuvchi_id = r.taklif_qiluvchi_id and a.holat = 'faol' order by (a.rol = 'boss') desc, a.id limit 1;
      if v_k is null then v_t := 'KOMPANIYA_YOQ'; end if;
    end if;
    if v_t is null and (select count(*) from public.t2_token_referal x where x.taklif_qiluvchi_id = r.taklif_qiluvchi_id and x.holat = 'bonus_berilgan'
                           and x.hal_qilindi >= date_trunc('month', now())) >= s.referal_oy_limit then v_t := 'OYLIK_LIMIT'; end if;
    v_bonus := least(floor(new.miqdor * s.referal_foiz / 100), s.referal_max_token);
    if v_t is null and v_bonus <= 0 then v_t := 'BONUS_NOL'; end if;
    if v_t is not null then
      update public.t2_token_referal set holat = 'rad', sabab = v_t, xarid_operation_id = new.operation_id, xarid_token = new.miqdor, hal_qilindi = now() where id = r.id;
      return new;
    end if;
    v_op := md5('t2_referal_bonus:' || r.id)::uuid;
    insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, meta, operation_id)
    values (v_k, r.taklif_qiluvchi_id, v_bonus, 'bonus', 'referal', 'Referal bonusi (taklif qilinganning birinchi xaridi)',
            jsonb_build_object('referal_id', r.id, 'xarid_operation_id', new.operation_id), v_op)
    on conflict (operation_id) do nothing;
    update public.t2_token_referal set holat = 'bonus_berilgan', xarid_operation_id = new.operation_id, xarid_token = new.miqdor, bonus_token = v_bonus, bonus_operation_id = v_op, hal_qilindi = now() where id = r.id;
  exception when others then
    raise warning 'REFERAL_XATO (to''lov to''smaydi): %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public._t2_token_referal_xarid_trg() from public, anon, authenticated;
drop trigger if exists t2_token_referal_xarid on public.t2_token_harakat;
create trigger t2_token_referal_xarid after insert on public.t2_token_harakat
  for each row when (new.tur = 'toldirish' and new.miqdor > 0 and new.meta ? 'sorov_id') execute function public._t2_token_referal_xarid_trg();

-- Birinchi xarid qaytarildi (bogliq_operation_id bilan manfiy tuzatish/qaytarish) -> bonus avtomatik bekor
create or replace function public._t2_token_referal_xarid_qaytdi_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint;
begin
  begin
    select id into v_id from public.t2_token_referal where xarid_operation_id = new.bogliq_operation_id and holat = 'bonus_berilgan';
    if v_id is not null then perform public._t2_token_referal_bekor_v1(v_id, 'birinchi xarid qaytarildi'); end if;
  exception when others then raise warning 'REFERAL_BEKOR_XATO: %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public._t2_token_referal_xarid_qaytdi_trg() from public, anon, authenticated;
drop trigger if exists t2_token_referal_xarid_qaytdi on public.t2_token_harakat;
create trigger t2_token_referal_xarid_qaytdi after insert on public.t2_token_harakat
  for each row when (new.bogliq_operation_id is not null and new.miqdor < 0 and new.tur in ('tuzatish', 'qaytarish') and coalesce(new.meta->>'manba', '') <> 'referal_bekor')
  execute function public._t2_token_referal_xarid_qaytdi_trg();

-- Superadmin: qo'lda bekor (xarid qaytarilgan, lekin bog'lanmagan tuzatish bilan)
create or replace function public.t2_token_referal_bekor_v1(p_actor_id bigint, p_referal_id bigint, p_sabab text, p_operation_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint; v_r jsonb;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if length(btrim(coalesce(p_sabab, ''))) < 10 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  v_r := public._t2_token_referal_bekor_v1(p_referal_id, btrim(p_sabab));
  if (v_r->>'ok')::boolean and v_r->>'takror' is null then
    perform public.t2_audit_yoz(v_adm, 'token_referal_bekor', 'token', p_referal_id, format('referal=%s sabab=%s', p_referal_id, left(btrim(p_sabab), 200)), 'actor:' || p_actor_id, null);
  end if;
  return v_r;
end $$;
revoke all on function public.t2_token_referal_bekor_v1(bigint, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_token_referal_bekor_v1(bigint, bigint, text, uuid) to service_role;

-- Foydalanuvchi o'z referal holati (kod, natijalar, joriy qoida). Boshqa foydalanuvchi shaxsi chiqmaydi.
create or replace function public.t2_token_referal_holat_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_token_sozlama%rowtype;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into s from public.t2_token_sozlama where id = 1;
  return jsonb_build_object('ok', true, 'yoqilgan', s.referal_yoqilgan, 'foiz', s.referal_foiz, 'max_token', s.referal_max_token, 'oy_limit', s.referal_oy_limit,
    'kod', (select kod from public.t2_token_referal_kod where foydalanuvchi_id = p_actor_id),
    'kutilmoqda', (select count(*) from public.t2_token_referal where taklif_qiluvchi_id = p_actor_id and holat = 'kutilmoqda'),
    'bonus_soni', (select count(*) from public.t2_token_referal where taklif_qiluvchi_id = p_actor_id and holat = 'bonus_berilgan'),
    'bonus_jami', (select coalesce(sum(bonus_token), 0) from public.t2_token_referal where taklif_qiluvchi_id = p_actor_id and holat = 'bonus_berilgan'),
    'oy_bonus_soni', (select count(*) from public.t2_token_referal where taklif_qiluvchi_id = p_actor_id and holat = 'bonus_berilgan' and hal_qilindi >= date_trunc('month', now())),
    'meni_taklif_qilgan', exists (select 1 from public.t2_token_referal where taklif_qilingan_id = p_actor_id));
end $$;
revoke all on function public.t2_token_referal_holat_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_token_referal_holat_v1(bigint, bigint) to service_role;
