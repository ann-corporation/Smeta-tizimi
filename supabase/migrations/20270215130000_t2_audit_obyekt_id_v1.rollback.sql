-- Rollback: 20270215130000_t2_audit_obyekt_id_v1. Funksiya matnlari avvalgi holiga qaytadi; ma'lumot o'zgarmaydi.
-- DIQQAT: bu xatoni ham qaytaradi (narx kuzatuvi yozish yana FK bilan yiqiladi).

do $yama$
declare r record; d text; n integer;
begin
  for r in select * from (values
    ('public.t2_narx_kuzatuv_yoz_v1(bigint,bigint,uuid,text,text,text,text,text,date,numeric,text,numeric,text,bigint,jsonb,text,date)',
      $q$'narx_kuzatuv_yozildi', 'narx_kuzatuv', null::bigint, 'kuzatuv_id=' || v_id || '; ' ||$q$,
      $q$'narx_kuzatuv_yozildi', 'narx_kuzatuv', v_id,$q$),
    ('public.t2_narx_kuzatuv_bekor_v1(bigint,bigint,bigint,integer)',
      $q$'narx_kuzatuv_bekor', 'narx_kuzatuv', null::bigint, 'kuzatuv_id=' || p_id,$q$,
      $q$'narx_kuzatuv_bekor', 'narx_kuzatuv', p_id, null,$q$),
    ('public.t2_haqiqiy_narx_yoz_v1(bigint,bigint,uuid,jsonb,jsonb)',
      $q$'haqiqiy_narx_yozildi', 'narx_kuzatuv', null::bigint, 'narx_manba_id=' || coalesce(v_mid::text, '-') || '; ' ||$q$,
      $q$'haqiqiy_narx_yozildi', 'narx_kuzatuv', v_mid,$q$),
    ('public.t2_narx_indeks_bekor_v1(bigint,bigint,bigint,integer,uuid)',
      $q$'narx_indeks_bekor', 'narx_indeks', null::bigint, 'narx_indeks_id=' || p_id,$q$,
      $q$'narx_indeks_bekor', 'narx_indeks', p_id, null,$q$),
    ('public.t2_shartnoma_narx_shart_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)',
      $q$'shartnoma_narx_shart_saqla', 'shartnoma', null::bigint, 'shartnoma_id=' || p_shartnoma_id || '; ' ||$q$,
      $q$'shartnoma_narx_shart_saqla', 'shartnoma', p_shartnoma_id,$q$),
    ('public.t2_narx_signal_sozlama_v1(bigint,bigint,numeric)',
      $q$'narx_signal_sozlama', 'narx_signal_sozlama', null::bigint,$q$,
      $q$'narx_signal_sozlama', 'narx_signal_sozlama', p_kompaniya_id,$q$),
    ('public.t2_price_basis_yarat_v1(bigint,bigint,text,jsonb,bigint,uuid)',
      $q$'price_basis_yarat', 'price_basis', null::bigint, 'price_basis_id=' || v_basis_id || '; ' ||$q$,
      $q$'price_basis_yarat', 'price_basis', v_basis_id,$q$),
    ('public.t2_shartnoma_karta_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)',
      $q$'shartnoma_karta_saqla', 'shartnoma', null::bigint, 'shartnoma_id=' || p_shartnoma_id || '; ' ||$q$,
      $q$'shartnoma_karta_saqla', 'shartnoma', p_shartnoma_id,$q$),
    ('public.t2_loyiha_qatnashchi_biriktir_v2(bigint,bigint,bigint,bigint,bigint,text,integer,uuid,text,text)',
      $q$'loyiha_qatnashchi_biriktirildi', 'loyiha', null::bigint, 'loyiha_id=' || p_loyiha_id || '; ' ||$q$,
      $q$'loyiha_qatnashchi_biriktirildi', 'loyiha', p_loyiha_id,$q$),
    ('public.t2_loyiha_qatnashchi_ochir_v2(bigint,bigint,bigint,integer,uuid,text)',
      $q$'loyiha_qatnashchi_uzildi','loyiha',null::bigint, 'loyiha_id=' || v_loyiha_id || '; ' ||$q$,
      $q$'loyiha_qatnashchi_uzildi','loyiha',v_loyiha_id,$q$),
    ('public.t2_mindmap_masul_v1(bigint,bigint,bigint,bigint,bigint,text,uuid)',
      $q$'mindmap_masul', v_tur, case when v_tur = 'obyekt' then v_ent end, v_tur || '_id=' || v_ent || '; ' ||$q$,
      $q$'mindmap_masul', v_tur, v_ent,$q$),
    ('public.t2_resurs_yarat_v2(bigint,bigint,text,jsonb,uuid,text)',
      $q$'resurs_yaratildi',p_tur,null::bigint,p_tur || '_id=' || v_id || '; ' ||$q$,
      $q$'resurs_yaratildi',p_tur,v_id,$q$),
    ('public.t2_resurs_yangila_v2(bigint,bigint,text,bigint,jsonb,integer,uuid,text)',
      $q$'resurs_yangilandi',p_tur,null::bigint,p_tur || '_id=' || p_id || '; ' ||$q$,
      $q$'resurs_yangilandi',p_tur,p_id,$q$),
    ('public.t2_resurs_bekor_v2(bigint,bigint,text,bigint,integer,uuid,text)',
      $q$'resurs_bekor_qilindi',p_tur,null::bigint,p_tur || '_id=' || p_id || '; ' ||$q$,
      $q$'resurs_bekor_qilindi',p_tur,p_id,$q$),
    ('public.t2_kamchilik_yubor_v1(bigint,bigint,text,text,bigint,text,jsonb,jsonb,jsonb,jsonb,bigint,boolean,uuid)',
      $q$'kamchilik_yubor', 'kamchilik', null::bigint, 'kamchilik_id=' || v_id || '; ' ||$q$,
      $q$'kamchilik_yubor', 'kamchilik', v_id,$q$),
    ('public.t2_kamchilik_triage_yoz_v1(bigint,boolean,text,text,text,text,text,bigint,text)',
      $q$'kamchilik_triage_xato', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$,
      $q$'kamchilik_triage_xato', 'kamchilik', p_id,$q$),
    ('public.t2_kamchilik_triage_yoz_v1(bigint,boolean,text,text,text,text,text,bigint,text)',
      $q$'kamchilik_triage', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$,
      $q$'kamchilik_triage', 'kamchilik', p_id,$q$),
    ('public.t2_kamchilik_holat_v1(bigint,bigint,text,text,numeric,bigint,uuid)',
      $q$'kamchilik_holat', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$,
      $q$'kamchilik_holat', 'kamchilik', p_id,$q$),
    ('public.t2_kamchilik_xabar_belgila_v1(bigint,boolean)',
      $q$'kamchilik_xabar', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$,
      $q$'kamchilik_xabar', 'kamchilik', p_id,$q$),
    ('public.t2_obuna_sorov_v1(bigint,bigint,text,text,integer,uuid)',
      $q$'obuna_sorov', 'obuna', null::bigint, 'sorov_id=' || v_id || '; ' ||$q$,
      $q$'obuna_sorov', 'obuna', v_id,$q$),
    ('public.t2_obuna_ortiqcha_v1(bigint,bigint,boolean,uuid)',
      $q$'obuna_ortiqcha', 'obuna', null::bigint, 'obuna_id=' || o.id || '; ' ||$q$,
      $q$'obuna_ortiqcha', 'obuna', o.id,$q$),
    ('public.t2_boshqaruv_obuna_ber_v1(bigint,text,bigint,bigint,text,integer,uuid)',
      $q$'obuna_ber', 'obuna', null::bigint, 'obuna_id=' || v_ob || '; ' ||$q$,
      $q$'obuna_ber', 'obuna', v_ob,$q$),
    ('public.t2_boshqaruv_obuna_bekor_v1(bigint,bigint,text,uuid)',
      $q$'obuna_bekor', 'obuna', null::bigint, 'obuna_id=' || o.id || '; ' ||$q$,
      $q$'obuna_bekor', 'obuna', o.id,$q$),
    ('public.t2_boshqaruv_obuna_sorov_hal_v1(bigint,bigint,text,text,uuid)',
      $q$'obuna_sorov_hal', 'obuna', null::bigint, 'sorov_id=' || s.id || '; ' ||$q$,
      $q$'obuna_sorov_hal', 'obuna', s.id,$q$),
    ('public.t2_boshqaruv_xarajat_saqla_v1(bigint,date,text,text,numeric,text,text,uuid)',
      $q$case when v_yangi then 'yarat' else 'yangila' end, null::bigint, 'xarajat_id=' || v_id || '; ' ||$q$,
      $q$case when v_yangi then 'yarat' else 'yangila' end, v_id,$q$),
    ('public.t2_token_kvitansiya_qaytar_v1(bigint,bigint,text,text,uuid)',
      $q$'token_kvitansiya_qaytar', 'token', null::bigint,$q$,
      $q$'token_kvitansiya_qaytar', 'token', v_k.id,$q$),
    ('public.t2_token_referal_bekor_v1(bigint,bigint,text,uuid)',
      $q$'token_referal_bekor', 'token', null::bigint,$q$,
      $q$'token_referal_bekor', 'token', p_referal_id,$q$),
    ('public.t2_token_referal_bogla_v1(bigint,text,text,uuid)',
      $q$'token_referal_bogla', 'token', null::bigint,$q$,
      $q$'token_referal_bogla', 'token', v_inv,$q$),
    ('public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)',
      $q$'code', 'KUZATUV_XATO', 'sabab', pg_catalog.left(sqlstate || ': ' || sqlerrm, 200));$q$,
      $q$'code', 'KUZATUV_XATO');$q$),
    ('public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)',
      $q$'code', v_k -> 'code') || case when v_k ? 'sabab' then pg_catalog.jsonb_build_object('sabab', v_k -> 'sabab') else '{}'::jsonb end);$q$,
      $q$'code', v_k -> 'code'));$q$),
    ('public._t2_yet_narx_manba_yoz(bigint,bigint,text)',
      $q$exception
    when others then raise warning 'T2_NARX_MANBA: buyurtma % manbasi yozilmadi: % %', p_buyurtma_id, sqlstate, sqlerrm;$q$,
      $q$exception when others then$q$)
  ) as v(imzo, eski, yangi) loop
    if to_regprocedure(r.imzo) is null then raise warning 'AUDIT_OBYEKT: % yo''q, o''tkazildi', r.imzo; continue; end if;
    d := pg_get_functiondef(to_regprocedure(r.imzo));
    if position(r.yangi in d) > 0 and position(r.eski in d) = 0 then continue; end if;   -- allaqachon qo'llangan
    n := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if n <> 1 then raise exception 'AUDIT_OBYEKT: % ichida kutilgan parcha % marta (1 kerak): %', r.imzo, n, r.eski; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $yama$;

