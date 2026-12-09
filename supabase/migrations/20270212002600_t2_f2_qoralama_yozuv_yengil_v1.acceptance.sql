-- 20270212002600 acceptance: t2_f2_qoralama_yangila_v1 ESKI (delete+insert) vs YANGI (faqat o'zgargan qatorlar) - natija bir xil.
-- Migratsiya qo'llangandan KEYIN. BITTA tranzaksiya, oxirida ROLLBACK (hech narsa qolmaydi). Kompaniya 123, eng kichik 2 ta qoralama F-2 (butun bazada yuguriq YO'Q).
-- Har stsenariy: holatdan boshlab ESKI ni, so'ng YANGI ni ichki tranzaksiyada ishlatadi (har biri qaytariladi) va natija xeshlarini solishtiradi:
--   S1 no-op (yuk = saqlangan qatorlar), S2 o'zgarish (1-qator hajmi +1, oxirgi qator olib tashlanadi, bitta yangi qator qo'shiladi).
-- Xesh: akt qatorlarining barcha tarkibi (id/yaratildi/yangilandi/versiya dan tashqari; numeric trim_scale), t2_akt (jami, versiya, manba, izoh, revision), funksiya javobi.
-- Xesh qatorlar tarkibini (qator_id, takror raqami) bo'yicha VA o'quvchilar ko'radigan id tartibini (order by id) solishtiradi; payload tartibi id tartibiga mos kelmasa yangi funksiya to'liq qayta yozadi.
begin;
set local statement_timeout = '120s';

