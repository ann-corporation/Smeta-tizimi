-- OBUNA-LIMIT-20261218 (egasi 18.12.2026): obuna (Bepul / Pro / Max; kompaniya uchun Jamoa Pro / Jamoa Max), oylik | yillik,
--   Claude kabi 5 soatlik va haftalik token oynasi; ortiqcha — token balansidan (yoqilgan bo'lsa). 05.12 dagi «obuna yo'q» qarori BEKOR.
-- Egasi so'zi (18.12): «oylik yillik obunalar va turlariga ko'ra tokenlarni xuddi claude daka 5 soatlik haftalik qilinishi kerak,
--   ortiqchasi uchun token sotib olishni yo'lga qo'yish kerak, foydalanuvchi va kompaniya darajasida ishlashi kerak.»
-- Kontrakt: D:\Dev\obuna-limit-dizayn.md (RPC shakli UI va native uchun qat'iy).
--
-- Nima o'zgaradi:
--   1) YANGI jadvallar (eski t2_tarif / t2_obuna ga TEGILMAYDI): t2_obuna_reja (katalog), t2_obuna_faol (obunalar), t2_obuna_oyna
--      (har obuna x a'zo — BITTA qator: joriy 5 soatlik va haftalik oyna; o'rin = shu qator), t2_obuna_sorov (SINOV: so'rov -> superadmin).
--      Seed: bepul/pro/max (shaxsiy), jamoa_pro/jamoa_max (kompaniya). Narx va limitlar PLACEHOLDER (null, narx_belgilandi = null) —
--      bunday reja sotilmaydi; egasi pultdan qo'yadi.
--   2) YAGONA helper _t2_obuna_yech_v1(kompaniya, actor, token, majburiy, sinov): qaysi manbadan yechiladi — 'obuna' (oyna ichida;
--      balans kamaymaydi) | 'balans' (obuna yo'q yoki ortiqcha ruxsat) | LIMIT_TUGADI (+ tiklanadi). Mijoz narxi (token soni) O'ZGARMAYDI.
--      Ulangan sarf yo'llari: t2_token_sarfla_v1 (hujjat/eksport), t2_agent_sarf_yoz_v1 + t2_agent_sarf_tekshir_v1 (AI),
--      t2_disk_ortiqcha_yech_v1 + _t2_disk_qarz_yech_v1 (disk ortiqchasi — aktorsiz kompaniya sarfi: helper har doim 'balans').
--      Trafik (t2_hm_hisobla_v1 ichidagi hujjat_trafik) ham aktorsiz kompaniya sarfi — helper natijasi o'sha 'balans', funksiya o'zgarmadi.
--   3) Obuna bilan qoplangan sarf daftarga AVVALGIDEK yoziladi (tur='sarf', miqdor = -token, kvitansiya, bepul takror, saga), faqat
--      meta.obuna_id bilan; t2_token_balans shunday qatorlarni (va ularning qaytarishini) hisobga OLMAYDI. Qaytarishda oyna tiklanadi (trigger).
--   4) Faol obuna YO'Q bo'lsa xatti-harakat AYNAN avvalgidek (pglite: supabase/tests/obuna-limit-pglite.mjs, OLD-vs-NEW ekvivalentlik).
-- Oyna qoidasi (hujjatlashtirildi):
--   • 5 soatlik: oynadagi BIRINCHI sarf vaqtidan 5 soat (Claude kabi); muddat o'tgach keyingi sarf yangi oyna ochadi.
--   • Haftalik: obuna BOSHLANGAN vaqtdan davriy 7 kunlik oyna (boshlandi + 7k * n). Sarf actor bo'yicha (kompaniya rejasida har a'zo o'z limiti).
--   • Limit null (placeholder) = obuna qoplamaydi (hammasi ortiqcha). Sarf ikkala oynaga sig'sagina 'obuna'.
--   • Kontekst: kompaniyaning faol 'kompaniya' rejasi (o'rin bo'lsa — birinchi sarfda beriladi, orinlar sonigacha); bo'lmasa a'zoning
--     'shaxsiy' rejasi; bo'lmasa obunasiz. Ortiqcha: kompaniya rejasida kompaniya balansi, shaxsiyda foydalanuvchining shaxsiy ish joyi balansi.
-- Javoblarda limit token soni va narx tannarxi YO'Q (faqat foiz va vaqt); superadmin raqamlari faqat pult RPC larida.
-- Prod'ga egasi «ha» desagina qo'llanadi. Qaytarish: .rollback.sql. Qabul: .acceptance.sql. BEGIN/COMMIT yo'q.
set local statement_timeout = '60s';

-- ═══ 1. Jadvallar ═══
create table if not exists public.t2_obuna_reja (
  kod text primary key check (kod ~ '^[a-z][a-z0-9_]{1,30}$'),
  nom text not null check (length(nom) between 1 and 80),
  daraja text not null check (daraja in ('shaxsiy', 'kompaniya')),
  tavsif text check (tavsif is null or length(tavsif) <= 300),
  oylik_som numeric(14,2) check (oylik_som is null or oylik_som >= 0),       -- QQS siz
  yillik_som numeric(14,2) check (yillik_som is null or yillik_som >= 0),    -- QQS siz
  narx_belgilandi boolean,                                                    -- null/false = placeholder: sotilmaydi
  limit_5soat numeric(14,2) check (limit_5soat is null or limit_5soat >= 0), -- QURAI token; null = qoplamaydi
  limit_hafta numeric(14,2) check (limit_hafta is null or limit_hafta >= 0),
  imkoniyatlar jsonb not null default '[]'::jsonb check (jsonb_typeof(imkoniyatlar) = 'array'),
  tartib integer not null default 0,
  faol boolean not null default true,
  yangilandi timestamptz not null default now());

create table if not exists public.t2_obuna_faol (
  id bigint generated always as identity primary key,
  reja_kod text not null references public.t2_obuna_reja(kod),
  daraja text not null check (daraja in ('shaxsiy', 'kompaniya')),
  kompaniya_id bigint references public.t2_kompaniya(id) on delete cascade,
  foydalanuvchi_id bigint,
  davr text not null check (davr in ('oylik', 'yillik')),
  orinlar integer not null default 1 check (orinlar between 1 and 1000),
  boshlandi timestamptz not null default now(),
  tugaydi timestamptz not null,
  holat text not null default 'faol' check (holat in ('faol', 'bekor', 'almashtirildi')),
  ortiqcha_ruxsat boolean not null default false,
  sorov_id bigint,
  operation_id uuid unique,
  berdi_actor_id bigint,
  yaratildi timestamptz not null default now(),
  check ((daraja = 'kompaniya' and kompaniya_id is not null) or (daraja = 'shaxsiy' and foydalanuvchi_id is not null)),
  check (tugaydi > boshlandi));
