-- 20270303205500_t2_lab_tashabbus_qabul_v1 - SO'RALMAGAN laboratoriya protokoli pudratchi qabul qilguncha АОСР ni to'xtatmaydi.
-- ILGARI: tashqi laboratoriya hech kim so'ramagan sinovga «mos emas» protokol yuklab istalgan aktni to'xtatardi (LAB_MOS_EMAS, ochiq predpisaniya), pudratchi protokolni rad etsa ham ochilmasdi.
-- ENDI: laboratoriya O'ZI boshlagan (tashabbus) «mos emas» yoki «noma'lum» protokol aktga faqat pudratchi AYNAN SHU natijani qabul qilgach bog'lanadi.
--   Rad etilsa aktdan uziladi va o'zi qayta ilova bo'lmaydi; rad etilgan «mos» qayta sinov asl «mos emas» ni ham yopmaydi. Protokol, predpisaniya va rad tarixi o'chmaydi.
--   Laboratoriya yuborgan yoki qabul qilingan protokolni keyin o'zgartirsa, eski taqdim qaytarib olinadi va YANGISI o'zi ochiladi: pudratchi o'zgarganini ko'radi va qaror qiladi.
--   Qabul qilingan yomon natija shu orada ham to'saveradi (qabul_natija ustuni), «mos» deb qabul qilingani esa yangi qabulgacha to'smaydi. Qaytarib olingan qayta sinov aslini ochmaydi.
-- PUDRATCHI SO'RAGAN sinov (so'rovga javob) qoidasi O'ZGARMAYDI: natija darhol majburiy. Mavjud qatorlarda faqat yangi ustun to'ladi. PUL YO'Q. TALAB: 20270303203000. Prodga QO'LLANMAGAN.
begin;
set local lock_timeout = '3s';

do $$ begin
  if to_regprocedure('public._t2_lab_aosr_ula(bigint,bigint)') is null then raise exception 'TALAB: 20270303203000_t2_lab_laborant_v1'; end if;
end $$;

alter table public.t2_lab_sinov_sorov add column if not exists qabul_natija text;
comment on column public.t2_lab_sinov_sorov.qabul_natija is 'So''ralmagan protokol: pudratchi oxirgi marta qabul qilgan natija. null - hali qabul qilinmagan.';
update public.t2_lab_sinov_sorov s set qabul_natija = q.snapshot->>'natija' from public.t2_tomon_taqdim q
 where s.tashabbus and s.qabul_natija is null and q.id = s.taqdim_id and q.holat = 'qabul';

-- Natija shu holatda bog'laydigan akt; so'ralmagan va yomon natijasi hali qabul qilinmaganda null.
create or replace function public._t2_lab_aosr_majburiy_v1(p_murojaat_id bigint, p_natija text) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select s.aosr_id from public.t2_lab_sinov_sorov s
   where s.murojaat_id = p_murojaat_id and (not coalesce(s.tashabbus, false)
     or (p_natija in ('mos_emas', 'nomalum') and s.qabul_natija in ('mos_emas', 'nomalum')))
$$;
create or replace function public._t2_lab_protokol_rad_v1(p_taqdim_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_tomon_taqdim q where q.id = p_taqdim_id and q.holat in ('rad', 'qaytarilgan'))
$$;

