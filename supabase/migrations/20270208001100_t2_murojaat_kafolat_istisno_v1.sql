-- Q2-c (1-qism): kafolat da'vosi yopilgan aloqa va yakunlangan obyektda ham yoziladi. Imzo va grantlar o'zgarmaydi. Kafolat muddati (t2_shartnoma.kafolat_oy) tekshiruvi — #897 dan keyin.
-- QO'LLANMAYDI (egasi tasdiqlaydi). Prodga yozilmaydi.
begin;
set local lock_timeout = '3s';

create or replace function public.t2_tomon_murojaat_yarat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_turi text, p_sarlavha text, p_matn text,
  p_muhimlik text, p_muddat date, p_obyekt_id bigint, p_joy text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_ij bigint; v_old public.t2_tomon_murojaat; v_id bigint; v_ob public.t2_obyekt; v_muh text := coalesce(nullif(p_muhimlik, ''), 'oddiy');
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'murojaat');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_murojaat where beruvchi_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  end if;
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or (a.taklif_kompaniya_id <> p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  -- Kafolat da'vosi: aloqa yopilgan/to'xtatilgan bo'lsa ham yoziladi, lekin aloqa hech qachon qabul qilinmagan (taklif/rad/bekor) bo'lsa — yo'q.
  if a.holat <> 'faol' and not (p_turi = 'kafolat_dalvo' and a.holat in ('yopilgan', 'toxtatilgan') and a.qabul_kompaniya_id is not null) then
    return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Murojaat faqat faol aloqada yoziladi');
  end if;
  if not exists (select 1 from public.t2_tomon_murojaat_turi where kalit = p_turi and faol) then
    return jsonb_build_object('ok', false, 'code', 'TUR_YOQ', 'error', 'Murojaat turi noto‘g‘ri');
  end if;
  if length(btrim(coalesce(p_sarlavha, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'SARLAVHA_KERAK', 'error', 'Sarlavha kamida 3 belgi'); end if;
  if v_muh not in ('past','oddiy','yuqori','kritik') then return jsonb_build_object('ok', false, 'code', 'MUHIMLIK', 'error', 'Muhimlik noto‘g‘ri'); end if;
  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);
  if p_obyekt_id is not null then
    -- Kafolat da'vosi yakunlangan/bekor qilingan obyektga ham yoziladi; boshqa turlar faqat faol obyektga.
    select * into v_ob from public.t2_obyekt where id = p_obyekt_id and (holat = 'faol' or p_turi = 'kafolat_dalvo');
    -- Obyekt ikki tomondan birining ob'ekti bo'lishi shart; qarshi tomon ob'ektiga murojaat — faqat o'sha tomon menga KO'RISH ruxsatini bergan bo'lsa.
    if not found or v_ob.kompaniya_id not in (p_kompaniya_id, v_ij) then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA', 'error', 'Obyekt shu aloqa tomonlariga tegishli emas');
    end if;
    if v_ob.kompaniya_id = v_ij and not public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_ij, 'obyekt_holat', 'korish', p_obyekt_id) then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Bu obyekt sizga ochilmagan');
    end if;
  end if;
  insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, joy, sarlavha, matn, muhimlik, muddat, beruvchi_actor_id, operation_id)
  values (a.id, p_turi, p_kompaniya_id, v_ij, p_obyekt_id, nullif(btrim(coalesce(p_joy, '')), ''), btrim(p_sarlavha), nullif(btrim(coalesce(p_matn, '')), ''), v_muh, p_muddat, p_actor_id, p_operation_id)
  returning id into v_id;
  insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
  values (a.id, v_id, p_kompaniya_id, p_actor_id, 'murojaat', btrim(p_sarlavha), jsonb_build_object('turi', p_turi, 'muhimlik', v_muh, 'muddat', p_muddat));
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'ochiq');
end $$;

do $$
declare f text := 't2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)';
begin
  execute format('revoke all on function public.%s from public, anon, authenticated', f);
  execute format('grant execute on function public.%s to service_role', f);
end $$;

commit;
