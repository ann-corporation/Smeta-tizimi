-- 20270220100000 — DARVOZA (qorovul) va ODDIY ISHCHI ish joyi v1. Asos: docs/HAR_TOMON.md (rollar auditi).
--
-- NEGA: qurilish darvozasidagi odam tizimda umuman yo'q edi: mashina, mehmon, chiqib ketayotgan material va tungi aylanish hech qayerda yozilmasdi.
-- NIMA QO'SHILADI:
--   * rollar: qorovul (faqat biriktirilgan obyekt darvozasi) va ishchi (faqat o'zining tabeli, instruktaji, SIZ i);
--   * bitta yangi capability: gate.write (jurnalga yozish). O'qish alohida capability EMAS - mavjud huquqlardan kelib chiqadi (_t2_dv_huquq_v1);
--   * t2_dv_yozuv - o'zgarmas jurnal (UPDATE/DELETE trigger bilan taqiqlangan; xato yozuv yangi «tuzatish» yozuvi bilan bekor bo'ladi);
--   * t2_dv_ruxsat - propusk: material chiqishi, mehmon yoki mashina kutilishi (prorab, omborchi, logist, rahbariyat beradi; qorovulning o'zi bera olmaydi).
-- BIR MARTA KIRITISH: kutilayotgan mashina logistikadan (t2_yb_yuk/bron), ta'minot buyurtmasidan (t2_buyurtma) yoki obyektlararo ko'chirishdan
--   (t2_sklad_kochirish) o'zi keladi; qorovul id termaydi. Bu jadvallar FAQAT O'QILADI: ombor kirimi, reys holati va tabel bu yerdan O'ZGARMAYDI.
-- PUL YO'Q: hech bir summa, narx yoki oylik o'qilmaydi va qaytarilmaydi.
-- ALOQASIZ ISH: yozuv vaqti (vaqt) telefondan keladi, server o'z vaqtini (yaratildi) alohida yozadi. Kelajak va 7 kundan eski vaqt rad etiladi.
-- RUXSAT: har RPC a'zolik + capability + obyekt doirasini (_t2_obyekt_doira_ok) o'zi tekshiradi. Faqat service_role chaqiradi.
-- Prodga QO'LLANMAGAN. Additiv; mavjud rollarning ruxsati o'zgarmaydi (boss/admin/superadmin katalogni to'liq oladi, shuning uchun gate.write ham).

begin;

-- ───────────── 1. Capability va rollar (oxirgi tanalar: 20261124000000_t2_uy_sotuv_v1.sql, 20270212004905_t2_rol_moliya_korinish_v1.sql; faqat yangi qatorlar) ─────────────
create or replace function public.t2_permission_catalog_v2()
returns text[] language sql immutable set search_path = public, pg_temp as $$
  select array['company.read','company.profile.update','company.member.manage','control.company.read','control.company.write',
    'project.read','project.write','object.read','object.write','document.read','document.write','financial.read','financial.write',
    'f2.read','f2.import','f2.prepare','f2.approve','f2.cancel','f2.correct','smeta.read','smeta.write','fakt.read','fakt.write','narx.read','narx.write',
    -- ekotizim (E2 §3.1)
    'procurement.read','procurement.write','procurement.approve',
    'supply.offer','supply.fulfil',
    'logistics.read','logistics.dispatch','logistics.trip',
    'warehouse.read','warehouse.write','warehouse.receive',
    'quality.read','quality.inspect','quality.decide',
    'design.read','design.write','design.issue',
    'hr.read','hr.write','hr.pii.read','hr.pii.write','hr.tabel.write',
    'payroll.read','payroll.write',
    'machinery.read','machinery.write','machinery.log',
    'accounting.read','accounting.write','accounting.approve',
    'self.work.read','self.work.write',
    -- uy sotish (20261124000000)
    'sales.read','sales.write','sales.price','sales.payment',
    -- darvoza jurnali (20270220100000)
    'gate.write']::text[];
$$;

create or replace function public.t2_role_permissions_v2(p_rol text)
returns text[] language plpgsql immutable set search_path = public, pg_temp as $$
declare p text[];
begin
  if p_rol in ('boss','admin','superadmin') then return public.t2_permission_catalog_v2(); end if;

  -- Yangi (ekotizim) rollari — ANIQ ro'yxat; eski «document.read → f2/smeta/narx» kengaytmasi ularga QO'LLANMAYDI.
  p := case p_rol
    when 'omborchi'   then array['company.read','object.read','document.read','fakt.read','warehouse.read','warehouse.write','warehouse.receive','procurement.read','logistics.read']
    when 'mexanik'    then array['company.read','object.read','document.read','machinery.read','machinery.write','machinery.log','warehouse.read']
    when 'kadr'       then array['company.read','object.read','document.read','hr.read','hr.write','hr.pii.read','hr.pii.write','hr.tabel.write']
    when 'taminotchi' then array['company.read','object.read','document.read','procurement.read','procurement.write','procurement.approve','supply.offer','supply.fulfil','logistics.read','logistics.dispatch','warehouse.read']
    when 'usta'       then array['company.read','object.read','document.read','fakt.read','self.work.read','self.work.write']
    when 'brigadir'   then array['company.read','object.read','document.read','fakt.read','self.work.read','self.work.write','hr.tabel.write']
    when 'haydovchi'  then array['company.read','self.work.read','self.work.write','logistics.trip','machinery.log']
    when 'inspektor'  then array['company.read','object.read','document.read','quality.read','quality.inspect','quality.decide']
    when 'loyihachi'  then array['company.read','object.read','document.read','document.write','design.read','design.write','design.issue']
    -- Uy sotish menejeri: inventar va bitimlar; narx o'zgartirish (sales.price) va to'lov kiritish (sales.payment) — alohida beriladi.
    when 'sotuvchi'   then array['company.read','project.read','object.read','sales.read','sales.write']
    -- Bo'limlar katalogi rollari (20270208000700, egasi 2026-12-05) — aniq ro'yxat.
    when 'yurist'          then array['company.read','project.read','object.read','document.read','document.write']
    when 'laborant'        then array['company.read','object.read','document.read','document.write','quality.read','quality.inspect']
    when 'dispetcher'      then array['company.read','object.read','document.read','logistics.read','logistics.dispatch','machinery.read','machinery.log']
    when 'sifat'           then array['company.read','object.read','document.read','fakt.read','quality.read','quality.inspect','quality.decide']
    when 'mehnat_muhofaza' then array['company.read','object.read','document.read','document.write','quality.read','quality.inspect']
    when 'tender'          then array['company.read','project.read','document.read','procurement.read','procurement.write','procurement.approve','narx.read','smeta.read']
    when 'ekspert'         then array['company.read','project.read','object.read','document.read','document.write','smeta.read','narx.read']
    -- Darvoza va oddiy ishchi (20270220100000): narx, hujjat, smeta YO'Q.
    when 'qorovul'         then array['company.read','self.work.read','gate.write']
    when 'ishchi'          then array['company.read','self.work.read']
    else null end;
  if p is not null then return p; end if;

  -- Mavjud rollar — o'zgarishsiz (20261110100000 dagi bilan bir xil) ...
  p:=case p_rol
    when 'rahbar' then array['company.read','control.company.read','project.read','object.read','document.read','financial.read']
    when 'bugalter' then array['company.read','financial.read','financial.write','document.read']
    when 'pto' then array['company.read','project.read','project.write','object.read','object.write','document.read','document.write']
    when 'prorab' then array['company.read','project.read','project.write','object.read','object.write','document.read','document.write']
    when 'buyurtmachi' then array['company.read','project.read','object.read','document.read','financial.read']
    when 'pudratchi' then array['company.read','project.read','object.read','document.read']
    when 'kuzatuvchi' then array['company.read','project.read','object.read','document.read'] else array[]::text[] end;
  if 'document.read'=any(p) then p:=p||array['f2.read','smeta.read','fakt.read']; if p_rol <> 'kuzatuvchi' then p:=p||array['narx.read']; end if; end if;
  -- Egasi 2026-10-26: buxgalter F2 ni faqat o'qiydi (import/tayyorlash/tasdiqlash/bekor/tuzatish — yo'q).
  if p_rol in ('pto','prorab') then p:=p||array['f2.import','f2.prepare','f2.approve','f2.cancel','f2.correct']; end if;
  if 'object.write'=any(p) then p:=p||array['smeta.write','fakt.write','narx.write']; end if;

  -- ... + faqat yangi domen capability lari.
  p := p || case p_rol
    when 'rahbar'   then array['procurement.read','logistics.read','warehouse.read','quality.read','design.read','hr.read','payroll.read','machinery.read','sales.read']
    when 'bugalter' then array['accounting.approve','payroll.read','payroll.write','procurement.read','warehouse.read','hr.read','sales.read','sales.payment']
    when 'pto'      then array['procurement.read','procurement.write','warehouse.read','logistics.read','quality.read','design.read','hr.read','machinery.read']
    when 'prorab'   then array['procurement.read','procurement.write','warehouse.read','warehouse.receive','logistics.read','quality.read','design.read','hr.read','hr.tabel.write','machinery.read']
    else array[]::text[] end;
  -- financial.* ↔ accounting.* taxallusi
  if 'financial.read'  = any(p) then p := p || array['accounting.read'];  end if;
  if 'financial.write' = any(p) then p := p || array['accounting.write']; end if;
  return coalesce((select array_agg(distinct x order by x) from unnest(p) x), array[]::text[]);
end $$;

-- ───────────── 2. Taklif, daraja va obyekt doirasi ─────────────
do $do$ declare r text; x text; begin
  foreach r in array array['qorovul','ishchi'] loop
    foreach x in array public.t2_role_permissions_v2(r) loop
      if not (x = any(public.t2_permission_catalog_v2())) then raise exception 'YANGI_ROL_KATALOGDA_YOQ: % → %', r, x; end if;
    end loop;
  end loop;
  if to_regclass('public.t2_ish_joyi_taklif') is not null then
    alter table public.t2_ish_joyi_taklif drop constraint if exists t2_ish_joyi_taklif_rol_check;
    alter table public.t2_ish_joyi_taklif add constraint t2_ish_joyi_taklif_rol_check check (rol = any (array[
      'rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir',
      'haydovchi','inspektor','loyihachi','sotuvchi',
      'yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert','qorovul','ishchi']::text[]));
  end if;
end $do$;

-- Havola orqali taklif: faqat rollar ro'yxati (tana o'zgarmaydi).
do $do$ declare f record; d text; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_ish_joyi_taklif_yarat_v1' loop
    d := pg_get_functiondef(f.oid);
    if position($s$'qorovul'$s$ in d) = 0 then
      if position($s$'tender', 'ekspert')$s$ in d) = 0 then
        raise exception 'T2_ISH_JOYI_TAKLIF_YARAT_KUTILMAGAN_TANA: ''tender'', ''ekspert'') topilmadi';
      end if;
      execute replace(d, $s$'tender', 'ekspert')$s$, $s$'tender', 'ekspert', 'qorovul', 'ishchi')$s$);
    end if;
  end loop;