-- Tomonlar domenining nomli yozuvlari: laboratoriya funksiyalari taqdim va murojaat jadvaliga o'zi yozmaydi.
create or replace function public._t2_tomon_taqdim_eskirdi_v1(p_taqdim_id bigint, p_kompaniya_id bigint, p_actor_id bigint, p_matn text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_aloqa bigint;
begin
  update public.t2_tomon_taqdim set holat = 'qaytarilgan', versiya = versiya + 1, yangilandi = now()
   where id = p_taqdim_id and holat in ('yuborilgan', 'ko_rilmoqda', 'qabul') returning aloqa_id into v_aloqa;
  if not found then return; end if;
  perform public._t2_tomon_hodisa_yoz(v_aloqa, p_taqdim_id, p_kompaniya_id, p_actor_id, 'qaytarish', p_matn);
end $$;
create or replace function public._t2_tomon_murojaat_akt_v1(p_id bigint, p_eski bigint, p_yangi bigint) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.t2_tomon_murojaat set aosr_id = p_yangi, yangilandi = now()
   where id = p_id and aosr_id is not distinct from p_eski and holat in ('qoralama', 'ochiq', 'bajarildi')
$$;

-- Topshirilgan protokol o'zgardi: eski taqdim qaytarib olinadi, yangisi ochiladi (tuzatishga qaytarilgani o'z yo'li bilan qayta yuboriladi).
create or replace function public._t2_lab_protokol_ozgardi_v1(p_murojaat_id bigint, p_actor_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; q public.t2_tomon_taqdim;
begin
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id for update;
  if not found or not coalesce(s.tashabbus, false) or s.taqdim_id is null then return; end if;
  select * into q from public.t2_tomon_taqdim where id = s.taqdim_id for update;
  if q.holat not in ('yuborilgan', 'ko_rilmoqda', 'qabul') then return; end if;
  if jsonb_build_object('n', q.snapshot->'natija', 'r', q.snapshot->'protokol_raqam', 's', q.snapshot->'protokol_sana', 'm', q.snapshot->'maydon', 'x', q.snapshot->'xulosa')
       = jsonb_build_object('n', s.natija, 'r', s.protokol_raqam, 's', s.protokol_sana, 'm', s.maydon, 'x', s.xulosa)
     and jsonb_array_length(coalesce(q.snapshot->'hujjatlar', '[]'::jsonb)) = (select count(*) from public.t2_tomon_murojaat_hujjat h join public.t2_document_registry d on d.id = h.document_id where h.murojaat_id = s.murojaat_id) then return; end if;
  update public.t2_lab_sinov_sorov set taqdim_id = null where murojaat_id = s.murojaat_id;
  perform public._t2_tomon_taqdim_eskirdi_v1(q.id, s.lab_kompaniya_id, p_actor_id, 'Laboratoriya protokolni o‘zgartirdi');
  perform public._t2_lab_taqdim_yoz(s.murojaat_id, p_actor_id, 'Protokol o‘zgardi: qayta ko‘rib chiqing', null, q.id);
end $$;

-- Amaldagi tanalarga faqat shu shartlar qo'shiladi; rollback ularni aynan qaytaradi.
do $do$
declare r record; d text;
begin
  for r in select * from (values
    ('public._t2_lab_aosr_holat(bigint)', $s$and s.majburiy and s.natija in ('mos_emas', 'nomalum')$s$, $s$and s.majburiy and s.natija in ('mos_emas', 'nomalum') and public._t2_lab_aosr_majburiy_v1(s.murojaat_id, s.natija) is not null$s$),
    ('public._t2_lab_aosr_holat(bigint)', $s$and rm.holat <> 'bekor')$s$, $s$and rm.holat <> 'bekor' and not public._t2_lab_protokol_rad_v1(r.taqdim_id))$s$),
    ('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])', $s$  if s.aosr_id is not null then insert into public.t2_lab_protokol_bog$s$, $s$  if s.aosr_id is not null and (v_natija = 'mos' or public._t2_lab_aosr_majburiy_v1(s.murojaat_id, v_natija) is not null) then insert into public.t2_lab_protokol_bog$s$),
    ('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])', $s$current_date + 7), p_actor_id, s.aosr_id)$s$, $s$current_date + 7), p_actor_id, public._t2_lab_aosr_majburiy_v1(s.murojaat_id, v_natija))$s$),
    ('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])', $s$  return jsonb_build_object('ok', true, 'id', m.id, 'natija', v_natija,$s$, $s$  perform public._t2_lab_protokol_ozgardi_v1(s.murojaat_id, p_actor_id);
  return jsonb_build_object('ok', true, 'id', m.id, 'natija', v_natija,$s$),
    ('public._t2_lab_aosr_ula(bigint,bigint)', $s$or p.natija <> 'mos' or exists$s$, $s$or p.natija <> 'mos' or exists (select 1 from public.t2_lab_sinov_sorov s where s.mirror_protokol_id = p.id and public._t2_lab_protokol_rad_v1(s.taqdim_id)) or exists$s$)
  ) t(fn, eski, yangi) loop
    d := pg_get_functiondef(r.fn::regprocedure);
    if position(r.yangi in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'KUTILMAGAN_TANA: %', r.fn; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $do$;

-- Pudratchi qarori: qabul - natija aktga bog'lanadi; rad (yoki laboratoriya qaytarib olsa) - uziladi, oldin qabul qilingan yomon natija esa qoladi. Imzolangan yoki yuborilgan aktning ilovasi o'zgarmaydi.
create or replace function public._t2_lab_tashabbus_qaror_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; v_a bigint;
begin
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = new.manba_id and taqdim_id = new.id and tashabbus for update;
  if not found then return new; end if;
  if new.holat = 'qabul' then
    update public.t2_lab_sinov_sorov set qabul_natija = new.snapshot->>'natija' where murojaat_id = s.murojaat_id;
  end if;
  if s.aosr_id is null then return new; end if;
  if new.holat = 'qabul' then
    v_a := case when s.natija in ('mos_emas', 'nomalum') then public._t2_lab_aosr_majburiy_v1(s.murojaat_id, s.natija) end;
    if v_a is null then return new; end if;
    perform public._t2_tomon_murojaat_akt_v1(s.predpisaniya_id, null, v_a);
    if public._t2_lab_aosr_ochiq(v_a, false) then
      insert into public.t2_lab_protokol_bog (kompaniya_id, protokol_id, aosr_id)
      select s.kompaniya_id, s.mirror_protokol_id, v_a where s.mirror_protokol_id is not null and not exists (select 1 from public.t2_lab_protokol_bog b where b.protokol_id = s.mirror_protokol_id and b.aosr_id = v_a);
    end if;
  elsif s.natija = 'mos' or public._t2_lab_aosr_majburiy_v1(s.murojaat_id, s.natija) is null then
    perform public._t2_tomon_murojaat_akt_v1(s.predpisaniya_id, s.aosr_id, null);
    if public._t2_lab_aosr_ochiq(s.aosr_id, false) then
      delete from public.t2_lab_protokol_bog where protokol_id = s.mirror_protokol_id and aosr_id = s.aosr_id;
      update public.t2_lab_sinov_sorov set aosr_id = null, yangilandi = now() where murojaat_id = s.murojaat_id;
    end if;
    perform public.t2_audit_yoz(s.kompaniya_id, 'lab_protokol_ilova_uz', 'laboratoriya', s.obyekt_id, format('protokol=%s aosr=%s %s', s.mirror_protokol_id, s.aosr_id, new.holat), 'actor:' || coalesce(case when new.holat = 'rad' then new.qaror_actor_id else new.taqdim_actor_id end, 0), null);
  end if;
  return new;
end $$;
drop trigger if exists t2_lab_tashabbus_qaror on public.t2_tomon_taqdim;
create trigger t2_lab_tashabbus_qaror after update of holat on public.t2_tomon_taqdim for each row
  when (new.manba_jadval = 't2_lab_sinov_sorov' and new.holat in ('qabul', 'rad', 'qaytarilgan') and old.holat is distinct from new.holat) execute function public._t2_lab_tashabbus_qaror_v1();

do $g$
declare f text;
begin
  foreach f in array array['_t2_lab_aosr_majburiy_v1(bigint,text)', '_t2_lab_protokol_rad_v1(bigint)', '_t2_lab_protokol_ozgardi_v1(bigint,bigint)', '_t2_lab_tashabbus_qaror_v1()',
    '_t2_tomon_taqdim_eskirdi_v1(bigint,bigint,bigint,text)', '_t2_tomon_murojaat_akt_v1(bigint,bigint,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
notify pgrst, 'reload schema';
commit;
