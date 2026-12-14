-- 20270212004905 - ROL MOLIYA KO'RINISHI v1 (egasi 2026-12-14 ruxsati, "Ha, ruxsat"; pre-launch audit): kompaniya P&L va tannarx faqat boss/admin/bugalter (+rahbar o'qiydi) ko'radi.
-- O'zgaradi FAQAT t2_role_permissions_v2 defaultlari: (1) pto dan financial.read/financial.write (demak accounting.read/write ham) olinadi; (2) kuzatuvchi dan narx.read olinadi.
-- rahbar financial.read SAQLANADI. Boshqa rol o'zgarmaydi (pudratchi/buyurtmachi narx.read - alohida qaror). Tanasi 20270208000700 bilan bir xil, faqat shu ikki joy.
-- Per-a'zo qo'shimcha ruxsat (t2_azolik_ruxsat_qoshimcha, berilgan=true) default ustidan ustun: olib tashlangan huquqni a'zoga alohida qaytarish mumkin (t2_azolik_permissions_v2: coalesce(q.berilgan, rol default)).
-- Prod (read-only, 2026-12-14): faol pto/kuzatuvchi a'zo 0, t2_azolik_ruxsat_qoshimcha 0 qator - mavjud a'zolarga ta'sir yo'q.
-- Hech qanday ma'lumot yozilmaydi. Prodga faqat L0 qo'llaydi.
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

revoke all on function public.t2_role_permissions_v2(text) from public, anon, authenticated;
grant execute on function public.t2_role_permissions_v2(text) to service_role;
