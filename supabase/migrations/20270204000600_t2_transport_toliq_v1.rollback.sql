-- ROLLBACK 20270204000600_t2_transport_toliq_v1: usul=ish belgilari olib tashlanadi (DIQQAT: shu materiallar transport-% bazasiga QAYTADI — pul o'zgaradi; oldin ro'yxatni eksport qiling),
-- funksiyalar/trigger avvalgi (#742) holatga, so'ng ustun/cheklovlar/yangi funksiyalar olib tashlanadi.
update public.t2_qator set transport_usul = null, transport_ish_qator_id = null where transport_usul = 'ish';

-- agg: tr_ex_* dan 'ish' olib tashlanadi (prodning joriy tanasiga teskari yamoq)
do $patch$
declare r record; d text; n int;
begin
  for r in (select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_t2_summa_agg_v1' and p.pronargs in (7, 8)) loop
    d := pg_get_functiondef(r.oid);
    if position('r.tr_usul' in d) = 0 then continue; end if;  -- 7 arg wrapper (#828 dan keyin) tanasi 8 argliga delegat
    if position($a$'narx_ichida', 'ish')$a$ in d) = 0 then continue; end if;
    n := (length(d) - length(replace(d, $a$r.tr_usul in ('tkm', 'narx_ichida', 'ish') and$a$, ''))) / length($a$r.tr_usul in ('tkm', 'narx_ichida', 'ish') and$a$);
    if n <> 3 then raise exception 'TRANSPORT_TOLIQ: % yamoq % marta topildi (kutilgan 3): %', r.oid::regprocedure, n, left($a$r.tr_usul in ('tkm', 'narx_ichida', 'ish') and$a$, 80); end if;
    execute replace(d, $a$r.tr_usul in ('tkm', 'narx_ichida', 'ish') and$a$, $b$r.tr_usul in ('tkm', 'narx_ichida') and$b$);
  end loop;
end $patch$;


-- yoy: 20270121000201
CREATE OR REPLACE FUNCTION public.t2_qator_transport_yoy_v1(p_actor_id bigint, p_obyekt_id bigint, p_rz_id bigint, p_tkm_narx numeric, p_qatorlar jsonb, p_majburiy boolean DEFAULT false, p_yoz boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_komp bigint; g jsonb; v_guruhlar jsonb := '[]'::jsonb; v_reja jsonb := '[]'::jsonb; v_bloklangan boolean := false;
  v_kodlar text[]; v_pat text; v_z numeric; v_km numeric; v_miq numeric; v_hisob numeric; v_nom text;
  v_ids bigint[]; v_yangi int; v_bor int; v_sum_m numeric; v_sum_t numeric; v_fm numeric; v_ft numeric; v_holat text; v_sabab text;
  m public.t2_qator; v_id bigint; v_h numeric; v_s numeric; v_yaratildi int := 0; v_tol constant numeric := 0.005;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi'); end if;
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'smeta.write');
  if not exists (select 1 from public.t2_qator q where q.id = p_rz_id and q.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'RZ_YOQ', 'error', 'rz_id shu obyektda topilmadi');
  end if;
  if p_tkm_narx is null or p_tkm_narx < 0 then return jsonb_build_object('ok', false, 'code', 'NARX_YOQ', 'error', 'tkm_narx (so''m / t·km) kerak'); end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) not between 1 and 500 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR', 'error', 'qatorlar: 1..500 ta element');
  end if;

  for g in select e.value from jsonb_array_elements(p_qatorlar) e loop
    v_nom := coalesce(g->>'material', '?');
    v_z := nullif(g->>'zichlik', '')::numeric; v_km := nullif(g->>'km', '')::numeric;
    v_miq := nullif(g->>'miqdor', '')::numeric; v_hisob := nullif(g->>'hisob_tkm', '')::numeric;
    v_kodlar := coalesce(array(select upper(btrim(x)) from jsonb_array_elements_text(coalesce(g->'kodlar', '[]'::jsonb)) x), '{}');
    v_pat := nullif(btrim(coalesce(g->>'nom_pattern', '')), '');
    v_ids := '{}'; v_yangi := 0; v_bor := 0; v_sum_m := 0; v_sum_t := 0; v_fm := null; v_ft := null; v_sabab := null;
    if v_z is null or v_z <= 0 or v_km is null or v_km < 0 then
      v_holat := 'xato'; v_sabab := 'zichlik (>0) va km (>=0) kerak';
    elsif cardinality(v_kodlar) = 0 and v_pat is null then
      v_holat := 'xato'; v_sabab := 'kodlar yoki nom_pattern kerak';
    else
      with recursive sub as (
        select q.id from public.t2_qator q where q.id = p_rz_id
        union all
        select c.id from public.t2_qator c join sub on c.ota_id = sub.id where c.obyekt_id = p_obyekt_id
      ), mos as (
        select q.id, q.hajm,
               exists (select 1 from public.t2_qator c where c.transport_manba_qator_id = q.id and c.versiya_holat = 'faol') as bor
          from public.t2_qator q join sub on sub.id = q.id
         where q.versiya_holat = 'faol' and q.tur in ('rs', 'mat') and q.kat in ('МАТ', 'М/К', 'БЕЗСКЛАД') and q.transport_manba_qator_id is null
           and ((cardinality(v_kodlar) > 0 and (upper(btrim(q.kod)) = any (v_kodlar) or regexp_replace(upper(btrim(q.kod)), '^[A-ZА-Я]+[-. ]*', '') = any (v_kodlar)))
                or (v_pat is not null and q.nom ilike v_pat))
      )
      select coalesce(array_agg(mos.id order by mos.id) filter (where not mos.bor and mos.hajm is not null), '{}'),
             count(*) filter (where not mos.bor and mos.hajm is not null), count(*) filter (where mos.bor),
             coalesce(sum(mos.hajm) filter (where not mos.bor and mos.hajm is not null), 0)
        into v_ids, v_yangi, v_bor, v_sum_m from mos;
      v_sum_t := v_sum_m * v_z * v_km;
      if v_miq is not null and v_miq <> 0 then v_fm := (v_sum_m - v_miq) / v_miq; end if;
      if v_hisob is not null and v_hisob <> 0 then v_ft := (v_sum_t - v_hisob) / v_hisob; end if;
      if v_yangi = 0 and v_bor = 0 then v_holat := 'topilmadi'; v_sabab := 'material qatori topilmadi (kod / nom)';
      elsif v_yangi = 0 then v_holat := 'allaqachon';
      elsif v_bor > 0 then v_holat := 'qisman'; v_sabab := 'bir qismi allaqachon tkm - qolganlari yoyiladi';
      elsif abs(coalesce(v_fm, 0)) > v_tol or abs(coalesce(v_ft, 0)) > v_tol then v_holat := 'chetlanish'; v_sabab := 'miqdor yoki t·km hisobdan 0.5% dan ortiq farq qiladi';
      else v_holat := 'tayyor'; end if;
    end if;
    if v_holat in ('xato', 'topilmadi', 'qisman', 'chetlanish') then v_bloklangan := true; end if;
    v_guruhlar := v_guruhlar || jsonb_build_array(jsonb_build_object(
      'material', v_nom, 'holat', v_holat, 'sabab', v_sabab, 'topilgan_soni', v_yangi, 'allaqachon_soni', v_bor,
      'miqdor_hisob', v_miq, 'miqdor_tizim', v_sum_m, 'farq_miqdor_foiz', trunc(v_fm * 100, 4),
      'tkm_hisob', v_hisob, 'tkm_tizim', v_sum_t, 'farq_tkm_foiz', trunc(v_ft * 100, 4),
      'farq_som', case when v_hisob is null then null else trunc((v_sum_t - v_hisob) * p_tkm_narx, 2) end));
    if v_holat in ('tayyor', 'chetlanish', 'qisman') then
      v_reja := v_reja || jsonb_build_array(jsonb_build_object('ids', to_jsonb(v_ids), 'z', v_z, 'km', v_km));
    end if;
  end loop;

  if p_yoz and v_bloklangan and not coalesce(p_majburiy, false) then
    return jsonb_build_object('ok', false, 'code', 'TASDIQ_KERAK', 'error', 'Guruhlarda farq/topilmadi bor - ko''rib chiqing, kerak bo''lsa majburiy:true',
      'bloklangan', true, 'yozildi', false, 'guruhlar', v_guruhlar);
  end if;

  if p_yoz then
    for g in select e.value from jsonb_array_elements(v_reja) e loop
      v_z := (g->>'z')::numeric; v_km := (g->>'km')::numeric;
      for v_id in select (x.value)::bigint from jsonb_array_elements_text(g->'ids') x loop
        select * into m from public.t2_qator q where q.id = v_id;
        continue when m.id is null or m.hajm is null;
        update public.t2_qator set transport_usul = 'tkm' where id = m.id;
        v_h := m.hajm * v_z * v_km; v_s := v_h * p_tkm_narx;
        insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, kat, hajm, norma, narx, summa, tartib, daraja,
                                     transport_manba_qator_id, transport_zichlik, transport_km)
          values (m.obyekt_id, m.kompaniya_id, m.ota_id, 'rs', 'Т·КМ', 'ТРАНСПОРТ: ' || m.nom, 'Т·КМ', 'МАШ', v_h,
                  case when m.norma is null then null else m.norma * v_z * v_km end, p_tkm_narx, v_s, m.tartib, m.daraja, m.id, v_z, v_km);
        update public.t2_qator p set summa = p.summa + v_s where p.id = m.ota_id and p.tur = 'bl' and p.summa is not null;
        v_yaratildi := v_yaratildi + 1;
      end loop;
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'yozildi', p_yoz and (not v_bloklangan or coalesce(p_majburiy, false)),
    'bloklangan', v_bloklangan, 'yaratildi', v_yaratildi, 'guruhlar', v_guruhlar);
