-- «Hisob raqam to'lovi uchun schet» (B2B), bajarilgan xizmatlar akti va kompaniya ma'lumotini to'liq eksport qilish (rate limit + audit).
-- Mavjudni ISHLATADI, takrorlamaydi: t2_token_paket (paket narxi/token), t2_token_platforma_rekvizit.qqs_foiz (QQS foizi, standart 12), t2_kompaniya (mijoz rekvizitlari),
--   t2_token_toldir_v1 (superadmin kredit; operation_id = md5('schet:'||id)::uuid), t2_audit_yoz, _t2_boshqaruv_tekshir, t2_actor_kompaniya_azo_tekshir.
-- Pul/token: yangi hisob-kitob YO'Q. Summa va token — paketdan AYNAN nusxa; QQS faqat foiz snapshoti (hisoblash mijoz tomonida lib/kvitansiya/qqs yadrosida).
-- Kredit FAQAT "tolandi" qarorida, t2_token_toldir_v1 orqali; qayta bosish takror kredit bermaydi (operation_id).
-- Bizning rekvizitlar: BITTA qator (t2_token_platforma_rekvizit); to'liq to'ldirilmaguncha schet YARATILMAYDI (halol xabar: REKVIZIT_YOQ).
-- Eksport: faqat log + rate limit (soatiga 1 ta / kompaniya) + audit; ma'lumotni Pages funksiyasi o'qiydi (token narxi yo'q — bepul).
-- Barcha funksiyalar FAQAT service_role.
set local statement_timeout = '60s';

-- 1. Bizning rekvizitlar (bitta qator)
create table if not exists public.t2_token_platforma_rekvizit (
  id smallint primary key default 1 check (id = 1),
  nom text, inn text, mfo text, hisob_raqam text, bank text, manzil text, direktor text,
  qqs_foiz numeric(5,2) not null default 12 check (qqs_foiz >= 0 and qqs_foiz <= 100),
  narx_qqs_bilan boolean not null default false,
  yangilandi timestamptz not null default now(), yangilagan bigint, oxirgi_operation_id uuid);
alter table public.t2_token_platforma_rekvizit enable row level security;
revoke all on public.t2_token_platforma_rekvizit from public, anon, authenticated;
insert into public.t2_token_platforma_rekvizit (id) values (1) on conflict (id) do nothing;

-- 2. Schetlar
create table if not exists public.t2_token_schet (
  id bigint generated always as identity primary key,
  raqam text unique,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete restrict,
  actor_id bigint not null,
  operation_id uuid not null,
  paket_kod text not null,
  paket_nom text not null,
  token numeric(12,2) not null check (token > 0),
  summa_som numeric(14,2) not null check (summa_som > 0),
  qqs_foiz numeric(5,2),
  holat text not null default 'kutilmoqda' check (holat in ('kutilmoqda', 'tolandi', 'bekor')),
  bizning jsonb not null,
  mijoz jsonb not null,
  tolandi_vaqt timestamptz, tolandi_actor bigint, akt_raqam text,
  bekor_vaqt timestamptz, bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 300),
  yaratildi timestamptz not null default now(),
  constraint t2_token_schet_op_uq unique (actor_id, operation_id),
  constraint t2_token_schet_holat_chk check ((holat <> 'tolandi' or (tolandi_vaqt is not null and akt_raqam is not null)) and (holat <> 'bekor' or bekor_vaqt is not null)));
create index if not exists t2_token_schet_komp_ix on public.t2_token_schet (kompaniya_id, id desc);
create index if not exists t2_token_schet_holat_ix on public.t2_token_schet (holat, id desc);
alter table public.t2_token_schet enable row level security;
revoke all on public.t2_token_schet from public, anon, authenticated;