create unique index if not exists t2_obuna_faol_kompaniya_uq on public.t2_obuna_faol(kompaniya_id) where holat = 'faol' and daraja = 'kompaniya';
create unique index if not exists t2_obuna_faol_shaxsiy_uq on public.t2_obuna_faol(foydalanuvchi_id) where holat = 'faol' and daraja = 'shaxsiy';

create table if not exists public.t2_obuna_oyna (
  obuna_id bigint not null references public.t2_obuna_faol(id) on delete cascade,
  foydalanuvchi_id bigint not null,
  oyna5_boshlandi timestamptz,
  oyna5_sarf numeric(14,2) not null default 0 check (oyna5_sarf >= 0),
  hafta_boshlandi timestamptz,
  hafta_sarf numeric(14,2) not null default 0 check (hafta_sarf >= 0),
  yaratildi timestamptz not null default now(),
  primary key (obuna_id, foydalanuvchi_id));

create table if not exists public.t2_obuna_sorov (
  id bigint generated always as identity primary key,
  foydalanuvchi_id bigint not null,
  kompaniya_id bigint references public.t2_kompaniya(id) on delete cascade,  -- kompaniya rejasi; shaxsiyda null
  reja_kod text not null references public.t2_obuna_reja(kod),
  davr text not null check (davr in ('oylik', 'yillik')),
  orinlar integer not null default 1 check (orinlar between 1 and 1000),
  holat text not null default 'kutilmoqda' check (holat in ('kutilmoqda', 'tasdiqlandi', 'rad', 'bekor')),
  sabab text check (sabab is null or length(sabab) <= 300),
  obuna_id bigint,
  operation_id uuid not null unique,
  hal_actor_id bigint,
  yaratildi timestamptz not null default now(),
  hal_qilindi timestamptz);
create index if not exists t2_obuna_sorov_kutilmoqda_idx on public.t2_obuna_sorov(yaratildi) where holat = 'kutilmoqda';

alter table public.t2_obuna_reja enable row level security;
alter table public.t2_obuna_faol enable row level security;
alter table public.t2_obuna_oyna enable row level security;
alter table public.t2_obuna_sorov enable row level security;
revoke all on public.t2_obuna_reja, public.t2_obuna_faol, public.t2_obuna_oyna, public.t2_obuna_sorov from public, anon, authenticated;
comment on table public.t2_obuna_reja is 'Obuna rejalari (egasi 18.12). Narx QQS siz; narx_belgilandi=true bo''lmasa sotilmaydi. Limitlar — QURAI token (mijozga faqat foiz).';
comment on table public.t2_obuna_oyna is 'Har obuna x a''zo: joriy 5 soatlik va haftalik oyna sarfi (bitta qator — DB yengil). Qator = band o''rin.';

