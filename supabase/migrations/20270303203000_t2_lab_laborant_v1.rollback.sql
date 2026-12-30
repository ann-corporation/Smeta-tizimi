-- Rollback 20270303203000: funksiyalar oldingi ta'rifiga qaytadi, yangi funksiya/trigger/ustunlar olib tashlanadi.
-- Yo'qoladi: namunaning o'z protokoliga bog'i, protokoldagi o'lchov maydonlari (maydon), ilova belgilari (aosr_avto). Protokol, akt bog'i va fayllar QOLADI.
begin;
drop trigger if exists t2_lab_aosr_ula_sorov_trg on public.t2_lab_sinov_sorov;
drop trigger if exists t2_lab_aosr_ula_bog_trg on public.t2_aosr_bog;
drop function if exists public.t2_lab_aosr_ilova_yoz_v1(bigint, bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_lab_aosr_ilova_v1(bigint, bigint, bigint);
drop function if exists public.t2_lab_oz_protokol_v1(bigint, bigint, bigint, text, bigint, integer, bigint, bigint, jsonb, bigint[], uuid);
drop function if exists public.t2_lab_namuna_ol_v1(bigint, bigint, jsonb, uuid);
drop function if exists public.t2_lab_oz_obyektlar_v1(bigint, bigint);
drop function if exists public._t2_lab_aosr_ula_trg();
drop function if exists public._t2_lab_aosr_ula(bigint, bigint);
drop function if exists public._t2_lab_aosr_bogla(bigint, bigint, bigint, text);
drop function if exists public._t2_lab_aosr_nomzod(bigint);
drop function if exists public._t2_lab_aosr_ochiq(bigint, boolean);

create or replace function public._t2_lab_rol_ok(p_rol text, p_amal text) returns boolean
language sql immutable as $$
  select case p_amal
    when 'sorov'  then p_rol in ('superadmin','admin','boss','rahbar','director','pto','prorab')
    when 'natija' then p_rol in ('superadmin','admin','boss','rahbar','director','inspektor')
    when 'korish' then true
    else false end
$$;

create or replace function public.t2_lab_sorov_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_yonalish text, p_holat text, p_obyekt_id bigint, p_aosr_id bigint, p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300); v jsonb;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) into v from (
    select jsonb_build_object('id', m.id, 'sinov_turi', s.sinov_turi, 'sinov_nom', t.nom, 'sarlavha', m.sarlavha, 'holat', m.holat, 'natija', s.natija,
      'muhimlik', m.muhimlik, 'muddat', m.muddat, 'kechikkan', m.muddat is not null and m.muddat < current_date and m.holat = 'ochiq',
      'majburiy', s.majburiy, 'qayta_sinov', s.asl_sorov_id is not null, 'obyekt_id', s.obyekt_id, 'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id),
      'aosr_id', s.aosr_id, 'aosr_raqam', (select a.raqam from public.t2_aosr a where a.id = s.aosr_id), 'qator_id', s.qator_id, 'joy', m.joy, 'konstruksiya', s.konstruksiya,
      'qarshi_nom', (select k.nom from public.t2_kompaniya k where k.id = case when s.lab_kompaniya_id = p_kompaniya_id then s.kompaniya_id else s.lab_kompaniya_id end),
      'protokol_raqam', s.protokol_raqam, 'summa', case when s.kompaniya_id = p_kompaniya_id or s.lab_kompaniya_id = p_kompaniya_id then s.summa end,
      'versiya', s.versiya, 'yaratildi', m.yaratildi) x
      from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
     where ((p_yonalish = 'kelgan' and s.lab_kompaniya_id = p_kompaniya_id) or (p_yonalish <> 'kelgan' and s.kompaniya_id = p_kompaniya_id))
       and (coalesce(p_holat, '') = '' or m.holat = p_holat) and (p_obyekt_id is null or s.obyekt_id = p_obyekt_id) and (p_aosr_id is null or s.aosr_id = p_aosr_id)
     order by m.id desc limit v_lim) q;
  return v;
end $$;

