-- 20270303210000 — IDORA ROLLARI v1: bosh_muhandis, smetachi, kassir, geodezist. Asos: docs/HAR_TOMON.md, docs/IDORA_TOMONI_YOLI.md.
--
-- NEGA: bu to'rt lavozim tizimda yo'q edi. Kassir butun buxgalteriyani, smetachi PTO ning hamma tugmasini ko'rardi, bosh muhandisda qaror navbati yo'q edi.
-- NIMA QO'SHILADI (faqat additiv; MAVJUD ROLLARNING RUXSATI O'ZGARMAYDI):
--   * katalog: cash.read, cash.write (kassa daftari va kassa orderi). boss/admin/superadmin katalogni to'liq oladi; ular kassani avval ham ko'rardi.
--     Buxgalterga berilmaydi: u kassaga avvalgidek accounting.* bilan kiradi (_t2_bux_ruxsat zaxirasi).
--   * 4 rol: aniq ro'yxat, eski «document.read -> f2/smeta/narx» kengaytmasi qo'llanmaydi.
--   * taklif cheklovi va RPC, telefon-taklif, daraja, bo'lim katalogi yangi rollarni taniydi.
--   * bosh_muhandis hujjat aylanishida, tomonga taqdimda va «Sizdan kutilmoqda» da qaror chiqaradi (PTO va rahbar bilan bir qatorda).
--   * kassir «Sizdan kutilmoqda» da faqat o'ziga berilgan topshiriqni ko'radi (kompaniyaga kelgan F-2 summalari unga ketmaydi).
-- QAYTA YOZILGAN FUNKSIYALAR: t2_permission_catalog_v2, t2_role_permissions_v2, _t2_kirish_taklif_rol_yaroqli_v1, _t2_rol_daraja_v1, _t2_hujjat_azo, _t2_tomon_rol_ok,
--   _t2_bux_ruxsat, t2_kutilmoqda_v1; faqat ro'yxati yamaladi: t2_ish_joyi_taklif_yarat_v1, _t2_kutilmoqda_asos, _t2_obyekt_doira_ok (geodezist: faqat biriktirilgan obyekt).
-- Prodga QO'LLANMAGAN (egasi tasdiqlaydi). Ma'lumot yozilmaydi (faqat bo'lim katalogidagi rol ro'yxati to'ldiriladi).
begin;
set local lock_timeout = '3s';

-- ───────────── 1. Katalog va rollar ─────────────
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
    'gate.write',
    -- kassa (20270303210000): faqat kassa daftari va orderlari, qolgan moliya emas
    'cash.read','cash.write',
    -- geodezist (20270303210000): ijro sxemasi va geodezik akt; hujjat, narx va fakt ruxsatisiz
    'survey.write']::text[];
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
    -- Idora rollari (20270303210000) — aniq ro'yxat. Bosh muhandis: texnik qarorlar (F-2 tasdig'i, sifat, hujjat), pul hisoboti va kadr YO'Q;
    -- smetachi: smeta va narx, fakt/F-2 faqat o'qish; kassir: faqat kassa; geodezist: faqat ijro sxemasi va geodezik akt (document.read shartnoma va to'lov summasini ochardi).
    when 'bosh_muhandis'   then array['company.read','project.read','object.read','document.read','document.write','smeta.read','narx.read','fakt.read','f2.read','f2.approve',
                                      'quality.read','quality.inspect','quality.decide','design.read','warehouse.read','machinery.read']
    when 'smetachi'        then array['company.read','project.read','object.read','document.read','document.write','smeta.read','smeta.write','narx.read','narx.write','fakt.read','f2.read','design.read']
    when 'kassir'          then array['company.read','cash.read','cash.write']
    when 'geodezist'       then array['company.read','self.work.read','survey.write']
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

do $do$ declare r text; x text; begin
  foreach r in array array['bosh_muhandis','smetachi','kassir','geodezist'] loop
    foreach x in array public.t2_role_permissions_v2(r) loop
      if not (x = any(public.t2_permission_catalog_v2())) then raise exception 'YANGI_ROL_KATALOGDA_YOQ: % → %', r, x; end if;
    end loop;
  end loop;
