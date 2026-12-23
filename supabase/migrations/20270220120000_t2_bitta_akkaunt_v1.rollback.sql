-- ROLLBACK 20270220120000_t2_bitta_akkaunt_v1. DIQQAT: birlashtirish jurnali ham o'chadi — bajarilgan birlashtirishlarni qaytarib bo'lmay qoladi.
-- Shuning uchun faol (qaytarish muddati tugamagan) birlashtirish bo'lsa rollback TO'XTAYDI: avval pultda qaytaring yoki jurnaldan nusxa oling.
do $r$ begin
  if to_regclass('public.t2_akkaunt_birlashtirish') is not null and exists (select 1 from public.t2_akkaunt_birlashtirish where holat = 'bajarildi' and qaytarish_muddati > now()) then
    raise exception 'ROLLBACK TOXTADI: qaytarish muddati tugamagan birlashtirish bor';
  end if;
end $r$;
drop trigger if exists t2_akkaunt_telefon_izi on public.t2_foydalanuvchi;
drop trigger if exists t2_akkaunt_qurilma_izi on public.t2_bildirishnoma_qurilma;

-- 20270212004950 dagi ta'riflar (o'zgarishsiz)
create or replace function public.t2_telefon_gateway_boshla_v1(p_actor_id bigint, p_telefon text, p_ip_belgi text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_tel text := btrim(coalesce(p_telefon, '')); v_prev public.t2_telefon_gateway_log%rowtype; v_id bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_actor_id is null or p_actor_id <= 0 or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if v_tel !~ '^\+998[2-9][0-9]{8}$' then return jsonb_build_object('ok', false, 'code', 'TELEFON_NOTOGRI'); end if;
  select * into v_prev from public.t2_telefon_gateway_log where operation_id = p_operation_id;
  if found then
    if v_prev.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'log_id', v_prev.id, 'holat', v_prev.holat, 'request_id', v_prev.request_id);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_telefon_gateway', 0));
  if public._t2_token_sinov_tel_v1(p_actor_id) = v_tel then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_TASDIQLANGAN'); end if;
  if exists (select 1 from public.t2_foydalanuvchi where telefon_e164 = v_tel and id <> p_actor_id) then return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND'); end if;
  if (select count(*) from public.t2_telefon_gateway_log where holat <> 'xato' and yaratildi > now() - interval '24 hours') >= coalesce(public._t2_token_sinov_s_v1('kunlik_limit'), 200) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_KUNLIK');
  end if;
  if p_ip_belgi is not null and (select count(*) from public.t2_telefon_gateway_log where ip_belgi = p_ip_belgi and yaratildi > now() - interval '1 hour') >= coalesce(public._t2_token_sinov_s_v1('ip_soatlik_limit'), 5) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_IP');
  end if;
  if (select count(*) from public.t2_telefon_gateway_log where telefon_e164 = v_tel and yaratildi > now() - interval '24 hours') >= coalesce(public._t2_token_sinov_s_v1('telefon_kunlik_limit'), 3) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_TELEFON');
  end if;
  if (select count(*) from public.t2_telefon_gateway_log where foydalanuvchi_id = p_actor_id and yaratildi > now() - interval '24 hours') >= coalesce(public._t2_token_sinov_s_v1('hisob_kunlik_limit'), 5) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_HISOB');
  end if;
  insert into public.t2_telefon_gateway_log (foydalanuvchi_id, telefon_e164, ip_belgi, operation_id) values (p_actor_id, v_tel, p_ip_belgi, p_operation_id) returning id into v_id;
  perform public._t2_token_sinov_audit_v1('gateway_rezerv', p_actor_id, null, v_tel, p_actor_id, jsonb_build_object('log_id', v_id));
  return jsonb_build_object('ok', true, 'log_id', v_id,
    'kod_uzunlik', least(greatest(coalesce(public._t2_token_sinov_s_v1('kod_uzunlik'), 6), 4), 8)::int,
    'ttl', least(greatest(coalesce(public._t2_token_sinov_s_v1('ttl_soniya'), 300), 30), 3600)::int);
end $f$;

