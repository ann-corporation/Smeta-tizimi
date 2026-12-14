-- Qabul sinovi: FAQAT ROLLBACK ichida (begin; \i migratsiya; \i shu fayl; rollback;). Xato: raise exception 'ACC: ...'.
do $$
declare v_faol integer; v_yoq integer; v_ol jsonb; v_a bigint;
begin
  select count(*) into v_faol from public.t2_ai_ishchi where faol;
  select count(*) into v_yoq from public.t2_ai_sozlama where yoqilgan;
  if v_faol <> 0 then raise exception 'ACC1 faol ishchi qoldi: %', v_faol; end if;
  if v_yoq <> 0 then raise exception 'ACC2 yoqilgan sozlama qoldi: %', v_yoq; end if;
  -- ro'yxat bo'sh qaytadi (kompaniya doirasi), natijalar tarixi saqlangan
  select u.foydalanuvchi_id into v_a from public.t2_azolik u where u.holat = 'faol' and u.rol = 'boss' order by u.foydalanuvchi_id limit 1;
  if v_a is not null then
    v_ol := public.t2_ai_ol_v1(v_a, (select kompaniya_id from public.t2_azolik where foydalanuvchi_id = v_a and holat = 'faol' and rol = 'boss' order by kompaniya_id limit 1), 'ishchilar', '{}'::jsonb);
    if coalesce(jsonb_array_length(v_ol -> 'royxat'), 0) <> 0 then raise exception 'ACC3 ro''yxat bo''sh emas: %', v_ol; end if;
  end if;
  if not exists (select 1 from public.t2_ai_natija) then raise exception 'ACC4 natija tarixi yo''qolgan'; end if;
end $$;
