-- 20270303203000 - LABORANT ISHI: o'z laboratoriyasi (kompaniya ichida) va tashqi laboratoriya. QO'LLANMAGAN: egasi tasdig'i bilan.
-- Topilgan uzilishlar (kodda tekshirildi):
--   1. «laborant» roli namuna ham, protokol ham yoza olmasdi: _t2_lab_rol_ok('natija') ro'yxatida u yo'q edi (rol 20270208000700 da keyin qo'shilgan).
--   2. O'z laboratoriyasi bor kompaniyada laborantga obyekt chiqmasdi (faqat boshqa kompaniya bergan ruxsat o'qilardi): namuna obyektsiz, protokol yo'q.
--   3. Protokol АОСР ga qo'lda bog'lanardi (so'rovda akt ko'rsatilmagan bo'lsa).
--   4. Tashqi laboratoriya taklifi shabloni «obyekt holati»ni ochardi, sinov so'rovi esa shablonda yo'q edi.
-- Qayta ishlatiladi: t2_lab_namuna, t2_lab_protokol, t2_lab_protokol_bog (АОСР va ish qatori bog'i), t2_lab_protokol_yoz_v1, t2_lab_protokol_bog_saqla_v1,
--   t2_lab_namuna_yoz_v1, _t2_lab_maydon_tekshir, _t2_lab_olchov_tekshir, t2_tomon_resurs/t2_tomon_grant_shablon, t2_kompaniya_command_log. Yangi jadval YO'Q.
-- АОСР ga o'zi ilova qilish qoidasi: faqat «mos» va faol protokol; ish qatori bo'yicha akt AYNAN BITTA va u ochiq (yangi, skansiz, yuborilmagan,
--   PTO tasdiqlamagan) bo'lsa. Aks holda hech narsa qilinmaydi - akt egasiga taklif sifatida chiqadi. Bitta protokol bitta aktga mashina tomonidan
--   ko'pi bilan BIR MARTA ulanadi (aosr_avto): egasi uzsa, qayta ulanmaydi. Akt qatoriga (t2_aosr) hech narsa yozilmaydi.
-- Pul: yangi pul maydoni yo'q; laborantga laboratoriya hisobi ko'rinmaydi va u uni o'zgartira olmaydi (saqlangan qiymat qoladi).
-- versiya: tarix (t2_qator faqat id bo'yicha: nom va obyektga tegishlilik)
begin;
set local lock_timeout = '3s';

-- ───────── 1. Ustunlar (additiv) ─────────
alter table public.t2_lab_protokol add column if not exists aosr_avto bigint[] not null default '{}';   -- tizim/bir bosish bilan ulangan aktlar (qayta ulanmaydi)
alter table public.t2_lab_protokol add column if not exists maydon jsonb not null default '{}'::jsonb;   -- o'z laboratoriyasi o'lchovlari (katalog maydonlari)
alter table public.t2_lab_namuna add column if not exists qator_id bigint;
alter table public.t2_lab_namuna add column if not exists protokol7_id bigint references public.t2_lab_protokol(id);
alter table public.t2_lab_namuna add column if not exists protokol28_id bigint references public.t2_lab_protokol(id);
create index if not exists t2_lab_protokol_bog_qator_idx on public.t2_lab_protokol_bog (qator_id) where qator_id is not null;

-- ───────── 2. Rol: laborant protokol va namuna yozadi (so'rov yuborish - pudratchi rollarida qoladi) ─────────
create or replace function public._t2_lab_rol_ok(p_rol text, p_amal text) returns boolean
language sql immutable as $$
  select case p_amal
    when 'sorov'  then p_rol in ('superadmin','admin','boss','rahbar','director','pto','prorab')
    when 'natija' then p_rol in ('superadmin','admin','boss','rahbar','director','inspektor','laborant')
    when 'korish' then true
    else false end
$$;

-- Laboratoriya hisobi (summa, invoys) kimga ko'rinadi: pul ruxsati borga; laboratoriya tomonidagi inspektor - avvalgidek.
create or replace function public._t2_lab_pul_korinadi(p_actor_id bigint, p_kompaniya_id bigint, p_lab_tomoni boolean) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id), false)
      or (p_lab_tomoni and exists (select 1 from public.t2_azolik z where z.kompaniya_id = p_kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and z.rol = 'inspektor'))
$$;

-- ───────── 3. So'rovlar: ish nomi, pul faqat ruxsat borga, aloqa uzilgach javobsiz so'rov laboratoriyaga ko'rinmaydi ─────────
create or replace function public.t2_lab_sorov_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_yonalish text, p_holat text, p_obyekt_id bigint, p_aosr_id bigint, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300); v jsonb; v_pul boolean;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  v_pul := public._t2_lab_pul_korinadi(p_actor_id, p_kompaniya_id, coalesce(p_yonalish, '') = 'kelgan');
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) into v from (
    select jsonb_build_object('id', m.id, 'sinov_turi', s.sinov_turi, 'sinov_nom', t.nom, 'sarlavha', m.sarlavha, 'holat', m.holat, 'natija', s.natija,
      'muhimlik', m.muhimlik, 'muddat', m.muddat, 'kechikkan', m.muddat is not null and m.muddat < current_date and m.holat = 'ochiq',
      'majburiy', s.majburiy, 'qayta_sinov', s.asl_sorov_id is not null, 'obyekt_id', s.obyekt_id, 'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id),
      'aosr_id', s.aosr_id, 'aosr_raqam', (select a.raqam from public.t2_aosr a where a.id = s.aosr_id), 'qator_id', s.qator_id, 'joy', m.joy, 'konstruksiya', s.konstruksiya,
      'ish_nomi', left(coalesce((select q.nom from public.t2_qator q where q.id = s.qator_id), (select a.ish_nomi from public.t2_aosr a where a.id = s.aosr_id)), 300),   -- versiya: tarix
      'namuna_soni', s.namuna_soni,
      'namuna_id', (select n.id from public.t2_lab_namuna n where n.kompaniya_id = p_kompaniya_id and n.sinov28_id = s.murojaat_id and n.holat = 'faol' order by n.id desc limit 1),
      'qarshi_nom', (select k.nom from public.t2_kompaniya k where k.id = case when s.lab_kompaniya_id = p_kompaniya_id then s.kompaniya_id else s.lab_kompaniya_id end),
      'protokol_raqam', s.protokol_raqam, 'summa', case when v_pul then s.summa end,
      'versiya', s.versiya, 'yaratildi', m.yaratildi) x
      from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
     where ((p_yonalish = 'kelgan' and s.lab_kompaniya_id = p_kompaniya_id
             and (s.natija <> 'kutilmoqda' or exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and a.holat = 'faol')))
         or (p_yonalish <> 'kelgan' and s.kompaniya_id = p_kompaniya_id))
       and (coalesce(p_holat, '') = '' or m.holat = p_holat) and (p_obyekt_id is null or s.obyekt_id = p_obyekt_id) and (p_aosr_id is null or s.aosr_id = p_aosr_id)
     order by m.id desc limit v_lim) q;
  return v;
