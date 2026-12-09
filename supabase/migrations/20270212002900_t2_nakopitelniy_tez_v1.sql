-- 20270212002900 - NAKOPITELNIY tezlashtirish (FAQAT tezlik; arifmetika, yaxlitlash, chiqish JSON o'zgarmaydi; egasi tasdiqlagan).
-- Muammo: obyekt 153 (26k qator) ~35 s. Sabab: _t2_qator_holat_v2 ikki marta chaqirilardi (qator ro'yxati + jami), t2_almashtirilgan_hajm ikki marta (qator + jami),
-- har qatorga lateral agregat (t2_akt_qator), keng t2_qator qatorlari ichki order by + offset-to'siq bilan saralanardi, ustama/pul_bilan ifodalari 3-5 marta hisoblanardi.
-- Yechim: holat va almashtirilgan_hajm bir marta (massivga), akt agregati bitta pre-agregat CTE, ichki sort olib tashlandi (id to'plami bilan oyna), takror ifodalar bitta lateral'da.
-- Imzo / SECURITY DEFINER / STABLE / grant o'zgarmaydi. Qabul: .acceptance.sql (151 va 153, eski tana bilan to'liq jsonb tengligi). Rollback: .rollback.sql. Migratsiyani EGASI qo'llaydi.
begin;

do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('tez_v1' in d) > 0 then return; end if;  -- allaqachon qo'llangan
  -- drift himoyasi: tezlashtirish aynan shu bosqichdagi ta'rifga (nakop_null_v1 + hisob_yadro_v2 + pul_bilan_yopiladi_v2) quriladi
  if position('nakop_null_v1' in d) = 0 or position('hisob_yadro_v2' in d) = 0 or position('pul_bilan_yopiladi_v2' in d) = 0
     or position('_t2_qator_holat_v2(array[p_obyekt_id])' in d) = 0 then
    raise exception 'NAKOP_TEZ: t2_nakopitelniy_v2 ta''rifi kutilgan holatda emas (drift) - qo''lda ko''rib chiqing';
  end if;
  execute $body$
CREATE OR REPLACE FUNCTION public.t2_nakopitelniy_v2(p_obyekt_id bigint, p_actor_id bigint, p_davr date DEFAULT NULL::date, p_limit integer DEFAULT 500, p_faqat_faol boolean DEFAULT true, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_komp bigint; v_rol text; v_davr date; v_obnom text; v_loyiha bigint;
  v_lim integer := least(greatest(coalesce(p_limit,500),1),5000);
  v_off integer := greatest(coalesce(p_offset,0),0);
  v_faol boolean := coalesce(p_faqat_faol,true);
  v_qatorlar jsonb; v_jami jsonb := null; v_davrlar jsonb; v_qcount integer;
  v_pending numeric := 0; v_olindi integer; v_keyingi boolean;
  v_nak jsonb := null;
  v_asl jsonb := null; v_joriy jsonb := null;
  v_hq bigint[]; v_hh numeric[]; v_hs numeric[]; v_fakt_jami numeric := 0;
  v_aq bigint[]; v_av numeric[]; v_alm_jami numeric := 0;
begin
  /* tez_v1 */
  select kompaniya_id, nom, loyiha_id into v_komp, v_obnom, v_loyiha from public.t2_obyekt where id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok',false,'code','OBYEKT_NOT_FOUND'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);  -- raises 42501

  v_davr := date_trunc('month', coalesce(
              p_davr,
              (select max(a.oy) from public.t2_akt a where a.obyekt_id = p_obyekt_id and a.tur='f2' and a.holat='tasdiqlangan'),
              (select max(a.oy) from public.t2_akt a where a.obyekt_id = p_obyekt_id and a.tur='f2'),
              now()::date))::date;

  -- tez_v1: og'ir qismlar bir marta hisoblanadi (oldin: _t2_qator_holat_v2 ikki marta, almashtirilgan_hajm ikki marta, akt agregati har qatorga lateral).
  select array_agg(h.qator_id), array_agg(h.fakt_hajm), array_agg(h.fakt_summa),
         coalesce(sum(h.fakt_summa) filter (where not exists (select 1 from public.t2_qator c where c.ota_id = h.qator_id)), 0)
    into v_hq, v_hh, v_hs, v_fakt_jami
    from public._t2_qator_holat_v2(array[p_obyekt_id]) h;

  select array_agg(z.id), array_agg(z.v),
         coalesce(sum(case when z.tur in ('rs','mat','ob') and z.versiya_holat = 'faol'
                           then public.t2_almashtirilgan_summa_hisob(z.v, z.hajm, z.narx, z.summa) end), 0)
    into v_aq, v_av, v_alm_jami
    from (select q.id, q.tur, q.versiya_holat, q.hajm, q.narx, q.summa, public.t2_almashtirilgan_hajm(q.id) as v
            from public.t2_qator q
           where q.obyekt_id = p_obyekt_id
             and (q.id in (select r.replaces_line_id from public.t2_qator r where r.replaces_line_id is not null)
                  or q.ota_id in (select r.replaces_line_id from public.t2_qator r where r.replaces_line_id is not null))) z;

  with pa as (
    select aq.qator_id,
        sum(aq.hajm)  filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy <  v_davr) as oldingi_hajm,
        sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy <  v_davr) as oldingi_summa,
        count(*) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy <  v_davr
                           and q.tur not in ('rz','bl') and coalesce(q.nom,'') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ' and coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0) as oldingi_nom,
        sum(aq.baseline_summa) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy < v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as oldingi_baseline, sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy < v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as oldingi_vr,
        sum(aq.hajm)  filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr) as joriy_hajm,
        sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr) as joriy_summa,
        count(*) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr
                           and q.tur not in ('rz','bl') and coalesce(q.nom,'') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ' and coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0) as joriy_nom,
        sum(aq.baseline_summa) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as joriy_baseline, sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as joriy_vr,
        sum(aq.summa) filter (where a.tur='f2' and a.holat='qoralama' and a.oy = v_davr) as joriy_qoralama_summa,
        case when count(*) filter (where a.tur='f2' and a.holat='tasdiqlangan' and aq.actual_narx is null) > 0
             then null
             else sum(aq.hajm * aq.actual_narx) filter (where a.tur='f2' and a.holat='tasdiqlangan')
        end as jami_actual_summa
    from public.t2_qator q
    join public.t2_akt_qator aq on aq.qator_id = q.id
    join public.t2_akt a on a.id = aq.akt_id and a.holat <> 'bekor'
    where q.obyekt_id = p_obyekt_id
    group by aq.qator_id
  )
  select
    coalesce(jsonb_agg(d.r order by d.tartib, d.id), '[]'::jsonb), count(*)
  into v_qatorlar, v_olindi
  from (
    select q.tartib, q.id, jsonb_build_object(
      'qator_id', q.id, 'tartib', q.tartib, 'kod', q.kod, 'nom', q.nom, 'birlik', q.birlik,
      'tur', q.tur, 'kat', q.kat, 'versiya_holat', q.versiya_holat, 'qoshimcha', q.qoshimcha, 'zamena', q.zamena,
      'smeta_hajm', coalesce(zr.v, q.hajm), 'asl_smeta_hajm', q.hajm, 'smeta_narx', q.narx, 'smeta_summa', q.summa,
      /* hisob_yadro_v2 */ 'fakt_hajm', coalesce(fh.fakt_hajm,0), 'fakt_summa', coalesce(fh.fakt_summa,0),
      'oldingi_hajm',  coalesce(p.oldingi_hajm,0),
      'oldingi_summa', coalesce(p.oldingi_summa,0),
      'joriy_hajm',    coalesce(p.joriy_hajm,0),
      'joriy_summa',   coalesce(p.joriy_summa,0),
      'joriy_qoralama_summa', coalesce(p.joriy_qoralama_summa,0),
      'jami_hajm',  coalesce(p.oldingi_hajm,0) + coalesce(p.joriy_hajm,0),
      'jami_summa', coalesce(p.oldingi_summa,0) + coalesce(p.joriy_summa,0),
      'f2_summa_nomalum', coalesce(p.oldingi_nom,0) + coalesce(p.joriy_nom,0),
      'f2_mumkin_hajm', coalesce(fh.fakt_hajm,0) - (coalesce(p.oldingi_hajm,0) + coalesce(p.joriy_hajm,0)),
      'almashtirilgan_hajm', coalesce(al.v,0),
      'qoldiq_hajm',  case when q.versiya_holat = 'almashtirilgan' then coalesce(p.oldingi_hajm,0) + coalesce(p.joriy_hajm,0) + coalesce(al.v,0) else coalesce(zr.v, q.hajm, 0) end - (coalesce(p.oldingi_hajm,0) + coalesce(p.joriy_hajm,0)) - coalesce(al.v,0),
      'almashtirilgan_summa', c.als,
      'qoldiq_summa', case when zr.v is not null and q.change_type is distinct from 'REPLACEMENT' and q.versiya_holat is distinct from 'almashtirilgan'
        then case when q.hajm <> 0 and q.summa is not null then q.summa / q.hajm * (zr.v - (coalesce(p.oldingi_hajm,0) + coalesce(p.joriy_hajm,0)) - coalesce(al.v,0)) end
        else case when q.versiya_holat = 'almashtirilgan' then coalesce(p.oldingi_summa,0) + coalesce(p.joriy_summa,0) + coalesce(c.als,0) else /* nakop_null_v1 */ (case when zr.v is not null and q.hajm <> 0 and q.summa is not null then q.summa * zr.v / q.hajm else q.summa end) end - (coalesce(p.oldingi_summa,0) + coalesce(p.joriy_summa,0)) - coalesce(c.als,0) end,
      /* pul_bilan_yopiladi_v2 */ 'pul_bilan', c.pb,
      'jami_baseline_summa', case when c.pb then null else coalesce(p.oldingi_baseline,0) + coalesce(p.joriy_baseline,0) end,
      'jami_actual_summa',   case when c.pb then null else p.jami_actual_summa end,
      'narx_variance_summa', case when c.pb or (p.oldingi_baseline is null and p.joriy_baseline is null) then null else (coalesce(p.oldingi_vr,0) + coalesce(p.joriy_vr,0)) - (coalesce(p.oldingi_baseline,0) + coalesce(p.joriy_baseline,0)) end,
      'bajarilish_foiz', case when c.pb
        then case when coalesce(q.summa, 0) <> 0 then round((coalesce(p.oldingi_summa,0) + coalesce(p.joriy_summa,0)) / q.summa * 100, 1) end
        when coalesce(zr.v, q.hajm, 0) <> 0 then round((coalesce(p.oldingi_hajm,0) + coalesce(p.joriy_hajm,0)) / coalesce(zr.v, q.hajm) * 100, 1) end
    ) as r
    from public.t2_qator q
    left join pa p on p.qator_id = q.id
    left join unnest(v_hq, v_hh, v_hs) as fh(qator_id, fakt_hajm, fakt_summa) on fh.qator_id = q.id
    left join unnest(v_aq, v_av) as al(id, v) on al.id = q.id
    left join lateral (select case when (q.change_type = 'REPLACEMENT' and q.replaces_line_id is not null and q.almashtirish_hajm is null)
        or (q.tur in ('rs','mat','ob') and q.ota_id is not null and exists (select 1 from public.t2_qator zp where zp.id = q.ota_id and zp.change_type = 'REPLACEMENT' and zp.replaces_line_id is not null and zp.almashtirish_hajm is null))
        then public.t2_zamena_reja_hajm(q.id) end as v) zr on true
    cross join lateral (select public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx) as pb, public.t2_almashtirilgan_summa_hisob(coalesce(al.v,0), q.hajm, q.narx, q.summa) as als) c
    where q.obyekt_id = p_obyekt_id
      and (v_faol or q.id in (select w.id from public.t2_qator w where w.obyekt_id = p_obyekt_id order by w.tartib, w.id offset v_off limit v_lim + 1))
      and ((not v_faol and (q.versiya_holat = 'faol' or coalesce(p.oldingi_hajm,0) <> 0 or coalesce(p.joriy_hajm,0) <> 0 or coalesce(fh.fakt_hajm,0) <> 0 or coalesce(p.joriy_qoralama_summa,0) <> 0)) or coalesce(al.v,0) <> 0 or coalesce(p.oldingi_hajm,0) <> 0 or coalesce(p.joriy_hajm,0) <> 0
           or coalesce(p.joriy_qoralama_summa,0) <> 0 or coalesce(fh.fakt_hajm,0) <> 0 or q.qoshimcha or q.zamena)
    order by q.tartib, q.id
    offset case when v_faol then v_off else 0 end
    limit v_lim + 1
  ) d;

  v_keyingi := v_olindi > v_lim;
  if v_keyingi then
    v_qatorlar := v_qatorlar - (jsonb_array_length(v_qatorlar) - 1);
  end if;

  select count(*) into v_qcount from public.t2_qator where obyekt_id = p_obyekt_id and versiya_holat = 'faol'; -- versiya_faollashtir_v1

  if v_off = 0 then
    if to_regclass('public.t2_smeta_ozgarish') is not null then
      execute 'select coalesce(sum(delta_summa),0) from public.t2_smeta_ozgarish where obyekt_id=$1 and holat=''qoralama'''
        into v_pending using p_obyekt_id;
    end if;

    with pa as (
      select aq.qator_id,
          sum(aq.summa) filter (where a.tur='fakt') as fakt_summa,
          sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy <  v_davr) as oldingi_summa,
          count(*) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy <  v_davr
                             and q.tur not in ('rz','bl') and coalesce(q.nom,'') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ' and coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0) as oldingi_nom,
          sum(aq.baseline_summa) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy < v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as oldingi_baseline, sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy < v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as oldingi_vr,
          sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr) as joriy_summa,
          count(*) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr
                             and q.tur not in ('rz','bl') and coalesce(q.nom,'') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ' and coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0) as joriy_nom,
          sum(aq.baseline_summa) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as joriy_baseline, sum(coalesce(aq.certified_amount, aq.summa)) filter (where a.tur='f2' and a.holat='tasdiqlangan' and a.oy = v_davr and not public._t2_akt_qator_yaxlit_summami_v1(aq.narx, aq.hajm, aq.summa)) as joriy_vr,
          sum(aq.summa) filter (where a.tur='f2' and a.holat='qoralama' and a.oy = v_davr) as joriy_qoralama_summa
      from public.t2_qator q
      join public.t2_akt_qator aq on aq.qator_id = q.id
      join public.t2_akt a on a.id = aq.akt_id and a.holat <> 'bekor'
      where q.obyekt_id = p_obyekt_id
      group by aq.qator_id
    ), agg as (
      select
        coalesce(sum(q.summa) filter (where q.tur in ('rs','mat','ob') and q.versiya_holat = 'faol'),0) as smeta_summa,
        count(*) filter (where q.tur in ('rs','mat','ob') and q.summa is null and q.versiya_holat = 'faol') as smeta_summa_nomalum,
        v_fakt_jami as fakt_summa,
        coalesce(sum(x.oldingi_summa),0) as oldingi_summa,
        coalesce(sum(x.joriy_summa),0)   as joriy_summa,
        coalesce(sum(x.joriy_qoralama_summa),0) as joriy_qoralama_summa,
        coalesce(sum(x.oldingi_summa),0) + coalesce(sum(x.joriy_summa),0) as jami_summa,
        coalesce(sum(x.oldingi_nom),0) as oldingi_nom,
        coalesce(sum(x.joriy_nom),0)   as joriy_nom,
        coalesce(sum(x.oldingi_baseline) filter (where not public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx)),0) + coalesce(sum(x.joriy_baseline) filter (where not public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx)),0) as baseline_summa,
        coalesce(sum(x.oldingi_vr) filter (where not public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx)),0) + coalesce(sum(x.joriy_vr) filter (where not public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx)),0) as vr_summa,
        count(*) filter (where q.tur in ('rs','mat','ob') and q.versiya_holat = 'faol' and public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx)) as pul_bilan_soni,
        sum(q.summa) filter (where q.tur in ('rs','mat','ob') and q.versiya_holat = 'faol' and public.t2_pul_bilan_yopiladi_v1(q.birlik, q.narx)) as pul_bilan_summa
      from public.t2_qator q
      left join pa x on x.qator_id = q.id
      where q.obyekt_id = p_obyekt_id
    )
    select jsonb_build_object(
      'smeta_summa', smeta_summa,
      'smeta_summa_asos', 'barglar',
      'smeta_summa_nomalum', smeta_summa_nomalum,
      'fakt_summa', fakt_summa,
      'oldingi_summa', oldingi_summa,
      'joriy_tasdiqlangan_summa', joriy_summa,
      'joriy_qoralama_summa', joriy_qoralama_summa,
      'jami_tasdiqlangan_summa', jami_summa,
      'jami_tasdiqlangan_malum_summa', jami_summa,
      'f2_summa_nomalum', oldingi_nom + joriy_nom,
      'qoldiq_summa', smeta_summa - jami_summa - v_alm_jami,
      'f2_mumkin_summa', fakt_summa - jami_summa,
      'baseline_summa', baseline_summa,
      'narx_variance_summa', vr_summa - baseline_summa,
      'pul_bilan_soni', pul_bilan_soni,
      'pul_bilan_summa', pul_bilan_summa,
      'pending_ozgarish_delta', v_pending,
      'bajarilish_foiz', case when smeta_summa <> 0 then round(jami_summa / smeta_summa * 100, 1) end)
      into v_jami from agg;

    if to_regclass('public.t2_obyekt_nakrutka') is not null then
      execute $q$
        select jsonb_build_object(
          'pryamye', round(n.pryamye, 2),
          'itogo4', round(n.itogo4, 2),
          'nds', round(n.nds, 2),
          'nds_foiz', case when coalesce(n.itogo4,0) <> 0 then round(n.nds / n.itogo4 * 100, 2) end,
          'vsego', round(n.vsego, 2))
        from public.t2_obyekt_nakrutka n where n.obyekt_id = $1 limit 1 $q$
        into v_nak using p_obyekt_id;
    end if;
    v_jami := v_jami || jsonb_build_object('smeta_nakrutka', v_nak);

    -- Smeta jami juftligi (egasi 2026-11-13): ASL (qo'shimcha/zamena kirmaydi) va JORIY (ular bilan); hisoblab bo'lmasa NULL (noma'lum).
    begin
      select p.paket into v_asl from public._t2_summa_paket_kesh_v1(array[p_obyekt_id], 'smeta') p limit 1;
      select p.paket into v_joriy from public._t2_summa_paket_kesh_v1(array[p_obyekt_id], 'smeta_joriy') p limit 1;
    exception when others then
      v_asl := null; v_joriy := null;
    end;
    v_jami := v_jami || jsonb_build_object('smeta_asl', v_asl, 'smeta_joriy', v_joriy);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'oy', to_char(a.oy,'YYYY-MM'), 'akt_id', a.id, 'raqam', a.raqam,
           'holat', a.holat, 'hujjat_jami', a.hujjat_jami, 'davr_muhr', a.davr_muhr,
           'revision_id', a.revision_id,
           'joriy', a.oy = v_davr, 'oldingi', a.oy < v_davr,
           'certified', a.holat = 'tasdiqlangan') order by a.oy, a.id), '[]'::jsonb)
    into v_davrlar
  from public.t2_akt a where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat <> 'bekor';

  return jsonb_build_object(
    'ok', true, 'generated_at', now(),
    'obyekt', jsonb_build_object('id', p_obyekt_id, 'nom', v_obnom, 'kompaniya_id', v_komp, 'loyiha_id', v_loyiha),
    'davr', to_char(v_davr,'YYYY-MM'),
    'joriy_revision_id', (select id from public.t2_smeta_revision where obyekt_id=p_obyekt_id order by seq desc limit 1),
    'qatorlar', v_qatorlar,
    'qatorlar_jami', v_qcount,
    'qatorlar_korsatildi', jsonb_array_length(v_qatorlar),
    'offset', v_off,
    'limit', v_lim,
    'keyingi_offset', case when v_keyingi then v_off + v_lim end,
    'truncated', v_keyingi,
    'jami', v_jami,
    'davrlar', v_davrlar);
end $function$;
  $body$;
end $mig$;

commit;
