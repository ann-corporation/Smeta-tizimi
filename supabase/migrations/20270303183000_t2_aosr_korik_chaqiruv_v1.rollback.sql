-- ROLLBACK 20270303183000_t2_aosr_korik_chaqiruv_v1: yamoqlar aniq teskari almashtiriladi, yordamchi funksiyalar o'chiriladi.
begin;
set local lock_timeout = '3s';

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$_t2_chaqiruv_menga_v1$q$, null, 1, $q$  return jsonb_build_object('ok', true, 'obyektlar', v_ob, 'jami', v_jami, 'chaqiruvlar', public._t2_chaqiruv_menga_v1(p_kompaniya_id));$q$,
      $q$  return jsonb_build_object('ok', true, 'obyektlar', v_ob, 'jami', v_jami);$q$),
    (2, 'public.t2_tomon_murojaat_javob_v1(bigint,bigint,bigint,text,bigint[])', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$(m.ijrochi_kompaniya_id <> p_kompaniya_id and not public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m)) or public._t2_tomon_murojaat_olish$q$,
      $q$m.ijrochi_kompaniya_id <> p_kompaniya_id or public._t2_tomon_murojaat_olish$q$),
    (3, 'public.t2_tomon_murojaat_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m),$q$,
      $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id,$q$),
    (4, 'public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$case when m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m) then$q$, null, 1, $q$case when m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m) then$q$,
      $q$case when m.ijrochi_kompaniya_id = p_kompaniya_id then$q$),
    (5, 'public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m)$q$, null, 1, $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, m),$q$,
      $q$'menga', m.ijrochi_kompaniya_id = p_kompaniya_id,$q$),
    (6, 'public.t2_aosr_remarklar_v1(bigint,bigint,bigint)', $q$m.turi <> 'korik_chaqiruv'$q$, null, 3, $q$where m.aosr_id = p_aosr_id and m.turi <> 'korik_chaqiruv' and$q$,
      $q$where m.aosr_id = p_aosr_id and$q$),
    (7, 'public.t2_aosr_qayta_yubor_v1(bigint,bigint,bigint,text,uuid)', $q$m.turi <> 'korik_chaqiruv'$q$, null, 1, $q$where m.aosr_id = a.id and m.turi <> 'korik_chaqiruv' and m.holat = 'ochiq'$q$,
      $q$where m.aosr_id = a.id and m.holat = 'ochiq'$q$),
    (8, 'public._t2_aosr_tasdiq_qorovul()', $q$Akt qabul qilindi$q$, null, 1, $q$    update public.t2_tomon_murojaat set holat = 'yopildi', yopildi_vaqti = now(), yopish_izoh = 'Akt qabul qilindi', versiya = versiya + 1, yangilandi = now()
     where aosr_id = new.id and turi = 'korik_chaqiruv' and holat in ('ochiq', 'bajarildi');
    v := public._t2_lab_aosr_holat(new.id);$q$,
      $q$    v := public._t2_lab_aosr_holat(new.id);$q$),
    (9, 'public._t2_aosr_tasdiq_qorovul()', $q$m.turi <> 'korik_chaqiruv'$q$, null, 1, $q$where m.aosr_id = new.id and m.turi <> 'korik_chaqiruv' and m.holat in$q$,
      $q$where m.aosr_id = new.id and m.holat in$q$),
    (10, 'public._t2_murojaat_vakil_idlar_v1(bigint,text,boolean)', $q$x.turi = 'korik_chaqiruv'$q$, null, 1, $q$x.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)))
        or (x.turi = 'korik_chaqiruv' and p_kompaniya_id not in (x.beruvchi_kompaniya_id, x.ijrochi_kompaniya_id)
            and x.obyekt_id in (select v.obyekt_id from public.t2_tomon_vakolat v where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol'))
  ), k as$q$,
      $q$x.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)))
  ), k as$q$),
    (11, 'public._t2_tomon_hodisa_oluvchi_v1(bigint,bigint,bigint)', $q$_t2_chaqiruv_vakillari_v1$q$, null, 1, $q$unnest(array[m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, public._t2_murojaat_nomidan_v1(m)] || public._t2_chaqiruv_vakillari_v1(m)) x$q$,
      $q$unnest(array[m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, public._t2_murojaat_nomidan_v1(m)]) x$q$),
    (12, 'public._t2_murojaat_menda_v1(bigint,public.t2_tomon_murojaat,text)', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$when 'menga' then p_m.ijrochi_kompaniya_id = p_kompaniya_id or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, p_m)
    when 'mendan' then (p_m.ijrochi_kompaniya_id <> p_kompaniya_id and not public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, p_m)) or$q$,
      $q$when 'menga' then p_m.ijrochi_kompaniya_id = p_kompaniya_id
    when 'mendan' then p_m.ijrochi_kompaniya_id <> p_kompaniya_id or$q$),
    (13, 'public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat)', $q$_t2_chaqiruv_vakilimi_v1$q$, null, 1, $q$    when n.id is null then p_kompaniya_id in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id) or public._t2_chaqiruv_vakilimi_v1(p_kompaniya_id, p_m)$q$,
      $q$    when n.id is null then p_kompaniya_id in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id)$q$),
    (14, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$KORIK_SANA_KERAK$q$, null, 1, $q$  if p_turi = 'korik_chaqiruv' and (p_muddat is null or p_muddat < current_date
     or not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) or not public._t2_chaqiruv_roli_v1(p_kompaniya_id, a.id, p_obyekt_id)) then
    return jsonb_build_object('ok', false, 'code', 'KORIK_SANA_KERAK', 'error', 'Ko''rikka chaqirish uchun o''z obyektingizni, bugundan keyingi sanani va obyekt ochilgan buyurtmachi yoki nazorat tomonini tanlang');
  end if;
  if v_muh not in ('past','oddiy','yuqori','kritik') then$q$,
      $q$  if v_muh not in ('past','oddiy','yuqori','kritik') then$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    continue when to_regprocedure(x.imzo) is null;  -- keyingi migratsiya rollbacki bilan allaqachon o'chgan
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) = 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'KORIK-CHAQIRUV rollback: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

drop function if exists public.t2_tomon_korik_chaqiruvlar_v1(bigint,bigint,bigint);
drop function if exists public.t2_tomon_korik_chaqir_v1(bigint,bigint,bigint,bigint[],date,text,text,uuid);
drop function if exists public._t2_chaqiruv_menga_v1(bigint);
drop function if exists public._t2_chaqiruv_vakillari_v1(public.t2_tomon_murojaat);
drop function if exists public._t2_chaqiruv_roli_v1(bigint,bigint,bigint);
drop function if exists public._t2_chaqiruv_vakilimi_v1(bigint,public.t2_tomon_murojaat);

-- Yozilgan chaqiruvlar yo'qolmaydi: tur ishlatilgan bo'lsa faqat yashiriladi. Yopilmagani bekor bo'ladi, aks holda eski qorovul uni remark deb akt qabulini to'sardi.
update public.t2_tomon_murojaat set holat = 'bekor', yopish_izoh = coalesce(yopish_izoh, 'Chaqiruv bo''limi o''chirildi'), yangilandi = now() where turi = 'korik_chaqiruv' and holat in ('ochiq', 'bajarildi');
update public.t2_tomon_murojaat_turi set faol = false where kalit = 'korik_chaqiruv';
delete from public.t2_tomon_murojaat_turi z where z.kalit = 'korik_chaqiruv' and not exists (select 1 from public.t2_tomon_murojaat m where m.turi = z.kalit);

notify pgrst, 'reload schema';
commit;
