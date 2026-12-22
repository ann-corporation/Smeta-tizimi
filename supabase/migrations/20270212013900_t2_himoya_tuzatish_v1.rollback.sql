-- Rollback 20270212013900_t2_himoya_tuzatish_v1: to'rt funksiya prod suratiga (pg_get_functiondef, 22.12) AYNAN qaytadi.
-- Tanalar quyida suratdan o'zgarishsiz ko'chirilgan (faqat yakunlovchi ';' qo'shilgan). Ma'lumot o'zgarmaydi (migratsiya hech narsa yozmagan).
-- Xavfsizlik: jonli tana shu migratsiya yozgan tanaga (md5) teng bo'lmasa — EXCEPTION (keyingi o'zgarish jim bekor qilinmaydi).
-- GRANT/REVOKE yo'q: CREATE OR REPLACE ACL/egani saqlaydi; oxirida proacl/proowner/prosecdef/proconfig tengligi tekshiriladi.

begin;

do $pre$
declare r record; v_h text;
begin
  for r in select * from (values
      ('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)', '75cef3f6af14e9a4ab200a2a86540a0e'),
      ('public.t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)', '9dc889403a3f99db4aaf8eef2f6a3493'),
      ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)', 'c74359b92bf37a2d80b04148f4517a34'),
      ('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)', 'c58be09c3fc257377f96f70c15e03ad5')) t(sig, md5)
  loop
    select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h
      from pg_proc p where p.oid = to_regprocedure(r.sig);
    if v_h is distinct from r.md5 then
      raise exception 'HIMOYA_TUZATISH_ROLLBACK: % tanasi 20270212013900 yozgan tana emas (md5 %, kutilgan %) — rollback qo''llanmaydi', r.sig, v_h, r.md5;
    end if;
  end loop;
end $pre$;

create temp table _himoya_acl on commit drop as
  select p.oid, p.proacl::text as acl, p.proowner, p.prosecdef, p.proconfig::text as cfg
    from pg_proc p
   where p.oid in (to_regprocedure('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)'),
                   to_regprocedure('public.t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)'),
                   to_regprocedure('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)'),
                   to_regprocedure('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)'));

