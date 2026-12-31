-- 20270303210100 — KASSIR kassada ishlaydi (20270303210000 dagi rol). Prodga QO'LLANMAGAN (egasi tasdiqlaydi). Ma'lumot yozilmaydi.
--
-- NEGA: kassir rolida cash.read/cash.write bor, lekin kassa kitobi va orderi accounting.* so'rardi: kassir birorta order yoza olmasdi.
-- NIMA O'ZGARADI:
--   * kassa kitobi cash.read, kassa orderi cash.write bilan (_t2_bux_ruxsat: cash.* yo'q bo'lsa avvalgidek accounting.*). Buxgalter, boss, rahbar natijasi o'sha.
--   * order: takror so'rov ruxsatdan keyin va faqat o'zining orderi; kassirga (accounting.read yo'q) bank qoldig'i, ish haqi qarzi va boshqa hujjat nomi
--     ogohlantirishda berilmaydi: unga «buxgalterda ogohlantirish bor» deyiladi va tasdiq so'raladi (kodi auditda qoladi); boshqa kassa (50xx) hisobi kassirga yopiq;
--     kassir kelajak va 3 kundan eski sanaga yozmaydi.
--   * YANGI t2_bux_kassa_royxat_v1: order yozishga kerak NOMLAR (hisob kodi va nomi, kontragent, xodim). Qarz, qoldiq, bank rekviziti, INN, oylik, shartnoma YO'Q.
-- O'ZGARMAYDI: storno (t2_bux_kassa_bekor_v1) accounting.write da qoladi; boshqa t2_bux_* lar.
-- QAYTA YOZILGAN: t2_bux_kassa_kitob_v1 (asos 20261216230000), t2_bux_kassa_yoz_v1 (asos 20270228140000).
begin;
set local lock_timeout = '3s';

do $do$ begin
  if not ('cash.write' = any (public.t2_permission_catalog_v2())) then raise exception 'AVVAL_KERAK: 20270303210000_t2_idora_rollar_v1'; end if;
end $do$;

create or replace function public.t2_bux_kassa_kitob_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_dan date := coalesce(p_dan, date_trunc('month', current_date)::date); v_gacha date := coalesce(p_gacha, current_date); v_kassa text; v_och numeric; v_kunlar jsonb; v_orderlar jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'cash.read');
  select coalesce((select m.dt_kod from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'kassa.hisob' and m.dt_kod is not null), '5010') into v_kassa;
  select coalesce(sum(case when p.dt_kod = v_kassa then p.summa when p.kt_kod = v_kassa then -p.summa else 0 end), 0) into v_och from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana < v_dan;
  select coalesce(jsonb_agg(jsonb_build_object('sana', d.sana, 'kirim', d.kirim, 'chiqim', d.chiqim, 'qoldiq', v_och + d.yurish) order by d.sana), '[]'::jsonb) into v_kunlar from (
    select g.sana, g.kirim, g.chiqim, sum(g.kirim - g.chiqim) over (order by g.sana) as yurish from (
      select p.sana, coalesce(sum(p.summa) filter (where p.dt_kod = v_kassa), 0) as kirim, coalesce(sum(p.summa) filter (where p.kt_kod = v_kassa), 0) as chiqim
        from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana >= v_dan and p.sana <= v_gacha and (p.dt_kod = v_kassa or p.kt_kod = v_kassa) group by p.sana) g) d;
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'tur', o.tur, 'yil', o.yil, 'raqam', o.raqam, 'sana', o.sana, 'summa', o.summa, 'qarshi_hisob', o.qarshi_hisob, 'asos', o.asos,
                                               'kontragent', k.nom, 'holat', o.holat) order by o.sana, o.id), '[]'::jsonb) into v_orderlar
    from public.t2_bux_kassa_order o left join public.t2_kontragent k on k.id = o.kontragent_id and k.kompaniya_id = p_kompaniya_id
   where o.kompaniya_id = p_kompaniya_id and o.sana >= v_dan and o.sana <= v_gacha;
  return jsonb_build_object('ok', true, 'kassa_hisob', v_kassa, 'dan', v_dan, 'gacha', v_gacha, 'ochilish', v_och, 'kunlar', v_kunlar, 'orderlar', v_orderlar,
    'yopilish', v_och + coalesce((select sum((e ->> 'kirim')::numeric - (e ->> 'chiqim')::numeric) from jsonb_array_elements(v_kunlar) e), 0));
