-- 20270303183000 - YASHIRIN ISH (AOSR) KO'RIGIGA SANA BILAN CHAQIRUV.
-- Oldin: pudratchi nazoratchini ko'rikka telefon orqali chaqirardi; tizimda chaqirilgan kun ham, javob ham qolmasdi.
-- Yangi jadval YO'Q: chaqiruv - murojaatning yangi turi ('korik_chaqiruv'), sana = muddat, akt = aosr_id. Javob, jurnal, xabar va "Kutilmoqda" navbati mavjud mexanizmdan.
-- Buyurtmachi nazoratchi tayinlagan bo'lsa chaqiruv unga ham keladi va u ham javob beradi (vakolat va buyurtmachining ruxsati amalda bo'lsa).
-- Akt o'zgarmaydi, avtomatik yuborilmaydi, qabul qilinmaydi. Qonuniy muddat (necha kun oldin chaqirish) tizimda TEKSHIRILMAYDI: loyihaga qarab har xil.
-- Pul formulasi o'zgarmaydi. versiya: texnik (t2_qator o'qilmaydi)
begin;
set local lock_timeout = '3s';

do $chk$
declare f text;
begin
  foreach f in array array['public._t2_vakolat_amalda_v1(bigint)',
    'public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat)',
    'public._t2_murojaat_aloqa_faol_v1(public.t2_tomon_murojaat)',
    'public.t2_tomon_murojaat_bekor_v1(bigint,bigint,bigint,text)'] loop
    if to_regprocedure(f) is null then raise exception 'KORIK-CHAQIRUV: % topilmadi', f; end if;
  end loop;
end $chk$;

insert into public.t2_tomon_murojaat_turi (kalit, nom, nom_ru, tartib) values
  ('korik_chaqiruv', 'Yashirin ish ko‘rigiga chaqiruv', 'Вызов на освидетельствование скрытых работ', 25)
on conflict (kalit) do update set faol = true;

-- Ko'rik chaqiruvi buyurtmachiga yozilgan, men esa uning shu obyektdagi AOSR bo'yicha amaldagi nazoratchisiman: chaqiruv menga ham keladi, javobni men ham beraman.
create or replace function public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id bigint, p_m public.t2_tomon_murojaat)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select p_m.turi = 'korik_chaqiruv' and p_kompaniya_id not in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id) and exists (
    select 1 from public.t2_tomon_vakolat v where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = p_m.ijrochi_kompaniya_id
       and v.obyekt_id = p_m.obyekt_id and 'aosr' = any (v.resurslar) and public._t2_vakolat_amalda_v1(v.id)
       and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya'  -- davlat nazorati o'z aloqasi bilan alohida chaqiriladi
       and public._t2_tomon_ruxsat_togri(v.beruvchi_kompaniya_id, p_m.beruvchi_kompaniya_id, 'aosr', 'korish', v.obyekt_id))
$fn$;