end $$;
comment on function public.t2_lab_sorov_royxat_v1(bigint, bigint, text, text, bigint, bigint, integer) is 'Sinov so''rovlari ro''yxati. versiya: tarix (ish nomi id bo''yicha).';

create or replace function public.t2_lab_sorov_tafsilot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; t public.t2_lab_sinov_turi; v_pul boolean;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and (kompaniya_id = p_kompaniya_id or lab_kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi'); end if;
  select * into m from public.t2_tomon_murojaat where id = s.murojaat_id;
  if s.lab_kompaniya_id = p_kompaniya_id and s.natija = 'kutilmoqda' and not exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi');
  end if;
  v_pul := public._t2_lab_pul_korinadi(p_actor_id, p_kompaniya_id, s.lab_kompaniya_id = p_kompaniya_id);
  select * into t from public.t2_lab_sinov_turi where kalit = s.sinov_turi;
  return jsonb_build_object('ok', true,
    'sorov', jsonb_build_object('id', m.id, 'sinov_turi', s.sinov_turi, 'sinov_nom', t.nom, 'standart', t.standart, 'maydonlar', t.maydonlar, 'holat', m.holat,
      'natija', s.natija, 'matn', m.matn, 'joy', m.joy, 'muddat', m.muddat, 'konstruksiya', s.konstruksiya, 'namuna', s.namuna, 'namuna_soni', s.namuna_soni, 'majburiy', s.majburiy,
      'asl_sorov_id', s.asl_sorov_id, 'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id),
      'ish_nomi', left(coalesce((select q.nom from public.t2_qator q where q.id = s.qator_id), (select a.ish_nomi from public.t2_aosr a where a.id = s.aosr_id)), 300),   -- versiya: tarix
      'aosr_id', s.aosr_id, 'aosr_raqam', (select a.raqam from public.t2_aosr a where a.id = s.aosr_id), 'qator_id', s.qator_id,
      'protokol_raqam', s.protokol_raqam, 'protokol_sana', s.protokol_sana, 'natija_maydon', s.maydon,
      'yosh_kun_hisob', s.protokol_sana - public._t2_lab_sana(s.maydon->>'quyma_sana'), 'xulosa', s.xulosa,
      'pul_korinadi', v_pul, 'summa', case when v_pul then s.summa end, 'invoys_raqam', case when v_pul then s.invoys_raqam end, 'invoys_sana', case when v_pul then s.invoys_sana end,
      'fayl_document_id', s.fayl_document_id,
      'predpisaniya_id', s.predpisaniya_id, 'qarz_yozildi', s.qarz_asos_id is not null, 'versiya', s.versiya,
      'men_laboratoriyaman', s.lab_kompaniya_id = p_kompaniya_id,
      'beruvchi_nom', (select nom from public.t2_kompaniya where id = s.kompaniya_id), 'lab_nom', (select nom from public.t2_kompaniya where id = s.lab_kompaniya_id)),
    'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('document_id', h.document_id, 'fayl', d.original_filename, 'mime', d.mime_type, 'olcham', d.size_bytes) order by h.id)
        from public.t2_tomon_murojaat_hujjat h join public.t2_document_registry d on d.id = h.document_id where h.murojaat_id = m.id), '[]'::jsonb));
end $$;
comment on function public.t2_lab_sorov_tafsilot_v1(bigint, bigint, bigint) is 'Sinov so''rovi tafsiloti. versiya: tarix (ish nomi id bo''yicha).';