-- t2_tolov_yoz: prod surati (22.12)
CREATE OR REPLACE FUNCTION public.t2_tolov_yoz(p_shartnoma_id bigint, p_summa numeric, p_tur text DEFAULT 'tolov'::text, p_sana date DEFAULT NULL::date, p_obyekt_id bigint DEFAULT NULL::bigint, p_izoh text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_kompaniya_id bigint DEFAULT NULL::bigint, p_manba text DEFAULT 'frontend'::text, p_kim text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_komp bigint; v_id bigint; v_bor bigint; v_o jsonb;
begin
  if p_operation_id is not null then
    select id into v_bor from t2_tolov where operation_id = p_operation_id;
    if found then
      return jsonb_build_object('ok', true, 'takror', true, 'tolov_id', v_bor);
    end if;
  end if;

  if p_summa is null or p_summa = 0 then
    return jsonb_build_object('ok', false, 'sabab', 'summa', 'xabar', 'Summa 0 yoki bo''sh bo''lishi mumkin emas');
  end if;
  if p_tur not in ('avans','tolov','qaytarim') then
    return jsonb_build_object('ok', false, 'sabab', 'tur', 'xabar', 'tur: avans|tolov|qaytarim');
  end if;
  if not exists (select 1 from t2_shartnoma where id = p_shartnoma_id) then
    return jsonb_build_object('ok', false, 'sabab', 'shartnoma', 'xabar', 'Shartnoma topilmadi');
  end if;

  v_komp := p_kompaniya_id;
  if v_komp is null then select id into v_komp from t2_kompaniya order by id limit 1; end if;

  perform t2_manba_belgila(case when p_manba in
    ('frontend','sheets','baza','import','markirovka','narxlash','rollup','ai','kopruk')
    then p_manba else 'frontend' end);

  insert into t2_tolov (kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh,
                        operation_id, kim)
  values (v_komp, p_shartnoma_id, p_obyekt_id, coalesce(p_sana, current_date),
          p_summa, p_tur, p_izoh, p_operation_id, p_kim)
  returning id into v_id;

  -- 20270212010400: saqlash yuqorida o'zgarishsiz; faqat YANGI saqlangan to'lov uchun ixtiyoriy ogohlantirish (takror operation_id yuqorida qaytadi - ogohlantirishsiz).
  v_o := public._t2_tolov_ogoh_v1(v_id);
  return jsonb_build_object('ok', true, 'takror', false, 'tolov_id', v_id)
         || case when v_o is null then '{}'::jsonb else jsonb_build_object('ogohlantirish', v_o) end;
end $function$;

-- t2_fakt_yoz_v2: prod surati (22.12)
CREATE OR REPLACE FUNCTION public.t2_fakt_yoz_v2(p_obyekt_id bigint, p_sana date, p_qatorlar jsonb, p_actor_id bigint, p_operation_id uuid, p_izoh text DEFAULT NULL::text, p_raqam text DEFAULT NULL::text, p_actor_label text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_kompaniya_id bigint; v_result jsonb; v_q jsonb; v_band jsonb;
begin
  select o.kompaniya_id into v_kompaniya_id from public.t2_obyekt o where o.id=p_obyekt_id;
  if v_kompaniya_id is null then return jsonb_build_object('ok',false,'code','OBYEKT_NOT_FOUND'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_kompaniya_id,p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  if p_sana is null then return jsonb_build_object('ok',false,'code','FAKT_DATE_REQUIRED'); end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar)=0 then return jsonb_build_object('ok',false,'code','FAKT_LINES_REQUIRED'); end if;
  -- F2 nusxasi: manba qatori id si va f2_sertifikat manbasi majburiy.
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where x ? 'manba_akt_qator_id'
             and (coalesce(x->>'manba_akt_qator_id','') !~ '^[1-9][0-9]*$' or coalesce(btrim(x->>'narx_manba'),'') <> 'f2_sertifikat')) then
    return jsonb_build_object('ok',false,'code','F2_SOURCE_LINE_INVALID');
  end if;
  -- Qo'lda kiritilgan qator: hajm son va 0 emas (avvalgidek). F2 nusxasida hajm manbadan olinadi.
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where coalesce(x->>'qator_id','') !~ '^[1-9][0-9]*$'
             or (not (x ? 'manba_akt_qator_id') and (coalesce(x->>'hajm','') !~ '^-?[0-9]+(\.[0-9]+)?$' or (x->>'hajm')::numeric=0))) then
    return jsonb_build_object('ok',false,'code','FAKT_LINE_INVALID');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where not (x ? 'manba_akt_qator_id') group by x->>'qator_id' having count(*)>1)
     or exists (select 1 from jsonb_array_elements(p_qatorlar) x where x ? 'manba_akt_qator_id' group by x->>'manba_akt_qator_id' having count(*)>1) then
    return jsonb_build_object('ok',false,'code','DUPLICATE_FAKT_SOURCE_LINE');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_qatorlar) x left join public.t2_qator q on q.id=(x->>'qator_id')::bigint
    where q.id is null or q.obyekt_id<>p_obyekt_id
  ) then return jsonb_build_object('ok',false,'code','FAKT_LINE_OUTSIDE_OBJECT'); end if;
  if exists (
    select 1 from jsonb_array_elements(p_qatorlar) x join public.t2_qator q on q.id=(x->>'qator_id')::bigint
    where q.tur not in ('bl','mat','ob')
      and not (q.tur='rs' and coalesce(btrim(x->>'narx_manba'),'')='f2_sertifikat')
  ) then return jsonb_build_object('ok',false,'code','FAKT_DERIVED_OR_ROLLUP_LINE','message','Fakt faqat BL, MAT yoki OB qatoriga kiritiladi; RS norma orqali BL Faktdan hisoblanadi (RS faqat «Fakt = F2» — tasdiqlangan F2 narxi bilan).'); end if;
  -- Manba: tasdiqlangan F2, shu obyekt va kompaniya, shu qator.
  if exists (
    select 1 from jsonb_array_elements(p_qatorlar) x
    left join public.t2_akt_qator s on s.id=(x->>'manba_akt_qator_id')::bigint
    left join public.t2_akt sa on sa.id=s.akt_id
    where x ? 'manba_akt_qator_id'
      and (s.id is null or sa.tur is distinct from 'f2' or sa.holat is distinct from 'tasdiqlangan'
           or sa.obyekt_id is distinct from p_obyekt_id or s.kompaniya_id is distinct from v_kompaniya_id
           or s.qator_id is distinct from (x->>'qator_id')::bigint)
  ) then return jsonb_build_object('ok',false,'code','F2_SOURCE_LINE_INVALID'); end if;
  -- Bir F2 qatori faol fakt hujjatlarida bir marta (qayta yuborish — o'sha operation_id — t2_akt_yarat takror qaytaradi).
  if not exists (select 1 from public.t2_akt where operation_id=p_operation_id) then
    perform 1 from public.t2_akt_qator s
      where s.id in (select (x->>'manba_akt_qator_id')::bigint from jsonb_array_elements(p_qatorlar) x where x ? 'manba_akt_qator_id')
      order by s.id for update;
    select jsonb_agg(distinct f.manba_akt_qator_id) into v_band
    from public.t2_akt_qator f join public.t2_akt fa on fa.id=f.akt_id and fa.tur='fakt' and fa.holat<>'bekor'
    where f.manba_akt_qator_id in (select (x->>'manba_akt_qator_id')::bigint from jsonb_array_elements(p_qatorlar) x where x ? 'manba_akt_qator_id');
    if v_band is not null then return jsonb_build_object('ok',false,'code','F2_SOURCE_ALREADY_COPIED','manba_qatorlar',v_band); end if;
  end if;
  -- F2 nusxasi qatorlari manbadan AYNAN: hajm = coalesce(certified_quantity, hajm), narx = coalesce(certified_unit_price, narx)
  -- (narx yo'q, summa bor — summa/hajm; hajm 0 bo'lsa 0), summa = coalesce(certified_amount, summa). Qo'lda qatordan ichki kalit olib tashlanadi.
  select jsonb_agg(
           case when e.x ? 'manba_akt_qator_id' then
             (e.x - 'summa_aynan' - 'narx_yoq' - 'narx') || jsonb_build_object(
               'hajm', coalesce(s.certified_quantity, s.hajm),
               'narx', n.narx, 'narx_yoq', n.narx is null,
               'summa_aynan', coalesce(s.certified_amount, s.summa),
               'narx_manba_id', coalesce(nullif(e.x->>'narx_manba_id','')::bigint, s.akt_id))
           else e.x - 'summa_aynan' - 'manba_akt_qator_id' end
           order by e.ord)
    into v_q
  from jsonb_array_elements(p_qatorlar) with ordinality e(x, ord)
  left join public.t2_akt_qator s on e.x ? 'manba_akt_qator_id' and s.id=(e.x->>'manba_akt_qator_id')::bigint
  left join lateral (select coalesce(s.certified_unit_price, s.narx,
            case when coalesce(s.certified_amount, s.summa) is not null and coalesce(s.certified_quantity, s.hajm) <> 0
                 then coalesce(s.certified_amount, s.summa) / coalesce(s.certified_quantity, s.hajm) end,
            case when coalesce(s.certified_amount, s.summa) is not null then 0::numeric end) as narx) n on true;
  select public.t2_fakt_yoz(p_obyekt_id,p_sana,v_q,p_actor_label,p_operation_id,p_izoh,p_raqam) into v_result;
  return coalesce(v_result,jsonb_build_object('ok',false,'code','FAKT_ENGINE_NO_RESULT')) || jsonb_build_object('contract','FAKT_V2','actor_id',p_actor_id,'entry_policy','BL_MAT_OB_RS_F2_COPY')
    || public._t2_fakt_narxsiz_ogoh_v1(case when (v_result->>'akt_id') ~ '^[0-9]+$' then (v_result->>'akt_id')::bigint end);
end $function$;

-- t2_akt_yarat_v2: prod surati (22.12)
CREATE OR REPLACE FUNCTION public.t2_akt_yarat_v2(p_obyekt_id bigint, p_oy date, p_qatorlar jsonb, p_actor_id bigint, p_raqam text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_manba text DEFAULT 'f2_import_v2'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_komp bigint; v_result jsonb; v_akt_id bigint;
  v_missing_price jsonb; v_missing_amount jsonb;
begin
  select kompaniya_id into v_komp from public.t2_obyekt where id = p_obyekt_id;
  if v_komp is null then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);

  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED');
  end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 then
    return jsonb_build_object('ok', false, 'code', 'F2_LINES_REQUIRED');
  end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where nullif(x->>'qator_id', '') is null) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_ID_REQUIRED');
  end if;
  -- 20261203000100: bitta qator_id — ko'pi bilan bitta storno + bitta oddiy qator; boshqa takror rad.
  if public._t2_f2_takror_xato(p_qatorlar) then
    return jsonb_build_object('ok', false, 'code', 'DUPLICATE_F2_SOURCE_LINE');
  end if;
  -- bitta_f2_qoidasi_20270116: shu obyekt+oy da boshqa qoralama F-2 bilan bir xil qator -> ikki marta hisob.
  if public._t2_f2_qator_kesish_v1(p_obyekt_id, p_oy, p_qatorlar, null) is not null then
    return jsonb_build_object('ok', false, 'code', 'F2_OY_QATOR_TAKROR',
      'xabar', 'Bu obyektda shu oy uchun boshqa F-2 qoralamada bir xil qatorlar bor. Obyekt x oy = bitta F-2: mavjud qoralamani yangilang.',
      'kesish', public._t2_f2_qator_kesish_v1(p_obyekt_id, p_oy, p_qatorlar, null));
  end if;
  -- 20261203000100: storno manbai faqat shu obyektning tasdiqlangan F2 si.
  if public._t2_f2_storno_manba_xato(p_qatorlar, p_obyekt_id, v_komp) is not null then
    return jsonb_build_object('ok', false, 'code', 'STORNO_SOURCE_NOT_APPROVED',
      'xabar', 'Storno faqat shu obyektning tasdiqlangan F2 sidan qilinadi.', 'qatorlar', public._t2_f2_storno_manba_xato(p_qatorlar, p_obyekt_id, v_komp));
  end if;
  -- f2_tuzatish_20261203001500: storno qatori manba qatoriga mos (ishora teskari, |hajm| <= manba, narx = manba narxi).
  if public._t2_f2_storno_qator_xato(p_qatorlar, p_obyekt_id) is not null then
    return jsonb_build_object('ok', false, 'code', 'STORNO_LINE_INVALID',
      'xabar', 'Storno qatori manba F2 qatoriga mos emas (ishora teskari, hajm manbadan oshmasin, narx manba narxi).',
      'qatorlar', public._t2_f2_storno_qator_xato(p_qatorlar, p_obyekt_id));
  end if;
  if public._t2_f2_almashtirilgan_oddiy(p_qatorlar) is not null then
    return jsonb_build_object('ok', false, 'code', 'QATOR_ALMASHTIRILGAN',
      'xabar', 'Qator yangi smeta versiyasi bilan almashtirilgan — unga faqat storno yoziladi.', 'qatorlar', public._t2_f2_almashtirilgan_oddiy(p_qatorlar));
  end if;
  perform set_config('t2.f2.storno_qatorlar', public._t2_f2_storno_ruxsat(p_qatorlar), true);
  if exists (select 1 from jsonb_array_elements(p_qatorlar) x where nullif(x->>'certified_quantity', '') is null) then
    return jsonb_build_object('ok', false, 'code', 'CERTIFIED_QTY_INVALID',
      'qatorlar', (select jsonb_agg(x->>'qator_id') from jsonb_array_elements(p_qatorlar) x where nullif(x->>'certified_quantity', '') is null));
  end if;
  select jsonb_agg(x->>'qator_id') into v_missing_price from jsonb_array_elements(p_qatorlar) x
    where coalesce((x->>'price_intentionally_absent')::boolean, false) is not true
      and nullif(x->>'certified_unit_price', '') is null;
  if v_missing_price is not null then
    return jsonb_build_object('ok', false, 'code', 'MISSING_CERTIFIED_PRICE',
      'xabar', 'Ba''zi qatorlarda F2 hujjatining o''z narxi yo''q va price_intentionally_absent belgilanmagan -- smeta narxiga jim qaytish YO''Q.',
      'qatorlar', v_missing_price);
  end if;
  select jsonb_agg(x->>'qator_id') into v_missing_amount from jsonb_array_elements(p_qatorlar) x
    where coalesce((x->>'price_intentionally_absent')::boolean, false) is not true
      and nullif(x->>'certified_amount', '') is null;
  if v_missing_amount is not null then
    return jsonb_build_object('ok', false, 'code', 'MISSING_CERTIFIED_AMOUNT',
      'xabar', 'Ba''zi qatorlarda F2 hujjatining o''z summasi yuborilmagan.',
      'qatorlar', v_missing_amount);
  end if;

  select public.t2_akt_yarat(
    p_obyekt_id, 'f2', p_oy,
    (select jsonb_agg(jsonb_build_object(
       'qator_id', (x->>'qator_id')::bigint,
       'hajm', (x->>'certified_quantity')::numeric,
       'narx', case when coalesce((x->>'price_intentionally_absent')::boolean, false) then null
                    else (x->>'certified_unit_price')::numeric end,
       'narx_yoq', coalesce((x->>'price_intentionally_absent')::boolean, false),
       'izoh', x->>'izoh'
     )) from jsonb_array_elements(p_qatorlar) x),
    p_raqam, p_operation_id, p_manba, 'actor:' || p_actor_id, false
  ) into v_result;

  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;
  if (v_result->>'takror')::boolean is true then
    return v_result || jsonb_build_object('contract', 'CERTIFIED_F2_V2');
  end if;
  v_akt_id := (v_result->>'akt_id')::bigint;

  update public.t2_akt_qator aq set
    certified_quantity = (x->>'certified_quantity')::numeric,
    certified_unit_price = case when coalesce((x->>'price_intentionally_absent')::boolean, false) then null
                                 else (x->>'certified_unit_price')::numeric end,
    certified_amount = case when coalesce((x->>'price_intentionally_absent')::boolean, false) then null
                             else (x->>'certified_amount')::numeric end,
    certified_source_hash = nullif(x->>'certified_source_hash', ''),
    raw_snapshot = coalesce(x->'raw_snapshot', x),
    provenance_status = case when coalesce((x->>'price_intentionally_absent')::boolean, false)
                              then 'price_intentionally_absent' else 'source_certified' end,
    reference_basis_line_id = (public.t2_price_basis_resolve_v1(aq.qator_id, current_date)->>'basis_line_id')::bigint,
    basis_approved_price_snapshot = (public.t2_price_basis_resolve_v1(aq.qator_id, current_date)->>'approved_price')::numeric
  -- 20261203000100: qator_id bo'yicha emas — element va qator juftlanadi (ikki nusxa o'z qiymatini saqlaydi).
  from (select e.x, (e.x->>'qator_id')::bigint as qid,
          row_number() over (partition by (e.x->>'qator_id')::bigint
            order by (e.x->>'certified_quantity')::numeric,
                     case when coalesce((e.x->>'price_intentionally_absent')::boolean, false) then null else (e.x->>'certified_unit_price')::numeric end nulls last,
                     nullif(btrim(coalesce(e.x->>'izoh', '')), '') nulls last, e.n) as rn
        from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)) xx
  join (select r.id, r.qator_id, row_number() over (partition by r.qator_id order by r.hajm, r.narx nulls last, r.izoh nulls last, r.id) as rn
          from public.t2_akt_qator r where r.akt_id = v_akt_id) ar on ar.qator_id = xx.qid and ar.rn = xx.rn
  where aq.id = ar.id;
  perform set_config('t2.f2.storno_qatorlar', '', true);

  -- F2 EXACT SOURCE LAW (2026-09-29): summa (generated) endi certified_amount — jami undan.
  update public.t2_akt set hujjat_jami = (select sum(q.summa) from public.t2_akt_qator q where q.akt_id = v_akt_id)
   where id = v_akt_id;

  return v_result || jsonb_build_object('contract', 'CERTIFIED_F2_V2',
    'podval', public._t2_akt_podval_holat_v1(v_akt_id), 'arithmetic_mismatch_soni', (
      select count(*) from public.t2_akt_qator
      where akt_id = v_akt_id and certified_amount is not null
        and certified_quantity is not null and certified_unit_price is not null
        and abs(certified_quantity * certified_unit_price - certified_amount) > 0.005
    ));