end $function$;

revoke all on function public.t2_qator_transport_yoy_v1(bigint, bigint, bigint, numeric, jsonb, boolean, boolean) from public, anon, authenticated;
grant execute on function public.t2_qator_transport_yoy_v1(bigint, bigint, bigint, numeric, jsonb, boolean, boolean) to service_role;

-- belgila: 20270120220000 (4 arg)
drop function if exists public.t2_qator_transport_belgila_v1(bigint, bigint, bigint[], text, bigint);
create or replace function public.t2_qator_transport_belgila_v1(p_actor_id bigint, p_obyekt_id bigint, p_qator_idlar bigint[], p_usul text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_komp bigint; v_yaroqsiz bigint[]; v_tkm_bor bigint[]; v_tkm_yoq bigint[]; v_n integer;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi'); end if;
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'smeta.write');
  if p_usul is null or p_usul not in ('foiz', 'tkm', 'narx_ichida') then
    return jsonb_build_object('ok', false, 'code', 'USUL_NOTOGRI', 'error', 'usul: foiz | tkm | narx_ichida');
  end if;
  if p_qator_idlar is null or coalesce(array_length(p_qator_idlar, 1), 0) = 0 or array_length(p_qator_idlar, 1) > 5000 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_IDLAR', 'error', 'qator_idlar: 1..5000 ta');
  end if;

  select coalesce(array_agg(x.id order by x.id), '{}') into v_yaroqsiz
    from unnest(p_qator_idlar) as x(id)
   where not exists (select 1 from public.t2_qator q
                      where q.id = x.id and q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
                        and q.tur in ('rs', 'mat', 'ob') and q.kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ')
                        and q.transport_manba_qator_id is null);
  if coalesce(array_length(v_yaroqsiz, 1), 0) > 0 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_YARAMAYDI', 'error', 'Faol material qatori emas (yoki boshqa obyekt / t·km qatori)', 'qator_idlar', to_jsonb(v_yaroqsiz[1:50]));
  end if;

  if p_usul <> 'tkm' then
    select coalesce(array_agg(distinct c.transport_manba_qator_id order by c.transport_manba_qator_id), '{}') into v_tkm_bor
      from public.t2_qator c where c.transport_manba_qator_id = any (p_qator_idlar) and c.versiya_holat = 'faol';
    if coalesce(array_length(v_tkm_bor, 1), 0) > 0 then
      return jsonb_build_object('ok', false, 'code', 'TKM_QATOR_BOR', 'error', 'Faol t·km qatori bor material - avval t·km qatorini olib tashlang', 'qator_idlar', to_jsonb(v_tkm_bor[1:50]));
    end if;
  end if;

  update public.t2_qator q set transport_usul = case when p_usul = 'foiz' then null else p_usul end
   where q.id = any (p_qator_idlar) and q.obyekt_id = p_obyekt_id
     and q.transport_usul is distinct from case when p_usul = 'foiz' then null else p_usul end;
  get diagnostics v_n = row_count;

  if p_usul = 'tkm' then
    select coalesce(array_agg(x.id order by x.id), '{}') into v_tkm_yoq
      from unnest(p_qator_idlar) as x(id)
     where not exists (select 1 from public.t2_qator c where c.transport_manba_qator_id = x.id and c.versiya_holat = 'faol');
  end if;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'usul', p_usul, 'qator_soni', array_length(p_qator_idlar, 1), 'ozgardi', v_n,
    'tkm_qatori_yoq_soni', coalesce(array_length(v_tkm_yoq, 1), 0), 'tkm_qatori_yoq', to_jsonb(coalesce(v_tkm_yoq[1:50], '{}')));