end $do$;

create or replace function public._t2_kirish_taklif_rol_yaroqli_v1(p_rol text, p_huquq text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select p_rol is not null
    and p_rol in ('rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr',
                  'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
                  'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert', 'qorovul', 'ishchi')
    and coalesce(cardinality(public.t2_role_permissions_v2(p_rol)), 0) > 0
    and (p_huquq = 'boshqaruv' or (p_huquq = 'dala' and p_rol in ('usta', 'brigadir', 'haydovchi', 'qorovul', 'ishchi')));
$f$;

create or replace function public._t2_rol_daraja_v1(p_rol text) returns integer
language sql immutable set search_path = public, pg_temp as $f$
  select case p_rol when 'superadmin' then 100 when 'boss' then 90 when 'admin' then 80 when 'rahbar' then 70
    when 'pto' then 50 when 'prorab' then 50 when 'bugalter' then 50 when 'kadr' then 40 when 'taminotchi' then 40 when 'loyihachi' then 40
    when 'yurist' then 40 when 'tender' then 40 when 'ekspert' then 40
    when 'omborchi' then 30 when 'mexanik' then 30 when 'inspektor' then 30 when 'sotuvchi' then 30 when 'buyurtmachi' then 30 when 'pudratchi' then 30
    when 'laborant' then 30 when 'dispetcher' then 30 when 'sifat' then 30 when 'mehnat_muhofaza' then 30
    when 'brigadir' then 20 when 'usta' then 15 when 'haydovchi' then 15 when 'qorovul' then 15 when 'ishchi' then 12 else 10 end;
$f$;

-- Obyekt doirasi (20261108000000_t2_ekotizim_f1_yadro_v1.sql tanasi): qorovul va ishchi ham aniq biriktirilgan obyektdan boshqasini ko'rmaydi.
create or replace function public._t2_obyekt_doira_ok(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  if p_actor_id is null or p_kompaniya_id is null then return false; end if;
  if public.t2_platforma_superadmin(p_actor_id) then
    return p_obyekt_id is null or exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id);
  end if;
  select a.rol into v_rol from public.t2_azolik a
   where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  if v_rol is null then return false; end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return false;
  end if;
  -- Dala rollari: faqat aniq biriktirilgan obyektlar (default — hech narsa).
  if v_rol in ('usta', 'brigadir', 'haydovchi', 'inspektor', 'qorovul', 'ishchi') then
    return p_obyekt_id is not null and exists (
      select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r
       where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = p_actor_id and r.holat = 'faol');
  end if;
  -- Ofis rollari: agar shu kompaniyada biror faol obyekt ruxsati bo'lsa — faqat o'shalar; bo'lmasa hammasi.
  if p_obyekt_id is null then return true; end if;
  if exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r join public.t2_obyekt o on o.id = r.obyekt_id
              where r.foydalanuvchi_id = p_actor_id and r.holat = 'faol' and o.kompaniya_id = p_kompaniya_id) then
    return exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r
                    where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = p_actor_id and r.holat = 'faol');
  end if;
  return true;
end $$;

-- ───────────── 3. Jadvallar ─────────────
create table if not exists public.t2_dv_ruxsat (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  obyekt_id     bigint not null references public.t2_obyekt(id),
  tur           text   not null check (tur in ('material', 'mehmon', 'mashina')),
  matn          text   not null check (length(btrim(matn)) between 2 and 300),   -- nima chiqadi / kimga keldi / nima keladi
  ism           text   check (ism is null or length(btrim(ism)) between 2 and 120),
  raqam         text   check (raqam is null or length(raqam) between 3 and 15),
  amal_gacha    timestamptz not null,
  operation_id  uuid   not null,
  yaratgan      bigint not null references public.t2_foydalanuvchi(id),
  yaratildi     timestamptz not null default clock_timestamp(),
  bekor         timestamptz,
  bekor_kim     bigint references public.t2_foydalanuvchi(id),
  check ((bekor is null) = (bekor_kim is null)),
  unique (kompaniya_id, operation_id)
);
create index if not exists t2_dv_ruxsat_faol_idx on public.t2_dv_ruxsat (kompaniya_id, obyekt_id, amal_gacha) where bekor is null;

