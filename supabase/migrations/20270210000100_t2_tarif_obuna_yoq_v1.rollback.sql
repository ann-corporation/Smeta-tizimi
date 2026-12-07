-- Orqaga qaytarish: Q1-TARIF-OBUNA-YOQ-20261205. Funksiya matnlari oldingi migratsiyalardagi so'nggi ta'rif bilan bir xil.
-- Ma'lumot: faqat shu migratsiya o'zgartirgan qatorlar tiklanadi (prod o'qishida: t2_obuna id 15 va 27 'faol' edi; tur='reja' tariflar faol edi).
create or replace function public.t2_obuna_belgila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tarif_kod text, p_oylar int, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t public.t2_tarif%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not public.t2_platforma_superadmin(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_KERAK'); end if;
  if exists (select 1 from public.t2_token_harakat where operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
  select * into v_t from public.t2_tarif where kod = p_tarif_kod and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'TARIF_YOQ'); end if;
  if p_oylar is null or p_oylar < 1 or p_oylar > 24 then return jsonb_build_object('ok', false, 'code', 'OYLAR_1_24'); end if;
  update public.t2_obuna set holat = 'tugagan' where kompaniya_id = p_kompaniya_id and holat = 'faol';
  insert into public.t2_obuna(kompaniya_id, tarif_kod, boshlandi, tugaydi, kim)
  values (p_kompaniya_id, p_tarif_kod, current_date, (current_date + make_interval(months => p_oylar))::date, 'actor:' || p_actor_id);
  if v_t.oylik_token > 0 then
    insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, izoh, operation_id)
    values (p_kompaniya_id, p_actor_id, v_t.oylik_token, 'oylik', v_t.nom || ' — 1-oy', p_operation_id);
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'obuna_belgila', 'token', null, format('tarif=%s oylar=%s', p_tarif_kod, p_oylar), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'balans', public.t2_token_balans(p_kompaniya_id));
end $$;