end $do$;

-- ───────────── 2. Taklif, daraja, bo'lim katalogi ─────────────
do $do$ begin
  if to_regclass('public.t2_ish_joyi_taklif') is not null then
    alter table public.t2_ish_joyi_taklif drop constraint if exists t2_ish_joyi_taklif_rol_check;
    alter table public.t2_ish_joyi_taklif add constraint t2_ish_joyi_taklif_rol_check check (rol = any (array[
      'rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi','omborchi','mexanik','kadr','taminotchi','usta','brigadir',
      'haydovchi','inspektor','loyihachi','sotuvchi',
      'yurist','laborant','dispetcher','sifat','mehnat_muhofaza','tender','ekspert','qorovul','ishchi',
      'bosh_muhandis','smetachi','kassir','geodezist']::text[]));
  end if;
end $do$;
do $do$ declare f record; d text; n integer := 0; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_ish_joyi_taklif_yarat_v1' loop
    n := n + 1; d := pg_get_functiondef(f.oid);
    if position($s$'bosh_muhandis'$s$ in d) = 0 then
      if position($s$'ekspert', 'qorovul', 'ishchi')$s$ in d) = 0 then raise exception 'KUTILMAGAN_TANA: t2_ish_joyi_taklif_yarat_v1'; end if;
      execute replace(d, $s$'ekspert', 'qorovul', 'ishchi')$s$, $s$'ekspert', 'qorovul', 'ishchi', 'bosh_muhandis', 'smetachi', 'kassir', 'geodezist')$s$);
    end if;
  end loop;
  if n = 0 then raise notice 't2_ish_joyi_taklif_yarat_v1 bu bazada yo''q'; end if;
end $do$;
do $do$ declare f record; d text; n integer := 0; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_t2_obyekt_doira_ok' loop
    n := n + 1; d := pg_get_functiondef(f.oid);
    if position($s$'geodezist'$s$ in d) = 0 then
      if position($s$'inspektor', 'qorovul', 'ishchi')$s$ in d) = 0 then raise exception 'KUTILMAGAN_TANA: _t2_obyekt_doira_ok'; end if;
      execute replace(d, $s$'inspektor', 'qorovul', 'ishchi')$s$, $s$'inspektor', 'qorovul', 'ishchi', 'geodezist')$s$);
    end if;
  end loop;
  if n = 0 then raise notice '_t2_obyekt_doira_ok bu bazada yo''q'; end if;