-- Yakuniy holat o'zgarmaydi; kutilmoqda -> tolandi | bekor; o'chirish yo'q (hisob hujjati).
create or replace function public._t2_token_schet_trg() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'SCHET_OCHIRILMAYDI'; end if;
  if new.kompaniya_id is distinct from old.kompaniya_id or new.token is distinct from old.token or new.summa_som is distinct from old.summa_som
     or new.paket_kod is distinct from old.paket_kod or new.bizning is distinct from old.bizning or new.mijoz is distinct from old.mijoz
     or (old.raqam is not null and new.raqam is distinct from old.raqam) or new.qqs_foiz is distinct from old.qqs_foiz then
    raise exception 'SCHET_OZGARMAS_MAYDON';
  end if;
  if new.holat is distinct from old.holat and old.holat <> 'kutilmoqda' then raise exception 'SCHET_HOLAT_YAKUNIY: % -> %', old.holat, new.holat; end if;
  return new;
end $$;
drop trigger if exists t2_token_schet_holat on public.t2_token_schet;
create trigger t2_token_schet_holat before update or delete on public.t2_token_schet for each row execute function public._t2_token_schet_trg();

-- 3. Rekvizit: o'qish/saqlash (faqat superadmin)
create or replace function public.t2_token_rekvizit_ol_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_token_platforma_rekvizit%rowtype;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  select * into r from public.t2_token_platforma_rekvizit where id = 1;
  return jsonb_build_object('nom', r.nom, 'inn', r.inn, 'mfo', r.mfo, 'hisob_raqam', r.hisob_raqam, 'bank', r.bank, 'manzil', r.manzil, 'direktor', r.direktor,
    'qqs_foiz', r.qqs_foiz, 'narx_qqs_bilan', r.narx_qqs_bilan, 'tayyor', public._t2_token_rekvizit_tayyor_v1(), 'yangilandi', r.yangilandi);
end $$;

create or replace function public._t2_token_rekvizit_tayyor_v1() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select nullif(btrim(nom), '') is not null and nullif(btrim(inn), '') is not null and nullif(btrim(mfo), '') is not null
      and nullif(btrim(hisob_raqam), '') is not null and nullif(btrim(bank), '') is not null and nullif(btrim(manzil), '') is not null
      and nullif(btrim(direktor), '') is not null from public.t2_token_platforma_rekvizit where id = 1), false) $$;

