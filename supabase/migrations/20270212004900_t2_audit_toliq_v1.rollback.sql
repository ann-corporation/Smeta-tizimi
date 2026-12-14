-- Rollback 20270212004900_t2_audit_toliq_v1. DIQQAT: oldin/keyin ustunlari OLIB TASHLANADI (yozilgan oldin/keyin ma'lumoti yo'qoladi);
-- eski holat-only triggerlar (t2_audit_trigger) 4 jadvalga qaytariladi.
set local lock_timeout = '5s';
do $do$
declare x record;
begin
  for x in select unnest(array['t2_akt','t2_erp_taminot','t2_shartnoma','t2_tolov','t2_azolik','t2_forma3','t2_bitim','t2_aosr','t2_tolov_sorov','t2_hr_oylik',
                               't2_bux_bank_qator','t2_bux_davr','t2_bux_ish_haqi_hujjat','t2_bux_kassa_order','t2_bux_os','t2_bux_sozlama']) t loop
    if to_regclass('public.' || x.t) is not null then execute format('drop trigger if exists t2_audit_toliq on public.%I', x.t); end if;
  end loop;
  for x in select * from (values ('t2_akt', 't2_audit_akt', 'akt'), ('t2_erp_taminot', 't2_audit_zayavka', 'zayavka'), ('t2_shartnoma', 't2_audit_shartnoma', 'shartnoma'), ('t2_tolov', 't2_audit_tolov', 'tolov')) v(t, g, m) loop
    if to_regclass('public.' || x.t) is not null then
      execute format('drop trigger if exists %I on public.%I', x.g, x.t);
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.t2_audit_trigger(%L)', x.g, x.t, x.m);
    end if;
  end loop;
end $do$;

-- 20261105300000 dagi t2_boshqaruv_audit_v1 ta'rifi
create or replace function public.t2_boshqaruv_audit_v1(p_actor_id bigint, p_qidiruv text default null, p_kompaniya_id bigint default null, p_oldin_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q text := nullif(btrim(coalesce(p_qidiruv, '')), '');
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]') from (
    select jsonb_build_object('id', a.id, 'vaqt', a.yaratilgan_vaqt, 'kompaniya_id', a.kompaniya_id, 'kompaniya', k.nom, 'obyekt_id', a.obyekt_id,
        'kim', a.kim, 'amal', a.amal_turi, 'modul', a.modul, 'tafsilot', left(a.tafsilot, 500)) x
      from t2_audit_log a left join t2_kompaniya k on k.id = a.kompaniya_id
     where (p_kompaniya_id is null or a.kompaniya_id = p_kompaniya_id)
       and (p_oldin_id is null or a.id < p_oldin_id)
       and (v_q is null or a.amal_turi ilike '%' || v_q || '%' or a.modul ilike '%' || v_q || '%' or a.tafsilot ilike '%' || v_q || '%' or a.kim ilike '%' || v_q || '%')
     order by a.id desc limit 200) q);
end $$;

drop function if exists public.t2_audit_toliq_trigger();
drop function if exists public._t2_audit_qisqa_v1(jsonb);
drop index if exists public.t2_audit_log_komp_vaqt_idx;
alter table public.t2_audit_log drop column if exists keyin;
alter table public.t2_audit_log drop column if exists oldin;
