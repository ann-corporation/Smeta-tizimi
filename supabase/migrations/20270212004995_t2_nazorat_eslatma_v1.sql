-- 20270212004995 - TEXNADZOR ESLATMASI (remark) sikli: smeta qatoriga bog'lash, foto atomik, F-2 qoralamasiga QIZIL BAYROQ (faqat ogohlantirish),
-- qo'lda kiritilgan laboratoriya protokoli «mos emas» bo'lsa avtomatik remark. QO'LLANMAYDI (egasi tasdiqlaydi). Prodga yozilmaydi.
--
-- MAVJUD mexanizmlar QAYTA ISHLATILADI (parallel jadval/pochta/fayl ombori YO'Q):
--   * eslatma = t2_tomon_murojaat (turi remark | predpisaniya): obyekt, joy, muhimlik (past|oddiy|yuqori|kritik), muddat, ochiq -> bajarildi (foto bilan)
--     -> yopildi | qayta_ochish (raund), o'zgarmas jurnal t2_tomon_hodisa; yopish/qayta ochish/javob - mavjud t2_tomon_murojaat_javob_v1 / _qaror_v1;
--   * foto = t2_document_registry (R2) + t2_tomon_murojaat_hujjat (nusxalanmaydi);
--   * RFI (savol) va mualliflik remarki, chizma revizyasi chiqarish + qabul/qaytarish (transmittal) = 20261214200000 (t2_chizma_*, taqdim, qaror) - bu yerda TEGILMAYDI;
--   * laboratoriya: t2_lab_protokol + t2_lab_protokol_bog (АОСР va smeta qatoriga, mos | mos_emas), lab oqimida «mos emas» -> predpisaniya = 20270204000300;
--   * kompaniyalararo ko'rinish = faol t2_tomon_aloqa (taklif kodi/bitim orqali ulangan); bildirishnoma = t2_tomon_hodisa -> t2_outbox -> t2_bildirishnoma (mavjud trigger).
-- YANGI: (1) murojaat.qator_id (eslatma smeta qatoriga), lab_protokol_id, manba; (2) t2_tomon_eslatma_yoz_v1 - eslatma + foto BIR tranzaksiyada;
--   (3) t2_tomon_eslatmalar_v1 - faqat O'Z kompaniyam yozgan/menga qaratilgan eslatmalar; (4) t2_f2_eslatma_bayroq_v1 - F-2 qoralamasi uchun ochiq KRITIK
--   eslatma bayrog'i (faqat o'qish: summa, hajm, holat O'ZGARMAYDI, F-2 ni to'smaydi); (5) qo'lda protokol «mos emas» -> avtomatik predpisaniya (texnadzor aloqasi bo'lsa).
-- Pul: bu migratsiya summa hisoblamaydi va o'qimaydi. F-2/akt hisobiga tegilmaydi. versiya: tarix (t2_qator faqat id bo'yicha tegishlilik/nom uchun o'qiladi).
-- Hajm: murojaatga 3 nullable ustun; 2 qisman indeks. Faqat additiv. Rollback: *.rollback.sql. Acceptance: *.acceptance.sql.
begin;
set local lock_timeout = '3s';

-- 1. Ustunlar va indekslar -----------------------------------------------------------------------------------------------------
alter table public.t2_tomon_murojaat
  add column if not exists qator_id bigint references public.t2_qator(id) on delete set null,
  add column if not exists lab_protokol_id bigint references public.t2_lab_protokol(id) on delete set null,
  add column if not exists manba text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.t2_tomon_murojaat'::regclass and conname = 't2_tomon_murojaat_manba_check') then
    alter table public.t2_tomon_murojaat add constraint t2_tomon_murojaat_manba_check check (manba is null or manba = 'lab_avto');
  end if;
end $$;
create index if not exists t2_tomon_murojaat_qator_idx on public.t2_tomon_murojaat (qator_id, holat) where qator_id is not null;
create index if not exists t2_tomon_murojaat_kritik_idx on public.t2_tomon_murojaat (ijrochi_kompaniya_id, obyekt_id) where muhimlik = 'kritik' and holat in ('ochiq', 'bajarildi');
-- Bitta protokolga bitta ochiq avtomatik eslatma (qayta urinishda takror yaratilmaydi).
create unique index if not exists t2_tomon_murojaat_lab_ochiq_uq on public.t2_tomon_murojaat (lab_protokol_id) where lab_protokol_id is not null and holat in ('ochiq', 'bajarildi');

