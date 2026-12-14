-- T2-BUXGALTERIYA-S4b: KOMPANIYA foyda/zarar (obyektlar bo'yicha + jami) + F-3/F-2 TENGLIK (akt-sverka) + KESH/FON (yo'l xaritasi S4/S5 oralig'i).
-- Egasi talabi: В«obyekt va kompaniya bo'yicha foyda/zarar real vaqtda, 1C dan kuchliВ»; og'ir hisob BIR MARTA hisoblanadi, manba o'zgarmaguncha keshdan o'qiladi (AGENTS В§7).
--
-- YANGI PUL FORMULASI YO'Q. Hamma summa mavjud tasdiqlangan manbadan:
--   * obyekt foydasi = t2_bux_obyekt_pnl_v1 (S4) natijasi AYNAN (qayta hisoblanmaydi); kompaniya jami = obyektlar yig'indisi (null e'tiborsiz, noma'lum soni alohida).
--   * tenglik: F-3 manbasi (t2_forma3.sotuv_summa) <-> daftar (9010 + 6410 'nds_sotuv', manba_tur='forma3'); F-2: t2_forma3.bajarilgan_f2_summa <-> jonli
--     tasdiqlangan aktlar yig'indisi coalesce(certified_amount, summa) (forma3_closeout dagi AYNAN shu ifoda). Faqat solishtirish: hech narsa yozilmaydi/tuzatilmaydi.
--
-- Yangi: 3 RPC (o'qish) + 1 keshli o'ram + fon ishchi + 3 oqim triggeri (t2_hisob_oqim: provodka, sozlama, sklad_harakat). Jadval YO'Q (t2_hisob_kesh/t2_hisob_navbat qayta ishlatiladi).
-- Kesh: tur='bux_pnl', kalit 'k=<kompaniya>|d=|g=|o=' ; versiya = _t2_hisob_versiya_v1 (F0 jurnali + oqim + obyekt satrlari) + shu funksiyalar xeshi.
-- Fon: pg_cron 't2_bux_pnl_fon' har 5 daqiqada (mavjud 'nakopitelniy' ishchisiga TEGILMAYDI: u faqat tur='nakopitelniy' ni oladi).
-- Prodga qo'llanmaydi (egasi ruxsati: trigger + cron).
begin;

-- ---------- 1) oqim triggerlari: daftar/sozlama/ombor o'zgarsa kesh versiyasi o'zgaradi ----------
do $$
declare r record; v_op text; v_ref text;
begin
  for r in select * from (values ('public.t2_bux_provodka'), ('public.t2_bux_sozlama'), ('public.t2_sklad_harakat')) v(tbl)
  loop
    if to_regclass(r.tbl) is null then raise exception 'bux pnl oqim: jadval yo''q %', r.tbl; end if;
    foreach v_op in array array['INSERT','UPDATE','DELETE'] loop
      v_ref := case v_op when 'INSERT' then 'NEW TABLE AS new_t' when 'DELETE' then 'OLD TABLE AS old_t' else 'OLD TABLE AS old_t NEW TABLE AS new_t' end;
      execute format('drop trigger if exists %I on %s', 't2_hisob_oqim_' || lower(v_op), r.tbl);
      execute format('create trigger %I after %s on %s referencing %s for each statement execute function public._t2_hisob_oqim_komp_tr()',
                     't2_hisob_oqim_' || lower(v_op), v_op, r.tbl, v_ref);
    end loop;
  end loop;
end $$;

-- ---------- 2) kod xeshi (shu hisob funksiyalari o'zgarsa kesh eskiradi) ----------
create or replace function public._t2_bux_pnl_kod_v1() returns text
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select md5(coalesce((select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || md5(p.prosrc), ',' order by p.proname, pg_get_function_identity_arguments(p.oid))
                         from pg_proc p where p.pronamespace = 'public'::regnamespace
                          and p.proname = any (array['t2_bux_obyekt_pnl_v1', 't2_bux_mat_sverka_v1', 't2_bux_kompaniya_pnl_v1', 't2_bux_pnl_tenglik_v1', '_t2_bux_sh_obyekt'])), ''))
$$;