create or replace function public.t2_haqiqiy_narx_toldir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_limit integer default 100,
  p_izoh text default '1C davr o''rtacha narxi: nakladnoyning o''z narxi emas', p_manba_id bigint default null)
returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare v record; v_r jsonb; v_n integer := 0; v_x integer := 0; v_qoldi bigint; v_nds text := 'nomalum';
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_manba_id is not null then
    select m.nds_holati into v_nds from public.t2_narx_manba m where m.id = p_manba_id and m.kompaniya_id = p_kompaniya_id and m.tur in ('faktura', 'kp');
    if not found then return pg_catalog.jsonb_build_object('ok', false, 'code', 'MANBA_NOT_FOUND'); end if;
    -- narx_keyin «QQS siz» deb o'qiladi: QQS bilan yozilgan manbaning narxi unga aynan teng bo'la olmaydi.
    if v_nds = 'nds_bilan' then return pg_catalog.jsonb_build_object('ok', false, 'code', 'NDS_MOS_EMAS'); end if;
  end if;
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  for v in
    select k.harakat_id, k.narx, k.kim from public.t2_ombor_narx_keyin k
      join public.t2_sklad_harakat h on h.id = k.harakat_id and h.kompaniya_id = k.kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod'
     where k.kompaniya_id = p_kompaniya_id and pg_catalog.btrim(coalesce(h.nomi, '')) <> ''
       and (p_manba_id is null or (public._t2_pul_yaxlit_v1(k.narx), public.t2_resurs_birlik_kalit(h.birligi)) in (
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null))
       and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = k.harakat_id and z.holat = 'faol')
       and not exists (select 1 from public.t2_narx_kuzatuv z where z.operation_id = pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || k.harakat_id::text)::uuid)
     order by k.harakat_id limit least(greatest(coalesce(p_limit, 100), 1), 500)
  loop
    begin
      v_r := public.t2_narx_kuzatuv_yoz_v1(p_kompaniya_id, p_actor_id, pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || v.harakat_id::text)::uuid,
        null, h.nomi, h.birligi, 'МАТ', null, h.sana::date, v.narx, v_nds, null, 'prixod', v.harakat_id,
        pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object('kelib', 'toldirish', 'narx_manba_id', p_manba_id, 'izoh', p_izoh, 'kim', v.kim, 'nom', h.nomi, 'birlik', h.birligi, 'sklad_id', h.c11_sklad_id,
          'postavshik', nullif(pg_catalog.btrim(coalesce(h.postavshik, '')), ''))), 'taxminiy', null)
        from public.t2_sklad_harakat h where h.id = v.harakat_id and h.kompaniya_id = p_kompaniya_id;
    exception when others then v_r := null;   -- bitta yaroqsiz qator qolganini to'xtatmaydi
    end;
    if coalesce((v_r ->> 'ok')::boolean, false) then v_n := v_n + 1; else v_x := v_x + 1; end if;
  end loop;
  select count(*) into v_qoldi from public.t2_ombor_narx_keyin k
    join public.t2_sklad_harakat h on h.id = k.harakat_id and h.kompaniya_id = k.kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod'
   where k.kompaniya_id = p_kompaniya_id and pg_catalog.btrim(coalesce(h.nomi, '')) <> ''
       and (p_manba_id is null or (public._t2_pul_yaxlit_v1(k.narx), public.t2_resurs_birlik_kalit(h.birligi)) in (
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null))
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = k.harakat_id and z.holat = 'faol')
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.operation_id = pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || k.harakat_id::text)::uuid);
  return pg_catalog.jsonb_build_object('ok', true, 'yozildi', v_n, 'xato', v_x, 'qoldi', v_qoldi);
