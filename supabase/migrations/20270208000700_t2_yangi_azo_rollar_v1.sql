-- 20270208000700 — YANGI A'ZO ROLLARI v1 (egasi 2026-12-05): bo'limlar katalogi (PR #891, t2_tomon_bolim) uchun kompaniya
-- a'zolik (t2_azolik.rol) rollari: yurist, laborant, dispetcher, sifat (OTK), mehnat_muhofaza, tender, ekspert.
--
-- Qoida: MAVJUD HECH BIR ROLNING RUXSATI O'ZGARMAYDI. Yangi rollar t2_role_permissions_v2 ning «yangi (ekotizim) rollari — ANIQ
-- ro'yxat» shoxiga qo'shiladi: eski «document.read → f2/smeta/fakt/narx» kengaytmasi ularga QO'LLANMAYDI. Har capability kaliti
-- t2_permission_catalog_v2 da bor (katalog o'zgarmaydi).
--
-- Rollar ro'yxati sanaladigan joylar («sotuvchi» 20261124000000 qanday ulangan bo'lsa, xuddi shunday):
--   1. t2_role_permissions_v2            — to'liq qayta yoziladi (20261124000000 tanasi + 7 ta yangi when).
--   2. t2_ish_joyi_taklif_rol_check       — havola orqali taklif jadvali cheklovi (+7 rol).
--   3. t2_ish_joyi_taklif_yarat_v1        — rollar ro'yxati (faqat shu ro'yxat; tanasi o'zgarmaydi — replace).
--   4. _t2_kirish_taklif_rol_yaroqli_v1   — telefon orqali taklif (20261217200000; +7 rol, dala qoidasi o'zgarmaydi).
--   5. _t2_rol_daraja_v1                  — hisob birlashtirish darajasi (20261218600000; yangi rollar 40/30 daraja).
-- t2_azolik.rol da CHECK yo'q (holat/FK lar o'zgarmaydi). t2_membership_command_v3 (to'g'ridan a'zo qo'shish) faqat eski
-- 9 rolni qabul qiladi — «sotuvchi» kabi bu yerda ham o'zgartirilmaydi (yangi rollar taklif orqali beriladi).
-- Hech qanday real ma'lumot yozilmaydi. Additiv; prodga faqat L0 qo'llaydi (BEGIN..ROLLBACK acceptance bilan).

begin;

-- ───────────── 1. Rol → ruxsatlar ─────────────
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

-- Har yangi capability katalogda bo'lishi shart (fail-closed: katalogdan tashqari kalit — migratsiya to'xtaydi).
do $do$ declare r text; x text; begin
  foreach r in array array['yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert'] loop
    foreach x in array public.t2_role_permissions_v2(r) loop
      if not (x = any(public.t2_permission_catalog_v2())) then raise exception 'YANGI_ROL_KATALOGDA_YOQ: % → %', r, x; end if;
    end loop;
  end loop;
end $do$;

-- ───────────── 2. Havola orqali taklif: jadval cheklovi ─────────────
do $do$ begin
  if to_regclass('public.t2_ish_joyi_taklif') is not null then
    alter table public.t2_ish_joyi_taklif drop constraint if exists t2_ish_joyi_taklif_rol_check;
    alter table public.t2_ish_joyi_taklif add constraint t2_ish_joyi_taklif_rol_check check (rol = any (array[
      'rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir',
      'haydovchi','inspektor','loyihachi','sotuvchi',
      'yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert']::text[]));
  end if;
end $do$;

-- ───────────── 3. Havola orqali taklif: RPC rollar ro'yxati (tanasi o'zgarmaydi — faqat shu ro'yxat) ─────────────
do $do$ declare f record; d text; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_ish_joyi_taklif_yarat_v1' loop
    d := pg_get_functiondef(f.oid);
    if position('mehnat_muhofaza' in d) = 0 then
      if position($s$'loyihachi', 'sotuvchi')$s$ in d) = 0 then
        raise exception 'T2_ISH_JOYI_TAKLIF_YARAT_KUTILMAGAN_TANA: ''loyihachi'', ''sotuvchi'') topilmadi';
      end if;
      execute replace(d, $s$'loyihachi', 'sotuvchi')$s$,
        $s$'loyihachi', 'sotuvchi', 'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert')$s$);
    end if;
  end loop;
end $do$;

-- ───────────── 4. Telefon orqali taklif (20261217200000) ─────────────
-- Taklif qilinadigan rol: katalogda bor, boss/admin/superadmin emas. p_huquq='dala' bo'lsa faqat dala rollari.
create or replace function public._t2_kirish_taklif_rol_yaroqli_v1(p_rol text, p_huquq text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select p_rol is not null
    and p_rol in ('rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr',
                  'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
                  'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert')
    and coalesce(cardinality(public.t2_role_permissions_v2(p_rol)), 0) > 0
    and (p_huquq = 'boshqaruv' or (p_huquq = 'dala' and p_rol in ('usta', 'brigadir', 'haydovchi')));
$f$;

-- ───────────── 5. Rol darajasi (hisob birlashtirish, 20261218600000) ─────────────
create or replace function public._t2_rol_daraja_v1(p_rol text) returns integer
language sql immutable set search_path = public, pg_temp as $f$
  select case p_rol when 'superadmin' then 100 when 'boss' then 90 when 'admin' then 80 when 'rahbar' then 70
    when 'pto' then 50 when 'prorab' then 50 when 'bugalter' then 50 when 'kadr' then 40 when 'taminotchi' then 40 when 'loyihachi' then 40
    when 'yurist' then 40 when 'tender' then 40 when 'ekspert' then 40
    when 'omborchi' then 30 when 'mexanik' then 30 when 'inspektor' then 30 when 'sotuvchi' then 30 when 'buyurtmachi' then 30 when 'pudratchi' then 30
    when 'laborant' then 30 when 'dispetcher' then 30 when 'sifat' then 30 when 'mehnat_muhofaza' then 30
    when 'brigadir' then 20 when 'usta' then 15 when 'haydovchi' then 15 else 10 end;
$f$;

commit;