-- Natija yozuvchisi: bitta qator qo'shiladi (langar usuli) - pul ruxsati yo'q laborant hisobni o'zgartirmaydi, saqlangan qiymat qoladi.
do $yamoq$
declare d text; v_langar constant text := $q$  if v_natija = 'nomalum' then v_maydon := '{}'::jsonb;$q$;
        v_qator constant text := $q$  if not public._t2_lab_pul_korinadi(p_actor_id, p_kompaniya_id, true) then v_summa := s.summa; v_inv := s.invoys_sana; mm := mm || jsonb_build_object('invoys_raqam', s.invoys_raqam); end if;   -- lab_laborant_v1
$q$;
begin
  d := pg_get_functiondef('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure);
  if position('lab_laborant_v1' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, v_langar, ''))) / length(v_langar) <> 1 then raise exception 'LAB_LABORANT: natija funksiyasi kutilgan ko''rinishda emas'; end if;
  execute replace(d, v_langar, v_qator || v_langar);
end $yamoq$;

-- ───────── 4. Beton fakti: o'z obyektlari ham (laboratoriya kompaniyaning o'zida) + ish qatori ─────────
create or replace function public.t2_lab_beton_fakt_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  v_rol := public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'natija', coalesce((
    with ob as (
      (select distinct on (o.id) g.aloqa_id, o.id as obyekt_id, o.nom as obyekt_nom
        from public.t2_tomon_grant g
        join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
        join public.t2_obyekt o on o.kompaniya_id = g.beruvchi_kompaniya_id and o.holat = 'faol'
       where g.oluvchi_kompaniya_id = p_kompaniya_id and g.resurs = 'lab_protokol' and g.holat = 'faol'
         and lower(btrim(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end)) = 'laboratoriya'
         and public.t2_tomon_ruxsat_bor(p_kompaniya_id, g.beruvchi_kompaniya_id, 'lab_protokol', 'taqdim', o.id)
       order by o.id, g.aloqa_id limit 100)
      union all
      (select null::bigint, o.id, o.nom from public.t2_obyekt o
        where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and public._t2_lab_rol_ok(v_rol, 'natija') and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)
        order by o.id desc limit 100)),
    f as (
      -- versiya: tarix (fakt qatori id bo'yicha; t2_qator faqat ish nomi va birligi uchun)
      select ob.aloqa_id, ob.obyekt_id, ob.obyekt_nom, (k.sana)::date as sana, q.nom, case when count(distinct q.id) = 1 then min(q.id) end as qator_id
        from ob
        join public.t2_akt k on k.obyekt_id = ob.obyekt_id and k.tur = 'fakt' and k.holat is distinct from 'bekor' and (k.sana)::date between current_date - 14 and current_date + 1
        join public.t2_akt_qator aq on aq.akt_id = k.id
        join public.t2_qator q on q.id = aq.qator_id and q.tur = 'bl'
       where q.nom ~* '(бетон|beton)' and q.nom !~* '(разборк|демонтаж|сборн|разруш|сверлен|пробивк|buzish|yig''ma)'
         and lower(replace(replace(coalesce(q.birlik, ''), ' ', ''), '³', '3')) ~ '^[0-9]*(м3|m3)$'
       group by ob.aloqa_id, ob.obyekt_id, ob.obyekt_nom, (k.sana)::date, q.nom
      having sum(aq.hajm) > 0)
    select jsonb_agg(jsonb_build_object('aloqa_id', z.aloqa_id, 'obyekt_id', z.obyekt_id, 'obyekt_nom', z.obyekt_nom, 'sana', z.sana, 'ish_nomi', left(z.nom, 300), 'qator_id', z.qator_id) order by z.sana desc, z.obyekt_id, z.nom)
      from (select * from f
             where not exists (select 1 from public.t2_lab_namuna n where n.kompaniya_id = p_kompaniya_id and n.obyekt_id = f.obyekt_id and n.quyish_sana = f.sana and n.holat = 'faol')
             order by f.sana desc, f.obyekt_id, f.nom limit 20) z), '[]'::jsonb));
end $$;
comment on function public.t2_lab_beton_fakt_v1(bigint, bigint) is 'Laboratoriya: namunasi yozilmagan beton faktlari (hajmsiz, pulsiz); hamkor obyektlari va o''z obyektlari. versiya: tarix.';

-- ───────── 5. O'z laboratoriyasi: obyektlar, namuna, protokol ─────────
create or replace function public.t2_lab_oz_obyektlar_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  v_rol := public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'natija', coalesce((
    select jsonb_agg(jsonb_build_object('obyekt_id', o.id, 'obyekt_nom', o.nom, 'aosrlar', coalesce((
             select jsonb_agg(jsonb_build_object('id', a.id, 'raqam', a.raqam, 'ish_nomi', left(a.ish_nomi, 120)) order by a.id desc)
               from (select ao.id, ao.raqam, ao.ish_nomi from public.t2_aosr ao where ao.kompaniya_id = p_kompaniya_id and ao.obyekt_id = o.id and ao.holat = 'yangi' order by ao.id desc limit 100) a), '[]'::jsonb))
             order by o.nom, o.id)
      from (select * from public.t2_obyekt x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' order by x.id desc limit 300) o
     where public._t2_lab_rol_ok(v_rol, 'natija') and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)), '[]'::jsonb));