-- Seed: PLACEHOLDER (narx va limitlarni egasi qo'yadi)
insert into public.t2_obuna_reja(kod, nom, daraja, tavsif, tartib) values
  ('bepul', 'Bepul', 'shaxsiy', 'Boshlang''ich shaxsiy reja', 10),
  ('pro', 'Pro', 'shaxsiy', 'Faol foydalanuvchi uchun', 20),
  ('max', 'Max', 'shaxsiy', 'Eng katta shaxsiy limit', 30),
  ('jamoa_pro', 'Jamoa Pro', 'kompaniya', 'Kompaniya: har a''zo — bitta o''rin', 40),
  ('jamoa_max', 'Jamoa Max', 'kompaniya', 'Kompaniya: katta limit, har a''zo — bitta o''rin', 50)
on conflict (kod) do nothing;

-- ═══ 2. Balans: obuna bilan qoplangan sarf (va uning qaytarishi) balansga kirmaydi ═══
create or replace function public.t2_token_balans(p_kompaniya_id bigint) returns numeric
language sql stable set search_path = public, pg_temp as $$
  select coalesce(sum(miqdor), 0) from public.t2_token_harakat where kompaniya_id = p_kompaniya_id and not (meta ? 'obuna_id') $$;

-- ═══ 3. Oyna yordamchilari ═══
create or replace function public._t2_obuna_hafta_boshi_v1(p_boshlandi timestamptz, p_vaqt timestamptz) returns timestamptz
language sql immutable set search_path = public, pg_temp as $$
  select p_boshlandi + make_interval(days => 7 * floor(greatest(extract(epoch from (p_vaqt - p_boshlandi)), 0) / 604800)::integer) $$;

-- Kontekst: kompaniya rejasi (o'rin bo'lsa) > shaxsiy reja > yo'q. p_orin_ber: birinchi sarfda o'rin beriladi (orinlar sonigacha).
create or replace function public._t2_obuna_kontekst_v1(p_kompaniya_id bigint, p_actor_id bigint, p_orin_ber boolean default false)
returns public.t2_obuna_faol language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype; v_n integer;
begin
  if p_actor_id is null then return null; end if;
  if p_kompaniya_id is not null then
    select * into o from public.t2_obuna_faol
     where kompaniya_id = p_kompaniya_id and daraja = 'kompaniya' and holat = 'faol' and boshlandi <= now() and tugaydi > now();
    if found then
      if exists (select 1 from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id) then return o; end if;
      if p_orin_ber then perform pg_advisory_xact_lock(hashtextextended('t2_obuna_orin:' || o.id, 0)); end if;
      select count(*) into v_n from public.t2_obuna_oyna where obuna_id = o.id;
      if v_n < o.orinlar then
        if p_orin_ber then insert into public.t2_obuna_oyna(obuna_id, foydalanuvchi_id) values (o.id, p_actor_id) on conflict do nothing; end if;
        return o;
      end if;
    end if;
  end if;
  select * into o from public.t2_obuna_faol
   where foydalanuvchi_id = p_actor_id and daraja = 'shaxsiy' and holat = 'faol' and boshlandi <= now() and tugaydi > now();
  if found then return o; end if;
  return null;
end $$;

-- ═══ 4. YAGONA helper: qaysi manbadan yechiladi ═══
-- Natija: {manba:'obuna', obuna_id, hamyon} | {manba:'balans', hamyon[, ortiqcha:true, obuna_id]} | {manba:null, code:'LIMIT_TUGADI', tiklanadi, oyna, obuna_id}.
-- hamyon — balansdan yechiladigan kompaniya (obunasiz va kompaniya rejasida = p_kompaniya_id; shaxsiy rejada — shaxsiy ish joyi).
-- p_majburiy: sarf allaqachon bo'lgan (AI javobi) — ortiqcha ruxsat yo'q bo'lsa ham obuna qoplaydi (oyna 100% dan oshadi, Claude kabi).
-- p_sinov: faqat tekshiruv (hech narsa yozilmaydi).
create or replace function public._t2_obuna_yech_v1(p_kompaniya_id bigint, p_actor_id bigint, p_token numeric,
  p_majburiy boolean default false, p_sinov boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype; r public.t2_obuna_oyna%rowtype; j public.t2_obuna_reja%rowtype; v_hamyon bigint := p_kompaniya_id;
  v5b timestamptz; v5s numeric; vhb timestamptz; vhs numeric; v_sig5 boolean; v_sigh boolean; v_tik timestamptz;
begin
  if p_actor_id is null or p_token is null or p_token <= 0 then return jsonb_build_object('manba', 'balans', 'hamyon', p_kompaniya_id); end if;
  o := public._t2_obuna_kontekst_v1(p_kompaniya_id, p_actor_id, not coalesce(p_sinov, false));
  if o.id is null then return jsonb_build_object('manba', 'balans', 'hamyon', p_kompaniya_id); end if;
  if o.daraja = 'shaxsiy' then
    v_hamyon := coalesce((select k.id from public.t2_kompaniya k where k.shaxsiy_egasi_id = p_actor_id), p_kompaniya_id);
  end if;
  select * into j from public.t2_obuna_reja where kod = o.reja_kod;
  if coalesce(p_sinov, false) then
    select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
  else
    perform pg_advisory_xact_lock(hashtextextended('t2_obuna_oyna:' || o.id || ':' || p_actor_id, 0));
    insert into public.t2_obuna_oyna(obuna_id, foydalanuvchi_id) values (o.id, p_actor_id) on conflict do nothing;
    select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id for update;
  end if;
  v5b := case when r.oyna5_boshlandi is not null and now() < r.oyna5_boshlandi + interval '5 hours' then r.oyna5_boshlandi end;
  v5s := case when v5b is not null then r.oyna5_sarf else 0 end;
  vhb := public._t2_obuna_hafta_boshi_v1(o.boshlandi, now());
  vhs := case when r.hafta_boshlandi = vhb then r.hafta_sarf else 0 end;
  v_sig5 := j.limit_5soat is not null and v5s + p_token <= j.limit_5soat;
  v_sigh := j.limit_hafta is not null and vhs + p_token <= j.limit_hafta;
  if (v_sig5 and v_sigh) or (coalesce(p_majburiy, false) and not o.ortiqcha_ruxsat) then
    if not coalesce(p_sinov, false) then
      update public.t2_obuna_oyna set oyna5_boshlandi = coalesce(v5b, now()), oyna5_sarf = v5s + p_token, hafta_boshlandi = vhb, hafta_sarf = vhs + p_token
       where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
    end if;
    return jsonb_build_object('manba', 'obuna', 'obuna_id', o.id, 'hamyon', v_hamyon);
  end if;
  if o.ortiqcha_ruxsat then return jsonb_build_object('manba', 'balans', 'ortiqcha', true, 'obuna_id', o.id, 'hamyon', v_hamyon); end if;
  v_tik := greatest(case when not v_sig5 then v5b + interval '5 hours' end, case when not v_sigh then vhb + interval '7 days' end);
  return jsonb_build_object('manba', null, 'code', 'LIMIT_TUGADI', 'tiklanadi', v_tik, 'oyna', case when not v_sigh then 'hafta' else '5soat' end, 'obuna_id', o.id);
end $$;

-- ═══ 5. Qaytarish: obuna sarfining qaytarishi ham balansga kirmaydi (meta.obuna_id), oyna tiklanadi ═══
create or replace function public._t2_obuna_qaytarish_belgi_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_m jsonb;
begin
  select h.meta into v_m from public.t2_token_harakat h where h.operation_id = new.bogliq_operation_id and h.tur = 'sarf';
  if v_m ? 'obuna_id' then new.meta := coalesce(new.meta, '{}'::jsonb) || jsonb_build_object('obuna_id', v_m->'obuna_id'); end if;
  return new;
end $$;
drop trigger if exists t2_obuna_qaytarish_belgi on public.t2_token_harakat;
create trigger t2_obuna_qaytarish_belgi before insert on public.t2_token_harakat
  for each row when (new.tur = 'qaytarish' and new.bogliq_operation_id is not null) execute function public._t2_obuna_qaytarish_belgi_trg();

-- AFTER: faqat haqiqatda yozilgan qaytarish (ON CONFLICT DO NOTHING qatorlari oynaga ta'sir qilmaydi).
create or replace function public._t2_obuna_qaytarish_oyna_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_token_harakat%rowtype;
begin
  select * into s from public.t2_token_harakat where operation_id = new.bogliq_operation_id and tur = 'sarf';
  if not found or not (s.meta ? 'obuna_id') then return null; end if;
  update public.t2_obuna_oyna set
      oyna5_sarf = case when oyna5_boshlandi is not null and s.yaratildi >= oyna5_boshlandi then greatest(oyna5_sarf + s.miqdor, 0) else oyna5_sarf end,
      hafta_sarf = case when hafta_boshlandi is not null and s.yaratildi >= hafta_boshlandi then greatest(hafta_sarf + s.miqdor, 0) else hafta_sarf end
   where obuna_id = (s.meta->>'obuna_id')::bigint and foydalanuvchi_id = s.foydalanuvchi_id;
  return null;
end $$;
drop trigger if exists t2_obuna_qaytarish_oyna on public.t2_token_harakat;
create trigger t2_obuna_qaytarish_oyna after insert on public.t2_token_harakat
  for each row when (new.tur = 'qaytarish' and new.bogliq_operation_id is not null and new.meta ? 'obuna_id') execute function public._t2_obuna_qaytarish_oyna_trg();

-- ═══ 6. Sarf: 20270204001100 tanasi + manba tanlovi (helper). Narx (token soni) formulasi O'ZGARMAGAN. ═══
create or replace function public.t2_token_sarfla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_amal text, p_birlik_soni numeric,
  p_operation_id uuid, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_token_harakat%rowtype; v_h jsonb; v_narx numeric; v_balans numeric; v_xesh text := nullif(p_meta->>'xesh', '');
  v_fy numeric[]; v_fx text[]; v_yangi text[]; v_yy numeric[] := '{}'; v_qolgan text[]; v_i int; v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
  v_kv bigint; v_qqs numeric; v_y jsonb; v_hamyon bigint := p_kompaniya_id; v_qosh jsonb := '{}'::jsonb;
begin
  select qqs_foiz into v_qqs from public.t2_token_sozlama where id = 1;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v_prev from public.t2_token_harakat where operation_id = p_operation_id;
  if found then
    if v_prev.kompaniya_id <> p_kompaniya_id and coalesce(v_prev.meta->>'kontekst_kompaniya_id', '') <> p_kompaniya_id::text then
      return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND');
    end if;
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
  -- OBUNA: qaysi manbadan (yagona helper). Faol obuna yo'q bo'lsa — manba 'balans', hamyon = shu kompaniya (avvalgidek).
  if v_narx > 0 then
    v_y := public._t2_obuna_yech_v1(p_kompaniya_id, p_actor_id, v_narx);
    if v_y->>'code' = 'LIMIT_TUGADI' then
      return jsonb_build_object('ok', false, 'code', 'LIMIT_TUGADI', 'tiklanadi', v_y->'tiklanadi', 'oyna', v_y->'oyna', 'kerak', v_narx, 'hisob', v_h, 'qqs_foiz', v_qqs);
    end if;
    if v_y->>'manba' = 'obuna' then
      insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
      values (p_kompaniya_id, p_actor_id, -v_narx, 'sarf', p_amal, p_birlik_soni,
              v_meta || jsonb_build_object('hisob', v_h, 'obuna_id', (v_y->>'obuna_id')::bigint), p_operation_id);
      select k.id into v_kv from public.t2_token_kvitansiya k where k.operation_id = p_operation_id;
      return jsonb_build_object('ok', true, 'sarflandi', v_narx, 'hisob', v_h, 'balans', public.t2_token_balans(p_kompaniya_id), 'kvitansiya_id', v_kv,
        'qqs_foiz', v_qqs, 'manba', 'obuna');
    end if;
    if v_y ? 'obuna_id' then v_qosh := jsonb_build_object('manba', 'balans', 'ortiqcha', true); end if;
    v_hamyon := coalesce((v_y->>'hamyon')::bigint, p_kompaniya_id);
    if v_hamyon <> p_kompaniya_id then
      perform pg_advisory_xact_lock(hashtextextended('t2_token:' || v_hamyon, 0));
      v_meta := v_meta || jsonb_build_object('kontekst_kompaniya_id', p_kompaniya_id);
    end if;
  end if;
  v_balans := public.t2_token_balans(v_hamyon);
  if v_narx > 0 and v_balans < v_narx then
    return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'kerak', v_narx, 'balans', v_balans, 'hisob', v_h, 'qqs_foiz', v_qqs) || v_qosh;
  end if;
  if v_narx > 0 then
    insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (v_hamyon, p_actor_id, -v_narx, 'sarf', p_amal, p_birlik_soni, v_meta || jsonb_build_object('hisob', v_h), p_operation_id);
  end if;
  if v_narx > 0 then select k.id into v_kv from public.t2_token_kvitansiya k where k.operation_id = p_operation_id; end if;
  return jsonb_build_object('ok', true, 'sarflandi', v_narx, 'hisob', v_h, 'balans', v_balans - v_narx, 'kvitansiya_id', v_kv, 'qqs_foiz', v_qqs) || v_qosh;
end $$;

-- ═══ 7. AI: tekshiruv (oldin) va yozish (keyin). Narx (ustama, kurs, token) O'ZGARMAGAN — faqat manba. ═══
create or replace function public.t2_agent_sarf_tekshir_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; pl public.t2_agent_byudjet%rowtype; ko public.t2_agent_byudjet%rowtype; z public.t2_agent_kompaniya_sozlama%rowtype; v_pl numeric; v_ko numeric; v_tok numeric;
  v_y jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  select * into pl from t2_agent_byudjet where kompaniya_id is null;
  if not found or not pl.faol then return jsonb_build_object('ok', false, 'code', 'BYUDJET_YOQ', 'xabar', 'AI uchun oylik limit belgilanmagan'); end if;
  v_pl := public._t2_agent_oy_sarfi_v1(null);
  if v_pl >= pl.oylik_limit_usd then return jsonb_build_object('ok', false, 'code', 'BYUDJET_TUGADI', 'doira', 'platforma', 'xabar', 'AI ning platforma oylik limiti tugadi'); end if;
  if p_kompaniya_id is not null then
    select * into z from t2_agent_kompaniya_sozlama where kompaniya_id = p_kompaniya_id;
    if found and not z.ai_yoqilgan then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_AI_OCHIQ', 'xabar', 'Kompaniya admini AI ni o''chirgan'); end if;
    if found and z.oylik_token_limit is not null then
      select coalesce(sum(mijoz_token), 0) into v_tok from t2_agent_sarf where kompaniya_id = p_kompaniya_id and vaqt >= date_trunc('month', now());
      if v_tok >= z.oylik_token_limit then return jsonb_build_object('ok', false, 'code', 'TOKEN_LIMIT_TUGADI', 'xabar', 'Kompaniyaning AI oylik token limiti tugadi'); end if;
    end if;
    select * into ko from t2_agent_byudjet where kompaniya_id = p_kompaniya_id and faol;
    if found then
      v_ko := public._t2_agent_oy_sarfi_v1(p_kompaniya_id);
      if v_ko >= ko.oylik_limit_usd then return jsonb_build_object('ok', false, 'code', 'BYUDJET_TUGADI', 'doira', 'kompaniya', 'xabar', 'Kompaniyaning AI oylik limiti tugadi'); end if;
    end if;
    -- OBUNA (yagona helper, faqat tekshiruv): oynada joy bo'lsa — balans shart emas; to'lgan va ortiqcha yopiq — LIMIT_TUGADI.
    v_y := public._t2_obuna_yech_v1(p_kompaniya_id, p_actor_id, 1, false, true);
    if v_y->>'code' = 'LIMIT_TUGADI' then
      return jsonb_build_object('ok', false, 'code', 'LIMIT_TUGADI', 'tiklanadi', v_y->'tiklanadi', 'oyna', v_y->'oyna', 'xabar', 'Obuna limiti tugadi');
    end if;
    if v_y->>'manba' <> 'obuna' and public.t2_token_balans(coalesce((v_y->>'hamyon')::bigint, p_kompaniya_id)) <= 0 then
      return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'xabar', 'Tokenlar yetarli emas — hisobni to''ldiring');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'platforma_qoldi_usd', pl.oylik_limit_usd - v_pl, 'ogohlantirish', v_pl >= pl.oylik_limit_usd * pl.ogohlantirish_foiz / 100.0);