-- ---------- 3) KOMPANIYA foyda/zarar (obyektlar bo'yicha + jami) ----------
-- Har obyekt: t2_bux_obyekt_pnl_v1 (S4) AYNAN. Jami: noma'lum (null) obyektlar jamiga kirmaydi, soni alohida (nomalum_obyekt) - jim 0 yo'q.
create or replace function public.t2_bux_kompaniya_pnl_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null, p_obyekt_ids bigint[] default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_ids bigint[]; v_o bigint; r jsonb; v_q jsonb := '[]'::jsonb; v_cheklangan boolean := false; v_n integer;
  v_dan date := coalesce(p_dan, date '1900-01-01'); v_gacha date := coalesce(p_gacha, date '9999-12-31'); v_os jsonb := null; v_jami jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_dan is not null and p_gacha is not null and p_dan > p_gacha then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  select coalesce(array_agg(x.id order by x.id), '{}'::bigint[]) into v_ids from (
    select o.id from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and (p_obyekt_ids is null or o.id = any (p_obyekt_ids)) order by o.id limit 201) x;
  if cardinality(v_ids) > 200 then v_cheklangan := true; v_ids := v_ids[1:200]; end if;

  foreach v_o in array v_ids loop
    r := public.t2_bux_obyekt_pnl_v1(p_kompaniya_id, p_actor_id, v_o, p_dan, p_gacha, null, 1);
    if r ->> 'ok' is distinct from 'true' then continue; end if;
    v_q := v_q || jsonb_build_array(jsonb_build_object(
      'obyekt_id', v_o, 'nom', r -> 'obyekt_nom', 'daromad', r #> '{daromad,summa}', 'qqs', r #> '{daromad,qqs}',
      'boshqa_xarajat', r #> '{boshqa_xarajat,summa}', 'ustama', r #> '{ustama,summa}',
      'mat_a', r #> '{mat,a_summa}', 'mat_b', r #> '{mat,b_summa}', 'mat_holat', r #> '{mat,holat}',
      'foyda_A', r -> 'foyda_A', 'foyda_B', r -> 'foyda_B', 'sabab_A', r -> 'sabab_A', 'sabab_B', r -> 'sabab_B',
      'ustamali_A', r #> '{ustamali,foyda_A}', 'ustamali_B', r #> '{ustamali,foyda_B}', 'ustamali_sabab', r #> '{ustamali,sabablar}'));
  end loop;

  -- jami: faqat ma'lum qiymatlar yig'iladi; noma'lum obyekt soni alohida
  select jsonb_build_object(
    'obyekt_soni', count(*),
    'daromad', sum((x ->> 'daromad')::numeric), 'daromad_nomalum', count(*) - count(x ->> 'daromad'),
    'qqs', sum((x ->> 'qqs')::numeric),
    'boshqa_xarajat', sum((x ->> 'boshqa_xarajat')::numeric), 'ustama', sum((x ->> 'ustama')::numeric),
    'mat_a', sum((x ->> 'mat_a')::numeric), 'mat_b', sum((x ->> 'mat_b')::numeric),
    'foyda_A', sum((x ->> 'foyda_A')::numeric), 'foyda_A_nomalum', count(*) - count(x ->> 'foyda_A'),
    'foyda_B', sum((x ->> 'foyda_B')::numeric), 'foyda_B_nomalum', count(*) - count(x ->> 'foyda_B'),
    'ustamali_A', sum((x ->> 'ustamali_A')::numeric), 'ustamali_A_nomalum', count(*) - count(x ->> 'ustamali_A'),
    'ustamali_B', sum((x ->> 'ustamali_B')::numeric), 'ustamali_B_nomalum', count(*) - count(x ->> 'ustamali_B'))
    into v_jami from jsonb_array_elements(v_q) x;

  -- obyektsiz provodkalar: ma'lumot uchun (foyda jamiga KIRMAYDI); formulalar t2_bux_obyekt_pnl_v1 dagi bilan bir xil
  if p_obyekt_ids is null then
    select jsonb_build_object('qator_soni', count(*),
             'daromad', sum(case when pr.kt_kod = '9010' then pr.summa when pr.dt_kod = '9010' then -pr.summa end),
             'xarajat_2010', sum(case when pr.dt_kod = '2010' then pr.summa when pr.kt_kod = '2010' and pr.manba_tur <> 'tannarx' then -pr.summa end))
      into v_os from public.t2_bux_provodka pr
     where pr.kompaniya_id = p_kompaniya_id and pr.obyekt_id is null and pr.sana >= v_dan and pr.sana <= v_gacha
       and (pr.kt_kod = '9010' or pr.dt_kod = '9010' or pr.dt_kod = '2010' or pr.kt_kod = '2010');
    if (v_os ->> 'qator_soni')::integer = 0 then v_os := null; end if;
  end if;

  return jsonb_build_object('ok', true, 'rejim', 'kompaniya_pnl', 'kompaniya_id', p_kompaniya_id, 'dan', p_dan, 'gacha', p_gacha,
    'obyektlar', v_q, 'jami', v_jami, 'obyektsiz', v_os,
    'qamrov', jsonb_build_object('obyekt_soni', cardinality(v_ids), 'cheklangan', v_cheklangan));
end $$;

-- ---------- 4) F-3 / F-2 TENGLIK (akt-sverka): manba <-> daftar, tiyinigacha ----------
create or replace function public.t2_bux_pnl_tenglik_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null, p_obyekt_ids bigint[] default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_dan date := coalesce(p_dan, date '1900-01-01'); v_gacha date := coalesce(p_gacha, date '9999-12-31');
  v_rows jsonb; v_f3 jsonb; v_f2 jsonb; v_ob jsonb; v_yetim numeric; v_yetim_n integer;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_dan is not null and p_gacha is not null and p_dan > p_gacha then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.forma3_id), '[]'::jsonb) into v_rows from (
    with f as (
      select f.id, coalesce(f.obyekt_id, public._t2_bux_sh_obyekt(f.shartnoma_id)) as obyekt_id, f.sotuv_summa, f.bajarilgan_f2_summa
        from public.t2_forma3 f
       where f.kompaniya_id = p_kompaniya_id and f.holat in ('tayyor', 'imzolangan') and f.sotuv_summa is not null and f.sotuv_summa <> 0
         and coalesce(f.sotuv_sana, f.davr_oxiri) >= v_dan and coalesce(f.sotuv_sana, f.davr_oxiri) <= v_gacha
    ), ff as (select * from f where p_obyekt_ids is null or f.obyekt_id = any (p_obyekt_ids)),
    d as (
      select pr.manba_id as f3_id, count(*)::integer as n,
             sum(case when pr.qism = 'asosiy' then (case when pr.kt_kod = '9010' then pr.summa when pr.dt_kod = '9010' then -pr.summa else 0 end)
                      when pr.qism = 'nds_sotuv' then (case when pr.kt_kod = '6410' then pr.summa when pr.dt_kod = '6410' then -pr.summa else 0 end) else 0 end) as summa
        from public.t2_bux_provodka pr
       where pr.kompaniya_id = p_kompaniya_id and pr.manba_tur = 'forma3' and pr.manba_id in (select id from ff)
       group by pr.manba_id
    ), fa as (
      select x.forma3_id, sum(coalesce(aq.certified_amount, aq.summa)) as s,
             count(*) filter (where coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0)::integer as nom
        from public.t2_forma3_akt x
        join public.t2_akt ak on ak.id = x.akt_id and ak.tur = 'f2' and ak.holat = 'tasdiqlangan'
        join public.t2_akt_qator aq on aq.akt_id = ak.id
       where x.forma3_id in (select id from ff) group by x.forma3_id
    )
    select ff.id as forma3_id, ff.obyekt_id, ff.sotuv_summa as f3_manba, d.summa as f3_daftar, coalesce(d.n, 0) as daftar_qator,
           ff.bajarilgan_f2_summa as f2_saqlangan, case when coalesce(fa.nom, 0) > 0 then null else fa.s end as f2_jonli, coalesce(fa.nom, 0) as f2_nomalum
      from ff left join d on d.f3_id = ff.id left join fa on fa.forma3_id = ff.id) q;
  v_f3 := (select jsonb_build_object(
      'soni', count(*), 'manba', sum(t.f3_manba), 'daftar', coalesce(sum(t.f3_daftar), 0), 'farq', sum(t.f3_manba) - coalesce(sum(t.f3_daftar), 0),
      'mos', coalesce(bool_and(t.f3_manba = coalesce(t.f3_daftar, 0)), true),
      'sinxronlanmagan_soni', count(*) filter (where t.daftar_qator = 0),
      'farqli', coalesce((select jsonb_agg(jsonb_build_object('forma3_id', z.forma3_id, 'obyekt_id', z.obyekt_id, 'manba', z.f3_manba, 'daftar', z.f3_daftar,
                          'farq', z.f3_manba - coalesce(z.f3_daftar, 0), 'holat', case when z.daftar_qator = 0 then 'sinxronlanmagan' else 'farq' end) order by z.forma3_id)
                           from (select * from jsonb_to_recordset(v_rows) as q(forma3_id bigint, obyekt_id bigint, f3_manba numeric, f3_daftar numeric, daftar_qator integer, f2_saqlangan numeric, f2_jonli numeric, f2_nomalum integer) where q.f3_manba <> coalesce(q.f3_daftar, 0) order by q.forma3_id limit 50) z), '[]'::jsonb))
    from jsonb_to_recordset(v_rows) as t(forma3_id bigint, obyekt_id bigint, f3_manba numeric, f3_daftar numeric, daftar_qator integer, f2_saqlangan numeric, f2_jonli numeric, f2_nomalum integer));
  v_f2 := (select jsonb_build_object(
      'saqlangan', sum(t.f2_saqlangan), 'jonli', sum(t.f2_jonli), 'nomalum_soni', count(*) filter (where t.f2_nomalum > 0 or t.f2_saqlangan is null or t.f2_jonli is null),
      'farq', sum(t.f2_saqlangan) filter (where t.f2_jonli is not null) - sum(t.f2_jonli) filter (where t.f2_saqlangan is not null),
      'mos', coalesce(bool_and(t.f2_saqlangan = t.f2_jonli) filter (where t.f2_saqlangan is not null and t.f2_jonli is not null), true),
      'farqli', coalesce((select jsonb_agg(jsonb_build_object('forma3_id', z.forma3_id, 'obyekt_id', z.obyekt_id, 'saqlangan', z.f2_saqlangan, 'jonli', z.f2_jonli,
                          'farq', z.f2_saqlangan - z.f2_jonli) order by z.forma3_id)
                           from (select * from jsonb_to_recordset(v_rows) as q(forma3_id bigint, obyekt_id bigint, f3_manba numeric, f3_daftar numeric, daftar_qator integer, f2_saqlangan numeric, f2_jonli numeric, f2_nomalum integer) where q.f2_saqlangan is not null and q.f2_jonli is not null and q.f2_saqlangan <> q.f2_jonli order by q.forma3_id limit 50) z), '[]'::jsonb))
    from jsonb_to_recordset(v_rows) as t(forma3_id bigint, obyekt_id bigint, f3_manba numeric, f3_daftar numeric, daftar_qator integer, f2_saqlangan numeric, f2_jonli numeric, f2_nomalum integer));
  v_ob := (select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', g.obyekt_id, 'f3_soni', g.n, 'f3_manba', g.m, 'f3_daftar', g.d, 'f3_farq', g.m - g.d,
                     'f2_saqlangan', g.s, 'f2_jonli', g.j) order by g.obyekt_id), '[]'::jsonb)
             from (select t.obyekt_id, count(*) as n, sum(t.f3_manba) as m, coalesce(sum(t.f3_daftar), 0) as d, sum(t.f2_saqlangan) as s, sum(t.f2_jonli) as j
                     from jsonb_to_recordset(v_rows) as t(forma3_id bigint, obyekt_id bigint, f3_manba numeric, f3_daftar numeric, daftar_qator integer, f2_saqlangan numeric, f2_jonli numeric, f2_nomalum integer) group by t.obyekt_id) g);

  -- yetim: daftarda F-3 dan provodka bor, lekin F-3 endi faol emas/davrdan tashqari (bekor qilingan, sync kechikkan). Faqat davr cheklanmaganda ma'noli.
  if p_dan is null and p_gacha is null then
    select coalesce(sum(case when pr.qism = 'asosiy' then (case when pr.kt_kod = '9010' then pr.summa when pr.dt_kod = '9010' then -pr.summa else 0 end)
                              when pr.qism = 'nds_sotuv' then (case when pr.kt_kod = '6410' then pr.summa when pr.dt_kod = '6410' then -pr.summa else 0 end) else 0 end), 0), count(*)::integer
      into v_yetim, v_yetim_n
      from public.t2_bux_provodka pr
     where pr.kompaniya_id = p_kompaniya_id and pr.manba_tur = 'forma3' and (p_obyekt_ids is null or pr.obyekt_id = any (p_obyekt_ids))
       and not exists (select 1 from jsonb_to_recordset(v_rows) as t(forma3_id bigint) where t.forma3_id = pr.manba_id);
  end if;

  return jsonb_build_object('ok', true, 'rejim', 'tenglik', 'kompaniya_id', p_kompaniya_id, 'dan', p_dan, 'gacha', p_gacha,
    'f3', v_f3, 'f2', v_f2, 'obyektlar', v_ob, 'yetim_daftar', jsonb_build_object('summa', v_yetim, 'qator_soni', v_yetim_n),
    'mos', (v_f3 ->> 'mos')::boolean and (v_f2 ->> 'mos')::boolean and coalesce(v_yetim, 0) = 0);