create or replace function public.t2_boshqaruv_tarif_saqla_v1(p_actor_id bigint, p_kod text, p_nom text, p_oylik_token numeric, p_narx_som numeric, p_faol boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ak bigint; v_eski public.t2_tarif%rowtype;
begin
  v_ak := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_kod !~ '^[a-z_]{2,30}$' or length(btrim(coalesce(p_nom, ''))) < 2 or p_oylik_token is null or p_oylik_token < 0 or p_narx_som is null or p_narx_som < 0 then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end if;
  select * into v_eski from t2_tarif where kod = p_kod;
  if p_kod = 'free' and coalesce(p_faol, true) is false then return jsonb_build_object('ok', false, 'code', 'BEPUL_TARIF_KERAK'); end if;
  insert into t2_tarif(kod, nom, oylik_token, narx_som, faol, tartib)
  values (p_kod, btrim(p_nom), p_oylik_token, p_narx_som, coalesce(p_faol, true), coalesce((select max(tartib) + 1 from t2_tarif), 0))
  on conflict (kod) do update set nom = excluded.nom, oylik_token = excluded.oylik_token, narx_som = excluded.narx_som, faol = excluded.faol;
  perform public.t2_audit_yoz(v_ak, 'tarif_saqla', 'boshqaruv', null,
    format('%s: %s token / %s so''m -> %s token / %s so''m faol=%s', p_kod, v_eski.oylik_token, v_eski.narx_som, p_oylik_token, p_narx_som, coalesce(p_faol, true)), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.t2_hm_reja_ol_v1(p_actor bigint, p_kompaniya bigint, p_tarif_kod text, p_oylar integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_tarif%rowtype; v_tok numeric; v_bal numeric; v_tug date;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if public._t2_hm_daraja_v1(p_actor, p_kompaniya, null, null, null) < 4 then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if exists (select 1 from public.t2_token_harakat where operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
  select * into t from public.t2_tarif where kod = p_tarif_kod and faol and tur = 'disk';
  if not found then return jsonb_build_object('ok', false, 'code', 'TARIF_YOQ'); end if;
  if p_oylar is null or p_oylar < 1 or p_oylar > 12 then return jsonb_build_object('ok', false, 'code', 'OYLAR_1_12'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || p_kompaniya, 0));
  v_tok := ceil(t.narx_som * p_oylar / (select token_som from public.t2_token_sozlama where id = 1));
  v_bal := public.t2_token_balans(p_kompaniya);
  if v_tok > 0 and v_bal < v_tok then return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'kerak', v_tok, 'balans', v_bal); end if;
  if v_tok > 0 then
    insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (p_kompaniya, p_actor, -v_tok, 'sarf', 'disk_reja', p_oylar, jsonb_build_object('tarif', p_tarif_kod), p_operation_id);
  end if;
  update public.t2_hm_reja set holat = 'tugagan' where kompaniya_id = p_kompaniya and holat = 'faol';
  v_tug := (current_date + make_interval(months => p_oylar))::date;
  insert into public.t2_hm_reja(kompaniya_id, tarif_kod, tugaydi, kim) values (p_kompaniya, p_tarif_kod, v_tug, 'actor:' || p_actor);
  perform public._t2_hm_log_v1(p_kompaniya, null, null, p_actor, 'reja', p_tarif_kod || ' x' || p_oylar);
  return jsonb_build_object('ok', true, 'token', v_tok, 'tugaydi', v_tug, 'balans', v_bal - v_tok);
end $$;

create or replace function public.t2_boshqaruv_kompaniyalar_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]') from (
    select jsonb_build_object('id', k.id, 'nom', k.nom, 'kod', k.kod, 'faol', k.faol, 'inn', k.inn, 'telefon', k.telefon, 'yaratildi', k.yaratildi,
        'boss', (select string_agg(f.login, ', ') from t2_azolik a join t2_foydalanuvchi f on f.id = a.foydalanuvchi_id where a.kompaniya_id = k.id and a.holat = 'faol' and a.rol = 'boss'),
        'azolar', (select count(*) from t2_azolik a where a.kompaniya_id = k.id and a.holat = 'faol'),
        'obyektlar', (select count(*) from t2_obyekt o where o.kompaniya_id = k.id),
        'tarif', (select jsonb_build_object('kod', o.tarif_kod, 'nom', t.nom, 'tugaydi', o.tugaydi) from t2_obuna o join t2_tarif t on t.kod = o.tarif_kod
                   where o.kompaniya_id = k.id and o.holat = 'faol' order by o.id desc limit 1),
        'balans', public.t2_token_balans(k.id),
        'sarf_30', (select coalesce(-sum(miqdor), 0) from t2_token_harakat h where h.kompaniya_id = k.id and h.tur in ('sarf', 'qaytarish') and h.yaratildi > now() - interval '30 days')) x
      from t2_kompaniya k) q);
end $$;

create or replace function public.t2_boshqaruv_umumiy_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return jsonb_build_object(
    'foydalanuvchi', jsonb_build_object(
      'jami', (select count(*) from t2_foydalanuvchi), 'faol', (select count(*) from t2_foydalanuvchi where holat = 'faol'),
      'google', (select count(*) from t2_foydalanuvchi where google_sub is not null),
      'yangi_7', (select count(*) from t2_foydalanuvchi where yaratildi > now() - interval '7 days'),
      'yangi_30', (select count(*) from t2_foydalanuvchi where yaratildi > now() - interval '30 days')),
    'kompaniya', jsonb_build_object('jami', (select count(*) from t2_kompaniya), 'yangi_30', (select count(*) from t2_kompaniya where yaratildi > now() - interval '30 days')),
    'obyekt', (select count(*) from t2_obyekt),
    'smeta_qator_taxmin', (select greatest(reltuples, 0)::bigint from pg_class where oid = 'public.t2_qator'::regclass),
    'obunalar', (select coalesce(jsonb_agg(jsonb_build_object('kod', t.kod, 'nom', t.nom, 'narx_som', t.narx_som,
        'soni', (select count(*) from t2_obuna o where o.tarif_kod = t.kod and o.holat = 'faol')) order by t.tartib), '[]') from t2_tarif t),
    'oylik_tushum_som', (select coalesce(sum(t.narx_som), 0) from t2_obuna o join t2_tarif t on t.kod = o.tarif_kod where o.holat = 'faol'),
    'token', jsonb_build_object(
      'berilgan', (select coalesce(sum(miqdor), 0) from t2_token_harakat where tur in ('oylik', 'toldirish', 'bonus')),
      'sotilgan', (select coalesce(sum(miqdor), 0) from t2_token_harakat where tur = 'toldirish'),
      'sarflangan', (select coalesce(-sum(miqdor), 0) from t2_token_harakat where tur in ('sarf', 'qaytarish')),
      'sarf_30', (select coalesce(-sum(miqdor), 0) from t2_token_harakat where tur in ('sarf', 'qaytarish') and yaratildi > now() - interval '30 days'),
      'qoldiq', (select coalesce(sum(miqdor), 0) from t2_token_harakat)),
    'token_amal', (select coalesce(jsonb_agg(x order by (x->>'token')::numeric desc), '[]') from (
        select jsonb_build_object('amal', amal, 'token', -sum(miqdor), 'soni', count(*)) x from t2_token_harakat where tur = 'sarf' group by amal) q),
    'royxat_oxirgi', (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]') from (
        select jsonb_build_object('id', l.id, 'vaqt', l.yaratildi, 'login', f.login, 'ism', f.ism, 'kompaniya', k.nom, 'google', f.google_sub is not null) x
          from t2_ozi_royxat_log l join t2_foydalanuvchi f on f.id = l.foydalanuvchi_id left join t2_kompaniya k on k.id = l.kompaniya_id
         order by l.id desc limit 10) q),
    'demo_obyekt', (select jsonb_build_object('id', d.obyekt_id, 'nom', o.nom) from t2_demo_manba d left join t2_obyekt o on o.id = d.obyekt_id where d.id = 1));