end $$;

create or replace function public.t2_agent_sarf_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_profil text, p_amal text, p_model text,
  p_kirish integer, p_chiqish integer, p_narx_usd numeric default null, p_muvaffaqiyat boolean default true)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; v_narx numeric; v_manba text := 'hisob'; k public.t2_agent_model_katalog%rowtype; s public.t2_token_sozlama%rowtype;
  v_ust numeric; v_mijoz numeric; v_token numeric; v_som numeric; v_y jsonb; v_meta jsonb; v_hamyon bigint;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  if p_amal is null or p_amal !~ '^[a-z_]{2,30}$' then return jsonb_build_object('ok', false, 'code', 'AMAL_INVALID'); end if;
  if p_narx_usd is not null and p_narx_usd >= 0 and p_narx_usd < 1000 then v_narx := p_narx_usd; v_manba := 'provayder';
  elsif p_model is not null then
    select * into k from t2_agent_model_katalog where id = p_model;
    if found and k.narx_kirish_usd is not null and k.narx_chiqish_usd is not null then
      v_narx := (greatest(coalesce(p_kirish, 0), 0) * k.narx_kirish_usd + greatest(coalesce(p_chiqish, 0), 0) * k.narx_chiqish_usd) / 1000000.0; v_manba := 'katalog';
    end if;
  end if;
  if p_kompaniya_id is not null and v_narx is not null and v_narx > 0 then
    select * into s from t2_token_sozlama where id = 1;
    v_ust := public._t2_agent_ustama_v1(p_kompaniya_id);
    v_mijoz := round(v_narx * (1 + v_ust / 100.0), 6);
    v_som := v_mijoz * s.usd_kurs;
    v_token := greatest(ceil(v_som / s.token_som), 1);
  end if;
  insert into t2_agent_sarf (kompaniya_id, actor_id, profil_kod, amal, model_id, kirish_token, chiqish_token, narx_usd, manba, muvaffaqiyat, mijoz_usd, mijoz_token, ustama_foiz)
  values (p_kompaniya_id, p_actor_id, left(p_profil, 40), p_amal, left(p_model, 120), greatest(coalesce(p_kirish, 0), 0), greatest(coalesce(p_chiqish, 0), 0), v_narx, v_manba, coalesce(p_muvaffaqiyat, true), v_mijoz, v_token, v_ust);
  if v_token is not null then
    v_meta := jsonb_build_object('profil', p_profil, 'amal', p_amal, 'model', p_model, 'tannarx_usd', v_narx, 'ustama_foiz', v_ust, 'mijoz_usd', v_mijoz, 'usd_kurs', s.usd_kurs, 'token_som', s.token_som);
    -- OBUNA (yagona helper): AI javobi allaqachon berilgan — majburiy (ortiqcha yopiq bo'lsa ham oyna qoplaydi, Claude kabi).
    v_y := public._t2_obuna_yech_v1(p_kompaniya_id, p_actor_id, v_token, true);
    v_hamyon := p_kompaniya_id;
    if v_y->>'manba' = 'obuna' then v_meta := v_meta || jsonb_build_object('obuna_id', (v_y->>'obuna_id')::bigint);
    elsif coalesce((v_y->>'hamyon')::bigint, p_kompaniya_id) <> p_kompaniya_id then
      v_hamyon := (v_y->>'hamyon')::bigint; v_meta := v_meta || jsonb_build_object('kontekst_kompaniya_id', p_kompaniya_id);
    end if;
    insert into t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (v_hamyon, p_actor_id, -v_token, 'sarf', 'ai_sarf', null, v_meta, gen_random_uuid());
  end if;
  return jsonb_build_object('ok', true, 'narx_usd', v_narx, 'manba', v_manba, 'mijoz_usd', v_mijoz, 'token', v_token);
end $$;

-- ═══ 8. Disk ortiqchasi (aktorsiz kompaniya sarfi): helper orqali — actor yo'q => 'balans', hamyon = kompaniya (avvalgidek) ═══
create or replace function public._t2_disk_qarz_yech_v1(p_kompaniya bigint)
 returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare q record; v_n integer := 0; v_hamyon bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || p_kompaniya, 0));
  for q in select * from public.t2_hm_xotira_oy where kompaniya_id = p_kompaniya and holat = 'qarz' order by oy for update loop
    v_hamyon := coalesce((public._t2_obuna_yech_v1(p_kompaniya, null, q.token)->>'hamyon')::bigint, p_kompaniya);
    exit when public.t2_token_balans(v_hamyon) < q.token;
    insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (v_hamyon, -q.token, 'sarf', 'hujjat_xotira', null, jsonb_build_object('oy', q.oy, 'manba', 'disk_ortiqcha_qarz'), md5('hm_xotira_oy:' || p_kompaniya || ':' || q.oy)::uuid)
    on conflict (operation_id) do nothing;
    update public.t2_hm_xotira_oy set holat = 'yechildi' where kompaniya_id = q.kompaniya_id and oy = q.oy;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

