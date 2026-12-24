-- 20270222180000 - ISH JURNALLARI: umumiy ish jurnalining kunlik qismi (ob-havo, sharoit, to'xtalish izohi, tasdiq) va maxsus jurnallar.
-- ADDITIVE; pul YO'Q (faqat sana, soat, hajm va matn). Prefiks t2_aosr_* - ijro hujjatlari domeni.
--
--   t2_aosr_jurnal_kun    - obyekt x kun: tizim bilmaydigan qo'shimchalar (avval faqat brauzer xotirasida edi). Fakt, tabel, texnika,
--                           material, АОСР, laboratoriya, remark BU YERGA NUSXALANMAYDI - ular o'z jadvallaridan o'qiladi.
--   t2_aosr_jurnal_yozuv  - bitta ingichka jadval hamma maxsus jurnal uchun: tur + tipli qiymatlar (ustunlar kodda, lib/jurnallar/turlar.ts)
--                           + bog'lanishlar (smeta qatori, fakt hujjati, lab protokoli, ombor kirimi). Kirish nazorati jurnali bu yerda
--                           TAKRORLANMAYDI - u mavjud t2_sklad_kirish_nazorat dan.
--
-- Hamma funksiya: faqat service_role, security definer, qat'iy search_path; a'zolik (t2_actor_kompaniya_azo_tekshir), ruxsat
-- (t2_require_permission_v2: o'qish fakt.read, yozish fakt.write - yangi ruxsat nomi yo'q), obyekt doirasi (_t2_topshiriq_doira),
-- yozish operation_id bilan idempotent, t2_audit_yoz ga iz. Frontend bu migratsiyasiz ham ishlaydi (FUNKSIYA_YOQ -> brauzer qoralamasi).
-- BEGIN/COMMIT yo'q (qo'llovchi o'raydi). Qo'llash - egasi ruxsatidan keyin.
set local statement_timeout = '120s';

create table if not exists public.t2_aosr_jurnal_operation (
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  operation_id uuid not null,
  amal text not null check (amal ~ '^[a-z_0-9]{3,60}$'),
  actor_id bigint not null references public.t2_foydalanuvchi(id),
  natija jsonb not null,
  yaratildi timestamptz not null default now(),
  primary key (kompaniya_id, operation_id)
);

create table if not exists public.t2_aosr_jurnal_kun (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  sana date not null,
  ob_havo text check (ob_havo is null or length(ob_havo) <= 200),
  harorat text check (harorat is null or length(harorat) <= 60),
  sharoit text check (sharoit is null or length(sharoit) <= 2000),
  toxtash text check (toxtash is null or length(toxtash) <= 2000),
  toxtash_soat numeric(5, 2) check (toxtash_soat is null or (toxtash_soat >= 0 and toxtash_soat <= 24)),
  izoh text check (izoh is null or length(izoh) <= 2000),
  tasdiq boolean not null default false,
  tasdiq_kim bigint references public.t2_foydalanuvchi(id),
  tasdiq_vaqt timestamptz,
  manba text not null default 'qolda' check (manba in ('qolda', 'import')),
  versiya integer not null default 1 check (versiya > 0),
  kim bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (kompaniya_id, obyekt_id, sana)
);

create table if not exists public.t2_aosr_jurnal_yozuv (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  tur text not null check (tur in ('beton', 'beton_parvarish', 'payvand', 'montaj', 'qoziq', 'antikor')),
  sana date not null,
  qiymatlar jsonb not null check (jsonb_typeof(qiymatlar) = 'object' and length(qiymatlar::text) <= 12000),
  qator_id bigint references public.t2_qator(id),
  akt_id bigint references public.t2_akt(id),
  lab_id bigint references public.t2_lab_protokol(id),
  kirim_id bigint references public.t2_sklad_harakat(id),
  manba_kalit text check (manba_kalit is null or length(manba_kalit) <= 80),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 500),
  bekor_kim bigint references public.t2_foydalanuvchi(id),
  bekor_vaqt timestamptz,
  versiya integer not null default 1 check (versiya > 0),
  kim bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  check (holat <> 'bekor' or bekor_sabab is not null)
);
create index if not exists t2_aosr_jurnal_yozuv_obyekt_idx on public.t2_aosr_jurnal_yozuv (kompaniya_id, obyekt_id, tur, sana);
-- Bir manbadan (fakt qatori va h.k.) bitta faol yozuv: taklif ikki marta qabul qilinmaydi.
create unique index if not exists t2_aosr_jurnal_yozuv_manba_uq
  on public.t2_aosr_jurnal_yozuv (kompaniya_id, obyekt_id, tur, manba_kalit) where holat = 'faol' and manba_kalit is not null;

