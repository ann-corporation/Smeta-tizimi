-- Jonli (prod) funksiya tanalari, pg_get_functiondef surati 22.12.2026 (supabase/baseline/funksiyalar dan aynan nusxa).
-- Faqat f2-qaror-pglite.mjs uchun: 20270212014400 yamog'i shu tanalarga (va 20270212013900 dagi t2_akt_yarat_v2 ga) qo'llanadi.
-- Real ma'lumot yo'q (faqat kod). Migratsiya EMAS.

-- public.t2_son(v text)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public.t2_son(v text)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
declare s text; m text;
begin
  s := btrim(coalesce(v,''));
  if s = '' then return null; end if;
  s := replace(s, chr(160), '');
  s := regexp_replace(s, '[[:space:]]', '', 'g');
  s := replace(s, ',', '.');
  -- Extract the FIRST well-formed numeric token instead of stripping
  -- non-numeric characters and gluing the survivors together -- the old
  -- strip-and-concatenate approach silently corrupted values like '10,5 м3'
  -- (an ordinary cubic-meter volume) into 10.53 (the '3' from 'м3' glued
  -- onto the end). (?:...) is a NON-capturing group -- substring(from
  -- pattern) returns the last CAPTURING group's content when the pattern
  -- has one, not the overall match, which silently returned NULL for every
  -- exponent-less number during testing until this was made non-capturing.
  m := substring(s from '[+-]?[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?');
  if m is null or m = '' or m = '.' then return null; end if;
  return m::numeric;
exception when others then return null;
end $function$;