end $fn$;
revoke all on function public.t2_qator_transport_belgila_v1(bigint, bigint, bigint[], text) from public, anon, authenticated;
grant execute on function public.t2_qator_transport_belgila_v1(bigint, bigint, bigint[], text) to service_role;

-- audit + xato: 20270120230000
create or replace function public._t2_qator_transport_xato_v1(p_obyekt_id bigint)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public', 'pg_temp'
as $fn$
declare v_xul jsonb; v_mat jsonb; v_xato jsonb;
begin
  with m as (
    select q.id, q.kod, q.nom, q.kat, coalesce(q.transport_usul, 'foiz') as usul
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
       and q.tur in ('rs', 'mat', 'ob') and q.kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ')
       and q.transport_manba_qator_id is null
  ),
  tr as (
    select q.id, q.transport_manba_qator_id as m_id, q.kat, q.nom, q.summa, q.transport_zichlik, q.transport_km
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.transport_manba_qator_id is not null
  ),
  mt as (
    select m.*, coalesce((select jsonb_agg(t.id order by t.id) from tr t where t.m_id = m.id), '[]'::jsonb) as tr_idlar,
           (select count(*) from tr t where t.m_id = m.id) as tr_soni
      from m
  ),
  f as (
    select 'TKM_TRANSPORT_YOQ'::text as kod, mt.id as qator_id, 'tkm materialning t·km transport qatori yo''q'::text as xabar
      from mt where mt.usul = 'tkm' and mt.tr_soni = 0
    union all
    select 'TRANSPORT_MATERIAL_YOQ', t.id, 't·km qatori faol material qatoriga bog''lanmagan (material topilmadi yoki material emas)'
      from tr t where not exists (select 1 from m where m.id = t.m_id)
    union all
    select 'TKM_VA_FOIZ', t.id, 'material ' || m.id || ' t·km bilan tashilgan, lekin usuli ' || m.usul || ' - ikki marta transport xavfi'
      from tr t join m on m.id = t.m_id where m.usul <> 'tkm'
    union all
    select 'IKKITA_TRANSPORT', mt.id, 'bitta materialga ' || mt.tr_soni || ' ta faol t·km qatori'
      from mt where mt.tr_soni > 1
    union all
    select 'TRANSPORT_KAT', t.id, 't·km qatori kategoriyasi МАШ emas'
      from tr t where t.kat is distinct from 'МАШ'
  )
  select
    jsonb_build_object('material_soni', (select count(*) from m),
                       'foiz', (select count(*) from m where usul = 'foiz'),
                       'tkm', (select count(*) from m where usul = 'tkm'),
                       'narx_ichida', (select count(*) from m where usul = 'narx_ichida'),
                       'tkm_qator_soni', (select count(*) from tr),
                       'xato_soni', (select count(*) from f)),
    coalesce((select jsonb_agg(jsonb_build_object('qator_id', mt.id, 'kod', mt.kod, 'nom', mt.nom, 'kat', mt.kat, 'usul', mt.usul,
                'foiz_bazada', mt.usul = 'foiz', 'tkm_qatorlar', mt.tr_idlar) order by mt.id)
                from mt where mt.usul <> 'foiz' or mt.tr_soni > 0), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('kod', f.kod, 'qator_id', f.qator_id, 'xabar', f.xabar) order by f.kod, f.qator_id) from f), '[]'::jsonb)
    into v_xul, v_mat, v_xato;
  return jsonb_build_object('xulosa', v_xul, 'materiallar', v_mat, 'xatolar', v_xato);