end
$function$;

-- t2_aosr_yoz_v2: prod surati (22.12)
CREATE OR REPLACE FUNCTION public.t2_aosr_yoz_v2(p_kompaniya_id bigint, p_obyekt_id bigint, p_malumot jsonb, p_id bigint DEFAULT NULL::bigint, p_kutilgan_versiya integer DEFAULT NULL::integer, p_operation_id uuid DEFAULT NULL::uuid, p_kim text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_komp bigint; v_bordagi integer; v_holat text; v_id bigint; m jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_komissiya jsonb;
begin
  select kompaniya_id into v_komp from t2_obyekt where id = p_obyekt_id;
  if v_komp is null or v_komp <> p_kompaniya_id then
    return jsonb_build_object('ok', false, 'error', 'Obyekt bu kompaniyaga tegishli emas');
  end if;
  if m ? 'tur' and (m->>'tur') not in ('aosr', 'oraliq_qabul', 'sinov', 'ustanovka') then
    return jsonb_build_object('ok', false, 'error', 'tur noto''g''ri');
  end if;
  if m ? 'blank_varianti' and (m->>'blank_varianti') not in ('subpudratchili', 'subpudratchisiz') then
    return jsonb_build_object('ok', false, 'error', 'blank_varianti noto''g''ri');
  end if;
  if m ? 'holat' and (m->>'holat') not in ('yangi', 'tasdiqlangan', 'qogoz') then
    return jsonb_build_object('ok', false, 'error', 'holat noto''g''ri (bekor — alohida amal)');
  end if;
  -- «tasdiqlangan» yozuvchining o'zi bilan QO'YILMAYDI: faqat qarshi tomon qarori (t2_tomon_qaror_v1) o'rnatadi.
  -- Qog'ozda imzolangan bo'lsa — holat = 'qogoz'. (Mavjud tasdiqlangan aktni o'zgarishsiz saqlash mumkin — pastda.)
  if p_id is null and m ? 'holat' and (m->>'holat') = 'tasdiqlangan' then
    return jsonb_build_object('ok', false, 'code', 'TASDIQ_BOSHQA_TOMON',
      'error', 'Tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa — "qogoz")');
  end if;
  v_komissiya := case when m ? 'komissiya' then m->'komissiya' else null end;
  if v_komissiya is not null and jsonb_typeof(v_komissiya) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'komissiya ro''yxat bo''lishi shart');
  end if;

  if p_id is not null then
    select versiya, holat into v_bordagi, v_holat from t2_aosr where id = p_id and obyekt_id = p_obyekt_id for update;
    if v_bordagi is null then
      return jsonb_build_object('ok', false, 'error', 'Akt topilmadi');
    end if;
    if p_kutilgan_versiya is null or p_kutilgan_versiya <> v_bordagi then
      return jsonb_build_object('ok', false, 'sabab', 'versiya',
        'bordagi_versiya', v_bordagi, 'siz_yuborgan', p_kutilgan_versiya);
    end if;
    if m ? 'holat' and (m->>'holat') = 'tasdiqlangan' and v_holat is distinct from 'tasdiqlangan' then
      return jsonb_build_object('ok', false, 'code', 'TASDIQ_BOSHQA_TOMON',
        'error', 'Tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa — "qogoz")');
    end if;
    -- Qarshi tomonga yuborilgan va qaror kutilayotgan akt tahrirlanmaydi (butunlik xeshi buzilmasin): avval qaytarib oling.
    if exists (select 1 from t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = p_id and q.holat in ('yuborilgan','ko_rilmoqda')) then
      return jsonb_build_object('ok', false, 'code', 'TAQDIMDA',
        'error', 'Akt qarshi tomonga yuborilgan, qaror kutilmoqda — tahrirlashdan oldin yuborishni qaytarib oling');
    end if;
    update t2_aosr set
      tur               = case when m ? 'tur' then m->>'tur' else tur end,
      raqam             = case when m ? 'raqam' then nullif(m->>'raqam', '') else raqam end,
      sana              = case when m ? 'sana' then (m->>'sana')::date else sana end,
      ish_nomi          = case when m ? 'ish_nomi' then m->>'ish_nomi' else ish_nomi end,
      ish_tavsifi       = case when m ? 'ish_tavsifi' then m->>'ish_tavsifi' else ish_tavsifi end,
      boshlanish_sana   = case when m ? 'boshlanish_sana' then (m->>'boshlanish_sana')::date else boshlanish_sana end,
      tugash_sana       = case when m ? 'tugash_sana' then (m->>'tugash_sana')::date else tugash_sana end,
      bajarilgan        = case when m ? 'bajarilgan' then m->>'bajarilgan' else bajarilgan end,
      blank_varianti    = case when m ? 'blank_varianti' then m->>'blank_varianti' else blank_varianti end,
      loyiha_tashkiloti = case when m ? 'loyiha_tashkiloti' then m->>'loyiha_tashkiloti' else loyiha_tashkiloti end,
      loyiha_hujjati    = case when m ? 'loyiha_hujjati' then m->>'loyiha_hujjati' else loyiha_hujjati end,
      materiallar       = case when m ? 'materiallar' then m->>'materiallar' else materiallar end,
      chetlanishlar     = case when m ? 'chetlanishlar' then m->>'chetlanishlar' else chetlanishlar end,
      keyingi_ishlar    = case when m ? 'keyingi_ishlar' then m->>'keyingi_ishlar' else keyingi_ishlar end,
      komissiya         = coalesce(v_komissiya, komissiya),
      izoh              = case when m ? 'izoh' then m->>'izoh' else izoh end,
      holat             = case when m ? 'holat' then m->>'holat' else holat end,
      versiya = versiya + 1, yangilandi = now()
    where id = p_id;
    return jsonb_build_object('ok', true, 'id', p_id, 'versiya', v_bordagi + 1, 'takror', false);
  end if;

  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'error', 'operation_id majburiy');
  end if;
  select id into v_id from t2_aosr where operation_id = p_operation_id;
  if v_id is not null then
    return jsonb_build_object('ok', true, 'id', v_id, 'takror', true);
  end if;

  insert into t2_aosr (kompaniya_id, obyekt_id, tur, raqam, sana, ish_nomi, ish_tavsifi,
    boshlanish_sana, tugash_sana, bajarilgan, blank_varianti, loyiha_tashkiloti, loyiha_hujjati,
    materiallar, chetlanishlar, keyingi_ishlar, komissiya, izoh, holat, operation_id, manba, kim)
  values (v_komp, p_obyekt_id, coalesce(m->>'tur', 'aosr'), nullif(m->>'raqam', ''), (m->>'sana')::date,
    m->>'ish_nomi', m->>'ish_tavsifi', (m->>'boshlanish_sana')::date, (m->>'tugash_sana')::date,
    m->>'bajarilgan', coalesce(m->>'blank_varianti', 'subpudratchisiz'), m->>'loyiha_tashkiloti',
    m->>'loyiha_hujjati', m->>'materiallar', m->>'chetlanishlar', m->>'keyingi_ishlar',
    coalesce(v_komissiya, '[]'::jsonb), m->>'izoh', coalesce(m->>'holat', 'yangi'),
    p_operation_id, 'frontend', p_kim)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'versiya', 1, 'takror', false);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Bu obyektda shu raqamli akt allaqachon bor');
  when invalid_datetime_format or datetime_field_overflow then
    return jsonb_build_object('ok', false, 'error', 'Sana noto''g''ri');
end;
$function$;

do $post$
declare v_n int;
begin
  select count(*) into v_n from _himoya_acl a join pg_proc p on p.oid = a.oid
   where p.proacl::text is not distinct from a.acl and p.proowner = a.proowner
     and p.prosecdef = a.prosecdef and p.proconfig::text is not distinct from a.cfg;
  if v_n <> 4 then
    raise exception 'HIMOYA_TUZATISH_ROLLBACK: grant/ega/security/search_path o''zgarib qoldi (% / 4 mos)', v_n;
  end if;
end $post$;

-- Migratsiya t2_fakt_yoz_v2 izohiga ulagan qo'shimchani kesish (eski izoh aynan tiklanadi; izoh bo'lmagan bo'lsa - NULL).
do $izoh$
declare v_s text := obj_description('public.t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)'::regprocedure, 'pg_proc');
        v_i int := position('[himoya_tuzatish_20270212013900]' in coalesce(v_s, ''));
begin
  if v_i > 0 then
    v_s := nullif(rtrim(left(v_s, v_i - 1), ' '), '');
    execute format('comment on function public.t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text) is %L', v_s);
  end if;
end $izoh$;

commit;
