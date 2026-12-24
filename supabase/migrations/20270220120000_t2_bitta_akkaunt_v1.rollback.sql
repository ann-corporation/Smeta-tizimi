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

-- 20261110200000 va 20261218600000 dagi ta'riflar (o'zgarishsiz): odamning o'zi birlashtirishi eski yo'liga qaytadi (rad qoidalarisiz)
create or replace function public.t2_hisob_birlashtir_v1(p_actor_id bigint, p_login text, p_parol text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_a public.t2_foydalanuvchi%rowtype; v_o public.t2_foydalanuvchi%rowtype; v_oid bigint;
  v_r public.t2_azolik%rowtype; v_ex public.t2_azolik%rowtype;
  v_koch jsonb := '[]'::jsonb; v_qolgan jsonb := '[]'::jsonb; v_boshqa jsonb := '{}'::jsonb;
  v_spec text; v_t text; v_c text; v_k text; v_q text; v_n bigint; v_ok bigint; v_sub text;
begin
  if p_actor_id is null then return jsonb_build_object('ok',false,'code','ACTOR_NOT_FOUND'); end if;
  if coalesce(btrim(p_login),'') = '' or coalesce(p_parol,'') = '' then return jsonb_build_object('ok',false,'code','LOGIN_PAROL_XATO'); end if;

  select id into v_oid from public.t2_foydalanuvchi where lower(login) = lower(btrim(p_login)) and holat = 'faol';
  if v_oid is null then
    perform 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
    if not found then return jsonb_build_object('ok',false,'code','ACTOR_NOT_FOUND'); end if;
    return jsonb_build_object('ok',false,'code','LOGIN_PAROL_XATO');
  end if;
  if v_oid = p_actor_id then return jsonb_build_object('ok',false,'code','OZI'); end if;

  -- Ikkala qatorni id tartibida qulflash (deadlock yo'q).
  perform 1 from public.t2_foydalanuvchi where id in (p_actor_id, v_oid) order by id for update;
  select * into v_a from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok',false,'code','ACTOR_NOT_FOUND'); end if;
  select * into v_o from public.t2_foydalanuvchi where id = v_oid and holat = 'faol';
  if not found then return jsonb_build_object('ok',false,'code','LOGIN_PAROL_XATO'); end if;
  if v_o.parol_hash is null then return jsonb_build_object('ok',false,'code','PAROLSIZ_HISOB'); end if;
  if v_o.parol_hash <> extensions.crypt(p_parol, v_o.parol_hash) then return jsonb_build_object('ok',false,'code','LOGIN_PAROL_XATO'); end if;

  -- Audit (ko'chirishdan OLDIN): boshqa hisobning birinchi kompaniyasi.
  perform public._t2_profil_audit(v_oid, 'hisob_birlashtir', format('hisob %s hisob %s ga birlashtirilmoqda', v_oid, p_actor_id));

  -- 1) A'zoliklar (t2_azolik; qo'shimcha ruxsatlar azolik_id orqali birga ko'chadi).
  for v_r in select * from public.t2_azolik where foydalanuvchi_id = v_oid and holat = 'faol' order by id loop
    select * into v_ex from public.t2_azolik where foydalanuvchi_id = p_actor_id and kompaniya_id = v_r.kompaniya_id;
    if not found then
      update public.t2_azolik set foydalanuvchi_id = p_actor_id where id = v_r.id;
      v_koch := v_koch || jsonb_build_object('kompaniya_id',v_r.kompaniya_id,'rol',v_r.rol);
    elsif v_ex.holat = 'faol' then
      -- Actor ning o'z a'zoligi qoladi; boshqasining roli natijada yoziladi, uning qatori yopiladi.
      v_qolgan := v_qolgan || jsonb_build_object('kompaniya_id',v_r.kompaniya_id,'rol',v_r.rol,'actor_rol',v_ex.rol);
      update public.t2_azolik set holat = 'bekor' where id = v_r.id;
    else
      -- Actor da yopilgan (bekor) qator bor — unique cheklov tufayli o'sha qatorni boshqasining roli bilan qayta ochamiz.
      update public.t2_azolik set holat = 'faol', rol = v_r.rol where id = v_ex.id;
      update public.t2_azolik set holat = 'bekor' where id = v_r.id;
      v_koch := v_koch || jsonb_build_object('kompaniya_id',v_r.kompaniya_id,'rol',v_r.rol);
    end if;
  end loop;

  -- 2) Boshqa JONLI ruxsat/profil jadvallari (mavjud bo'lsa). Format: jadval|ustun|nomzod-kalit
  --    kalit '' = unique yo'q; '*' = actor da umuman qator bo'lmasa; aks holda (ustun, kalit) juftligi to'qnashsa o'tkazib yuboriladi.
  foreach v_spec in array array[
    't2_loyiha_foydalanuvchi_ruxsat|foydalanuvchi_id|loyiha_id',
    't2_obyekt_foydalanuvchi_ruxsat|foydalanuvchi_id|obyekt_id',
    't2_shaxs_yonalish|foydalanuvchi_id|yonalish',
    't2_mutaxassis_profil|foydalanuvchi_id|*',
    't2_bildirishnoma|foydalanuvchi_id|outbox_id',
    't2_kadr_mustaqil|foydalanuvchi_id|',
    't2_topshiriq|ijrochi_foydalanuvchi_id|'
  ] loop
    v_t := split_part(v_spec,'|',1); v_c := split_part(v_spec,'|',2); v_k := split_part(v_spec,'|',3);
    if to_regclass('public.' || v_t) is null then continue; end if;
    if v_k = '' then
      v_q := format('update public.%I set %I = $1 where %I = $2', v_t, v_c, v_c);
    elsif v_k = '*' then
      v_q := format('update public.%I set %I = $1 where %I = $2 and not exists (select 1 from public.%I y where y.%I = $1)', v_t, v_c, v_c, v_t, v_c);
    else
      v_q := format('update public.%I x set %I = $1 where x.%I = $2 and not exists (select 1 from public.%I y where y.%I = $1 and y.%I is not distinct from x.%I)', v_t, v_c, v_c, v_t, v_c, v_k, v_k);
    end if;
    execute v_q using p_actor_id, v_oid;
    get diagnostics v_n = row_count;
    if v_n > 0 then v_boshqa := v_boshqa || jsonb_build_object(v_t, v_n); end if;
  end loop;

  -- 3) Email / Google: actor da yo'q bo'lsa ko'chiriladi (google_sub unique → avval boshqasidan olinadi).
  if v_a.email is null and v_o.email is not null then
    update public.t2_foydalanuvchi set email = v_o.email where id = p_actor_id;
  end if;
  if v_a.google_sub is null and v_o.google_sub is not null then
    v_sub := v_o.google_sub;
    update public.t2_foydalanuvchi set google_sub = null where id = v_oid;
    update public.t2_foydalanuvchi set google_sub = v_sub where id = p_actor_id;
  end if;

  -- 4) Boshqa hisob yopiladi: kirish endi actor ga yo'naltiriladi; eski sessiyalar bekor.
  update public.t2_foydalanuvchi set holat = 'birlashtirildi', birlashgan_id = p_actor_id, sessiya_bekor_dan = now() where id = v_oid;

  perform public._t2_profil_audit(p_actor_id, 'hisob_birlashtir',
    format('hisob %s birlashtirildi; kochirilgan=%s; qolgan=%s', v_oid, jsonb_array_length(v_koch), jsonb_array_length(v_qolgan)));

  return jsonb_build_object('ok',true,'birlashtirilgan_id',v_oid,'kochirilgan_kompaniyalar',v_koch,'qolgan_rollar',v_qolgan,'boshqa_jadvallar',v_boshqa);