end $$;

create or replace function public.t2_token_holat_v1(p_kompaniya_id bigint, p_actor_id bigint)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  return jsonb_build_object(
    'balans', public.t2_token_balans(p_kompaniya_id),
    'obuna', (select jsonb_build_object('tarif', o.tarif_kod, 'nom', t.nom, 'oylik_token', t.oylik_token, 'boshlandi', o.boshlandi, 'tugaydi', o.tugaydi)
                from public.t2_obuna o join public.t2_tarif t on t.kod = o.tarif_kod
               where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' order by o.id desc limit 1),
    'tariflar', (select coalesce(jsonb_agg(jsonb_build_object('kod', kod, 'nom', nom, 'oylik_token', oylik_token, 'narx_som', narx_som) order by tartib), '[]'::jsonb) from public.t2_tarif where faol and tur = 'reja'),
    'disk_tariflar', (select coalesce(jsonb_agg(jsonb_build_object('kod', kod, 'nom', nom, 'disk_bayt', disk_bayt, 'narx_som', narx_som) order by tartib), '[]'::jsonb) from public.t2_tarif where faol and tur = 'disk'),
    'disk', (select jsonb_build_object('kvota', public._t2_hm_kvota_v1(p_kompaniya_id, null),
               'reja', (select jsonb_build_object('kod', r.tarif_kod, 'tugaydi', r.tugaydi) from public.t2_hm_reja r where r.kompaniya_id = p_kompaniya_id and r.holat = 'faol' and r.tugaydi >= current_date order by r.id desc limit 1))),
    'narxlar', (select coalesce(jsonb_agg(jsonb_build_object('amal', amal, 'nom', nom, 'tur', tur, 'narx', narx, 'birlik', birlik, 'minimum', minimum,
        'asos_som', asos_som, 'birlik_som', birlik_som, 'min_som', min_som, 'max_som', max_som, 'foyda_foiz', foyda_foiz, 'izoh', izoh, 'faol', faol) order by amal), '[]'::jsonb) from public.t2_token_narx),
    'sozlama', (select jsonb_build_object('token_som', token_som, 'foyda_foiz', foyda_foiz, 'royxat_bonus_token', royxat_bonus_token, 'usd_kurs', usd_kurs, 'tolov_rekvizit', tolov_rekvizit) from public.t2_token_sozlama where id = 1),
    'paketlar', (select coalesce(jsonb_agg(jsonb_build_object('kod', kod, 'nom', nom, 'token', token, 'narx_som', narx_som) order by tartib), '[]'::jsonb) from public.t2_token_paket where faol),
    'sorovlar', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'vaqt', yaratildi, 'paket', paket_kod, 'token', token, 'summa_som', summa_som, 'usul', usul, 'holat', holat, 'sabab', sabab) order by id desc), '[]'::jsonb)
                   from (select * from public.t2_tolov_sorov where kompaniya_id = p_kompaniya_id order by id desc limit 20) s),
    'harakatlar', (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) from (
        select jsonb_build_object('id', h.id, 'miqdor', h.miqdor, 'tur', h.tur, 'amal', h.amal, 'birlik_soni', h.birlik_soni, 'izoh', h.izoh, 'yaratildi', h.yaratildi,
            'meta', h.meta, 'kim', f.login, 'qaytarilgan', exists (select 1 from public.t2_token_harakat q where q.tur = 'qaytarish' and q.bogliq_operation_id = h.operation_id)) x
          from public.t2_token_harakat h left join public.t2_foydalanuvchi f on f.id = h.foydalanuvchi_id
         where h.kompaniya_id = p_kompaniya_id order by h.id desc limit 200) q),
    'superadmin', public.t2_platforma_superadmin(p_actor_id),
    'demo_obyekt_id', (select obyekt_id from public.t2_demo_manba where id = 1));