create table if not exists public.t2_dv_yozuv (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  obyekt_id     bigint not null references public.t2_obyekt(id),
  tur           text   not null check (tur in ('mashina_kirdi', 'mashina_chiqdi', 'mehmon_kirdi', 'mehmon_chiqdi', 'ishchi_sanoq',
                                               'material_chiqdi', 'material_toxtatildi', 'aylanma', 'hodisa', 'tuzatish')),
  vaqt          timestamptz not null,                              -- voqea vaqti (telefon)
  yaratildi     timestamptz not null default clock_timestamp(),    -- serverga kelgan vaqt
  raqam         text   check (raqam is null or length(raqam) between 3 and 15),
  ism           text   check (ism is null or length(btrim(ism)) between 2 and 120),
  soni          integer check (soni is null or soni between 0 and 5000),
  matn          text   check (matn is null or length(btrim(matn)) between 2 and 500),
  manba_tur     text   check (manba_tur in ('yuk', 'buyurtma', 'kochirish', 'ruxsat')),
  manba_id      bigint,
  bog_id        bigint references public.t2_dv_yozuv(id),          -- chiqdi → kirdi; tuzatish → xato yozuv
  foto_r2       text   check (foto_r2 is null or foto_r2 ~ '^dv/u[0-9]+/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  foto_sha256   text   check (foto_sha256 is null or foto_sha256 ~ '^[0-9a-f]{64}$'),
  operation_id  uuid   not null,
  yaratgan      bigint not null references public.t2_foydalanuvchi(id),
  unique (kompaniya_id, operation_id),
  check ((manba_tur is null) = (manba_id is null)),
  check ((foto_r2 is null) = (foto_sha256 is null)),
  check (tur <> 'material_chiqdi' or manba_id is not null),
  check (tur <> 'ishchi_sanoq' or soni is not null),
  check (tur not in ('mashina_chiqdi', 'mehmon_chiqdi', 'tuzatish') or bog_id is not null),
  check (tur not in ('hodisa', 'material_toxtatildi', 'tuzatish') or matn is not null)
);
create index if not exists t2_dv_yozuv_obyekt_idx on public.t2_dv_yozuv (kompaniya_id, obyekt_id, vaqt desc);
create index if not exists t2_dv_yozuv_bog_idx on public.t2_dv_yozuv (bog_id) where bog_id is not null;
create index if not exists t2_dv_yozuv_manba_idx on public.t2_dv_yozuv (manba_tur, manba_id) where manba_id is not null;

create or replace function public._t2_dv_qotir() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_table_name = 't2_dv_ruxsat' and tg_op = 'UPDATE' and to_jsonb(old)->>'bekor' is null and to_jsonb(new)->>'bekor' is not null
     and (to_jsonb(new) - array['bekor', 'bekor_kim']) = (to_jsonb(old) - array['bekor', 'bekor_kim']) then
    return new;
  end if;
  raise exception 'DARVOZA_YOZUVI_OZGARMAYDI' using errcode = '55000';
end $$;
drop trigger if exists t2_dv_yozuv_qotir on public.t2_dv_yozuv;
create trigger t2_dv_yozuv_qotir before update or delete on public.t2_dv_yozuv for each row execute function public._t2_dv_qotir();
drop trigger if exists t2_dv_ruxsat_qotir on public.t2_dv_ruxsat;
create trigger t2_dv_ruxsat_qotir before update or delete on public.t2_dv_ruxsat for each row execute function public._t2_dv_qotir();

do $$ declare t text; begin
  foreach t in array array['t2_dv_ruxsat', 't2_dv_yozuv'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;

-- ───────────── 4. Yordamchilar ─────────────
-- Kim nima qila oladi. yoz: jurnalga yozadi; ruxsat: propusk beradi; biriktir: qorovulni obyektga qo'yadi; kor: jurnalni ko'radi.
create or replace function public._t2_dv_huquq_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_yoz boolean; v_ruxsat boolean; v_bir boolean; v_kor boolean;
begin
  v_yoz := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'gate.write'), false);
  v_bir := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'control.company.write'), false)
        or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'object.write'), false);
  v_ruxsat := v_bir
        or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write'), false)
        or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'logistics.dispatch'), false);
  v_kor := v_yoz or v_ruxsat
        or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'control.company.read'), false)
        or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.inspect'), false);
  return jsonb_build_object('yoz', v_yoz, 'ruxsat', v_ruxsat, 'biriktir', v_bir, 'kor', v_kor);
end $$;

-- Mashina raqami: bo'shliq va chiziqcha tashlanadi, katta harf (01 A 123 BC = 01A123BC).
create or replace function public._t2_dv_raqam_v1(p text) returns text language sql immutable set search_path = public, pg_temp as $$
  select nullif(upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ]', '', 'g')), '') $$;

-- Ochiq qolgan kirish (chiqmagan va tuzatilmagan).
create or replace function public._t2_dv_tuzatilgan_v1(p_id bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_dv_yozuv t where t.bog_id = p_id and t.tur = 'tuzatish') $$;

-- Shu manba bo'yicha haqiqiy (tuzatilmagan) kirish/chiqish soni.
create or replace function public._t2_dv_manba_soni_v1(p_tur text, p_id bigint, p_yozuv_turlari text[]) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.t2_dv_yozuv y
   where y.manba_tur = p_tur and y.manba_id = p_id and y.tur = any (p_yozuv_turlari) and not public._t2_dv_tuzatilgan_v1(y.id) $$;

-- Obyekt darvozasiga KELADIGAN narsalar: reys, buyurtma, ko'chirish, oldindan aytilgan mashina/mehmon. Jadvali yo'q modul jimgina tashlanadi.
create or replace function public._t2_dv_kutilayotgan_v1(p_kompaniya_id bigint, p_obyekt_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb := '[]'::jsonb; q jsonb;
begin
  if to_regclass('public.t2_yb_yuk') is not null and to_regclass('public.t2_yb_bron') is not null and to_regclass('public.t2_yb_mashina') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('manba_tur', 'yuk', 'manba_id', y.id, 'tur', 'mashina', 'nom', y.nom, 'qayerdan', y.a_nom,
             'raqam', public._t2_dv_raqam_v1(m.davlat_raqami), 'yolda', b.holat = 'yolda',
             'sana', coalesce(y.sana_gacha, y.sana_dan), 'keldi_soni', public._t2_dv_manba_soni_v1('yuk', y.id, array['mashina_kirdi']))
             order by (b.holat = 'yolda') desc, y.id), '[]'::jsonb) into q
      from public.t2_yb_yuk y join public.t2_yb_bron b on b.yuk_id = y.id and b.holat in ('bron', 'yolda', 'yetkazildi')
      left join public.t2_yb_mashina m on m.id = b.mashina_id
     where y.kompaniya_id = p_kompaniya_id and y.b_obyekt_id = p_obyekt_id and y.holat in ('bron', 'yolda', 'yetkazildi')
       and public._t2_dv_manba_soni_v1('yuk', y.id, array['mashina_kirdi']) = 0;
    v := v || q;
  end if;
  if to_regclass('public.t2_buyurtma') is not null and to_regclass('public.t2_buyurtma_qator') is not null then
    -- Bitta buyurtma bir necha mashinada kelishi mumkin: holati yopilguncha ro'yxatda qoladi, nechta kelgani aytiladi.
    select coalesce(jsonb_agg(z.o order by z.id desc), '[]'::jsonb) into q from (
      select b.id, jsonb_build_object('manba_tur', 'buyurtma', 'manba_id', b.id, 'tur', 'mashina',
               'nom', coalesce((select string_agg(r.nom, ', ' order by r.qator_no) from (select nom, qator_no from public.t2_buyurtma_qator where buyurtma_id = b.id order by qator_no limit 3) r), b.tur),
               'qayerdan', (select k.nom from public.t2_kompaniya k where k.id = b.ijrochi_kompaniya_id), 'raqam', null, 'yolda', b.bosqich = 'yolda', 'sana', null,
               'keldi_soni', public._t2_dv_manba_soni_v1('buyurtma', b.id, array['mashina_kirdi'])) o
        from public.t2_buyurtma b
       where b.kompaniya_id = p_kompaniya_id and b.obyekt_id = p_obyekt_id and b.holat in ('qabul_qilindi', 'bajarilmoqda', 'tayyor', 'topshirildi')
       order by b.id desc limit 30) z;
    v := v || q;
  end if;
  if to_regclass('public.t2_sklad_kochirish') is not null and to_regclass('public.t2_sklad_kochirish_harakat') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('manba_tur', 'kochirish', 'manba_id', k.id, 'tur', 'mashina',
             'nom', coalesce((select string_agg(h.nomi, ', ' order by h.qator_no) from (select nomi, qator_no from public.t2_sklad_kochirish_harakat where kochirish_id = k.id and tomon = 'kirim' order by qator_no limit 3) h), ''),
             'qayerdan', (select o.nom from public.t2_obyekt o where o.id = k.beruvchi_obyekt_id), 'raqam', null, 'yolda', false, 'sana', k.sana, 'keldi_soni', 0) order by k.id desc), '[]'::jsonb) into q
      from public.t2_sklad_kochirish k
     where k.kompaniya_id = p_kompaniya_id and k.qabul_obyekt_id = p_obyekt_id and k.holat = 'yozildi' and k.sana >= current_date - 14
       and public._t2_dv_manba_soni_v1('kochirish', k.id, array['mashina_kirdi']) = 0;
    v := v || q;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('manba_tur', 'ruxsat', 'manba_id', r.id, 'tur', r.tur, 'nom', r.matn, 'qayerdan', r.ism, 'raqam', r.raqam,
           'yolda', false, 'sana', (r.amal_gacha at time zone 'Asia/Tashkent')::date, 'keldi_soni', 0) order by r.amal_gacha, r.id), '[]'::jsonb) into q
    from public.t2_dv_ruxsat r
   where r.kompaniya_id = p_kompaniya_id and r.obyekt_id = p_obyekt_id and r.tur in ('mashina', 'mehmon') and r.bekor is null and r.amal_gacha > now()
     and public._t2_dv_manba_soni_v1('ruxsat', r.id, array['mashina_kirdi', 'mehmon_kirdi']) = 0;
  return v || q;
