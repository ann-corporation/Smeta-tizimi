-- QAYTARIM ISHORASI: qaytarilgan pul to'langan summadan BIR MARTA ayiriladi (100 to'landi, 30 qaytarildi = 70). Egasi tasdiqladi (2026-12-24).
-- Sabab: forma va t2_tolov_yoz qaytarimni MANFIY, 1C sverka importi MUSBAT saqlaydi; o'qish esa «-summa» derdi: manfiy yozuv qo'shilib ketardi (130).
-- Yechim: «-summa» o'rniga «-abs(summa)» (rahbar paneli va moliya tahlili 2026-11 dan beri shunday). Sayt tomoni: frontend/src/lib/moliya/tolov-ishora.ts.
--
-- FAQAT O'QISH yig'indilari: t2_tolov yozuvlari O'ZGARMAYDI, yozish yo'li, buxgalteriya provodkalari (_t2_bux_kerak_avto, _t2_bux_kerak_v2)
-- va bank importi TEGILMAYDI. Yangi jadval, funksiya va ruxsat yo'q; ta'riflar amaldagisidan olinadi (matn yamog'i), qayta qo'llash zararsiz.
-- Hisob keshi versiyasi funksiya ta'rifining xeshini o'z ichiga oladi: eski natija o'zi yangilanadi, tozalash kerak emas.

do $p$
declare
  r record; d text; n text; v_opt text;
  naqsh constant text := '(case when (\w+)\.tur = ''qaytarim'' then )-\2\.summa( else \2\.summa end)';
  nomlar constant text[] := array['t2_qarz_svod_v1', 't2_qarzdorlik_royxat_v1', 't2_zakazchik_bugun_v1', 't2_yet_tolov_holati_v1', '_t2_grafik_json_v1',
    't2_sub_tolov_holati_v1', '_t2_tolov_zanjir_sub_aktlar_v1', '_t2_tolov_zanjir_aktlar_v1', 't2_tolov_zanjir_v1', '_t2_tolov_ogoh_v1', '_t2_tomon_tolov_ogoh_v1'];
begin
  -- 1. Bir xil yozuvdagi o'qish funksiyalari
  for r in select x.nom, p.oid from unnest(nomlar) x(nom)
             left join pg_proc p on p.proname = x.nom and p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    if r.oid is null then raise exception 'QAYTARIM_ISHORA: % topilmadi', r.nom; end if;
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, naqsh, '\1-abs(\2.summa)\3', 'g');
    if n <> d then execute n;
    elsif d !~ 'then -abs\(\w+\.summa\) else' then raise exception 'QAYTARIM_ISHORA: % langari topilmadi', r.nom; end if;
  end loop;

  -- 2. AI faktlari: to'lov jami turiga qaramay qo'shilardi (musbat saqlangan qaytarim ham qo'shilib ketardi)
  d := pg_get_functiondef('public.t2_agent_fakt_v1(bigint,bigint,text[],bigint)'::regprocedure);
  n := replace(d, 'coalesce(sum(summa), 0)) from t2_tolov where', 'coalesce(sum(case when tur = ''qaytarim'' then -abs(summa) else summa end), 0)) from t2_tolov where');
  if n <> d then execute n;
  elsif position('then -abs(summa) else summa end), 0)) from t2_tolov where' in d) = 0 then raise exception 'QAYTARIM_ISHORA: t2_agent_fakt_v1 langari topilmadi'; end if;

  -- 3. t2_bux_dashboard (/moliya, To'lovlar, rahbar qarori): to'langan, debitor va avans shu yig'indidan
  d := pg_get_viewdef('public.t2_bux_dashboard'::regclass);
  n := regexp_replace(d, '(sum\()((?:t2_tolov\.)?summa)(\) FILTER \(WHERE \(?(?:t2_tolov\.)?tur = ''qaytarim''::text\)?\))', '\1abs(\2)\3');
  if n <> d then
    select ' with (' || array_to_string(c.reloptions, ', ') || ')' into v_opt from pg_class c where c.oid = 'public.t2_bux_dashboard'::regclass and c.reloptions is not null;
    execute 'create or replace view public.t2_bux_dashboard' || coalesce(v_opt, '') || ' as ' || n;
  elsif d !~ 'sum\(abs\((t2_tolov\.)?summa\)\) FILTER' then raise exception 'QAYTARIM_ISHORA: t2_bux_dashboard langari topilmadi'; end if;
end $p$;