do $rls$ declare t text; begin
  foreach t in array array['t2_aosr_jurnal_operation', 't2_aosr_jurnal_kun', 't2_aosr_jurnal_yozuv'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $rls$;

-- ───────────── Yordamchilar ─────────────
create or replace function public._t2_aosr_jurnal_bugun() returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select (now() at time zone 'Asia/Tashkent')::date
$$;

create or replace function public._t2_aosr_jurnal_takror(p_kompaniya_id bigint, p_operation_id uuid, p_amal text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_aosr_jurnal_operation;
begin
  select * into v from public.t2_aosr_jurnal_operation where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if not found then return null; end if;
  if v.amal <> p_amal then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_ZIDDIYAT'); end if;
  return v.natija || jsonb_build_object('takror', true);
end $$;

create or replace function public._t2_aosr_jurnal_qayd(p_kompaniya_id bigint, p_operation_id uuid, p_amal text, p_actor_id bigint, p_natija jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.t2_aosr_jurnal_operation (kompaniya_id, operation_id, amal, actor_id, natija) values (p_kompaniya_id, p_operation_id, p_amal, p_actor_id, p_natija);
  return p_natija;
end $$;

-- Obyekt shu kompaniyaniki va actor doirasida; aks holda rad kodi, bo'lmasa null.
create or replace function public._t2_aosr_jurnal_obyekt(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return 'OBYEKT_BEGONA'; end if;
  if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then return 'DOIRA_YOQ'; end if;
  return null;
end $$;

create or replace function public._t2_aosr_jurnal_kun_json(k public.t2_aosr_jurnal_kun)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('sana', k.sana, 'ob_havo', k.ob_havo, 'harorat', k.harorat, 'sharoit', k.sharoit, 'toxtash', k.toxtash,
    'toxtash_soat', k.toxtash_soat, 'izoh', k.izoh, 'tasdiq', k.tasdiq, 'tasdiq_vaqt', k.tasdiq_vaqt, 'manba', k.manba, 'versiya', k.versiya)
$$;

-- ───────────── Yozish: kun ─────────────
-- p_malumot: {ob_havo, harorat, sharoit, toxtash, toxtash_soat, izoh}. p_kutilgan_versiya NULL = hali yozuv yo'q. O'zgarmasa yozilmaydi.
create or replace function public.t2_aosr_jurnal_kun_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_sana date,
  p_kutilgan_versiya integer, p_malumot jsonb, p_tasdiq boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_rad text; k public.t2_aosr_jurnal_kun; v_bor boolean; m jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_oh text; v_har text; v_shar text; v_tox text; v_izoh text; v_soat numeric; v_tas boolean := coalesce(p_tasdiq, false);
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_aosr_jurnal_takror(p_kompaniya_id, p_operation_id, 'kun_yoz'); if v_prev is not null then return v_prev; end if;
  v_rad := public._t2_aosr_jurnal_obyekt(p_actor_id, p_kompaniya_id, p_obyekt_id); if v_rad is not null then return jsonb_build_object('ok', false, 'code', v_rad); end if;
  if p_sana is null or p_sana > public._t2_aosr_jurnal_bugun() or p_sana < date '2000-01-01' then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if jsonb_typeof(m) <> 'object' then return jsonb_build_object('ok', false, 'code', 'MALUMOT_NOTOGRI'); end if;
  v_oh := nullif(btrim(coalesce(m->>'ob_havo', '')), ''); v_har := nullif(btrim(coalesce(m->>'harorat', '')), '');
  v_shar := nullif(btrim(coalesce(m->>'sharoit', '')), ''); v_tox := nullif(btrim(coalesce(m->>'toxtash', '')), '');
  v_izoh := nullif(btrim(coalesce(m->>'izoh', '')), '');
  begin v_soat := nullif(m->>'toxtash_soat', '')::numeric; exception when others then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end;
  if v_soat is not null and (v_soat < 0 or v_soat > 24) then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end if;
  if length(coalesce(v_oh, '')) > 200 or length(coalesce(v_har, '')) > 60 or length(coalesce(v_shar, '')) > 2000
     or length(coalesce(v_tox, '')) > 2000 or length(coalesce(v_izoh, '')) > 2000 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;

  select * into k from public.t2_aosr_jurnal_kun where kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and sana = p_sana for update;
  v_bor := found;
  if v_bor and k.versiya is distinct from p_kutilgan_versiya then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'kun', public._t2_aosr_jurnal_kun_json(k));
  end if;
  if not v_bor and p_kutilgan_versiya is not null then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI'); end if;

  if v_bor and (k.ob_havo, k.harorat, k.sharoit, k.toxtash, k.toxtash_soat, k.izoh, k.tasdiq)
       is not distinct from (v_oh, v_har, v_shar, v_tox, v_soat::numeric(5, 2), v_izoh, v_tas) then
    return public._t2_aosr_jurnal_qayd(p_kompaniya_id, p_operation_id, 'kun_yoz', p_actor_id,
      jsonb_build_object('ok', true, 'ozgarmadi', true, 'kun', public._t2_aosr_jurnal_kun_json(k)));
  end if;

  if v_bor then
    update public.t2_aosr_jurnal_kun set ob_havo = v_oh, harorat = v_har, sharoit = v_shar, toxtash = v_tox, toxtash_soat = v_soat, izoh = v_izoh,
      tasdiq = v_tas, tasdiq_kim = case when v_tas then p_actor_id end, tasdiq_vaqt = case when v_tas then now() end,
      versiya = versiya + 1, kim = p_actor_id, yangilandi = now()
     where id = k.id returning * into k;
  else
    insert into public.t2_aosr_jurnal_kun (kompaniya_id, obyekt_id, sana, ob_havo, harorat, sharoit, toxtash, toxtash_soat, izoh, tasdiq, tasdiq_kim, tasdiq_vaqt, kim)
    values (p_kompaniya_id, p_obyekt_id, p_sana, v_oh, v_har, v_shar, v_tox, v_soat, v_izoh, v_tas, case when v_tas then p_actor_id end, case when v_tas then now() end, p_actor_id)
    on conflict (kompaniya_id, obyekt_id, sana) do nothing returning * into k;
    if not found then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI'); end if;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ish_jurnal_kun_yoz', 'ish_jurnal', p_obyekt_id,
    format('sana=%s; tasdiq=%s; versiya=%s; actor_id=%s', p_sana, v_tas, k.versiya, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_aosr_jurnal_qayd(p_kompaniya_id, p_operation_id, 'kun_yoz', p_actor_id,
    jsonb_build_object('ok', true, 'kun', public._t2_aosr_jurnal_kun_json(k)));
end $$;

-- ───────────── Yozish: brauzer qoralamasini bir martalik ko'chirish ─────────────
-- p_kunlar: [{sana, ob_havo, harorat, sharoit, toxtash, toxtash_soat, izoh, tasdiq}] (1..400). Serverda BOR kun HECH QACHON ustiga yozilmaydi.
create or replace function public.t2_aosr_jurnal_import_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_kunlar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_rad text; e jsonb; v_sana date; v_soat numeric; v_tas boolean; v_id bigint;
  v_yoz jsonb := '[]'::jsonb; v_bor jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_aosr_jurnal_takror(p_kompaniya_id, p_operation_id, 'import'); if v_prev is not null then return v_prev; end if;
  v_rad := public._t2_aosr_jurnal_obyekt(p_actor_id, p_kompaniya_id, p_obyekt_id); if v_rad is not null then return jsonb_build_object('ok', false, 'code', v_rad); end if;
  if p_kunlar is null or jsonb_typeof(p_kunlar) <> 'array' or jsonb_array_length(p_kunlar) not between 1 and 400 then
    return jsonb_build_object('ok', false, 'code', 'KUNLAR_NOTOGRI'); end if;
  for e in select value from jsonb_array_elements(p_kunlar) loop
    begin
      v_sana := (e->>'sana')::date; v_soat := nullif(e->>'toxtash_soat', '')::numeric; v_tas := coalesce((e->>'tasdiq')::boolean, false);
    exception when others then
      v_otk := v_otk || jsonb_build_array(coalesce(e->>'sana', '?')); continue;
    end;
    if v_sana is null or v_sana > public._t2_aosr_jurnal_bugun() or v_sana < date '2000-01-01' or (v_soat is not null and (v_soat < 0 or v_soat > 24)) then
      v_otk := v_otk || jsonb_build_array(coalesce(e->>'sana', '?')); continue;
    end if;
    v_id := null;
    insert into public.t2_aosr_jurnal_kun (kompaniya_id, obyekt_id, sana, ob_havo, harorat, sharoit, toxtash, toxtash_soat, izoh, tasdiq, tasdiq_kim, tasdiq_vaqt, manba, kim)
    values (p_kompaniya_id, p_obyekt_id, v_sana,
      left(nullif(btrim(coalesce(e->>'ob_havo', '')), ''), 200), left(nullif(btrim(coalesce(e->>'harorat', '')), ''), 60),
      left(nullif(btrim(coalesce(e->>'sharoit', '')), ''), 2000), left(nullif(btrim(coalesce(e->>'toxtash', '')), ''), 2000),
      v_soat, left(nullif(btrim(coalesce(e->>'izoh', '')), ''), 2000), v_tas, case when v_tas then p_actor_id end, case when v_tas then now() end, 'import', p_actor_id)
    on conflict (kompaniya_id, obyekt_id, sana) do nothing returning id into v_id;
    if v_id is null then v_bor := v_bor || jsonb_build_array(v_sana::text); else v_yoz := v_yoz || jsonb_build_array(v_sana::text); end if;
  end loop;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ish_jurnal_import', 'ish_jurnal', p_obyekt_id,
    format('yozildi=%s; bor=%s; otkazildi=%s; actor_id=%s', jsonb_array_length(v_yoz), jsonb_array_length(v_bor), jsonb_array_length(v_otk), p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_aosr_jurnal_qayd(p_kompaniya_id, p_operation_id, 'import', p_actor_id,
    jsonb_build_object('ok', true, 'yozildi', v_yoz, 'bor', v_bor, 'otkazildi', v_otk));
end $$;

-- ───────────── Yozish: maxsus jurnal yozuvi ─────────────
-- p_boglam: {qator_id, akt_id, lab_id, kirim_id, manba_kalit}. Har bog'lanish shu obyektniki bo'lishi shart. Tur o'zgarmaydi.
create or replace function public.t2_aosr_jurnal_yozuv_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_yozuv_id bigint, p_kutilgan_versiya integer,
  p_tur text, p_sana date, p_qiymatlar jsonb, p_boglam jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_rad text; y public.t2_aosr_jurnal_yozuv; b jsonb := coalesce(p_boglam, '{}'::jsonb);
  v_qator bigint; v_akt bigint; v_lab bigint; v_kirim bigint; v_kalit text; v_id bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_aosr_jurnal_takror(p_kompaniya_id, p_operation_id, 'yozuv_yoz'); if v_prev is not null then return v_prev; end if;
  v_rad := public._t2_aosr_jurnal_obyekt(p_actor_id, p_kompaniya_id, p_obyekt_id); if v_rad is not null then return jsonb_build_object('ok', false, 'code', v_rad); end if;
  if p_tur is null or p_tur not in ('beton', 'beton_parvarish', 'payvand', 'montaj', 'qoziq', 'antikor') then return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
  if p_sana is null or p_sana > public._t2_aosr_jurnal_bugun() or p_sana < date '2000-01-01' then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if p_qiymatlar is null or jsonb_typeof(p_qiymatlar) <> 'object' or length(p_qiymatlar::text) > 12000 or p_qiymatlar = '{}'::jsonb
     or exists (select 1 from jsonb_each(p_qiymatlar) x where x.key !~ '^[a-z_0-9]{1,40}$' or jsonb_typeof(x.value) not in ('string', 'number', 'null')) then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if jsonb_typeof(b) <> 'object' then return jsonb_build_object('ok', false, 'code', 'BOGLAM_NOTOGRI'); end if;
  begin
    v_qator := nullif(b->>'qator_id', '')::bigint; v_akt := nullif(b->>'akt_id', '')::bigint; v_lab := nullif(b->>'lab_id', '')::bigint; v_kirim := nullif(b->>'kirim_id', '')::bigint;
  exception when others then return jsonb_build_object('ok', false, 'code', 'BOGLAM_NOTOGRI'); end;
  v_kalit := nullif(left(btrim(coalesce(b->>'manba_kalit', '')), 80), '');
  -- versiya: tarix — jurnal yozuvi eski smeta versiyasidagi ishga (fakt tarixi) ham bog'lanishi mumkin; faqat egalik tekshiriladi, hajm/narx o'qilmaydi.
  if v_qator is not null and not exists (select 1 from public.t2_qator q where q.id = v_qator and q.obyekt_id = p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'ISH_BEGONA'); end if;
  if v_akt is not null and not exists (select 1 from public.t2_akt a where a.id = v_akt and a.obyekt_id = p_obyekt_id and a.tur = 'fakt') then return jsonb_build_object('ok', false, 'code', 'FAKT_BEGONA'); end if;
  if v_lab is not null and not exists (select 1 from public.t2_lab_protokol l where l.id = v_lab and l.kompaniya_id = p_kompaniya_id and l.obyekt_id = p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'LAB_BEGONA'); end if;
  if v_kirim is not null and not exists (select 1 from public.t2_sklad_harakat h where h.id = v_kirim and h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod') then return jsonb_build_object('ok', false, 'code', 'KIRIM_BEGONA'); end if;

  if p_yozuv_id is null then
    if v_kalit is not null and exists (select 1 from public.t2_aosr_jurnal_yozuv z where z.kompaniya_id = p_kompaniya_id and z.obyekt_id = p_obyekt_id and z.tur = p_tur and z.manba_kalit = v_kalit and z.holat = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'MANBA_BOR'); end if;
    insert into public.t2_aosr_jurnal_yozuv (kompaniya_id, obyekt_id, tur, sana, qiymatlar, qator_id, akt_id, lab_id, kirim_id, manba_kalit, kim)
    values (p_kompaniya_id, p_obyekt_id, p_tur, p_sana, p_qiymatlar, v_qator, v_akt, v_lab, v_kirim, v_kalit, p_actor_id)
    returning * into y;
  else
    select * into y from public.t2_aosr_jurnal_yozuv where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and tur = p_tur for update;
    if not found or y.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'YOZUV_TOPILMADI'); end if;
    if y.versiya is distinct from p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', y.versiya); end if;
    v_id := y.id;
    update public.t2_aosr_jurnal_yozuv set sana = p_sana, qiymatlar = p_qiymatlar, qator_id = v_qator, akt_id = v_akt, lab_id = v_lab, kirim_id = v_kirim,
      versiya = versiya + 1, kim = p_actor_id, yangilandi = now()
     where id = v_id and (sana, qiymatlar, qator_id, akt_id, lab_id, kirim_id) is distinct from (p_sana, p_qiymatlar, v_qator, v_akt, v_lab, v_kirim)
    returning * into y;
    if not found then
      select * into y from public.t2_aosr_jurnal_yozuv where id = v_id;
      return public._t2_aosr_jurnal_qayd(p_kompaniya_id, p_operation_id, 'yozuv_yoz', p_actor_id, jsonb_build_object('ok', true, 'ozgarmadi', true, 'id', y.id, 'versiya', y.versiya));
    end if;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ish_jurnal_yozuv_yoz', 'ish_jurnal', p_obyekt_id,
    format('yozuv=%s; tur=%s; sana=%s; versiya=%s; actor_id=%s', y.id, p_tur, p_sana, y.versiya, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_aosr_jurnal_qayd(p_kompaniya_id, p_operation_id, 'yozuv_yoz', p_actor_id, jsonb_build_object('ok', true, 'id', y.id, 'versiya', y.versiya));
end $$;

create or replace function public.t2_aosr_jurnal_yozuv_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_yozuv_id bigint, p_sabab text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_rad text; y public.t2_aosr_jurnal_yozuv; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_aosr_jurnal_takror(p_kompaniya_id, p_operation_id, 'yozuv_bekor'); if v_prev is not null then return v_prev; end if;
  select * into y from public.t2_aosr_jurnal_yozuv where id = p_yozuv_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'YOZUV_TOPILMADI'); end if;
  v_rad := public._t2_aosr_jurnal_obyekt(p_actor_id, p_kompaniya_id, y.obyekt_id); if v_rad is not null then return jsonb_build_object('ok', false, 'code', v_rad); end if;
  if v_sabab is null or length(v_sabab) > 500 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  if y.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'BEKOR_QILINGAN'); end if;
  update public.t2_aosr_jurnal_yozuv set holat = 'bekor', bekor_sabab = v_sabab, bekor_kim = p_actor_id, bekor_vaqt = now(), yangilandi = now() where id = y.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ish_jurnal_yozuv_bekor', 'ish_jurnal', y.obyekt_id,
    format('yozuv=%s; sabab=%s; actor_id=%s', y.id, v_sabab, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_aosr_jurnal_qayd(p_kompaniya_id, p_operation_id, 'yozuv_bekor', p_actor_id, jsonb_build_object('ok', true, 'id', y.id));
end $$;

-- ───────────── O'qish ─────────────
-- p_filtr: {obyekt_id, dan, gacha (<= 400 kun), qator_ids?: [..]}. qatorlar: bog'langan / so'ralgan ishlarning nomi va razdeli.
create or replace function public.t2_aosr_jurnal_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_filtr jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f jsonb := coalesce(p_filtr, '{}'::jsonb); v_obj bigint; v_dan date; v_gacha date; v_rad text; v_ids bigint[];
  v_kun jsonb; v_yoz jsonb; v_qator jsonb; v_soni integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  if jsonb_typeof(f) <> 'object' then return jsonb_build_object('ok', false, 'code', 'FILTR_NOTOGRI'); end if;
  begin
    v_obj := nullif(f->>'obyekt_id', '')::bigint; v_dan := nullif(f->>'dan', '')::date; v_gacha := nullif(f->>'gacha', '')::date;
    select coalesce(array_agg(x::bigint), '{}') into v_ids from jsonb_array_elements_text(case when jsonb_typeof(f->'qator_ids') = 'array' then f->'qator_ids' else '[]'::jsonb end) x;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FILTR_NOTOGRI');
  end;
  if v_obj is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  v_rad := public._t2_aosr_jurnal_obyekt(p_actor_id, p_kompaniya_id, v_obj); if v_rad is not null then return jsonb_build_object('ok', false, 'code', v_rad); end if;
  if v_dan is null or v_gacha is null or v_dan > v_gacha or v_gacha - v_dan > 400 then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if cardinality(v_ids) > 3000 then return jsonb_build_object('ok', false, 'code', 'FILTR_NOTOGRI'); end if;

  select coalesce(jsonb_agg(public._t2_aosr_jurnal_kun_json(k) order by k.sana), '[]'::jsonb) into v_kun
    from public.t2_aosr_jurnal_kun k where k.kompaniya_id = p_kompaniya_id and k.obyekt_id = v_obj and k.sana between v_dan and v_gacha;
  select count(*) into v_soni from public.t2_aosr_jurnal_yozuv y where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = v_obj and y.sana between v_dan and v_gacha and y.holat = 'faol';
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'tur', y.tur, 'sana', y.sana, 'qiymatlar', y.qiymatlar, 'qator_id', y.qator_id, 'akt_id', y.akt_id,
           'lab_id', y.lab_id, 'kirim_id', y.kirim_id, 'manba_kalit', y.manba_kalit, 'versiya', y.versiya) order by y.tur, y.sana, y.id), '[]'::jsonb) into v_yoz
    from (select * from public.t2_aosr_jurnal_yozuv y where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = v_obj and y.sana between v_dan and v_gacha and y.holat = 'faol'
           order by y.sana, y.id limit 5000) y;

  -- versiya: tarix — fakt va jurnal eski versiya qatorlariga bog'lanishi mumkin; faqat nom va razdel (hajm/narx o'qilmaydi).
  with recursive zanjir as (
    select q.id as boshi, q.id, q.ota_id, q.tur, q.nom, 0 as chuqur
      from public.t2_qator q
     where q.obyekt_id = v_obj and q.id in (select unnest(v_ids) union select y.qator_id from public.t2_aosr_jurnal_yozuv y
                                             where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = v_obj and y.sana between v_dan and v_gacha and y.holat = 'faol' and y.qator_id is not null)
    union all
    select z.boshi, q.id, q.ota_id, q.tur, q.nom, z.chuqur + 1
      from zanjir z join public.t2_qator q on q.id = z.ota_id and q.obyekt_id = v_obj
     where z.chuqur < 12
  )
  select coalesce(jsonb_object_agg(q.id::text, jsonb_build_object('kod', q.kod, 'nom', q.nom, 'birlik', q.birlik, 'razdel_id', r.id, 'razdel', r.nom)), '{}'::jsonb) into v_qator
    from (select distinct boshi from zanjir) b
    join public.t2_qator q on q.id = b.boshi
    left join lateral (select z.id, z.nom from zanjir z where z.boshi = b.boshi and z.tur = 'rz' order by z.chuqur limit 1) r on true;

  return jsonb_build_object('ok', true, 'kunlar', v_kun, 'yozuvlar', v_yoz, 'qatorlar', v_qator, 'toliq', v_soni <= 5000);
end $$;

-- Versiya toifasi (AGENTS.md §2c): t2_qator o'qiydigan ikki funksiya.
comment on function public.t2_aosr_jurnal_yozuv_yoz_v1(bigint, bigint, uuid, bigint, bigint, integer, text, date, jsonb, jsonb) is
  'Maxsus jurnal yozuvi. versiya: texnik — t2_qator dan faqat obyektga tegishlilik tekshiriladi (hajm/narx o''qilmaydi).';
comment on function public.t2_aosr_jurnal_ol_v1(bigint, bigint, jsonb) is
  'Ish jurnalini o''qish. versiya: tarix — fakt va jurnal eski versiya qatorlariga bog''lanishi mumkin; faqat nom va razdel.';
-- ───────────── Ruxsatlar: faqat service_role ─────────────
revoke all on function public._t2_aosr_jurnal_bugun() from public, anon, authenticated;
revoke all on function public._t2_aosr_jurnal_takror(bigint, uuid, text) from public, anon, authenticated;
revoke all on function public._t2_aosr_jurnal_qayd(bigint, uuid, text, bigint, jsonb) from public, anon, authenticated;
revoke all on function public._t2_aosr_jurnal_obyekt(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_aosr_jurnal_kun_json(public.t2_aosr_jurnal_kun) from public, anon, authenticated;
revoke all on function public.t2_aosr_jurnal_kun_yoz_v1(bigint, bigint, uuid, bigint, date, integer, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.t2_aosr_jurnal_import_v1(bigint, bigint, uuid, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.t2_aosr_jurnal_yozuv_yoz_v1(bigint, bigint, uuid, bigint, bigint, integer, text, date, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.t2_aosr_jurnal_yozuv_bekor_v1(bigint, bigint, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_aosr_jurnal_ol_v1(bigint, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.t2_aosr_jurnal_kun_yoz_v1(bigint, bigint, uuid, bigint, date, integer, jsonb, boolean) to service_role;
grant execute on function public.t2_aosr_jurnal_import_v1(bigint, bigint, uuid, bigint, jsonb) to service_role;
grant execute on function public.t2_aosr_jurnal_yozuv_yoz_v1(bigint, bigint, uuid, bigint, bigint, integer, text, date, jsonb, jsonb) to service_role;
grant execute on function public.t2_aosr_jurnal_yozuv_bekor_v1(bigint, bigint, uuid, bigint, text) to service_role;
grant execute on function public.t2_aosr_jurnal_ol_v1(bigint, bigint, jsonb) to service_role;
