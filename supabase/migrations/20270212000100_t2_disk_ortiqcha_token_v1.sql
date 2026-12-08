-- DISK-ORTIQCHA-TOKEN-20261208 — disk AI token kabi hisoblanadi (egasi 05.12, tasdiq 08.12): bepul 100 MB shaxsiy / 300 MB kompaniya,
--   ortig'i = REAL saqlash xarajati x 2, tokenda. Mavjud yadro qayta ishlatiladi (parallel tizim yo'q):
--   t2_hm_hisobla_v1 (kunlik, GitHub cron -> /api/hujjat-maydoni-tozala), t2_hm_hisob (kun/kompaniya/tur yozuvi), t2_token_harakat (daftar).
-- Nima o'zgaradi:
--   1) t2_token_sozlama.disk_r2_usd_gb_oy (YANGI): real saqlash narxi, USD / GB / oy. Default 0.015 = Cloudflare R2 Standard.
--   2) _t2_disk_ortiqcha_token_v1(bayt, sana): sof hisob. token = GB x usd_gb_oy / oy_kunlari x koeff x usd_kurs / token_som, 2 xona (daftar numeric(14,2)).
--      koeff = t2_token_narx_tolovchi('disk_ortiqcha','kompaniya').token (=2, holat 'tasdiqlangan'). Noma'lum (sozlama/koeff yo'q) -> NULL (0 emas).
--      Kunlik token 0.005 dan kam bo'lsa (~40 MB ortiqcha dan past) 0 'bepul' yoziladi (daftar miqdor<>0 talab qiladi).
--   3) t2_disk_ortiqcha_yech_v1(sana): har kompaniya uchun BITTA kunlik yozuv. Idempotent: t2_hm_hisob PK (kompaniya,sana,'xotira') +
--      operation_id = md5('hm_xotira:kompaniya:sana') (eski kod bilan bir xil -> hech qachon ikki marta yechilmaydi). Balans yetmasa daftar
--      yozilmaydi, t2_hm_hisob holat='yetmadi' (token = qarz miqdori) — balans manfiy bo'lmaydi, fayllar o'chirilmaydi (t2_token_sarfla_v1 qoidasi).
--      Cron YO'Q: t2_hm_hisobla_v1 (allaqachon kunlik ishlaydi) endi xotirani shu yadroga topshiradi (eski 'hujjat_xotira' narxi 0 edi).
--   4) t2_hm_hisobla_v1: xotira bloki olib tashlandi (yadroga chaqiruv); trafik/ogohlantirish O'ZGARMAGAN.
--   5) _t2_hm_kvota_v1: javobga 'ortiqcha_bayt', 'kunlik_token' (bugungi taxminiy narx; shaxsiy -> null, hamyon yo'q), 'qarz_token' (yetmadi, 30 kun).
-- Majburlash o'zgarmagan: yuklash faqat t2_hm_sozlama.ortiqcha=true va balans>0 bo'lsa, disk_ortiqcha_max_bayt gacha (t2_hm_yuklash_reserve_v1).
-- Shaxsiy foydalanuvchi: token hamyoni yo'q va limitdan oshib yuklab bo'lmaydi -> yechilmaydi (faqat ortiqcha_bayt ko'rinadi).
-- Qaytarish: .rollback.sql. Qabul: .acceptance.sql.

alter table public.t2_token_sozlama add column if not exists disk_r2_usd_gb_oy numeric(10,6) not null default 0.015 check (disk_r2_usd_gb_oy > 0);
comment on column public.t2_token_sozlama.disk_r2_usd_gb_oy is
  'REAL saqlash xarajati, USD / GB / oy (Cloudflare R2 Standard = 0.015). Ortiqcha disk narxi = shu x koeff (t2_token_narx_tolovchi disk_ortiqcha, 2) x usd_kurs / token_som. Egasi boshqaradi.';

create or replace function public._t2_disk_ortiqcha_token_v1(p_ortiqcha_bayt bigint, p_sana date default current_date)
 returns numeric language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare s public.t2_token_sozlama%rowtype; v_koeff numeric; v_kun numeric;
begin
  if p_ortiqcha_bayt is null or p_sana is null then return null; end if;
  if p_ortiqcha_bayt <= 0 then return 0; end if;
  select * into s from public.t2_token_sozlama where id = 1;
  if not found or s.disk_r2_usd_gb_oy is null or s.usd_kurs is null or s.token_som is null or s.token_som <= 0 then return null; end if;
  select n.token into v_koeff from public.t2_token_narx_tolovchi n
   where n.amal_kodi = 'disk_ortiqcha' and n.tolovchi = 'kompaniya' and n.holat = 'tasdiqlangan';
  if v_koeff is null or v_koeff <= 0 then return null; end if;
  v_kun := extract(day from (date_trunc('month', p_sana) + interval '1 month - 1 day'));
  return round(p_ortiqcha_bayt / 1073741824.0 * s.disk_r2_usd_gb_oy / v_kun * v_koeff * s.usd_kurs / s.token_som, 2);
end $function$;

create or replace function public.t2_disk_ortiqcha_yech_v1(p_sana date default current_date)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare k record; v_over bigint; v_tok numeric; v_bal numeric; v_ins integer; v_olindi integer := 0; v_yetmadi integer := 0; v_bepul integer := 0; v_nomalum integer := 0;
begin
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  for k in select distinct f.kompaniya_id from public.t2_hm_fayl f where f.kompaniya_id is not null loop
    v_over := greatest((public._t2_hm_kvota_v1(k.kompaniya_id, null)->>'ishlatilgan')::bigint - public._t2_hm_limit_v1(k.kompaniya_id), 0);
    continue when v_over <= 0;                                    -- ortiqcha yo'q -> qator yo'q
    v_tok := public._t2_disk_ortiqcha_token_v1(v_over, p_sana);
    if v_tok is null then v_nomalum := v_nomalum + 1; continue; end if;   -- narx noma'lum: yechilmaydi, 0 deb yozilmaydi
    perform pg_advisory_xact_lock(hashtextextended('t2_token:' || k.kompaniya_id, 0));
    v_bal := public.t2_token_balans(k.kompaniya_id);
    if v_tok <= 0 then
      insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'xotira', v_over, 0, 'bepul') on conflict do nothing;
      get diagnostics v_ins = row_count; v_bepul := v_bepul + v_ins;
    elsif v_bal < v_tok then
      insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'xotira', v_over, v_tok, 'yetmadi') on conflict do nothing;
      get diagnostics v_ins = row_count; v_yetmadi := v_yetmadi + v_ins;
    else
      insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'xotira', v_over, v_tok, 'olindi') on conflict do nothing;
      get diagnostics v_ins = row_count;
      if v_ins > 0 then
        insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
        values (k.kompaniya_id, -v_tok, 'sarf', 'hujjat_xotira', ceil(v_over / 1048576.0),
                jsonb_build_object('sana', p_sana, 'bayt', v_over, 'manba', 'disk_ortiqcha_real_x_koeff'), md5('hm_xotira:' || k.kompaniya_id || ':' || p_sana)::uuid)
        on conflict (operation_id) do nothing;
        v_olindi := v_olindi + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'sana', p_sana, 'olindi', v_olindi, 'yetmadi', v_yetmadi, 'bepul', v_bepul, 'narx_nomalum', v_nomalum);