end $$;

create or replace function public.t2_lab_ish_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true,
    'sozlama', coalesce((select jsonb_build_object('klass_talab', s.klass_talab, 'standart', s.standart, 'versiya', s.versiya)
                           from public.t2_lab_sozlama s where s.kompaniya_id = p_kompaniya_id),
                        jsonb_build_object('klass_talab', '{}'::jsonb, 'standart', null, 'versiya', 0)),
    'namunalar', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'aloqa_id', n.aloqa_id, 'obyekt_id', n.obyekt_id, 'obyekt_nom', n.obyekt_nom,
                              'konstruksiya', n.konstruksiya, 'klass', n.klass, 'quyish_sana', n.quyish_sana, 'kub_soni', n.kub_soni, 'izoh', n.izoh, 'oraliq', n.oraliq, 'qator_id', n.qator_id,
                              'protokol7_id', n.protokol7_id, 'protokol28_id', n.protokol28_id,
                              'sinov7_id', n.sinov7_id, 'sinov7_natija', coalesce(pa.natija, a.natija), 'sinov28_id', n.sinov28_id, 'sinov28_natija', coalesce(pb.natija, b.natija)) order by n.quyish_sana desc, n.id desc)
                             from (select * from public.t2_lab_namuna x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' order by x.quyish_sana desc, x.id desc limit 300) n
                             left join public.t2_lab_sinov_sorov a on a.murojaat_id = n.sinov7_id and a.lab_kompaniya_id = p_kompaniya_id
                             left join public.t2_lab_sinov_sorov b on b.murojaat_id = n.sinov28_id and b.lab_kompaniya_id = p_kompaniya_id
                             left join public.t2_lab_protokol pa on pa.id = n.protokol7_id and pa.kompaniya_id = p_kompaniya_id and pa.holat = 'faol'
                             left join public.t2_lab_protokol pb on pb.id = n.protokol28_id and pb.kompaniya_id = p_kompaniya_id and pb.holat = 'faol'
                            where n.aloqa_id is not null or n.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, n.obyekt_id)), '[]'::jsonb));
end $$;

-- Namuna olish: o'z obyektidan, kelgan so'rov bo'yicha yoki ruxsat berilgan hamkor obyektidan. Yozuvning o'zi mavjud t2_lab_namuna_yoz_v1 orqali.
create or replace function public.t2_lab_namuna_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare mm jsonb := coalesce(p_malumot, '{}'::jsonb); s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; o public.t2_obyekt; r jsonb;
        v_sorov bigint := nullif(mm->>'sorov_id', '')::bigint; v_ob bigint := nullif(mm->>'obyekt_id', '')::bigint; v_aloqa bigint := nullif(mm->>'aloqa_id', '')::bigint; v_qator bigint := nullif(mm->>'qator_id', '')::bigint; v_id bigint;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  if v_sorov is not null then
    select * into s from public.t2_lab_sinov_sorov where murojaat_id = v_sorov and lab_kompaniya_id = p_kompaniya_id;
    if found then select * into m from public.t2_tomon_murojaat where id = s.murojaat_id; end if;
    if m.id is null or m.holat <> 'ochiq' or s.natija <> 'kutilmoqda' or not exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and a.holat = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi yoki yopilgan');
    end if;
    select id into v_id from public.t2_lab_namuna where kompaniya_id = p_kompaniya_id and sinov28_id = v_sorov and holat = 'faol' and operation_id is distinct from p_operation_id limit 1;
    if found then return jsonb_build_object('ok', true, 'id', v_id, 'qayta', true); end if;
    v_ob := s.obyekt_id; v_aloqa := m.aloqa_id; v_qator := s.qator_id;
  end if;
  select * into o from public.t2_obyekt where id = v_ob and holat = 'faol';
  if o.id is null
     or (o.kompaniya_id = p_kompaniya_id and not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id))
     or (o.kompaniya_id <> p_kompaniya_id and v_sorov is null and not public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'lab_protokol', 'taqdim', o.id)) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Bu obyekt sizga ochilmagan');
  end if;
  if v_qator is not null and not exists (select 1 from public.t2_qator q where q.id = v_qator and q.obyekt_id = o.id) then   -- versiya: tarix (tegishlilik)
    return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'error', 'Ish qatori shu obyektga tegishli emas');
  end if;
  r := public.t2_lab_namuna_yoz_v1(p_actor_id, p_kompaniya_id, (mm - 'oraliq_namuna_id') || jsonb_build_object('obyekt_id', o.id, 'obyekt_nom', o.nom, 'aloqa_id', case when o.kompaniya_id = p_kompaniya_id then null else v_aloqa end), p_operation_id);
  if (r->>'ok')::boolean is true and not coalesce((r->>'qayta')::boolean, false) then
    update public.t2_lab_namuna set qator_id = v_qator, sinov28_id = coalesce(v_sorov, sinov28_id) where id = (r->>'id')::bigint and (v_qator is not null or v_sorov is not null);
  end if;
  return r;
end $$;
comment on function public.t2_lab_namuna_ol_v1(bigint, bigint, jsonb, uuid) is 'Namuna olish (o''z obyekti / kelgan so''rov / ruxsatli hamkor obyekti). versiya: tarix (tegishlilik tekshiruvi).';

