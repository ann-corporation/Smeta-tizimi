-- T2-AVTO-KOMPANIYA-V1 (egasi 20.12: «bir marta kiritish»). QO'LLANMAYDI (egasi tasdiqlaydi). Bitta migratsiya:
--  1) Kompaniya profili: rahbar_lavozimi, bosh_hisobchi (yangi ixtiyoriy ustunlar; oked allaqachon bor) + t2_kompaniya_yangila_v1 shu maydonlarni qabul qiladi
--     (eng OXIRGI ta'rif 20260916120000 dan; barcha yangi parametrlar default null — eski chaqiruv shakli ishlayveradi).
--  2) «Kompaniya oching» da yozilgan nom va STIR profilga tushadi: _t2_kompaniya_yarat_asosiy endi toliq_nom ham yozadi (eng oxirgi ta'rif 20261020090000).
--  3) Shaxsiy sozlamalar (odam bilan qurilmadan qurilmaga): t2_foydalanuvchi_sozlama + t2_sozlama_ol_v1 / t2_sozlama_yoz_v1. Yopiq kalit ro'yxati.
--  4) Kontragent STIR bo'yicha taklif: t2_kontragent_stir_taklif_v1 — faqat OCHIQ profildagi tashkilotning ommaviy maydonlari (nom, STIR holati, hudud);
--     bank/hisob/MFO/manzil/telefon/rahbar HECH QACHON qaytmaydi. Tashqi reestrga murojaat yo'q.
--  5) Shartnoma sanasi: t2_shartnoma_sana_v1 — faqat BO'SH sanani qoralama shartnomada to'ldiradi (imzolangan/tasdiqlangan hujjat o'zgarmaydi).
-- Faqat service_role; security definer, search_path qat'iy. Yozish o'zgarmagan qatorga tegmaydi (IS DISTINCT FROM). BEGIN/COMMIT yo'q.
set local statement_timeout = '120s';

-- ───────────── 1. Kompaniya profili ─────────────
alter table public.t2_kompaniya add column if not exists rahbar_lavozimi text;
alter table public.t2_kompaniya add column if not exists bosh_hisobchi text;
comment on column public.t2_kompaniya.rahbar_lavozimi is 'Rahbar lavozimi (Direktor, Boshqaruvchi...). Hujjat imzo blokida. Ixtiyoriy.';
comment on column public.t2_kompaniya.bosh_hisobchi is 'Bosh hisobchi F.I.Sh. F-3 imzo blokida (ikki tomon uchun ham profildan o''qiladi). Ixtiyoriy.';

-- Eski (13 parametrli) imzo olib tashlanadi: yangi imzo uning ustuni (default null) — aks holda PostgREST ikki variantni ajrata olmaydi.
drop function if exists public.t2_kompaniya_yangila_v1(bigint, bigint, integer, text, text, text, text, text, text, text, text, text, uuid);

create or replace function public.t2_kompaniya_yangila_v1(
  p_actor_id bigint,
  p_kompaniya_id bigint,
  p_expected_version integer,
  p_toliq_nom text default null,
  p_inn text default null,
  p_manzil text default null,
  p_rahbar text default null,
  p_telefon text default null,
  p_bank text default null,
  p_hisob_raqam text default null,
  p_mfo text default null,
  p_mavqe text default null,
  p_operation_id uuid default null,
  p_rahbar_lavozimi text default null,
  p_bosh_hisobchi text default null,
  p_oked text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_prev jsonb;
  v_auth jsonb;
  v_row public.t2_kompaniya%rowtype;
  v_new_version integer;
  v_diff text := '';
begin
  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED');
  end if;
  select natija into v_prev from public.t2_kompaniya_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;

  if p_kompaniya_id is null or p_kompaniya_id <= 0 or p_actor_id is null or p_actor_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'REQUEST_INVALID');
  end if;

  v_auth := public.t2_effective_authorization_v1(p_actor_id, p_kompaniya_id, null, null, 'company.profile.update', null);
  if coalesce((v_auth->>'allowed')::boolean, false) is distinct from true then
    return jsonb_build_object('ok', false, 'code', 'AUTHORIZATION_DENIED', 'reason', v_auth->>'reason');
  end if;

  if p_inn is not null and p_inn <> '' and p_inn !~ '^\d{9}$' then
    return jsonb_build_object('ok', false, 'code', 'INN_INVALID', 'xato', 'STIR 9 ta raqam');
  end if;
  if p_mavqe is not null and p_mavqe not in ('zakazchik','pudratchi','loyihachi') then
    return jsonb_build_object('ok', false, 'code', 'MAVQE_INVALID');
  end if;
  if length(coalesce(p_rahbar_lavozimi, '')) > 120 or length(coalesce(p_bosh_hisobchi, '')) > 200 or length(coalesce(p_oked, '')) > 30 then
    return jsonb_build_object('ok', false, 'code', 'REQUEST_INVALID');
  end if;

  select * into v_row from public.t2_kompaniya where id = p_kompaniya_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'COMPANY_NOT_FOUND');
  end if;
  if v_row.versiya <> p_expected_version then
    return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_row.versiya);
  end if;

  if p_toliq_nom is not null and p_toliq_nom is distinct from v_row.toliq_nom then
    v_diff := v_diff || format('toliq_nom: %s -> %s; ', coalesce(v_row.toliq_nom,'-'), p_toliq_nom); end if;
  if p_inn is not null and p_inn is distinct from v_row.inn then
    v_diff := v_diff || format('inn: %s -> %s; ', coalesce(v_row.inn,'-'), p_inn); end if;
  if p_manzil is not null and p_manzil is distinct from v_row.manzil then
    v_diff := v_diff || format('manzil: %s -> %s; ', coalesce(v_row.manzil,'-'), p_manzil); end if;
  if p_rahbar is not null and p_rahbar is distinct from v_row.rahbar then
    v_diff := v_diff || format('rahbar: %s -> %s; ', coalesce(v_row.rahbar,'-'), p_rahbar); end if;
  if p_rahbar_lavozimi is not null and p_rahbar_lavozimi is distinct from v_row.rahbar_lavozimi then
    v_diff := v_diff || format('rahbar_lavozimi: %s -> %s; ', coalesce(v_row.rahbar_lavozimi,'-'), p_rahbar_lavozimi); end if;
  if p_bosh_hisobchi is not null and p_bosh_hisobchi is distinct from v_row.bosh_hisobchi then
    v_diff := v_diff || format('bosh_hisobchi: %s -> %s; ', coalesce(v_row.bosh_hisobchi,'-'), p_bosh_hisobchi); end if;
  if p_oked is not null and p_oked is distinct from v_row.oked then
    v_diff := v_diff || format('oked: %s -> %s; ', coalesce(v_row.oked,'-'), p_oked); end if;
  if p_telefon is not null and p_telefon is distinct from v_row.telefon then
    v_diff := v_diff || format('telefon: %s -> %s; ', coalesce(v_row.telefon,'-'), p_telefon); end if;
  if p_bank is not null and p_bank is distinct from v_row.bank then
    v_diff := v_diff || 'bank: (o''zgardi); '; end if;
  if p_hisob_raqam is not null and p_hisob_raqam is distinct from v_row.hisob_raqam then
    v_diff := v_diff || 'hisob_raqam: (o''zgardi); '; end if;
  if p_mfo is not null and p_mfo is distinct from v_row.mfo then
    v_diff := v_diff || format('mfo: %s -> %s; ', coalesce(v_row.mfo,'-'), p_mfo); end if;
  if p_mavqe is not null and p_mavqe is distinct from v_row.mavqe then
    v_diff := v_diff || format('mavqe: %s -> %s; ', coalesce(v_row.mavqe,'-'), p_mavqe); end if;

  update public.t2_kompaniya set
    toliq_nom = coalesce(p_toliq_nom, toliq_nom),
    inn = coalesce(p_inn, inn),
    manzil = coalesce(p_manzil, manzil),
    rahbar = coalesce(p_rahbar, rahbar),
    rahbar_lavozimi = coalesce(p_rahbar_lavozimi, rahbar_lavozimi),
    bosh_hisobchi = coalesce(p_bosh_hisobchi, bosh_hisobchi),
    oked = coalesce(p_oked, oked),
    telefon = coalesce(p_telefon, telefon),
    bank = coalesce(p_bank, bank),
    hisob_raqam = coalesce(p_hisob_raqam, hisob_raqam),
    mfo = coalesce(p_mfo, mfo),
    mavqe = coalesce(p_mavqe, mavqe),
    versiya = versiya + 1
  where id = p_kompaniya_id
  returning versiya into v_new_version;

  if v_diff <> '' then
    perform public.t2_audit_yoz(p_kompaniya_id, 'kompaniya_profil_yangila', 'company', null,
      v_diff, 'actor:'||p_actor_id, null);
  end if;

  v_prev := jsonb_build_object('ok', true, 'kompaniya_id', p_kompaniya_id, 'versiya', v_new_version);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'kompaniya_yangila_v1', v_prev);
  return v_prev;
