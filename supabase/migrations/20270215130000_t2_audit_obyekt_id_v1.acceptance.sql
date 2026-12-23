-- Acceptance (BEGIN..ROLLBACK): hech bir funksiya auditga begona id bermaydi; narx kuzatuvi haqiqiy FK bilan yoziladi va bekor bo'ladi.
begin;
do $acc$
declare r record; d text; k bigint; a bigint; j jsonb; v_id bigint; n integer;
begin
  for r in select * from (values
    ('public.t2_narx_kuzatuv_yoz_v1(bigint,bigint,uuid,text,text,text,text,text,date,numeric,text,numeric,text,bigint,jsonb,text,date)',
      $q$'narx_kuzatuv_yozildi', 'narx_kuzatuv', v_id,$q$, $q$'narx_kuzatuv_yozildi', 'narx_kuzatuv', null::bigint, 'kuzatuv_id=' || v_id || '; ' ||$q$),
    ('public.t2_narx_kuzatuv_bekor_v1(bigint,bigint,bigint,integer)',
      $q$'narx_kuzatuv_bekor', 'narx_kuzatuv', p_id, null,$q$, $q$'narx_kuzatuv_bekor', 'narx_kuzatuv', null::bigint, 'kuzatuv_id=' || p_id,$q$),
    ('public.t2_haqiqiy_narx_yoz_v1(bigint,bigint,uuid,jsonb,jsonb)',
      $q$'haqiqiy_narx_yozildi', 'narx_kuzatuv', v_mid,$q$, $q$'haqiqiy_narx_yozildi', 'narx_kuzatuv', null::bigint, 'narx_manba_id=' || coalesce(v_mid::text, '-') || '; ' ||$q$),
    ('public.t2_narx_indeks_bekor_v1(bigint,bigint,bigint,integer,uuid)',
      $q$'narx_indeks_bekor', 'narx_indeks', p_id, null,$q$, $q$'narx_indeks_bekor', 'narx_indeks', null::bigint, 'narx_indeks_id=' || p_id,$q$),
    ('public.t2_shartnoma_narx_shart_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)',
      $q$'shartnoma_narx_shart_saqla', 'shartnoma', p_shartnoma_id,$q$, $q$'shartnoma_narx_shart_saqla', 'shartnoma', null::bigint, 'shartnoma_id=' || p_shartnoma_id || '; ' ||$q$),
    ('public.t2_narx_signal_sozlama_v1(bigint,bigint,numeric)',
      $q$'narx_signal_sozlama', 'narx_signal_sozlama', p_kompaniya_id,$q$, $q$'narx_signal_sozlama', 'narx_signal_sozlama', null::bigint,$q$),
    ('public.t2_price_basis_yarat_v1(bigint,bigint,text,jsonb,bigint,uuid)',
      $q$'price_basis_yarat', 'price_basis', v_basis_id,$q$, $q$'price_basis_yarat', 'price_basis', null::bigint, 'price_basis_id=' || v_basis_id || '; ' ||$q$),
    ('public.t2_shartnoma_karta_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)',
      $q$'shartnoma_karta_saqla', 'shartnoma', p_shartnoma_id,$q$, $q$'shartnoma_karta_saqla', 'shartnoma', null::bigint, 'shartnoma_id=' || p_shartnoma_id || '; ' ||$q$),
    ('public.t2_loyiha_qatnashchi_biriktir_v2(bigint,bigint,bigint,bigint,bigint,text,integer,uuid,text,text)',
      $q$'loyiha_qatnashchi_biriktirildi', 'loyiha', p_loyiha_id,$q$, $q$'loyiha_qatnashchi_biriktirildi', 'loyiha', null::bigint, 'loyiha_id=' || p_loyiha_id || '; ' ||$q$),
    ('public.t2_loyiha_qatnashchi_ochir_v2(bigint,bigint,bigint,integer,uuid,text)',
      $q$'loyiha_qatnashchi_uzildi','loyiha',v_loyiha_id,$q$, $q$'loyiha_qatnashchi_uzildi','loyiha',null::bigint, 'loyiha_id=' || v_loyiha_id || '; ' ||$q$),
    ('public.t2_mindmap_masul_v1(bigint,bigint,bigint,bigint,bigint,text,uuid)',
      $q$'mindmap_masul', v_tur, v_ent,$q$, $q$'mindmap_masul', v_tur, case when v_tur = 'obyekt' then v_ent end, v_tur || '_id=' || v_ent || '; ' ||$q$),
    ('public.t2_resurs_yarat_v2(bigint,bigint,text,jsonb,uuid,text)',
      $q$'resurs_yaratildi',p_tur,v_id,$q$, $q$'resurs_yaratildi',p_tur,null::bigint,p_tur || '_id=' || v_id || '; ' ||$q$),
    ('public.t2_resurs_yangila_v2(bigint,bigint,text,bigint,jsonb,integer,uuid,text)',
      $q$'resurs_yangilandi',p_tur,p_id,$q$, $q$'resurs_yangilandi',p_tur,null::bigint,p_tur || '_id=' || p_id || '; ' ||$q$),
    ('public.t2_resurs_bekor_v2(bigint,bigint,text,bigint,integer,uuid,text)',
      $q$'resurs_bekor_qilindi',p_tur,p_id,$q$, $q$'resurs_bekor_qilindi',p_tur,null::bigint,p_tur || '_id=' || p_id || '; ' ||$q$),
    ('public.t2_kamchilik_yubor_v1(bigint,bigint,text,text,bigint,text,jsonb,jsonb,jsonb,jsonb,bigint,boolean,uuid)',
      $q$'kamchilik_yubor', 'kamchilik', v_id,$q$, $q$'kamchilik_yubor', 'kamchilik', null::bigint, 'kamchilik_id=' || v_id || '; ' ||$q$),
    ('public.t2_kamchilik_triage_yoz_v1(bigint,boolean,text,text,text,text,text,bigint,text)',
      $q$'kamchilik_triage_xato', 'kamchilik', p_id,$q$, $q$'kamchilik_triage_xato', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$),
    ('public.t2_kamchilik_triage_yoz_v1(bigint,boolean,text,text,text,text,text,bigint,text)',
      $q$'kamchilik_triage', 'kamchilik', p_id,$q$, $q$'kamchilik_triage', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$),
    ('public.t2_kamchilik_holat_v1(bigint,bigint,text,text,numeric,bigint,uuid)',
      $q$'kamchilik_holat', 'kamchilik', p_id,$q$, $q$'kamchilik_holat', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$),
    ('public.t2_kamchilik_xabar_belgila_v1(bigint,boolean)',
      $q$'kamchilik_xabar', 'kamchilik', p_id,$q$, $q$'kamchilik_xabar', 'kamchilik', null::bigint, 'kamchilik_id=' || p_id || '; ' ||$q$),
    ('public.t2_obuna_sorov_v1(bigint,bigint,text,text,integer,uuid)',
      $q$'obuna_sorov', 'obuna', v_id,$q$, $q$'obuna_sorov', 'obuna', null::bigint, 'sorov_id=' || v_id || '; ' ||$q$),
    ('public.t2_obuna_ortiqcha_v1(bigint,bigint,boolean,uuid)',
      $q$'obuna_ortiqcha', 'obuna', o.id,$q$, $q$'obuna_ortiqcha', 'obuna', null::bigint, 'obuna_id=' || o.id || '; ' ||$q$),
    ('public.t2_boshqaruv_obuna_ber_v1(bigint,text,bigint,bigint,text,integer,uuid)',
      $q$'obuna_ber', 'obuna', v_ob,$q$, $q$'obuna_ber', 'obuna', null::bigint, 'obuna_id=' || v_ob || '; ' ||$q$),
    ('public.t2_boshqaruv_obuna_bekor_v1(bigint,bigint,text,uuid)',
      $q$'obuna_bekor', 'obuna', o.id,$q$, $q$'obuna_bekor', 'obuna', null::bigint, 'obuna_id=' || o.id || '; ' ||$q$),
    ('public.t2_boshqaruv_obuna_sorov_hal_v1(bigint,bigint,text,text,uuid)',
      $q$'obuna_sorov_hal', 'obuna', s.id,$q$, $q$'obuna_sorov_hal', 'obuna', null::bigint, 'sorov_id=' || s.id || '; ' ||$q$),
    ('public.t2_boshqaruv_xarajat_saqla_v1(bigint,date,text,text,numeric,text,text,uuid)',
      $q$case when v_yangi then 'yarat' else 'yangila' end, v_id,$q$, $q$case when v_yangi then 'yarat' else 'yangila' end, null::bigint, 'xarajat_id=' || v_id || '; ' ||$q$),
    ('public.t2_token_kvitansiya_qaytar_v1(bigint,bigint,text,text,uuid)',
      $q$'token_kvitansiya_qaytar', 'token', v_k.id,$q$, $q$'token_kvitansiya_qaytar', 'token', null::bigint,$q$),
    ('public.t2_token_referal_bekor_v1(bigint,bigint,text,uuid)',
      $q$'token_referal_bekor', 'token', p_referal_id,$q$, $q$'token_referal_bekor', 'token', null::bigint,$q$),
    ('public.t2_token_referal_bogla_v1(bigint,text,text,uuid)',
      $q$'token_referal_bogla', 'token', v_inv,$q$, $q$'token_referal_bogla', 'token', null::bigint,$q$),
    ('public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)',
      $q$'code', 'KUZATUV_XATO');$q$, $q$'code', 'KUZATUV_XATO', 'sabab', pg_catalog.left(sqlstate || ': ' || sqlerrm, 200));$q$),
    ('public.t2_ombor_prixod_v3(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,numeric,text,numeric,uuid,text)',
      $q$'code', v_k -> 'code'));$q$, $q$'code', v_k -> 'code') || case when v_k ? 'sabab' then pg_catalog.jsonb_build_object('sabab', v_k -> 'sabab') else '{}'::jsonb end);$q$),
    ('public._t2_yet_narx_manba_yoz(bigint,bigint,text)',
      $q$exception when others then$q$, $q$exception
    when others then raise warning 'T2_NARX_MANBA: buyurtma % manbasi yozilmadi: % %', p_buyurtma_id, sqlstate, sqlerrm;$q$)
  ) as v(imzo, eski, yangi) loop
    if to_regprocedure(r.imzo) is null then raise warning 'ACC0: % yo''q', r.imzo; continue; end if;
    d := pg_get_functiondef(to_regprocedure(r.imzo));
    if position(r.yangi in d) = 0 or position(r.eski in d) > 0 then raise exception 'ACC1: % tuzatilmagan', r.imzo; end if;
  end loop;
  foreach d in array array['public.t2_haqiqiy_narx_toldir_v1(bigint,bigint,integer,text,bigint)', 'public.t2_obyekt_narx_kesh_yangila_v1(integer,text,date)'] loop
    if position('xatolar' in pg_get_functiondef(d::regprocedure)) = 0 then raise exception 'ACC2: % xato sababini yashiradi', d; end if;
    if has_function_privilege('anon', d, 'execute') or has_function_privilege('authenticated', d, 'execute') then raise exception 'ACC3: % ochiq', d; end if;
    if not has_function_privilege('service_role', d, 'execute') then raise exception 'ACC4: % service_role ga yopiq', d; end if;
  end loop;
  if not exists (select 1 from pg_constraint c where c.conrelid = 'public.t2_audit_log'::regclass and c.contype = 'f' and c.confrelid = 'public.t2_obyekt'::regclass) then
    raise exception 'ACC5: t2_audit_log -> t2_obyekt FK yo''q';
  end if;
  -- Sintetik kompaniya: kuzatuv yozish va bekor qilish (hammasi ROLLBACK bo'ladi)
  insert into public.t2_kompaniya (nom, kod, inn, faol) values ('ACC_AUDIT_FK', 'ACC-AFK', '920000091', true) returning id into k;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('acc_audit_fk', 'ACC', 'faol') returning id into a;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (a, k, 'boss', 'faol');
  j := public.t2_narx_kuzatuv_yoz_v1(k, a, gen_random_uuid(), null, 'ACC sement', 'tn', 'МАТ', null, current_date, 1000, 'nds_siz', null, 'qol', null, null, 'kuzatilgan', null);
  if (j ->> 'ok')::boolean is not true then raise exception 'ACC6: %', j; end if;
  v_id := (j ->> 'id')::bigint;
  j := public.t2_narx_kuzatuv_bekor_v1(k, a, v_id, 1);
  if (j ->> 'ok')::boolean is not true then raise exception 'ACC7: %', j; end if;
  select count(*) into n from public.t2_audit_log l where l.kompaniya_id = k and l.modul = 'narx_kuzatuv' and l.obyekt_id is null
     and (l.tafsilot = 'kuzatuv_id=' || v_id or l.tafsilot like 'kuzatuv_id=' || v_id || '; manba_tur=qol;%');
  if n <> 2 then raise exception 'ACC8: audit qatorlari % (2 kerak)', n; end if;
  raise notice 'ACCEPTANCE OK 20270215130000_t2_audit_obyekt_id_v1';
end $acc$;
rollback;
