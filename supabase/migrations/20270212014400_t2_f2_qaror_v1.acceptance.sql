-- 20270212014400_t2_f2_qaror_v1 — qabul (FAQAT O'QISH: katalog + bitta yig'ma son; biznes funksiya chaqirilmaydi, ma'lumot yozilmaydi).
-- Prod'da migratsiyadan keyin: begin; set transaction read only; ... rollback.

begin;
set transaction read only;

do $qabul$
declare d text; v_dub bigint; v_obyekt_oy bigint;
begin
  -- 1. Yordamchilar bor, anon/authenticated ga ochiq emas.
  if to_regprocedure('public._t2_f2_oy_hujjat_bor_v1(bigint,date,uuid)') is null
     or to_regprocedure('public._t2_f2_manfiy_ortiq_v1(jsonb,bigint)') is null
     or to_regprocedure('public._t2_f2_tuzatish_hujjatmi_v1(jsonb)') is null then
    raise exception 'QABUL: yordamchi funksiya yo''q';
  end if;
  if exists (select 1 from unnest(array['anon', 'authenticated']) rol, unnest(array['public._t2_f2_oy_hujjat_bor_v1(bigint,date,uuid)',
               'public._t2_f2_manfiy_ortiq_v1(jsonb,bigint)', 'public._t2_f2_tuzatish_hujjatmi_v1(jsonb)']) f where has_function_privilege(rol, f, 'execute'))
     or has_function_privilege('anon', 'public._t2_f2_oy_hujjat_bor_v1(bigint,date,uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._t2_f2_manfiy_ortiq_v1(jsonb,bigint)', 'execute') then
    raise exception 'QABUL: yordamchi anon/authenticated ga ochiq';
  end if;

  -- 2. t2_akt_yarat_v2: 2 blok (Q-F2, Q-F4), kodlar, DEFINER, search_path.
  d := pg_get_functiondef('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)'::regprocedure);
  if (length(d) - length(replace(d, 'f2_qaror_20270212014400 BOSH', ''))) / length('f2_qaror_20270212014400 BOSH') <> 2
     or position('''F2_OY_HUJJAT_BOR''' in d) = 0 or position('''F2_MANFIY_ORTIQ''' in d) = 0
     or position('_t2_f2_oy_hujjat_bor_v1(p_obyekt_id, p_oy, p_operation_id)' in d) = 0
     or position('SECURITY DEFINER' in d) = 0 or position('SET search_path TO ''public'', ''pg_temp''' in d) = 0 then
    raise exception 'QABUL: t2_akt_yarat_v2 yamog''i to''liq emas';
  end if;
  -- Q-F2 bloki qator kesishuvidan keyin, Q-F4 bloki storno ruxsati GUC dan oldin.
  if position('F2_OY_QATOR_TAKROR' in d) > position('F2_OY_HUJJAT_BOR' in d)
     or position('F2_MANFIY_ORTIQ' in d) > position('perform set_config(''t2.f2.storno_qatorlar''' in d) then
    raise exception 'QABUL: t2_akt_yarat_v2 bloklar tartibi noto''g''ri';
  end if;

  -- 3. t2_f2_qoralama_yangila_v1: 1 blok (Q-F4), work_mem saqlangan.
  d := pg_get_functiondef('public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text)'::regprocedure);
  if (length(d) - length(replace(d, 'f2_qaror_20270212014400 BOSH', ''))) / length('f2_qaror_20270212014400 BOSH') <> 1
     or position('''F2_MANFIY_ORTIQ''' in d) = 0 or position('F2_OY_HUJJAT_BOR' in d) > 0
     or position('SECURITY DEFINER' in d) = 0 or position('work_mem' in d) = 0 then
    raise exception 'QABUL: t2_f2_qoralama_yangila_v1 yamog''i to''liq emas';
  end if;

  -- 4. Mavjud dublikatlar (o'zgartirilmagan): obyekt x oy da >1 tirik F-2 (storno/pereraschet hujjatlarisiz) — faqat SON, id chiqarilmaydi.
  select count(*), coalesce(sum(g.n), 0) into v_obyekt_oy, v_dub from (
    select count(*) as n from public.t2_akt a
     where a.tur = 'f2' and coalesce(a.holat, '') <> 'bekor' and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded')
       and not exists (select 1 from public.t2_akt_qator s where s.akt_id = a.id and s.raw_snapshot->>'source' = 'storno')
       and not exists (select 1 from public.t2_akt_qator s where s.akt_id = a.id
                        having count(*) > 0 and bool_and(coalesce(s.raw_snapshot->>'source', '') in ('pereraschet_fakt', 'slichitelniy_tsikl')))
     group by a.obyekt_id, date_trunc('month', a.oy)
    having count(*) > 1) g;
  raise notice 'QABUL: bir oyda >1 tirik F-2 bo''lgan obyekt x oy: % ta (ulardagi F-2 jami: %). Ular o''zgartirilmadi; yangi qoralama F2_OY_HUJJAT_BOR bilan rad etiladi.', v_obyekt_oy, v_dub;
  raise notice 'QABUL: OK';
end $qabul$;

rollback;