create or replace function public.t2_token_rekvizit_saqla_v1(p_actor_id bigint, p_nom text, p_inn text, p_mfo text, p_hisob_raqam text, p_bank text, p_manzil text, p_direktor text, p_operation_id uuid, p_qqs_foiz numeric default 12, p_narx_qqs_bilan boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ak bigint;
begin
  v_ak := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_qqs_foiz is null or p_qqs_foiz < 0 or p_qqs_foiz > 100 or p_narx_qqs_bilan is null then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI', 'xabar', 'QQS foizi 0..100 bolishi kerak'); end if;
  if exists (select 1 from public.t2_token_platforma_rekvizit where id = 1 and oxirgi_operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
  update public.t2_token_platforma_rekvizit set
    nom = left(btrim(coalesce(p_nom, '')), 200), inn = left(btrim(coalesce(p_inn, '')), 20), mfo = left(btrim(coalesce(p_mfo, '')), 10),
    hisob_raqam = left(btrim(coalesce(p_hisob_raqam, '')), 40), bank = left(btrim(coalesce(p_bank, '')), 200),
    manzil = left(btrim(coalesce(p_manzil, '')), 300), direktor = left(btrim(coalesce(p_direktor, '')), 150), qqs_foiz = p_qqs_foiz, narx_qqs_bilan = p_narx_qqs_bilan, yangilandi = now(), yangilagan = p_actor_id, oxirgi_operation_id = p_operation_id
   where id = 1;
  perform public.t2_audit_yoz(v_ak, 'token_rekvizit_saqla', 'token', null, 'op=' || p_operation_id::text, 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'tayyor', public._t2_token_rekvizit_tayyor_v1());
end $$;

-- 4. Schet yaratish (kompaniya a'zosi). Summa/token paketdan; rekvizitlar snapshot (keyin o'zgarmaydi).
create or replace function public.t2_token_schet_yarat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_paket_kod text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p public.t2_token_paket%rowtype; v_b public.t2_token_platforma_rekvizit%rowtype; v_k record; v_id bigint; v_raqam text; v_qqs numeric; v_mijoz jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select id into v_id from public.t2_token_schet where actor_id = p_actor_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'id', v_id); end if;
  if not public._t2_token_rekvizit_tayyor_v1() then
    return jsonb_build_object('ok', false, 'code', 'REKVIZIT_YOQ', 'xabar', 'Platforma rekvizitlari hali kiritilmagan — schet berib bo''lmaydi');
  end if;
  select * into v_p from public.t2_token_paket where kod = p_paket_kod and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'PAKET_YOQ'); end if;
  if v_p.placeholder then return jsonb_build_object('ok', false, 'code', 'PAKET_NARX_PLACEHOLDER', 'xabar', 'Paket narxi hali tasdiqlanmagan'); end if;
  select nom, toliq_nom, inn, manzil, rahbar, telefon, bank, hisob_raqam, mfo into v_k from public.t2_kompaniya where id = p_kompaniya_id;
  if nullif(btrim(coalesce(v_k.toliq_nom, v_k.nom, '')), '') is null or nullif(btrim(coalesce(v_k.inn, '')), '') is null then
    return jsonb_build_object('ok', false, 'code', 'MIJOZ_REKVIZIT_YOQ', 'xabar', 'Kompaniya profilida nomi va STIR (INN) kiritilmagan');
  end if;
  if (select count(*) from public.t2_token_schet where kompaniya_id = p_kompaniya_id and holat = 'kutilmoqda') >= 5 then
    return jsonb_build_object('ok', false, 'code', 'KUTILAYOTGAN_KOP', 'xabar', 'Kutilayotgan schetlar juda ko''p — avvalgilari to''lansin yoki bekor qilinsin');
  end if;
  select * into v_b from public.t2_token_platforma_rekvizit where id = 1;
  v_qqs := v_b.qqs_foiz;
  v_mijoz := jsonb_build_object('nom', coalesce(nullif(btrim(v_k.toliq_nom), ''), v_k.nom), 'inn', v_k.inn, 'manzil', v_k.manzil, 'rahbar', v_k.rahbar,
    'telefon', v_k.telefon, 'bank', v_k.bank, 'hisob_raqam', v_k.hisob_raqam, 'mfo', v_k.mfo);
  insert into public.t2_token_schet(kompaniya_id, actor_id, operation_id, paket_kod, paket_nom, token, summa_som, qqs_foiz, bizning, mijoz)
  values (p_kompaniya_id, p_actor_id, p_operation_id, v_p.kod, v_p.nom, v_p.token, v_p.narx_som, v_qqs,
    jsonb_build_object('nom', v_b.nom, 'inn', v_b.inn, 'mfo', v_b.mfo, 'hisob_raqam', v_b.hisob_raqam, 'bank', v_b.bank, 'manzil', v_b.manzil, 'direktor', v_b.direktor, 'narx_qqs_bilan', v_b.narx_qqs_bilan), v_mijoz)
  returning id into v_id;
  v_raqam := 'S-' || to_char(now(), 'YYYY') || '-' || lpad(v_id::text, 6, '0');
  update public.t2_token_schet set raqam = v_raqam where id = v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'token_schet_yarat', 'token', null, format('schet=%s raqam=%s paket=%s summa=%s', v_id, v_raqam, v_p.kod, v_p.narx_som), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'raqam', v_raqam);
end $$;

-- 5. Ro'yxatlar: mijoz (o'z kompaniyasi) va superadmin (hammasi)
create or replace function public.t2_token_schet_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  return jsonb_build_object('ok', true, 'rekvizit_tayyor', public._t2_token_rekvizit_tayyor_v1(), 'schetlar', (select coalesce(jsonb_agg(to_jsonb(s) - 'operation_id' - 'actor_id' order by s.id desc), '[]'::jsonb)
    from (select * from public.t2_token_schet where kompaniya_id = p_kompaniya_id order by id desc limit 100) s));
end $$;

