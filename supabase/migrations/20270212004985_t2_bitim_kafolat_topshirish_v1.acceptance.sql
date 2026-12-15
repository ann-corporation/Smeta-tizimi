-- Qabul (migratsiyadan keyin, faqat o'qish; psql o'zgaruvchisi yo'q): tuzilma, ruxsatlar, katalog qatori, cron.
-- Ma'lumotli sinov (sintetik PGlite): supabase/tests/bitim-kafolat-topshirish-pglite.mjs.
do $$
declare f text; v_oid oid; t text; v_n bigint;
begin
  foreach t in array array['t2_bitim_kafolat', 't2_bitim_topshirish', 't2_bitim_topshirish_band', 't2_bitim_nuqson'] loop
    if to_regclass('public.' || t) is null then raise exception 'KAFOLAT-TOPSHIRISH: % yo''q', t; end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.' || t)) then raise exception 'KAFOLAT-TOPSHIRISH: % RLS yoqilmagan', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then
      raise exception 'KAFOLAT-TOPSHIRISH: % anon/authenticated ga ochiq', t;
    end if;
  end loop;
  foreach f in array array[
    'public.t2_bitim_kafolat_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,numeric,bigint,bigint,text,date,date,text,integer,text)',
    'public.t2_bitim_kafolat_royxat_v1(bigint,bigint,bigint,bigint,text,integer)',
    'public.t2_bitim_topshirish_yarat_v1(bigint,bigint,bigint,bigint,date,integer,text,uuid)',
    'public.t2_bitim_topshirish_ol_v1(bigint,bigint,bigint)',
    'public.t2_bitim_topshirish_band_v1(bigint,bigint,bigint,bigint,text,text,text,text,text,uuid)',
    'public.t2_bitim_topshirish_otish_v1(bigint,bigint,bigint,text,text,integer,uuid)',
    'public.t2_bitim_nuqson_yoz_v1(bigint,bigint,bigint,text,text,text,date,text,text,text,uuid)',
    'public.t2_bitim_nuqson_otish_v1(bigint,bigint,bigint,bigint,text,text,integer,uuid)',
    'public.t2_bitim_nuqsonlar_v1(bigint,bigint,text,integer)',
    'public.t2_bitim_eshik_topshirish_ol_v1(text)',
    'public.t2_bitim_eshik_topshirish_band_v1(text,bigint,text,text,text)',
    'public.t2_bitim_eshik_topshirish_otish_v1(text,text,text,integer,uuid)',
    'public.t2_bitim_eshik_nuqson_yoz_v1(text,text,text,text,date,text,text,uuid)',
    'public.t2_bitim_eshik_nuqson_otish_v1(text,bigint,text,text,integer,uuid)',
    'public.t2_bitim_eslatma_v1(integer)']
  loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'KAFOLAT-TOPSHIRISH: % yo''q', f; end if;
    if not exists (select 1 from pg_proc where oid = v_oid and prosecdef) then raise exception 'KAFOLAT-TOPSHIRISH: % SECURITY DEFINER emas', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'KAFOLAT-TOPSHIRISH: % anon/authenticated ochiq', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'KAFOLAT-TOPSHIRISH: % service_role yopiq', f; end if;
    if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'KAFOLAT-TOPSHIRISH: % versiya izohi yo''q', f; end if;
  end loop;
  if not exists (select 1 from public.t2_bitim_turi where kalit = 'uk_topshirish' and faol) then raise exception 'KAFOLAT-TOPSHIRISH: bitim turi uk_topshirish yo''q'; end if;
  if (select count(*) from public.t2_outbox_mavzu_ruxsat where mavzu_naqsh in ('kafolat.%', 'nuqson.%', 'topshirish.%')) <> 3 then raise exception 'KAFOLAT-TOPSHIRISH: mavzu->ruxsat qatorlari to''liq emas'; end if;
  -- Cron: pg_cron bor bo'lsa job yaratilgan bo'lishi shart.
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'select count(*) from cron.job where jobname = ' || quote_literal('t2-bitim-eslatma-kunlik') into v_n;
    if v_n = 0 then raise exception 'KAFOLAT-TOPSHIRISH: t2-bitim-eslatma-kunlik job yo''q'; end if;
  end if;
  -- Eslatma idempotent: ikki marta ketma-ket chaqirilganda outbox qatorlari ko'paymaydi (kalit: kompaniya+mavzu+operation_id).
  if (select count(*) from (select kompaniya_id, mavzu, operation_id from public.t2_outbox where mavzu like 'kafolat.%' group by 1, 2, 3 having count(*) > 1) d) > 0 then
    raise exception 'KAFOLAT-TOPSHIRISH: takroriy eslatma qatorlari bor';
  end if;
end $$;