end $$;

-- ---------- 5) hisob (kesh ichki): pnl + tenglik BIR marta ----------
create or replace function public._t2_bux_pnl_hisobla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date, p_gacha date, p_obyekt_ids bigint[])
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_p jsonb; v_t jsonb;
begin
  v_p := public.t2_bux_kompaniya_pnl_v1(p_kompaniya_id, p_actor_id, p_dan, p_gacha, p_obyekt_ids);
  if v_p ->> 'ok' is distinct from 'true' then return v_p; end if;
  v_t := public.t2_bux_pnl_tenglik_v1(p_kompaniya_id, p_actor_id, p_dan, p_gacha, p_obyekt_ids);
  if v_t ->> 'ok' is distinct from 'true' then return v_t; end if;
  return jsonb_build_object('ok', true, 'rejim', 'kesh_pnl', 'pnl', v_p, 'tenglik', v_t, 'hisoblangan_vaqt', now());
end $$;

create or replace function public._t2_bux_pnl_kalit_v1(p_komp bigint, p_dan date, p_gacha date, p_ids bigint[])
returns text language sql immutable as $$
  select format('k=%s|d=%s|g=%s|o=%s', p_komp, coalesce(p_dan::text, ''), coalesce(p_gacha::text, ''),
                coalesce((select string_agg(x::text, ',' order by x) from (select distinct unnest(p_ids) x) s), ''))