end $fn$;
revoke all on function public._t2_qator_transport_xato_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_qator_transport_xato_v1(bigint) to service_role;

create or replace function public.t2_qator_transport_audit_v1(p_actor_id bigint, p_obyekt_id bigint)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $fn$
declare v_komp bigint; v jsonb;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  v := public._t2_qator_transport_xato_v1(p_obyekt_id);
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'xulosa', v->'xulosa', 'materiallar', v->'materiallar', 'xatolar', v->'xatolar');
end $fn$;
create or replace function public.t2_qator_transport_audit_v1(p_actor_id bigint, p_obyekt_id bigint)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $fn$
declare v_komp bigint; v jsonb;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  v := public._t2_qator_transport_xato_v1(p_obyekt_id);
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'xulosa', v->'xulosa', 'materiallar', v->'materiallar', 'xatolar', v->'xatolar');
end $fn$;

-- chiqar: teskari yamoq
do $patch$
declare r record; d text; n int;
begin
  for r in (select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_t2_transport_chiqar_v1' and p.pronargs = 1) loop
    d := pg_get_functiondef(r.oid);
    if position($a$'narx_ichida', 'ish')$a$ in d) = 0 then continue; end if;
    n := (length(d) - length(replace(d, $a$q.transport_usul in ('tkm', 'narx_ichida', 'ish') and q.tur in$a$, ''))) / length($a$q.transport_usul in ('tkm', 'narx_ichida', 'ish') and q.tur in$a$);
    if n <> 1 then raise exception 'TRANSPORT_TOLIQ: % yamoq % marta topildi (kutilgan 1): %', r.oid::regprocedure, n, left($a$q.transport_usul in ('tkm', 'narx_ichida', 'ish') and q.tur in$a$, 80); end if;
    execute replace(d, $a$q.transport_usul in ('tkm', 'narx_ichida', 'ish') and q.tur in$a$, $b$q.transport_usul in ('tkm', 'narx_ichida') and q.tur in$b$);
  end loop;