-- Eski ta'rif (20270212001600) - faqat shu tranzaksiyada, nomi boshqa.
CREATE OR REPLACE FUNCTION public._acc_qoralama_eski_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_kutilgan_versiya integer, p_qatorlar jsonb, p_operation_id uuid, p_manba text DEFAULT 'frontend_v2'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_akt public.t2_akt%rowtype; v_prev jsonb; v_request text; v_rev bigint; v_eski jsonb; v_natija jsonb;
  v_soni int; v_narxsiz int; v_buzilish jsonb; v_ogoh int; v_xato jsonb; v_otish jsonb; v_raddan boolean := false;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.prepare');
  perform pg_advisory_xact_lock(hashtextextended('t2_f2_qoralama:op:' || p_operation_id, 0));
  v_request := md5(jsonb_build_array(p_actor_id, p_kompaniya_id, p_akt_id, p_kutilgan_versiya, p_qatorlar, 'f2_qoralama_yangila')::text);
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev->>'_request' is distinct from v_request then return jsonb_build_object('ok', false, 'code', 'OPERATION_SCOPE_MISMATCH'); end if;
    return (v_prev - '_request' - 'eski_qatorlar') || jsonb_build_object('takror', true);
  end if;

  select * into v_akt from public.t2_akt where id = p_akt_id for update;
  if not found or v_akt.kompaniya_id is distinct from p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  if v_akt.tur <> 'f2' then return jsonb_build_object('ok', false, 'code', 'AKT_TUR_NOTOGRI'); end if;
  -- 20261203001500 (C-M4): rad etilgan (rejected) F2 ham tuzatiladi — pastda avval 'rejected → draft' o'tishi.
  if v_akt.holat is distinct from 'qoralama' or coalesce(v_akt.lifecycle_status, 'draft') not in ('draft', 'rejected') then
    return jsonb_build_object('ok', false, 'code', 'AKT_QORALAMA_EMAS',
      'xabar', 'Faqat qoralama yoki rad etilgan F2 yangilanadi. Tasdiqlangan yoki yuborilgan akt tuzatish tartibida o''zgaradi.');
  end if;
  if p_kutilgan_versiya is null then return jsonb_build_object('ok', false, 'code', 'VERSION_REQUIRED'); end if;
  if v_akt.versiya is distinct from p_kutilgan_versiya then
    return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'version', v_akt.versiya);
  end if;

  -- t2_akt_yarat_v2 bilan bir xil qator tekshiruvlari.
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 then
    return jsonb_build_object('ok', false, 'code', 'F2_LINES_REQUIRED');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where nullif(x->>'qator_id', '') is null) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_ID_REQUIRED');
  end if;
  -- 20261203000100 + 20261203001500: oddiy qator — qator_id ga bitta; storno — manba qatoriga bitta.
  if public._t2_f2_takror_xato(p_qatorlar) then
    return jsonb_build_object('ok', false, 'code', 'DUPLICATE_F2_SOURCE_LINE');
  end if;
  -- bitta_f2_qoidasi_20270116: shu obyekt+oy da boshqa qoralama F-2 bilan bir xil qator -> ikki marta hisob.
  if public._t2_f2_qator_kesish_v1(v_akt.obyekt_id, v_akt.oy, p_qatorlar, p_akt_id) is not null then
    return jsonb_build_object('ok', false, 'code', 'F2_OY_QATOR_TAKROR',
      'xabar', 'Bu obyektda shu oy uchun boshqa F-2 qoralamada bir xil qatorlar bor. Obyekt x oy = bitta F-2: avval ortiqcha qoralamani bekor qiling yoki birlashtiring.',
      'kesish', public._t2_f2_qator_kesish_v1(v_akt.obyekt_id, v_akt.oy, p_qatorlar, p_akt_id));
  end if;
  -- 20261203000100: storno manbai faqat shu obyektning tasdiqlangan F2 si.
  if public._t2_f2_storno_manba_xato(p_qatorlar, v_akt.obyekt_id, p_kompaniya_id) is not null then
    return jsonb_build_object('ok', false, 'code', 'STORNO_SOURCE_NOT_APPROVED',
      'xabar', 'Storno faqat shu obyektning tasdiqlangan F2 sidan qilinadi.', 'qatorlar', public._t2_f2_storno_manba_xato(p_qatorlar, v_akt.obyekt_id, p_kompaniya_id));
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where nullif(x->>'certified_quantity', '') is null) then
    return jsonb_build_object('ok', false, 'code', 'CERTIFIED_QTY_INVALID');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x
             where coalesce((x->>'price_intentionally_absent')::boolean, false) is not true
               and (nullif(x->>'certified_unit_price', '') is null or nullif(x->>'certified_amount', '') is null)) then
    return jsonb_build_object('ok', false, 'code', 'MISSING_CERTIFIED_PRICE');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x left join public.t2_qator q
               on q.id = (x->>'qator_id')::bigint and q.obyekt_id = v_akt.obyekt_id where q.id is null) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_SCOPE_INVALID', 'xabar', 'Ba''zi qatorlar bu obyektga tegishli emas.');
  end if;
  -- 20261203001500 (B dizayn b): storno qatori — ishora teskari, |hajm| ≤ manba, narx = manba narxi.
  v_xato := public._t2_f2_storno_qator_xato(p_qatorlar, v_akt.obyekt_id);
  if v_xato is not null then
    return jsonb_build_object('ok', false, 'code', 'STORNO_LINE_INVALID',
      'xabar', 'Storno qatori manba F2 qatoriga mos emas (ishora teskari, hajm manbadan oshmasin, narx manba narxi).', 'qatorlar', v_xato);
  end if;
  -- 20261203001500 (C-M9): eski versiya qatoriga faqat storno; oddiy qator — kod bilan rad (trigger — oxirgi himoya).
  v_xato := public._t2_f2_almashtirilgan_oddiy(p_qatorlar);
  if v_xato is not null then
    return jsonb_build_object('ok', false, 'code', 'QATOR_ALMASHTIRILGAN',
      'xabar', 'Qator yangi smeta versiyasi bilan almashtirilgan — unga faqat storno yoziladi.', 'qatorlar', v_xato);
  end if;

  -- 20261203001500 (C-M4): rad etilgan F2 — avval rejected → draft (tarix, audit, versiya + 1), so'ng qatorlar almashtiriladi.
  if v_akt.lifecycle_status = 'rejected' then
    v_otish := public.t2_akt_lifecycle_transition_v1(p_kompaniya_id, p_akt_id, 'draft', p_actor_id, v_akt.versiya,
                 md5(p_operation_id::text || ':rejected_to_draft')::uuid, null);
    if coalesce((v_otish->>'ok')::boolean, false) is not true then return v_otish; end if;
    v_raddan := true;
    select * into v_akt from public.t2_akt where id = p_akt_id for update;
  end if;

  select coalesce(jsonb_agg(to_jsonb(aq) order by aq.id), '[]'::jsonb) into v_eski from public.t2_akt_qator aq where aq.akt_id = p_akt_id;
  delete from public.t2_akt_qator where akt_id = p_akt_id;

  select id into v_rev from public.t2_smeta_revision where obyekt_id = v_akt.obyekt_id order by seq desc limit 1;
  -- Bitta INSERT: certified_* / raw_snapshot / basis to'g'ridan (avval INSERT + UPDATE; natija aynan bir xil),
  -- t2_price_basis_resolve_v1 qatorga bir marta (B-m6). Versiya guard uchun storno ruxsati shu tranzaksiyada.
  perform set_config('t2.f2.storno_qatorlar', public._t2_f2_storno_ruxsat(p_qatorlar), true);
  insert into public.t2_akt_qator (akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, izoh, baseline_narx, baseline_summa,
                                   narx_manba, revision_id, certified_quantity, certified_unit_price, certified_amount,
                                   certified_source_hash, raw_snapshot, provenance_status, reference_basis_line_id, basis_approved_price_snapshot)
  select p_akt_id, q.id, v_akt.obyekt_id, v_akt.kompaniya_id, (e.x->>'certified_quantity')::numeric,
         case when f.nx then null else (e.x->>'certified_unit_price')::numeric end,
         nullif(btrim(coalesce(e.x->>'izoh', '')), ''), q.narx,
         case when q.narx is not null then (e.x->>'certified_quantity')::numeric * q.narx end,
         case when f.nx then 'smeta'
              when q.narx is not null and (e.x->>'certified_unit_price')::numeric <> q.narx then 'qol_nomalum' else 'smeta' end,
         v_rev,
         (e.x->>'certified_quantity')::numeric,
         case when f.nx then null else (e.x->>'certified_unit_price')::numeric end,
         case when f.nx then null else (e.x->>'certified_amount')::numeric end,
         nullif(e.x->>'certified_source_hash', ''),
         coalesce(e.x->'raw_snapshot', e.x),
         case when f.nx then 'price_intentionally_absent' else 'source_certified' end,
         (b.r->>'basis_line_id')::bigint,
         (b.r->>'approved_price')::numeric
    from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)
    cross join lateral (select coalesce((e.x->>'price_intentionally_absent')::boolean, false) as nx) f
    join public.t2_qator q on q.id = (e.x->>'qator_id')::bigint
    cross join lateral (select public.t2_price_basis_resolve_v1(q.id, current_date) as r) b
   order by e.n;
  perform set_config('t2.f2.storno_qatorlar', '', true);

  select count(*), count(*) filter (where summa is null) into v_soni, v_narxsiz from public.t2_akt_qator where akt_id = p_akt_id;
  select jsonb_agg(jsonb_build_object('qator_id', h.id, 'nom', h.nom, 'f2', h.f2_hajm, 'fakt', h.fakt_hajm)), count(*)
    into v_buzilish, v_ogoh
    from public.t2_akt_qator aq join public.t2_qator_holat h on h.id = aq.qator_id and h.obyekt_id = v_akt.obyekt_id
                                  and h.id = any (array(select z.qator_id from public.t2_akt_qator z where z.akt_id = p_akt_id))
   where aq.akt_id = p_akt_id and h.fakt_hajm is not null
     and (abs(h.f2_hajm) > abs(h.fakt_hajm) + 0.000001 or h.f2_hajm * h.fakt_hajm < 0);
  -- 20261203001500 (A6/C-M3): versiya + 1 — keyingi saqlash yangi versiyani kutadi (CAS).
  update public.t2_akt set hujjat_jami = (select sum(q.summa) from public.t2_akt_qator q where q.akt_id = p_akt_id),
         revision_id = coalesce(v_rev, revision_id), manba = coalesce(nullif(btrim(p_manba), ''), manba),
         izoh = left(trim(both ' | ' from coalesce(izoh, '') || ' | F2 import qayta saqlandi: ' || v_soni || ' qator'), 2000),
         versiya = versiya + 1, yangilandi = now()
   where id = p_akt_id;

  perform public.t2_audit_yoz(p_kompaniya_id, 'f2_qoralama_yangila', 'f2', v_akt.obyekt_id,
    format('akt=%s eski=%s yangi=%s', p_akt_id, jsonb_array_length(v_eski), v_soni), 'actor:' || p_actor_id, null);
  v_natija := jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'holat', 'qoralama', 'qator_soni', v_soni, 'narxsiz', v_narxsiz,
    'eski_qator_soni', jsonb_array_length(v_eski), 'ogohlantirish', v_buzilish, 'ogohlantirish_soni', coalesce(v_ogoh, 0),
    'versiya', (select versiya from public.t2_akt where id = p_akt_id), 'rad_etilgandan_qaytdi', v_raddan,
    'narxsiz_avto', public._t2_f2_narxsiz_avto_soni(p_akt_id), 'contract', 'CERTIFIED_F2_V2',
    'resurs_tushgan_soni', public._t2_f2_resurs_tushgan_soni_v1(p_akt_id),
    'resurs_tushgan', public._t2_f2_resurs_tushgan_v1(p_akt_id, 50));
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'f2_qoralama_yangila', v_natija || jsonb_build_object('_request', v_request, 'eski_qatorlar', v_eski));
  return v_natija;
