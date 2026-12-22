-- ROLLBACK 20270215110000_t2_bitta_raqam_v1: aynan teskari almashtirish - oldingi tanalar bayt-bayt tiklanadi. Belgi yo'q bo'lsa funksiya o'tkaziladi.
begin;

do $mig$
declare d text; v_f regprocedure;
begin
  -- ---------- t2_object_financials_v1 ----------
  v_f := 'public.t2_object_financials_v1(bigint,bigint,bigint[])'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('bitta_raqam_v1' in d) > 0 then
    if (length(d) - length(replace(d, '    from effective e left join fo on fo.qator_id=e.id
', ''))) <> length('    from effective e left join fo on fo.qator_id=e.id
') then
      raise exception 'BITTA_RAQAM rollback: t2_object_financials_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, '    from effective e left join fo on fo.qator_id=e.id
', '    from effective e
');
    if (length(d) - length(replace(d, '      case when coalesce(yadro_fakt,0)=0 and not (coalesce(direct_count,0)+parent_count>0 and fakt_unknown=0)
        then null else yadro_fakt end as fakt_value,', ''))) <> length('      case when coalesce(yadro_fakt,0)=0 and not (coalesce(direct_count,0)+parent_count>0 and fakt_unknown=0)
        then null else yadro_fakt end as fakt_value,') then
      raise exception 'BITTA_RAQAM rollback: t2_object_financials_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, '      case when coalesce(yadro_fakt,0)=0 and not (coalesce(direct_count,0)+parent_count>0 and fakt_unknown=0)
        then null else yadro_fakt end as fakt_value,', '      case when driver_labor and coalesce(direct_count,0)+parent_count>0
        then coalesce(fakt_money,0) else fakt_money end as fakt_value,');
    if (length(d) - length(replace(d, '  fo as materialized (/* bitta_raqam_v1: fakt puli YAGONA qoidadan (yadro bilan bir xil) */
    select x.qator_id, x.fakt_summa as yadro_fakt from public._t2_fakt_olchov_v1(v_hisob) x
  ),
  source_rows as (
', ''))) <> length('  fo as materialized (/* bitta_raqam_v1: fakt puli YAGONA qoidadan (yadro bilan bir xil) */
    select x.qator_id, x.fakt_summa as yadro_fakt from public._t2_fakt_olchov_v1(v_hisob) x
  ),
  source_rows as (
') then
      raise exception 'BITTA_RAQAM rollback: t2_object_financials_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, '  fo as materialized (/* bitta_raqam_v1: fakt puli YAGONA qoidadan (yadro bilan bir xil) */
    select x.qator_id, x.fakt_summa as yadro_fakt from public._t2_fakt_olchov_v1(v_hisob) x
  ),
  source_rows as (
', '  source_rows as (
');
    execute d;
  end if;

  -- ---------- _t2_hisob_kod_v1 ----------
  v_f := 'public._t2_hisob_kod_v1()'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('''_t2_fakt_olchov_v1''' in d) > 0 then
    if (length(d) - length(replace(d, '''_t2_fakt_olchov_v1'', ''_t2_kaskad_yakun_v1'', ', ''))) <> length('''_t2_fakt_olchov_v1'', ''_t2_kaskad_yakun_v1'', ') then
      raise exception 'BITTA_RAQAM rollback: _t2_hisob_kod_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, '''_t2_fakt_olchov_v1'', ''_t2_kaskad_yakun_v1'', ', '''_t2_kaskad_yakun_v1'', ');
    execute d;
  end if;

  -- ---------- t2_rahbar_panel_v1 ----------
  v_f := 'public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('bitta_raqam_v1' in d) > 0 then
    if (length(d) - length(replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', ''))) <> length('from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;') then
      raise exception 'BITTA_RAQAM rollback: t2_rahbar_panel_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id;');
    execute d;
  end if;

  -- ---------- t2_kesh_rahbar_panel_v1 ----------
  v_f := 'public.t2_kesh_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('bitta_raqam_v1' in d) > 0 then
    if (length(d) - length(replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', ''))) <> length('from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;') then
      raise exception 'BITTA_RAQAM rollback: t2_kesh_rahbar_panel_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id;');
    execute d;
  end if;

  -- ---------- t2_pul_tahlil_v1 ----------
  select p.oid::regprocedure into strict v_f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_pul_tahlil_v1';
  d := pg_get_functiondef(v_f);
  if position('bitta_raqam_v1' in d) > 0 then
    if (length(d) - length(replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', ''))) <> length('from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;') then
      raise exception 'BITTA_RAQAM rollback: t2_pul_tahlil_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id;');
    execute d;
  end if;

  -- ---------- t2_moliya_tahlil_v1 ----------
  select p.oid::regprocedure into strict v_f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_moliya_tahlil_v1';
  d := pg_get_functiondef(v_f);
  if position('bitta_raqam_v1' in d) > 0 then
    if (length(d) - length(replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', ''))) <> length('from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;') then
      raise exception 'BITTA_RAQAM rollback: t2_moliya_tahlil_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna /* bitta_raqam_v1 */;', 'from public.t2_obyekt where kompaniya_id = p_kompaniya_id;');
    execute d;
  end if;

  -- ---------- _t2_fakt_minus_hisob_v1 ----------
  v_f := 'public._t2_fakt_minus_hisob_v1(bigint,jsonb,boolean)'::regprocedure;
  d := pg_get_functiondef(v_f);
  if position('bitta_raqam_v1' in d) > 0 then
    if (length(d) - length(replace(d, '   where round(r.ulush * r.sh, 6) - coalesce(fm.fh, 0) <> 0
     /* bitta_raqam_v1: to''liq zamenasi fakt olgan (yoki shu hisobda oladigan) MINUS asliga ikkinchi marta fakt QO''SHILMAYDI; kamaytirish (storno) ochiq */
     and not ((round(r.ulush * r.sh, 6) - coalesce(fm.fh, 0)) * r.sh > 0
              and exists (select 1 from public.t2_qator z join public.t2_qator ao on ao.id = z.replaces_line_id
                           where z.replaces_line_id in (r.minus_id, r.qid) and z.change_type = ''REPLACEMENT'' and coalesce(z.versiya_holat, ''faol'') = ''faol''
                             and (z.almashtirish_hajm is null or abs(z.almashtirish_hajm) >= abs(ao.hajm))
                             and (z.id in (select u2.minus_id from u u2 where u2.ulush > 0)
                                  or exists (select 1 from fk fz join public.t2_qator zc on zc.id = fz.qator_id where fz.fh <> 0 and (zc.id = z.id or zc.ota_id = z.id)))))
', ''))) <> length('   where round(r.ulush * r.sh, 6) - coalesce(fm.fh, 0) <> 0
     /* bitta_raqam_v1: to''liq zamenasi fakt olgan (yoki shu hisobda oladigan) MINUS asliga ikkinchi marta fakt QO''SHILMAYDI; kamaytirish (storno) ochiq */
     and not ((round(r.ulush * r.sh, 6) - coalesce(fm.fh, 0)) * r.sh > 0
              and exists (select 1 from public.t2_qator z join public.t2_qator ao on ao.id = z.replaces_line_id
                           where z.replaces_line_id in (r.minus_id, r.qid) and z.change_type = ''REPLACEMENT'' and coalesce(z.versiya_holat, ''faol'') = ''faol''
                             and (z.almashtirish_hajm is null or abs(z.almashtirish_hajm) >= abs(ao.hajm))
                             and (z.id in (select u2.minus_id from u u2 where u2.ulush > 0)
                                  or exists (select 1 from fk fz join public.t2_qator zc on zc.id = fz.qator_id where fz.fh <> 0 and (zc.id = z.id or zc.ota_id = z.id)))))
') then
      raise exception 'BITTA_RAQAM rollback: _t2_fakt_minus_hisob_v1 drift - kutilgan satr aynan 1 marta topilmadi';
    end if;
    d := replace(d, '   where round(r.ulush * r.sh, 6) - coalesce(fm.fh, 0) <> 0
     /* bitta_raqam_v1: to''liq zamenasi fakt olgan (yoki shu hisobda oladigan) MINUS asliga ikkinchi marta fakt QO''SHILMAYDI; kamaytirish (storno) ochiq */
     and not ((round(r.ulush * r.sh, 6) - coalesce(fm.fh, 0)) * r.sh > 0
              and exists (select 1 from public.t2_qator z join public.t2_qator ao on ao.id = z.replaces_line_id
                           where z.replaces_line_id in (r.minus_id, r.qid) and z.change_type = ''REPLACEMENT'' and coalesce(z.versiya_holat, ''faol'') = ''faol''
                             and (z.almashtirish_hajm is null or abs(z.almashtirish_hajm) >= abs(ao.hajm))
                             and (z.id in (select u2.minus_id from u u2 where u2.ulush > 0)
                                  or exists (select 1 from fk fz join public.t2_qator zc on zc.id = fz.qator_id where fz.fh <> 0 and (zc.id = z.id or zc.ota_id = z.id)))))
', '   where round(r.ulush * r.sh, 6) - coalesce(fm.fh, 0) <> 0
');
    execute d;
  end if;

end $mig$;

-- Hosila kesh (biznes ma'lumoti EMAS): 'object_financials' natijalari eski ta'rif bilan yozilgan, kod xeshi yo'q. O'chiriladi; o'qish jonli hisobga
-- o'tadi, fon qatlami qayta yozadi. t2_hisob_kesh kod xeshi (_t2_hisob_kod_v1) orqali o'zi eskiradi.
delete from public.t2_obyekt_natija_kesh where kalit = 'object_financials';

commit;
