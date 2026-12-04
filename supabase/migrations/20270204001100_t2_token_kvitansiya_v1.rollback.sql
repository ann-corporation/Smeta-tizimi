-- Rollback: T2-TOKEN-KVITANSIYA-001. Kvitansiya va sinov-bonus jadvallari o'chadi (ma'lumot yo'qoladi); daftar (t2_token_harakat), narxlar,
-- saga TEGILMAYDI. Birinchi navbatda sarfla OLD tanasiga (20270111200000) qaytariladi.
begin;
create or replace function public.t2_token_sarfla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_amal text, p_birlik_soni numeric,
  p_operation_id uuid, p_meta jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_token_harakat%rowtype; v_h jsonb; v_narx numeric; v_balans numeric; v_xesh text := nullif(p_meta->>'xesh', '');
  v_fy numeric[]; v_fx text[]; v_yangi text[]; v_yy numeric[] := '{}'; v_qolgan text[]; v_i int; v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v_prev from public.t2_token_harakat where operation_id = p_operation_id;
  if found then
    if v_prev.kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'sarflandi', -v_prev.miqdor, 'balans', public.t2_token_balans(p_kompaniya_id));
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
      return jsonb_build_object('ok', true, 'sarflandi', 0, 'bepul_takror', true, 'hisob', v_h, 'balans', public.t2_token_balans(p_kompaniya_id));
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
    return jsonb_build_object('ok', true, 'sarflandi', 0, 'bepul_takror', true, 'hisob', v_h, 'balans', public.t2_token_balans(p_kompaniya_id));
  end if;
  v_balans := public.t2_token_balans(p_kompaniya_id);
  if v_narx > 0 and v_balans < v_narx then
    return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'kerak', v_narx, 'balans', v_balans, 'hisob', v_h);
  end if;
  if v_narx > 0 then
    insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (p_kompaniya_id, p_actor_id, -v_narx, 'sarf', p_amal, p_birlik_soni, v_meta || jsonb_build_object('hisob', v_h), p_operation_id);
  end if;
  return jsonb_build_object('ok', true, 'sarflandi', v_narx, 'hisob', v_h, 'balans', v_balans - v_narx);
end $$;

drop trigger if exists t2_token_referal_xarid_qaytdi on public.t2_token_harakat;
drop trigger if exists t2_token_referal_xarid on public.t2_token_harakat;
drop function if exists public._t2_token_referal_xarid_qaytdi_trg();
drop function if exists public._t2_token_referal_xarid_trg();
drop function if exists public.t2_token_referal_holat_v1(bigint, bigint);
drop function if exists public.t2_token_referal_bekor_v1(bigint, bigint, text, uuid);
drop function if exists public._t2_token_referal_bekor_v1(bigint, text);
drop function if exists public.t2_token_referal_bogla_v1(bigint, text, text, uuid);
drop function if exists public.t2_token_referal_kod_ol_v1(bigint, uuid);
drop function if exists public._t2_token_referal_toqnashuv_v1(bigint, bigint);
drop table if exists public.t2_token_referal;
drop table if exists public.t2_token_referal_kod;
alter table public.t2_token_sozlama drop column if exists referal_yoqilgan, drop column if exists referal_foiz, drop column if exists referal_max_token,
  drop column if exists referal_oy_limit, drop column if exists referal_kompaniya_yoqilgan;
drop trigger if exists t2_sinov_bonus_bir_marta on public.t2_token_harakat;
drop function if exists public._t2_token_sinov_bonus_bir_marta_trg();
drop table if exists public.t2_token_sinov_bonus_hisob;
drop function if exists public.t2_token_kvitansiya_royxat_v1(bigint, bigint, integer, bigint);
drop function if exists public.t2_token_kvitansiya_qaytar_v1(bigint, bigint, text, text, uuid);
drop trigger if exists t2_token_kvitansiya_trg on public.t2_token_harakat;
drop function if exists public._t2_token_kvitansiya_trg();
drop function if exists public._t2_token_kvitansiya_mavjud_v1(bigint, text, text);
drop table if exists public.t2_token_kvitansiya;
drop function if exists public._t2_token_kvitansiya_ozgarmas_trg();
alter table public.t2_token_sozlama drop column if exists qqs_foiz;
commit;