create or replace function public.t2_telefon_gateway_tasdiqla_v1(p_actor_id bigint, p_log_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare r public.t2_telefon_gateway_log%rowtype; v_b jsonb;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_telefon_tasdiq:' || p_actor_id, 0));
  select * into r from public.t2_telefon_gateway_log where id = p_log_id and foydalanuvchi_id = p_actor_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if r.holat = 'tasdiqlandi' then return jsonb_build_object('ok', true, 'takror', true, 'bonus', (public._t2_token_sinov_chiqar_v1(p_actor_id, false, null))->>'bonus'); end if;
  if r.holat <> 'yuborildi' then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  begin
    update public.t2_foydalanuvchi set telefon_e164 = r.telefon_e164, telefon = r.telefon_e164, telefon_manba = 'gateway', telefon_tasdiqlangan = true where id = p_actor_id and holat = 'faol';
  exception when unique_violation then
    update public.t2_telefon_gateway_log set holat = 'bekor', xato = 'TELEFON_BAND', yangilandi = now() where id = r.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND');
  end;
  if not found then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  update public.t2_telefon_gateway_log set holat = 'tasdiqlandi', yangilandi = now() where id = r.id;
  perform public._t2_token_sinov_audit_v1('telefon_tasdiqlandi', p_actor_id, null, r.telefon_e164, p_actor_id, jsonb_build_object('manba', 'gateway', 'log_id', r.id));
  v_b := public._t2_token_sinov_chiqar_v1(p_actor_id, false, null);
  return jsonb_build_object('ok', true, 'telefon', r.telefon_e164, 'bonus', v_b->>'bonus', 'sabab', v_b->>'sabab');
end $f$;

create or replace function public.t2_telefon_telegram_tasdiqla_v1(p_actor_id bigint, p_nonce_xesh text, p_brauzer_xesh text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v public.t2_kirish_nonce%rowtype; v_u public.t2_foydalanuvchi%rowtype; v_b jsonb;
begin
  if p_actor_id is null or p_actor_id <= 0 or coalesce(p_nonce_xesh, '') !~ '^[0-9a-f]{64}$' or coalesce(p_brauzer_xesh, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_telefon_tasdiq:' || p_actor_id, 0));
  select * into v from public.t2_kirish_nonce where nonce_xesh = p_nonce_xesh for update;
  if not found or v.maqsad <> 'dokaz' or v.actor_id is distinct from p_actor_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.brauzer_xesh <> p_brauzer_xesh then
    update public.t2_kirish_nonce set xato_urinish = xato_urinish + 1, holat = case when xato_urinish + 1 >= 5 and holat <> 'ishlatildi' then 'bekor' else holat end where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
  end if;
  if v.holat in ('ishlatildi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.sorov_soni >= 400 then
    update public.t2_kirish_nonce set holat = 'bekor' where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'LIMIT');
  end if;
  update public.t2_kirish_nonce set sorov_soni = sorov_soni + 1 where id = v.id;
  if v.tugaydi <= now() then
    update public.t2_kirish_nonce set holat = 'bekor' where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'MUDDATI_OTGAN');
  end if;
  if v.holat <> 'tasdiqlandi' then return jsonb_build_object('ok', true, 'holat', 'kutmoqda'); end if;
  select * into v_u from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if coalesce(v.telefon_e164, '') !~ '^\+998[2-9][0-9]{8}$' then
    update public.t2_kirish_nonce set holat = 'bekor', ishlatildi_at = now() where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_NOTOGRI');
  end if;
  if public._t2_token_sinov_tel_v1(p_actor_id) is not null and v_u.telefon_e164 is distinct from v.telefon_e164 then
    update public.t2_kirish_nonce set holat = 'bekor', ishlatildi_at = now() where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BOSHQA');
  end if;
  begin
    update public.t2_foydalanuvchi set telefon_e164 = v.telefon_e164, telefon = v.telefon_e164, telefon_manba = 'telegram', telefon_tasdiqlangan = true where id = p_actor_id;
  exception when unique_violation then
    update public.t2_kirish_nonce set holat = 'bekor', ishlatildi_at = now() where id = v.id;
    return jsonb_build_object('ok', false, 'code', 'TELEFON_BAND');
  end;
  update public.t2_kirish_nonce set holat = 'ishlatildi', ishlatildi_at = now() where id = v.id;
  perform public._t2_token_sinov_audit_v1('telefon_tasdiqlandi', p_actor_id, null, v.telefon_e164, p_actor_id, jsonb_build_object('manba', 'telegram_bot'));
  v_b := public._t2_token_sinov_chiqar_v1(p_actor_id, false, null);
  return jsonb_build_object('ok', true, 'holat', 'tayyor', 'telefon', v.telefon_e164, 'bonus', v_b->>'bonus', 'sabab', v_b->>'sabab');
end $f$;

drop function if exists public.t2_akkaunt_birlashtir_qaytar_v1(bigint, bigint, text, uuid);
drop function if exists public.t2_akkaunt_birlashtir_v1(bigint, bigint, bigint, text, boolean, uuid);
drop function if exists public.t2_akkaunt_boshqa_odam_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_akkaunt_shubha_royxat_v1(bigint, integer);
drop function if exists public._t2_akkaunt_xulosa_v1(bigint);
drop function if exists public._t2_akkaunt_belgilar_v1();
drop function if exists public._t2_asosiy_akkauntmi_v1(bigint);
drop function if exists public.t2_asosiy_akkaunt_v1(bigint);
drop function if exists public._t2_yb_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_bz_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_tomon_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_kadr_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_loyiha_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_nazorat_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_hm_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_sotuv_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_platforma_akkaunt_qaytar_v1(bigint, bigint, jsonb);
drop function if exists public._t2_token_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_sklad_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_yb_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_bz_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_tomon_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_kadr_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_loyiha_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_nazorat_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_hm_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_sotuv_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_platforma_akkaunt_kochir_v1(bigint, bigint, boolean);
drop function if exists public._t2_akkaunt_sanoq_v1(jsonb, jsonb, text, bigint);
drop function if exists public._t2_akkaunt_iz_v1(jsonb, text);
drop function if exists public._t2_akkaunt_qurilma_izi_trg();
drop function if exists public._t2_akkaunt_telefon_izi_trg();
drop function if exists public._t2_akkaunt_signal_yoz_v1(text, bigint, bigint);
drop function if exists public._t2_telefon_band_v1(text, bigint);
drop function if exists public._t2_ism_oxshash_v1(text, text);
drop function if exists public._t2_ism_kalit_v1(text);
drop function if exists public._t2_akkaunt_xesh_v1(text, text);
do $$ begin if to_regclass('public.t2_arxiv_siyosat') is not null then delete from public.t2_arxiv_siyosat where jadval = 't2_akkaunt_birlashtirish_jurnal'; end if; end $$;
drop table if exists public.t2_akkaunt_birlashtirish_jurnal;
drop table if exists public.t2_akkaunt_birlashtirish;
drop table if exists public.t2_akkaunt_juftlik;
drop table if exists public.t2_akkaunt_signal;
drop table if exists public.t2_akkaunt_qurilma_izi;
drop table if exists public.t2_akkaunt_telefon_izi;
drop table if exists public.t2_akkaunt_sozlama;
notify pgrst, 'reload schema';