end $$;

-- Obyektdan CHIQISHGA ruxsat berilgan material: propusk yoki obyektlararo ko'chirish hujjati (bir hujjat bir marta).
create or replace function public._t2_dv_chiqish_hujjat_v1(p_kompaniya_id bigint, p_obyekt_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; q jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('manba_tur', 'ruxsat', 'manba_id', r.id, 'nom', r.matn, 'kim', r.ism, 'raqam', r.raqam, 'amal_gacha', r.amal_gacha,
           'bergan', (select f.ism from public.t2_foydalanuvchi f where f.id = r.yaratgan)) order by r.amal_gacha, r.id), '[]'::jsonb) into v
    from public.t2_dv_ruxsat r
   where r.kompaniya_id = p_kompaniya_id and r.obyekt_id = p_obyekt_id and r.tur = 'material' and r.bekor is null and r.amal_gacha > now()
     and public._t2_dv_manba_soni_v1('ruxsat', r.id, array['material_chiqdi']) = 0;
  if to_regclass('public.t2_sklad_kochirish') is not null and to_regclass('public.t2_sklad_kochirish_harakat') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('manba_tur', 'kochirish', 'manba_id', k.id,
             'nom', coalesce((select string_agg(h.nomi || ' ' || trim_scale(h.miqdor)::text || coalesce(' ' || h.birligi, ''), ', ' order by h.qator_no) from (select nomi, miqdor, birligi, qator_no from public.t2_sklad_kochirish_harakat where kochirish_id = k.id and tomon = 'chiqim' order by qator_no limit 3) h), ''),
             'kim', (select o.nom from public.t2_obyekt o where o.id = k.qabul_obyekt_id), 'raqam', null, 'amal_gacha', null, 'bergan', null) order by k.id desc), '[]'::jsonb) into q
      from public.t2_sklad_kochirish k
     where k.kompaniya_id = p_kompaniya_id and k.beruvchi_obyekt_id = p_obyekt_id and k.holat = 'yozildi' and k.sana >= current_date - 14
       and public._t2_dv_manba_soni_v1('kochirish', k.id, array['material_chiqdi']) = 0;
    v := v || q;
  end if;
  return v;
end $$;

-- Tabel bo'yicha shu kuni obyektda nechta odam: obyekt davomati, u bo'lmasa oylik tabel. Hech biri yuritilmagan bo'lsa NULL (noma'lum, 0 emas).
create or replace function public._t2_dv_tabel_soni_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_kun date) returns integer
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_n integer; v_bor boolean := false;
begin
  if to_regclass('public.t2_maydon_davomat') is not null then
    select count(*) > 0, count(*) filter (where soat > 0) into v_bor, v_n from public.t2_maydon_davomat
     where kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and sana = p_kun;
    if v_bor then return v_n; end if;
  end if;
  if to_regclass('public.t2_hr_tabel') is not null then
    select count(*) > 0, count(*) filter (where t.kunlar->>(extract(day from p_kun)::int::text) = 'K') into v_bor, v_n
      from public.t2_hr_tabel t join public.t2_kadr_bog g on g.kadr_id = t.kadr_id and g.obyekt_id = p_obyekt_id and g.holat = 'faol'
     where t.kompaniya_id = p_kompaniya_id and t.oy = date_trunc('month', p_kun)::date and t.kunlar ? (extract(day from p_kun)::int::text);
    if v_bor then return v_n; end if;
  end if;
  return null;
end $$;

