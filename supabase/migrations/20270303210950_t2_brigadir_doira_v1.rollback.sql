-- ROLLBACK 20270303210950: olti funksiya avvalgi ta'rifiga qaytadi, yordamchilar o'chadi. Ma'lumot o'zgarmaydi. DIQQAT: brigadir yana kompaniyaning istalgan xodimiga bonus qoralamasini yoza oladi.
begin;
set local lock_timeout = '3s';
do $do$
declare r record; v_oid oid; d text; v_n integer;
begin
  for r in select * from (values
    ('t2_maydon_davomat_yoz_v1', 6, $y$    if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and not public._t2_hr_brigadir_odami_v1(p_actor_id, p_kompaniya_id, (e->>'kadr_id')::bigint, date_trunc('month', p_sana)::date, false) then
      return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'kadr_id', (e->>'kadr_id')::bigint, 'error', 'Davomatni faqat o‘z brigadangizdagi odamlarga yozasiz.'); end if;
    if coalesce((e->>'ochir')::boolean, false) then continue; end if;$y$, $y$    if coalesce((e->>'ochir')::boolean, false) then continue; end if;$y$),
    ('t2_hr_xodimlar_v1', 2, $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) then -- brigadir ro'yxatida faqat o'zi tabel yoza oladigan odamlar
    v_res := v_res || jsonb_build_object('xodimlar', coalesce((select jsonb_agg(x order by i) from jsonb_array_elements(v_res->'xodimlar') with ordinality q(x, i)
      where public._t2_hr_brigadir_odami_v1(p_actor_id, p_kompaniya_id, (x->>'kadr_id')::bigint, date_trunc('month', now() at time zone 'Asia/Tashkent')::date, false)), '[]'::jsonb));
  end if;
  /*OBT-2*/ if not (public.t2_permission_allowed_v2$y$, $y$  /*OBT-2*/ if not (public.t2_permission_allowed_v2$y$),
    ('t2_maydon_brigada_azo_v1', 7, $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and (not public._t2_hr_brigadir_brigada_ozinikimi_v1(p_actor_id, p_kompaniya_id, p_brigada_id)
       -- boshqa brigadirning odamini o'ziga o'tkazmaydi
       or (p_amal = 'qosh' and exists (select 1 from public.t2_maydon_brigada_azo x join public.t2_maydon_brigada y on y.id = x.brigada_id and y.holat = 'faol'
             where x.kompaniya_id = p_kompaniya_id and x.kadr_id = p_kadr_id and x.brigada_id <> p_brigada_id and x.dan <= p_sana and (x.gacha is null or x.gacha >= p_sana)))
       -- idora xodimini brigadaga qo'shib, tabelini yozib qo'ymaydi
       or (p_amal = 'qosh' and not public._t2_hr_brigadir_qosha_oladi_v1(p_actor_id, p_kompaniya_id, p_kadr_id))) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Bu odam yoki brigada sizniki emas. Boshqa brigadadan yoki lavozimi noma’lum odamni prorab yoki kadrlar xodimi qo‘shadi.'); end if;
  if p_amal is null or p_amal not in ('qosh', 'chiqar') then$y$,
      $y$  if p_amal is null or p_amal not in ('qosh', 'chiqar') then$y$),
    ('t2_maydon_brigada_saqla_v1', 8, $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and (
       (p_brigadir_kadr_id is not null and not public._t2_hr_brigadir_ozimi_v1(p_actor_id, p_kompaniya_id, p_brigadir_kadr_id))
       or (p_brigada_id is not null and not public._t2_hr_brigadir_brigada_ozinikimi_v1(p_actor_id, p_kompaniya_id, p_brigada_id))) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Faqat o‘z brigadangizni o‘zgartirasiz. Brigadirni prorab yoki kadrlar xodimi tayinlaydi.'); end if;
  if v_nom is null or length(v_nom) > 120 then$y$,
      $y$  if v_nom is null or length(v_nom) > 120 then$y$),
    ('t2_hr_tabel_saqla_v1', 5, $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) then
    if exists (select 1 from jsonb_array_elements(p_qatorlar) e where coalesce(jsonb_typeof(e->'kun_asos'), '') <> 'object' and not public._t2_hr_brigadir_odami_v1(p_actor_id, p_kompaniya_id, (e->>'kadr_id')::bigint, v_oy, false)) then
      return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Tabelni faqat o‘z brigadangizdagi odamlarga yozasiz.'); end if;
    -- Telefon navbati (kun_asos bor): brigadadan chiqqan bitta odam qolganlarning kunini rad qildirmaydi, nomma-nom qaytadi.
    select coalesce(jsonb_agg(jsonb_build_object('kadr_id', (e->>'kadr_id')::bigint, 'sabab', 'brigada_emas') order by i) filter (where not z.ozi), '[]'::jsonb), coalesce(jsonb_agg(e order by i) filter (where z.ozi), '[]'::jsonb) into v_otk, p_qatorlar
      from jsonb_array_elements(p_qatorlar) with ordinality q(e, i) cross join lateral (select public._t2_hr_brigadir_odami_v1(p_actor_id, p_kompaniya_id, (e->>'kadr_id')::bigint, v_oy, false) as ozi) z;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_hr_tabel:'$y$,
      $y$  perform pg_advisory_xact_lock(hashtextextended('t2_hr_tabel:'$y$),
    ('t2_hr_tuzatma_saqla_v1', 5, $y$  if public._t2_hr_brigadir_cheklangan_v1(p_actor_id, p_kompaniya_id) and not public._t2_hr_brigadir_odami_v1(p_actor_id, p_kompaniya_id, v_kadr, v_oy, true) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA', 'error', 'Bonus va jarimani faqat o‘z brigadangizdagi odamga yozasiz. Brigadaga uni prorab yoki kadrlar xodimi qo‘shgan bo‘lishi kerak.'); end if;
  if v_tur is null or v_tur not in ('jarima', 'bonus') then$y$,
      $y$  if v_tur is null or v_tur not in ('jarima', 'bonus') then$y$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    continue when v_n = 0;
    d := pg_get_functiondef(v_oid);
    if position(r.eski in d) = 0 then continue; end if;
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $do$;
drop function if exists public._t2_hr_brigadir_odami_v1(bigint,bigint,bigint,date,boolean);
drop function if exists public._t2_hr_brigadir_qosha_oladi_v1(bigint,bigint,bigint);
drop function if exists public._t2_hr_brigadir_brigada_ozinikimi_v1(bigint,bigint,bigint);
drop function if exists public._t2_hr_brigadir_ozimi_v1(bigint,bigint,bigint);
drop function if exists public._t2_hr_brigadir_cheklangan_v1(bigint,bigint);
commit;
