-- Qaytarish: 20270212009500_t2_obuna_limit_v1. Avvalgi funksiya tanalari AYNAN tiklanadi (manba migratsiyalardan ko'chirildi).
-- MA'LUMOT: obuna qoplagan sarf qatorlari (meta.obuna_id) daftarda QOLADI (daftar o'zgarmas). Eski t2_token_balans ularni hisoblaydi,
--   shuning uchun har kompaniyaga BITTA tuzatish (+) yoziladi — balans rollbackdan oldingi va keyingi holatda bir xil qoladi.
-- t2_obuna_* jadvallari o'chiriladi (obuna/so'rov/oyna ma'lumoti yo'qoladi — rollback faqat egasi qarori bilan).
set local statement_timeout = '60s';

insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, izoh, meta, operation_id)
select h.kompaniya_id, -sum(h.miqdor), 'tuzatish', 'obuna_rollback', 'Obuna rollback: obuna qoplagan sarf balansdan yechilmaydi',
       jsonb_build_object('manba', 'obuna_rollback'), md5('obuna_rollback:' || h.kompaniya_id)::uuid
  from public.t2_token_harakat h where h.meta ? 'obuna_id' group by h.kompaniya_id having sum(h.miqdor) <> 0
on conflict (operation_id) do nothing;

drop trigger if exists t2_obuna_qaytarish_belgi on public.t2_token_harakat;
drop trigger if exists t2_obuna_qaytarish_oyna on public.t2_token_harakat;

create or replace function public.t2_token_balans(p_kompaniya_id bigint) returns numeric
language sql stable set search_path = public, pg_temp as $$
  select coalesce(sum(miqdor), 0) from public.t2_token_harakat where kompaniya_id = p_kompaniya_id $$;

create or replace function public.t2_token_sarfla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_amal text, p_birlik_soni numeric,
  p_operation_id uuid, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_token_harakat%rowtype; v_h jsonb; v_narx numeric; v_balans numeric; v_xesh text := nullif(p_meta->>'xesh', '');
  v_fy numeric[]; v_fx text[]; v_yangi text[]; v_yy numeric[] := '{}'; v_qolgan text[]; v_i int; v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
  v_kv bigint; v_qqs numeric;
begin
  select qqs_foiz into v_qqs from public.t2_token_sozlama where id = 1;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v_prev from public.t2_token_harakat where operation_id = p_operation_id;
  if found then
    if v_prev.kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'sarflandi', -v_prev.miqdor, 'balans', public.t2_token_balans(p_kompaniya_id),
      'kvitansiya_id', (select k.id from public.t2_token_kvitansiya k where k.operation_id = p_operation_id), 'qqs_foiz', v_qqs);
  end if;
  if jsonb_typeof(v_meta->'fayl_yacheykalar') = 'array' and jsonb_array_length(v_meta->'fayl_yacheykalar') between 1 and 2000 then
    v_fy := array(select e.value::numeric from jsonb_array_elements_text(v_meta->'fayl_yacheykalar') as e);
    v_h := public.t2_token_hisobla_paket_v1(p_amal, v_fy);
  else
    v_h := public.t2_token_hisobla_v2(p_amal, p_birlik_soni);
  end if;
  if v_h is null then return jsonb_build_object('ok', false, 'code', 'AMAL_NOMALUM'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || p_kompaniya_id, 0));
  -- PAKET: hujjat bo'yicha dedup. fayl_xeshlar[i] = fayl_yacheykalar[i] hujjatining xeshi; faqat to'lanmagan (va takrorlanmagan) hujjatlar to'lanadi.
  if v_fy is not null and jsonb_typeof(v_meta->'fayl_xeshlar') = 'array' and jsonb_array_length(v_meta->'fayl_xeshlar') = cardinality(v_fy) then
    v_fx := array(select e.value from jsonb_array_elements_text(v_meta->'fayl_xeshlar') as e);
    v_yangi := public.t2_token_yangi_xeshlar_v1(p_kompaniya_id, p_amal, v_fx);
    if cardinality(v_yangi) = 0 then
      return jsonb_build_object('ok', true, 'sarflandi', 0, 'bepul_takror', true, 'hisob', v_h, 'balans', public.t2_token_balans(p_kompaniya_id), 'qqs_foiz', v_qqs);
    end if;
    v_qolgan := v_yangi;
    for v_i in 1 .. cardinality(v_fx) loop
      if v_fx[v_i] = any(v_qolgan) then
        v_yy := v_yy || v_fy[v_i];
        v_qolgan := array_remove(v_qolgan, v_fx[v_i]); -- takror xesh ikkinchi marta hisoblanmaydi
      end if;
    end loop;
    v_h := public.t2_token_hisobla_paket_v1(p_amal, v_yy);
    if v_h is null then return jsonb_build_object('ok', false, 'code', 'AMAL_NOMALUM'); end if;
    v_meta := v_meta || jsonb_build_object('fayl_xeshlar_yangi', to_jsonb(v_yangi), 'fayl_yacheykalar', to_jsonb(v_yy));
  end if;
  v_narx := (v_h->>'token')::numeric;
  -- Bir xil hujjat (mazmun xeshi) shu kompaniyada allaqachon to'langan va qaytarilmagan bo'lsa — qayta to'lov yo'q.
  if v_xesh is not null and exists (
       select 1 from public.t2_token_harakat h
        where h.kompaniya_id = p_kompaniya_id and h.tur = 'sarf' and h.amal = p_amal and h.meta->>'xesh' = v_xesh
          and not exists (select 1 from public.t2_token_harakat q where q.tur = 'qaytarish' and q.bogliq_operation_id = h.operation_id)) then
    return jsonb_build_object('ok', true, 'sarflandi', 0, 'bepul_takror', true, 'hisob', v_h, 'balans', public.t2_token_balans(p_kompaniya_id),
      'kvitansiya_id', public._t2_token_kvitansiya_mavjud_v1(p_kompaniya_id, p_amal, v_xesh), 'qqs_foiz', v_qqs);
  end if;
  v_balans := public.t2_token_balans(p_kompaniya_id);
  if v_narx > 0 and v_balans < v_narx then
    return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'kerak', v_narx, 'balans', v_balans, 'hisob', v_h, 'qqs_foiz', v_qqs);
  end if;
  if v_narx > 0 then
    insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (p_kompaniya_id, p_actor_id, -v_narx, 'sarf', p_amal, p_birlik_soni, v_meta || jsonb_build_object('hisob', v_h), p_operation_id);
  end if;
  if v_narx > 0 then select k.id into v_kv from public.t2_token_kvitansiya k where k.operation_id = p_operation_id; end if;
  return jsonb_build_object('ok', true, 'sarflandi', v_narx, 'hisob', v_h, 'balans', v_balans - v_narx, 'kvitansiya_id', v_kv, 'qqs_foiz', v_qqs);