-- ───────────── 5. O'qish: obyektlar ro'yxati yoki bitta obyekt darvozasi ─────────────
create or replace function public.t2_dv_holat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare h jsonb; v_ob bigint; v_kun date; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_obl jsonb; v_dan timestamptz; v_gacha timestamptz; r jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  h := public._t2_dv_huquq_v1(p_kompaniya_id, p_actor_id);
  if not (h->>'kor')::boolean then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_ob := case when p_data->>'obyekt_id' ~ '^[0-9]{1,18}$' then (p_data->>'obyekt_id')::bigint end;
  v_kun := case when p_data->>'kun' ~ '^\d{4}-\d{2}-\d{2}$' then (p_data->>'kun')::date else v_bugun end;
  if v_ob is not null and not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob), false) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA');
  end if;

  if v_ob is null then
    -- Rahbar/logist ko'rinishi: har obyekt darvozasining bitta qatorli holati.
    select coalesce(jsonb_agg(x.o order by x.xavf desc, x.nom), '[]'::jsonb) into v_obl from (
      select o.nom,
             (select count(*) from public.t2_dv_yozuv y where y.obyekt_id = o.id and y.tur in ('hodisa', 'material_toxtatildi') and y.vaqt >= now() - interval '24 hours'
                and not public._t2_dv_tuzatilgan_v1(y.id)) xavf,
             jsonb_build_object('id', o.id, 'nom', o.nom, 'loyiha', l.nom,
               'xavf', (select count(*) from public.t2_dv_yozuv y where y.obyekt_id = o.id and y.tur in ('hodisa', 'material_toxtatildi') and y.vaqt >= now() - interval '24 hours'
                          and not public._t2_dv_tuzatilgan_v1(y.id)),
               'ichkarida', (select count(*) from public.t2_dv_yozuv y where y.obyekt_id = o.id and y.tur in ('mashina_kirdi', 'mehmon_kirdi') and not public._t2_dv_tuzatilgan_v1(y.id)
                          and not exists (select 1 from public.t2_dv_yozuv c where c.bog_id = y.id and c.tur in ('mashina_chiqdi', 'mehmon_chiqdi') and not public._t2_dv_tuzatilgan_v1(c.id))),
               'oxirgi', (select max(y.vaqt) from public.t2_dv_yozuv y where y.obyekt_id = o.id),
               'qorovul_soni', (select count(*) from public.t2_obyekt_foydalanuvchi_ruxsat g join public.t2_azolik a on a.foydalanuvchi_id = g.foydalanuvchi_id and a.kompaniya_id = p_kompaniya_id
                          and a.holat = 'faol' and a.rol = 'qorovul' where g.obyekt_id = o.id and g.holat = 'faol')) o
        from public.t2_obyekt o left join public.t2_loyiha l on l.id = o.loyiha_id
       where o.kompaniya_id = p_kompaniya_id and coalesce(o.holat, 'faol') not in ('arxiv', 'ochirilgan', 'arxivlangan')
         and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)
       limit 300) x;
    if jsonb_array_length(v_obl) <> 1 then return jsonb_build_object('ok', true, 'huquq', h, 'obyektlar', v_obl); end if;
    v_ob := (v_obl->0->>'id')::bigint;
  end if;

  v_dan := v_kun::timestamp at time zone 'Asia/Tashkent'; v_gacha := (v_kun + 1)::timestamp at time zone 'Asia/Tashkent';
  select jsonb_build_object('ok', true, 'huquq', h, 'kun', v_kun, 'bugun', v_bugun,
    'obyekt', jsonb_build_object('id', o.id, 'nom', o.nom, 'loyiha', l.nom,
      'shartnoma', (select coalesce(s.raqam, s.nom) from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id where b.obyekt_id = o.id and b.holat = 'faol' order by b.id limit 1)))
    into r from public.t2_obyekt o left join public.t2_loyiha l on l.id = o.loyiha_id where o.id = v_ob;
  return r || jsonb_build_object(
    'kutilayotgan', public._t2_dv_kutilayotgan_v1(p_kompaniya_id, v_ob),
    'chiqish', public._t2_dv_chiqish_hujjat_v1(p_kompaniya_id, v_ob),
    'ichkarida', (select coalesce(jsonb_agg(jsonb_build_object('operation_id', y.operation_id, 'tur', y.tur, 'raqam', y.raqam, 'ism', y.ism, 'matn', y.matn, 'vaqt', y.vaqt) order by y.vaqt desc), '[]'::jsonb)
        from public.t2_dv_yozuv y where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = v_ob and y.tur in ('mashina_kirdi', 'mehmon_kirdi') and not public._t2_dv_tuzatilgan_v1(y.id)
         and not exists (select 1 from public.t2_dv_yozuv c where c.bog_id = y.id and c.tur in ('mashina_chiqdi', 'mehmon_chiqdi') and not public._t2_dv_tuzatilgan_v1(c.id))),
    'sanoq', jsonb_build_object('tabel', public._t2_dv_tabel_soni_v1(p_kompaniya_id, v_ob, v_kun),
        'soni', (select y.soni from public.t2_dv_yozuv y where y.obyekt_id = v_ob and y.tur = 'ishchi_sanoq' and y.vaqt >= v_dan and y.vaqt < v_gacha and not public._t2_dv_tuzatilgan_v1(y.id) order by y.vaqt desc, y.id desc limit 1),
        'vaqt', (select y.vaqt from public.t2_dv_yozuv y where y.obyekt_id = v_ob and y.tur = 'ishchi_sanoq' and y.vaqt >= v_dan and y.vaqt < v_gacha and not public._t2_dv_tuzatilgan_v1(y.id) order by y.vaqt desc, y.id desc limit 1)),
    -- Tungi aylanish: kechagi 20:00 dan beri belgilangan vaqtlar.
    'aylanmalar', (select coalesce(jsonb_agg(y.vaqt order by y.vaqt), '[]'::jsonb) from public.t2_dv_yozuv y
        where y.obyekt_id = v_ob and y.tur = 'aylanma' and y.vaqt >= v_dan - interval '4 hours' and y.vaqt < v_gacha + interval '6 hours' and not public._t2_dv_tuzatilgan_v1(y.id)),
    'yozuvlar', (select coalesce(jsonb_agg(z.o order by z.vaqt desc, z.id desc), '[]'::jsonb) from (
        select y.vaqt, y.id, jsonb_build_object('id', y.id, 'operation_id', y.operation_id, 'tur', y.tur, 'vaqt', y.vaqt, 'yaratildi', y.yaratildi, 'raqam', y.raqam, 'ism', y.ism, 'soni', y.soni,
                 'matn', y.matn, 'manba_tur', y.manba_tur, 'foto', y.foto_r2 is not null, 'kim', f.ism, 'meniki', y.yaratgan = p_actor_id,
                 'bog_operation_id', b.operation_id, 'tuzatildi', (select t.matn from public.t2_dv_yozuv t where t.bog_id = y.id and t.tur = 'tuzatish' order by t.id desc limit 1)) o
          from public.t2_dv_yozuv y left join public.t2_foydalanuvchi f on f.id = y.yaratgan left join public.t2_dv_yozuv b on b.id = y.bog_id
         where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = v_ob and y.vaqt >= v_dan and y.vaqt < v_gacha
         order by y.vaqt desc, y.id desc limit 300) z),
    'qorovullar', case when (h->>'biriktir')::boolean then (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'ism', f.ism,
          'bor', exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat g where g.obyekt_id = v_ob and g.foydalanuvchi_id = f.id and g.holat = 'faol')) order by f.ism, f.id), '[]'::jsonb)
        from public.t2_azolik a join public.t2_foydalanuvchi f on f.id = a.foydalanuvchi_id where a.kompaniya_id = p_kompaniya_id and a.rol = 'qorovul' and a.holat = 'faol') end);
end $$;