end
$function$;

revoke all on function public.t2_kompaniya_yangila_v1(bigint,bigint,integer,text,text,text,text,text,text,text,text,text,uuid,text,text,text)
  from public, anon, authenticated;
grant execute on function public.t2_kompaniya_yangila_v1(bigint,bigint,integer,text,text,text,text,text,text,text,text,text,uuid,text,text,text)
  to service_role;

-- ───────────── 2. Kompaniya ochilganda nom ham profilga (toliq_nom) ─────────────
-- Eng oxirgi ta'rif (20261020090000) + toliq_nom = nom. Foydalanuvchi yozgan nom va STIR qayta so'ralmaydi.
create or replace function public._t2_kompaniya_yarat_asosiy(
  p_boss_actor_id bigint, p_nom text, p_inn text, p_telefon text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_komp bigint; v_kod text; v_azolik bigint; v_nom text;
begin
  v_nom := btrim(coalesce(p_nom,''));
  if length(v_nom) < 2 then return jsonb_build_object('ok',false,'code','COMPANY_NAME_REQUIRED'); end if;
  if p_inn is not null and p_inn <> '' and p_inn !~ '^\d{9}$' then
    return jsonb_build_object('ok',false,'code','INN_INVALID','xato','STIR 9 ta raqam');
  end if;

  insert into public.t2_kompaniya (nom, toliq_nom, kod, faol, inn, telefon)
  values (v_nom, v_nom, 'PENDING', true, nullif(p_inn,''), nullif(p_telefon,''))
  returning id into v_komp;
  v_kod := public.t2_kompaniya_kod_yasa(v_nom, v_komp);
  update public.t2_kompaniya set kod = v_kod where id = v_komp;

  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat)
  values (p_boss_actor_id, v_komp, 'boss', 'faol')
  returning id into v_azolik;

  return jsonb_build_object('ok',true,'kompaniya_id',v_komp,'kod',v_kod,'rol','boss','azolik_id',v_azolik);