create or replace function public.t2_disk_ortiqcha_yech_v1(p_sana date default current_date)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare k record; q record; v_over bigint; v_tok numeric; v_oy date; v_yopildi integer := 0; v_olindi integer := 0; v_qarz integer := 0; v_bepul integer := 0; v_nomalum integer := 0; v_yigildi integer := 0; v_n integer;
  v_hamyon bigint;
begin
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  v_oy := date_trunc('month', p_sana)::date;
  -- 1) yig'ish: bugungi ortiqcha hajm bayt-kun sifatida (har kompaniya/oy BITTA qator; shu kun ikkinchi marta qo'shilmaydi)
  if public._t2_disk_ortiqcha_token_v1(1073741824, p_sana) is null then v_nomalum := 1;   -- narx noma'lum: yig'ilmaydi
  else
    for k in select distinct f.kompaniya_id from public.t2_hm_fayl f where f.kompaniya_id is not null loop
      v_over := greatest((public._t2_hm_kvota_v1(k.kompaniya_id, null)->>'ishlatilgan')::bigint - public._t2_hm_limit_v1(k.kompaniya_id), 0);
      continue when v_over <= 0;
      insert into public.t2_hm_xotira_oy(kompaniya_id, oy, bayt_kun, oxirgi_sana) values (k.kompaniya_id, v_oy, v_over, p_sana)
      on conflict (kompaniya_id, oy) do update set bayt_kun = public.t2_hm_xotira_oy.bayt_kun + excluded.bayt_kun, oxirgi_sana = excluded.oxirgi_sana
        where public.t2_hm_xotira_oy.holat = 'yigilmoqda' and public.t2_hm_xotira_oy.oxirgi_sana < excluded.oxirgi_sana;
      get diagnostics v_n = row_count; v_yigildi := v_yigildi + v_n;
    end loop;
  end if;
  -- 2) oy yopish: o'tgan oylar, bitta daftar qatori / kompaniya / oy
  for q in select * from public.t2_hm_xotira_oy where holat = 'yigilmoqda' and oy < v_oy order by oy, kompaniya_id for update loop
    v_tok := public._t2_disk_ortiqcha_token_v1(q.bayt_kun, q.oy);
    if v_tok is null then v_nomalum := v_nomalum + 1; continue; end if;
    v_yopildi := v_yopildi + 1;
    if v_tok <= 0 then
      update public.t2_hm_xotira_oy set holat = 'bepul', token = 0 where kompaniya_id = q.kompaniya_id and oy = q.oy; v_bepul := v_bepul + 1;
    else
      perform pg_advisory_xact_lock(hashtextextended('t2_token:' || q.kompaniya_id, 0));
      v_hamyon := coalesce((public._t2_obuna_yech_v1(q.kompaniya_id, null, v_tok)->>'hamyon')::bigint, q.kompaniya_id);
      if public.t2_token_balans(v_hamyon) < v_tok then
        update public.t2_hm_xotira_oy set holat = 'qarz', token = v_tok where kompaniya_id = q.kompaniya_id and oy = q.oy; v_qarz := v_qarz + 1;
      else
        insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
        values (v_hamyon, -v_tok, 'sarf', 'hujjat_xotira', null, jsonb_build_object('oy', q.oy, 'bayt_kun', q.bayt_kun, 'manba', 'disk_ortiqcha_real_x_koeff'),
                md5('hm_xotira_oy:' || q.kompaniya_id || ':' || q.oy)::uuid)
        on conflict (operation_id) do nothing;
        update public.t2_hm_xotira_oy set holat = 'yechildi', token = v_tok where kompaniya_id = q.kompaniya_id and oy = q.oy; v_olindi := v_olindi + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'sana', p_sana, 'yigildi', v_yigildi, 'oy_yopildi', v_yopildi, 'olindi', v_olindi, 'qarz', v_qarz, 'bepul', v_bepul, 'narx_nomalum', v_nomalum);
