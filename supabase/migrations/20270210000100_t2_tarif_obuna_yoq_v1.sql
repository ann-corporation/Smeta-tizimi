-- Q1-TARIF-OBUNA-YOQ-20261205 — expand-contract 1-QADAM: QURAI da OBUNA YO'Q, faqat token (egasi qarori, 2026-12-05).
-- DROP TABLE YO'Q (2-qadam — keyingi PR, egasi tasdig'idan keyin). Prod'ga TUNGI POYEZDda, egasi ruxsati bilan qo'llanadi.
-- Prod o'qish (2026-12-05): t2_tarif 7 qator (free, pto_start, pto_pro, pto_expert — tur='reja'; disk_10/50/200 — tur='disk'), t2_obuna 2 qator (ikkalasi 'free', holat 'faol'),
--   bog'liq view yo'q, anon/authenticated grant yo'q, t2_hm_reja 0 qator (disk rejasi hech kimda yoqilmagan), t2_token_harakat tur='oylik' 0 qator.
-- Nima o'zgaradi:
--   1) t2_obuna_belgila_v1 / t2_boshqaruv_tarif_saqla_v1 / t2_hm_reja_ol_v1 -> {ok:false, code:'OBUNA_YOQ', sabab:'obuna_yoq'} (obuna/tarif/disk-reja SOTILMAYDI).
--   2) t2_boshqaruv_umumiy_v1 (obunalar, oylik_tushum_som), t2_boshqaruv_kompaniyalar_v1 (tarif), t2_token_holat_v1 (obuna, tariflar, disk_tariflar) — obuna narxi/rejasi chiqmaydi.
--   3) t2_sinov_boshlash_v1 / t2_kompaniya_ozi_och_v1 — endi t2_obuna 'free' qatori yozmaydi (token bonusi o'zgarmagan).
--   4) Ma'lumot: faol t2_obuna qatorlari holat='tugagan' (o'chirilmaydi); t2_tarif tur='reja' qatorlari faol=false (o'chirilmaydi).
--   5) t2_tarif / t2_obuna dan anon, authenticated grantlari olinadi (bor bo'lsa).
-- O'ZGARMAGAN (disk KVOTA mantig'i): _t2_hm_limit_v1 (t2_tarif.disk_bayt dan limit) va t2_hm_admin_v1 (reja kodi/nomi/tugashi, narxsiz) — mavjud t2_hm_reja qatorlari limitga hisoblanaveradi.
-- Token oqimi (t2_token_balans, t2_token_toldir_v1, t2_tolov_*, paketlar, narxlar) O'ZGARMAGAN. Qaytarish: .rollback.sql. Qabul: .acceptance.sql.

create or replace function public.t2_obuna_belgila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tarif_kod text, p_oylar integer, p_operation_id uuid)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  -- Obuna YO'Q (egasi qarori 2026-12-05): faqat token. 
  return jsonb_build_object('ok', false, 'code', 'OBUNA_YOQ', 'sabab', 'obuna_yoq');
end $function$;

create or replace function public.t2_boshqaruv_tarif_saqla_v1(p_actor_id bigint, p_kod text, p_nom text, p_oylik_token numeric, p_narx_som numeric, p_faol boolean)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  -- Obuna YO'Q (egasi qarori 2026-12-05): faqat token. 
  return jsonb_build_object('ok', false, 'code', 'OBUNA_YOQ', 'sabab', 'obuna_yoq');
end $function$;

create or replace function public.t2_hm_reja_ol_v1(p_actor bigint, p_kompaniya bigint, p_tarif_kod text, p_oylar integer, p_operation_id uuid)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  -- Obuna YO'Q (egasi qarori 2026-12-05): faqat token. Oylik disk rejasi ham obuna: sotilmaydi (mavjud t2_hm_reja qatorlari limitga hisoblanaveradi).
  return jsonb_build_object('ok', false, 'code', 'OBUNA_YOQ', 'sabab', 'obuna_yoq');
end $function$;

create or replace function public.t2_boshqaruv_kompaniyalar_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]') from (
    select jsonb_build_object('id', k.id, 'nom', k.nom, 'kod', k.kod, 'faol', k.faol, 'inn', k.inn, 'telefon', k.telefon, 'yaratildi', k.yaratildi,
        'boss', (select string_agg(f.login, ', ') from t2_azolik a join t2_foydalanuvchi f on f.id = a.foydalanuvchi_id where a.kompaniya_id = k.id and a.holat = 'faol' and a.rol = 'boss'),
        'azolar', (select count(*) from t2_azolik a where a.kompaniya_id = k.id and a.holat = 'faol'),
        'obyektlar', (select count(*) from t2_obyekt o where o.kompaniya_id = k.id),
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

-- Ma'lumot: o'chirmasdan nofaol qilish.
update public.t2_obuna set holat = 'tugagan' where holat = 'faol';
update public.t2_tarif set faol = false where tur = 'reja' and faol;

-- Grantlar (prod'da yo'q edi; qayta paydo bo'lmasligi uchun).
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on table public.t2_tarif, public.t2_obuna from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on table public.t2_tarif, public.t2_obuna from authenticated; end if;
end $$;

-- AGENTS.md §2c: t2_qator bu yerda faqat pg_class bahosi (regclass -> reltuples) uchun; qator o'qilmaydi, shuning uchun versiya_holat kerak emas (izoh — faqat metadata).
comment on function public.t2_boshqaruv_umumiy_v1(bigint) is 'versiya: texnik — t2_qator faqat katalog bahosi (pg_class.reltuples, regclass) sifatida ishlatiladi, qator o''qilmaydi.';