$$;

-- ---------- 6) KESHLI o'ram (stale-while-revalidate; ruxsat HAR DOIM keshdan oldin) ----------
create or replace function public.t2_kesh_bux_pnl_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null, p_obyekt_ids bigint[] default null)
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $function$
declare v_kalit text; v_ver text; v_r jsonb; v_t0 timestamptz; v_rejim text; v_ms integer; v_old record; v_args jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_obyekt_ids is not null and cardinality(p_obyekt_ids) > 200 then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KOP'); end if;
  v_kalit := public._t2_bux_pnl_kalit_v1(p_kompaniya_id, p_dan, p_gacha, p_obyekt_ids);
  v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, 0, '', null, public._t2_bux_pnl_kod_v1());
  v_r := public._t2_kesh_ol('bux_pnl', 0, v_kalit, v_ver);
  if v_r is not null then return v_r; end if;                              -- yangi: o'zgarishsiz JSON

  v_rejim := coalesce(nullif(current_setting('t2.kesh_rejim', true), ''), case when session_user = 'authenticator' then 'fon' else 'aniq' end);
  v_ms := public._t2_kesh_ms_v1('bux_pnl', 0, v_kalit);
  if v_rejim <> 'fon' or (v_ms is not null and v_ms < 3000) then
    v_t0 := clock_timestamp();
    v_r := public._t2_bux_pnl_hisobla_v1(p_kompaniya_id, p_actor_id, p_dan, p_gacha, p_obyekt_ids);
    if v_r ->> 'ok' = 'true' then
      perform public._t2_kesh_yoz('bux_pnl', p_kompaniya_id, 0, v_kalit, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
    end if;
    return v_r;
  end if;

  v_args := jsonb_build_object('dan', p_dan, 'gacha', p_gacha, 'obyekt_ids', to_jsonb(p_obyekt_ids));
  perform public._t2_hisob_navbatga_v1('bux_pnl', p_kompaniya_id, 0, v_kalit, p_actor_id, v_args);
  select k.natija, k.hisoblandi into v_old from public.t2_hisob_kesh k where k.tur = 'bux_pnl' and k.obyekt_id = 0 and k.kalit = v_kalit;
  if v_old.natija is not null and jsonb_typeof(v_old.natija) = 'object' then
    return v_old.natija || jsonb_build_object('eskirgan', true, 'hisoblangan_vaqt', v_old.hisoblandi);
  end if;
  return jsonb_build_object('ok', true, 'hisoblanmoqda', true, 'qayta_urinish_soniya', 30);
end $function$;

-- ---------- 7) fon ishchi (faqat tur='bux_pnl'; mavjud 'nakopitelniy' ishchisiga tegilmaydi) ----------
create or replace function public.t2_kesh_bux_pnl_fon_ishchi_v1(p_byudjet_ms integer default 60000, p_debounce interval default interval '10 minutes')
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $function$
declare
  v_t0 timestamptz := clock_timestamp(); v_n integer := 0; v_ish jsonb := '[]'::jsonb; c record; v_ver text; v_old text; v_r jsonb; v_t1 timestamptz; v_ms integer; v_a jsonb; v_ids bigint[];