end $$;

create or replace function public.t2_hisob_birlashtir_v2(p_actor_id bigint, p_boshqa_id bigint, p_dokaz text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare
  v_prev public.t2_onboarding_command_log%rowtype; v_a public.t2_foydalanuvchi%rowtype; v_o public.t2_foydalanuvchi%rowtype;
  v_r public.t2_azolik%rowtype; v_ex public.t2_azolik%rowtype; v_koch jsonb := '[]'::jsonb; v_qolgan jsonb := '[]'::jsonb; v_boshqa jsonb := '{}'::jsonb; v_res jsonb;
  v_spec text; v_t text; v_c text; v_k text; v_q text; v_n bigint; v_sa boolean; v_so boolean; v_tg public.t2_telegram_ulanish%rowtype; v_atg boolean;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'hisob_birlashtir_v2' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return (v_prev.natija - 'request') || '{"takror":true}'::jsonb;
  end if;
  -- ISBOT turi: aniq oq ro'yxat (email-kod | google | telegram — shlyuz har birini serverda tekshirgach; parol isboti eski v1 orqali); null/bo'sh/noma'lum — rad (NULL NOT IN (...) NULL beradi, shuning uchun is null alohida). Hech narsa yozilmaydi.
  if p_dokaz is null or p_dokaz not in ('email', 'google', 'telegram') then return jsonb_build_object('ok', false, 'code', 'DOKAZ_NOTOGRI'); end if;
  if p_actor_id is null or p_actor_id <= 0 or p_boshqa_id is null or p_boshqa_id <= 0 then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_actor_id = p_boshqa_id then return jsonb_build_object('ok', false, 'code', 'OZI'); end if;
  perform 1 from public.t2_foydalanuvchi where id in (p_actor_id, p_boshqa_id) order by id for update;
  select * into v_a from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into v_o from public.t2_foydalanuvchi where id = p_boshqa_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'HISOB_YOQ'); end if;
  if v_o.holat = 'birlashtirildi' and v_o.birlashgan_id = p_actor_id then return jsonb_build_object('ok', true, 'allaqachon', true, 'birlashtirilgan_id', p_boshqa_id, 'kochirilgan_kompaniyalar', '[]'::jsonb, 'qolgan_rollar', '[]'::jsonb); end if;
  if v_o.holat is distinct from 'faol' then return jsonb_build_object('ok', false, 'code', 'HISOB_YOQ'); end if;
  -- superadmin belgisi: faqat IKKALASI yoki HECH BIRI platforma superadmini bo'lsa (belgi yo'qolmaydi ham, yangi paydo ham bo'lmaydi).
  v_sa := public.t2_platforma_superadmin(p_actor_id); v_so := public.t2_platforma_superadmin(p_boshqa_id);
  if v_sa is distinct from v_so then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_FARQI', 'xato', 'Platforma superadmini belgisi bitta hisobda — bunday hisoblarni platforma administratori qo''lda birlashtiradi.'); end if;

  for v_r in select * from public.t2_azolik where foydalanuvchi_id = p_boshqa_id and holat = 'faol' order by id loop
    select * into v_ex from public.t2_azolik where foydalanuvchi_id = p_actor_id and kompaniya_id = v_r.kompaniya_id order by (holat = 'faol') desc, id limit 1;
    if not found then
      update public.t2_azolik set foydalanuvchi_id = p_actor_id where id = v_r.id;
      v_koch := v_koch || jsonb_build_object('kompaniya_id', v_r.kompaniya_id, 'rol', v_r.rol);
    elsif v_ex.holat = 'faol' then
      if public._t2_rol_daraja_v1(v_r.rol) > public._t2_rol_daraja_v1(v_ex.rol) then
        update public.t2_azolik set rol = v_r.rol, ruxsat_versiya = coalesce(ruxsat_versiya, 0) + 1 where id = v_ex.id;
        v_koch := v_koch || jsonb_build_object('kompaniya_id', v_r.kompaniya_id, 'rol', v_r.rol);
      else
        v_qolgan := v_qolgan || jsonb_build_object('kompaniya_id', v_r.kompaniya_id, 'rol', v_ex.rol);
      end if;
      update public.t2_azolik set holat = 'bekor' where id = v_r.id;
      insert into public.t2_azolik_ruxsat_qoshimcha (azolik_id, ruxsat, berdi_actor_id, berilgan)
        select v_ex.id, q.ruxsat, q.berdi_actor_id, coalesce(q.berilgan, true) from public.t2_azolik_ruxsat_qoshimcha q where q.azolik_id = v_r.id
      on conflict (azolik_id, ruxsat) do update set berilgan = (coalesce(public.t2_azolik_ruxsat_qoshimcha.berilgan, true) or excluded.berilgan);
      update public.t2_azolik set ruxsat_versiya = coalesce(ruxsat_versiya, 0) + 1 where id = v_ex.id;
    else
      update public.t2_azolik set holat = 'faol', rol = v_r.rol where id = v_ex.id;
      insert into public.t2_azolik_ruxsat_qoshimcha (azolik_id, ruxsat, berdi_actor_id, berilgan)
        select v_ex.id, q.ruxsat, q.berdi_actor_id, coalesce(q.berilgan, true) from public.t2_azolik_ruxsat_qoshimcha q where q.azolik_id = v_r.id
      on conflict (azolik_id, ruxsat) do update set berilgan = (coalesce(public.t2_azolik_ruxsat_qoshimcha.berilgan, true) or excluded.berilgan);
      update public.t2_azolik set ruxsat_versiya = coalesce(ruxsat_versiya, 0) + 1 where id = v_ex.id;
      update public.t2_azolik set holat = 'bekor' where id = v_r.id;
      v_koch := v_koch || jsonb_build_object('kompaniya_id', v_r.kompaniya_id, 'rol', v_r.rol);
    end if;
  end loop;

  foreach v_spec in array array[
    't2_loyiha_foydalanuvchi_ruxsat|foydalanuvchi_id|loyiha_id', 't2_obyekt_foydalanuvchi_ruxsat|foydalanuvchi_id|obyekt_id', 't2_shaxs_yonalish|foydalanuvchi_id|yonalish',
    't2_mutaxassis_profil|foydalanuvchi_id|*', 't2_bildirishnoma|foydalanuvchi_id|outbox_id', 't2_kadr_mustaqil|foydalanuvchi_id|', 't2_topshiriq|ijrochi_foydalanuvchi_id|'
  ] loop
    v_t := split_part(v_spec, '|', 1); v_c := split_part(v_spec, '|', 2); v_k := split_part(v_spec, '|', 3);
    if to_regclass('public.' || v_t) is null then continue; end if;
    if v_k = '' then v_q := format('update public.%I set %I = $1 where %I = $2', v_t, v_c, v_c);
    elsif v_k = '*' then v_q := format('update public.%I set %I = $1 where %I = $2 and not exists (select 1 from public.%I y where y.%I = $1)', v_t, v_c, v_c, v_t, v_c);
    else v_q := format('update public.%I x set %I = $1 where x.%I = $2 and not exists (select 1 from public.%I y where y.%I = $1 and y.%I is not distinct from x.%I)', v_t, v_c, v_c, v_t, v_c, v_k, v_k);
    end if;
    execute v_q using p_actor_id, p_boshqa_id;
    get diagnostics v_n = row_count;
    if v_n > 0 then v_boshqa := v_boshqa || jsonb_build_object(v_t, v_n); end if;
  end loop;

  -- kirish usullari: asosiyda yo'q bo'lsa — ko'chadi; bor bo'lsa — ikkinchisiniki asosiyga YO'NALTIRILADI (birlashgan_id orqali)
  if coalesce(btrim(v_a.email), '') = '' and coalesce(btrim(v_o.email), '') <> '' then
    update public.t2_foydalanuvchi set email = v_o.email, email_tasdiqlandi_at = case when p_dokaz in ('email', 'google') then coalesce(v_o.email_tasdiqlandi_at, now()) else v_o.email_tasdiqlandi_at end where id = p_actor_id;
  end if;
  if v_a.google_sub is null and v_o.google_sub is not null then
    update public.t2_foydalanuvchi set google_sub = null where id = p_boshqa_id;
    update public.t2_foydalanuvchi set google_sub = v_o.google_sub where id = p_actor_id;
  end if;
  if v_a.telefon_e164 is null and v_o.telefon_e164 is not null then
    update public.t2_foydalanuvchi set telefon_e164 = null, telefon_manba = null, telefon_tasdiqlangan = false where id = p_boshqa_id;
    update public.t2_foydalanuvchi set telefon_e164 = v_o.telefon_e164, telefon_manba = v_o.telefon_manba, telefon_tasdiqlangan = coalesce(v_o.telefon_tasdiqlangan, false) where id = p_actor_id;
  end if;
  select * into v_tg from public.t2_telegram_ulanish where foydalanuvchi_id = p_boshqa_id and holat = 'faol';
  if found then
    v_atg := exists (select 1 from public.t2_telegram_ulanish where foydalanuvchi_id = p_actor_id and holat = 'faol');
    if v_atg then update public.t2_telegram_ulanish set holat = 'uzildi', uzildi_at = now(), uzish_manba = 'almashtirildi' where id = v_tg.id;
    else update public.t2_telegram_ulanish set foydalanuvchi_id = p_actor_id where id = v_tg.id; end if;
  end if;

  update public.t2_foydalanuvchi set holat = 'birlashtirildi', birlashgan_id = p_actor_id, sessiya_bekor_dan = now() where id = p_boshqa_id;
  update public.t2_kirish_usul set foydalanuvchi_id = p_actor_id, manba = 'birlashtirish' where foydalanuvchi_id = p_boshqa_id;
  perform public._t2_usul_sinxron_v1(p_actor_id);
  perform public._t2_profil_audit(p_actor_id, 'hisob_birlashtir_v2', format('hisob %s birlashtirildi (dokaz=%s); kochirilgan=%s; qolgan=%s', p_boshqa_id, p_dokaz, jsonb_array_length(v_koch), jsonb_array_length(v_qolgan)));
  v_res := jsonb_build_object('ok', true, 'birlashtirilgan_id', p_boshqa_id, 'kochirilgan_kompaniyalar', v_koch, 'qolgan_rollar', v_qolgan, 'boshqa_jadvallar', v_boshqa);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'hisob_birlashtir_v2', v_res);
  return v_res;
end $f$;

drop function if exists public.t2_akkaunt_birlashtir_qaytar_v1(bigint, bigint, text, uuid);
drop function if exists public.t2_akkaunt_birlashtir_v1(bigint, bigint, bigint, text, boolean, uuid);
drop function if exists public._t2_akkaunt_birlashtir_yadro_v1(bigint, bigint, bigint, text, boolean, uuid);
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
