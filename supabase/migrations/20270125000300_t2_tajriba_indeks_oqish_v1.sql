-- READ-ONLY functions for the nightly experience-index job (functions/_shared/tajriba-tick.ts). NO new table: Studio confirmations
-- are already logged in public.t2_smeta_tanlov_tajriba (see 20261106440000_t2_smeta_xotira_tajriba_v1.sql); object lines are t2_qator.
-- Called only with the service key by /api/tajriba-tick (cron secret); closed to anon/authenticated like the t2_arxiv_* functions.
-- The index itself (derived reference knowledge) lives in R2 normativ/tajriba/v1/, NOT in the database.

-- 1) Changes include archived objects and replaced rows so a later read can remove stale examples.
create or replace function public.t2_tajriba_ozgargan_obyektlar_v1(p_vaqt timestamptz, p_oxirgi_obyekt_id bigint, p_limit int default 5)
returns jsonb language sql stable security definer set search_path = public, pg_temp set statement_timeout = '30s' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kompaniya_id', z.kompaniya_id, 'obyekt_id', z.obyekt_id, 'yangilandi', z.yangilandi) order by z.yangilandi, z.obyekt_id), '[]'::jsonb)
  from (
    select o.kompaniya_id, o.id as obyekt_id, greatest(o.yangilandi, max(q.yangilandi)) as yangilandi
    from public.t2_obyekt o
    left join public.t2_qator q on q.obyekt_id = o.id and q.kompaniya_id = o.kompaniya_id and q.tur = 'bl'
    where o.tur = 'obyekt'
      -- Only objects touched at/after the cursor are aggregated (not the whole table on every batch): the object itself or one of its lines.
      and (o.yangilandi >= coalesce(p_vaqt, '1970-01-01T00:00:00Z'::timestamptz)
           or exists (select 1 from public.t2_qator c where c.obyekt_id = o.id and c.kompaniya_id = o.kompaniya_id and c.tur = 'bl'
                      and c.yangilandi >= coalesce(p_vaqt, '1970-01-01T00:00:00Z'::timestamptz)))
    group by o.kompaniya_id, o.id, o.yangilandi
    having (greatest(o.yangilandi, max(q.yangilandi)), o.id) > (coalesce(p_vaqt, '1970-01-01T00:00:00Z'::timestamptz), coalesce(p_oxirgi_obyekt_id, 0))
    order by yangilandi, o.id
    limit greatest(1, least(coalesce(p_limit, 5), 20))
  ) z
$$;
comment on function public.t2_tajriba_ozgargan_obyektlar_v1(timestamptz, bigint, int)
  is 'versiya: texnik. Includes historical rows only to detect invalidated index entries; returns timestamps and IDs.';

-- 2) The norm lines of one object in smeta order with the names of the two nearest section rows (no price, no quantity, no object name).
--    Added extras and replacements are excluded: they are not the estimator's norm choice for a described work.
create or replace function public.t2_tajriba_obyekt_qatorlar_v1(p_obyekt_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('kod', q.kod, 'nom', q.nom, 'birlik', q.birlik,
           'bolim', (select coalesce(jsonb_agg(s.nom order by s.lvl desc), '[]'::jsonb) from (
              select p.nom, 1 as lvl from public.t2_qator p where p.id = q.ota_id
                and p.kompaniya_id = q.kompaniya_id and p.obyekt_id = q.obyekt_id and p.versiya_holat = 'faol'
              union all select g.nom, 2 from public.t2_qator g
                join public.t2_qator p on p.ota_id = g.id and p.id = q.ota_id
                  and p.kompaniya_id = q.kompaniya_id and p.obyekt_id = q.obyekt_id and p.versiya_holat = 'faol'
                where g.kompaniya_id = q.kompaniya_id and g.obyekt_id = q.obyekt_id and g.versiya_holat = 'faol') s))
         order by q.tartib, q.id), '[]'::jsonb)
  from public.t2_qator q
  join public.t2_obyekt o on o.id = q.obyekt_id and o.kompaniya_id = q.kompaniya_id
    and o.holat = 'faol' and o.tur = 'obyekt'
  where q.obyekt_id = p_obyekt_id and q.tur = 'bl' and q.versiya_holat = 'faol'
    and q.kod is not null and q.kod <> '' and q.nom is not null
    and not q.qoshimcha and not q.zamena
$$;

-- 3) Studio confirmations after the cursor id (the user picked or overrode a code), oldest first.
create or replace function public.t2_tajriba_tanlovlar_v1(p_id bigint, p_limit int default 500)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kompaniya_id', t.kompaniya_id, 'norma_kod', t.norma_kod, 'tavsif', t.tavsif, 'birlik', t.birlik) order by t.id), '[]'::jsonb)
  from (select * from public.t2_smeta_tanlov_tajriba where id > coalesce(p_id, 0) order by id limit greatest(1, least(coalesce(p_limit, 500), 1000))) t
$$;

revoke all on function public.t2_tajriba_ozgargan_obyektlar_v1(timestamptz, bigint, int) from public, anon, authenticated;
revoke all on function public.t2_tajriba_obyekt_qatorlar_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_tajriba_tanlovlar_v1(bigint, int) from public, anon, authenticated;
create or replace function public.t2_tajriba_global_hissa_v1()
returns jsonb language sql stable security invoker set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(s.kompaniya_id order by s.kompaniya_id), '[]'::jsonb)
    from public.t2_tajriba_sozlama s where s.hissa is true and s.oqish is true
$$;
create or replace function public.t2_tajriba_kompaniya_oqish_v1(p_kompaniya_id bigint)
returns boolean language sql stable security invoker set search_path = public, pg_temp as $$
  select coalesce((select s.oqish from public.t2_tajriba_sozlama s where s.kompaniya_id = p_kompaniya_id), true)
$$;
revoke all on function public.t2_tajriba_global_hissa_v1() from public, anon, authenticated;
revoke all on function public.t2_tajriba_kompaniya_oqish_v1(bigint) from public, anon, authenticated;
grant execute on function public.t2_tajriba_ozgargan_obyektlar_v1(timestamptz, bigint, int) to service_role;
grant execute on function public.t2_tajriba_obyekt_qatorlar_v1(bigint) to service_role;
grant execute on function public.t2_tajriba_tanlovlar_v1(bigint, int) to service_role;
grant execute on function public.t2_tajriba_global_hissa_v1() to service_role;
grant execute on function public.t2_tajriba_kompaniya_oqish_v1(bigint) to service_role;