end $do$;
create or replace function public._t2_kirish_taklif_rol_yaroqli_v1(p_rol text, p_huquq text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select p_rol is not null
    and p_rol in ('rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'omborchi', 'mexanik', 'kadr',
                  'taminotchi', 'usta', 'brigadir', 'haydovchi', 'inspektor', 'loyihachi', 'sotuvchi',
                  'yurist', 'laborant', 'dispetcher', 'sifat', 'mehnat_muhofaza', 'tender', 'ekspert', 'qorovul', 'ishchi',
                  'bosh_muhandis', 'smetachi', 'kassir', 'geodezist')
    and coalesce(cardinality(public.t2_role_permissions_v2(p_rol)), 0) > 0
    and (p_huquq = 'boshqaruv' or (p_huquq = 'dala' and p_rol in ('usta', 'brigadir', 'haydovchi', 'qorovul', 'ishchi')));
$f$;

create or replace function public._t2_rol_daraja_v1(p_rol text) returns integer
language sql immutable set search_path = public, pg_temp as $f$
  select case p_rol when 'superadmin' then 100 when 'boss' then 90 when 'admin' then 80 when 'rahbar' then 70 when 'bosh_muhandis' then 60
    when 'pto' then 50 when 'prorab' then 50 when 'bugalter' then 50 when 'kadr' then 40 when 'taminotchi' then 40 when 'loyihachi' then 40
    when 'yurist' then 40 when 'tender' then 40 when 'ekspert' then 40 when 'smetachi' then 40
    when 'omborchi' then 30 when 'mexanik' then 30 when 'inspektor' then 30 when 'sotuvchi' then 30 when 'buyurtmachi' then 30 when 'pudratchi' then 30
    when 'laborant' then 30 when 'dispetcher' then 30 when 'sifat' then 30 when 'mehnat_muhofaza' then 30 when 'kassir' then 30 when 'geodezist' then 30
    when 'brigadir' then 20 when 'usta' then 15 when 'haydovchi' then 15 when 'qorovul' then 15 when 'ishchi' then 12 else 10 end;
$f$;

do $do$ begin
  if to_regclass('public.t2_tomon_bolim') is not null then
    alter table public.t2_tomon_bolim drop constraint if exists t2_tomon_bolim_rollar_check;
    alter table public.t2_tomon_bolim add constraint t2_tomon_bolim_rollar_check check (rollar <@ array['boss','rahbar','admin','pto','prorab','bugalter','kuzatuvchi','omborchi',
      'mexanik','kadr','taminotchi','usta','brigadir','haydovchi','inspektor','loyihachi','sotuvchi','buyurtmachi','pudratchi','bosh_muhandis','smetachi','kassir','geodezist']::text[]);
    update public.t2_tomon_bolim b set rollar = b.rollar || v.r
      from (values ('rahbariyat', 'bosh_muhandis'), ('pto_smeta', 'smetachi'), ('uchastka', 'geodezist'), ('moliya', 'kassir')) v(k, r)
     where b.yonalish = 'bosh_pudratchi' and b.kalit = v.k and not (v.r = any (b.rollar));
  end if;
end $do$;

-- ───────────── 3. Bosh muhandis: hujjat zanjiri va «Sizdan kutilmoqda» da qaror ─────────────
create or replace function public._t2_hujjat_azo(p_actor_id bigint, p_kompaniya_id bigint, p_amal text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_amal = 'yozish' and v_rol in ('kuzatuvchi','usta','haydovchi','omborchi','kadr','mexanik','kassir','geodezist') then
    raise exception 'HUJJAT_ROL_YETARLI_EMAS: % roli yozolmaydi', v_rol using errcode = '42501';
  end if;
  if p_amal = 'qaror' and v_rol not in ('superadmin','admin','boss','rahbar','director','bosh_muhandis','pto','buyurtmachi','inspektor') then
    raise exception 'HUJJAT_ROL_YETARLI_EMAS: % roli qaror chiqara olmaydi', v_rol using errcode = '42501';
  end if;
  return v_rol;
end $$;

-- Tomonlararo taqdim va murojaatga javob: bosh muhandis PTO bilan bir xil. Taqdim QARORI (subpudratchi akti va h.k.) kengaytirilmadi: PTO da ham yo'q.
create or replace function public._t2_tomon_rol_ok(p_rol text, p_amal text) returns boolean
language sql immutable as $function$
  select case p_amal
    when 'boshqarish' then p_rol in ('superadmin','admin','boss','rahbar','director')
    when 'taqdim'     then p_rol in ('superadmin','admin','boss','rahbar','director','pto','bosh_muhandis')
    when 'qaror'      then p_rol in ('superadmin','admin','boss','rahbar','director','buyurtmachi','inspektor')
    when 'murojaat'   then p_rol in ('superadmin','admin','boss','rahbar','director','pto','prorab','buyurtmachi','inspektor','loyihachi','bosh_muhandis')
    when 'izoh'       then p_rol not in ('kuzatuvchi','kassir')
    when 'korish'     then true
    else false end
$function$;

do $do$ declare f record; d text; n integer := 0; begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_t2_kutilmoqda_asos' loop
    n := n + 1; d := pg_get_functiondef(f.oid);
    if position($s$'bosh_muhandis'$s$ in d) = 0 then
      if position($s$'director','pto','buyurtmachi','inspektor')$s$ in d) = 0 then raise exception 'KUTILMAGAN_TANA: _t2_kutilmoqda_asos'; end if;
      execute replace(d, $s$'director','pto','buyurtmachi','inspektor')$s$, $s$'director','bosh_muhandis','pto','buyurtmachi','inspektor')$s$);
    end if;
  end loop;
  if n = 0 then raise notice '_t2_kutilmoqda_asos bu bazada yo''q'; end if;
