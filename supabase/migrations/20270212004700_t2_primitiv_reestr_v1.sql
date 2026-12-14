-- T2-PRIMITIV-REESTR-V1 (egasi 08.12, tartib 4: yetti primitiv — Shaxs, Tashkilot, Obyekt, Suhbat, Bitim, Karta, Hujjat; Fable §2.1).
-- QO'LLANMAYDI (egasi tasdiqlaydi). Jadval YO'Q: ma'lumot NUSXALANMAYDI (Free 500 MB; V3 §6.8) — primitiv = mavjud jadvallar ustidagi BITTA o'qish modeli.
--
--  1) VIEW t2_primitiv_v — har primitiv mavjud manbadan: shaxs <- t2_foydalanuvchi, tashkilot <- t2_kompaniya(turi='tashkilot'), obyekt <- t2_obyekt,
--     bitim <- t2_bitim (F7), karta <- t2_topshiriq + t2_tomon_murojaat + t2_tomon_taqdim, hujjat <- t2_document_registry.
--     SUHBAT bazada YO'Q (Durable Object workers/suhbat; xabarlar Postgres'ga yozilmaydi) — view'da qatori yo'q, hisobotda aniq yoziladi.
--     `sinov` belgisi (SINOV/test — sinovFiltr bilan bir xil so'z qoidasi) — SINOV kompaniya va uning yozuvlari backfillga KIRMAYDI.
--  2) t2_primitiv_hisob_v1(actor) — faqat superadmin: har primitiv bo'yicha jami / sinov / hisobga olingan.
--  3) t2_primitiv_backfill_v1(actor, dry_run=true, operation_id) — IDEMPOTENT, faqat superadmin, QURUQ HISOB SUKUT. Haqiqiy to'ldiriladigan yagona narsa:
--     SHAXS -> shaxsiy ish joyi yo'q faol foydalanuvchiga mavjud t2_kompaniya_shaxsiy_ta_minla_v1 (bonussiz; yangi jadval/qoida yo'q).
--     Qolgan primitivlar mavjud ma'lumotdan jonli o'qiladi (nusxa YO'Q), shuning uchun «to'ldirish» kerak emas: bitim — F7 backfill (t2_bitim_backfill_v1, bu yerda
--     TEGILMAYDI), obyekt pasporti bosqichi — hosila (qator yo'q = hosila), tomon aloqalari — handshake bilan o'zi paydo bo'ladi.
-- Hajm: yangi qator faqat shaxsiy ish joyi yo'q foydalanuvchiga (prodda 0 kutiladi). Faqat service_role. BEGIN/COMMIT yo'q.
set local statement_timeout = '120s';

create or replace view public.t2_primitiv_v with (security_invoker = true) as
  select 'shaxs'::text as primitiv, null::bigint as kompaniya_id, 't2_foydalanuvchi'::text as manba_jadval, f.id as manba_id,
         coalesce(nullif(btrim(f.ism), ''), f.login) as nom, f.holat,
         (public._t2_bitim_sinovmi_v1(f.ism) or public._t2_bitim_sinovmi_v1(f.login)
          or exists (select 1 from public.t2_kompaniya k where k.shaxsiy_egasi_id = f.id and public._t2_bitim_sinovmi_v1(k.nom))) as sinov
    from public.t2_foydalanuvchi f
  union all
  select 'tashkilot', k.id, 't2_kompaniya', k.id, k.nom, case when k.faol then 'faol' else 'nofaol' end, public._t2_bitim_sinovmi_v1(k.nom)
    from public.t2_kompaniya k where k.turi = 'tashkilot'
  union all
  select 'obyekt', o.kompaniya_id, 't2_obyekt', o.id, o.nom, o.holat,
         (public._t2_bitim_sinovmi_v1(o.nom) or exists (select 1 from public.t2_kompaniya k where k.id = o.kompaniya_id and public._t2_bitim_sinovmi_v1(k.nom)))
    from public.t2_obyekt o
  union all
  select 'bitim', b.egasi_kompaniya_id, 't2_bitim', b.id, public._t2_bitim_nom_v1(b.id), b.holat,
         (public._t2_bitim_sinovmi_v1(public._t2_bitim_nom_v1(b.id)) or exists (select 1 from public.t2_kompaniya k where k.id = b.egasi_kompaniya_id and public._t2_bitim_sinovmi_v1(k.nom)))
    from public.t2_bitim b
  union all
  select 'karta', x.kompaniya_id, x.manba_jadval, x.manba_id, x.nom, x.holat, (public._t2_bitim_sinovmi_v1(x.nom) or exists (select 1 from public.t2_kompaniya k where k.id = x.kompaniya_id and public._t2_bitim_sinovmi_v1(k.nom)))
    from (select t.kompaniya_id, 't2_topshiriq'::text as manba_jadval, t.id as manba_id, t.sarlavha as nom, t.holat from public.t2_topshiriq t
          union all select m.beruvchi_kompaniya_id, 't2_tomon_murojaat', m.id, m.sarlavha, m.holat from public.t2_tomon_murojaat m
          union all select q.taqdim_etuvchi_kompaniya_id, 't2_tomon_taqdim', q.id, q.resurs, q.holat from public.t2_tomon_taqdim q) x
  union all
  select 'hujjat', d.kompaniya_id, 't2_document_registry', d.id, d.original_filename, d.status,
         (public._t2_bitim_sinovmi_v1(d.original_filename) or exists (select 1 from public.t2_kompaniya k where k.id = d.kompaniya_id and public._t2_bitim_sinovmi_v1(k.nom)))
    from public.t2_document_registry d;
revoke all on public.t2_primitiv_v from public, anon, authenticated;
grant select on public.t2_primitiv_v to service_role;
comment on view public.t2_primitiv_v is 'Yetti primitivning BITTA o''qish modeli (nusxa YO''Q). Suhbat bazada yo''q (Durable Object). sinov=true qatorlar backfillga kirmaydi.';

create or replace function public.t2_primitiv_hisob_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v jsonb;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_REQUIRED', 'error', 'Faqat platforma superadmini.');
  end if;
  select coalesce(jsonb_object_agg(x.primitiv, jsonb_build_object('jami', x.jami, 'sinov', x.sinov, 'hisobga', x.jami - x.sinov)), '{}'::jsonb) into v
    from (select p.primitiv, count(v.primitiv)::int as jami, (count(v.primitiv) filter (where v.sinov))::int as sinov
            from (values ('shaxs'), ('tashkilot'), ('obyekt'), ('bitim'), ('karta'), ('hujjat')) p(primitiv)
            left join public.t2_primitiv_v v on v.primitiv = p.primitiv group by p.primitiv) x;
  return jsonb_build_object('ok', true, 'primitivlar', v || jsonb_build_object('suhbat', jsonb_build_object('manba', 'Durable Object (bazada yo''q)')));
end $f$;

create or replace function public.t2_primitiv_backfill_v1(p_actor_id bigint, p_dry_run boolean default true, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_idlar bigint[]; v_id bigint; v_yaratildi integer := 0; v_r jsonb; v_otkazildi integer; v_hisob jsonb;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_REQUIRED', 'error', 'Faqat platforma superadmini.');
  end if;
  if not coalesce(p_dry_run, true) and p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  -- SHAXS: faol, shaxsiy ish joyi YO'Q, sinov emas.
  select coalesce(array_agg(f.id order by f.id), '{}'::bigint[]) into v_idlar
    from public.t2_foydalanuvchi f
   where f.holat = 'faol' and not exists (select 1 from public.t2_kompaniya k where k.shaxsiy_egasi_id = f.id)
     and not (public._t2_bitim_sinovmi_v1(f.ism) or public._t2_bitim_sinovmi_v1(f.login));
  select count(*)::int into v_otkazildi
    from public.t2_foydalanuvchi f
   where f.holat = 'faol' and not exists (select 1 from public.t2_kompaniya k where k.shaxsiy_egasi_id = f.id)
     and (public._t2_bitim_sinovmi_v1(f.ism) or public._t2_bitim_sinovmi_v1(f.login));
  if not coalesce(p_dry_run, true) then
    foreach v_id in array v_idlar loop
      v_r := public.t2_kompaniya_shaxsiy_ta_minla_v1(v_id, md5(p_operation_id::text || ':shaxsiy:' || v_id)::uuid, false);
      if coalesce((v_r ->> 'ok')::boolean, false) and coalesce((v_r ->> 'yangi')::boolean, false) then v_yaratildi := v_yaratildi + 1; end if;
    end loop;
  end if;
  select (public.t2_primitiv_hisob_v1(p_actor_id)) -> 'primitivlar' into v_hisob;
  return jsonb_build_object('ok', true, 'dry_run', coalesce(p_dry_run, true),
    'shaxs', jsonb_build_object('shaxsiy_joysiz', cardinality(v_idlar), 'yaratildi', v_yaratildi, 'sinov_otkazildi', v_otkazildi),
    'bitim', 'F7 backfill (t2_bitim_backfill_v1) alohida; bu yerda tegilmaydi',
    'primitivlar', v_hisob);
end $f$;

comment on function public.t2_primitiv_hisob_v1(bigint) is 'versiya: texnik. Superadmin: yetti primitiv bo''yicha jami/sinov/hisobga olingan (t2_primitiv_v).';
comment on function public.t2_primitiv_backfill_v1(bigint,boolean,uuid) is
  'versiya: texnik. Primitivlarni mavjud ma''lumotdan to''ldirish (idempotent; dry_run sukut; sinov chiqariladi): shaxsiy ish joyi yo''q foydalanuvchiga ta''minlash. Bitim — F7 backfill.';

do $$ declare f text; begin
  foreach f in array array['public.t2_primitiv_hisob_v1(bigint)', 'public.t2_primitiv_backfill_v1(bigint,boolean,uuid)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