create or replace function public.t2_token_schet_boshqaruv_royxat_v1(p_actor_id bigint, p_holat text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return (select coalesce(jsonb_agg(to_jsonb(s) - 'operation_id' order by s.id desc), '[]'::jsonb)
    from (select x.*, k.nom as kompaniya from public.t2_token_schet x join public.t2_kompaniya k on k.id = x.kompaniya_id
           where p_holat is null or x.holat = p_holat order by x.id desc limit 300) s);
end $$;

-- 6. Superadmin qarori: tolandi (token kredit — MAVJUD t2_token_toldir_v1, idempotent) yoki bekor
create or replace function public.t2_token_schet_holat_v1(p_actor_id bigint, p_schet_id bigint, p_qaror text, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_token_schet%rowtype; v_r jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_qaror not in ('tolandi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  select * into s from public.t2_token_schet where id = p_schet_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if s.holat = p_qaror then return jsonb_build_object('ok', true, 'takror', true, 'holat', s.holat); end if;
  if s.holat <> 'kutilmoqda' then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_HAL_QILINGAN', 'holat', s.holat); end if;
  if p_qaror = 'bekor' then
    if nullif(btrim(coalesce(p_sabab, '')), '') is null then return jsonb_build_object('ok', false, 'code', 'IZOH_MAJBURIY'); end if;
    update public.t2_token_schet set holat = 'bekor', bekor_vaqt = now(), bekor_sabab = left(btrim(p_sabab), 300) where id = s.id;
  else
    v_r := public.t2_token_toldir_v1(p_actor_id, s.kompaniya_id, s.token, 'toldirish', 'Schet ' || s.raqam || ' to''landi', md5('schet:' || s.id)::uuid);
    if coalesce((v_r->>'ok')::boolean, false) is not true then return v_r; end if;
    update public.t2_token_schet set holat = 'tolandi', tolandi_vaqt = now(), tolandi_actor = p_actor_id, akt_raqam = 'A-' || s.raqam where id = s.id;
  end if;
  perform public.t2_audit_yoz(s.kompaniya_id, 'token_schet_' || p_qaror, 'token', null,
    format('schet=%s raqam=%s token=%s summa=%s sabab=%s op=%s', s.id, s.raqam, s.token, s.summa_som, coalesce(left(p_sabab, 200), '-'), p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'holat', p_qaror);
end $$;

-- 7. Kompaniya ma'lumotini eksport: log + rate limit (soatiga 1 ta / kompaniya) + audit. Faqat boss/admin/superadmin.
create table if not exists public.t2_kompaniya_eksport_log (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  actor_id bigint not null,
  operation_id uuid not null,
  holat text not null default 'boshlandi' check (holat in ('boshlandi', 'tugadi', 'xato')),
  qatorlar jsonb,
  boshlandi timestamptz not null default now(),
  tugadi timestamptz,
  constraint t2_kompaniya_eksport_op_uq unique (actor_id, operation_id));
create index if not exists t2_kompaniya_eksport_komp_ix on public.t2_kompaniya_eksport_log (kompaniya_id, boshlandi desc);
alter table public.t2_kompaniya_eksport_log enable row level security;
revoke all on public.t2_kompaniya_eksport_log from public, anon, authenticated;

create or replace function public.t2_kompaniya_eksport_boshla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_oxirgi timestamptz; v_id bigint; v_nom text;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('boss', 'admin', 'superadmin') then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'xabar', 'Faqat kompaniya egasi yoki administratori yuklab oladi'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_eksport:' || p_kompaniya_id, 0));
  select id into v_id from public.t2_kompaniya_eksport_log where actor_id = p_actor_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', false, 'code', 'TAKROR_SOROV'); end if;
  select max(boshlandi) into v_oxirgi from public.t2_kompaniya_eksport_log where kompaniya_id = p_kompaniya_id and holat <> 'xato' and boshlandi > now() - interval '1 hour';
  if v_oxirgi is not null then return jsonb_build_object('ok', false, 'code', 'LIMIT_SOAT', 'keyingi', v_oxirgi + interval '1 hour', 'xabar', 'Soatiga bir marta yuklab olish mumkin'); end if;
  insert into public.t2_kompaniya_eksport_log(kompaniya_id, actor_id, operation_id) values (p_kompaniya_id, p_actor_id, p_operation_id) returning id into v_id;
  select nom into v_nom from public.t2_kompaniya where id = p_kompaniya_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'kompaniya_eksport_boshla', 'kompaniya', null, 'eksport=' || v_id, 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'kompaniya', v_nom);
end $$;

create or replace function public.t2_kompaniya_eksport_tugat_v1(p_actor_id bigint, p_id bigint, p_holat text, p_qatorlar jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.t2_kompaniya_eksport_log%rowtype;
begin
  if p_holat not in ('tugadi', 'xato') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  select * into l from public.t2_kompaniya_eksport_log where id = p_id and actor_id = p_actor_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if l.holat <> 'boshlandi' then return jsonb_build_object('ok', true, 'takror', true); end if;
  update public.t2_kompaniya_eksport_log set holat = p_holat, tugadi = now(), qatorlar = case when jsonb_typeof(p_qatorlar) = 'object' then p_qatorlar else null end where id = l.id;
  perform public.t2_audit_yoz(l.kompaniya_id, 'kompaniya_eksport_' || p_holat, 'kompaniya', null, 'eksport=' || l.id || ' qatorlar=' || coalesce(left(p_qatorlar::text, 300), '-'), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

/* Yuklab olish bosqichi: boshlangan eksport yozuvini tekshiradi (aktor shu odam, holat 'boshlandi', 15 daqiqadan eski emas). */
create or replace function public.t2_kompaniya_eksport_tekshir_v1(p_actor_id bigint, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare l public.t2_kompaniya_eksport_log%rowtype; v_nom text;
begin
  select * into l from public.t2_kompaniya_eksport_log where id = p_id and actor_id = p_actor_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if l.holat <> 'boshlandi' or l.boshlandi < now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'code', 'ESKIRGAN'); end if;
  select nom into v_nom from public.t2_kompaniya where id = l.kompaniya_id;
  return jsonb_build_object('ok', true, 'kompaniya_id', l.kompaniya_id, 'kompaniya', v_nom);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public._t2_token_schet_trg()', 'public._t2_token_rekvizit_tayyor_v1()',
    'public.t2_token_rekvizit_ol_v1(bigint)', 'public.t2_token_rekvizit_saqla_v1(bigint,text,text,text,text,text,text,text,uuid,numeric,boolean)',
    'public.t2_token_schet_yarat_v1(bigint,bigint,text,uuid)', 'public.t2_token_schet_royxat_v1(bigint,bigint)',
    'public.t2_token_schet_boshqaruv_royxat_v1(bigint,text)', 'public.t2_token_schet_holat_v1(bigint,bigint,text,text,uuid)',
    'public.t2_kompaniya_eksport_boshla_v1(bigint,bigint,uuid)', 'public.t2_kompaniya_eksport_tugat_v1(bigint,bigint,text,jsonb)', 'public.t2_kompaniya_eksport_tekshir_v1(bigint,bigint)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

comment on table public.t2_token_schet is 'Token sotib olish uchun schet (B2B hisob raqam). Kredit FAQAT tolandi qarorida t2_token_toldir_v1 orqali (operation_id = md5(''schet:''||id)).';
comment on table public.t2_token_platforma_rekvizit is 'Bizning rekvizitlar (bitta qator). To''liq bo''lmaguncha schet yaratilmaydi.';
comment on table public.t2_kompaniya_eksport_log is 'Kompaniya ma''lumotini ZIP eksport: soatiga 1 ta / kompaniya (rate limit), audit.';

-- Saqlash siyosati reyestri (TS: functions/_shared/arxiv-siyosat.ts bilan mos bo'lishi shart). Reyestr jadvali bo'lmasa (izolyatsiya testlari) o'tkazib yuboriladi.
do $$
begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_kompaniya_eksport_log', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'kompaniya ma''lumoti eksporti jurnali (soatiga 1 marta limit va audit uchun); kichik, sovuq arxivga o''tkazilmaydi; egasi 2026-12-15 tasdiqladi')
    on conflict (jadval) do nothing;
  end if;
end $$;