-- O'z laboratoriyasi protokoli: mavjud reestrga (t2_lab_protokol), tekshiruvlar tashqi laboratoriya bilan bir xil.
create or replace function public.t2_lab_oz_protokol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_sinov_turi text, p_namuna_id bigint, p_kun integer,
  p_qator_id bigint, p_aosr_id bigint, p_malumot jsonb, p_document_ids bigint[], p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare mm jsonb := coalesce(p_malumot, '{}'::jsonb); tt public.t2_lab_sinov_turi; n public.t2_lab_namuna; r jsonb; v_id bigint; v_qator bigint := p_qator_id; v_err text; v_sana date; v_aosr bigint;
        v_natija text := mm->>'natija'; v_xul text := nullif(btrim(coalesce(mm->>'xulosa', '')), ''); v_maydon jsonb := coalesce(mm->'maydon', '{}'::jsonb); v_ulandi bigint;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  select id into v_id from public.t2_lab_protokol where operation_id = p_operation_id and kompaniya_id = p_kompaniya_id;
  if found then return jsonb_build_object('ok', true, 'id', v_id, 'qayta', true, 'aosr_id', (select max(b.aosr_id) from public.t2_lab_protokol_bog b where b.protokol_id = v_id)); end if;
  if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) or not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Bu obyekt sizga ochilmagan');
  end if;
  if p_namuna_id is not null then
    select * into n from public.t2_lab_namuna where id = p_namuna_id and kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and aloqa_id is null and holat = 'faol' for update;
    if n.id is null or coalesce(p_kun, 0) not in (7, 28) then return jsonb_build_object('ok', false, 'code', 'NAMUNA', 'error', 'Namuna topilmadi'); end if;
    if (case p_kun when 7 then n.protokol7_id else n.protokol28_id end) is not null then return jsonb_build_object('ok', false, 'code', 'NAMUNA_BAND', 'error', 'Bu namunaning shu yoshdagi protokoli allaqachon yozilgan'); end if;
    v_qator := coalesce(v_qator, n.qator_id);
  end if;
  if v_qator is not null and not exists (select 1 from public.t2_qator q where q.id = v_qator and q.obyekt_id = p_obyekt_id) then   -- versiya: tarix (tegishlilik)
    return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'error', 'Ish qatori shu obyektga tegishli emas');
  end if;
  if p_aosr_id is not null and not exists (select 1 from public.t2_aosr a where a.id = p_aosr_id and a.kompaniya_id = p_kompaniya_id and a.obyekt_id = p_obyekt_id and a.holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'AOSR_BEGONA', 'error', 'АОСР shu obyektga tegishli emas');
  end if;
  select * into tt from public.t2_lab_sinov_turi where kalit = p_sinov_turi and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'TUR_YOQ', 'error', 'Sinov turi noto‘g‘ri'); end if;
  if coalesce(v_natija, '') not in ('mos', 'mos_emas') then return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Natija: mos yoki mos emas'); end if;
  if nullif(btrim(coalesce(mm->>'protokol_raqam', '')), '') is null then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK', 'error', 'Protokol raqamini kiriting'); end if;
  if v_natija = 'mos_emas' and coalesce(length(v_xul), 0) < 3 then return jsonb_build_object('ok', false, 'code', 'XULOSA_KERAK', 'error', '«Mos emas» uchun xulosa yozing'); end if;
  v_sana := public._t2_lab_sana(mm->>'protokol_sana');
  if v_sana is null or v_sana > current_date + 1 then return jsonb_build_object('ok', false, 'code', 'LAB_SANA', 'maydon', 'protokol_sana', 'error', 'Protokol sanasi bo‘sh yoki kelajakda'); end if;
  v_err := public._t2_lab_maydon_tekshir(p_sinov_turi, v_maydon);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', 'MAYDON', 'error', v_err); end if;
  r := public._t2_lab_olchov_tekshir(p_sinov_turi, v_natija, v_maydon, v_sana);
  if r is not null then return r; end if;
  if length(v_maydon::text) > 8192 then return jsonb_build_object('ok', false, 'code', 'MAYDON', 'error', 'Maydonlar juda katta'); end if;
  if coalesce(cardinality(p_document_ids), 0) < 1 then return jsonb_build_object('ok', false, 'code', 'FAYL_KERAK', 'error', 'Protokol faylini (surat, PDF) biriktiring'); end if;
  if exists (select 1 from unnest(p_document_ids) x where not exists (select 1 from public.t2_document_registry d where d.id = x and d.kompaniya_id = p_kompaniya_id and d.canonical_storage_status = 'stored')) then
    return jsonb_build_object('ok', false, 'code', 'DALIL_BEGONA', 'error', 'Fayl topilmadi yoki hali saqlanmagan');
  end if;
  r := public.t2_lab_protokol_yoz_v1(p_kompaniya_id, p_obyekt_id, jsonb_build_object('raqam', left(btrim(mm->>'protokol_raqam'), 100), 'sana', v_sana, 'sinov_turi', tt.mirror_turi, 'natija', v_natija,
         'konstruksiya', left(coalesce(n.konstruksiya, nullif(btrim(coalesce(mm->>'konstruksiya', '')), '')), 300), 'marka', left(v_maydon->>'marka_sinf', 100), 'fayl_document_id', p_document_ids[1]::text,
         'izoh', left(concat_ws('. ', tt.nom, v_xul), 1000)), null, null, p_operation_id, 'actor:' || p_actor_id);
  if (r->>'ok')::boolean is not true then return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND', 'error', coalesce(r->>'error', 'Protokol yozilmadi')); end if;
  v_id := (r->>'id')::bigint;
  update public.t2_lab_protokol set maydon = v_maydon where id = v_id;
  -- Tanlangan akt faqat «mos» protokolga va ochiq aktga ulanadi; «mos emas» hech qachon ilova qilinmaydi.
  if v_natija = 'mos' and p_aosr_id is not null and public._t2_lab_aosr_ochiq(p_aosr_id, false) then v_aosr := p_aosr_id; end if;
  if v_qator is not null or v_aosr is not null then
    perform public.t2_lab_protokol_bog_saqla_v1(p_kompaniya_id, v_id, case when v_aosr is not null then array[v_aosr] end, case when v_qator is not null then array[v_qator] end);
  end if;
  if v_aosr is not null then update public.t2_lab_protokol set aosr_avto = array[v_aosr] where id = v_id; v_ulandi := v_aosr;
  else v_ulandi := public._t2_lab_aosr_ula(v_id, p_actor_id); end if;
  if n.id is not null then
    update public.t2_lab_namuna set protokol7_id = case when p_kun = 7 then v_id else protokol7_id end, protokol28_id = case when p_kun = 28 then v_id else protokol28_id end, yangilandi = now() where id = n.id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'lab_protokol_oz', 'laboratoriya', p_obyekt_id, format('protokol=%s natija=%s namuna=%s', v_id, v_natija, p_namuna_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'natija', v_natija, 'aosr_id', v_ulandi, 'aosr_raqam', (select a.raqam from public.t2_aosr a where a.id = v_ulandi));
