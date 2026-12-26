-- LAB «MOS EMAS» -> PREDPISANIYA QORALAMASI (egasi qarori): natija mos emas bo'lsa texnadzor nomidan predpisaniya endi YUBORILMAYDI.
-- U 'qoralama' holatida yaratiladi: faqat texnadzor ko'radi, protokol ma'lumoti va (reestrda saqlangan bo'lsa) fayli biriktiriladi,
-- hodisa yo'q, pudratchiga xabar bormaydi; texnadzorning o'ziga ilova ichida «tasdiq kutmoqda» xabari keladi. Texnadzor t2_tomon_murojaat_qaror_v1(..., 'tasdiqlash') qilsa 'ochiq' bo'ladi va yuboriladi; rad etsa 'bekor'.
-- AOSR tasdig'i qoralama turganda ham bloklanadi (oldingi himoya saqlanadi). Mavjud yuborilgan predpisaniyalar O'ZGARMAYDI.
-- Qaytarish: .rollback.sql (qoralamalar 'bekor' bo'ladi).

set local lock_timeout = '5s';

do $c$ declare r record; begin
  for r in select conname from pg_constraint where conrelid = 'public.t2_tomon_murojaat'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%yopildi%' loop
    execute format('alter table public.t2_tomon_murojaat drop constraint %I', r.conname);
  end loop;
end $c$;
alter table public.t2_tomon_murojaat add constraint t2_tomon_murojaat_holat_check check (holat in ('qoralama', 'ochiq', 'bajarildi', 'yopildi', 'bekor'));
drop index if exists public.t2_tomon_murojaat_lab_ochiq_uq;
create unique index t2_tomon_murojaat_lab_ochiq_uq on public.t2_tomon_murojaat (lab_protokol_id) where lab_protokol_id is not null and holat in ('qoralama', 'ochiq', 'bajarildi');


create or replace function public._t2_tomon_lab_fayl_biriktir_v1(p_murojaat_id bigint, p_protokol_id bigint, p_actor_id bigint) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_lab_protokol; v_doc bigint; v_bor boolean;
begin
  select * into p from public.t2_lab_protokol where id = p_protokol_id;
  if not found or p.fayl_document_id is null or p.fayl_document_id !~ '^[0-9]{1,18}$' then return false; end if;
  -- faqat protokol egasining o'z, to'liq saqlangan hujjati. raund = 0: pudratchining «Bajarildi» foto-daliliga sanalmaydi.
  select d.id into v_doc from public.t2_document_registry d
   where d.id = p.fayl_document_id::bigint and d.kompaniya_id = p.kompaniya_id and d.canonical_storage_status = 'stored';
  if v_doc is null then return false; end if;
  insert into public.t2_tomon_murojaat_hujjat (murojaat_id, document_id, kompaniya_id, raund, actor_id)
  values (p_murojaat_id, v_doc, p.kompaniya_id, 0, p_actor_id) on conflict do nothing;
  select exists (select 1 from public.t2_tomon_murojaat_hujjat h where h.murojaat_id = p_murojaat_id and h.document_id = v_doc) into v_bor;
  return v_bor;
end $$;

create or replace function public._t2_tomon_lab_nomos_v1(p_protokol_id bigint) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_lab_protokol; a public.t2_tomon_aloqa; v_tex bigint; v_actor bigint; v_aosr bigint; v_qator bigint; v_id bigint; v_m public.t2_tomon_murojaat;
begin
  select * into p from public.t2_lab_protokol where id = p_protokol_id;
  if not found or p.holat is distinct from 'faol' or p.natija is distinct from 'mos_emas' then return null; end if;
  if exists (select 1 from public.t2_lab_sinov_sorov s where s.mirror_protokol_id = p.id) then return null; end if;
  select b.aosr_id, b.qator_id into v_aosr, v_qator from public.t2_lab_protokol_bog b where b.protokol_id = p.id order by (b.qator_id is not null) desc, b.id limit 1;
  select * into v_m from public.t2_tomon_murojaat m where m.lab_protokol_id = p.id and m.holat in ('qoralama', 'ochiq', 'bajarildi');
  if found then
    update public.t2_tomon_murojaat set aosr_id = coalesce(aosr_id, v_aosr), qator_id = coalesce(qator_id, v_qator), yangilandi = now()
     where id = v_m.id and (aosr_id is null or qator_id is null) and (v_aosr is not null or v_qator is not null);
    if v_m.holat = 'qoralama' then perform public._t2_tomon_lab_fayl_biriktir_v1(v_m.id, p.id, v_m.beruvchi_actor_id); end if;
    return v_m.id;
  end if;
  select * into a from public.t2_tomon_aloqa x
   where x.holat = 'faol' and ((x.taklif_kompaniya_id = p.kompaniya_id and lower(x.qabul_rol) = 'texnadzor') or (x.qabul_kompaniya_id = p.kompaniya_id and lower(x.taklif_rol) = 'texnadzor'))
   order by x.id limit 1;
  if not found then return null; end if;
  v_tex := public._t2_tomon_qarshi(a, p.kompaniya_id);
  if not public.t2_tomon_ruxsat_bor(v_tex, p.kompaniya_id, 'obyekt_holat', 'korish', p.obyekt_id) then return null; end if;
  select z.foydalanuvchi_id into v_actor from public.t2_azolik z
   where z.kompaniya_id = v_tex and z.holat = 'faol' and z.rol in ('inspektor', 'boss', 'rahbar', 'director', 'admin') order by z.foydalanuvchi_id limit 1;
  if v_actor is null then return null; end if;
  insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, joy, sarlavha, matn, muhimlik, muddat, beruvchi_actor_id,
                                        operation_id, aosr_id, qator_id, lab_protokol_id, manba, holat)
  values (a.id, 'predpisaniya', v_tex, p.kompaniya_id, p.obyekt_id, p.konstruksiya, left('Sinov natijasi mos emas: № ' || p.raqam, 200),
          left('Laboratoriya protokoli № ' || p.raqam || coalesce(' (' || to_char(p.sana, 'DD.MM.YYYY') || ')', '') || ' — «mos emas». Sinov turi: ' || coalesce(p.sinov_turi, '—')
               || coalesce('. Marka: ' || nullif(btrim(p.marka), ''), '') || coalesce('. Konstruksiya: ' || nullif(btrim(p.konstruksiya), ''), '')
               || coalesce('. Laboratoriya izohi: ' || nullif(btrim(p.izoh), ''), '') || '. Qayta sinov yoki tuzatish va foto-dalil kerak.', 4000), 'kritik', current_date + 3, v_actor,
          md5('lab_avto:' || p.id)::uuid, v_aosr, v_qator, p.id, 'lab_avto', 'qoralama')
  on conflict do nothing returning id into v_id;
  if v_id is null then return null; end if;
  -- QORALAMA: hodisa (demak bildirishnoma) YO'Q - texnadzor tasdiqlamaguncha uning nomidan hech narsa yuborilmaydi.
  perform public._t2_tomon_lab_fayl_biriktir_v1(v_id, p.id, v_actor);
  -- Ilova ichidagi xabar FAQAT texnadzor kompaniyasiga (mavjud outbox, 'tomon.murojaat%' ruxsat qoidasi). Xato protokol saqlanishini buzmaydi.
  begin
    perform public.t2_outbox_yoz(v_tex, 'tomon.murojaat_qoralama', 't2_tomon_murojaat', v_id, jsonb_build_object('murojaat_id', v_id), null,
      md5('lab_qoralama:' || p.id)::uuid, null, null, array[v_tex], '{}'::bigint[]);
  exception when others then
    raise warning 'T2_OUTBOX: lab qoralama % xabari yozilmadi: %', v_id, sqlerrm;
  end;
  return v_id;
end $$;

create or replace function public._t2_tomon_murojaat_olish(p_id bigint, p_kompaniya_id bigint, p_faol_aloqa boolean)
returns public.t2_tomon_murojaat language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m public.t2_tomon_murojaat;
begin
  select * into m from public.t2_tomon_murojaat where id = p_id and (beruvchi_kompaniya_id = p_kompaniya_id or ijrochi_kompaniya_id = p_kompaniya_id);
  if not found then return null; end if;
  if p_faol_aloqa and not exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and a.holat = 'faol') then return null; end if;
  -- qoralama qarshi tomonga mavjud emas
  if m.holat = 'qoralama' and m.beruvchi_kompaniya_id <> p_kompaniya_id then return null; end if;
  return m;
