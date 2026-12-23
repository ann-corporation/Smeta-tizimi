-- QR DALILI: skaner qilingan nusxada KIM, QACHON (sana va soat), QANDAY tasdiqlagan yoki imzolagan, kim hali yo'q va nusxani kim chiqargan.
-- Xulosa (`t2_nashr_holat_v1`) o'zgarmaydi: bu alohida, faqat o'qiydigan funksiya. Shlyuz ikkalasini bitta javobga birlashtiradi (docs/HUJJAT_ISHONCH.md §3).
-- Ko'rish darajasi o'sha `_t2_nashr_korish_v1` dan. Tomon bo'lmagan odamga (kirmagan, begona, cheklangan) ism, obyekt va summa BERILMAYDI: faqat rol, vaqt va usul.
-- Yozilmagan narsa o'ylab topilmaydi: vaqti yoki ismi noma'lum bosqich null bilan qaytadi; hech narsa yozilmagan bo'lsa ro'yxat bo'sh.
begin;

create or replace function public.t2_nashr_dalil_v1(p_token text, p_actor_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare n public.t2_nashr%rowtype; x record; m jsonb; v_m jsonb; v_topildi boolean := false; v_jadval text; v_id bigint; v_bog bigint; k jsonb; z record;
        v_tomon boolean; v_egasi boolean; v_kt bigint; v_komp text; v_y jsonb := '[]'::jsonb; v_q jsonb; v_ob bigint; v_sh bigint; v_yol jsonb := '[]'::jsonb;
        v_summa numeric; v_holat text; v_chiq jsonb; r record;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into n from public.t2_nashr where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select nom into v_komp from public.t2_kompaniya where id = n.kompaniya_id;
  select id into v_bog from public.t2_f2_tekshiruv_bog where nashr_id = n.id;

  -- Manba yozuvi: `t2_nashr_holat_v1` bilan bir xil tanlov (amaldagisi va mazmuni mos kelgani ustun).
  for x in select * from (select distinct on (y.manba_jadval, y.manba_id) y.* from public.t2_nashr_manba y
             where y.nashr_id = n.id and y.manba_id is not null order by y.manba_jadval, y.manba_id, y.id desc) t order by t.id desc limit 5 loop
    m := public._t2_nashr_manba_holat_v2(x.manba_jadval, x.manba_id);
    if m is not null and (m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then m := null; end if;
    if not v_topildi or (m->>'holat' = 'amalda' and public._t2_nashr_farq_v1(x.surat, x.qismlar, m) = '[]'::jsonb) then
      v_topildi := true; v_m := m; v_jadval := x.manba_jadval; v_id := x.manba_id;
    end if;
    exit when m->>'holat' = 'amalda' and public._t2_nashr_farq_v1(x.surat, x.qismlar, m) = '[]'::jsonb;
  end loop;
  if not v_topildi and v_bog is not null then
    v_topildi := true; v_jadval := 't2_akt'; select akt_id into v_id from public.t2_f2_tekshiruv_bog where id = v_bog;
    v_m := public._t2_nashr_manba_holat_v2('t2_akt', v_id);
    if v_m is not null and (v_m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then v_m := null; end if;
  end if;

  k := public._t2_nashr_korish_v1(p_actor_id, n, v_jadval, v_id, v_m, v_bog);
  v_tomon := coalesce(k->>'daraja' = 'tomon', false); v_egasi := v_tomon and coalesce((k->>'egasi')::boolean, false); v_kt := (k->>'kompaniya_id')::bigint;

  -- 1) Forma-2: hayot yo'li (oxirgi qaytarilgandan keyingi davr), qog'ozdagi imzo sanasi, texnadzor qabuli
  if v_m is not null and v_jadval = 't2_akt' then
    select a.lifecycle_status, a.shartnoma_id, a.hujjat_jami into v_holat, v_sh, v_summa from public.t2_akt a where a.id = v_id and a.kompaniya_id = n.kompaniya_id;
    select coalesce(jsonb_agg(jsonb_build_object('tur', case h.to_status when 'submitted' then 'topshirdi' when 'checked' then 'tekshirdi' when 'approved' then 'tasdiqladi' when 'rejected' then 'qaytardi' else 'bekor_qildi' end,
             'holat', case when h.to_status in ('submitted', 'checked', 'approved') then 'bajarildi' else 'rad' end, 'usul', 'hisob', 'vaqt', h.created_at,
             'kim', case when v_tomon then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end,
             'rol', (select z1.rol from public.t2_azolik z1 where z1.kompaniya_id = n.kompaniya_id and z1.foydalanuvchi_id = h.actor_id order by (z1.holat = 'faol') desc, z1.id desc limit 1),
             'tashkilot', case when exists (select 1 from public.t2_azolik z2 where z2.kompaniya_id = n.kompaniya_id and z2.foydalanuvchi_id = h.actor_id) then v_komp end) order by h.id), '[]'::jsonb)
      into v_q
      from (select t.* from public.t2_akt_holat_tarix t where t.akt_id = v_id and t.kompaniya_id = n.kompaniya_id and t.to_status in ('submitted', 'checked', 'approved', 'rejected', 'cancelled')
               and t.id >= coalesce((select max(o.id) from public.t2_akt_holat_tarix o where o.akt_id = v_id and o.kompaniya_id = n.kompaniya_id and o.to_status in ('draft', 'rejected')), 0)
             order by t.id desc limit 12) h
      left join public.t2_foydalanuvchi u on u.id = h.actor_id;
    v_y := v_y || v_q;
    if v_holat = 'approved' and not exists (select 1 from jsonb_array_elements(v_q) e where e->>'tur' = 'tasdiqladi') then
      v_y := v_y || jsonb_build_array(jsonb_build_object('tur', 'tasdiqladi', 'holat', 'bajarildi', 'usul', 'yozilmagan', 'vaqt', null, 'kim', null, 'rol', null, 'tashkilot', v_komp));
    elsif v_holat in ('draft', 'submitted', 'checked', 'rejected') then
      v_y := v_y || jsonb_build_array(jsonb_build_object('tur', 'tasdiqladi', 'holat', 'kutilmoqda', 'usul', 'hisob', 'vaqt', null, 'kim', null, 'rol', 'rahbar', 'tashkilot', v_komp));
    end if;
    select w.imzo_sana, nullif(btrim(coalesce(w.skan_ref, '')), '') is not null as skan into r from public.t2_akt_rekvizit w where w.akt_id = v_id;
    if found and r.imzo_sana is not null then
      v_y := v_y || jsonb_build_array(jsonb_build_object('tur', 'qogoz_imzo', 'holat', 'bajarildi', 'usul', case when r.skan then 'qogoz_skan' else 'qogoz' end, 'vaqt', null, 'sana', r.imzo_sana, 'kim', null, 'rol', null, 'tashkilot', null));
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('tur', 'texnadzor_qabul', 'holat', case t.holat when 'qabul' then 'bajarildi' when 'qaytarildi' then 'rad' else 'kutilmoqda' end, 'usul', 'kod',
             'vaqt', case when t.holat in ('qabul', 'qaytarildi') then t.yangilandi end, 'rol', 'texnadzor', 'tashkilot', null,
             'kim', case when v_egasi or t.tekshiruvchi_id = p_actor_id then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end) order by t.id), '[]'::jsonb) into v_q
      from public.t2_f2_tekshiruv t join public.t2_f2_tekshiruv_bog g on g.id = t.bog_id left join public.t2_foydalanuvchi u on u.id = t.tekshiruvchi_id where g.akt_id = v_id;
    v_y := v_y || v_q;

  -- 2) AOSR: imzolangan skan va blankda yozilgan komissiya a'zolari
  elsif v_m is not null and v_jadval = 't2_aosr' then
    select coalesce(jsonb_agg(jsonb_build_object('tur', 'imzoli_skan', 'holat', 'bajarildi', 'usul', 'qogoz_skan', 'vaqt', f.yaratildi, 'rol', null, 'tashkilot', v_komp,
             'kim', case when v_tomon then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end) order by f.id), '[]'::jsonb) into v_q
      from (select * from public.t2_aosr_fayl f0 where f0.aosr_id = v_id and f0.imzolangan order by f0.id desc limit 3) f left join public.t2_foydalanuvchi u on u.id = f.actor_id;
    v_y := v_y || v_q;
    -- Skan bo'lsa ham har a'zoning o'zi imzolagani tizimda alohida yozilmaydi: 'qogozda' (qog'ozdan tekshiriladi), skan yo'q bo'lsa 'kutilmoqda'.
    select v_y || coalesce(jsonb_agg(jsonb_build_object('tur', 'komissiya', 'holat', case when jsonb_array_length(v_q) > 0 then 'qogozda' else 'kutilmoqda' end, 'usul', 'qogoz', 'vaqt', null,
             'kim', case when v_tomon then nullif(btrim(e->>'fio'), '') end, 'rol', nullif(btrim(e->>'rol'), ''), 'tashkilot', case when v_tomon then nullif(btrim(e->>'tashkilot'), '') end) order by o), '[]'::jsonb) into v_y
      from public.t2_aosr a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.komissiya) = 'array' then a.komissiya else '[]'::jsonb end) with ordinality w(e, o)
     where a.id = v_id and a.kompaniya_id = n.kompaniya_id and o <= 12;

  -- 3) Shartnoma: haqiqiy imzo vaqti (ko'chirishda sukut bilan to'ldirilgan 'migratsiya' vaqti imzo sanasi EMAS)
  elsif v_m is not null and v_jadval = 't2_shartnoma' then
    select v_y || coalesce(jsonb_agg(jsonb_build_object('tur', 'shartnoma_imzo', 'holat', 'bajarildi', 'usul', case when s.imzo_usul = 'havola' then 'havola' else 'hisob' end, 'vaqt', s.imzo_vaqti, 'rol', null, 'tashkilot', null,
             'kim', case when v_tomon then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end)), '[]'::jsonb) into v_y
      from public.t2_shartnoma s left join public.t2_foydalanuvchi u on u.id = s.imzoladi_actor
     where s.id = v_id and s.kompaniya_id = n.kompaniya_id and s.imzo_vaqti is not null and s.imzo_usul in ('hisob', 'havola');
    v_sh := v_id;
  end if;

  -- 4) Tasdiqlash yo'li (hujjat aylanishi): eng oxirgi zanjir. Ism - faqat egasi va shu yo'lda qatnashgan kompaniyaga.
  select h.* into z from public.t2_hujjat_zanjir h where h.kompaniya_id = n.kompaniya_id and h.holat <> 'bekor'
     and ((v_jadval is not null and h.manba_jadval = v_jadval and h.manba_id = v_id) or (n.hujjat_id is not null and h.document_id = n.hujjat_id)) order by h.id desc limit 1;
  if z.id is not null then
    select v_y || coalesce(jsonb_agg(jsonb_build_object('tur', 'zanjir', 'usul', 'hisob', 'tartib', q.tartib, 'rol', q.rol, 'vaqt', q.qaror_vaqti, 'muddat', q.muddat,
             'holat', case q.holat when 'tasdiqlandi' then 'bajarildi' when 'rad' then 'rad' when 'qaytarildi' then 'rad' when 'navbat' then 'navbatda' else 'kutilmoqda' end,
             'tashkilot', case when p.ochiq or q.kompaniya_id = n.kompaniya_id then c.nom end,
             'kim', case when p.ochiq and q.actor_id is not null then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end) order by q.tartib), '[]'::jsonb) into v_y
      from public.t2_hujjat_zanjir_qadam q join public.t2_kompaniya c on c.id = q.kompaniya_id left join public.t2_foydalanuvchi u on u.id = q.actor_id
      cross join (select v_egasi or (v_tomon and exists (select 1 from public.t2_hujjat_zanjir_qadam w where w.zanjir_id = z.id and w.kompaniya_id = v_kt)) as ochiq) p
     where q.zanjir_id = z.id;
  end if;

  -- 5) Qayerga tegishli: loyiha › shartnoma › obyekt (faqat tomon; loyiha - ichki nom, faqat egasiga). Summa - faqat egasi va moliya huquqi bilan.
  if v_tomon then
    v_ob := coalesce((v_m->>'obyekt_id')::bigint, n.obyekt_id); v_sh := coalesce(v_sh, (v_m->>'shartnoma_id')::bigint);
    if v_egasi then
      select v_yol || coalesce(jsonb_agg(jsonb_build_object('tur', 'loyiha', 'nom', l.nom)), '[]'::jsonb) into v_yol
        from public.t2_obyekt o join public.t2_loyiha l on l.id = o.loyiha_id where o.id = v_ob and o.kompaniya_id = n.kompaniya_id and nullif(btrim(l.nom), '') is not null;
    end if;
    select v_yol || coalesce(jsonb_agg(jsonb_build_object('tur', 'shartnoma', 'nom', coalesce('№ ' || nullif(btrim(s.raqam), ''), s.nom))), '[]'::jsonb) into v_yol
      from public.t2_shartnoma s where s.id = v_sh and s.kompaniya_id = n.kompaniya_id and coalesce(nullif(btrim(s.raqam), ''), nullif(btrim(s.nom), '')) is not null;
    select v_yol || coalesce(jsonb_agg(jsonb_build_object('tur', 'obyekt', 'nom', o.nom)), '[]'::jsonb) into v_yol
      from public.t2_obyekt o where o.id = v_ob and o.kompaniya_id = n.kompaniya_id and nullif(btrim(o.nom), '') is not null;
  end if;
  if not (v_egasi and v_jadval = 't2_akt' and coalesce(public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'financial.read'), false)) then v_summa := null; end if;

  select jsonb_build_object('vaqt', n.vaqt, 'tashkilot', v_komp, 'kim', case when v_egasi then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end) into v_chiq
    from (select 1) d left join public.t2_foydalanuvchi u on u.id = n.chiqargan_id;
  return jsonb_build_object('ok', true, 'boglangan', v_topildi, 'yoli', v_y, 'yol', v_yol, 'summa', v_summa, 'chiqargan', v_chiq);
end $$;

revoke all on function public.t2_nashr_dalil_v1(text, bigint) from public, anon, authenticated;
grant execute on function public.t2_nashr_dalil_v1(text, bigint) to service_role;
commit;