end $patch$;


-- himoya trigeri: 20270120200000
create or replace function public._t2_qator_transport_guard_v1() returns trigger
 language plpgsql
 set search_path to 'public', 'pg_temp'
as $fn$
declare
  m public.t2_qator;
  v_mat_kat constant text[] := array['МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ'];
begin
  if new.transport_usul is not null and not (new.tur in ('rs', 'mat', 'ob') and new.kat = any (v_mat_kat)) then
    raise exception 'TRANSPORT_USUL_MATERIAL_EMAS: transport usuli faqat material qatoriga (tur rs/mat/ob, material kat) qo''yiladi (qator %)', new.id
      using errcode = '23514';
  end if;
  if new.transport_manba_qator_id is not null then
    if new.transport_manba_qator_id = new.id then
      raise exception 'TRANSPORT_O_ZI: t·km qatori o''ziga bog''lana olmaydi' using errcode = '23514';
    end if;
    if new.transport_usul is not null then
      raise exception 'TRANSPORT_QATOR_USUL: t·km qatorining o''zida transport usuli bo''lmaydi' using errcode = '23514';
    end if;
    select * into m from public.t2_qator where id = new.transport_manba_qator_id;
    if not found or m.obyekt_id <> new.obyekt_id then
      raise exception 'TRANSPORT_MATERIAL_BOSHQA_OBYEKT: material shu obyektda topilmadi (%)', new.transport_manba_qator_id using errcode = '23514';
    end if;
    if m.transport_manba_qator_id is not null or not (m.tur in ('rs', 'mat', 'ob') and m.kat = any (v_mat_kat)) then
      raise exception 'TRANSPORT_MATERIAL_EMAS: bog''langan qator material emas (%)', m.id using errcode = '23514';
    end if;
    if m.transport_usul is distinct from 'tkm' then
      raise exception 'TRANSPORT_USUL_TKM_EMAS: material % transport_usul = tkm bo''lishi shart (ikki marta transport xavfi)', m.id using errcode = '23514';
    end if;
  end if;
  -- (c) material tkm dan chiqsa - faol t·km qatori qolmasligi kerak (aks holda transport ham, %-baza ham olinadi).
  if tg_op = 'UPDATE' and old.transport_usul = 'tkm' and new.transport_usul is distinct from 'tkm'
     and exists (select 1 from public.t2_qator c where c.transport_manba_qator_id = new.id and c.versiya_holat = 'faol') then
    raise exception 'TRANSPORT_TKM_QATOR_BOR: material % da faol t·km qatori bor - avval uni olib tashlang', new.id using errcode = '23514';
  end if;
  return new;