end $$;

create or replace function public.t2_tomon_murojaat_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_yonalish text, p_holat text, p_aloqa_id bigint, p_limit integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300);
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) into v from (
    select jsonb_build_object('id', m.id, 'aloqa_id', m.aloqa_id, 'turi', m.turi, 'sarlavha', m.sarlavha, 'muhimlik', m.muhimlik, 'muddat', m.muddat, 'holat', m.holat, 'raund', m.raund,
      'menga', m.ijrochi_kompaniya_id = p_kompaniya_id,
      'qarshi_nom', (select k.nom from public.t2_kompaniya k where k.id = case when m.ijrochi_kompaniya_id = p_kompaniya_id then m.beruvchi_kompaniya_id else m.ijrochi_kompaniya_id end),
      'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = m.obyekt_id), 'yaratildi', m.yaratildi, 'yangilandi', m.yangilandi,
      'kechikkan', m.muddat is not null and m.muddat < current_date and m.holat in ('ochiq')) x
      from public.t2_tomon_murojaat m
     where ((p_yonalish = 'menga' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish = 'mendan' and m.beruvchi_kompaniya_id = p_kompaniya_id)
         or (coalesce(p_yonalish, '') not in ('menga','mendan') and (m.ijrochi_kompaniya_id = p_kompaniya_id or m.beruvchi_kompaniya_id = p_kompaniya_id)))
       and (p_holat is null or p_holat = '' or m.holat = p_holat) and (p_aloqa_id is null or m.aloqa_id = p_aloqa_id)
       and (m.holat <> 'qoralama' or m.beruvchi_kompaniya_id = p_kompaniya_id)
     order by m.id desc limit v_lim
  ) s;
  return v;