end $$;
comment on function public.t2_lab_oz_protokol_v1(bigint, bigint, bigint, text, bigint, integer, bigint, bigint, jsonb, bigint[], uuid) is 'O''z laboratoriyasi protokoli (pulsiz). versiya: tarix (tegishlilik tekshiruvi).';

-- ───────── 6. Protokol -> АОСР (mavjud t2_lab_protokol_bog; ikkinchi bog' yo'q) ─────────
-- Akt hali o'zgartirilishi mumkinmi: yangi, imzolangan skani yo'q, yuborilmagan. p_avto - mashina uchun qat'iyroq: PTO «tasdiqladi» degan aktga ham tegilmaydi.
create or replace function public._t2_lab_aosr_ochiq(p_aosr_id bigint, p_avto boolean) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_aosr a where a.id = p_aosr_id and a.holat = 'yangi' and (not p_avto or a.qoralama_belgi is distinct from false)
    and not exists (select 1 from public.t2_aosr_fayl f where f.aosr_id = a.id and f.tur = 'skan')
    and not exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = a.id and q.holat in ('yuborilgan', 'ko_rilmoqda', 'qabul')))
$$;

-- Protokol ish qatori bo'yicha mos keladigan aktlar (bekor qilinmagan, ochiq-yopig'i bilan).
create or replace function public._t2_lab_aosr_nomzod(p_protokol_id bigint) returns bigint[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct a.id), '{}'::bigint[])
    from public.t2_lab_protokol p
    join public.t2_lab_protokol_bog pb on pb.protokol_id = p.id and pb.qator_id is not null
    join public.t2_aosr_bog b on b.qator_id = pb.qator_id
    join public.t2_aosr a on a.id = b.aosr_id and a.kompaniya_id = p.kompaniya_id and a.obyekt_id = p.obyekt_id and a.holat <> 'bekor' and coalesce(a.tur, 'aosr') = 'aosr'
   where p.id = p_protokol_id
$$;