-- Shu aloqadagi qarshi tomon ko'rikka chaqiriladimi: roli mos (bank, subpudratchi, yetkazuvchi, laboratoriya - yo'q) VA obyekt unga shu aloqa orqali ochilgan.
create or replace function public._t2_chaqiruv_roli_v1(p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce((select public._t2_tomon_rolim_v1(case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end, a.id)
    from public.t2_tomon_aloqa a where a.id = p_aloqa_id) in ('buyurtmachi', 'buyurtmachi_davlat', 'direksiya', 'texnadzor', 'inspeksiya', 'mualliflik_nazorati', 'loyihachi', 'bosh_pudratchi'), false)
     and exists (select 1 from public.t2_tomon_aloqa a where a.id = p_aloqa_id
       and public._t2_tomon_aloqa_obyekt_v1(a.id, case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end, p_obyekt_id))
$fn$;

create or replace function public._t2_chaqiruv_vakillari_v1(p_m public.t2_tomon_murojaat)
returns bigint[] language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(array_agg(distinct v.vakil_kompaniya_id), '{}'::bigint[]) from public.t2_tomon_vakolat v
   where p_m.turi = 'korik_chaqiruv' and v.holat = 'faol' and v.beruvchi_kompaniya_id = p_m.ijrochi_kompaniya_id and v.obyekt_id = p_m.obyekt_id
     and public._t2_chaqiruv_vakilimi_v1(v.vakil_kompaniya_id, p_m)
$fn$;

-- Menga (yoki men nazoratchisi bo'lgan buyurtmachiga) kelgan ochiq va javob berilgan ko'rik chaqiruvlari: yaqin sana birinchi.
create or replace function public._t2_chaqiruv_menga_v1(p_kompaniya_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sana', m.muddat, 'qolgan_kun', m.muddat - current_date, 'holat', m.holat, 'joy', m.joy, 'sarlavha', m.sarlavha, 'javob', m.javob_matn,
      'obyekt_id', o.id, 'obyekt_nom', o.nom, 'kimdan', k.nom, 'aosr_raqam', s.raqam, 'ish_nomi', s.ish_nomi) order by m.muddat, m.id), '[]'::jsonb)
    from (select x.* from public.t2_tomon_murojaat x where x.turi = 'korik_chaqiruv' and x.holat in ('ochiq', 'bajarildi') and x.muddat >= current_date - 14
             and (x.ijrochi_kompaniya_id = p_kompaniya_id or x.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, 'menga', false)))
             and exists (select 1 from public.t2_tomon_aloqa a where a.id = x.aloqa_id and a.holat = 'faol')
             and not exists (select 1 from public.t2_aosr z where z.id = x.aosr_id and z.holat is distinct from 'yangi')
           order by x.muddat, x.id limit 100) m
    join public.t2_kompaniya k on k.id = m.beruvchi_kompaniya_id
    left join public.t2_obyekt o on o.id = m.obyekt_id left join public.t2_aosr s on s.id = m.aosr_id
$fn$;