end $function$;

-- ═══ 9. Foydalanuvchi RPC lari (kontrakt shakli). Limit token soni va narx tannarxi javobda YO'Q. ═══
create or replace function public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id bigint, p_actor_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_platforma_superadmin(p_actor_id), false) or exists (
    select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol in ('boss', 'admin')) $$;

create or replace function public.t2_obuna_holat_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype; j public.t2_obuna_reja%rowtype; r public.t2_obuna_oyna%rowtype; v5b timestamptz; v5s numeric; vhb timestamptz; vhs numeric;
  v_sorov jsonb; v_foiz5 integer; v_foizh integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select jsonb_build_object('reja_kod', s.reja_kod, 'davr', s.davr, 'holat', s.holat, 'yaratildi', s.yaratildi) into v_sorov
    from public.t2_obuna_sorov s where s.foydalanuvchi_id = p_actor_id and s.holat = 'kutilmoqda' order by s.id desc limit 1;
  o := public._t2_obuna_kontekst_v1(p_kompaniya_id, p_actor_id, false);
  if o.id is null then
    return jsonb_build_object('ok', true, 'obuna', null, 'oyna_5soat', null, 'hafta', null, 'balans', public.t2_token_balans(p_kompaniya_id), 'sorov', v_sorov);
  end if;
  select * into j from public.t2_obuna_reja where kod = o.reja_kod;
  select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
  v5b := case when r.oyna5_boshlandi is not null and now() < r.oyna5_boshlandi + interval '5 hours' then r.oyna5_boshlandi end;
  v5s := case when v5b is not null then r.oyna5_sarf else 0 end;
  vhb := public._t2_obuna_hafta_boshi_v1(o.boshlandi, now());
  vhs := case when r.hafta_boshlandi = vhb then r.hafta_sarf else 0 end;
  v_foiz5 := case when j.limit_5soat is null then null when j.limit_5soat <= 0 then 100 else least(100, floor(v5s * 100 / j.limit_5soat))::integer end;
  v_foizh := case when j.limit_hafta is null then null when j.limit_hafta <= 0 then 100 else least(100, floor(vhs * 100 / j.limit_hafta))::integer end;
  return jsonb_build_object('ok', true,
    'obuna', jsonb_build_object('reja_kod', o.reja_kod, 'nom', j.nom, 'daraja', o.daraja, 'davr', o.davr, 'tugaydi', o.tugaydi,
      'ortiqcha_ruxsat', o.ortiqcha_ruxsat, 'ortiqcha_kim', o.daraja,
      'boshqara_oladi', case when o.daraja = 'kompaniya' then public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) else true end),
    'oyna_5soat', case when v_foiz5 is null then null else jsonb_build_object('foiz', v_foiz5, 'tiklanadi', v5b + interval '5 hours') end,
    'hafta', case when v_foizh is null then null else jsonb_build_object('foiz', v_foizh, 'tiklanadi', vhb + interval '7 days') end,
    'balans', public.t2_token_balans(p_kompaniya_id), 'sorov', v_sorov);
end $$;

create or replace function public.t2_obuna_rejalar_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  return jsonb_build_object('ok', true, 'qqs_foiz', (select qqs_foiz from public.t2_token_sozlama where id = 1),
    'rejalar', coalesce((select jsonb_agg(jsonb_build_object('kod', r.kod, 'nom', r.nom, 'daraja', r.daraja, 'tavsif', r.tavsif,
        'oylik_som', case when coalesce(r.narx_belgilandi, false) then r.oylik_som end,
        'yillik_som', case when coalesce(r.narx_belgilandi, false) then r.yillik_som end,
        'narx_belgilandi', coalesce(r.narx_belgilandi, false), 'imkoniyatlar', r.imkoniyatlar) order by r.tartib, r.kod)
      from public.t2_obuna_reja r where r.faol), '[]'::jsonb));
end $$;

create or replace function public.t2_obuna_sorov_v1(p_kompaniya_id bigint, p_actor_id bigint, p_reja_kod text, p_davr text, p_orinlar integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_obuna_sorov%rowtype; j public.t2_obuna_reja%rowtype; v_id bigint; v_orin integer; v_kid bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v_prev from public.t2_obuna_sorov where operation_id = p_operation_id;
  if found then
    if v_prev.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'sorov_id', v_prev.id, 'holat', v_prev.holat);
  end if;
  select * into j from public.t2_obuna_reja where kod = p_reja_kod and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI'); end if;
  if p_davr is null or p_davr not in ('oylik', 'yillik') then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if not coalesce(j.narx_belgilandi, false) or (case when p_davr = 'oylik' then j.oylik_som else j.yillik_som end) is null then
    return jsonb_build_object('ok', false, 'code', 'NARX_BELGILANMAGAN');
  end if;
  if j.daraja = 'kompaniya' then
    if not public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
    if p_orinlar is null or p_orinlar < 1 or p_orinlar > 1000 then return jsonb_build_object('ok', false, 'code', 'ORINLAR_NOTOGRI'); end if;
    v_orin := p_orinlar; v_kid := p_kompaniya_id;
  else
    v_orin := 1; v_kid := null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_obuna_sorov:' || p_actor_id, 0));
  -- bir foydalanuvchi — bitta kutilayotgan so'rov (shu doirada): eskisi bekor qilinadi (o'chirilmaydi)
  update public.t2_obuna_sorov set holat = 'bekor', sabab = 'yangi so''rov', hal_qilindi = now()
   where foydalanuvchi_id = p_actor_id and holat = 'kutilmoqda' and kompaniya_id is not distinct from v_kid;
  insert into public.t2_obuna_sorov(foydalanuvchi_id, kompaniya_id, reja_kod, davr, orinlar, operation_id)
  values (p_actor_id, v_kid, j.kod, p_davr, v_orin, p_operation_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'obuna_sorov', 'obuna', v_id, format('reja=%s davr=%s orinlar=%s', j.kod, p_davr, v_orin), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'sorov_id', v_id, 'holat', 'kutilmoqda');
end $$;

