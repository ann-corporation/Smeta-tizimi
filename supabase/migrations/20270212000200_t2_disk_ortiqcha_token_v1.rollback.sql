-- Orqaga qaytarish: DISK-ORTIQCHA-TOKEN-20261208. Funksiya matnlari avvalgi migratsiyalardagi ta'rif bilan bir xil.
-- Daftardagi 'hujjat_xotira' qatorlari va t2_hm_hisob yozuvlari O'CHIRILMAYDI (daftar o'zgarmas). Sozlama ustuni olib tashlanadi.
create or replace function public._t2_hm_kvota_v1(p_kompaniya bigint, p_egasi bigint)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_used bigint; v_lim bigint := public._t2_hm_limit_v1(p_kompaniya); v_chegara bigint; v_ort boolean := false; v_max bigint;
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
  end if;
  return jsonb_build_object('ishlatilgan', v_used, 'limit', v_lim, 'chegara', v_chegara, 'ortiqcha', coalesce(v_ort, false),
    'foiz', case when v_lim > 0 then round(v_used * 100.0 / v_lim, 1) end,
    -- Ortiqcha disk narxi narx jadvalidan (t2_token_narx_tolovchi, amal_kodi='disk_ortiqcha') olinadi; bu yerda faqat kod.
    'ortiqcha_narx_kodi', 'disk_ortiqcha');
end $function$;

create or replace function public.t2_hm_hisobla_v1(p_sana date default current_date)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k record; v_used bigint; v_lim bigint; v_over bigint; v_h jsonb; v_tok numeric; v_op uuid; v_bal numeric; v_kalit text; v_tr public.t2_hm_trafik%rowtype;
  v_bepul bigint; v_ort_mb bigint; v_delta bigint; v_n integer := 0; v_ogoh integer := 0; v_foiz numeric; v_oy date := date_trunc('month', p_sana)::date; v_ins integer;
begin
  select trafik_bepul_oylik_bayt into v_bepul from public.t2_token_sozlama where id = 1;
  for k in select distinct f.kompaniya_id from public.t2_hm_fayl f where f.kompaniya_id is not null loop
    v_used := (public._t2_hm_kvota_v1(k.kompaniya_id, null)->>'ishlatilgan')::bigint;
    v_lim := public._t2_hm_limit_v1(k.kompaniya_id);
    v_over := greatest(v_used - v_lim, 0);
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
    -- xotira
    if v_over > 0 then
      v_h := public.t2_token_hisobla_v2('hujjat_xotira', ceil(v_over / 1048576.0));
      v_tok := coalesce((v_h->>'token')::numeric, 0);
      v_op := md5('hm_xotira:' || k.kompaniya_id || ':' || p_sana)::uuid;
      perform pg_advisory_xact_lock(hashtextextended('t2_token:' || k.kompaniya_id, 0));
      v_bal := public.t2_token_balans(k.kompaniya_id);
      if v_tok <= 0 then
        insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'xotira', v_over, 0, 'bepul') on conflict do nothing;
      elsif v_bal < v_tok then
        insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'xotira', v_over, v_tok, 'yetmadi') on conflict do nothing;
      else
        insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'xotira', v_over, v_tok, 'olindi') on conflict do nothing;
        get diagnostics v_ins = row_count;
        if v_ins > 0 then
          insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
          values (k.kompaniya_id, -v_tok, 'sarf', 'hujjat_xotira', ceil(v_over / 1048576.0), jsonb_build_object('sana', p_sana, 'bayt', v_over, 'hisob', v_h), v_op) on conflict do nothing;
          v_n := v_n + 1;
        end if;
      end if;
    end if;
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
  return jsonb_build_object('ok', true, 'sana', p_sana, 'hisoblandi', v_n, 'ogohlantirish', v_ogoh);
end $$;

drop trigger if exists t2_disk_qarz_yech on public.t2_token_harakat;
drop function if exists public._t2_disk_qarz_trg();
drop function if exists public._t2_disk_qarz_yech_v1(bigint);
drop function if exists public.t2_disk_ortiqcha_yech_v1(date);
drop function if exists public._t2_disk_ortiqcha_token_v1(numeric, date);
-- DIQQAT: t2_hm_xotira_oy (yig'ilgan/qarz yozuvlari) O'CHIRILMAYDI — qarz ma'lumoti yo'qolmasin. Kerak bo'lsa qo'lda: drop table public.t2_hm_xotira_oy;
alter table public.t2_token_sozlama drop column if exists disk_r2_usd_gb_oy;