end $$;

create or replace function public.t2_tomon_eslatmalar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_yonalish text default null,
  p_holat text default null, p_obyekt_id bigint default null, p_qator_id bigint default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 200); v_list jsonb; v_jami jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_yonalish is not null and p_yonalish not in ('menga', 'mendan') then return jsonb_build_object('ok', false, 'code', 'YONALISH', 'error', 'yonalish: menga | mendan'); end if;
  if p_holat is not null and p_holat not in ('ochiq', 'bajarildi', 'yopildi') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'holat: ochiq | bajarildi | yopildi'); end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]'::jsonb) into v_list from (
    select m.id, m.turi, m.sarlavha, m.matn, m.muhimlik, m.muddat, m.holat, m.raund, m.obyekt_id, m.joy, m.qator_id, m.aosr_id, m.manba,
           (m.ijrochi_kompaniya_id = p_kompaniya_id) as menga,
           (m.holat = 'ochiq' and m.muddat is not null and m.muddat < current_date) as kechikkan,
           q.kod as qator_kod, q.nom as qator_nom,
           (select count(*)::int from public.t2_tomon_murojaat_hujjat h where h.murojaat_id = m.id) as foto_soni,
           m.javob_matn, m.yopish_izoh, m.yaratildi
      from public.t2_tomon_murojaat m
      join public.t2_tomon_aloqa a on a.id = m.aloqa_id and a.holat = 'faol'
      left join public.t2_qator q on q.id = m.qator_id                                         -- versiya: tarix (nom ko'rsatish)
     where m.turi in ('remark', 'predpisaniya') and m.holat <> 'bekor'
       and (m.holat <> 'qoralama' or m.beruvchi_kompaniya_id = p_kompaniya_id)
       and ((p_yonalish is null and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id))
            or (p_yonalish = 'menga' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish = 'mendan' and m.beruvchi_kompaniya_id = p_kompaniya_id))
       and (p_holat is null or m.holat = p_holat) and (p_obyekt_id is null or m.obyekt_id = p_obyekt_id) and (p_qator_id is null or m.qator_id = p_qator_id)
     order by m.id desc limit v_lim) x;
  select jsonb_build_object('ochiq', count(*) filter (where m.holat = 'ochiq'), 'tekshirishda', count(*) filter (where m.holat = 'bajarildi'),
         'kritik', count(*) filter (where m.holat in ('ochiq', 'bajarildi') and m.muhimlik = 'kritik'),
         'kechikkan', count(*) filter (where m.holat = 'ochiq' and m.muddat is not null and m.muddat < current_date)) into v_jami
    from public.t2_tomon_murojaat m join public.t2_tomon_aloqa a on a.id = m.aloqa_id and a.holat = 'faol'
   where m.turi in ('remark', 'predpisaniya') and m.holat in ('ochiq', 'bajarildi') and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id);
  return jsonb_build_object('ok', true, 'jami', v_jami, 'eslatmalar', v_list);