begin
  if not pg_try_advisory_xact_lock(hashtextextended('t2_bux_pnl_fon_ishchi', 0)) then return jsonb_build_object('ok', true, 'otkazildi', 'band'); end if;
  perform set_config('statement_timeout', '120s', true);
  for c in
    select n.* from public.t2_hisob_navbat n
     where n.tur = 'bux_pnl' and (n.oxirgi_urinish is null or n.oxirgi_urinish < now() - p_debounce)
       and (n.so_ralgan is not null or n.oxirgi_ochilish > now() - interval '7 days')
     order by (n.so_ralgan is null), n.so_ralgan, n.oxirgi_ochilish desc limit 5
  loop
    exit when v_n >= 3 or extract(epoch from clock_timestamp() - v_t0) * 1000 > p_byudjet_ms;
    v_ver := public._t2_hisob_versiya_v1(c.kompaniya_id, 0, '', null, public._t2_bux_pnl_kod_v1());
    select k.versiya into v_old from public.t2_hisob_kesh k where k.tur = c.tur and k.obyekt_id = c.obyekt_id and k.kalit = c.kalit;
    if v_old is not distinct from v_ver then
      if c.so_ralgan is not null then update public.t2_hisob_navbat set so_ralgan = null where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit; end if;
      continue;
    end if;
    update public.t2_hisob_navbat set oxirgi_urinish = now() where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
    v_a := c.argumentlar; v_t1 := clock_timestamp(); v_n := v_n + 1;
    begin
      v_ids := case when jsonb_typeof(v_a -> 'obyekt_ids') = 'array' then array(select (e)::bigint from jsonb_array_elements_text(v_a -> 'obyekt_ids') e) end;
      v_r := public._t2_bux_pnl_hisobla_v1(c.kompaniya_id, c.actor_id, nullif(v_a ->> 'dan', '')::date, nullif(v_a ->> 'gacha', '')::date, v_ids);
      v_ms := (extract(epoch from clock_timestamp() - v_t1) * 1000)::integer;
      if v_r ->> 'ok' = 'true' then
        perform public._t2_kesh_yoz(c.tur, c.kompaniya_id, 0, c.kalit, v_ver, v_r, v_ms);
        update public.t2_hisob_navbat set oxirgi_ms = v_ms, oxirgi_hisob = now(), so_ralgan = null, oxirgi_xato = null where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
      else
        update public.t2_hisob_navbat set oxirgi_xato = left(coalesce(v_r ->> 'code', 'XATO'), 300), so_ralgan = null where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
      end if;
      v_ish := v_ish || jsonb_build_array(jsonb_build_object('kalit', c.kalit, 'ms', v_ms, 'ok', v_r ->> 'ok'));
    exception when others then
      update public.t2_hisob_navbat set oxirgi_xato = left(sqlerrm, 300) where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
      v_ish := v_ish || jsonb_build_array(jsonb_build_object('kalit', c.kalit, 'xato', left(sqlerrm, 120)));
    end;
  end loop;
  return jsonb_build_object('ok', true, 'hisoblandi', v_n, 'ish', v_ish);
