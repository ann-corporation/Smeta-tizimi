-- 20270204000500 -- F-2 reestr: storno/minus akt reestrda MANFIY qator bo'ladi (egasi YAKUNIY qarori 04.12, A2 variant 1).
--
-- Oldin: _t2_f2_reestr_avto_v1 manfiy hujjat_jami (storno/minus akt) uchun «storno_otkazildi» qaytarib, reestrga qator yozmasdi
-- => storno bor obyektda Σ F-2 (tizim) = Σ reestr + Σ storno (PTO invariant I1c, #826). Qaror: F-2 jami = reestr jami.
-- Endi: storno akt tasdiqlanganda reestrga O'Z qatori tushadi: qqssiz = ustamali (ustamasiz-emas, AGENTS §2b), qqs, qqs_bilan --
-- har biri akt paketidan (_t2_summa_paket_v1 'aktlar'), ya'ni akt jamilari saqlanadigan ishora bilan MANFIY; NDS alohida ustun.
--   * akt_id = storno akt (asl akt bilan bog'lanish bazada ustun sifatida YO'Q: asl akt t2_akt_qator.raw_snapshot->>'stornoOf' dan;
--     reestr qatoriga ustun qo'shilmadi -- sxema o'zgarmaydi);
--   * raqam = shartnoma reestrining keyingi tartib raqami (oddiy akt bilan bir xil, unikal indeks buzilmaydi); holat_matn = «Сторно»;
--   * asl aktning reestr yozuviga TEGILMAYDI (korrektirovka zanjiri storno uchun hisobga olinmaydi, yozuv ko'chirilmaydi);
--   * storno aktning podvali o'zgartirilmaydi (smeta podvali yozilmaydi): reestr = tizim hozir F-2 jami deb ko'rsatayotgan son;
--   * takror chaqiruv xavfsiz: shu akt uchun faol qator bor bo'lsa holat='bor' (unikal indeks t2_f2_reestr_jami_akt_uq);
--   * storno akt bekor qilinsa _t2_f2_reestr_bekor_v1 (o'zgarmaydi) avto qatorni 'bekor' qiladi.
-- Oddiy (nomanfiy) aktlar uchun xatti-harakat BAYT-BAYT o'zgarmagan (faqat storno tarmog'i: v_neg).
-- MAVJUD (prod) storno aktlar uchun qator o'zi paydo bo'lmaydi: alohida, aniq, takror xavfsiz t2_f2_reestr_storno_toldir_v1
-- (sukut p_quruq=true -- faqat ro'yxat; hech qayerda avto chaqirilmaydi). L0 qo'llaydi; agent qo'llamaydi.

create or replace function public._t2_f2_reestr_avto_v1(p_akt_id bigint)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $f$
declare
  v_a public.t2_akt%rowtype; v_sh bigint; v_p jsonb; v_o public.t2_obyekt%rowtype; v_r public.t2_f2_reestr_jami%rowtype;
  v_us numeric; v_qs numeric; v_qb numeric; v_raqam text; v_davr text; v_matn text := U&'\0410\043A\0442\0438\0432\043D\043E';
  v_oylar text[] := array[U&'\042F\043D\0432\0430\0440\044C', U&'\0424\0435\0432\0440\0430\043B\044C', U&'\041C\0430\0440\0442',
    U&'\0410\043F\0440\0435\043B\044C', U&'\041C\0430\0439', U&'\0418\044E\043D\044C', U&'\0418\044E\043B\044C', U&'\0410\0432\0433\0443\0441\0442',
    U&'\0421\0435\043D\0442\044F\0431\0440\044C', U&'\041E\043A\0442\044F\0431\0440\044C', U&'\041D\043E\044F\0431\0440\044C', U&'\0414\0435\043A\0430\0431\0440\044C'];
  v_id bigint; v_anc bigint[]; v_found boolean := false;
  v_neg boolean; v_storno_matn text := U&'\0421\0442\043E\0440\043D\043E';
begin
  select * into v_a from public.t2_akt where id = p_akt_id;
  if not found or v_a.tur <> 'f2' or v_a.kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  -- Storno/minus akt (manfiy hujjat_jami): reestrda O'Z manfiy qatori bo'ladi (egasi qarori 04.12: F-2 jami = reestr jami).
  -- Asl aktning reestr yozuviga TEGILMAYDI: korrektirovka zanjiri (v_anc) storno uchun bo'sh -- yozuv ko'chirilmaydi.
  v_neg := coalesce(v_a.hujjat_jami, 0) < 0;
  v_anc := case when v_neg then '{}'::bigint[] else public._t2_f2_reestr_oldingi_v1(p_akt_id) end;
  v_sh := coalesce(v_a.shartnoma_id, (select b.shartnoma_id from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id
            where b.obyekt_id = v_a.obyekt_id and b.holat = 'faol' and s.holat <> 'bekor' order by b.shartnoma_id limit 1));
  if v_sh is null and cardinality(v_anc) > 0 then
    select r.shartnoma_id into v_sh from public.t2_f2_reestr_jami r
     where r.akt_id = any (v_anc) and r.holat = 'faol' and r.kompaniya_id = v_a.kompaniya_id order by r.id limit 1;
  end if;
  if v_sh is null then return jsonb_build_object('ok', true, 'holat', 'shartnoma_yoq', 'ogohlantirish', 'REESTR_SHARTNOMA_YOQ'); end if;
  perform pg_advisory_xact_lock(hashtextextended('f2_reestr:' || v_sh, 0));
  if exists (select 1 from public.t2_f2_reestr_jami r where r.akt_id = p_akt_id and r.holat = 'faol') then
    return jsonb_build_object('ok', true, 'holat', 'bor'); -- qo'lda/oldindan bog'langan yozuvga tegilmaydi
  end if;

  -- Korrektirovka: asl (almashtirilgan) akt zanjiridagi faol yozuv yangi aktga ko'chadi -- ikkinchi qator ochilmaydi.
  if cardinality(v_anc) > 0 then
    select * into v_r from public.t2_f2_reestr_jami r where r.akt_id = any (v_anc) and r.holat = 'faol'
      and r.kompaniya_id = v_a.kompaniya_id order by r.id limit 1;
    v_found := found;
    if v_found and coalesce(v_r.kim, '') not like 'avto:%' then
      -- qo'lda kiritilgan yozuv: raqam/oy/davr/summa/kim saqlanadi, faqat akt_id almashadi
      update public.t2_f2_reestr_jami set akt_id = p_akt_id, versiya = versiya + 1, yangilandi = now() where id = v_r.id;
      return jsonb_build_object('ok', true, 'holat', 'kochirildi', 'reestr_id', v_r.id, 'raqam', v_r.raqam, 'qqs_bilan', v_r.qqs_bilan);
    end if;
  end if;

  -- storno aktning podvaliga tegilmaydi (u o'z podvalini asl aktdan oladi): reestr = hozirgi F-2 jami (_t2_summa_paket_v1)
  if not v_neg then
    begin perform public._t2_akt_podval_smeta_v1(p_akt_id, 'smeta', true); exception when others then null; end;
  end if;
  select p.paket into v_p from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[p_akt_id]) p limit 1;
  -- summalar yadro (_t2_summa_paket_v1) natijasi: 2 xonaga yadroda yaxlitlangan, qayta hisoblanmaydi.
  v_us := nullif(v_p->>'ustamali', '')::numeric; v_qs := nullif(v_p->>'qqs', '')::numeric;
  v_qb := nullif(v_p->>'qqs_bilan', '')::numeric;
  if v_us is null and v_qb is null then
    if v_found then -- summa hisoblanmadi: yozuv baribir ko'chadi (eski summa qoladi), ikkinchi qator ochilmaydi
      update public.t2_f2_reestr_jami set akt_id = p_akt_id, versiya = versiya + 1, yangilandi = now() where id = v_r.id;
      return jsonb_build_object('ok', true, 'holat', 'kochirildi', 'reestr_id', v_r.id, 'raqam', v_r.raqam, 'ogohlantirish', 'REESTR_SUMMA_YOQ');
    end if;
    return jsonb_build_object('ok', true, 'holat', 'summa_yoq', 'ogohlantirish', 'REESTR_SUMMA_YOQ');
  end if;
  select * into v_o from public.t2_obyekt where id = v_a.obyekt_id;
  v_davr := v_oylar[extract(month from v_a.oy)::int] || ' ' || extract(year from v_a.oy)::int::text;

  if v_found then
    -- avto yozuv: raqam saqlanadi, summa/oy/davr yangi aktdan yangilanadi
    update public.t2_f2_reestr_jami set akt_id = p_akt_id, oy = v_a.oy, davr = v_davr, qqssiz = v_us, qqs = v_qs, qqs_bilan = v_qb,
           holat_matn = v_matn, versiya = versiya + 1, yangilandi = now(), kim = 'avto:koch:' || p_akt_id
     where id = v_r.id;
    return jsonb_build_object('ok', true, 'holat', 'kochirildi', 'reestr_id', v_r.id, 'raqam', v_r.raqam, 'qqs_bilan', v_qb);
  end if;

  select (coalesce(max(r.raqam::bigint), 0) + 1)::text into v_raqam
    from public.t2_f2_reestr_jami r where r.shartnoma_id = v_sh and r.holat = 'faol' and r.raqam ~ '^[0-9]{1,15}$';
  insert into public.t2_f2_reestr_jami (kompaniya_id, shartnoma_id, akt_id, raqam, obyekt_ish, davr, oy, qqssiz, qqs, qqs_bilan, holat_matn, kim)
  values (v_a.kompaniya_id, v_sh, p_akt_id, v_raqam, nullif(left(coalesce(v_o.nom, ''), 500), ''), v_davr, v_a.oy, v_us, v_qs, v_qb,
          case when v_neg then v_storno_matn else v_matn end, 'avto:' || p_akt_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'holat', 'yangi', 'reestr_id', v_id, 'raqam', v_raqam, 'qqs_bilan', v_qb);
exception when others then
  return jsonb_build_object('ok', false, 'code', 'REESTR_XATO', 'xato', left(sqlerrm, 300));
end $f$;

-- Mavjud storno aktlar uchun reestr qatori (qo'lda chaqiriladi). p_quruq=true (sukut): faqat nomzodlar va kutilgan summalar, hech narsa yozilmaydi.
-- p_quruq=false: har nomzod uchun _t2_f2_reestr_avto_v1 (takror xavfsiz). Nomzod: f2, tasdiqlangan, hujjat_jami < 0, faol reestr qatori yo'q.
-- Tartib: oy, id (raqamlash aniq). Hajm: p_limit (sukut 200, 1..1000) -- bir chaqiruvda ko'p yozmaslik uchun; qolganini keyingi chaqiruv oladi.
create or replace function public.t2_f2_reestr_storno_toldir_v1(p_kompaniya_id bigint default null, p_quruq boolean default true, p_limit integer default 200)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $f$
declare
  v_a record; v_r jsonb; v_p jsonb; v_lim integer := least(greatest(coalesce(p_limit, 200), 1), 1000);
  v_jami integer; v_yangi int := 0; v_bor int := 0; v_otkaz int := 0; v_list jsonb := '[]'::jsonb; v_sh bigint; v_asl jsonb;
begin
  select count(*) into v_jami from public.t2_akt a
   where a.tur = 'f2' and a.holat = 'tasdiqlangan' and coalesce(a.hujjat_jami, 0) < 0 and a.kompaniya_id is not null
     and (p_kompaniya_id is null or a.kompaniya_id = p_kompaniya_id)
     and not exists (select 1 from public.t2_f2_reestr_jami r where r.akt_id = a.id and r.holat = 'faol');
  for v_a in select a.id, a.raqam, a.oy, a.obyekt_id, a.kompaniya_id, a.hujjat_jami, a.shartnoma_id from public.t2_akt a
              where a.tur = 'f2' and a.holat = 'tasdiqlangan' and coalesce(a.hujjat_jami, 0) < 0 and a.kompaniya_id is not null
                and (p_kompaniya_id is null or a.kompaniya_id = p_kompaniya_id)
                and not exists (select 1 from public.t2_f2_reestr_jami r where r.akt_id = a.id and r.holat = 'faol')
              order by a.oy, a.id limit v_lim loop
    if p_quruq then
      select p.paket into v_p from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[v_a.id]) p limit 1;
      select b.shartnoma_id into v_sh from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id
       where b.obyekt_id = v_a.obyekt_id and b.holat = 'faol' and s.holat <> 'bekor' order by b.shartnoma_id limit 1;
      select coalesce(jsonb_agg(distinct nullif(q.raw_snapshot->>'stornoOf', '')), '[]'::jsonb) into v_asl
        from public.t2_akt_qator q where q.akt_id = v_a.id and q.raw_snapshot->>'source' = 'storno';
      v_list := v_list || jsonb_build_array(jsonb_build_object('akt_id', v_a.id, 'akt_raqam', v_a.raqam, 'oy', v_a.oy, 'obyekt_id', v_a.obyekt_id,
        'shartnoma_id', coalesce(v_a.shartnoma_id, v_sh), 'hujjat_jami', v_a.hujjat_jami,
        'ustamali', nullif(v_p->>'ustamali', '')::numeric, 'qqs', nullif(v_p->>'qqs', '')::numeric, 'qqs_bilan', nullif(v_p->>'qqs_bilan', '')::numeric,
        'asl_aktlar', v_asl));
    else
      v_r := public._t2_f2_reestr_avto_v1(v_a.id);
      if v_r->>'holat' = 'yangi' then v_yangi := v_yangi + 1;
      elsif v_r->>'holat' = 'bor' then v_bor := v_bor + 1;
      else v_otkaz := v_otkaz + 1; v_list := v_list || jsonb_build_array(jsonb_build_object('akt_id', v_a.id, 'natija', v_r)); end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'quruq', p_quruq, 'nomzod_jami', v_jami, 'nomzodlar', v_list, 'yangi', v_yangi, 'bor', v_bor, 'otkazildi', v_otkaz);
end $f$;

revoke all on function public._t2_f2_reestr_avto_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_f2_reestr_storno_toldir_v1(bigint, boolean, integer) from public, anon, authenticated;
grant execute on function public.t2_f2_reestr_storno_toldir_v1(bigint, boolean, integer) to service_role;

comment on function public._t2_f2_reestr_avto_v1(bigint) is 'F-2 tasdiqlanganda reestr yozuvi; korrektirovka asl yozuvni oladi; storno/minus akt manfiy qator oladi. versiya: texnik';
comment on function public.t2_f2_reestr_storno_toldir_v1(bigint, boolean, integer) is 'Mavjud storno aktlar uchun manfiy reestr qatori (qo''lda; p_quruq=true -- faqat ro''yxat). versiya: texnik';