end $$;
revoke all on function public._t2_kompaniya_yarat_asosiy(bigint,text,text,text) from public, anon, authenticated;
grant execute on function public._t2_kompaniya_yarat_asosiy(bigint,text,text,text) to service_role;

-- ───────────── 3. Shaxsiy sozlamalar ─────────────
create table if not exists public.t2_foydalanuvchi_sozlama (
  foydalanuvchi_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  kompaniya_id bigint references public.t2_kompaniya(id) on delete cascade,
  kalit text not null check (kalit in ('oxirgi_obyekt', 'narx_hudud', 'royxat_korinish')),
  qiymat jsonb not null,
  yangilandi timestamptz not null default now()
);
create unique index if not exists t2_foydalanuvchi_sozlama_uq
  on public.t2_foydalanuvchi_sozlama (foydalanuvchi_id, (coalesce(kompaniya_id, 0)), kalit);
alter table public.t2_foydalanuvchi_sozlama enable row level security;
revoke all on public.t2_foydalanuvchi_sozlama from public, anon, authenticated;
grant select, insert, update, delete on public.t2_foydalanuvchi_sozlama to service_role;
comment on table public.t2_foydalanuvchi_sozlama is 'Odamning sozlamalari (qurilmadan qurilmaga ergashadi): oxirgi obyekt, narx hududi, ro''yxat ko''rinishi. Yopiq kalit ro''yxati. Faqat service_role (/api/foydalanuvchi-sozlama).';

-- O'qish: odamning hamma sozlamasi (kichik: kalitlar x kompaniyalar). Faqat faol foydalanuvchi.
create or replace function public.t2_sozlama_ol_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if p_actor_id is null or p_actor_id <= 0 or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND');
  end if;
  return jsonb_build_object('ok', true, 'sozlamalar', coalesce((
    select jsonb_agg(jsonb_build_object('kalit', s.kalit, 'kompaniya_id', s.kompaniya_id, 'qiymat', s.qiymat, 'yangilandi', s.yangilandi) order by s.kalit, s.kompaniya_id)
      from public.t2_foydalanuvchi_sozlama s
     where s.foydalanuvchi_id = p_actor_id
       and (s.kompaniya_id is null or exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = s.kompaniya_id and a.holat = 'faol'))), '[]'::jsonb));
end $f$;