end $$;

create or replace function public.t2_bux_kassa_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_sana date, p_summa numeric, p_qarshi text, p_kontragent_id bigint, p_shartnoma_id bigint,
                                                      p_obyekt_id bigint, p_asos text, p_operation_id uuid, p_tasdiq boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_kassa text; v_yil integer; v_raqam integer; v_id bigint; v_dt text; v_kt text; v_qoldiq numeric; v_res jsonb; v_og jsonb; v_pul jsonb; v_dub jsonb;
        v_eski record; v_tor boolean; v_bor boolean; v_yashirin text[] := '{}';
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'cash.write');
  -- Takror so'rov: ruxsatdan KEYIN va faqat shu odamning shu kompaniyadagi kassa orderi (boshqa buyruq yoki boshqa odam natijasi berilmaydi).
  select l.actor_id, l.command, l.natija into v_eski from public.t2_onboarding_command_log l where l.operation_id = p_operation_id;
  if found then
    v_prev := v_eski.natija;
    if v_eski.actor_id is distinct from p_actor_id or v_eski.command is distinct from 'bux_kassa_yoz_v1'
       or not exists (select 1 from public.t2_bux_kassa_order o where o.id = (v_prev ->> 'id')::bigint and o.kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND');
    end if;
    return v_prev;
  end if;
  -- Tor ko'rinish: daftarni o'qish huquqi yo'q odam (kassir) bank, ish haqi va boshqa hujjat ma'lumotini ogohlantirish matnidan ham bilmaydi.
  v_tor := not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'accounting.read'), false);
  if p_tur is null or p_tur not in ('kirim', 'chiqim') or p_sana is null or p_summa is null or round(p_summa, 2) <= 0 then return jsonb_build_object('ok', false, 'code', 'KASSA_MAYDON'); end if;
  -- Kassir faqat bugungi kassani yuritadi: kelajak va 3 kundan eski sana buxgalterda.
  if v_tor and (p_sana > (now() at time zone 'Asia/Tashkent')::date or p_sana < (now() at time zone 'Asia/Tashkent')::date - 3) then
    return jsonb_build_object('ok', false, 'code', 'SANA_CHEGARA', 'xabar', 'Kassir bugun va oxirgi 3 kun uchun order yozadi. Boshqa sanani buxgalter yozadi.');
  end if;
  select coalesce((select m.dt_kod from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'kassa.hisob' and m.dt_kod is not null), '5010') into v_kassa;
  if p_qarshi is null or p_qarshi = v_kassa or (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (v_kassa, p_qarshi)) <> 2 then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
  -- Boshqa kassa (50xx) hisobi: qoldig'i kassirga ko'rinmaydi, kassalararo o'tkazmani buxgalter yozadi.
  if v_tor and p_qarshi ~ '^50' then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
  if (p_kontragent_id is not null and not exists (select 1 from public.t2_kontragent k where k.id = p_kontragent_id and k.kompaniya_id = p_kompaniya_id))
     or (p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id))
     or (p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id)) then return jsonb_build_object('ok', false, 'code', 'ANALITIKA_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_kassa:' || p_kompaniya_id, 0));
  v_dt := case when p_tur = 'kirim' then v_kassa else p_qarshi end; v_kt := case when p_tur = 'kirim' then p_qarshi else v_kassa end;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_pul:' || p_kompaniya_id, 0));
  v_pul := public._t2_bux_pul_tekshir(p_kompaniya_id, v_dt, v_kt, p_sana, round(p_summa, 2));
  if v_pul ->> 'code' = 'KASSA_MANFIY' then return v_pul; end if;
  v_og := public._t2_bux_qolda_ogoh(p_kompaniya_id, p_sana, v_dt, v_kt, p_summa, p_shartnoma_id);
  if v_tor then
    -- Kassirga: faqat kassaning o'zidagi takror (orderlar nomi bilan; boshqa manba «bor» deb, nomsiz). Qolgan ogohlantirish kodi auditga yoziladi.
    if v_og ->> 'code' = 'OYLIK_HISOBLANMAGAN' then v_yashirin := v_yashirin || (v_og ->> 'code'); end if;
    if v_pul is not null then v_yashirin := v_yashirin || (v_pul ->> 'code'); end if;
    v_og := null;
    select jsonb_agg(jsonb_build_object('manba_tur', 'kassa', 'manba_id', x.id, 'hujjat', x.hujjat)) into v_dub from (
      select o.id, format('№%s/%s · %s · %s', o.raqam, o.yil, to_char(o.sana, 'DD.MM.YYYY'), o.summa) || coalesce(' · ' || o.asos, '') as hujjat
        from public.t2_bux_kassa_order o
       where o.kompaniya_id = p_kompaniya_id and o.sana = p_sana and o.tur = p_tur and o.summa = round(p_summa, 2) and o.holat is distinct from 'bekor'
       order by o.id desc limit 5) x;
    v_bor := exists (select 1 from public.t2_bux_provodka p
      where p.kompaniya_id = p_kompaniya_id and p.sana = p_sana and p.manba_tur not in ('qolda', 'kassa') and p.manba_id is not null
        and (case when p_tur = 'kirim' then p.dt_kod else p.kt_kod end) = v_kassa
      group by p.manba_tur, p.manba_id having sum(p.summa) = round(p_summa, 2));
    if v_dub is not null or v_bor then
      v_og := jsonb_build_object('ok', false, 'code', 'DUBLIKAT_OGOH', 'tasdiq_kerak', true, 'hujjatlar', coalesce(v_dub, '[]'::jsonb), 'boshqa_yozuv', v_bor,
        'xabar', 'Shu sana va summada kassada yozuv bor. Ikkinchisi kerak bo''lsa, tasdiqlang.');
    end if;
    -- Buxgalterga chiqadigan ogohlantirish kassirga ham aytiladi, lekin sababi va summasisiz; so'roqsiz o'tib ketmaydi.
    if cardinality(v_yashirin) > 0 then
      v_og := coalesce(v_og, '{}'::jsonb) || jsonb_build_object('ok', false, 'code', coalesce(v_og ->> 'code', 'BUXGALTER_OGOH'), 'tasdiq_kerak', true, 'buxgalter_ogoh', true,
        'xabar', coalesce((v_og ->> 'xabar') || ' ', '') || 'Bu order bo''yicha buxgalterda ogohlantirish bor. Avval buxgalterdan so''rang, u rozi bo''lsa tasdiqlang.');
    end if;
  else
    -- ikkinchi bir xil order: shu sana, tur, summa, qarshi hisob, kontragent (bekor qilinganlari hisobga olinmaydi)
    if v_og is null then
      select jsonb_agg(jsonb_build_object('manba_tur', 'kassa', 'manba_id', x.id, 'hujjat', x.hujjat)) into v_dub from (
        select o.id, format('№%s/%s · %s · %s', o.raqam, o.yil, to_char(o.sana, 'DD.MM.YYYY'), o.summa) || coalesce(' · ' || o.asos, '') as hujjat
          from public.t2_bux_kassa_order o
         where o.kompaniya_id = p_kompaniya_id and o.sana = p_sana and o.tur = p_tur and o.summa = round(p_summa, 2) and o.qarshi_hisob = p_qarshi
           and o.kontragent_id is not distinct from p_kontragent_id and o.holat is distinct from 'bekor'
         order by o.id desc limit 5) x;
      if v_dub is not null then
        v_og := jsonb_build_object('ok', false, 'code', 'DUBLIKAT_OGOH', 'tasdiq_kerak', true, 'hujjatlar', v_dub,
          'xabar', 'Aynan shunday kassa orderi allaqachon bor. Ikkinchisi kerak bo''lsa, tasdiqlang.');
      end if;
    end if;
    if v_pul is not null then
      v_og := case when v_og is null then v_pul else v_og || jsonb_build_object('bank_manfiy', v_pul) end;
    end if;
  end if;
  if v_og is not null and p_tasdiq is not true then return v_og; end if;
  v_yil := extract(year from p_sana)::integer;
  select coalesce(max(o.raqam), 0) + 1 into v_raqam from public.t2_bux_kassa_order o where o.kompaniya_id = p_kompaniya_id and o.yil = v_yil and o.tur = p_tur;
  insert into public.t2_bux_kassa_order(kompaniya_id, yil, tur, raqam, sana, summa, qarshi_hisob, kontragent_id, shartnoma_id, obyekt_id, asos, aktor_id)
  values (p_kompaniya_id, v_yil, p_tur, v_raqam, p_sana, round(p_summa, 2), p_qarshi, p_kontragent_id, p_shartnoma_id, p_obyekt_id, nullif(left(btrim(coalesce(p_asos, '')), 300), ''), p_actor_id) returning id into v_id;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
  values (p_kompaniya_id, p_sana, v_dt, v_kt, round(p_summa, 2), p_kontragent_id, p_shartnoma_id, p_obyekt_id, 'kassa', v_id, 'asosiy', 'qolda', nullif(left(btrim(coalesce(p_asos, '')), 300), ''), p_actor_id);
  select coalesce(sum(case when p.dt_kod = v_kassa then p.summa when p.kt_kod = v_kassa then -p.summa else 0 end), 0) into v_qoldiq
    from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana <= p_sana;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_kassa_yoz', 'buxgalteriya', p_obyekt_id,
    format('order=%s %s №%s/%s', v_id, p_tur, v_raqam, v_yil) || coalesce(' tasdiqlangan_ogohlantirish=' || (v_og ->> 'code'), '')
      || case when cardinality(v_yashirin) > 0 then ' kassirga_aytilmagan=' || array_to_string(v_yashirin, ',') else '' end, 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'yil', v_yil, 'raqam', v_raqam, 'tur', p_tur, 'manfiy_qoldiq', v_qoldiq < 0, 'qoldiq', v_qoldiq);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_kassa_yoz_v1', v_res);
  return v_res;
