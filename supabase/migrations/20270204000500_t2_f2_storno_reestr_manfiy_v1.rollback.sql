-- Rollback 20270204000500: _t2_f2_reestr_avto_v1 ni 20261222200000 holatiga qaytarish (storno -> «storno_otkazildi»),
-- backfill funksiyasini olib tashlash. Yaratilgan storno reestr qatorlari O'CHIRILMAYDI -- 'bekor' qilinadi (qaytariladigan, tarix saqlanadi).
begin;
update public.t2_f2_reestr_jami r set holat = 'bekor', versiya = versiya + 1, yangilandi = now()
 where r.holat = 'faol' and r.kim like 'avto:%' and r.akt_id is not null
   and exists (select 1 from public.t2_akt a where a.id = r.akt_id and a.tur = 'f2' and coalesce(a.hujjat_jami, 0) < 0);
drop function if exists public.t2_f2_reestr_storno_toldir_v1(bigint, boolean, integer);

create or replace function public._t2_f2_reestr_avto_v1(p_akt_id bigint)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $f$
declare
  v_a public.t2_akt%rowtype; v_sh bigint; v_p jsonb; v_o public.t2_obyekt%rowtype; v_r public.t2_f2_reestr_jami%rowtype;
  v_us numeric; v_qs numeric; v_qb numeric; v_raqam text; v_davr text; v_matn text := U&'\0410\043A\0442\0438\0432\043D\043E';
  v_oylar text[] := array[U&'\042F\043D\0432\0430\0440\044C', U&'\0424\0435\0432\0440\0430\043B\044C', U&'\041C\0430\0440\0442',
    U&'\0410\043F\0440\0435\043B\044C', U&'\041C\0430\0439', U&'\0418\044E\043D\044C', U&'\0418\044E\043B\044C', U&'\0410\0432\0433\0443\0441\0442',
    U&'\0421\0435\043D\0442\044F\0431\0440\044C', U&'\041E\043A\0442\044F\0431\0440\044C', U&'\041D\043E\044F\0431\0440\044C', U&'\0414\0435\043A\0430\0431\0440\044C'];
  v_id bigint; v_anc bigint[]; v_found boolean := false;
begin
  select * into v_a from public.t2_akt where id = p_akt_id;
  if not found or v_a.tur <> 'f2' or v_a.kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  if coalesce(v_a.hujjat_jami, 0) < 0 then
    return jsonb_build_object('ok', true, 'holat', 'storno_otkazildi'); -- storno: asl aktning reestr yozuvi o'z joyida
  end if;
  v_anc := public._t2_f2_reestr_oldingi_v1(p_akt_id);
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

  begin perform public._t2_akt_podval_smeta_v1(p_akt_id, 'smeta', true); exception when others then null; end;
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
  values (v_a.kompaniya_id, v_sh, p_akt_id, v_raqam, nullif(left(coalesce(v_o.nom, ''), 500), ''), v_davr, v_a.oy, v_us, v_qs, v_qb, v_matn,
          'avto:' || p_akt_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'holat', 'yangi', 'reestr_id', v_id, 'raqam', v_raqam, 'qqs_bilan', v_qb);
exception when others then
  return jsonb_build_object('ok', false, 'code', 'REESTR_XATO', 'xato', left(sqlerrm, 300));
end $f$;

revoke all on function public._t2_f2_reestr_avto_v1(bigint) from public, anon, authenticated;
comment on function public._t2_f2_reestr_avto_v1(bigint) is 'F-2 tasdiqlanganda reestr yozuvi; korrektirovka asl yozuvni oladi. versiya: texnik';
commit;