-- Yozish: o'z sozlamasi. Kompaniya berilsa — faol a'zolik majburiy. p_qiymat = NULL (JSON null) bo'lsa — o'chiriladi.
-- Tabiatan idempotent (to'plam: oxirgi yozuv yutadi; bir xil qiymat qatorga tegmaydi), shuning uchun command_log yozilmaydi (IO tejash); operation_id qabul qilinadi (shlyuz bir xilligi uchun).
create or replace function public.t2_sozlama_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kalit text, p_qiymat jsonb, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_kid bigint := nullif(p_kompaniya_id, 0); v_n integer;
begin
  if p_actor_id is null or p_actor_id <= 0 or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND');
  end if;
  if p_kalit is null or p_kalit not in ('oxirgi_obyekt', 'narx_hudud', 'royxat_korinish') then
    return jsonb_build_object('ok', false, 'code', 'KALIT_NOTOGRI');
  end if;
  if v_kid is not null and not exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = v_kid and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AZO_EMAS');
  end if;
  if p_qiymat is not null and pg_column_size(p_qiymat) > 4096 then return jsonb_build_object('ok', false, 'code', 'QIYMAT_KATTA'); end if;
  if p_qiymat is null or p_qiymat = 'null'::jsonb then
    delete from public.t2_foydalanuvchi_sozlama where foydalanuvchi_id = p_actor_id and coalesce(kompaniya_id, 0) = coalesce(v_kid, 0) and kalit = p_kalit;
    get diagnostics v_n = row_count;
    return jsonb_build_object('ok', true, 'ozgardi', v_n > 0, 'ochirildi', true);
  end if;
  if jsonb_typeof(p_qiymat) <> 'object' then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if p_kalit = 'oxirgi_obyekt' and (v_kid is null or coalesce(p_qiymat ->> 'objectId', '') !~ '^[0-9]{1,15}$') then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end if;
  insert into public.t2_foydalanuvchi_sozlama as s (foydalanuvchi_id, kompaniya_id, kalit, qiymat)
  values (p_actor_id, v_kid, p_kalit, p_qiymat)
  on conflict (foydalanuvchi_id, (coalesce(kompaniya_id, 0)), kalit)
  do update set qiymat = excluded.qiymat, yangilandi = now()
   where s.qiymat is distinct from excluded.qiymat;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'ozgardi', v_n > 0);
end $f$;

-- ───────────── 4. Kontragent: STIR bo'yicha platformadagi OCHIQ tashkilot (faqat ommaviy maydonlar) ─────────────
-- _t2_tomon_azo (20261106200000 / tomon qatlami): a'zolik + rol ruxsati bazada. Natijada bank/hisob/MFO/manzil/telefon/rahbar YO'Q.
create or replace function public.t2_kontragent_stir_taklif_v1(p_actor_id bigint, p_kompaniya_id bigint, p_inn text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_inn text := btrim(coalesce(p_inn, '')); v_k record;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_NOTOGRI'); end if;
  select p.kompaniya_id, p.nom, p.stir_holat, p.hudud into v_k
    from public.t2_tomon_ochiq_profil_v p
    join public.t2_kompaniya k on k.id = p.kompaniya_id
   where p.tur = 'tashkilot' and k.inn = v_inn and p.kompaniya_id <> p_kompaniya_id
   order by (p.stir_holat = 'tasdiqlangan') desc, p.kompaniya_id limit 1;
  if not found then return jsonb_build_object('ok', true, 'topildi', false); end if;
  return jsonb_build_object('ok', true, 'topildi', true,
    'kompaniya', jsonb_build_object('id', v_k.kompaniya_id, 'nom', v_k.nom, 'stir_holat', v_k.stir_holat, 'hudud', v_k.hudud));
end $f$;

-- ───────────── 5. Shartnoma sanasi: faqat bo'sh sana, faqat qoralama ─────────────
create or replace function public.t2_shartnoma_sana_v1(p_kompaniya_id bigint, p_shartnoma_id bigint, p_sana date)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_n integer;
begin
  if p_kompaniya_id is null or p_shartnoma_id is null or p_sana is null then return jsonb_build_object('ok', false, 'code', 'REQUEST_INVALID'); end if;
  update public.t2_shartnoma set sana = p_sana
   where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id and sana is null and holat = 'qoralama';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'ozgardi', v_n > 0);
end $f$;

do $$ declare f text; begin
  foreach f in array array[
    'public.t2_sozlama_ol_v1(bigint)',
    'public.t2_sozlama_yoz_v1(bigint,bigint,text,jsonb,uuid)',
    'public.t2_kontragent_stir_taklif_v1(bigint,bigint,text)',
    'public.t2_shartnoma_sana_v1(bigint,bigint,date)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

comment on function public.t2_sozlama_ol_v1(bigint) is 'versiya: texnik. Odamning shaxsiy sozlamalari (bir marta o''qiladi, sessiya boshida).';
comment on function public.t2_sozlama_yoz_v1(bigint,bigint,text,jsonb,uuid) is 'versiya: texnik. Shaxsiy sozlamani saqlash (yopiq kalit ro''yxati, bir xil qiymat qatorga tegmaydi).';
comment on function public.t2_kontragent_stir_taklif_v1(bigint,bigint,text) is 'versiya: texnik. STIR bo''yicha ochiq profildagi tashkilotning ommaviy maydonlari (nom, STIR holati, hudud). Bank/manzil/telefon qaytmaydi.';
comment on function public.t2_shartnoma_sana_v1(bigint,bigint,date) is 'versiya: texnik. Qoralama shartnomaning BO''SH sanasini to''ldiradi; imzolangan/tasdiqlangan hujjat o''zgarmaydi.';

notify pgrst, 'reload schema';