end $fn$;

drop trigger if exists t2_qator_transport_guard_ins_trg on public.t2_qator;
create trigger t2_qator_transport_guard_ins_trg
  before insert on public.t2_qator
  for each row when (new.transport_manba_qator_id is not null or new.transport_usul is not null)
  execute function public._t2_qator_transport_guard_v1();
drop trigger if exists t2_qator_transport_guard_upd_trg on public.t2_qator;
create trigger t2_qator_transport_guard_upd_trg
  before update of transport_usul, transport_manba_qator_id, obyekt_id, tur, kat on public.t2_qator
  for each row when (new.transport_manba_qator_id is not null or new.transport_usul is not null
                     or old.transport_manba_qator_id is not null or old.transport_usul is not null)
  execute function public._t2_qator_transport_guard_v1();
drop trigger if exists t2_qator_transport_guard_ins_trg on public.t2_qator;
create trigger t2_qator_transport_guard_ins_trg
  before insert on public.t2_qator
  for each row when (new.transport_manba_qator_id is not null or new.transport_usul is not null)
  execute function public._t2_qator_transport_guard_v1();
drop trigger if exists t2_qator_transport_guard_upd_trg on public.t2_qator;
create trigger t2_qator_transport_guard_upd_trg
  before update of transport_usul, transport_manba_qator_id, obyekt_id, tur, kat on public.t2_qator
  for each row when (new.transport_manba_qator_id is not null or new.transport_usul is not null
                     or old.transport_manba_qator_id is not null or old.transport_usul is not null)
  execute function public._t2_qator_transport_guard_v1();

-- yangi obyektlar
drop function if exists public._t2_transport_nom_mos_v1(text, text);
drop function if exists public._t2_transport_nom_soz_v1(text);
drop function if exists public._t2_transport_tashish_v1(text, text, text);
drop index if exists public.t2_qator_transport_ish_ix;
alter table public.t2_qator drop constraint if exists t2_qator_transport_ish_chk;
alter table public.t2_qator drop constraint if exists t2_qator_transport_usul_chk;
alter table public.t2_qator add constraint t2_qator_transport_usul_chk
  check (transport_usul is null or transport_usul in ('foiz', 'tkm', 'narx_ichida'));
alter table public.t2_qator drop column if exists transport_ish_qator_id;
comment on column public.t2_qator.transport_usul is
  'Material transport usuli: foiz (NULL = foiz, podval transport-% bazasida) | tkm (alohida t·km qatori; %-bazadan chiqariladi) | narx_ichida (narxda; %-bazadan chiqariladi).';