end $$;

create or replace function public.t2_agent_sarf_tekshir_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; pl public.t2_agent_byudjet%rowtype; ko public.t2_agent_byudjet%rowtype; z public.t2_agent_kompaniya_sozlama%rowtype; v_pl numeric; v_ko numeric; v_tok numeric;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  select * into pl from t2_agent_byudjet where kompaniya_id is null;
  if not found or not pl.faol then return jsonb_build_object('ok', false, 'code', 'BYUDJET_YOQ', 'xabar', 'AI uchun oylik limit belgilanmagan'); end if;
  v_pl := public._t2_agent_oy_sarfi_v1(null);
  if v_pl >= pl.oylik_limit_usd then return jsonb_build_object('ok', false, 'code', 'BYUDJET_TUGADI', 'doira', 'platforma', 'xabar', 'AI ning platforma oylik limiti tugadi'); end if;
  if p_kompaniya_id is not null then
    select * into z from t2_agent_kompaniya_sozlama where kompaniya_id = p_kompaniya_id;
    if found and not z.ai_yoqilgan then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_AI_OCHIQ', 'xabar', 'Kompaniya admini AI ni o''chirgan'); end if;
    if found and z.oylik_token_limit is not null then
      select coalesce(sum(mijoz_token), 0) into v_tok from t2_agent_sarf where kompaniya_id = p_kompaniya_id and vaqt >= date_trunc('month', now());
      if v_tok >= z.oylik_token_limit then return jsonb_build_object('ok', false, 'code', 'TOKEN_LIMIT_TUGADI', 'xabar', 'Kompaniyaning AI oylik token limiti tugadi'); end if;
    end if;
    select * into ko from t2_agent_byudjet where kompaniya_id = p_kompaniya_id and faol;
    if found then
      v_ko := public._t2_agent_oy_sarfi_v1(p_kompaniya_id);
      if v_ko >= ko.oylik_limit_usd then return jsonb_build_object('ok', false, 'code', 'BYUDJET_TUGADI', 'doira', 'kompaniya', 'xabar', 'Kompaniyaning AI oylik limiti tugadi'); end if;
    end if;
    if public.t2_token_balans(p_kompaniya_id) <= 0 then return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'xabar', 'Tokenlar yetarli emas — hisobni to''ldiring'); end if;
  end if;
  return jsonb_build_object('ok', true, 'platforma_qoldi_usd', pl.oylik_limit_usd - v_pl, 'ogohlantirish', v_pl >= pl.oylik_limit_usd * pl.ogohlantirish_foiz / 100.0);