-- 2. Eslatma yozish: remark/predpisaniya + smeta qatori + foto ATOMIK (xato bo'lsa hech narsa saqlanmaydi) ----------------------------
create or replace function public.t2_tomon_eslatma_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_turi text, p_sarlavha text, p_matn text, p_muhimlik text, p_muddat date,
  p_obyekt_id bigint, p_qator_id bigint, p_joy text, p_document_ids bigint[], p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; m public.t2_tomon_murojaat; v_ob bigint := p_obyekt_id; v_qob bigint; v_son integer := 0;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED', 'error', 'operation_id kerak'); end if;
  if p_turi is null or p_turi not in ('remark', 'predpisaniya') then
    return jsonb_build_object('ok', false, 'code', 'TUR_YOQ', 'error', 'Eslatma turi: remark | predpisaniya');
  end if;
  if coalesce(array_length(p_document_ids, 1), 0) > 20 then
    return jsonb_build_object('ok', false, 'code', 'FOTO_KOP', 'error', 'Ko''pi bilan 20 ta foto/fayl');
  end if;
  if p_qator_id is not null then
    select q.obyekt_id into v_qob from public.t2_qator q where q.id = p_qator_id;   -- versiya: tarix (faqat tegishlilik)
    if v_qob is null or (v_ob is not null and v_ob <> v_qob) then
      return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ', 'error', 'Smeta qatori topilmadi yoki tanlangan obyektga tegishli emas');
    end if;
    v_ob := v_qob;
  end if;
  r := public.t2_tomon_murojaat_yarat_v1(p_actor_id, p_kompaniya_id, p_aloqa_id, p_turi, p_sarlavha, p_matn, p_muhimlik, p_muddat, v_ob, p_joy, p_operation_id);
  if coalesce((r ->> 'ok')::boolean, false) is not true or coalesce((r ->> 'qayta')::boolean, false) then return r; end if;
  select * into m from public.t2_tomon_murojaat where id = (r ->> 'id')::bigint for update;
  if p_qator_id is not null then update public.t2_tomon_murojaat set qator_id = p_qator_id where id = m.id; end if;
  -- Foto FAQAT yozuvchining o'z kompaniyasiniki va to'liq saqlangan bo'lishi shart (aks holda butun amal bekor).
  v_son := public._t2_tomon_dalil_biriktir(m, p_kompaniya_id, p_actor_id, p_document_ids);
  return r || jsonb_build_object('qator_id', p_qator_id, 'foto_soni', v_son);
end $$;

-- 3. Eslatmalar ro'yxati: FAQAT o'z kompaniyam yozgan (mendan) yoki menga qaratilgan (menga); faol aloqa; boshqa tomon yozuvlari ko'rinmaydi ---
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

-- 4. F-2 qoralamasi uchun QIZIL BAYROQ: ochiq (ochiq | bajarildi=texnadzor tekshiruvi kutilmoqda) KRITIK eslatmalar. FAQAT O'QISH:
--    F-2 summasi, hajmi, holati va tasdiq zanjiri o'zgarmaydi va to'smaydi (egasi: ogohlantirish bloklamaydi). Faqat o'z kompaniyamga ko'rinadigan eslatmalar.
create or replace function public.t2_f2_eslatma_bayroq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_akt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob bigint := p_obyekt_id; v_akt public.t2_akt; v_list jsonb; v_kritik integer; v_tek integer; v_kech integer;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_akt_id is not null then
    select * into v_akt from public.t2_akt where id = p_akt_id and kompaniya_id = p_kompaniya_id;
    if not found or (p_obyekt_id is not null and v_akt.obyekt_id is distinct from p_obyekt_id) then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi');
    end if;
    v_ob := v_akt.obyekt_id;
  end if;
  if v_ob is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK', 'error', 'obyekt_id yoki akt_id kerak'); end if;
  select count(*)::int, count(*) filter (where x.holat = 'bajarildi')::int, count(*) filter (where x.holat = 'ochiq' and x.muddat is not null and x.muddat < current_date)::int,
         coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'sarlavha', x.sarlavha, 'muddat', x.muddat, 'holat', x.holat, 'qator_id', x.qator_id, 'joy', x.joy,
                'menga', x.ijrochi_kompaniya_id = p_kompaniya_id, 'manba', x.manba) order by x.id desc) filter (where x.rn <= 20), '[]'::jsonb)
    into v_kritik, v_tek, v_kech, v_list
    from (select m.*, row_number() over (order by m.id desc) as rn
            from public.t2_tomon_murojaat m join public.t2_tomon_aloqa a on a.id = m.aloqa_id and a.holat = 'faol'
           where m.obyekt_id = v_ob and m.turi in ('remark', 'predpisaniya') and m.muhimlik = 'kritik' and m.holat in ('ochiq', 'bajarildi')
             and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id)
             and (p_akt_id is null or m.qator_id is null
                  or exists (select 1 from public.t2_akt_qator aq where aq.akt_id = p_akt_id and aq.qator_id = m.qator_id))) x;
  return jsonb_build_object('ok', true, 'bayroq', case when v_kritik > 0 then 'qizil' else 'yoq' end, 'kritik_soni', v_kritik, 'tekshirishda', v_tek, 'kechikkan', v_kech,
    'ogohlantirish', true, 'bloklaydi', false, 'obyekt_id', v_ob, 'akt_id', p_akt_id, 'eslatmalar', v_list);
end $$;

