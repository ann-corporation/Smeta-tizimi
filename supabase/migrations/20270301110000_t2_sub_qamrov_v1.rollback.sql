-- Rollback 20270301110000. Qamrov yozuvi bo'lsa rad (ma'lumot yo'qolmasin).
begin;
do $$ begin
  if exists (select 1 from public.t2_sub_qamrov) then raise exception 'SUB_QAMROV_ROLLBACK_NONEMPTY: qamrov yozuvlari bor'; end if;
  if exists (select 1 from public.t2_sub_topshiriq where holat = 'faol' group by qator_id having count(*) > 1) then
    raise exception 'SUB_QAMROV_ROLLBACK_NONEMPTY: bitta qatorda bir nechta faol topshiriq bor';
  end if;
end $$;

create or replace function pg_temp.sub_qaytar(p_fn regprocedure, p_juft text[]) returns void language plpgsql as $y$
declare d text := replace(pg_get_functiondef(p_fn), chr(13), ''); i integer;
begin
  for i in 1 .. array_length(p_juft, 1) loop d := replace(d, p_juft[i][2], p_juft[i][1]); end loop;
  execute d;
end $y$;

select pg_temp.sub_qaytar('public.t2_sub_akt_yubor_v1(bigint,bigint,bigint,text,uuid)', array[
  array['select sum(l.hajm * l.narx) into v_jami from', 'select coalesce(a.summa_qqs_siz, sum(l.hajm * l.narx)) into v_jami from']]);