create or replace function public.t2_obuna_ortiqcha_v1(p_kompaniya_id bigint, p_actor_id bigint, p_ruxsat boolean, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_ruxsat is null then return jsonb_build_object('ok', false, 'code', 'RUXSAT_QIYMATI_KERAK'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  o := public._t2_obuna_kontekst_v1(p_kompaniya_id, p_actor_id, false);
  if o.id is null then return jsonb_build_object('ok', false, 'code', 'OBUNA_YOQ'); end if;
  if o.daraja = 'kompaniya' and not public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  if o.ortiqcha_ruxsat is distinct from p_ruxsat then
    update public.t2_obuna_faol set ortiqcha_ruxsat = p_ruxsat where id = o.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'obuna_ortiqcha', 'obuna', o.id, format('ortiqcha_ruxsat=%s op=%s', p_ruxsat, p_operation_id), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'ortiqcha_ruxsat', p_ruxsat);
end $$;

-- ═══ 10. Pult (faqat platforma superadmini) ═══
create or replace function public._t2_obuna_yarat_v1(p_reja_kod text, p_kompaniya_id bigint, p_foydalanuvchi_id bigint, p_davr text, p_orinlar integer,
  p_sorov_id bigint, p_operation_id uuid, p_actor_id bigint) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.t2_obuna_reja%rowtype; v_id bigint;
begin
  select * into j from public.t2_obuna_reja where kod = p_reja_kod;
  if not found then raise exception 'OBUNA_REJA_TOPILMADI' using errcode = '22023'; end if;
  if j.daraja = 'kompaniya' then
    perform pg_advisory_xact_lock(hashtextextended('t2_obuna_k:' || p_kompaniya_id, 0));
    update public.t2_obuna_faol set holat = 'almashtirildi' where kompaniya_id = p_kompaniya_id and daraja = 'kompaniya' and holat = 'faol';
  else
    perform pg_advisory_xact_lock(hashtextextended('t2_obuna_s:' || p_foydalanuvchi_id, 0));
    update public.t2_obuna_faol set holat = 'almashtirildi' where foydalanuvchi_id = p_foydalanuvchi_id and daraja = 'shaxsiy' and holat = 'faol';
  end if;
  insert into public.t2_obuna_faol(reja_kod, daraja, kompaniya_id, foydalanuvchi_id, davr, orinlar, tugaydi, sorov_id, operation_id, berdi_actor_id)
  values (j.kod, j.daraja, case when j.daraja = 'kompaniya' then p_kompaniya_id end, case when j.daraja = 'shaxsiy' then p_foydalanuvchi_id end,
          p_davr, case when j.daraja = 'kompaniya' then greatest(coalesce(p_orinlar, 1), 1) else 1 end,
          now() + case when p_davr = 'yillik' then interval '1 year' else interval '1 month' end, p_sorov_id, p_operation_id, p_actor_id)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.t2_boshqaruv_obuna_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return jsonb_build_object('ok', true,
    'rejalar', coalesce((select jsonb_agg(to_jsonb(r) order by r.tartib, r.kod) from public.t2_obuna_reja r), '[]'::jsonb),
    'sorovlar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
        select jsonb_build_object('id', s.id, 'foydalanuvchi_id', s.foydalanuvchi_id, 'login', f.login, 'kompaniya_id', s.kompaniya_id, 'kompaniya', k.nom,
                 'reja_kod', s.reja_kod, 'davr', s.davr, 'orinlar', s.orinlar, 'holat', s.holat, 'sabab', s.sabab, 'yaratildi', s.yaratildi, 'hal_qilindi', s.hal_qilindi) x
          from public.t2_obuna_sorov s left join public.t2_foydalanuvchi f on f.id = s.foydalanuvchi_id left join public.t2_kompaniya k on k.id = s.kompaniya_id
         where s.holat = 'kutilmoqda' or s.id in (select id from public.t2_obuna_sorov where holat <> 'kutilmoqda' order by id desc limit 30)) z), '[]'::jsonb),
    'obunalar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
        select jsonb_build_object('id', o.id, 'reja_kod', o.reja_kod, 'daraja', o.daraja, 'kompaniya_id', o.kompaniya_id, 'kompaniya', k.nom,
                 'foydalanuvchi_id', o.foydalanuvchi_id, 'login', f.login, 'davr', o.davr, 'orinlar', o.orinlar,
                 'band_orinlar', (select count(*) from public.t2_obuna_oyna y where y.obuna_id = o.id),
                 'boshlandi', o.boshlandi, 'tugaydi', o.tugaydi, 'ortiqcha_ruxsat', o.ortiqcha_ruxsat) x
          from public.t2_obuna_faol o left join public.t2_kompaniya k on k.id = o.kompaniya_id left join public.t2_foydalanuvchi f on f.id = o.foydalanuvchi_id
         where o.holat = 'faol' order by o.id desc limit 200) z), '[]'::jsonb));
end $$;