create or replace function public.t2_lab_sorov_tafsilot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; t public.t2_lab_sinov_turi;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and (kompaniya_id = p_kompaniya_id or lab_kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi'); end if;
  select * into m from public.t2_tomon_murojaat where id = s.murojaat_id;
  select * into t from public.t2_lab_sinov_turi where kalit = s.sinov_turi;
  return jsonb_build_object('ok', true,
    'sorov', jsonb_build_object('id', m.id, 'sinov_turi', s.sinov_turi, 'sinov_nom', t.nom, 'standart', t.standart, 'maydonlar', t.maydonlar, 'holat', m.holat,
      'natija', s.natija, 'matn', m.matn, 'joy', m.joy, 'muddat', m.muddat, 'konstruksiya', s.konstruksiya, 'namuna', s.namuna, 'namuna_soni', s.namuna_soni, 'majburiy', s.majburiy,
      'asl_sorov_id', s.asl_sorov_id, 'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id),
      'aosr_id', s.aosr_id, 'aosr_raqam', (select a.raqam from public.t2_aosr a where a.id = s.aosr_id), 'qator_id', s.qator_id,
      'protokol_raqam', s.protokol_raqam, 'protokol_sana', s.protokol_sana, 'natija_maydon', s.maydon,
      'yosh_kun_hisob', s.protokol_sana - public._t2_lab_sana(s.maydon->>'quyma_sana'), 'xulosa', s.xulosa,
      'summa', s.summa, 'invoys_raqam', s.invoys_raqam, 'invoys_sana', s.invoys_sana, 'fayl_document_id', s.fayl_document_id,
      'predpisaniya_id', s.predpisaniya_id, 'qarz_yozildi', s.qarz_asos_id is not null, 'versiya', s.versiya,
      'men_laboratoriyaman', s.lab_kompaniya_id = p_kompaniya_id,
      'beruvchi_nom', (select nom from public.t2_kompaniya where id = s.kompaniya_id), 'lab_nom', (select nom from public.t2_kompaniya where id = s.lab_kompaniya_id)),
    'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('document_id', h.document_id, 'fayl', d.original_filename, 'mime', d.mime_type, 'olcham', d.size_bytes) order by h.id)
        from public.t2_tomon_murojaat_hujjat h join public.t2_document_registry d on d.id = h.document_id where h.murojaat_id = m.id), '[]'::jsonb));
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
                              'konstruksiya', n.konstruksiya, 'klass', n.klass, 'quyish_sana', n.quyish_sana, 'kub_soni', n.kub_soni, 'izoh', n.izoh, 'oraliq', n.oraliq,
                              'sinov7_id', n.sinov7_id, 'sinov7_natija', a.natija, 'sinov28_id', n.sinov28_id, 'sinov28_natija', b.natija) order by n.quyish_sana desc, n.id desc)
                             from (select * from public.t2_lab_namuna x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' order by x.quyish_sana desc, x.id desc limit 300) n
                             left join public.t2_lab_sinov_sorov a on a.murojaat_id = n.sinov7_id and a.lab_kompaniya_id = p_kompaniya_id
                             left join public.t2_lab_sinov_sorov b on b.murojaat_id = n.sinov28_id and b.lab_kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

create or replace function public.t2_lab_beton_fakt_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'natija', coalesce((
    with ob as (
      select distinct on (o.id) g.aloqa_id, o.id as obyekt_id, o.nom as obyekt_nom
        from public.t2_tomon_grant g
        join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
        join public.t2_obyekt o on o.kompaniya_id = g.beruvchi_kompaniya_id and o.holat = 'faol'
       where g.oluvchi_kompaniya_id = p_kompaniya_id and g.resurs = 'lab_protokol' and g.holat = 'faol'
         and lower(btrim(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end)) = 'laboratoriya'
         and public.t2_tomon_ruxsat_bor(p_kompaniya_id, g.beruvchi_kompaniya_id, 'lab_protokol', 'taqdim', o.id)
       order by o.id, g.aloqa_id limit 100),
    f as (
      -- versiya: tarix (fakt qatori id bo'yicha; t2_qator faqat ish nomi va birligi uchun)
      select ob.aloqa_id, ob.obyekt_id, ob.obyekt_nom, (k.sana)::date as sana, q.nom
        from ob
        join public.t2_akt k on k.obyekt_id = ob.obyekt_id and k.tur = 'fakt' and k.holat is distinct from 'bekor' and (k.sana)::date between current_date - 14 and current_date + 1
        join public.t2_akt_qator aq on aq.akt_id = k.id
        join public.t2_qator q on q.id = aq.qator_id and q.tur = 'bl'
       where q.nom ~* '(бетон|beton)' and q.nom !~* '(разборк|демонтаж|сборн|разруш|сверлен|пробивк|buzish|yig''ma)'
         and lower(replace(replace(coalesce(q.birlik, ''), ' ', ''), '³', '3')) ~ '^[0-9]*(м3|m3)$'
       group by ob.aloqa_id, ob.obyekt_id, ob.obyekt_nom, (k.sana)::date, q.nom
      having sum(aq.hajm) > 0)
    select jsonb_agg(jsonb_build_object('aloqa_id', z.aloqa_id, 'obyekt_id', z.obyekt_id, 'obyekt_nom', z.obyekt_nom, 'sana', z.sana, 'ish_nomi', left(z.nom, 300)) order by z.sana desc, z.obyekt_id, z.nom)
      from (select * from f
             where not exists (select 1 from public.t2_lab_namuna n where n.kompaniya_id = p_kompaniya_id and n.obyekt_id = f.obyekt_id and n.quyish_sana = f.sana and n.holat = 'faol')
             order by f.sana desc, f.obyekt_id, f.nom limit 20) z), '[]'::jsonb));
end $$;

comment on function public.t2_lab_beton_fakt_v1(bigint, bigint) is 'Laboratoriya: namunasi yozilmagan beton faktlari (hajmsiz, pulsiz). versiya: tarix.';
do $y$
declare d text;
begin
  d := pg_get_functiondef('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure);
  execute regexp_replace(d, '[^\n]*-- lab_laborant_v1\r?\n', '', 'g');
end $y$;
drop function if exists public._t2_lab_pul_korinadi(bigint, bigint, boolean);

alter table public.t2_lab_namuna drop column if exists qator_id, drop column if exists protokol7_id, drop column if exists protokol28_id;
alter table public.t2_lab_protokol drop column if exists aosr_avto, drop column if exists maydon;
drop index if exists public.t2_lab_protokol_bog_qator_idx;

-- Berilgan lab_sorov ruxsatlari yozuv sifatida qoladi, resurs yopilgani uchun ishlamaydi.
update public.t2_tomon_grant_shablon set faol = true where aloqa_turi = 'nazorat' and qabul_rol = 'laboratoriya' and resurs = 'obyekt_holat';
delete from public.t2_tomon_grant_shablon where qabul_rol = 'laboratoriya' and resurs = 'lab_sorov';
update public.t2_tomon_resurs set faol = false where kalit = 'lab_sorov';
commit;