create or replace function public._t2_lab_aosr_bogla(p_protokol_id bigint, p_aosr_id bigint, p_actor_id bigint, p_izoh text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_lab_protokol;
begin
  select * into p from public.t2_lab_protokol where id = p_protokol_id;
  insert into public.t2_lab_protokol_bog (kompaniya_id, protokol_id, aosr_id)
  select p.kompaniya_id, p.id, p_aosr_id where not exists (select 1 from public.t2_lab_protokol_bog b where b.protokol_id = p.id and b.aosr_id = p_aosr_id);
  update public.t2_lab_protokol set aosr_avto = array_append(aosr_avto, p_aosr_id) where id = p.id and not (p_aosr_id = any (aosr_avto));
  update public.t2_lab_sinov_sorov set aosr_id = p_aosr_id where mirror_protokol_id = p.id and aosr_id is null;
  perform public.t2_audit_yoz(p.kompaniya_id, 'lab_protokol_ilova', 'laboratoriya', p.obyekt_id, format('protokol=%s aosr=%s %s', p.id, p_aosr_id, p_izoh), 'actor:' || coalesce(p_actor_id, 0), null);
end $$;

create or replace function public._t2_lab_aosr_ula(p_protokol_id bigint, p_actor_id bigint) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_lab_protokol; v_n bigint[];
begin
  select * into p from public.t2_lab_protokol where id = p_protokol_id for update;
  if not found or p.holat <> 'faol' or p.natija <> 'mos' or exists (select 1 from public.t2_lab_protokol_bog b where b.protokol_id = p.id and b.aosr_id is not null) then return null; end if;
  v_n := public._t2_lab_aosr_nomzod(p.id);
  if cardinality(v_n) <> 1 or v_n[1] = any (p.aosr_avto) or not public._t2_lab_aosr_ochiq(v_n[1], true) then return null; end if;
  perform public._t2_lab_aosr_bogla(p.id, v_n[1], p_actor_id, 'avto');
  return v_n[1];
end $$;

-- Tashqi laboratoriya protokoli «mos» bo'lib yozilganda (natija funksiyasining oxirgi yozuvi) va akt keyin tuzilganda. Xato asosiy yozuvni to'xtatmaydi.
create or replace function public._t2_lab_aosr_ula_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint;
begin
  begin
    if tg_table_name = 't2_lab_sinov_sorov' then perform public._t2_lab_aosr_ula(new.mirror_protokol_id, null);
    else
      for v_id in select distinct p.id from public.t2_lab_protokol_bog pb join public.t2_lab_protokol p on p.id = pb.protokol_id and p.natija = 'mos' and p.holat = 'faol'
                   where pb.qator_id = new.qator_id and not exists (select 1 from public.t2_lab_protokol_bog x where x.protokol_id = p.id and x.aosr_id is not null) order by p.id limit 20 loop
        perform public._t2_lab_aosr_ula(v_id, null);
      end loop;
    end if;
  exception when others then raise warning 'T2_LAB_ILOVA: % - %', tg_table_name, sqlerrm; end;
  return null;
end $$;
drop trigger if exists t2_lab_aosr_ula_sorov_trg on public.t2_lab_sinov_sorov;
create trigger t2_lab_aosr_ula_sorov_trg after update on public.t2_lab_sinov_sorov for each row
  when (new.natija = 'mos' and new.aosr_id is null and new.mirror_protokol_id is not null and new.versiya is distinct from old.versiya) execute function public._t2_lab_aosr_ula_trg();
drop trigger if exists t2_lab_aosr_ula_bog_trg on public.t2_aosr_bog;
create trigger t2_lab_aosr_ula_bog_trg after insert on public.t2_aosr_bog for each row execute function public._t2_lab_aosr_ula_trg();

-- Akt egasi uchun: o'zi ulanganlar (uzish mumkin) va bir nechta akt mos kelgani uchun tanlov kutayotganlar.
create or replace function public.t2_lab_aosr_ilova_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  v_rol := public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Bu obyekt sizga ochilmagan'); end if;
  return jsonb_build_object('ok', true, 'yoza_oladi', public._t2_tomon_rol_ok(v_rol, 'taqdim'),
    'ilovalar', coalesce((select jsonb_agg(jsonb_build_object('protokol_id', p.id, 'raqam', p.raqam, 'sana', p.sana, 'konstruksiya', p.konstruksiya, 'aosr_id', a.id, 'aosr_raqam', a.raqam, 'ish_nomi', left(a.ish_nomi, 200)) order by p.id desc)
        from public.t2_lab_protokol p join public.t2_lab_protokol_bog b on b.protokol_id = p.id and b.aosr_id = any (p.aosr_avto) join public.t2_aosr a on a.id = b.aosr_id
       where p.kompaniya_id = p_kompaniya_id and p.obyekt_id = p_obyekt_id and p.holat = 'faol' and p.natija = 'mos' and cardinality(p.aosr_avto) > 0 and public._t2_lab_aosr_ochiq(a.id, false)), '[]'::jsonb),
    'takliflar', coalesce((select jsonb_agg(z.x order by z.id desc) from (
        select p.id, jsonb_build_object('protokol_id', p.id, 'raqam', p.raqam, 'sana', p.sana, 'konstruksiya', p.konstruksiya, 'aktlar', k.aktlar) as x
          from public.t2_lab_protokol p
          cross join lateral (select jsonb_agg(jsonb_build_object('id', a.id, 'raqam', a.raqam, 'sana', a.sana, 'ish_nomi', left(a.ish_nomi, 200)) order by a.id) as aktlar
                                from public.t2_aosr a where a.id = any (public._t2_lab_aosr_nomzod(p.id)) and not (a.id = any (p.aosr_avto)) and public._t2_lab_aosr_ochiq(a.id, false)) k   -- egasi uzgan akt qayta so'ralmaydi
         where p.kompaniya_id = p_kompaniya_id and p.obyekt_id = p_obyekt_id and p.holat = 'faol' and p.natija = 'mos' and k.aktlar is not null
           and not exists (select 1 from public.t2_lab_protokol_bog b where b.protokol_id = p.id and b.aosr_id is not null)
         order by p.id desc limit 50) z), '[]'::jsonb));
end $$;

create or replace function public.t2_lab_aosr_ilova_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_protokol_id bigint, p_aosr_id bigint, p_amal text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_lab_protokol; a public.t2_aosr; r jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');   -- akt egasi rollari (boss, rahbar, PTO)
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  select l.natija into r from public.t2_kompaniya_command_log l where l.operation_id = p_operation_id and l.actor_id = p_actor_id and l.command = 'lab_aosr_ilova_yoz_v1';
  if found then return r || jsonb_build_object('qayta', true); end if;
  select * into p from public.t2_lab_protokol where id = p_protokol_id and kompaniya_id = p_kompaniya_id and holat = 'faol' for update;
  select * into a from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id and holat <> 'bekor' for update;
  if p.id is null or a.id is null or a.obyekt_id <> p.obyekt_id or not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, a.obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Protokol yoki akt topilmadi');
  end if;
  if not public._t2_lab_aosr_ochiq(a.id, false) then return jsonb_build_object('ok', false, 'code', 'AKT_YOPIQ', 'error', 'Akt imzolangan yoki yuborilgan - ilovasi o‘zgarmaydi'); end if;
  if p.natija <> 'mos' then return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Faqat «mos» protokol ilova qilinadi yoki uziladi'); end if;
  if p_amal = 'ula' then
    perform public._t2_lab_aosr_bogla(p.id, a.id, p_actor_id, 'bir bosish');
  elsif p_amal = 'uz' then
    if not (a.id = any (p.aosr_avto)) then return jsonb_build_object('ok', false, 'code', 'QOLDA_BOG', 'error', 'Bu ilovani tizim ulamagan - protokol kartasidan o‘zgartiring'); end if;
    delete from public.t2_lab_protokol_bog where protokol_id = p.id and aosr_id = a.id;
    update public.t2_lab_sinov_sorov set aosr_id = null where mirror_protokol_id = p.id and aosr_id = a.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'lab_protokol_ilova_uz', 'laboratoriya', a.obyekt_id, format('protokol=%s aosr=%s', p.id, a.id), 'actor:' || p_actor_id, null);
  else return jsonb_build_object('ok', false, 'code', 'AMAL', 'error', 'amal: ula | uz'); end if;
  r := jsonb_build_object('ok', true, 'protokol_id', p.id, 'aosr_id', a.id, 'amal', p_amal);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'lab_aosr_ilova_yoz_v1', r);
  return r;