end $$;

create or replace function public.t2_agent_sarf_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_profil text, p_amal text, p_model text,
  p_kirish integer, p_chiqish integer, p_narx_usd numeric default null, p_muvaffaqiyat boolean default true)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; v_narx numeric; v_manba text := 'hisob'; k public.t2_agent_model_katalog%rowtype; s public.t2_token_sozlama%rowtype;
  v_ust numeric; v_mijoz numeric; v_token numeric; v_som numeric;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  if p_amal is null or p_amal !~ '^[a-z_]{2,30}$' then return jsonb_build_object('ok', false, 'code', 'AMAL_INVALID'); end if;
  if p_narx_usd is not null and p_narx_usd >= 0 and p_narx_usd < 1000 then v_narx := p_narx_usd; v_manba := 'provayder';
  elsif p_model is not null then
    select * into k from t2_agent_model_katalog where id = p_model;
    if found and k.narx_kirish_usd is not null and k.narx_chiqish_usd is not null then
      v_narx := (greatest(coalesce(p_kirish, 0), 0) * k.narx_kirish_usd + greatest(coalesce(p_chiqish, 0), 0) * k.narx_chiqish_usd) / 1000000.0; v_manba := 'katalog';
    end if;
  end if;
  if p_kompaniya_id is not null and v_narx is not null and v_narx > 0 then
    select * into s from t2_token_sozlama where id = 1;
    v_ust := public._t2_agent_ustama_v1(p_kompaniya_id);
    v_mijoz := round(v_narx * (1 + v_ust / 100.0), 6);
    v_som := v_mijoz * s.usd_kurs;
    v_token := greatest(ceil(v_som / s.token_som), 1);
  end if;
  insert into t2_agent_sarf (kompaniya_id, actor_id, profil_kod, amal, model_id, kirish_token, chiqish_token, narx_usd, manba, muvaffaqiyat, mijoz_usd, mijoz_token, ustama_foiz)
  values (p_kompaniya_id, p_actor_id, left(p_profil, 40), p_amal, left(p_model, 120), greatest(coalesce(p_kirish, 0), 0), greatest(coalesce(p_chiqish, 0), 0), v_narx, v_manba, coalesce(p_muvaffaqiyat, true), v_mijoz, v_token, v_ust);
  if v_token is not null then
    insert into t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (p_kompaniya_id, p_actor_id, -v_token, 'sarf', 'ai_sarf', null,
            jsonb_build_object('profil', p_profil, 'amal', p_amal, 'model', p_model, 'tannarx_usd', v_narx, 'ustama_foiz', v_ust, 'mijoz_usd', v_mijoz, 'usd_kurs', s.usd_kurs, 'token_som', s.token_som),
            gen_random_uuid());
  end if;
  return jsonb_build_object('ok', true, 'narx_usd', v_narx, 'manba', v_manba, 'mijoz_usd', v_mijoz, 'token', v_token);
end $$;

create or replace function public._t2_disk_qarz_yech_v1(p_kompaniya bigint)
 returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare q record; v_n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || p_kompaniya, 0));
  for q in select * from public.t2_hm_xotira_oy where kompaniya_id = p_kompaniya and holat = 'qarz' order by oy for update loop
    exit when public.t2_token_balans(p_kompaniya) < q.token;
    insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (p_kompaniya, -q.token, 'sarf', 'hujjat_xotira', null, jsonb_build_object('oy', q.oy, 'manba', 'disk_ortiqcha_qarz'), md5('hm_xotira_oy:' || p_kompaniya || ':' || q.oy)::uuid)
    on conflict (operation_id) do nothing;
    update public.t2_hm_xotira_oy set holat = 'yechildi' where kompaniya_id = q.kompaniya_id and oy = q.oy;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