-- 5. Qo'lda kiritilgan protokol «mos emas» -> avtomatik predpisaniya (kritik, 3 kun muddat, foto bilan javob majburiy: mavjud qoida).
--    Lab oqimida (t2_lab_sinov_sorov.mirror_protokol_id) predpisaniya allaqachon yaratiladi - takrorlanmaydi. Texnadzor aloqasi/ko'rish ruxsati
--    yoki faol inspektor bo'lmasa - jim o'tkaziladi (protokolni saqlash HECH QACHON buzilmaydi).
create or replace function public._t2_tomon_lab_nomos_v1(p_protokol_id bigint) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.t2_lab_protokol; a public.t2_tomon_aloqa; v_tex bigint; v_actor bigint; v_aosr bigint; v_qator bigint; v_id bigint; v_m public.t2_tomon_murojaat;
begin
  select * into p from public.t2_lab_protokol where id = p_protokol_id;
  if not found or p.holat is distinct from 'faol' or p.natija is distinct from 'mos_emas' then return null; end if;
  if exists (select 1 from public.t2_lab_sinov_sorov s where s.mirror_protokol_id = p.id) then return null; end if;
  select b.aosr_id, b.qator_id into v_aosr, v_qator from public.t2_lab_protokol_bog b where b.protokol_id = p.id order by (b.qator_id is not null) desc, b.id limit 1;
  select * into v_m from public.t2_tomon_murojaat m where m.lab_protokol_id = p.id and m.holat in ('ochiq', 'bajarildi');
  if found then
    update public.t2_tomon_murojaat set aosr_id = coalesce(aosr_id, v_aosr), qator_id = coalesce(qator_id, v_qator), yangilandi = now()
     where id = v_m.id and (aosr_id is null or qator_id is null) and (v_aosr is not null or v_qator is not null);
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
                                        operation_id, aosr_id, qator_id, lab_protokol_id, manba)
  values (a.id, 'predpisaniya', v_tex, p.kompaniya_id, p.obyekt_id, p.konstruksiya, left('Sinov natijasi mos emas: № ' || p.raqam, 200),
          'Laboratoriya protokoli «mos emas». Sinov turi: ' || coalesce(p.sinov_turi, '—') || '. Qayta sinov yoki tuzatish va foto-dalil kerak.', 'kritik', current_date + 3, v_actor,
          md5('lab_avto:' || p.id)::uuid, v_aosr, v_qator, p.id, 'lab_avto')
  on conflict do nothing returning id into v_id;
  if v_id is null then return null; end if;
  insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
  values (a.id, v_id, v_tex, v_actor, 'murojaat', left('Sinov natijasi mos emas: № ' || p.raqam, 200), jsonb_build_object('turi', 'predpisaniya', 'muhimlik', 'kritik', 'manba', 'lab_avto', 'protokol_id', p.id));
  return v_id;
end $$;

create or replace function public._t2_tomon_lab_nomos_trg_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_pid bigint := (to_jsonb(new) ->> case tg_table_name when 't2_lab_protokol_bog' then 'protokol_id' else 'id' end)::bigint;
begin
  begin perform public._t2_tomon_lab_nomos_v1(v_pid);
  exception when others then raise warning 'T2_LAB_NOMOS_ESLATMA: protokol % - %', v_pid, sqlerrm; end;
  return new;
end $$;
drop trigger if exists t2_lab_protokol_nomos_trg on public.t2_lab_protokol;
create trigger t2_lab_protokol_nomos_trg after insert or update of natija, holat on public.t2_lab_protokol
  for each row when (new.natija = 'mos_emas') execute function public._t2_tomon_lab_nomos_trg_v1();
drop trigger if exists t2_lab_protokol_bog_nomos_trg on public.t2_lab_protokol_bog;
create trigger t2_lab_protokol_bog_nomos_trg after insert on public.t2_lab_protokol_bog
  for each row execute function public._t2_tomon_lab_nomos_trg_v1();

comment on function public.t2_tomon_eslatma_yoz_v1(bigint, bigint, bigint, text, text, text, text, date, bigint, bigint, text, bigint[], uuid) is
  'versiya: tarix. Texnadzor/boshqa tomon eslatmasi: obyekt yoki smeta qatori, muhimlik, muddat, foto - bitta tranzaksiya (mavjud murojaat yadrosi ustida).';
comment on function public.t2_tomon_eslatmalar_v1(bigint, bigint, text, text, bigint, bigint, integer) is
  'versiya: tarix. Faqat o''z kompaniyam yozgan yoki menga qaratilgan eslatmalar (faol aloqa).';
comment on function public.t2_f2_eslatma_bayroq_v1(bigint, bigint, bigint, bigint) is
  'versiya: tarix. F-2 qoralamasi uchun ochiq kritik eslatma bayrog''i - faqat o''qish, hech narsani bloklamaydi va summaga tegmaydi.';
comment on function public._t2_tomon_lab_nomos_v1(bigint) is 'versiya: tarix. Qo''lda protokol mos emas -> avtomatik predpisaniya (texnadzor aloqasi bo''lsa).';

do $$ declare f text; begin
  foreach f in array array[
    'public.t2_tomon_eslatma_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,bigint,text,bigint[],uuid)',
    'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)',
    'public.t2_f2_eslatma_bayroq_v1(bigint,bigint,bigint,bigint)',
    'public._t2_tomon_lab_nomos_v1(bigint)', 'public._t2_tomon_lab_nomos_trg_v1()']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
