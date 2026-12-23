-- 20270216100000_t2_pto3_v1 — PTO agentlari topgan tizim kamchiliklari (3-to'plam). Mavjud ma'lumot O'ZGARMAYDI, backfill YO'Q.
--  1) Yordamchi (t2_agent_fakt_v1) АОСР sonlarida avtomatik qoralama sanalmaydi (20270214021000 kerak).
--  2) t2_obyekt_f2_paket_v1 — obyekt F-2 jami YAGONA yadrodan (_t2_summa_paket_kesh_v1 -> _t2_summa_paket_v1: har akt o'z podvali bilan, keshdan). Faqat o'qish.
--  3) F-3 (manba='f2') raqami shartnoma ichida takrorlanmaydi — faqat YANGI yozuv va raqam o'zgarishi; eski takrorlar tegilmaydi.
--  4) Yaxlit summa qatorida (narx=1, hajm=summa) baseline_summa yozilmaydi (ma'nosiz katta son chiqmasin); eski qiymat tegilmaydi.
-- Migratsiyani EGASI qo'llaydi. Rollback: *.rollback.sql, qabul: *.acceptance.sql, test: supabase/tests/pto3-pglite.mjs.
begin;

do $mig$
declare
  v text;
  v_eski constant text := 'from t2_aosr where kompaniya_id = p_kompaniya_id';
  v_yangi constant text := 'from t2_aosr ax where public._t2_aosr_qoralama_sabab_v1(ax) is null and kompaniya_id = p_kompaniya_id';
  n integer;
begin
  if to_regprocedure('public._t2_aosr_qoralama_sabab_v1(public.t2_aosr)') is null then
    raise exception 'pto3: avval 20270214021000 (akt hayoti) qo''llanishi kerak';
  end if;
  v := pg_get_functiondef('public.t2_agent_fakt_v1(bigint,bigint,text[],bigint)'::regprocedure);
  if position(v_yangi in v) = 0 then
    n := (length(v) - length(replace(v, v_eski, ''))) / length(v_eski);
    if n <> 3 then raise exception 'pto3: t2_agent_fakt_v1 ta''rifi kutilganidan farq qiladi (% ta joy, 3 kutilgan)', n; end if;
    execute replace(v, v_eski, v_yangi);
  end if;
end $mig$;

create or replace function public.t2_obyekt_f2_paket_v1(p_obyekt_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_k bigint;
begin
  select o.kompaniya_id into v_k from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_k is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_k, p_actor_id);
  perform public.t2_require_permission_v2(v_k, p_actor_id, 'f2.read');
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'paket', (select s.paket from public._t2_summa_paket_kesh_v1(array[p_obyekt_id], 'f2') s limit 1));
end $$;
revoke all on function public.t2_obyekt_f2_paket_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_obyekt_f2_paket_v1(bigint, bigint) to service_role;
comment on function public.t2_obyekt_f2_paket_v1(bigint, bigint) is 'Obyektning tasdiqlangan F2 jami summa paketi (yagona yadro). Faqat o''qish.';

create or replace function public._t2_forma3_raqam_takror_tr() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.manba is distinct from 'f2' or new.holat = 'bekor' or new.shartnoma_id is null or nullif(btrim(coalesce(new.raqam, '')), '') is null then
    return new;
  end if;
  -- Eski takror yozuv boshqa maydonlari bo'yicha tahrirlanaveradi.
  if tg_op = 'UPDATE' and old.holat <> 'bekor' and old.shartnoma_id is not distinct from new.shartnoma_id
     and lower(btrim(coalesce(old.raqam, ''))) = lower(btrim(new.raqam)) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_forma3_raqam|' || new.shartnoma_id, 0));
  if exists (select 1 from public.t2_forma3 f
              where f.id is distinct from new.id and f.kompaniya_id = new.kompaniya_id and f.shartnoma_id = new.shartnoma_id
                and f.manba = 'f2' and f.holat <> 'bekor' and lower(btrim(f.raqam)) = lower(btrim(new.raqam))) then
    raise exception 'FORMA3_RAQAM_TAKROR: shu shartnomada % raqamli F-3 bor', btrim(new.raqam) using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public._t2_forma3_raqam_takror_tr() from public, anon, authenticated;
drop trigger if exists t2_forma3_raqam_takror on public.t2_forma3;
create trigger t2_forma3_raqam_takror before insert or update of raqam, shartnoma_id, holat on public.t2_forma3
  for each row execute function public._t2_forma3_raqam_takror_tr();

create or replace function public._t2_akt_qator_yaxlit_baseline_tr() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.baseline_summa is not null and public._t2_akt_qator_yaxlit_summami_v1(new.narx, new.hajm, new.summa) then
    if tg_op = 'INSERT' then
      new.baseline_summa := null;
    elsif old.baseline_summa is null then
      new.baseline_summa := null;
    end if;
  end if;
  return new;
end $$;
revoke all on function public._t2_akt_qator_yaxlit_baseline_tr() from public, anon, authenticated;
drop trigger if exists t2_akt_qator_yaxlit_baseline on public.t2_akt_qator;
create trigger t2_akt_qator_yaxlit_baseline before insert or update of baseline_summa on public.t2_akt_qator
  for each row execute function public._t2_akt_qator_yaxlit_baseline_tr();

commit;