-- Pudratchi yashirin ish ko'rigiga SANA bilan chaqiradi: tanlangan har aloqaga bittadan chaqiruv (murojaat). Akt o'zgarmaydi va yuborilmaydi: ko'rik imzodan oldin bo'ladi.
-- Hammasi yoki hech biri: bitta tomonga yozib bo'lmasa butun amal bekor. Shu aktga shu tomonda yopilmagan chaqiruv bo'lsa yangi sana o'rnini oladi (ikki sana qolib ketmasin).
create or replace function public.t2_tomon_korik_chaqir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint, p_aloqa_ids bigint[], p_sana date, p_joy text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare s public.t2_aosr; a public.t2_tomon_aloqa; v_al bigint; v_op uuid; r jsonb; v_ids bigint[] := '{}'; v_alar bigint[]; v_oplar uuid[]; v_eski record; v_almashdi integer := 0; v_n integer; v_mos integer; v_i integer := 0;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'murojaat');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED', 'error', 'operation_id kerak'); end if;
  select * into s from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, s.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  select array_agg(distinct x order by x) into v_alar from unnest(p_aloqa_ids) x;
  if v_alar is null or cardinality(v_alar) not between 1 and 5 then return jsonb_build_object('ok', false, 'code', 'ALOQA_KERAK', 'error', 'Kimni chaqirishni tanlang (ko''pi bilan 5 tomon)'); end if;
  -- Takror so'rov birinchi tekshiriladi: xuddi shu chaqiruv - o'sha javob, boshqa sana yoki akt bilan - rad (jimgina «ok» emas).
  select array_agg(md5(p_operation_id::text || ':' || x)::uuid) into v_oplar from generate_series(1, 5) x;  -- tartib raqami bo'yicha: boshqa tomonlar bilan kelgan takror ham topiladi
  select count(*), count(*) filter (where m.turi = 'korik_chaqiruv' and m.aosr_id = p_aosr_id and m.muddat = p_sana and m.aloqa_id = any (v_alar)
      and m.joy is not distinct from nullif(btrim(coalesce(p_joy, '')), '') and m.matn is not distinct from nullif(btrim(coalesce(p_izoh, '')), '')), coalesce(array_agg(m.id order by m.id), '{}') into v_n, v_mos, v_ids
    from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.operation_id = any (v_oplar);
  if v_n > 0 then
    if v_n = cardinality(v_alar) and v_mos = v_n then return jsonb_build_object('ok', true, 'idlar', to_jsonb(v_ids), 'sana', p_sana, 'almashdi', 0, 'qayta', true); end if;
    return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT', 'error', 'Bu so''rov boshqa ma''lumot bilan allaqachon yuborilgan');
  end if;
  if s.holat is distinct from 'yangi' then return jsonb_build_object('ok', false, 'code', 'AKT_HOLAT', 'error', 'Tasdiqlangan yoki bekor qilingan aktga ko''rik chaqirilmaydi'); end if;
  if p_sana is null or p_sana < current_date or p_sana > current_date + 365 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Ko''rik sanasi bugun yoki undan keyin bo''lsin'); end if;
  foreach v_al in array v_alar loop
    select * into a from public.t2_tomon_aloqa where id = v_al and p_kompaniya_id in (taklif_kompaniya_id, qabul_kompaniya_id);
    if not found or a.holat <> 'faol' then raise exception 'ALOQA_YOQ: chaqiriladigan tomon bilan faol aloqa yo''q' using errcode = '22023'; end if;
    if not public._t2_chaqiruv_roli_v1(p_kompaniya_id, a.id, s.obyekt_id) then
      raise exception 'ROL_NOTOGRI: ko''rikka obyekt ochilgan buyurtmachi, nazorat, loyihachi yoki bosh pudratchi chaqiriladi' using errcode = '22023';
    end if;
    v_i := v_i + 1; v_op := md5(p_operation_id::text || ':' || v_i)::uuid;
    r := public.t2_tomon_murojaat_yarat_v1(p_actor_id, p_kompaniya_id, v_al, 'korik_chaqiruv',
      left('AOSR ' || coalesce('№ ' || nullif(btrim(s.raqam), '') || ' ', '') || coalesce(s.ish_nomi, ''), 200), p_izoh, 'yuqori', p_sana, s.obyekt_id, p_joy, v_op);
    if coalesce((r->>'ok')::boolean, false) is not true then raise exception 'CHAQIRUV_XATO: %', coalesce(r->>'error', 'chaqiruv yozilmadi') using errcode = '22023'; end if;
    v_ids := v_ids || (r->>'id')::bigint;
    update public.t2_tomon_murojaat set aosr_id = s.id where id = (r->>'id')::bigint;
    for v_eski in select m.id, m.holat from public.t2_tomon_murojaat m where m.turi = 'korik_chaqiruv' and m.aosr_id = s.id and m.ijrochi_kompaniya_id = public._t2_tomon_qarshi(a, p_kompaniya_id) and m.beruvchi_kompaniya_id = p_kompaniya_id
        and m.holat in ('ochiq', 'bajarildi') and m.id <> all (v_ids) loop
      if v_eski.holat = 'ochiq' then r := public.t2_tomon_murojaat_bekor_v1(p_actor_id, p_kompaniya_id, v_eski.id, 'Ko''rik sanasi o''zgardi: ' || to_char(p_sana, 'DD.MM.YYYY'));
      else r := public.t2_tomon_murojaat_qaror_v1(p_actor_id, p_kompaniya_id, v_eski.id, 'yopish', 'Ko''rik sanasi o''zgardi: ' || to_char(p_sana, 'DD.MM.YYYY')); end if;
      -- Eski aloqa yopilgan bo'lsa odatdagi yo'l rad etadi: sana baribir bitta qolsin.
      if coalesce((r->>'ok')::boolean, false) is not true then
        update public.t2_tomon_murojaat set holat = 'bekor', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(), yopish_izoh = 'Ko''rik sanasi o''zgardi: ' || to_char(p_sana, 'DD.MM.YYYY'), versiya = versiya + 1, yangilandi = now() where id = v_eski.id;
      end if;
      v_almashdi := v_almashdi + 1;
    end loop;
  end loop;
  return jsonb_build_object('ok', true, 'idlar', to_jsonb(v_ids), 'sana', p_sana, 'almashdi', v_almashdi);