end $$;

-- ───────── 7. Tashqi laboratoriya doira shabloni: faqat o'ziga yuborilgan so'rovlar ─────────
-- lab_sorov o'zi hech narsa ochmaydi: u so'rovlar shu obyekt bo'yicha kelishini bildiradi (so'rov ko'rinishi lab_kompaniya_id bo'yicha). Mavjud ruxsatlar va
-- yuborib bo'lingan takliflar O'ZGARMAYDI - yangi taklifda «obyekt holati» o'rniga shu ochiladi. Kengroq kerak bo'lsa pudratchi avvalgidek «lab_protokol» beradi.
insert into public.t2_tomon_resurs (kalit, nom, nom_ru, guruh, amallar, taqdim_mumkin, faol, tartib, izoh)
values ('lab_sorov', 'Sinov so‘rovlari (faqat unga yuborilgani)', U&'\0417\0430\043F\0440\043E\0441\044B \043D\0430 \0438\0441\043F\044B\0442\0430\043D\0438\0435 (\0442\043E\043B\044C\043A\043E \0430\0434\0440\0435\0441\043E\0432\0430\043D\043D\044B\0435 \0435\043C\0443)', 'nazorat', array['korish'], false, true, 54,
        'Laboratoriya faqat o''ziga yuborilgan so''rovni ko''radi: obyekt va ish nomi, sinov turi, namuna. Smeta, summa, boshqa hujjat va obyekt ko''rinmaydi.')
on conflict (kalit) do update set faol = true, amallar = excluded.amallar;
insert into public.t2_tomon_grant_shablon (aloqa_turi, qabul_rol, resurs, amallar, tartib) values ('nazorat', 'laboratoriya', 'lab_sorov', '{korish}', 10)
on conflict (aloqa_turi, qabul_rol, resurs) do update set faol = true, amallar = excluded.amallar;
update public.t2_tomon_grant_shablon set faol = false where qabul_rol = 'laboratoriya' and resurs = 'obyekt_holat' and faol;

-- ───────── 8. Ruxsatlar ─────────
do $r$
declare f text;
begin
  foreach f in array array['_t2_lab_pul_korinadi(bigint,bigint,boolean)', 't2_lab_sorov_royxat_v1(bigint,bigint,text,text,bigint,bigint,integer)', 't2_lab_sorov_tafsilot_v1(bigint,bigint,bigint)',
    't2_lab_beton_fakt_v1(bigint,bigint)', 't2_lab_oz_obyektlar_v1(bigint,bigint)', 't2_lab_ish_v1(bigint,bigint)', 't2_lab_namuna_ol_v1(bigint,bigint,jsonb,uuid)',
    't2_lab_oz_protokol_v1(bigint,bigint,bigint,text,bigint,integer,bigint,bigint,jsonb,bigint[],uuid)', '_t2_lab_aosr_ochiq(bigint,boolean)', '_t2_lab_aosr_nomzod(bigint)',
    '_t2_lab_aosr_bogla(bigint,bigint,bigint,text)', '_t2_lab_aosr_ula(bigint,bigint)', '_t2_lab_aosr_ula_trg()', 't2_lab_aosr_ilova_v1(bigint,bigint,bigint)', 't2_lab_aosr_ilova_yoz_v1(bigint,bigint,bigint,bigint,text,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $r$;

commit;