select pg_temp.sub_qaytar('public.t2_sub_akt_royxat_v1(bigint,bigint,text)', array[
  array['''jami_qqs_siz'', case when j.narxsiz = 0 then j.jami end', '''jami_qqs_siz'', coalesce(s.summa_qqs_siz, case when j.narxsiz = 0 then j.jami end)']]);
select pg_temp.sub_qaytar('public.t2_sub_akt_tafsilot_v1(bigint,bigint,bigint)', array[
  array['''jami_qqs_siz'', case when v_narxsiz = 0 then v_jami end', '''jami_qqs_siz'', coalesce(a.summa_qqs_siz, case when v_narxsiz = 0 then v_jami end)']]);
select pg_temp.sub_qaytar('public._t2_sub_tolov_asos(bigint,bigint)', array[
  array['select sum(l.hajm * l.narx) as jami,', 'select coalesce(s.summa_qqs_siz, sum(l.hajm * l.narx)) as jami,'],
  array['(select sum(l2.hajm * l2.narx) from public.t2_sub_akt s2 join public.t2_sub_akt_qator l2 on l2.sub_akt_id = s2.id join public.t2_sub_topshiriq t2x on t2x.id = l2.topshiriq_id',
        '(select sum(coalesce(s2.summa_qqs_siz, x2.j)) from public.t2_sub_akt s2 cross join lateral (select sum(l2.hajm * l2.narx) as j, count(*) as n from public.t2_sub_akt_qator l2 join public.t2_sub_topshiriq t2x on t2x.id = l2.topshiriq_id where l2.sub_akt_id = s2.id and t2x.shartnoma_id = j.sh) x2'],
  array['where s2.sub_kompaniya_id = p_kompaniya_id and s2.holat = ''qabul'' and t2x.shartnoma_id = j.sh) as sh_qabul',
        'where x2.n > 0 and s2.sub_kompaniya_id = p_kompaniya_id and s2.holat = ''qabul'') as sh_qabul']]);
select pg_temp.sub_qaytar('public.t2_sub_akt_qaror_v1(bigint,bigint,bigint,text,text)', array[
  array['    -- Bir ish = bitta fakt:', '    if a.f2_akt_id is not null and not exists (select 1 from public.t2_akt f where f.id = a.f2_akt_id and f.holat = ''tasdiqlangan'') then
      return jsonb_build_object(''ok'', false, ''code'', ''F2_BEKOR'', ''error'', ''Subpudratchi F-2 si bekor qilingan - qayta yuborishni so''''rang'');
    end if;
    -- Bir ish = bitta fakt:'],
  array['             t.hajm - public._t2_sub_gc_fakt(t.qator_id)
               - (select coalesce(sum(l2.hajm), 0) from public.t2_sub_akt_qator l2 join public.t2_sub_akt s2 on s2.id = l2.sub_akt_id where l2.topshiriq_id = t.id and s2.holat = ''qabul'' and s2.id <> a.id) as qolgan,',
        '             case when t.qamrov_id is null then t.hajm - public._t2_sub_gc_fakt(t.qator_id)
               - (select coalesce(sum(l2.hajm), 0) from public.t2_sub_akt_qator l2 join public.t2_sub_akt s2 on s2.id = l2.sub_akt_id where l2.topshiriq_id = t.id and s2.holat = ''qabul'' and s2.id <> a.id)
             else least(
               t.hajm - (select coalesce(sum(l2.hajm), 0) from public.t2_sub_akt_qator l2 join public.t2_sub_akt s2 on s2.id = l2.sub_akt_id where l2.topshiriq_id = t.id and s2.holat = ''qabul'' and s2.id <> a.id),
               coalesce((select q9.hajm from public.t2_qator q9 where q9.id = t.qator_id), t.hajm) - public._t2_sub_gc_fakt(t.qator_id)
                 - (select coalesce(sum(l3.hajm), 0) from public.t2_sub_akt_qator l3 join public.t2_sub_akt s3 on s3.id = l3.sub_akt_id join public.t2_sub_topshiriq t3 on t3.id = l3.topshiriq_id
                     where t3.qator_id = t.qator_id and s3.holat = ''qabul'' and s3.id <> a.id)) end as qolgan,'],
  array['select sum(l.hajm * l.narx) into v_summa from', 'select coalesce(a.summa_qqs_siz, sum(l.hajm * l.narx)) into v_summa from'],
  array['sum(round(l.hajm * l.narx * (1 + t.qqs_foiz / 100), 2)), ''QQS bilan''', 'coalesce(a.summa_qqs_bilan, sum(round(l.hajm * l.narx * (1 + t.qqs_foiz / 100), 2))), ''QQS bilan''']]);

select pg_temp.sub_qaytar('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)', array[
  array[$a$v_prev jsonb; v_rol text;$a$, $b$v_prev jsonb; v_ctx text; v_sub boolean; v_rol text;$b$],
  array[$a$v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);$a$,
        $b$v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  get diagnostics v_ctx = pg_context;
  v_sub := v_rol = 'rahbar' and coalesce((regexp_match(v_ctx, '\nPL/pgSQL function (?:public\.)?([A-Za-z0-9_]+)\('))[1], '') = '_t2_sub_oyna_yarat_v1';$b$],
  array[$a$if v_rol not in ('admin','superadmin','boss','director','pto')$a$,
        $b$if v_sub is not true and v_rol not in ('admin','superadmin','boss','director','pto')$b$]]);
select pg_temp.sub_qaytar('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)', array[
  array[$a$perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.write');$a$,
        $b$if v_sub is not true then perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.write'); end if;$b$]]);
do $seed$ begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then delete from public.t2_arxiv_siyosat where jadval = 't2_sub_qamrov_versiya'; end if;
end $seed$;

drop trigger if exists t2_sub_topshiriq_qamrov_qorovul on public.t2_sub_topshiriq;
drop trigger if exists t2_sub_akt_qator_f2_qorovul on public.t2_sub_akt_qator;
drop function if exists public.t2_sub_f2_yubor_v1(bigint, bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_sub_qamrov_hisob_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_tafsilot_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_royxat_v1(bigint, bigint);
drop function if exists public.t2_sub_qamrov_bekor_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_javob_v1(bigint, bigint, bigint, integer, text, jsonb, jsonb, text, uuid);
drop function if exists public.t2_sub_qamrov_yubor_v1(bigint, bigint, bigint, uuid);
drop function if exists public.t2_sub_qamrov_saqla_v1(bigint, bigint, bigint, bigint, text, jsonb, jsonb, numeric, bigint, bigint, jsonb, text, uuid);
drop function if exists public._t2_sub_oyna_yarat_v1(bigint, bigint);
drop function if exists public.t2_smeta_sub_oyna_qator_v1(bigint, bigint, jsonb);
drop function if exists public._t2_sub_qamrov_qur_v1(bigint, bigint, bigint, text, jsonb, jsonb, jsonb, bigint, boolean);
drop function if exists public._t2_sub_param_xato(text, jsonb);
drop function if exists public._t2_sub_qamrov_nk_v1(text, jsonb, numeric);
drop function if exists public._t2_sub_sozlama_v1(jsonb);
drop function if exists public._t2_sub_akt_qator_f2_qorovul();
drop function if exists public._t2_sub_topshiriq_qamrov_qorovul();

drop index if exists public.t2_sub_akt_f2_uq;
create unique index if not exists t2_sub_topshiriq_qator_faol_uq on public.t2_sub_topshiriq (qator_id) where holat = 'faol';
drop index if exists public.t2_sub_topshiriq_qator_sub_faol_uq;
drop index if exists public.t2_sub_topshiriq_qamrov_idx;
alter table public.t2_sub_topshiriq drop column if exists qamrov_id, drop column if exists oyna_qator_id;
alter table public.t2_sub_akt drop column if exists f2_akt_id, drop column if exists summa_qqs_siz, drop column if exists summa_qqs_bilan;
drop table if exists public.t2_sub_qamrov_versiya;
drop table if exists public.t2_sub_qamrov;
commit;