end $fn$;

-- Akt kartasidagi chaqiruvlar (faqat akt egasi): kimga, qaysi kunga, javobi.
create or replace function public.t2_tomon_korik_chaqiruvlar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not exists (select 1 from public.t2_aosr s where s.id = p_aosr_id and s.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, s.obyekt_id)) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi');
  end if;
  return jsonb_build_object('ok', true, 'chaqiruvlar', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'aloqa_id', m.aloqa_id, 'kimga', k.nom, 'sana', m.muddat, 'holat', m.holat, 'joy', m.joy,
      'javob', m.javob_matn, 'otgan', m.holat = 'ochiq' and m.muddat < current_date) order by m.id desc)
    from public.t2_tomon_murojaat m join public.t2_kompaniya k on k.id = m.ijrochi_kompaniya_id
   where m.turi = 'korik_chaqiruv' and m.aosr_id = p_aosr_id and m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat <> 'bekor'), '[]'::jsonb));
end $fn$;

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$KORIK_SANA_KERAK$q$, null, 1, $q$  if v_muh not in ('past','oddiy','yuqori','kritik') then$q$,
      $q$  if p_turi = 'korik_chaqiruv' and (p_muddat is null or p_muddat < current_date
     or not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) or not public._t2_chaqiruv_roli_v1(p_kompaniya_id, a.id, p_obyekt_id)) then
    return jsonb_build_object('ok', false, 'code', 'KORIK_SANA_KERAK', 'error', 'Ko''rikka chaqirish uchun o''z obyektingizni, bugundan keyingi sanani va obyekt ochilgan buyurtmachi yoki nazorat tomonini tanlang');
  end if;
  if v_muh not in ('past','oddiy','yuqori','kritik') then$q$),
    (2, 'public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat)', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$    when n.id is null then p_kompaniya_id in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id)$q$,
      $q$    when n.id is null then p_kompaniya_id in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id) or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, p_m)$q$),
    (3, 'public._t2_murojaat_menda_v1(bigint,public.t2_tomon_murojaat,text)', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$when 'menga' then p_m.ijrochi_kompaniya_id = p_kompaniya_id
    when 'mendan' then p_m.ijrochi_kompaniya_id <> p_kompaniya_id or$q$,
      $q$when 'menga' then p_m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, p_m)
    when 'mendan' then (p_m.ijrochi_kompaniya_id <> p_kompaniya_id and not public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, p_m)) or$q$),
    (4, 'public._t2_tomon_hodisa_oluvchi_v1(bigint,bigint,bigint)', $q$_t2_chaqiruv_vakillari_v1$q$, null, 1, $q$unnest(array[m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, public._t2_murojaat_nomidan_v1(m)]) x$q$,
      $q$unnest(array[m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, public._t2_murojaat_nomidan_v1(m)] || public._t2_chaqiruv_vakillari_v1(m)) x$q$),
    (5, 'public._t2_murojaat_vakil_idlar_v1(bigint,text,boolean)', $q$x.turi = 'korik_chaqiruv'$q$, null, 1, $q$x.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)))
  ), k as$q$,
      $q$x.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)))
        or (x.turi = 'korik_chaqiruv' and p_kompaniya_id not in (x.beruvchi_kompaniya_id, x.ijrochi_kompaniya_id)
            and x.obyekt_id in (select v.obyekt_id from public.t2_tomon_vakolat v where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol'))
  ), k as$q$),
    (6, 'public._t2_aosr_tasdiq_qorovul()', $q$m.turi <> 'korik_chaqiruv'$q$, null, 1, $q$where m.aosr_id = new.id and m.holat in$q$,
      $q$where m.aosr_id = new.id and m.turi <> 'korik_chaqiruv' and m.holat in$q$),
    (7, 'public._t2_aosr_tasdiq_qorovul()', $q$Akt qabul qilindi$q$, null, 1, $q$    v := public._t2_lab_aosr_holat(new.id);$q$,
      $q$    update public.t2_tomon_murojaat set holat = 'yopildi', yopildi_vaqti = now(), yopish_izoh = 'Akt qabul qilindi', versiya = versiya + 1, yangilandi = now()
     where aosr_id = new.id and turi = 'korik_chaqiruv' and holat in ('ochiq', 'bajarildi');
    v := public._t2_lab_aosr_holat(new.id);$q$),
    (8, 'public.t2_aosr_qayta_yubor_v1(bigint,bigint,bigint,text,uuid)', $q$m.turi <> 'korik_chaqiruv'$q$, null, 1, $q$where m.aosr_id = a.id and m.holat = 'ochiq'$q$,
      $q$where m.aosr_id = a.id and m.turi <> 'korik_chaqiruv' and m.holat = 'ochiq'$q$),
    (9, 'public.t2_aosr_remarklar_v1(bigint,bigint,bigint)', $q$m.turi <> 'korik_chaqiruv'$q$, null, 3, $q$where m.aosr_id = p_aosr_id and$q$,
      $q$where m.aosr_id = p_aosr_id and m.turi <> 'korik_chaqiruv' and$q$),
    (10, 'public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m)$q$, null, 1, $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id,$q$,
      $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m),$q$),
    (11, 'public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$case when m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m) then$q$, null, 1, $q$case when m.ijrochi_kompaniya_id = p_kompaniya_id then$q$,
      $q$case when m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m) then$q$),
    (12, 'public.t2_tomon_murojaat_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id,$q$,
      $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m),$q$),
    (13, 'public.t2_tomon_murojaat_javob_v1(bigint,bigint,bigint,text,bigint[])', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$m.ijrochi_kompaniya_id <> p_kompaniya_id or public._t2_tomon_murojaat_olish$q$,
      $q$(m.ijrochi_kompaniya_id <> p_kompaniya_id and not public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m)) or public._t2_tomon_murojaat_olish$q$),
    (14, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$_t2_chaqiruv_menga_v1$q$, null, 1, $q$  return jsonb_build_object('ok', true, 'obyektlar', v_ob, 'jami', v_jami);$q$,
      $q$  return jsonb_build_object('ok', true, 'obyektlar', v_ob, 'jami', v_jami, 'chaqiruvlar', public._t2_chaqiruv_menga_v1(p_kompaniya_id));$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) > 0;
    -- orniga: shu himoyani boshqa migratsiya o'z matni bilan qo'ygan (belgimiz yo'q, shuning uchun rollback ham unga tegmaydi).
    continue when position(x.orniga in d) > 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'KORIK-CHAQIRUV: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

revoke all on function public._t2_chaqiruv_vakilimi_v1(bigint,public.t2_tomon_murojaat) from public, anon, authenticated;
revoke all on function public._t2_chaqiruv_roli_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_chaqiruv_vakillari_v1(public.t2_tomon_murojaat) from public, anon, authenticated;
revoke all on function public._t2_chaqiruv_menga_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_tomon_korik_chaqir_v1(bigint,bigint,bigint,bigint[],date,text,text,uuid) from public, anon, authenticated;
revoke all on function public.t2_tomon_korik_chaqiruvlar_v1(bigint,bigint,bigint) from public, anon, authenticated;
grant execute on function public._t2_chaqiruv_vakilimi_v1(bigint,public.t2_tomon_murojaat) to service_role;
grant execute on function public._t2_chaqiruv_roli_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_chaqiruv_vakillari_v1(public.t2_tomon_murojaat) to service_role;
grant execute on function public._t2_chaqiruv_menga_v1(bigint) to service_role;
grant execute on function public.t2_tomon_korik_chaqir_v1(bigint,bigint,bigint,bigint[],date,text,text,uuid) to service_role;
grant execute on function public.t2_tomon_korik_chaqiruvlar_v1(bigint,bigint,bigint) to service_role;

notify pgrst, 'reload schema';
commit;