end $function$;

create or replace function public._t2_hm_kvota_v1(p_kompaniya bigint, p_egasi bigint)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_used bigint; v_lim bigint := public._t2_hm_limit_v1(p_kompaniya); v_chegara bigint; v_ort boolean := false; v_max bigint; v_over bigint; v_qarz numeric := 0;
begin
  select coalesce(sum(v.bayt), 0) into v_used from public.t2_hm_versiya v join public.t2_hm_fayl f on f.id = v.fayl_id
   where (p_kompaniya is not null and f.kompaniya_id = p_kompaniya) or (p_kompaniya is null and f.egasi_foydalanuvchi_id = p_egasi);
  v_chegara := v_lim;
  if p_kompaniya is not null then
    select coalesce(s.ortiqcha, false) into v_ort from public.t2_hm_sozlama s where s.kompaniya_id = p_kompaniya;
    if coalesce(v_ort, false) and public.t2_token_balans(p_kompaniya) > 0 then
      select disk_ortiqcha_max_bayt into v_max from public.t2_token_sozlama where id = 1;
      v_chegara := v_lim + coalesce(v_max, 0);
    end if;
    select coalesce(sum(h.token), 0) into v_qarz from public.t2_hm_hisob h
     where h.kompaniya_id = p_kompaniya and h.tur = 'xotira' and h.holat = 'yetmadi' and h.sana >= current_date - 30;
  end if;
  v_over := greatest(v_used - v_lim, 0);
  return jsonb_build_object('ishlatilgan', v_used, 'limit', v_lim, 'chegara', v_chegara, 'ortiqcha', coalesce(v_ort, false),
    'foiz', case when v_lim > 0 then round(v_used * 100.0 / v_lim, 1) end,
    'ortiqcha_narx_kodi', 'disk_ortiqcha',
    'ortiqcha_bayt', v_over,
    -- Bugungi taxminiy token (kompaniya hamyoni uchun). Shaxsiy: hamyon yo'q -> null (noma'lum, 0 emas). Narx noma'lum -> null.
    'kunlik_token', case when p_kompaniya is null then null else public._t2_disk_ortiqcha_token_v1(v_over, current_date) end,
    'qarz_token', v_qarz);
end $function$;