end $function$
;

create function pg_temp.acc_xesh(p_akt bigint) returns text language sql as $f$
  select md5(
    coalesce((select string_agg(jsonb_build_array(z.qator_id, z.obyekt_id, z.kompaniya_id, trim_scale(z.hajm), trim_scale(z.narx), trim_scale(z.summa), z.izoh,
              trim_scale(z.baseline_narx), trim_scale(z.baseline_summa), trim_scale(z.actual_narx), z.narx_manba, z.narx_manba_id, z.narx_izoh, z.revision_id,
              trim_scale(z.variance_summa), trim_scale(z.certified_quantity), trim_scale(z.certified_unit_price), trim_scale(z.certified_amount),
              z.certified_source_hash, z.raw_snapshot, z.provenance_status, z.change_type, z.replaces_line_id, z.reference_basis_line_id,
              trim_scale(z.basis_approved_price_snapshot), z.manba_akt_qator_id)::text, E'\n' order by z.qator_id, z.rn)
        from (select aq.*, row_number() over (partition by aq.qator_id order by aq.id) rn from public.t2_akt_qator aq where aq.akt_id = p_akt) z), '')
    || '#' || coalesce((select string_agg(aq.qator_id::text, ',' order by aq.id) from public.t2_akt_qator aq where aq.akt_id = p_akt), '')
    || '#' || coalesce((select jsonb_build_array(trim_scale(a.hujjat_jami), a.versiya, a.manba, a.revision_id, a.izoh, a.holat, a.lifecycle_status)::text
                          from public.t2_akt a where a.id = p_akt), ''));