create or replace function public.t2_boshqaruv_obuna_reja_saqla_v1(p_actor_id bigint, p_kod text, p_nom text, p_daraja text, p_tavsif text,
  p_oylik_som numeric, p_yillik_som numeric, p_limit_5soat numeric, p_limit_hafta numeric, p_narx_belgilandi boolean, p_imkoniyatlar jsonb,
  p_faol boolean, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint; v_bor public.t2_obuna_reja%rowtype;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_kod is null or p_kod !~ '^[a-z][a-z0-9_]{1,30}$' then return jsonb_build_object('ok', false, 'code', 'KOD_NOTOGRI'); end if;
  if length(btrim(coalesce(p_nom, ''))) not between 1 and 80 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK'); end if;
  if (p_oylik_som is not null and p_oylik_som < 0) or (p_yillik_som is not null and p_yillik_som < 0)
     or (p_limit_5soat is not null and p_limit_5soat < 0) or (p_limit_hafta is not null and p_limit_hafta < 0) then
    return jsonb_build_object('ok', false, 'code', 'MANFIY_QIYMAT');
  end if;
  if coalesce(p_narx_belgilandi, false) and (p_oylik_som is null or p_yillik_som is null or p_limit_5soat is null or p_limit_hafta is null) then
    return jsonb_build_object('ok', false, 'code', 'NARX_TOLIQ_EMAS', 'xato', 'Sotish uchun oylik/yillik narx va ikkala limit kerak.');
  end if;
  if p_imkoniyatlar is not null and jsonb_typeof(p_imkoniyatlar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'IMKONIYATLAR_NOTOGRI'); end if;
  select * into v_bor from public.t2_obuna_reja where kod = p_kod;
  if not found then
    if p_daraja is null or p_daraja not in ('shaxsiy', 'kompaniya') then return jsonb_build_object('ok', false, 'code', 'DARAJA_NOTOGRI'); end if;
    insert into public.t2_obuna_reja(kod, nom, daraja, tavsif, oylik_som, yillik_som, narx_belgilandi, limit_5soat, limit_hafta, imkoniyatlar, faol, tartib)
    values (p_kod, btrim(p_nom), p_daraja, left(p_tavsif, 300), p_oylik_som, p_yillik_som, p_narx_belgilandi, p_limit_5soat, p_limit_hafta,
            coalesce(p_imkoniyatlar, '[]'::jsonb), coalesce(p_faol, true), (select coalesce(max(tartib), 0) + 10 from public.t2_obuna_reja));
  else
    update public.t2_obuna_reja set nom = btrim(p_nom), tavsif = left(p_tavsif, 300), oylik_som = p_oylik_som, yillik_som = p_yillik_som,
           narx_belgilandi = p_narx_belgilandi, limit_5soat = p_limit_5soat, limit_hafta = p_limit_hafta,
           imkoniyatlar = coalesce(p_imkoniyatlar, imkoniyatlar), faol = coalesce(p_faol, faol), yangilandi = now()
     where kod = p_kod;
  end if;
  perform public.t2_audit_yoz(v_adm, 'obuna_reja_saqla', 'obuna', null,
    format('kod=%s oylik=%s yillik=%s l5=%s lh=%s sotuv=%s op=%s', p_kod, p_oylik_som, p_yillik_som, p_limit_5soat, p_limit_hafta, p_narx_belgilandi, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'kod', p_kod);
end $$;

create or replace function public.t2_boshqaruv_obuna_sorov_hal_v1(p_actor_id bigint, p_sorov_id bigint, p_qaror text, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint; s public.t2_obuna_sorov%rowtype; v_ob bigint;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_qaror not in ('tasdiqlandi', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  select * into s from public.t2_obuna_sorov where id = p_sorov_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if s.holat <> 'kutilmoqda' then return jsonb_build_object('ok', true, 'takror', true, 'holat', s.holat, 'obuna_id', s.obuna_id); end if;
  if p_qaror = 'tasdiqlandi' then
    v_ob := public._t2_obuna_yarat_v1(s.reja_kod, s.kompaniya_id, s.foydalanuvchi_id, s.davr, s.orinlar, s.id, p_operation_id, p_actor_id);
  end if;
  update public.t2_obuna_sorov set holat = p_qaror, sabab = left(p_sabab, 300), obuna_id = v_ob, hal_actor_id = p_actor_id, hal_qilindi = now() where id = s.id;
  perform public.t2_audit_yoz(coalesce(s.kompaniya_id, v_adm), 'obuna_sorov_hal', 'obuna', s.id, format('qaror=%s obuna=%s sabab=%s', p_qaror, v_ob, left(coalesce(p_sabab, ''), 200)), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'holat', p_qaror, 'obuna_id', v_ob);
end $$;

create or replace function public.t2_boshqaruv_obuna_ber_v1(p_actor_id bigint, p_reja_kod text, p_kompaniya_id bigint, p_foydalanuvchi_id bigint,
  p_davr text, p_orinlar integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint; j public.t2_obuna_reja%rowtype; v_ob bigint;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select id into v_ob from public.t2_obuna_faol where operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'obuna_id', v_ob); end if;
  select * into j from public.t2_obuna_reja where kod = p_reja_kod;
  if not found then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI'); end if;
  if p_davr is null or p_davr not in ('oylik', 'yillik') then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if j.daraja = 'kompaniya' and (p_kompaniya_id is null or not exists (select 1 from public.t2_kompaniya where id = p_kompaniya_id)) then
    return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_KERAK');
  end if;
  if j.daraja = 'shaxsiy' and (p_foydalanuvchi_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_foydalanuvchi_id)) then
    return jsonb_build_object('ok', false, 'code', 'FOYDALANUVCHI_KERAK');
  end if;
  if j.daraja = 'kompaniya' and (p_orinlar is null or p_orinlar < 1 or p_orinlar > 1000) then return jsonb_build_object('ok', false, 'code', 'ORINLAR_NOTOGRI'); end if;
  v_ob := public._t2_obuna_yarat_v1(j.kod, p_kompaniya_id, p_foydalanuvchi_id, p_davr, p_orinlar, null, p_operation_id, p_actor_id);
  perform public.t2_audit_yoz(coalesce(p_kompaniya_id, v_adm), 'obuna_ber', 'obuna', v_ob, format('reja=%s davr=%s kompaniya=%s foydalanuvchi=%s', j.kod, p_davr, p_kompaniya_id, p_foydalanuvchi_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'obuna_id', v_ob);
end $$;

create or replace function public.t2_boshqaruv_obuna_bekor_v1(p_actor_id bigint, p_obuna_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint; o public.t2_obuna_faol%rowtype;
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if length(btrim(coalesce(p_sabab, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  select * into o from public.t2_obuna_faol where id = p_obuna_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if o.holat <> 'faol' then return jsonb_build_object('ok', true, 'takror', true, 'holat', o.holat); end if;
  update public.t2_obuna_faol set holat = 'bekor' where id = o.id;
  perform public.t2_audit_yoz(coalesce(o.kompaniya_id, v_adm), 'obuna_bekor', 'obuna', o.id, format('sabab=%s op=%s', left(btrim(p_sabab), 200), p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'holat', 'bekor');
end $$;

-- ═══ 11. Huquqlar: faqat service_role (shlyuz actor'ni sessiyadan beradi) ═══
revoke all on function public._t2_obuna_hafta_boshi_v1(timestamptz, timestamptz), public._t2_obuna_kontekst_v1(bigint, bigint, boolean),
  public._t2_obuna_yech_v1(bigint, bigint, numeric, boolean, boolean), public._t2_obuna_qaytarish_belgi_trg(), public._t2_obuna_qaytarish_oyna_trg(),
  public._t2_obuna_boshqaruvchi_v1(bigint, bigint), public._t2_obuna_yarat_v1(text, bigint, bigint, text, integer, bigint, uuid, bigint),
  public.t2_obuna_holat_v1(bigint, bigint), public.t2_obuna_rejalar_v1(bigint, bigint), public.t2_obuna_sorov_v1(bigint, bigint, text, text, integer, uuid),
  public.t2_obuna_ortiqcha_v1(bigint, bigint, boolean, uuid), public.t2_boshqaruv_obuna_v1(bigint),
  public.t2_boshqaruv_obuna_reja_saqla_v1(bigint, text, text, text, text, numeric, numeric, numeric, numeric, boolean, jsonb, boolean, uuid),
  public.t2_boshqaruv_obuna_sorov_hal_v1(bigint, bigint, text, text, uuid), public.t2_boshqaruv_obuna_ber_v1(bigint, text, bigint, bigint, text, integer, uuid),
  public.t2_boshqaruv_obuna_bekor_v1(bigint, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_obuna_holat_v1(bigint, bigint), public.t2_obuna_rejalar_v1(bigint, bigint),
  public.t2_obuna_sorov_v1(bigint, bigint, text, text, integer, uuid), public.t2_obuna_ortiqcha_v1(bigint, bigint, boolean, uuid),
  public.t2_boshqaruv_obuna_v1(bigint),
  public.t2_boshqaruv_obuna_reja_saqla_v1(bigint, text, text, text, text, numeric, numeric, numeric, numeric, boolean, jsonb, boolean, uuid),
  public.t2_boshqaruv_obuna_sorov_hal_v1(bigint, bigint, text, text, uuid), public.t2_boshqaruv_obuna_ber_v1(bigint, text, bigint, bigint, text, integer, uuid),
  public.t2_boshqaruv_obuna_bekor_v1(bigint, bigint, text, uuid) to service_role;