end $function$;

create or replace function public.t2_obyekt_narx_kesh_yangila_v1(
  p_byudjet_s integer default 40, p_rejim text default 'iflos', p_sana date default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp
as $function$
declare
  r record; v_t0 timestamptz := clock_timestamp(); v_soni integer := 0; v_qoldi integer := 0; v_xato integer := 0; v_x jsonb;
  v_sana date := coalesce(p_sana, (now() at time zone 'Asia/Tashkent')::date);
begin
  if p_rejim is null or p_rejim not in ('iflos', 'kesh', 'barchasi') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  if not pg_try_advisory_xact_lock(hashtext('t2_obyekt_narx_kesh_yangila_v1')) then
    return jsonb_build_object('ok', true, 'o_tkazildi', 'band');
  end if;
  for r in
    select o.id as obyekt_id
      from public.t2_obyekt o
      left join public.t2_obyekt_narx_iflos i on i.obyekt_id = o.id
      left join public.t2_obyekt_narx_kesh k on k.obyekt_id = o.id and k.hisob_sana = v_sana
     where case p_rejim
             when 'barchasi' then true
             when 'kesh' then exists (select 1 from public.t2_obyekt_narx_kesh x where x.obyekt_id = o.id)
             else i.obyekt_id is not null and (k.obyekt_id is null or k.iflos_versiya < i.versiya)
           end
     order by i.vaqt nulls last, o.id
  loop
    if extract(epoch from clock_timestamp() - v_t0) >= greatest(coalesce(p_byudjet_s, 40), 0) then v_qoldi := v_qoldi + 1; continue; end if;
    begin
      v_x := public._t2_narx_kesh_yoz_v1(r.obyekt_id, v_sana);
      if coalesce(v_x->>'ok', 'false') = 'true' then v_soni := v_soni + 1; else v_xato := v_xato + 1; end if;
    exception when others then
      v_xato := v_xato + 1;   -- bitta obyekt xatosi butun partiyani to'xtatmasin
    end;
  end loop;
  return jsonb_build_object('ok', true, 'hisoblandi', v_soni, 'qoldi', v_qoldi, 'xato', v_xato, 'hisob_sana', v_sana);
end $function$;

revoke all on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) from public, anon, authenticated;
grant execute on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) to service_role;
revoke all on function public.t2_obyekt_narx_kesh_yangila_v1(integer, text, date) from public, anon, authenticated;
grant execute on function public.t2_obyekt_narx_kesh_yangila_v1(integer, text, date) to service_role;