$f$;

do $$
declare
  v_komp constant bigint := 123;
  v_actor bigint; v_akts bigint[]; v_akt bigint; v_ver int; v_obj bigint; v_oy date; v_n int;
  v_p0 jsonb; v_p1 jsonb; v_q bigint; v_q_narx numeric;
  v_sc int; v_ver_nom text; v_p jsonb; v_res text[]; v_old text[]; v_new text[]; v_ok_s2 int := 0; c record;
begin
  select array_agg(x.id) into v_akts from (
    select a.id from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id
     where a.kompaniya_id = v_komp and a.tur = 'f2' and a.holat = 'qoralama' and coalesce(a.lifecycle_status, 'draft') = 'draft'
     group by a.id order by count(*), a.id limit 2) x;
  if coalesce(array_length(v_akts, 1), 0) < 1 then raise exception 'ACC: kompaniya 123 da qoralama F-2 yo''q'; end if;

  -- aktor: faol, a'zo/superadmin va f2.prepare ruxsati bor
  for c in select f.id from public.t2_foydalanuvchi f where f.holat = 'faol'
            and (public.t2_platforma_superadmin(f.id) or exists (select 1 from public.t2_azolik z where z.kompaniya_id = v_komp and z.foydalanuvchi_id = f.id and z.holat = 'faol'))
            order by public.t2_platforma_superadmin(f.id) desc, f.id limit 20 loop
    begin
      perform public.t2_actor_kompaniya_azo_tekshir(v_komp, c.id);
      perform public.t2_require_permission_v2(v_komp, c.id, 'f2.prepare');
      v_actor := c.id; exit;
    exception when others then null; end;
  end loop;
  if v_actor is null then raise exception 'ACC: f2.prepare ruxsatli aktor topilmadi'; end if;

  foreach v_akt in array v_akts loop
    select versiya, obyekt_id, oy into v_ver, v_obj, v_oy from public.t2_akt where id = v_akt;
    select count(*) into v_n from public.t2_akt_qator where akt_id = v_akt;

    -- S1 yuki: saqlangan qatorlardan (no-op)
    select jsonb_agg(jsonb_build_object('qator_id', aq.qator_id, 'certified_quantity', aq.certified_quantity, 'certified_unit_price', aq.certified_unit_price,
             'certified_amount', aq.certified_amount, 'certified_source_hash', aq.certified_source_hash, 'raw_snapshot', aq.raw_snapshot, 'izoh', aq.izoh,
             'price_intentionally_absent', aq.provenance_status = 'price_intentionally_absent') order by aq.id) into v_p0
      from public.t2_akt_qator aq where aq.akt_id = v_akt;
    -- S2 yuki: 1-qator hajmi +1 (summa qayta), oxirgi olib tashlanadi, bitta yangi qator qo'shiladi
    v_p1 := v_p0;
    if v_n > 1 then v_p1 := v_p1 - (jsonb_array_length(v_p1) - 1); end if;
    v_p1 := jsonb_set(v_p1, '{0,certified_quantity}', to_jsonb((v_p1->0->>'certified_quantity')::numeric + 1));
    if (v_p1->0->>'certified_amount') is not null and (v_p1->0->>'certified_unit_price') is not null then
      v_p1 := jsonb_set(v_p1, '{0,certified_amount}', to_jsonb(((v_p1->0->>'certified_quantity')::numeric) * (v_p1->0->>'certified_unit_price')::numeric));
    end if;
    select q.id, q.narx into v_q, v_q_narx from public.t2_qator q
     where q.obyekt_id = v_obj and q.versiya_holat = 'faol' and q.tur <> 'bl'
       and not exists (select 1 from public.t2_akt_qator z join public.t2_akt za on za.id = z.akt_id where z.qator_id = q.id and za.holat = 'qoralama' and za.tur = 'f2')
       and not exists (select 1 from public.t2_qator r where r.replaces_line_id = q.id)
     order by q.id limit 1;
    if v_q is not null then
      v_p1 := v_p1 || jsonb_build_array(jsonb_build_object('qator_id', v_q, 'certified_quantity', 1,
                'certified_unit_price', v_q_narx, 'certified_amount', v_q_narx, 'price_intentionally_absent', v_q_narx is null));
    end if;

    for v_sc in 1..2 loop
      v_p := case v_sc when 1 then v_p0 else v_p1 end;
      -- ESKI
      begin
        declare v_t jsonb; v_j0 bigint; v_w0 pg_lsn := pg_current_wal_lsn();
        begin
          select count(*) into v_j0 from public.t2_obyekt_jurnal where obyekt_id = v_obj;
          v_t := public._acc_qoralama_eski_v1(v_actor, v_komp, v_akt, v_ver, v_p, gen_random_uuid(), 'frontend_v2');
          raise exception 'ACC_NATIJA' using detail = concat_ws('|', coalesce(v_t->>'ok', 'null'), coalesce(v_t->>'code', ''), md5(v_t::text),
              pg_temp.acc_xesh(v_akt), (select count(*) - v_j0 from public.t2_obyekt_jurnal where obyekt_id = v_obj)::text,
              (pg_current_wal_lsn() - v_w0)::text);
        end;
      exception when others then
        if sqlerrm <> 'ACC_NATIJA' then raise; end if;
        get stacked diagnostics v_ver_nom = pg_exception_detail; v_old := string_to_array(v_ver_nom, '|');
      end;
      -- YANGI
      begin
        declare v_t jsonb; v_j0 bigint; v_w0 pg_lsn := pg_current_wal_lsn();
        begin
          select count(*) into v_j0 from public.t2_obyekt_jurnal where obyekt_id = v_obj;
          v_t := public.t2_f2_qoralama_yangila_v1(v_actor, v_komp, v_akt, v_ver, v_p, gen_random_uuid(), 'frontend_v2');
          raise exception 'ACC_NATIJA' using detail = concat_ws('|', coalesce(v_t->>'ok', 'null'), coalesce(v_t->>'code', ''), md5(v_t::text),
              pg_temp.acc_xesh(v_akt), (select count(*) - v_j0 from public.t2_obyekt_jurnal where obyekt_id = v_obj)::text,
              (pg_current_wal_lsn() - v_w0)::text);
        end;
      exception when others then
        if sqlerrm <> 'ACC_NATIJA' then raise; end if;
        get stacked diagnostics v_ver_nom = pg_exception_detail; v_new := string_to_array(v_ver_nom, '|');
      end;

      raise notice 'akt % (% qator) S%: ok eski/yangi=%/% | jurnal qatori eski=% yangi=% | WAL bayt eski=% yangi=%',
        v_akt, v_n, v_sc, v_old[1], v_new[1], v_old[5], v_new[5], v_old[6], v_new[6];
      if v_old[1] is distinct from v_new[1] or v_old[2] is distinct from v_new[2] then
        raise exception 'ACC: ok/code farq akt % S%: % / %', v_akt, v_sc, v_old[1] || v_old[2], v_new[1] || v_new[2];
      end if;
      if v_old[3] is distinct from v_new[3] then raise exception 'ACC: funksiya javobi farq (akt % S%)', v_akt, v_sc; end if;
      if v_old[4] is distinct from v_new[4] then raise exception 'ACC: qatorlar/akt holati farq (akt % S%)', v_akt, v_sc; end if;
      if v_sc = 2 and v_old[1] = 'true' then v_ok_s2 := v_ok_s2 + 1; end if;
      -- no-op da yangi yo'l t2_akt_qator ga yozmasligi kerak (jurnalga qator tushmaydi); o'zgarishda eskidan ko'p emas
      if v_sc = 1 and v_old[1] = 'true' and coalesce(v_new[5], '0')::int >= coalesce(v_old[5], '0')::int and coalesce(v_old[5], '0')::int > 1 then
        raise exception 'ACC: no-op da yozuv kamaymadi (akt %): jurnal eski=% yangi=%', v_akt, v_old[5], v_new[5];
      end if;
      if coalesce(v_new[5], '0')::int > coalesce(v_old[5], '0')::int then
        raise exception 'ACC: yangi yo''l ko''proq yozdi (akt % S%)', v_akt, v_sc;
      end if;
    end loop;
  end loop;
  if v_ok_s2 < 1 then raise exception 'ACC: o''zgarish stsenariysi hech bir aktda ok=true bermadi (isbot yetarli emas)'; end if;
  raise notice 'ACC OK: % akt, eski == yangi (javob, qatorlar, akt holati)', array_length(v_akts, 1);
end $$;

rollback;