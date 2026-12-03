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
--  7. REFERAL (foydalanuvchi -> foydalanuvchi kredit): mexanizm repoda YO'Q — pul mantig'i o'ylab topilmadi. Kelajak: alohida
--     'bonus' daftar yozuvi (meta.sabab='taklif'), shu jadvaldagi bir-hisob-bir-marta qoidasi bilan (TOKEN_EKOTIZIM_HARAKATLAR_V1 §3.3).
-- Qaytarish: .rollback.sql (kvitansiya ma'lumoti o'chadi; daftar va narxlar tegilmaydi).

-- ═══ 1. QQS sozlamasi ═══
alter table public.t2_token_sozlama add column if not exists qqs_foiz numeric(5,2) check (qqs_foiz is null or (qqs_foiz >= 0 and qqs_foiz <= 100));
update public.t2_token_sozlama set qqs_foiz = 12 where id = 1 and qqs_foiz is null;

-- ═══ 2. Kvitansiya jadvali (o'zgarmas, xesh-only) ═══
create table if not exists public.t2_token_kvitansiya (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  foydalanuvchi_id bigint,
  operation_id uuid not null unique,                  -- yechilgan 'sarf' daftar yozuvi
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
  for each row when (new.tur = 'sarf' and new.miqdor < 0 and new.operation_id is not null) execute function public._t2_token_kvitansiya_trg();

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
               'holat', case when q.id is null then 'tolangan' else 'qaytarilgan' end, 'qaytarildi', q.yaratildi) x
        from public.t2_token_kvitansiya k
        left join public.t2_token_harakat q on q.tur = 'qaytarish' and q.bogliq_operation_id = k.operation_id
       where k.kompaniya_id = p_kompaniya_id and (p_oldin is null or k.id < p_oldin)
       order by k.id desc limit v_lim) z));
end $$;
revoke all on function public.t2_token_kvitansiya_royxat_v1(bigint, bigint, integer, bigint) from public, anon, authenticated;
grant execute on function public.t2_token_kvitansiya_royxat_v1(bigint, bigint, integer, bigint) to service_role;