end $$;

comment on function public.t2_tomon_eslatmalar_v1(bigint, bigint, text, text, bigint, bigint, integer) is
  'versiya: tarix. Faqat o''z kompaniyam yozgan yoki menga qaratilgan eslatmalar (faol aloqa); qoralama faqat beruvchiga.';

create or replace function public.t2_aosr_remarklar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'aosr_id', p_aosr_id,
    'remarklar', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'turi', m.turi, 'sarlavha', m.sarlavha, 'matn', m.matn, 'muhimlik', m.muhimlik, 'muddat', m.muddat,
        'holat', m.holat, 'raund', m.raund, 'taqdim_id', m.taqdim_id, 'javob_matn', m.javob_matn, 'yopish_izoh', m.yopish_izoh, 'yaratildi', m.yaratildi,
        'menga', m.ijrochi_kompaniya_id = p_kompaniya_id, 'kechikkan', m.muddat is not null and m.muddat < current_date and m.holat = 'ochiq') order by m.id)
      from public.t2_tomon_murojaat m where m.aosr_id = p_aosr_id and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)
        and (m.holat <> 'qoralama' or m.beruvchi_kompaniya_id = p_kompaniya_id)), '[]'::jsonb),
    'ochiq', (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = p_aosr_id and m.holat = 'ochiq' and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)),
    'tekshirishda', (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = p_aosr_id and m.holat = 'bajarildi' and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)));
end $$;