-- public._t2_f2_storno_qatormi(x jsonb)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_storno_qatormi(x jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(x->'raw_snapshot'->>'source', '') = 'storno' or nullif(x->>'manba_akt_qator_id', '') is not null
$function$;

-- public._t2_f2_storno_manba_qator(x jsonb)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_storno_manba_qator(x jsonb)
 RETURNS bigint
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select case when coalesce(nullif(x->>'manba_akt_qator_id', ''), x->'raw_snapshot'->>'manba_akt_qator_id', '') ~ '^[1-9][0-9]{0,17}$'
              then coalesce(nullif(x->>'manba_akt_qator_id', ''), x->'raw_snapshot'->>'manba_akt_qator_id')::bigint end
$function$;

-- public._t2_f2_takror_xato(p_qatorlar jsonb)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_takror_xato(p_qatorlar jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (
           select 1 from jsonb_array_elements(p_qatorlar) x
            where not public._t2_f2_storno_qatormi(x)
            group by x->>'qator_id' having count(*) > 1)
      or exists (
           select 1 from jsonb_array_elements(p_qatorlar) x
            where public._t2_f2_storno_qatormi(x)
            group by x->>'qator_id', coalesce(x->'raw_snapshot'->>'stornoOf', '')
           having count(*) filter (where public._t2_f2_storno_manba_qator(x) is null) > 1
               or (count(*) filter (where public._t2_f2_storno_manba_qator(x) is null) = 1 and count(*) > 1)
               or count(distinct public._t2_f2_storno_manba_qator(x)) < count(public._t2_f2_storno_manba_qator(x)))
$function$;

-- public._t2_f2_qator_kesish_v1(p_obyekt_id bigint, p_oy date, p_qatorlar jsonb, p_akt_id bigint)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_qator_kesish_v1(p_obyekt_id bigint, p_oy date, p_qatorlar jsonb, p_akt_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object('akt_ids', to_jsonb(array_agg(distinct aq.akt_id)), 'qator_ids', to_jsonb(array_agg(distinct aq.qator_id)))
    from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
   where a.tur = 'f2' and a.holat = 'qoralama' and a.obyekt_id = p_obyekt_id
     and date_trunc('month', a.oy) = date_trunc('month', p_oy)
     and a.id is distinct from p_akt_id
     and coalesce(aq.raw_snapshot->>'source', '') <> 'storno'
     and aq.qator_id in (select (x->>'qator_id')::bigint from jsonb_array_elements(p_qatorlar) x
                          where nullif(x->>'qator_id', '') is not null and coalesce(x->'raw_snapshot'->>'source', x->>'source', '') <> 'storno')
  having count(*) > 0
$function$;

-- public._t2_f2_storno_manba_xato(p_qatorlar jsonb, p_obyekt_id bigint, p_kompaniya_id bigint)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_storno_manba_xato(p_qatorlar jsonb, p_obyekt_id bigint, p_kompaniya_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_agg(s.qid order by s.n)
    from (
      select x->>'qator_id' as qid, e.n,
             coalesce(
               case when coalesce(x->'raw_snapshot'->>'stornoOf', '') ~ '^[1-9][0-9]{0,17}$' then (x->'raw_snapshot'->>'stornoOf')::bigint end,
               (select aq.akt_id from public.t2_akt_qator aq where aq.id = public._t2_f2_storno_manba_qator(x))) as manba
        from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)
       where public._t2_f2_storno_qatormi(x)) s
   where not exists (
     select 1 from public.t2_akt a
      where a.id = s.manba and a.obyekt_id = p_obyekt_id and coalesce(a.kompaniya_id, p_kompaniya_id) = p_kompaniya_id
        and a.tur = 'f2' and a.holat = 'tasdiqlangan' and coalesce(a.lifecycle_status, 'approved') = 'approved')
$function$;

-- public._t2_f2_storno_qator_xato(p_qatorlar jsonb, p_obyekt_id bigint)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_storno_qator_xato(p_qatorlar jsonb, p_obyekt_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_agg(jsonb_build_object('qator_id', s.qid, 'tartib', s.n, 'manba_akt_qator_id', s.m) order by s.n)
    from (
      select (x->>'qator_id')::bigint as qid, e.n, public._t2_f2_storno_manba_qator(x) as m,
             case when coalesce(x->'raw_snapshot'->>'stornoOf', '') ~ '^[1-9][0-9]{0,17}$' then (x->'raw_snapshot'->>'stornoOf')::bigint end as sof,
             case when coalesce(x->>'certified_quantity', '') ~ '^\s*-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?\s*$' then (x->>'certified_quantity')::numeric end as h,
             case when coalesce((x->>'price_intentionally_absent')::boolean, false) then null
                  when coalesce(x->>'certified_unit_price', '') ~ '^\s*-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?\s*$' then (x->>'certified_unit_price')::numeric end as p
        from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)
       where public._t2_f2_storno_qatormi(x)) s
   where not exists (
     select 1 from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
      where aq.qator_id = s.qid
        and (s.m is not null or s.sof is not null)
        and (s.m is null or aq.id = s.m)
        and (s.sof is null or aq.akt_id = s.sof)
        and a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and coalesce(a.lifecycle_status, 'approved') = 'approved'
        and s.h is not null and s.h <> 0
        and sign(s.h) = -sign(coalesce(aq.certified_quantity, aq.hajm))
        and abs(s.h) <= abs(coalesce(aq.certified_quantity, aq.hajm)) + 0.000001
        and ((s.p is null and coalesce(aq.certified_unit_price, aq.narx) is null)
             or abs(s.p - coalesce(aq.certified_unit_price, aq.narx)) <= 0.01))
$function$;

-- public._t2_f2_almashtirilgan_oddiy(p_qatorlar jsonb)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_almashtirilgan_oddiy(p_qatorlar jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_agg(distinct q.id)
    from jsonb_array_elements(p_qatorlar) x
    join public.t2_qator q on q.id = (x->>'qator_id')::bigint
   where not public._t2_f2_storno_qatormi(x)
     and (q.versiya_holat = 'almashtirilgan'
          or (coalesce(nullif(x->>'certified_quantity', '')::numeric, 0) > 0
              and q.tur in ('bl', 'rs', 'mat', 'ob') and coalesce(q.versiya_holat, 'faol') = 'faol'
              and (exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.id)
                   or (q.tur in ('rs', 'mat', 'ob') and exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.ota_id)))
              and public.t2_zamena_yopilgan_v1(q.id)))
$function$;

-- public._t2_f2_storno_ruxsat(p_qatorlar jsonb)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public._t2_f2_storno_ruxsat(p_qatorlar jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(',' || string_agg(t.qid, ',') || ',', '')
    from (select x->>'qator_id' as qid from jsonb_array_elements(p_qatorlar) x
           group by x->>'qator_id' having bool_and(public._t2_f2_storno_qatormi(x))) t
$function$;

-- public.t2_akt_yarat(p_obyekt_id bigint, p_tur text, p_oy date, p_qatorlar jsonb, p_raqam text, p_operation_id uuid, p_manba text, p_kim text, p_majburiy boolean)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public.t2_akt_yarat(p_obyekt_id bigint, p_tur text, p_oy date, p_qatorlar jsonb, p_raqam text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_manba text DEFAULT 'frontend'::text, p_kim text DEFAULT NULL::text, p_majburiy boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_akt_id bigint; v_bor bigint; v_komp bigint;
  v_jami numeric; v_soni int; v_narxsiz int; v_buzilish jsonb;
  v_ogoh_soni int := 0; v_izoh text; v_rev bigint; v_actor bigint;
begin
  if p_operation_id is not null then
    -- Bir xil operation_id bir vaqtda ikki marta kelsa ketma-ket bajariladi: ikkinchisi birinchisi commit qilgandan
    -- keyin pastdagi tekshiruvda uni ko'radi (takror), unique_violation olmaydi.
    perform pg_advisory_xact_lock(hashtextextended('t2_akt_yarat:' || p_operation_id::text, 0));
    select id into v_bor from t2_akt where operation_id = p_operation_id;
    if found then
      return jsonb_build_object('ok',true,'takror',true,'akt_id',v_bor,
        'izoh','Bu operatsiya allaqachon bajarilgan — yangi hujjat yaratilmadi.');
    end if;
  end if;
  if p_tur not in ('fakt','f2') then
    return jsonb_build_object('ok',false,'sabab','tur',
      'xabar','tur faqat «fakt» yoki «f2» bo''ladi, berilgani: '||coalesce(p_tur,'(bo''sh)'));
  end if;
  if p_oy is null then
    return jsonb_build_object('ok',false,'sabab','oy','xabar','Oy ko''rsatilmagan');
  end if;
  if p_qatorlar is null or jsonb_array_length(p_qatorlar)=0 then
    return jsonb_build_object('ok',false,'sabab','bosh','xabar','Hujjatda bironta qator yo''q');
  end if;
  select kompaniya_id into v_komp from t2_obyekt where id=p_obyekt_id;
  if not found then
    return jsonb_build_object('ok',false,'sabab','obyekt','xabar','Obyekt topilmadi: '||p_obyekt_id);
  end if;

  v_actor := (regexp_match(coalesce(p_kim,''), '^actor:(\d+)$'))[1]::bigint;
  perform public.t2_smeta_baseline_kafolat_v1(p_obyekt_id, v_actor);
  select id into v_rev from public.t2_smeta_revision where obyekt_id = p_obyekt_id order by seq desc limit 1;

  drop table if exists _kir;
  create temp table _kir on commit drop as
  select (x->>'qator_id')::bigint qator_id, t2_son(x->>'hajm') hajm,
         case when x ? 'narx' then t2_son(x->>'narx') end narx_kir,
         coalesce((x->>'narx_yoq')::boolean, false) narx_yoq,
         nullif(btrim(coalesce(x->>'narx_manba','')),'') narx_manba_kir,
         case when x ? 'actual_narx' then t2_son(x->>'actual_narx') end actual_kir,
         nullif(x->>'narx_manba_id','')::bigint narx_manba_id_kir,
         nullif(btrim(coalesce(x->>'narx_izoh','')),'') narx_izoh_kir,
         nullif(btrim(coalesce(x->>'izoh','')),'') izoh,
         -- T2-FAKT-F2-RS-001: «Fakt = F2» qatorma-qator nusxa — manba F2 akt qatori va uning aynan summasi
         -- (faqat t2_fakt_yoz_v2 manbadan to'ldiradi; boshqa chaqiruvchilar bu kalitlarni yubormaydi).
         nullif(x->>'manba_akt_qator_id','')::bigint manba_akt_qator_id_kir,
         case when x ? 'summa_aynan' then t2_son(x->>'summa_aynan') end summa_aynan_kir
  from jsonb_array_elements(p_qatorlar) x;

  if exists (select 1 from _kir k left join t2_qator q
             on q.id=k.qator_id and q.obyekt_id=p_obyekt_id where q.id is null) then
    return jsonb_build_object('ok',false,'sabab','qator',
      'xabar','Ba''zi qatorlar bu obyektga tegishli emas',
      'qatorlar',(select jsonb_agg(k.qator_id) from _kir k left join t2_qator q
                  on q.id=k.qator_id and q.obyekt_id=p_obyekt_id where q.id is null));
  end if;
  if exists (select 1 from _kir where hajm is null) then
    return jsonb_build_object('ok',false,'sabab','hajm',
      'xabar','Ba''zi qatorlarda hajm son emas',
      'qatorlar',(select jsonb_agg(qator_id) from _kir where hajm is null));
  end if;

  select jsonb_agg(jsonb_build_object('qator_id',t.qator_id,'nom',t.nom,
           'bor',t.bor,'qoshilmoqda',t.qosh,'chegara',t.chegara))
    into v_buzilish
  from (select k.qator_id, h.nom,
               case when p_tur='fakt' then h.fakt_hajm else h.f2_hajm end bor,
               k.hajm qosh,
               case when p_tur='fakt' then h.smeta_hajm else h.fakt_hajm end chegara
        from _kir k join t2_qator_holat h on h.id=k.qator_id and h.obyekt_id=p_obyekt_id) t
  where t.chegara is not null
    and (abs(t.bor+t.qosh) > abs(t.chegara)+0.000001 or (t.bor+t.qosh)*t.chegara < 0);

  v_ogoh_soni := coalesce(jsonb_array_length(v_buzilish), 0);

  begin
    insert into t2_akt (obyekt_id,kompaniya_id,tur,raqam,oy,holat,operation_id,manba,kim,revision_id)
    values (p_obyekt_id,v_komp,p_tur,p_raqam,date_trunc('month',p_oy)::date,
            'qoralama',p_operation_id,p_manba,p_kim,v_rev)
    returning id into v_akt_id;
  exception when unique_violation then
    -- Zaxira: agar poyga baribir bo'lsa va to'qnashuv operation_id bo'yicha bo'lsa — saqlangan natijani qaytaramiz.
    if p_operation_id is not null then
      select id into v_bor from t2_akt where operation_id = p_operation_id;
      if found then
        return jsonb_build_object('ok',true,'takror',true,'akt_id',v_bor,
          'izoh','Bu operatsiya allaqachon bajarilgan — yangi hujjat yaratilmadi.');
      end if;
    end if;
    raise;
  end;

  insert into t2_akt_qator (akt_id,qator_id,obyekt_id,kompaniya_id,hajm,narx,izoh,
                            baseline_narx,baseline_summa,actual_narx,narx_manba,narx_manba_id,narx_izoh,revision_id,
                            manba_akt_qator_id,certified_amount)
  select v_akt_id,k.qator_id,p_obyekt_id,v_komp,k.hajm,
         case when k.narx_yoq then null else coalesce(k.narx_kir,q.narx) end,
         k.izoh,
         q.narx,
         case when k.hajm is not null and q.narx is not null then k.hajm * q.narx end,
         k.actual_kir,
         coalesce(k.narx_manba_kir,
                  case when k.actual_kir is not null then 'qol_nomalum'
                       when k.narx_yoq then 'smeta'
                       when k.narx_kir is not null and q.narx is not null and k.narx_kir <> q.narx then 'qol_nomalum'
                       else 'smeta' end),
         k.narx_manba_id_kir,
         k.narx_izoh_kir,
         v_rev,
         k.manba_akt_qator_id_kir,
         case when k.manba_akt_qator_id_kir is not null then k.summa_aynan_kir end
  from _kir k join t2_qator q on q.id=k.qator_id;

  select count(*),count(*) filter (where summa is null),sum(summa)
    into v_soni,v_narxsiz,v_jami from t2_akt_qator where akt_id=v_akt_id;
  update t2_akt set hujjat_jami=v_jami where id=v_akt_id;

  if v_ogoh_soni > 0 then
    v_izoh := v_ogoh_soni || ' qatorda ' ||
              case when p_tur='fakt' then 'FAKT smetadan' else 'Ф2 FAKTdan' end ||
              ' oshadi — tekshiring';
    update t2_akt set izoh = coalesce(izoh||' | ','') || v_izoh where id = v_akt_id;
  end if;

  return jsonb_build_object('ok',true,'takror',false,'akt_id',v_akt_id,'tur',p_tur,
    'holat','qoralama','oy',to_char(date_trunc('month',p_oy),'YYYY-MM'),'revision_id',v_rev,
    'qator_soni',v_soni,'narxsiz',v_narxsiz,'jami',v_jami,
    'toliq',(v_narxsiz=0),
    'ogohlantirish',v_buzilish,
    'ogohlantirish_soni',v_ogoh_soni,
    'izoh', trim(both ' |' from
      case when v_narxsiz>0 then v_narxsiz||' qatorda narx yo''q — JAMI TO''LIQ EMAS.' else '' end
      || case when v_ogoh_soni>0 then ' | '||v_izoh else '' end
      || case when v_narxsiz=0 and v_ogoh_soni=0 then 'Barcha qator narxlangan, ogohlantirish yo''q.' else '' end));
end $function$;

-- public.t2_f2_qoralama_yangila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_kutilgan_versiya integer, p_qatorlar jsonb, p_operation_id uuid, p_manba text)
-- snapshot of production pg_get_functiondef; not a migration
CREATE OR REPLACE FUNCTION public.t2_f2_qoralama_yangila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_kutilgan_versiya integer, p_qatorlar jsonb, p_operation_id uuid, p_manba text DEFAULT 'frontend_v2'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET work_mem TO '16MB'
AS $function$
declare
  v_akt public.t2_akt%rowtype; v_prev jsonb; v_request text; v_rev bigint; v_eski jsonb; v_natija jsonb;
  v_soni int; v_narxsiz int; v_buzilish jsonb; v_ogoh int; v_xato jsonb; v_otish jsonb; v_raddan boolean := false;
  v_eski_soni int; v_tartib_buzildi boolean; v_eski2 jsonb; v_eski_soni2 int;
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

  select id into v_rev from public.t2_smeta_revision where obyekt_id = v_akt.obyekt_id order by seq desc limit 1;
  -- 20270212002600: faqat O'ZGARGAN qatorlar yoziladi (avval: hammasi DELETE + INSERT). Versiya guard uchun storno ruxsati shu tranzaksiyada.
  perform set_config('t2.f2.storno_qatorlar', public._t2_f2_storno_ruxsat(p_qatorlar), true);
  -- Qatorlar tartibi (akt_qator.id bo'yicha o'qiladi): o'zgarmaydigan yo'l faqat payload tartibi saqlangan id tartibiga mos bo'lsa:
  -- mavjud qatorlar payloadda id o'sish tartibida va yangi qatorlar faqat oxirida. Aks holda - avvalgi to'liq DELETE + INSERT (id lar payload tartibida).
  select exists (
    select 1 from (
      select z.id, max(z.id) over w as pmax, bool_or(z.id is null) over w as pyangi
        from (select p.n, ex.id from (select e.n, (e.x->>'qator_id')::bigint as qid,
                     row_number() over (partition by (e.x->>'qator_id')::bigint order by e.n) as rn
                from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)) p
              left join (select aq.id, aq.qator_id, row_number() over (partition by aq.qator_id order by aq.id) as rn
                           from public.t2_akt_qator aq where aq.akt_id = p_akt_id) ex on ex.qator_id = p.qid and ex.rn = p.rn) z
      window w as (order by z.n rows between unbounded preceding and 1 preceding)
    ) q where q.id is not null and (q.id < q.pmax or q.pyangi)
  ) into v_tartib_buzildi;
  if v_tartib_buzildi then
    select coalesce(jsonb_agg(to_jsonb(aq) order by aq.id), '[]'::jsonb) into v_eski from public.t2_akt_qator aq where aq.akt_id = p_akt_id;
    v_eski_soni := jsonb_array_length(v_eski);
    delete from public.t2_akt_qator where akt_id = p_akt_id;
  end if;
  with y as materialized (
    select e.n, q.id as qator_id, row_number() over (partition by q.id order by e.n) as rn,
           (e.x->>'certified_quantity')::numeric as hajm,
           case when f.nx then null else (e.x->>'certified_unit_price')::numeric end as narx,
           nullif(btrim(coalesce(e.x->>'izoh', '')), '') as izoh,
           q.narx as baseline_narx,
           case when q.narx is not null then (e.x->>'certified_quantity')::numeric * q.narx end as baseline_summa,
           case when f.nx then 'smeta'
                when q.narx is not null and (e.x->>'certified_unit_price')::numeric <> q.narx then 'qol_nomalum' else 'smeta' end as narx_manba,
           (e.x->>'certified_quantity')::numeric as certified_quantity,
           case when f.nx then null else (e.x->>'certified_unit_price')::numeric end as certified_unit_price,
           case when f.nx then null else (e.x->>'certified_amount')::numeric end as certified_amount,
           nullif(e.x->>'certified_source_hash', '') as certified_source_hash,
           coalesce(e.x->'raw_snapshot', e.x) as raw_snapshot,
           case when f.nx then 'price_intentionally_absent' else 'source_certified' end as provenance_status,
           (b.r->>'basis_line_id')::bigint as reference_basis_line_id,
           (b.r->>'approved_price')::numeric as basis_approved_price_snapshot
      from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)
      cross join lateral (select coalesce((e.x->>'price_intentionally_absent')::boolean, false) as nx) f
      join public.t2_qator q on q.id = (e.x->>'qator_id')::bigint
      cross join lateral (select public.t2_price_basis_resolve_v1(q.id, current_date) as r) b
  ), ex as materialized (
    select aq.*, row_number() over (partition by aq.qator_id order by aq.id) as rn
      from public.t2_akt_qator aq where aq.akt_id = p_akt_id
  ), ozg as materialized (
    select ex.id, ex.qator_id, ex.rn, to_jsonb(ex) - 'rn' as eski
      from ex join y on y.qator_id = ex.qator_id and y.rn = ex.rn
     where (ex.obyekt_id, ex.kompaniya_id, ex.hajm, ex.narx, ex.izoh, ex.baseline_narx, ex.baseline_summa, ex.narx_manba, ex.revision_id,
            ex.certified_quantity, ex.certified_unit_price, ex.certified_amount, ex.certified_source_hash, ex.raw_snapshot, ex.provenance_status,
            ex.reference_basis_line_id, ex.basis_approved_price_snapshot,
            ex.actual_narx, ex.narx_manba_id, ex.narx_izoh, ex.change_type, ex.replaces_line_id, ex.manba_akt_qator_id)
           is distinct from
           (v_akt.obyekt_id, v_akt.kompaniya_id, y.hajm, y.narx, y.izoh, y.baseline_narx, y.baseline_summa, y.narx_manba, v_rev,
            y.certified_quantity, y.certified_unit_price, y.certified_amount, y.certified_source_hash, y.raw_snapshot, y.provenance_status,
            y.reference_basis_line_id, y.basis_approved_price_snapshot,
            null::numeric, null::bigint, null::text, null::text, null::bigint, null::bigint)
  ), ketdi as materialized (
    select ex.id, to_jsonb(ex) - 'rn' as eski
      from ex where not exists (select 1 from y where y.qator_id = ex.qator_id and y.rn = ex.rn)
  ), d as (
    delete from public.t2_akt_qator aq where aq.id in (select id from ketdi) returning 1
  ), u as (
    update public.t2_akt_qator aq set
           obyekt_id = v_akt.obyekt_id, kompaniya_id = v_akt.kompaniya_id, hajm = y.hajm, narx = y.narx, izoh = y.izoh,
           baseline_narx = y.baseline_narx, baseline_summa = y.baseline_summa, narx_manba = y.narx_manba, revision_id = v_rev,
           certified_quantity = y.certified_quantity, certified_unit_price = y.certified_unit_price, certified_amount = y.certified_amount,
           certified_source_hash = y.certified_source_hash, raw_snapshot = y.raw_snapshot, provenance_status = y.provenance_status,
           reference_basis_line_id = y.reference_basis_line_id, basis_approved_price_snapshot = y.basis_approved_price_snapshot,
           actual_narx = null, narx_manba_id = null, narx_izoh = null, change_type = null, replaces_line_id = null, manba_akt_qator_id = null
      from ozg join y on y.qator_id = ozg.qator_id and y.rn = ozg.rn
     where aq.id = ozg.id
    returning 1
  ), i as (
    insert into public.t2_akt_qator (akt_id, qator_id, obyekt_id, kompaniya_id, hajm, narx, izoh, baseline_narx, baseline_summa,
                                     narx_manba, revision_id, certified_quantity, certified_unit_price, certified_amount,
                                     certified_source_hash, raw_snapshot, provenance_status, reference_basis_line_id, basis_approved_price_snapshot)
    select p_akt_id, y.qator_id, v_akt.obyekt_id, v_akt.kompaniya_id, y.hajm, y.narx, y.izoh, y.baseline_narx, y.baseline_summa,
           y.narx_manba, v_rev, y.certified_quantity, y.certified_unit_price, y.certified_amount,
           y.certified_source_hash, y.raw_snapshot, y.provenance_status, y.reference_basis_line_id, y.basis_approved_price_snapshot
      from y where not exists (select 1 from ex where ex.qator_id = y.qator_id and ex.rn = y.rn)
     order by y.n
    returning 1
  )
  select coalesce((select jsonb_agg(z.eski order by z.id) from (select id, eski from ozg union all select id, eski from ketdi) z), '[]'::jsonb),
         (select count(*) from ex)::int
    into v_eski2, v_eski_soni2
   where (select count(*) from d) >= 0 and (select count(*) from u) >= 0 and (select count(*) from i) >= 0;
  if not v_tartib_buzildi then v_eski := v_eski2; v_eski_soni := v_eski_soni2; end if;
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
    format('akt=%s eski=%s yangi=%s', p_akt_id, v_eski_soni, v_soni), 'actor:' || p_actor_id, null);
  v_natija := jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'holat', 'qoralama', 'qator_soni', v_soni, 'narxsiz', v_narxsiz,
    'eski_qator_soni', v_eski_soni, 'ogohlantirish', v_buzilish, 'ogohlantirish_soni', coalesce(v_ogoh, 0),
    'versiya', (select versiya from public.t2_akt where id = p_akt_id), 'rad_etilgandan_qaytdi', v_raddan,
    'narxsiz_avto', public._t2_f2_narxsiz_avto_soni(p_akt_id), 'contract', 'CERTIFIED_F2_V2',
    'resurs_tushgan_soni', public._t2_f2_resurs_tushgan_soni_v1(p_akt_id),
    'resurs_tushgan', public._t2_f2_resurs_tushgan_v1(p_akt_id, 50));
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'f2_qoralama_yangila', v_natija || jsonb_build_object('_request', v_request, 'eski_qatorlar', v_eski));
  return v_natija;
end $function$;

