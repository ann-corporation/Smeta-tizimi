-- ROLLBACK 20270208000700_t2_yangi_azo_rollar_v1: 7 ta yangi a'zo roli (yurist, laborant, dispetcher, sifat, mehnat_muhofaza,
-- tender, ekspert) olib tashlanadi; barcha funksiya tanalari va cheklov AYNAN avvalgi holatga qaytadi:
--   t2_role_permissions_v2            ← 20261124000000_t2_uy_sotuv_v1
--   t2_ish_joyi_taklif_rol_check      ← 20261124000000_t2_uy_sotuv_v1
--   t2_ish_joyi_taklif_yarat_v1       ← teskari replace (faqat rollar ro'yxati)
--   _t2_kirish_taklif_rol_yaroqli_v1  ← 20261217200000_t2_kirish_emailsiz_v1
--   _t2_rol_daraja_v1                 ← 20261218600000_t2_yagona_akkaunt_v1
--
-- RAD ETILADI (ROLLBACK_BLOCKED): yangi rolli a'zo (t2_azolik, har qanday holat), havola-taklif (t2_ish_joyi_taklif) yoki
-- telefon-taklif (t2_kirish_taklif) bor bo'lsa. Sabab: rollback'dan keyin bunday a'zoning ruxsatlari jimgina BO'SH ([]) bo'lib
-- qoladi (noma'lum rol) — ma'lumot avtomatik o'chirilmaydi va rol avtomatik almashtirilmaydi. Avval egasi bilan har bir
-- a'zoning rolini mavjud rolga o'tkazing (t2_azolik_rol_ozgartir_v1) va takliflarni bekor qiling, keyin qayta ishga tushiring.
begin;

do $do$
declare v_rollar text[] := array['yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert']; v_n bigint;
begin
  select count(*) into v_n from public.t2_azolik where rol = any (v_rollar);
  if v_n > 0 then raise exception 'ROLLBACK_BLOCKED: yangi rolli % ta a''zo (t2_azolik) bor — avval rolini mavjud rolga o''tkazing', v_n; end if;
  if to_regclass('public.t2_ish_joyi_taklif') is not null then
    execute 'select count(*) from public.t2_ish_joyi_taklif where rol = any ($1)' into v_n using v_rollar;
    if v_n > 0 then raise exception 'ROLLBACK_BLOCKED: yangi rolli % ta havola-taklif (t2_ish_joyi_taklif) bor', v_n; end if;
  end if;
  if to_regclass('public.t2_kirish_taklif') is not null then
    execute 'select count(*) from public.t2_kirish_taklif where rol = any ($1)' into v_n using v_rollar;
    if v_n > 0 then raise exception 'ROLLBACK_BLOCKED: yangi rolli % ta telefon-taklif (t2_kirish_taklif) bor', v_n; end if;
  end if;
end $do$;

-- 1. t2_role_permissions_v2 — 20261124000000 tanasi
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
    else null end;
  if p is not null then return p; end if;

  -- Mavjud rollar — o'zgarishsiz (20261110100000 dagi bilan bir xil) ...
  p:=case p_rol
    when 'rahbar' then array['company.read','control.company.read','project.read','object.read','document.read','financial.read']
    when 'bugalter' then array['company.read','financial.read','financial.write','document.read']
    when 'pto' then array['company.read','project.read','project.write','object.read','object.write','document.read','document.write','financial.read','financial.write']
    when 'prorab' then array['company.read','project.read','project.write','object.read','object.write','document.read','document.write']
    when 'buyurtmachi' then array['company.read','project.read','object.read','document.read','financial.read']
    when 'pudratchi' then array['company.read','project.read','object.read','document.read']
    when 'kuzatuvchi' then array['company.read','project.read','object.read','document.read'] else array[]::text[] end;
  if 'document.read'=any(p) then p:=p||array['f2.read','smeta.read','fakt.read','narx.read']; end if;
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

-- 2. Cheklov — 20261124000000 holati
do $do$ begin
  if to_regclass('public.t2_ish_joyi_taklif') is not null then
    alter table public.t2_ish_joyi_taklif drop constraint if exists t2_ish_joyi_taklif_rol_check;
    alter table public.t2_ish_joyi_taklif add constraint t2_ish_joyi_taklif_rol_check check (rol = any (array[
      'rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir',
      'haydovchi','inspektor','loyihachi','sotuvchi']::text[]));
  end if;
end $do$;

-- 3. Havola-taklif RPC — teskari replace (tana aynan avvalgisiga qaytadi)
do $do$ declare f record; d text; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_ish_joyi_taklif_yarat_v1' loop
    d := pg_get_functiondef(f.oid);
    if position($s$'loyihachi', 'sotuvchi', 'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert')$s$ in d) > 0 then
      execute replace(d, $s$'loyihachi', 'sotuvchi', 'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert')$s$,
        $s$'loyihachi', 'sotuvchi')$s$);
    end if;
  end loop;
end $do$;

-- 4. Telefon-taklif rol tekshiruvi — 20261217200000 tanasi
-- Taklif qilinadigan rol: katalogda bor, boss/admin/superadmin emas. p_huquq='dala' bo'lsa faqat dala rollari.
create or replace function public._t2_kirish_taklif_rol_yaroqli_v1(p_rol text, p_huquq text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select p_rol is not null
    and p_rol in ('rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr',
                  'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi')
    and coalesce(cardinality(public.t2_role_permissions_v2(p_rol)), 0) > 0
    and (p_huquq = 'boshqaruv' or (p_huquq = 'dala' and p_rol in ('usta', 'brigadir', 'haydovchi')));
$f$;

-- 5. Rol darajasi — 20261218600000 tanasi
create or replace function public._t2_rol_daraja_v1(p_rol text) returns integer
language sql immutable set search_path = public, pg_temp as $f$
  select case p_rol when 'superadmin' then 100 when 'boss' then 90 when 'admin' then 80 when 'rahbar' then 70
    when 'pto' then 50 when 'prorab' then 50 when 'bugalter' then 50 when 'kadr' then 40 when 'taminotchi' then 40 when 'loyihachi' then 40
    when 'omborchi' then 30 when 'mexanik' then 30 when 'inspektor' then 30 when 'sotuvchi' then 30 when 'buyurtmachi' then 30 when 'pudratchi' then 30
    when 'brigadir' then 20 when 'usta' then 15 when 'haydovchi' then 15 else 10 end;
$f$;

commit;