end $function$;

create or replace function public.t2_kompaniya_ozi_och_v1(p_actor_id bigint, p_nom text, p_inn text, p_telefon text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_nom text := btrim(coalesce(p_nom, '')); v_inn text := nullif(btrim(coalesce(p_inn, '')), '');
  v_tel text := nullif(btrim(left(coalesce(p_telefon, ''), 40)), ''); v_k jsonb; v_kid bigint; v_res jsonb; v_sinov bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'kompaniya_ozi_och' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_kompaniya_ozi_och:' || p_actor_id, 0));
  if exists (select 1 from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'kompaniya_ozi_och') then
    return jsonb_build_object('ok', false, 'code', 'OZI_OCHILGAN', 'xato', 'Siz allaqachon o''zingiz kompaniya ochgansiz. Qo''shimcha kompaniya — so''rov orqali (STIR bilan).');
  end if;
  if length(v_nom) < 2 or length(v_nom) > 200 then return jsonb_build_object('ok', false, 'code', 'COMPANY_NAME_REQUIRED'); end if;
  if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_INVALID', 'xato', 'STIR 9 ta raqam'); end if;
  if v_inn is not null then
    perform pg_advisory_xact_lock(hashtextextended('t2_kompaniya_inn:' || v_inn, 0));
    if exists (select 1 from public.t2_kompaniya where inn = v_inn)
       or exists (select 1 from public.t2_kompaniya_royxat where inn = v_inn and holat = 'kutilmoqda') then
      return jsonb_build_object('ok', false, 'code', 'INN_BAND', 'xato', 'Bu kompaniya tizimda mavjud. Uning egasidan taklif so''rang.');
    end if;
  end if;
  -- Sinov ish joyi bor (va hali o'zi boss) — YANGI kompaniya ochilmaydi: sinov kompaniyasi haqiqiyga aylanadi (tokenlar, demo saqlanadi).
  select (natija->>'kompaniya_id')::bigint into v_sinov from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'sinov_boshlash' order by created_at limit 1;
  if v_sinov is not null and exists (select 1 from public.t2_azolik where foydalanuvchi_id = p_actor_id and kompaniya_id = v_sinov and holat = 'faol' and rol = 'boss') then
    update public.t2_kompaniya set nom = v_nom, inn = v_inn, telefon = coalesce(v_tel, telefon), kod = public.t2_kompaniya_kod_yasa(v_nom, v_sinov) where id = v_sinov;
    perform public.t2_audit_yoz(v_sinov, 'kompaniya_ozi_och', 'onboarding', null, format('kompaniya=%s sinovdan haqiqiyga (bonus qayta berilmadi)', v_sinov), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_sinov, 'kod', (select kod from public.t2_kompaniya where id = v_sinov), 'rol', 'boss', 'sinovdan', true);
    insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_ozi_och', v_res);
    return v_res;
  end if;
  v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, v_nom, v_inn, v_tel);
  if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
  v_kid := (v_k->>'kompaniya_id')::bigint;
  insert into public.t2_obuna (kompaniya_id, tarif_kod, boshlandi, tugaydi, kim) values (v_kid, 'free', current_date, (current_date + interval '1 month')::date, 'ozi_och');
  perform public._t2_sinov_bonus(v_kid, p_actor_id);
  perform public.t2_audit_yoz(v_kid, 'kompaniya_ozi_och', 'onboarding', null, format('kompaniya=%s boss=azolik:%s (tasdiqsiz, 1-kompaniya)', v_kid, v_k->>'azolik_id'), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_kid, 'kod', v_k->>'kod', 'rol', 'boss', 'azolik_id', (v_k->>'azolik_id')::bigint);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_ozi_och', v_res);
  return v_res;
end $f$;

create or replace function public.t2_sinov_boshlash_v1(p_actor_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_ism text; v_k jsonb; v_kid bigint; v_res jsonb; v_bonus numeric; v_ip text; v_old jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'sinov_boshlash' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select ism into v_ism from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_sinov_boshlash:' || p_actor_id, 0));
  -- Bir foydalanuvchi — bir sinov (boshqa operation_id bilan qayta chaqirilsa ham: oldingi natija, bonus qayta berilmaydi).
  select natija into v_old from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'sinov_boshlash' order by created_at limit 1;
  if v_old is not null then return v_old || '{"takror":true}'::jsonb; end if;
  if exists (select 1 from public.t2_azolik where foydalanuvchi_id = p_actor_id and holat = 'faol')
     or exists (select 1 from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'kompaniya_ozi_och') then
    return jsonb_build_object('ok', false, 'code', 'SINOV_KERAKMAS', 'xato', 'Sizda allaqachon ish joyi bor.');
  end if;
  -- Suiiste'mol chegarasi: umumiy sutkalik (DB hajmi) va IP-xesh bo'yicha (ro'yxat jurnalidagi belgi).
  perform pg_advisory_xact_lock(hashtextextended('t2_sinov_limit', 0));
  if (select count(*) from public.t2_onboarding_command_log where command = 'sinov_boshlash' and created_at > now() - interval '24 hours') >= 300 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT', 'xato', 'Bugungi sinov joylari tugadi. Ertaga urinib ko''ring yoki kompaniya so''rovini yuboring.');
  end if;
  select ip_belgi into v_ip from public.t2_ozi_royxat_log where foydalanuvchi_id = p_actor_id and ip_belgi is not null order by id limit 1;
  if v_ip is not null and (select count(*) from public.t2_onboarding_command_log c join public.t2_ozi_royxat_log r on r.foydalanuvchi_id = c.actor_id
        where c.command = 'sinov_boshlash' and c.created_at > now() - interval '24 hours' and r.ip_belgi = v_ip) >= 5 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT', 'xato', 'Bu qurilmadan bugun sinov limiti tugadi. Ertaga urinib ko''ring.');
  end if;

  v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, 'Sinov — ' || coalesce(nullif(btrim(left(v_ism, 80)), ''), 'foydalanuvchi'), null, null);
  if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
  v_kid := (v_k->>'kompaniya_id')::bigint;
  update public.t2_kompaniya set turi = 'shaxsiy' where id = v_kid;
  insert into public.t2_obuna (kompaniya_id, tarif_kod, boshlandi, tugaydi, kim) values (v_kid, 'free', current_date, (current_date + interval '1 month')::date, 'sinov');
  select coalesce(nullif(royxat_bonus_token, 0), 1000) into v_bonus from public.t2_token_sozlama where id = 1;
  v_bonus := coalesce(v_bonus, 1000);
  insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, meta, operation_id)
  values (v_kid, p_actor_id, v_bonus, 'bonus', 'sinov_boshlangich', 'sinov_boshlangich', jsonb_build_object('sabab', 'sinov_boshlangich'),
          md5('sinov_boshlangich:' || p_actor_id)::uuid)
  on conflict (operation_id) do nothing;
  perform public.t2_audit_yoz(v_kid, 'sinov_boshlash', 'onboarding', null, format('kompaniya=%s bonus=%s (bir martalik, sinov_boshlangich)', v_kid, v_bonus), 'actor:' || p_actor_id, v_ip);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_kid, 'kod', v_k->>'kod', 'rol', 'boss', 'bonus_token', v_bonus, 'balans', public.t2_token_balans(v_kid));
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'sinov_boshlash', v_res);
  return v_res;
end $f$;

update public.t2_tarif set faol = true where tur = 'reja';
update public.t2_obuna set holat = 'faol' where id in (15, 27) and holat = 'tugagan';
