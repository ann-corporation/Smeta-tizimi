-- OBUNA-TARIF-TAHRIR-20261218 (egasi 18.12.2026): «limitlarga token sonini oshirib berish kerak. uni sozlama qilib bersang o'shayerdan tahrirlab
--   to'g'irlay oladigan qilib ber har bir tarif uchun qanaqa parametrli bo'lishini».
-- Bitta amal: tarifning BARCHA parametri (nom, tavsif, imkoniyatlar, narx, limitlar, tartib, sotuvda, faol, kompaniya yuk kvotalari) birga saqlanadi
-- (yarim saqlanish yo'q) yoki yangi tarif ochiladi. Faqat platforma superadmini; har saqlash auditga yoziladi. Jadval tuzilmasi va sarf yo'li O'ZGARMAYDI.
-- Prod'ga egasi «ha» desagina qo'llanadi. Qaytarish: .rollback.sql. Qabul: .acceptance.sql. BEGIN/COMMIT yo'q.
set local statement_timeout = '60s';

create or replace function public.t2_boshqaruv_obuna_tarif_saqla_v1(p_actor_id bigint, p_tarif jsonb, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_adm bigint; b public.t2_obuna_reja%rowtype; y jsonb; v_yangi boolean := coalesce((p_tarif->>'yangi')::boolean, false);
  v_kod text := p_tarif->>'kod'; v_nom text := btrim(coalesce(p_tarif->>'nom', '')); v_dar text := p_tarif->>'daraja';
  v_oy numeric := (p_tarif->>'oylik_usd')::numeric; v_yil numeric := (p_tarif->>'yillik_usd')::numeric;
  v_l5 numeric := (p_tarif->>'limit_5soat')::numeric; v_lh numeric := (p_tarif->>'limit_hafta')::numeric;
  v_sot boolean := coalesce((p_tarif->>'narx_belgilandi')::boolean, false); v_faol boolean := coalesce((p_tarif->>'faol')::boolean, true);
  v_imk jsonb := coalesce(p_tarif->'imkoniyatlar', '[]'::jsonb); v_yuk jsonb := coalesce(p_tarif->'yuk', '[]'::jsonb);
begin
  v_adm := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if v_kod is null or v_kod !~ '^[a-z][a-z0-9_]{1,30}$' then return jsonb_build_object('ok', false, 'code', 'KOD_NOTOGRI', 'xato', 'Tarif kodi kichik lotin harfi, raqam va _ dan iborat bo''lsin.'); end if;
  if length(v_nom) not between 1 and 80 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK', 'xato', 'Tarif nomi kerak.'); end if;
  if least(v_oy, v_yil, v_l5, v_lh) < 0 then return jsonb_build_object('ok', false, 'code', 'MANFIY_QIYMAT', 'xato', 'Qiymat manfiy bo''lmaydi.'); end if;
  if v_l5 > v_lh then return jsonb_build_object('ok', false, 'code', 'LIMIT_ZID', 'xato', '5 soatlik limit haftalikdan katta bo''lmaydi.'); end if;
  if jsonb_typeof(v_imk) <> 'array' or jsonb_typeof(v_yuk) <> 'array' then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v_yil is null and v_oy is not null then v_yil := round(v_oy * 12 * 0.8, 2); end if;   -- yillik default: oylik x 12 x 0.8
  if v_sot and v_oy is null then return jsonb_build_object('ok', false, 'code', 'NARX_TOLIQ_EMAS', 'xato', 'Sotuvga qo''yish uchun oylik narx kerak.'); end if;

  select * into b from public.t2_obuna_reja where kod = v_kod for update;
  if found and v_yangi then return jsonb_build_object('ok', false, 'code', 'KOD_BAND', 'xato', 'Bu kodli tarif bor.'); end if;
  if b.kod is null and not v_yangi then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI', 'xato', 'Tarif topilmadi.'); end if;
  if v_yangi and (v_dar is null or v_dar not in ('shaxsiy', 'kompaniya')) then return jsonb_build_object('ok', false, 'code', 'DARAJA_NOTOGRI'); end if;
  if not v_yangi then v_dar := b.daraja; end if;   -- tarif turi keyin o'zgarmaydi (berilgan obunalar shunga bog'langan)
  if jsonb_array_length(v_yuk) > 0 and v_dar <> 'kompaniya' then return jsonb_build_object('ok', false, 'code', 'YUK_FAQAT_KOMPANIYA'); end if;
  if exists (select 1 from jsonb_array_elements(v_yuk) e where coalesce(e->>'ulchov', '') not in ('azo', 'obyekt', 'disk_mb', 'sarf')
       or (e->>'kvota') is null or (e->>'kvota')::numeric < 0 or (e->>'qadam') is null or (e->>'qadam')::numeric <= 0
       or (e->>'qadam_usd') is null or (e->>'qadam_usd')::numeric < 0) then
    return jsonb_build_object('ok', false, 'code', 'YUK_NOTOGRI', 'xato', 'Yuklama qiymatlari noto''g''ri.');
  end if;

  if v_yangi then
    insert into public.t2_obuna_reja(kod, nom, daraja, tavsif, oylik_usd, yillik_usd, limit_5soat, limit_hafta, narx_belgilandi, imkoniyatlar, faol, tartib)
    values (v_kod, v_nom, v_dar, nullif(left(btrim(coalesce(p_tarif->>'tavsif', '')), 300), ''), v_oy, v_yil, v_l5, v_lh, v_sot, v_imk, v_faol,
            coalesce((p_tarif->>'tartib')::integer, (select coalesce(max(tartib), 0) + 10 from public.t2_obuna_reja)));
  else
    update public.t2_obuna_reja set nom = v_nom, tavsif = nullif(left(btrim(coalesce(p_tarif->>'tavsif', '')), 300), ''), oylik_usd = v_oy, yillik_usd = v_yil,
           limit_5soat = v_l5, limit_hafta = v_lh, narx_belgilandi = v_sot, imkoniyatlar = v_imk, faol = v_faol,
           tartib = coalesce((p_tarif->>'tartib')::integer, tartib), yangilandi = now() where kod = v_kod;
  end if;
  for y in select value from jsonb_array_elements(v_yuk) loop
    insert into public.t2_obuna_yuk_narx(reja_kod, ulchov, kvota, qadam, qadam_usd)
    values (v_kod, y->>'ulchov', (y->>'kvota')::numeric, (y->>'qadam')::numeric, (y->>'qadam_usd')::numeric)
    on conflict (reja_kod, ulchov) do update set kvota = excluded.kvota, qadam = excluded.qadam, qadam_usd = excluded.qadam_usd, yangilandi = now();
  end loop;
  perform public.t2_audit_yoz(v_adm, 'obuna_tarif_saqla', 'obuna', null,
    format('kod=%s yangi=%s oylik_usd=%s->%s yillik_usd=%s->%s l5=%s->%s lh=%s->%s sotuv=%s faol=%s yuk=%s op=%s', v_kod, v_yangi, b.oylik_usd, v_oy, b.yillik_usd, v_yil,
      b.limit_5soat, v_l5, b.limit_hafta, v_lh, v_sot, v_faol, v_yuk, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'kod', v_kod, 'yillik_usd', v_yil);
end $$;

revoke all on function public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.t2_boshqaruv_obuna_tarif_saqla_v1(bigint, jsonb, uuid) to service_role;