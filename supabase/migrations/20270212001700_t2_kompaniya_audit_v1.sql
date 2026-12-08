-- 20270212001700_t2_kompaniya_audit_v1 (TOZALASH-20261208)
-- Kompaniya -> Audit tabi: kompaniyaning HAQIQIY audit yozuvlari (t2_audit_log, kompaniya_id bo'yicha), eng yangisi birinchi, sahifalab.
-- Avval tab faqat modul='control' ni o'qirdi (0 qator, jadvalda ~1254). Faqat o'qish; jadval/ustun o'zgarmaydi.
-- Ruxsat: kompaniya boss/admin (yoki platforma superadmini) — RPC ichida t2_actor_kompaniya_azo_tekshir.
create or replace function public.t2_kompaniya_audit_v1(p_actor_id bigint, p_kompaniya_id bigint, p_limit integer default 50, p_offset integer default 0, p_modul text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200); v_off integer := greatest(coalesce(p_offset, 0), 0); v_qator jsonb; v_jami bigint; v_modullar jsonb;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('boss', 'admin', 'superadmin') then
    return jsonb_build_object('ok', false, 'code', 'MANAGEMENT_ROLE_REQUIRED');
  end if;
  select count(*) into v_jami from public.t2_audit_log a where a.kompaniya_id = p_kompaniya_id and (p_modul is null or a.modul = p_modul);
  select coalesce(jsonb_agg(x order by (x->>'vaqt') desc, (x->>'id')::bigint desc), '[]'::jsonb) into v_qator from (
    select jsonb_build_object('id', a.id, 'vaqt', a.yaratilgan_vaqt, 'kim', a.kim, 'amal', a.amal_turi, 'modul', a.modul, 'obyekt_id', a.obyekt_id, 'tafsilot', left(a.tafsilot, 400)) x
      from public.t2_audit_log a
     where a.kompaniya_id = p_kompaniya_id and (p_modul is null or a.modul = p_modul)
     order by a.yaratilgan_vaqt desc, a.id desc limit v_lim offset v_off) s;
  select coalesce(jsonb_agg(jsonb_build_object('modul', m.modul, 'soni', m.n) order by m.n desc), '[]'::jsonb) into v_modullar
    from (select a.modul, count(*) n from public.t2_audit_log a where a.kompaniya_id = p_kompaniya_id and a.modul is not null group by a.modul) m;
  return jsonb_build_object('ok', true, 'jami', v_jami, 'limit', v_lim, 'offset', v_off, 'qatorlar', v_qator, 'modullar', v_modullar);
end $$;
revoke all on function public.t2_kompaniya_audit_v1(bigint, bigint, integer, integer, text) from public, anon, authenticated;
grant execute on function public.t2_kompaniya_audit_v1(bigint, bigint, integer, integer, text) to service_role;