end $$;

-- Order yozish uchun eng kam ro'yxat. limit: 2000 tadan ortiq bo'lsa `kesildi` = true (nomni qo'lda yozish mumkin).
create or replace function public.t2_bux_kassa_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kassa text; v_h jsonb; v_k jsonb; v_x jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'cash.write');
  select coalesce((select m.dt_kod from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'kassa.hisob' and m.dt_kod is not null), '5010') into v_kassa;
  select coalesce(jsonb_agg(jsonb_build_object('kod', h.kod, 'nom_uz', h.nom_uz, 'nom_ru', h.nom_ru, 'kontragent_analitika', h.kontragent_analitika) order by h.kod), '[]'::jsonb) into v_h
    from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod <> v_kassa and h.kod !~ '^50';
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom) order by x.nom, x.id), '[]'::jsonb) into v_k
    from (select k.id, k.nom from public.t2_kontragent k where k.kompaniya_id = p_kompaniya_id and coalesce(k.holat, 'faol') = 'faol' and k.nom is not null order by k.nom, k.id limit 2000) x;
  select coalesce(jsonb_agg(x.ism order by x.ism), '[]'::jsonb) into v_x
    from (select distinct k.ism_sharif as ism from public.t2_kadr_mustaqil k where k.kompaniya_id = p_kompaniya_id and coalesce(k.holat, 'faol') = 'faol' and k.ism_sharif is not null order by 1 limit 2000) x;
  return jsonb_build_object('ok', true, 'kassa_hisob', v_kassa, 'hisoblar', v_h, 'kontragentlar', v_k, 'xodimlar', v_x,
    'kesildi', jsonb_array_length(v_k) >= 2000 or jsonb_array_length(v_x) >= 2000);
end $$;

revoke all on function public.t2_bux_kassa_kitob_v1(bigint, bigint, date, date) from public, anon, authenticated;
grant execute on function public.t2_bux_kassa_kitob_v1(bigint, bigint, date, date) to service_role;
revoke all on function public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.t2_bux_kassa_yoz_v1(bigint, bigint, text, date, numeric, text, bigint, bigint, bigint, text, uuid, boolean) to service_role;
revoke all on function public.t2_bux_kassa_royxat_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_bux_kassa_royxat_v1(bigint, bigint) to service_role;

commit;
