-- Rollback: 20270220100000_t2_darvoza_v1. Jurnal yoki propusk yozuvi bo'lsa yoxud yangi rolli a'zo bo'lsa TO'XTAYDI (ma'lumot yo'qolmaydi).
begin;
do $$ declare n bigint; begin
  if to_regclass('public.t2_dv_yozuv') is not null then select count(*) into n from public.t2_dv_yozuv; if n > 0 then raise exception 'ROLLBACK_BLOCKED: darvoza jurnalida % yozuv bor', n; end if; end if;
  if to_regclass('public.t2_dv_ruxsat') is not null then select count(*) into n from public.t2_dv_ruxsat; if n > 0 then raise exception 'ROLLBACK_BLOCKED: % propusk bor', n; end if; end if;
  select count(*) into n from public.t2_azolik where rol in ('qorovul', 'ishchi'); if n > 0 then raise exception 'ROLLBACK_BLOCKED: qorovul/ishchi rolli % a''zo bor', n; end if;
  if to_regclass('public.t2_ish_joyi_taklif') is not null then select count(*) into n from public.t2_ish_joyi_taklif where rol in ('qorovul', 'ishchi'); if n > 0 then raise exception 'ROLLBACK_BLOCKED: qorovul/ishchi uchun % havola-taklif bor', n; end if; end if;
end $$;
delete from public.t2_outbox_mavzu_ruxsat where mavzu_naqsh in ('darvoza.%', 'darvoza.hodisa');
drop function if exists public.t2_ishchi_men_v1(bigint, bigint, jsonb);
drop function if exists public.t2_dv_foto_v1(bigint, bigint, jsonb);
drop function if exists public.t2_dv_biriktir_v1(bigint, bigint, uuid, jsonb);
drop function if exists public._t2_obyekt_xodim_biriktir_v1(bigint, bigint, bigint, bigint, boolean, uuid);
-- Bildirishnoma guruhlari: oldingi ro'yxat (20270212014700); saqlangan darvoza tanlovi ham olinadi, aks holda keyingi saqlash GURUH_NOTOGRI bo'ladi.
do $$ begin if to_regclass('public.t2_bildirishnoma_sozlama') is not null then update public.t2_bildirishnoma_sozlama set guruhlar = guruhlar - 'darvoza' where guruhlar ? 'darvoza'; end if; end $$;
create or replace function public._t2_bildirishnoma_guruhlar_v1() returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$ select array['hujjat','akt','tomon','chizma','narx','bitim','hse'] $$;
revoke all on function public._t2_bildirishnoma_guruhlar_v1() from public, anon, authenticated;
drop function if exists public.t2_dv_ruxsat_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_dv_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_dv_holat_v1(bigint, bigint, jsonb);
drop function if exists public._t2_dv_tabel_soni_v1(bigint, bigint, date);
drop function if exists public._t2_dv_chiqish_hujjat_v1(bigint, bigint);
drop function if exists public._t2_dv_kutilayotgan_v1(bigint, bigint);
drop function if exists public._t2_dv_manba_soni_v1(text, bigint, text[]);
drop function if exists public._t2_dv_tuzatilgan_v1(bigint);
drop function if exists public._t2_dv_raqam_v1(text);
drop function if exists public._t2_dv_huquq_v1(bigint, bigint);
drop table if exists public.t2_dv_yozuv;
drop table if exists public.t2_dv_ruxsat;
drop function if exists public._t2_dv_qotir();

-- Oldingi tanalar (20261108000000_t2_ekotizim_f1_yadro_v1.sql, 20270212004905_t2_rol_moliya_korinish_v1.sql, 20261124000000_t2_uy_sotuv_v1.sql, 20270208000700_t2_yangi_azo_rollar_v1.sql).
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
  if v_rol in ('usta', 'brigadir', 'haydovchi', 'inspektor') then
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
    'sales.read','sales.write','sales.price','sales.payment']::text[];
$$;
create or replace function public._t2_kirish_taklif_rol_yaroqli_v1(p_rol text, p_huquq text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select p_rol is not null
    and p_rol in ('rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr',
                  'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
                  'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert')
    and coalesce(cardinality(public.t2_role_permissions_v2(p_rol)), 0) > 0
    and (p_huquq = 'boshqaruv' or (p_huquq = 'dala' and p_rol in ('usta', 'brigadir', 'haydovchi')));
$f$;
create or replace function public._t2_rol_daraja_v1(p_rol text) returns integer
language sql immutable set search_path = public, pg_temp as $f$
  select case p_rol when 'superadmin' then 100 when 'boss' then 90 when 'admin' then 80 when 'rahbar' then 70
    when 'pto' then 50 when 'prorab' then 50 when 'bugalter' then 50 when 'kadr' then 40 when 'taminotchi' then 40 when 'loyihachi' then 40
    when 'yurist' then 40 when 'tender' then 40 when 'ekspert' then 40
    when 'omborchi' then 30 when 'mexanik' then 30 when 'inspektor' then 30 when 'sotuvchi' then 30 when 'buyurtmachi' then 30 when 'pudratchi' then 30
    when 'laborant' then 30 when 'dispetcher' then 30 when 'sifat' then 30 when 'mehnat_muhofaza' then 30
    when 'brigadir' then 20 when 'usta' then 15 when 'haydovchi' then 15 else 10 end;
$f$;
do $do$ declare f record; d text; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_ish_joyi_taklif_yarat_v1' loop
    d := pg_get_functiondef(f.oid);
    if position($s$, 'qorovul', 'ishchi')$s$ in d) > 0 then execute replace(d, $s$, 'qorovul', 'ishchi')$s$, ')'); end if;
  end loop;
  if to_regclass('public.t2_ish_joyi_taklif') is not null then
    alter table public.t2_ish_joyi_taklif drop constraint if exists t2_ish_joyi_taklif_rol_check;
    alter table public.t2_ish_joyi_taklif add constraint t2_ish_joyi_taklif_rol_check check (rol = any (array[
      'rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir',
      'haydovchi','inspektor','loyihachi','sotuvchi',
      'yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert']::text[]));
  end if;
end $do$;
commit;