end $function$;

-- ---------- 8) ruxsatlar ----------
revoke all on function public._t2_bux_pnl_kod_v1(), public._t2_bux_pnl_hisobla_v1(bigint, bigint, date, date, bigint[]), public._t2_bux_pnl_kalit_v1(bigint, date, date, bigint[]),
  public.t2_kesh_bux_pnl_fon_ishchi_v1(integer, interval) from public, anon, authenticated;
revoke all on function public.t2_bux_kompaniya_pnl_v1(bigint, bigint, date, date, bigint[]), public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]),
  public.t2_kesh_bux_pnl_v1(bigint, bigint, date, date, bigint[]) from public, anon, authenticated;
grant execute on function public.t2_bux_kompaniya_pnl_v1(bigint, bigint, date, date, bigint[]), public.t2_bux_pnl_tenglik_v1(bigint, bigint, date, date, bigint[]),
  public.t2_kesh_bux_pnl_v1(bigint, bigint, date, date, bigint[]) to service_role;

do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2_bux_pnl_fon') then perform cron.unschedule('t2_bux_pnl_fon'); end if;
    perform cron.schedule('t2_bux_pnl_fon', '*/5 * * * *', $$select public.t2_kesh_bux_pnl_fon_ishchi_v1()$$);
  end if;
end $c$;

commit;