-- ───────────── 6. Yozish: jurnal ─────────────
create or replace function public.t2_dv_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare h jsonb; v_ob bigint; v_tur text; v_vaqt timestamptz; v_id bigint; v_raqam text; v_ism text; v_matn text; v_soni integer; v_mt text; v_mi bigint;
        v_bog public.t2_dv_yozuv; v_bop uuid; v_foto text; v_sha text; v_old public.t2_dv_yozuv; v_r public.t2_dv_ruxsat; v_ok boolean; v_ishchi boolean := false; v_nom text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_ob := case when p_data->>'obyekt_id' ~ '^[0-9]{1,18}$' then (p_data->>'obyekt_id')::bigint end;
  v_tur := p_data->>'tur';
  if v_ob is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  select nom into v_nom from public.t2_obyekt where id = v_ob and kompaniya_id = p_kompaniya_id;
  if v_nom is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  h := public._t2_dv_huquq_v1(p_kompaniya_id, p_actor_id);
  if not (h->>'yoz')::boolean then
    -- Oddiy ishchi (yoki usta/haydovchi) faqat xavf haqida xabar bera oladi va faqat o'zi ishlayotgan obyekt bo'yicha.
    v_ishchi := v_tur = 'hodisa' and coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'self.work.read'), false)
      and exists (select 1 from public.t2_kadr_mustaqil k join public.t2_kadr_bog g on g.kadr_id = k.id and g.obyekt_id = v_ob and g.holat = 'faol'
                   where k.kompaniya_id = p_kompaniya_id and k.foydalanuvchi_id = p_actor_id);
    if not v_ishchi then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  elsif not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob), false) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_dv:' || v_ob, 0));
  select * into v_old from public.t2_dv_yozuv where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if v_old.yaratgan <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'id', v_old.id, 'takror', true);
  end if;

  if v_tur is null or v_tur not in ('mashina_kirdi', 'mashina_chiqdi', 'mehmon_kirdi', 'mehmon_chiqdi', 'ishchi_sanoq', 'material_chiqdi', 'material_toxtatildi', 'aylanma', 'hodisa', 'tuzatish') then
    return jsonb_build_object('ok', false, 'code', 'TUR_INVALID');
  end if;
  begin v_vaqt := coalesce(nullif(p_data->>'vaqt', '')::timestamptz, clock_timestamp()); exception when others then return jsonb_build_object('ok', false, 'code', 'VAQT_INVALID'); end;
  if v_vaqt > clock_timestamp() + interval '10 minutes' then return jsonb_build_object('ok', false, 'code', 'VAQT_KELAJAK'); end if;
  if v_vaqt < clock_timestamp() - interval '7 days' then return jsonb_build_object('ok', false, 'code', 'VAQT_ESKI'); end if;
  v_vaqt := least(v_vaqt, clock_timestamp());

  v_raqam := public._t2_dv_raqam_v1(p_data->>'raqam');
  if v_raqam is not null and length(v_raqam) not between 3 and 15 then return jsonb_build_object('ok', false, 'code', 'RAQAM_INVALID'); end if;
  v_ism := nullif(left(btrim(coalesce(p_data->>'ism', '')), 120), ''); if length(v_ism) < 2 then v_ism := null; end if;
  v_matn := nullif(left(btrim(coalesce(p_data->>'matn', '')), 500), ''); if length(v_matn) < 2 then v_matn := null; end if;
  v_soni := case when p_data->>'soni' ~ '^[0-9]{1,4}$' then (p_data->>'soni')::int end;
  v_mt := nullif(p_data->>'manba_tur', ''); v_mi := case when p_data->>'manba_id' ~ '^[0-9]{1,18}$' then (p_data->>'manba_id')::bigint end;
  if (v_mt is null) <> (v_mi is null) then return jsonb_build_object('ok', false, 'code', 'MANBA_INVALID'); end if;
  v_foto := nullif(p_data->>'foto_r2', ''); v_sha := nullif(p_data->>'foto_sha256', '');
  if v_foto is not null and (v_sha is null or v_foto !~ ('^dv/u' || p_actor_id || '/[0-9a-f-]{36}\.(jpg|png|webp)$') or v_sha !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('ok', false, 'code', 'FOTO_INVALID');
  end if;
  if v_foto is null then v_sha := null; end if;

  -- Bog'langan yozuv operation_id orqali: aloqa yo'q paytda ham ishlaydi (telefon hali server id sini bilmaydi).
  if v_tur in ('mashina_chiqdi', 'mehmon_chiqdi', 'tuzatish') then
    begin v_bop := (p_data->>'bog_operation_id')::uuid; exception when others then v_bop := null; end;
    select * into v_bog from public.t2_dv_yozuv where kompaniya_id = p_kompaniya_id and obyekt_id = v_ob and operation_id = v_bop;
    if not found then return jsonb_build_object('ok', false, 'code', 'BOG_TOPILMADI'); end if;
    if public._t2_dv_tuzatilgan_v1(v_bog.id) then return jsonb_build_object('ok', false, 'code', 'YOZUV_TUZATILGAN'); end if;
    if v_tur = 'tuzatish' then
      if v_bog.tur = 'tuzatish' then return jsonb_build_object('ok', false, 'code', 'BOG_INVALID'); end if;
      if v_matn is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    else
      if (v_tur = 'mashina_chiqdi' and v_bog.tur <> 'mashina_kirdi') or (v_tur = 'mehmon_chiqdi' and v_bog.tur <> 'mehmon_kirdi') then return jsonb_build_object('ok', false, 'code', 'BOG_INVALID'); end if;
      if exists (select 1 from public.t2_dv_yozuv c where c.bog_id = v_bog.id and c.tur = v_tur and not public._t2_dv_tuzatilgan_v1(c.id)) then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_CHIQQAN'); end if;
      v_raqam := v_bog.raqam; v_ism := v_bog.ism;
    end if;
  end if;

  if v_tur = 'mashina_kirdi' and v_raqam is null and v_foto is null and v_mi is null then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK'); end if;
  if v_tur = 'mehmon_kirdi' and v_ism is null and v_mi is null then return jsonb_build_object('ok', false, 'code', 'ISM_KERAK'); end if;
  if v_tur = 'ishchi_sanoq' and v_soni is null then return jsonb_build_object('ok', false, 'code', 'SONI_KERAK'); end if;
  if v_tur in ('hodisa', 'material_toxtatildi') and v_matn is null then return jsonb_build_object('ok', false, 'code', 'MATN_KERAK'); end if;
  if v_tur = 'material_chiqdi' and v_mi is null then return jsonb_build_object('ok', false, 'code', 'PROPUSK_KERAK'); end if;

  if v_mi is not null then
    if v_tur not in ('mashina_kirdi', 'mehmon_kirdi', 'material_chiqdi') then return jsonb_build_object('ok', false, 'code', 'MANBA_INVALID'); end if;
    if v_mt = 'ruxsat' then
      select * into v_r from public.t2_dv_ruxsat where id = v_mi and kompaniya_id = p_kompaniya_id and obyekt_id = v_ob;
      if not found or v_r.tur <> (case v_tur when 'material_chiqdi' then 'material' when 'mehmon_kirdi' then 'mehmon' else 'mashina' end) then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
      -- Kech yuborilgan yozuv voqea paytidagi holat bilan tekshiriladi.
      if v_r.bekor is not null and v_r.bekor <= v_vaqt then return jsonb_build_object('ok', false, 'code', 'PROPUSK_BEKOR'); end if;
      if v_r.amal_gacha < v_vaqt then return jsonb_build_object('ok', false, 'code', 'PROPUSK_MUDDATI'); end if;
      if public._t2_dv_manba_soni_v1('ruxsat', v_mi, array[v_tur]) > 0 then return jsonb_build_object('ok', false, 'code', 'PROPUSK_ISHLATILGAN'); end if;
      v_raqam := coalesce(v_raqam, v_r.raqam); v_ism := coalesce(v_ism, v_r.ism); v_matn := coalesce(v_matn, v_r.matn);
    elsif v_mt = 'kochirish' and v_tur in ('mashina_kirdi', 'material_chiqdi') and to_regclass('public.t2_sklad_kochirish') is not null then
      select exists (select 1 from public.t2_sklad_kochirish k where k.id = v_mi and k.kompaniya_id = p_kompaniya_id and k.holat = 'yozildi'
        and v_ob = case when v_tur = 'material_chiqdi' then k.beruvchi_obyekt_id else k.qabul_obyekt_id end) into v_ok;
      if not v_ok then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
      if public._t2_dv_manba_soni_v1('kochirish', v_mi, array[v_tur]) > 0 then return jsonb_build_object('ok', false, 'code', 'PROPUSK_ISHLATILGAN'); end if;
    elsif v_mt = 'yuk' and v_tur = 'mashina_kirdi' and to_regclass('public.t2_yb_yuk') is not null then
      select exists (select 1 from public.t2_yb_yuk y where y.id = v_mi and y.kompaniya_id = p_kompaniya_id and y.b_obyekt_id = v_ob) into v_ok;
      if not v_ok then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
      if public._t2_dv_manba_soni_v1('yuk', v_mi, array['mashina_kirdi']) > 0 then return jsonb_build_object('ok', false, 'code', 'MANBA_KELGAN'); end if;
      v_raqam := coalesce(v_raqam, (select public._t2_dv_raqam_v1(m.davlat_raqami) from public.t2_yb_bron b join public.t2_yb_mashina m on m.id = b.mashina_id where b.yuk_id = v_mi and b.holat <> 'bekor' order by b.id desc limit 1));
      v_matn := coalesce(v_matn, (select y.nom from public.t2_yb_yuk y where y.id = v_mi));
    elsif v_mt = 'buyurtma' and v_tur = 'mashina_kirdi' and to_regclass('public.t2_buyurtma') is not null then
      select exists (select 1 from public.t2_buyurtma b where b.id = v_mi and b.kompaniya_id = p_kompaniya_id and b.obyekt_id = v_ob) into v_ok;
      if not v_ok then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
    else
      return jsonb_build_object('ok', false, 'code', 'MANBA_INVALID');
    end if;
  end if;

  insert into public.t2_dv_yozuv (kompaniya_id, obyekt_id, tur, vaqt, raqam, ism, soni, matn, manba_tur, manba_id, bog_id, foto_r2, foto_sha256, operation_id, yaratgan)
  values (p_kompaniya_id, v_ob, v_tur, v_vaqt, v_raqam, v_ism, case when v_tur = 'ishchi_sanoq' then v_soni end, v_matn, v_mt, v_mi, v_bog.id, v_foto, v_sha, p_operation_id, p_actor_id)
  returning id into v_id;

  -- Xabar: xavf va to'xtatilgan material - rahbariyat, prorab, omborchi; kutilgan yuk keldi - omborchi va logist.
  if v_tur in ('hodisa', 'material_toxtatildi') or (v_tur = 'mashina_kirdi' and v_mi is not null) then
    perform public.t2_outbox_yoz(p_kompaniya_id, 'darvoza.' || case v_tur when 'mashina_kirdi' then 'yuk_keldi' else v_tur end, 't2_dv_yozuv', v_id,
      jsonb_strip_nulls(jsonb_build_object('obyekt_id', v_ob, 'obyekt', v_nom, 'matn', v_matn, 'raqam', v_raqam, 'vaqt', v_vaqt)),
      p_actor_id, p_operation_id, v_ob, null, case when v_tur = 'mashina_kirdi' then '{}'::bigint[] else array[p_kompaniya_id] end,
      case when v_tur = 'mashina_kirdi' then coalesce((select array_agg(a.foydalanuvchi_id) from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.rol in ('omborchi', 'prorab', 'dispetcher', 'taminotchi')
        and public._t2_obyekt_doira_ok(a.foydalanuvchi_id, p_kompaniya_id, v_ob)), '{}'::bigint[]) else '{}'::bigint[] end);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────────── 7. Propusk berish / bekor qilish ─────────────
create or replace function public.t2_dv_ruxsat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare h jsonb; v_ob bigint; v_id bigint; v_r public.t2_dv_ruxsat; v_matn text; v_ism text; v_raqam text; v_gacha timestamptz; v_kun date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  h := public._t2_dv_huquq_v1(p_kompaniya_id, p_actor_id);
  if not (h->>'ruxsat')::boolean then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_data->>'bekor_id' ~ '^[0-9]{1,18}$' then
    select * into v_r from public.t2_dv_ruxsat where id = (p_data->>'bekor_id')::bigint and kompaniya_id = p_kompaniya_id for update;
    if not found or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_r.obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
    if v_r.bekor is not null then return jsonb_build_object('ok', true, 'id', v_r.id, 'takror', true); end if;
    if public._t2_dv_manba_soni_v1('ruxsat', v_r.id, array['material_chiqdi', 'mehmon_kirdi', 'mashina_kirdi']) > 0 then return jsonb_build_object('ok', false, 'code', 'PROPUSK_ISHLATILGAN'); end if;
    update public.t2_dv_ruxsat set bekor = clock_timestamp(), bekor_kim = p_actor_id where id = v_r.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'propusk_bekor', 'darvoza', v_r.obyekt_id, 'propusk #' || v_r.id, 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'id', v_r.id);
  end if;
  v_ob := case when p_data->>'obyekt_id' ~ '^[0-9]{1,18}$' then (p_data->>'obyekt_id')::bigint end;
  if v_ob is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  select * into v_r from public.t2_dv_ruxsat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return case when v_r.yaratgan = p_actor_id then jsonb_build_object('ok', true, 'id', v_r.id, 'takror', true) else jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT') end; end if;
  if coalesce(p_data->>'tur', '') not in ('material', 'mehmon', 'mashina') then return jsonb_build_object('ok', false, 'code', 'TUR_INVALID'); end if;
  v_matn := left(btrim(coalesce(p_data->>'matn', '')), 300); v_ism := nullif(left(btrim(coalesce(p_data->>'ism', '')), 120), '');
  v_raqam := public._t2_dv_raqam_v1(p_data->>'raqam');
  if length(v_matn) < 2 then return jsonb_build_object('ok', false, 'code', 'MATN_KERAK'); end if;
  if v_raqam is not null and length(v_raqam) not between 3 and 15 then return jsonb_build_object('ok', false, 'code', 'RAQAM_INVALID'); end if;
  if length(v_ism) < 2 then v_ism := null; end if;
  -- Muddat kun bo'yicha: o'sha kunning oxirigacha (Toshkent). Aytilmasa — bugun.
  v_kun := case when p_data->>'kun' ~ '^\d{4}-\d{2}-\d{2}$' then (p_data->>'kun')::date else (now() at time zone 'Asia/Tashkent')::date end;
  v_gacha := (v_kun + 1)::timestamp at time zone 'Asia/Tashkent';
  if v_gacha <= now() or v_kun > (now() at time zone 'Asia/Tashkent')::date + 31 then return jsonb_build_object('ok', false, 'code', 'KUN_INVALID'); end if;
  insert into public.t2_dv_ruxsat (kompaniya_id, obyekt_id, tur, matn, ism, raqam, amal_gacha, operation_id, yaratgan)
  values (p_kompaniya_id, v_ob, p_data->>'tur', v_matn, v_ism, v_raqam, v_gacha, p_operation_id, p_actor_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'propusk_berildi', 'darvoza', v_ob, (p_data->>'tur') || ' #' || v_id, 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────────── 8. Qorovulni obyektga qo'yish (biriktirish oynasi avval yo'q edi) ─────────────