create or replace function public.t2_disk_ortiqcha_yech_v1(p_sana date default current_date)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare k record; q record; v_over bigint; v_tok numeric; v_oy date; v_yopildi integer := 0; v_olindi integer := 0; v_qarz integer := 0; v_bepul integer := 0; v_nomalum integer := 0; v_yigildi integer := 0; v_n integer;
begin
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  v_oy := date_trunc('month', p_sana)::date;
  -- 1) yig'ish: bugungi ortiqcha hajm bayt-kun sifatida (har kompaniya/oy BITTA qator; shu kun ikkinchi marta qo'shilmaydi)
  if public._t2_disk_ortiqcha_token_v1(1073741824, p_sana) is null then v_nomalum := 1;   -- narx noma'lum: yig'ilmaydi
  else
    for k in select distinct f.kompaniya_id from public.t2_hm_fayl f where f.kompaniya_id is not null loop
      v_over := greatest((public._t2_hm_kvota_v1(k.kompaniya_id, null)->>'ishlatilgan')::bigint - public._t2_hm_limit_v1(k.kompaniya_id), 0);
      continue when v_over <= 0;
      insert into public.t2_hm_xotira_oy(kompaniya_id, oy, bayt_kun, oxirgi_sana) values (k.kompaniya_id, v_oy, v_over, p_sana)
      on conflict (kompaniya_id, oy) do update set bayt_kun = public.t2_hm_xotira_oy.bayt_kun + excluded.bayt_kun, oxirgi_sana = excluded.oxirgi_sana
        where public.t2_hm_xotira_oy.holat = 'yigilmoqda' and public.t2_hm_xotira_oy.oxirgi_sana < excluded.oxirgi_sana;
      get diagnostics v_n = row_count; v_yigildi := v_yigildi + v_n;
    end loop;
  end if;
  -- 2) oy yopish: o'tgan oylar, bitta daftar qatori / kompaniya / oy
  for q in select * from public.t2_hm_xotira_oy where holat = 'yigilmoqda' and oy < v_oy order by oy, kompaniya_id for update loop
    v_tok := public._t2_disk_ortiqcha_token_v1(q.bayt_kun, q.oy);
    if v_tok is null then v_nomalum := v_nomalum + 1; continue; end if;
    v_yopildi := v_yopildi + 1;
    if v_tok <= 0 then
      update public.t2_hm_xotira_oy set holat = 'bepul', token = 0 where kompaniya_id = q.kompaniya_id and oy = q.oy; v_bepul := v_bepul + 1;
    else
      perform pg_advisory_xact_lock(hashtextextended('t2_token:' || q.kompaniya_id, 0));
      if public.t2_token_balans(q.kompaniya_id) < v_tok then
        update public.t2_hm_xotira_oy set holat = 'qarz', token = v_tok where kompaniya_id = q.kompaniya_id and oy = q.oy; v_qarz := v_qarz + 1;
      else
        insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
        values (q.kompaniya_id, -v_tok, 'sarf', 'hujjat_xotira', null, jsonb_build_object('oy', q.oy, 'bayt_kun', q.bayt_kun, 'manba', 'disk_ortiqcha_real_x_koeff'),
                md5('hm_xotira_oy:' || q.kompaniya_id || ':' || q.oy)::uuid)
        on conflict (operation_id) do nothing;
        update public.t2_hm_xotira_oy set holat = 'yechildi', token = v_tok where kompaniya_id = q.kompaniya_id and oy = q.oy; v_olindi := v_olindi + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'sana', p_sana, 'yigildi', v_yigildi, 'oy_yopildi', v_yopildi, 'olindi', v_olindi, 'qarz', v_qarz, 'bepul', v_bepul, 'narx_nomalum', v_nomalum);
end $function$;

revoke all on function public.t2_token_balans(bigint) from public, anon, authenticated;

drop function if exists public.t2_boshqaruv_obuna_bekor_v1(bigint, bigint, text, uuid);
drop function if exists public.t2_boshqaruv_obuna_ber_v1(bigint, text, bigint, bigint, text, integer, uuid);
drop function if exists public.t2_boshqaruv_obuna_sorov_hal_v1(bigint, bigint, text, text, uuid);
drop function if exists public.t2_boshqaruv_obuna_reja_saqla_v1(bigint, text, text, text, text, numeric, numeric, numeric, numeric, boolean, jsonb, boolean, uuid);
drop function if exists public.t2_boshqaruv_obuna_v1(bigint);
drop function if exists public._t2_obuna_yarat_v1(text, bigint, bigint, text, integer, bigint, uuid, bigint);
drop function if exists public.t2_obuna_ortiqcha_v1(bigint, bigint, boolean, uuid);
drop function if exists public.t2_obuna_sorov_v1(bigint, bigint, text, text, integer, uuid);
drop function if exists public.t2_obuna_rejalar_v1(bigint, bigint);
drop function if exists public.t2_obuna_holat_v1(bigint, bigint);
drop function if exists public._t2_obuna_boshqaruvchi_v1(bigint, bigint);
drop function if exists public._t2_obuna_qaytarish_oyna_trg();
drop function if exists public._t2_obuna_qaytarish_belgi_trg();
drop function if exists public._t2_obuna_yech_v1(bigint, bigint, numeric, boolean, boolean);
drop function if exists public._t2_obuna_kontekst_v1(bigint, bigint, boolean);
drop function if exists public._t2_obuna_hafta_boshi_v1(timestamptz, timestamptz);
drop table if exists public.t2_obuna_sorov;
drop table if exists public.t2_obuna_oyna;
drop table if exists public.t2_obuna_faol;
drop table if exists public.t2_obuna_reja;