create or replace function public._t2_aosr_tasdiq_qorovul() returns trigger
language plpgsql as $$
declare v jsonb;
begin
  if new.holat = 'tasdiqlangan' and (tg_op = 'INSERT' or old.holat is distinct from 'tasdiqlangan') then
    if coalesce(current_setting('t2.aosr_tasdiq', true), '') <> '1' then
      raise exception 'AOSR_TASDIQ_BOSHQA_TOMON: tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa - qogoz)'
        using errcode = '42501';
    end if;
    if exists (select 1 from public.t2_tomon_murojaat m where m.aosr_id = new.id and m.holat in ('qoralama', 'ochiq', 'bajarildi')) then
      raise exception 'AOSR_REMARK_OCHIQ: akt bo''yicha yopilmagan remark bor - avval remarklarni yoping';
    end if;
    v := public._t2_lab_aosr_holat(new.id);
    if jsonb_array_length(v -> 'nomos') > 0 then
      raise exception 'AOSR_LAB_MOS_EMAS: majburiy sinov natijasi mos emas yoki noma''lum (%) - qayta sinovdan mos chiqmaguncha akt tasdiqlanmaydi',
        (v -> 'nomos' -> 0 ->> 'nom') using errcode = '23514';
    end if;
    if jsonb_array_length(v -> 'kutilmoqda') > 0 then
      raise exception 'AOSR_LAB_KUTILMOQDA: sinov natijasi kutilmoqda (%) - protokol kelmaguncha akt tasdiqlanmaydi',
        (v -> 'kutilmoqda' -> 0 ->> 'nom') using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create or replace function public.t2_tomon_murojaat_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_qaror text, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_tomon_murojaat;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'murojaat');
  select * into m from public.t2_tomon_murojaat where id = p_id for update;
  if not found or m.beruvchi_kompaniya_id <> p_kompaniya_id or public._t2_tomon_murojaat_olish(p_id, p_kompaniya_id, true) is null then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Murojaat topilmadi');
  end if;
  if p_qaror = 'tasdiqlash' then
    if m.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat qoralama tasdiqlanadi'); end if;
    if m.lab_protokol_id is not null then
      if not exists (select 1 from public.t2_lab_protokol p where p.id = m.lab_protokol_id and p.holat = 'faol' and p.natija = 'mos_emas') then
        return jsonb_build_object('ok', false, 'code', 'PROTOKOL_OZGARGAN', 'error', 'Laboratoriya protokoli o''zgargan yoki bekor qilingan - qoralamani bekor qiling');
      end if;
      perform public._t2_tomon_lab_fayl_biriktir_v1(m.id, m.lab_protokol_id, p_actor_id);
    end if;
    update public.t2_tomon_murojaat set holat = 'ochiq', beruvchi_actor_id = p_actor_id, muddat = greatest(muddat, current_date + 3), versiya = versiya + 1, yangilandi = now() where id = m.id;
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
    values (m.aloqa_id, m.id, p_kompaniya_id, p_actor_id, 'murojaat', m.sarlavha, jsonb_build_object('turi', m.turi, 'muhimlik', m.muhimlik, 'manba', m.manba, 'protokol_id', m.lab_protokol_id));
    return jsonb_build_object('ok', true, 'id', m.id, 'holat', 'ochiq');
  end if;
  if m.holat <> 'bajarildi' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat bajarildi deb belgilangan murojaat yopiladi yoki qayta ochiladi'); end if;
  if p_qaror = 'yopish' then
    update public.t2_tomon_murojaat set holat = 'yopildi', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(), yopish_izoh = nullif(btrim(coalesce(p_izoh, '')), ''), versiya = versiya + 1, yangilandi = now() where id = m.id;
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn) values (m.aloqa_id, m.id, p_kompaniya_id, p_actor_id, 'murojaat_yopildi', nullif(btrim(coalesce(p_izoh, '')), ''));
    return jsonb_build_object('ok', true, 'id', m.id, 'holat', 'yopildi');
  elsif p_qaror = 'qayta_ochish' then
    if length(btrim(coalesce(p_izoh, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Qayta ochish sababini yozing'); end if;
    update public.t2_tomon_murojaat set holat = 'ochiq', raund = raund + 1, versiya = versiya + 1, yangilandi = now() where id = m.id;
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta) values (m.aloqa_id, m.id, p_kompaniya_id, p_actor_id, 'murojaat_qayta', btrim(p_izoh), jsonb_build_object('raund', m.raund + 1));
    return jsonb_build_object('ok', true, 'id', m.id, 'holat', 'ochiq', 'raund', m.raund + 1);
  end if;
  return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI', 'error', 'qaror: tasdiqlash | yopish | qayta_ochish');
end $$;

create or replace function public.t2_tomon_murojaat_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_sabab text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_tomon_murojaat;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'murojaat');
  select * into m from public.t2_tomon_murojaat where id = p_id for update;
  if not found or m.beruvchi_kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Murojaat topilmadi'); end if;
  if m.holat not in ('ochiq', 'qoralama') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat ochiq murojaatni bekor qilish mumkin'); end if;
  update public.t2_tomon_murojaat set holat = 'bekor', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(), yopish_izoh = nullif(btrim(coalesce(p_sabab, '')), ''), versiya = versiya + 1, yangilandi = now() where id = m.id;
  if m.holat <> 'qoralama' then   -- qoralama yuborilmagan: qarshi tomonga xabar ham bormaydi
  insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn) values (m.aloqa_id, m.id, p_kompaniya_id, p_actor_id, 'murojaat_bekor', nullif(btrim(coalesce(p_sabab, '')), ''));
  end if;
  return jsonb_build_object('ok', true, 'id', m.id, 'holat', 'bekor');
end $$;

revoke all on function public._t2_tomon_lab_fayl_biriktir_v1(bigint, bigint, bigint) from public, anon, authenticated;
do $g$ declare f text; begin
  foreach f in array array['_t2_tomon_lab_nomos_v1(bigint)', '_t2_tomon_murojaat_olish(bigint,bigint,boolean)', 't2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)',
    't2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', 't2_aosr_remarklar_v1(bigint,bigint,bigint)',
    't2_tomon_murojaat_qaror_v1(bigint,bigint,bigint,text,text)', 't2_tomon_murojaat_bekor_v1(bigint,bigint,bigint,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