-- LOYIHA domeni egaligi: t2_obyekt_foydalanuvchi_ruxsat ga yozadigan NOMLI ichki funksiya. Ruxsatni CHAQIRUVCHI tekshiradi (bu yerda capability yo'q),
-- shuning uchun hech kimga EXECUTE berilmaydi (service_role ga ham): faqat security definer funksiyalar ichidan. Tenant va faol a'zolik shu yerda ham tekshiriladi.
create or replace function public._t2_obyekt_xodim_biriktir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_foydalanuvchi_id bigint, p_bor boolean, p_operation_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then raise exception 'OBYEKT_BEGONA' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_azolik where kompaniya_id = p_kompaniya_id and foydalanuvchi_id = p_foydalanuvchi_id and holat = 'faol') then raise exception 'AZO_EMAS' using errcode = '42501'; end if;
  if p_bor then
    insert into public.t2_obyekt_foydalanuvchi_ruxsat (obyekt_id, foydalanuvchi_id, ruxsat, holat, berilgan_by, operation_id)
    values (p_obyekt_id, p_foydalanuvchi_id, 'write', 'faol', p_actor_id, p_operation_id)
    on conflict (obyekt_id, foydalanuvchi_id) do update set holat = 'faol', berilgan_by = excluded.berilgan_by, operation_id = excluded.operation_id,
      versiya = t2_obyekt_foydalanuvchi_ruxsat.versiya + 1, yangilandi = now() where t2_obyekt_foydalanuvchi_ruxsat.holat <> 'faol';
  else
    update public.t2_obyekt_foydalanuvchi_ruxsat set holat = 'bekor', versiya = versiya + 1, yangilandi = now(), berilgan_by = p_actor_id, operation_id = p_operation_id
     where obyekt_id = p_obyekt_id and foydalanuvchi_id = p_foydalanuvchi_id and holat = 'faol';
  end if;
end $$;
revoke all on function public._t2_obyekt_xodim_biriktir_v1(bigint, bigint, bigint, bigint, boolean, uuid) from public, anon, authenticated, service_role;