end $do$;

-- ───────────── 4. Kassir: tor navbat va buxgalteriya eshigi ─────────────
create or replace function public.t2_kutilmoqda_v1(p_kompaniya_id bigint, p_actor_id bigint, p_limit integer default 50, p_offset integer default 0, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; e jsonb; q public.t2_tomon_taqdim; v_out jsonb := '[]'::jsonb; v_minus integer := 0; v_oqimagan integer := 0; v_sahifa integer;
begin
  -- Kassir (20270303210000): kompaniyaga kelgan F-2, xat va imzo kartalari uniki emas; faqat o'ziga berilgan topshiriq (summasiz).
  if not public.t2_platforma_superadmin(p_actor_id) and exists (select 1 from public.t2_azolik a
       where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol = 'kassir') then
    for v_sahifa in 0..5 loop
      v := public._t2_kutilmoqda_asos(p_kompaniya_id, p_actor_id, 100, v_sahifa * 100, p_obyekt_id);
      v_out := v_out || (v->'qatorlar');
      exit when jsonb_array_length(v->'qatorlar') < 100;
    end loop;
    select coalesce(jsonb_agg(z.e order by z.n), '[]'::jsonb), count(*), count(*) filter (where z.e->>'oqilmagan' = 'true')
      into v_out, v_minus, v_oqimagan
      from jsonb_array_elements(v_out) with ordinality z(e, n)
     where z.e->>'manba_jadval' = 't2_topshiriq' and exists (select 1 from public.t2_topshiriq t
             where t.id = (z.e->>'manba_id')::bigint and t.ijrochi_kompaniya_id = p_kompaniya_id and t.ijrochi_foydalanuvchi_id = p_actor_id);
    return v || jsonb_build_object('jami', v_minus, 'oqilmagan', v_oqimagan, 'qatorlar', coalesce((
      select jsonb_agg(z.e order by z.n) from jsonb_array_elements(v_out) with ordinality z(e, n)
       where z.n > least(greatest(coalesce(p_offset, 0), 0), 500)
         and z.n <= least(greatest(coalesce(p_offset, 0), 0), 500) + least(greatest(coalesce(p_limit, 50), 1), 100)), '[]'::jsonb));
  end if;
  v := public._t2_kutilmoqda_asos(p_kompaniya_id, p_actor_id, p_limit, p_offset, p_obyekt_id);
  for e in select * from jsonb_array_elements(v->'qatorlar') loop
    if e->>'manba_jadval' = 't2_tomon_taqdim' then
      select * into q from public.t2_tomon_taqdim where id = (e->>'manba_id')::bigint;
      if q.resurs = 'f2' and q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id then
        if public._t2_tomon_sub_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then
          v_minus := v_minus + 1;
          if (e->>'oqilmagan') = 'true' then v_oqimagan := v_oqimagan + 1; end if;
          continue;
        end if;
        if public._t2_tomon_mijoz_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then e := e || jsonb_build_object('summa', null); end if;
      end if;
    end if;
    v_out := v_out || jsonb_build_array(e);
  end loop;
  return v || jsonb_build_object('qatorlar', v_out, 'jami', (v->>'jami')::integer - v_minus, 'oqilmagan', (v->>'oqilmagan')::integer - v_oqimagan);
end $$;

create or replace function public._t2_bux_ruxsat(p_kompaniya_id bigint, p_actor_id bigint, p_perm text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  -- Kassir (20270303210000): bu eshikdan faqat cash.* bilan o'tadi (kassa daftari va kassa orderi); boshqa buxgalteriya amali rad etiladi.
  if p_perm in ('cash.read', 'cash.write') then
    if not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, p_perm), false) then
      return public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, case p_perm when 'cash.read' then 'accounting.read' else 'accounting.write' end);
    end if;
    return v_rol;
  end if;
  if v_rol is null or v_rol not in ('admin', 'superadmin', 'boss', 'director', 'rahbar', 'pto', 'bugalter') then
    raise exception 'PERMISSION_DENIED: buxgalteriya' using errcode = '42501';
  end if;
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, p_perm);
  return v_rol;
end $$;

commit;