create or replace function public.t2_hm_hisobla_v1(p_sana date default current_date)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k record; v_used bigint; v_lim bigint; v_over bigint; v_h jsonb; v_tok numeric; v_op uuid; v_bal numeric; v_kalit text; v_tr public.t2_hm_trafik%rowtype;
  v_bepul bigint; v_ort_mb bigint; v_delta bigint; v_n integer := 0; v_ogoh integer := 0; v_foiz numeric; v_oy date := date_trunc('month', p_sana)::date; v_ins integer; v_x jsonb;
begin
  select trafik_bepul_oylik_bayt into v_bepul from public.t2_token_sozlama where id = 1;
  v_x := public.t2_disk_ortiqcha_yech_v1(p_sana);   -- ortiqcha xotira tokenda: yagona yadro (haqiqiy R2 xarajat x koeff)
  for k in select distinct f.kompaniya_id from public.t2_hm_fayl f where f.kompaniya_id is not null loop
    v_used := (public._t2_hm_kvota_v1(k.kompaniya_id, null)->>'ishlatilgan')::bigint;
    v_lim := public._t2_hm_limit_v1(k.kompaniya_id);
    v_foiz := case when v_lim > 0 then v_used * 100.0 / v_lim else 0 end;
    -- ogohlantirishlar
    foreach v_tok in array array[95, 80] loop
      if v_foiz >= v_tok then
        insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, holat) values (k.kompaniya_id, v_oy, 'ogoh' || v_tok::integer, v_used, 'ogoh') on conflict do nothing;
        get diagnostics v_ins = row_count;
        if v_ins > 0 then
          insert into public.t2_outbox(kompaniya_id, mavzu, entity_jadval, entity_id, qabul_kompaniya_idlar, payload, operation_id)
          values (k.kompaniya_id, 'fayl.kvota', 't2_kompaniya', k.kompaniya_id, array[k.kompaniya_id], jsonb_build_object('foiz', round(v_foiz, 1), 'chegara', v_tok::integer), md5('hm_ogoh:' || k.kompaniya_id || ':' || v_oy || ':' || v_tok)::uuid) on conflict do nothing;
          v_ogoh := v_ogoh + 1;
        end if;
        exit; -- faqat eng yuqori daraja
      end if;
    end loop;
    -- trafik (oylik bepul chegaradan oshgan, hali to'lanmagan qism)
    v_kalit := 'k' || k.kompaniya_id || ':' || to_char(p_sana, 'YYYY-MM');
    select * into v_tr from public.t2_hm_trafik where kalit = v_kalit;
    if found and v_tr.chiqish > v_bepul then
      v_ort_mb := ceil((v_tr.chiqish - v_bepul) / 1048576.0);
      v_delta := v_ort_mb - v_tr.haq_olingan_mb;
      if v_delta > 0 and not exists (select 1 from public.t2_hm_hisob where kompaniya_id = k.kompaniya_id and sana = p_sana and tur = 'trafik') then
        v_h := public.t2_token_hisobla_v2('hujjat_trafik', v_delta);
        v_tok := coalesce((v_h->>'token')::numeric, 0);
        perform pg_advisory_xact_lock(hashtextextended('t2_token:' || k.kompaniya_id, 0));
        v_bal := public.t2_token_balans(k.kompaniya_id);
        if v_tok <= 0 then
          insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'trafik', v_delta * 1048576, 0, 'bepul') on conflict do nothing;
          update public.t2_hm_trafik set haq_olingan_mb = v_ort_mb where kalit = v_kalit;
        elsif v_bal < v_tok then
          insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'trafik', v_delta * 1048576, v_tok, 'yetmadi') on conflict do nothing;
        else
          insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'trafik', v_delta * 1048576, v_tok, 'olindi') on conflict do nothing;
          insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
          values (k.kompaniya_id, -v_tok, 'sarf', 'hujjat_trafik', v_delta, jsonb_build_object('sana', p_sana, 'davr', to_char(p_sana, 'YYYY-MM'), 'hisob', v_h), md5('hm_trafik:' || k.kompaniya_id || ':' || p_sana)::uuid) on conflict do nothing;
          update public.t2_hm_trafik set haq_olingan_mb = v_ort_mb where kalit = v_kalit;
          v_n := v_n + 1;
        end if;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'sana', p_sana, 'hisoblandi', v_n + coalesce((v_x->>'olindi')::integer, 0), 'ogohlantirish', v_ogoh);
end $$;
revoke all on function public._t2_disk_ortiqcha_token_v1(bigint, date) from public, anon, authenticated;
revoke all on function public.t2_disk_ortiqcha_yech_v1(date) from public, anon, authenticated;
grant execute on function public.t2_disk_ortiqcha_yech_v1(date) to service_role;
grant execute on function public._t2_disk_ortiqcha_token_v1(bigint, date) to service_role;