create or replace function public.t2_dv_biriktir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare h jsonb; v_ob bigint; v_kim bigint; v_bor boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  h := public._t2_dv_huquq_v1(p_kompaniya_id, p_actor_id);
  if not (h->>'biriktir')::boolean then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_ob := case when p_data->>'obyekt_id' ~ '^[0-9]{1,18}$' then (p_data->>'obyekt_id')::bigint end;
  v_kim := case when p_data->>'foydalanuvchi_id' ~ '^[0-9]{1,18}$' then (p_data->>'foydalanuvchi_id')::bigint end;
  v_bor := coalesce(p_data->>'bor', 'true') = 'true';
  if v_ob is null or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  -- Faqat shu kompaniyaning qorovuli: boshqa rolga biriktirish uning ko'rish doirasini toraytirib qo'yardi.
  if not exists (select 1 from public.t2_azolik where kompaniya_id = p_kompaniya_id and foydalanuvchi_id = v_kim and rol = 'qorovul' and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'QOROVUL_EMAS'); end if;
  perform public._t2_obyekt_xodim_biriktir_v1(p_kompaniya_id, p_actor_id, v_ob, v_kim, v_bor, p_operation_id);
  perform public.t2_audit_yoz(p_kompaniya_id, case when v_bor then 'qorovul_qoyildi' else 'qorovul_olindi' end, 'darvoza', v_ob, 'foydalanuvchi:' || v_kim, 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'bor', v_bor);
end $$;

-- ───────────── 9. Rasm kaliti: faqat jurnalni ko'ra oladigan odamga (shlyuz R2 dan o'zi o'qiydi) ─────────────
create or replace function public.t2_dv_foto_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_dv_yozuv;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v from public.t2_dv_yozuv where kompaniya_id = p_kompaniya_id and id = case when p_data->>'id' ~ '^[0-9]{1,18}$' then (p_data->>'id')::bigint end;
  if not found or v.foto_r2 is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.yaratgan <> p_actor_id and (not (public._t2_dv_huquq_v1(p_kompaniya_id, p_actor_id)->>'kor')::boolean
     or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v.obyekt_id), false)) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  return jsonb_build_object('ok', true, 'r2_kalit', v.foto_r2);
end $$;

-- ───────────── 10. Oddiy ishchi: «Mening ishim» (faqat o'zi haqida; pul yo'q) ─────────────
create or replace function public.t2_ishchi_men_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare k record; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_kunlar jsonb; v_dav jsonb; v_ins jsonb; v_siz jsonb; v_guv jsonb; v_davr integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'self.work.read');
  select id, ism_sharif, lavozim into k from public.t2_kadr_mustaqil where kompaniya_id = p_kompaniya_id and foydalanuvchi_id = p_actor_id and coalesce(holat, 'faol') = 'faol' order by id limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'KADR_BOGLANMAGAN'); end if;
  if to_regclass('public.t2_hr_tabel') is not null then
    select t.kunlar into v_kunlar from public.t2_hr_tabel t where t.kadr_id = k.id and t.oy = date_trunc('month', v_bugun)::date;
  end if;
  if to_regclass('public.t2_maydon_davomat') is not null then
    select jsonb_agg(jsonb_build_object('kun', extract(day from d.sana)::int, 'soat', d.soat, 'sabab', d.sabab) order by d.sana) into v_dav
      from public.t2_maydon_davomat d where d.kompaniya_id = p_kompaniya_id and d.kadr_id = k.id and d.sana >= date_trunc('month', v_bugun)::date and d.sana <= v_bugun;
  end if;
  if to_regclass('public.t2_hse_sozlama') is not null then select takroriy_davr_oy into v_davr from public.t2_hse_sozlama where kompaniya_id = p_kompaniya_id; end if;
  if to_regclass('public.t2_hr_hse_instruktaj') is not null then
    -- Takroriy davr korxona sozlamasidan; kiritilmagan bo'lsa keyingi sana noma'lum (NULL).
    select jsonb_build_object('sana', i.sana, 'tur', i.tur, 'keyingi', case when v_davr is not null then (i.sana + make_interval(months => v_davr))::date end) into v_ins
      from public.t2_hr_hse_instruktaj i where i.kompaniya_id = p_kompaniya_id and i.kadr_id = k.id and i.bekor is null and i.tur in ('kirish', 'birlamchi', 'takroriy') order by i.sana desc, i.id desc limit 1;
  end if;
  if to_regclass('public.t2_hse_siz') is not null then
    select jsonb_agg(x.o order by x.keyingi nulls last) into v_siz from (
      select distinct on (s.kod, s.nom) s.keyingi, jsonb_build_object('kod', s.kod, 'nom', s.nom, 'berildi', s.berildi, 'keyingi', s.keyingi) o
        from public.t2_hse_siz s where s.kompaniya_id = p_kompaniya_id and s.kadr_id = k.id and s.bekor is null order by s.kod, s.nom, s.berildi desc, s.id desc) x;
  end if;
  if to_regclass('public.t2_hse_guvohnoma') is not null then
    select jsonb_agg(x.o order by x.amal_gacha nulls last) into v_guv from (
      select distinct on (g.tur) g.amal_gacha, jsonb_build_object('tur', g.tur, 'amal_gacha', g.amal_gacha) o
        from public.t2_hse_guvohnoma g where g.kompaniya_id = p_kompaniya_id and g.kadr_id = k.id and g.bekor is null order by g.tur, g.amal_gacha desc nulls first, g.id desc) x;
  end if;
  return jsonb_build_object('ok', true, 'bugun', v_bugun, 'ism', k.ism_sharif, 'lavozim', k.lavozim,
    'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.nom), '[]'::jsonb) from public.t2_kadr_bog g join public.t2_obyekt o on o.id = g.obyekt_id and o.kompaniya_id = p_kompaniya_id
                   where g.kadr_id = k.id and g.holat = 'faol'),
    'tabel', v_kunlar, 'davomat', v_dav, 'instruktaj', v_ins, 'siz', coalesce(v_siz, '[]'::jsonb), 'guvohnomalar', coalesce(v_guv, '[]'::jsonb));
end $$;

insert into public.t2_outbox_mavzu_ruxsat (mavzu_naqsh, ruxsatlar, izoh) values
  ('darvoza.%', array['fakt.write', 'warehouse.write', 'logistics.dispatch'], 'darvoza: hujjatsiz material va xavf (prorab, omborchi, logist)'),
  ('darvoza.hodisa', array['quality.inspect'], 'darvoza: xavf (mehnat muhofazasi, sifat)')
on conflict (mavzu_naqsh) do nothing;

-- Bildirishnoma sozlamasi: «Darvoza» guruhi (kodlar src/lib/bildirishnoma-sozlama.ts GURUHLAR bilan bir xil).
create or replace function public._t2_bildirishnoma_guruhlar_v1() returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$ select array['hujjat','akt','tomon','chizma','narx','bitim','hse','darvoza'] $$;
revoke all on function public._t2_bildirishnoma_guruhlar_v1() from public, anon, authenticated;

do $$ declare f text; begin
  foreach f in array array['_t2_dv_qotir()', '_t2_dv_huquq_v1(bigint,bigint)', '_t2_dv_raqam_v1(text)', '_t2_dv_tuzatilgan_v1(bigint)', '_t2_dv_manba_soni_v1(text,bigint,text[])',
    '_t2_dv_kutilayotgan_v1(bigint,bigint)', '_t2_dv_chiqish_hujjat_v1(bigint,bigint)', '_t2_dv_tabel_soni_v1(bigint,bigint,date)', 't2_dv_holat_v1(bigint,bigint,jsonb)',
    't2_dv_yoz_v1(bigint,bigint,uuid,jsonb)', 't2_dv_ruxsat_v1(bigint,bigint,uuid,jsonb)', 't2_dv_biriktir_v1(bigint,bigint,uuid,jsonb)', 't2_dv_foto_v1(bigint,bigint,jsonb)', 't2_ishchi_men_v1(bigint,bigint,jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

commit;
