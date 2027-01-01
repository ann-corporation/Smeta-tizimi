-- 20270302110000 - SUBPUDRAT 2-bosqich (server): qo'shimcha kelishuv, hisob-kitob (ikki tomon), rekvizit, to'lov muddati, shartnoma bog'i,
-- bosh pudratchining o'z xarajat bahosi. Qo'shimcha (additive): 20270301110000 funksiyalari va mavjud aktlarning pul hisobi O'ZGARMAYDI.
-- Qo'llanmagan: faqat fayl. Oldingi shart: 20270301110000 va 20270301180000 (t2_bux_tolov_muddat).
-- Qo'shimcha kelishuv = qamrovning navbatdagi versiyasi (t2_sub_qamrov_versiya): imzodan keyin holat 'yuborilgan' -> 'qabul' | 'rad' | 'eskirdi'.
begin;
set local lock_timeout = '5s';

alter table public.t2_sub_qamrov add column if not exists bp_xarajat numeric;
comment on column public.t2_sub_qamrov.bp_xarajat is 'Bosh pudratchining shu subpudrat bo''yicha o''z xarajat bahosi (qo''lda, QQS siz). NULL = kiritilmagan. Subpudratchiga berilmaydi.';

-- Qabul/yuborilgan hajmdan past tushmaslik va aktli qatorda narx himoyasi. NULL = mumkin, aks holda {code, qator_id}.
-- Ko'zgu obyekt: ajratilgan hajm shartnoma hajmi — jami fakt undan oshmaydi (kamaytiruvchi tuzatish doim o'tadi).
create or replace function public._t2_sub_oyna_fakt_chegara_v1()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_limit numeric; v_jami numeric;
begin
  if coalesce(new.hajm, 0) <= 0 then return null; end if;
  if not exists (select 1 from public.t2_sub_topshiriq t where t.oyna_qator_id = new.qator_id) then return null; end if;
  if not exists (select 1 from public.t2_akt a where a.id = new.akt_id and a.tur = 'fakt') then return null; end if;
  select q.hajm into v_limit from public.t2_qator q where q.id = new.qator_id and q.versiya_holat = 'faol' for update;
  if v_limit is null then return null; end if;
  select coalesce(sum(aq.hajm), 0) into v_jami from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
   where aq.qator_id = new.qator_id and a.tur = 'fakt' and a.holat is distinct from 'bekor';
  if v_jami > v_limit + 0.000001 then
    raise exception 'SUB_OYNA_OSHDI: kelishilgan hajmdan ortiq fakt yozilmaydi (qo''shimcha kelishuv kerak)' using errcode = 'P0001';
  end if;
  return null;
end $$;
revoke all on function public._t2_sub_oyna_fakt_chegara_v1() from public, anon, authenticated;
drop trigger if exists t2_sub_oyna_fakt_chegara_trg on public.t2_akt_qator;
create constraint trigger t2_sub_oyna_fakt_chegara_trg after insert or update of hajm on public.t2_akt_qator
  deferrable initially deferred for each row execute function public._t2_sub_oyna_fakt_chegara_v1();

create or replace function public._t2_sub_qk_tekshir_v1(p_qamrov_id bigint, p_yangi jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t record; e jsonb; v_hajm numeric; v_bola integer;
begin
  for t in select x.id, x.qator_id, x.narx, x.oyna_qator_id from public.t2_sub_topshiriq x where x.qamrov_id = p_qamrov_id and x.holat = 'faol' loop
    select v.value into e from jsonb_array_elements(p_yangi) v where (v.value->>'qator_id')::bigint = t.qator_id;
    select coalesce(sum(l.hajm), 0) into v_hajm from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id
     where l.topshiriq_id = t.id and s.holat in ('yuborilgan', 'qabul');
    if v_hajm > coalesce((e->>'hajm')::numeric, 0) + 0.000001 then
      return jsonb_build_object('code', 'QK_QABULDAN_KAM', 'qator_id', t.qator_id, 'hajm', v_hajm);
    end if;
    if e is null then continue; end if;
    -- Eski (F-2 siz) akt jami hajm x narx bo'lgani uchun bunday qatorda narx o'zgarmaydi.
    if (e->>'ish_narx')::numeric is distinct from t.narx and exists (
         select 1 from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id
          where l.topshiriq_id = t.id and s.holat in ('yuborilgan', 'qabul') and s.summa_qqs_siz is null) then
      return jsonb_build_object('code', 'QK_NARX_AKTLI', 'qator_id', t.qator_id);
    end if;
    select count(*) into v_bola from public.t2_sub_qamrov m cross join lateral jsonb_each(m.oyna_xarita) x
     where m.id = p_qamrov_id and x.value->>'ota' = t.oyna_qator_id::text;
    if v_bola <> jsonb_array_length(e->'bolalar') then
      return jsonb_build_object('code', 'SMETA_OZGARGAN', 'qator_id', t.qator_id);
    end if;
  end loop;
  return null;
end $$;

create or replace function public._t2_sub_qk_xato_v1(p jsonb)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', false, 'code', p->>'code', 'error', case p->>'code'
      when 'QK_QABULDAN_KAM' then 'Hajm yuborilgan yoki qabul qilingan hajmdan past bo''lmaydi'
      when 'QK_NARX_AKTLI' then 'Akti yuborilgan qatorning narxi o''zgarmaydi'
      else 'Smeta yoki obyekt tarkibi o''zgargan - qayta tuzing' end,
    'qatorlar', jsonb_build_array(jsonb_build_object('qator_id', p->'qator_id', 'sabab', p->>'code', 'qolgan_hajm', p->'hajm')))
$$;

-- Qo'shimcha kelishuv taklifi (ikki tomondan). p_qatorlar = kelishuvdan keyingi TO'LIQ ro'yxat [{qator_id, hajm?, narx?}].
-- O'zgarmagan qatorlar joriy versiyadan AYNAN ko'chiriladi (narx smeta o'zgarsa ham siljimaydi). SP qator qo'sha olmaydi.
create or replace function public.t2_sub_qamrov_qk_yubor_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint, p_versiya integer, p_qatorlar jsonb,
  p_param jsonb default null, p_izoh text default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.t2_sub_qamrov; v public.t2_sub_qamrov_versiya; v_bp boolean; v_param jsonb; v_x text; v_yax boolean; v_kir jsonb; v_b jsonb; v_yangi jsonb;
  v_bad jsonb; v_raqam integer;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi'); end if;
  v_bp := (m.kompaniya_id = p_kompaniya_id);
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_obyekt:' || m.obyekt_id::text, 0));
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id for update;
  if m.holat <> 'imzolangan' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Qo''shimcha kelishuv faqat imzolangan kelishuvga'); end if;
  if p_operation_id is not null then
    select x.raqam into v_raqam from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.operation_id = p_operation_id and x.kim_actor = p_actor_id;
    if found then return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id, 'raqam', v_raqam); end if;
  end if;
  if exists (select 1 from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.raqam > m.versiya and x.holat = 'yuborilgan') then
    return jsonb_build_object('ok', false, 'code', 'QK_OCHIQ', 'error', 'Javob kutayotgan qo''shimcha kelishuv bor');
  end if;
  if p_versiya is distinct from m.versiya then return jsonb_build_object('ok', false, 'code', 'ESKIRGAN', 'error', 'Kelishuv o''zgargan - yangilang', 'versiya', m.versiya); end if;
  if public._t2_sub_qarshi_sub(m.aloqa_id, m.kompaniya_id) is distinct from m.sub_kompaniya_id then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Aloqa faol emas');
  end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 then
    return jsonb_build_object('ok', false, 'code', 'BOSH', 'error', 'Kamida bitta ish qolishi kerak');
  end if;
  select * into v from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = m.versiya;
  v_param := coalesce(p_param, v.param);
  v_x := public._t2_sub_param_xato(m.usul, v_param);
  if v_x is not null then return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', v_x); end if;
  v_yax := (m.sozlama->>'birlik_yaxlit')::boolean;
  if not v_bp and (p_param is not null or (m.usul = 'koef' and exists (select 1 from jsonb_array_elements(p_qatorlar) k
       join jsonb_array_elements(v.qatorlar) e on e->>'qator_id' = k->>'qator_id'
      where nullif(k->>'narx', '') is not null and (k->>'narx')::numeric is distinct from (e->>'ish_narx')::numeric))) then
    return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', 'Bu kelishuvda narx o''zgarishini bosh pudratchi taklif qiladi');
  end if;
  if not v_bp and exists (select 1 from jsonb_array_elements(p_qatorlar) k
       where not exists (select 1 from jsonb_array_elements(v.qatorlar) e where e->>'qator_id' = k->>'qator_id')) then
    return jsonb_build_object('ok', false, 'code', 'QK_SP_QOSHOLMAYDI', 'error', 'Yangi ish qo''shishni bosh pudratchi taklif qiladi');
  end if;

  -- Faqat o'zgargan/yangi qatorlar qayta quriladi.
  select jsonb_agg(jsonb_build_object('qator_id', k.value->'qator_id',
           'hajm', coalesce(nullif(k.value->>'hajm', '')::numeric, (o.e->>'hajm')::numeric),
           'narx', coalesce(nullif(k.value->>'narx', '')::numeric, (o.e->>'birlik_narx')::numeric)))
    into v_kir
    from jsonb_array_elements(p_qatorlar) k
    left join lateral (select e.value as e from jsonb_array_elements(v.qatorlar) e where e.value->>'qator_id' = k.value->>'qator_id' limit 1) o on true
   where o.e is null or v_param is distinct from v.param
      or coalesce(nullif(k.value->>'hajm', '')::numeric, (o.e->>'hajm')::numeric) is distinct from (o.e->>'hajm')::numeric
      or (m.usul = 'birlik' and nullif(k.value->>'narx', '') is not null and public._t2_r2_v1((k.value->>'narx')::numeric, v_yax) is distinct from (o.e->>'birlik_narx')::numeric);
  v_b := jsonb_build_object('ok', true, 'qatorlar', '[]'::jsonb);
  if v_kir is not null then
    -- O'z ajratmalari vaqtincha chiqariladi (qolgan hajm to'g'ri sanalsin), ichki tranzaksiya to'liq qaytariladi.
    begin
      perform set_config('t2.sub_qamrov', '1', true);
      update public.t2_sub_topshiriq set holat = 'bekor' where qamrov_id = m.id and holat = 'faol';
      v_b := public._t2_sub_qamrov_qur_v1(m.kompaniya_id, m.sub_kompaniya_id, m.obyekt_id, m.usul, v_param, m.sozlama, v_kir, m.id, true);
      raise exception using errcode = 'QS002';
    exception when sqlstate 'QS002' then null;
    end;
    if not (v_b->>'ok')::boolean then return v_b; end if;
  end if;

  -- Joriy tartib saqlanadi; yangi qatorlar oxiriga.
  select coalesce(jsonb_agg(z.e order by z.g, z.n), '[]'::jsonb) into v_yangi from (
    select coalesce((select b.value from jsonb_array_elements(v_b->'qatorlar') b where b.value->>'qator_id' = o.value->>'qator_id'), o.value) as e, 0 as g, o.n
      from jsonb_array_elements(v.qatorlar) with ordinality o(value, n)
     where exists (select 1 from jsonb_array_elements(p_qatorlar) k where k->>'qator_id' = o.value->>'qator_id')
    union all
    select b.value, 1, b.n from jsonb_array_elements(v_b->'qatorlar') with ordinality b(value, n)
     where not exists (select 1 from jsonb_array_elements(v.qatorlar) o where o->>'qator_id' = b.value->>'qator_id')
  ) z;
  if v_yangi = v.qatorlar and v_param = v.param then
    return jsonb_build_object('ok', false, 'code', 'OZGARISH_YOQ', 'error', 'Hech narsa o''zgarmagan');
  end if;
  v_bad := public._t2_sub_qk_tekshir_v1(m.id, v_yangi);
  if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;

  select max(raqam) + 1 into v_raqam from public.t2_sub_qamrov_versiya where qamrov_id = m.id;
  insert into public.t2_sub_qamrov_versiya (qamrov_id, raqam, kim_tomon, holat, param, qatorlar, xesh, izoh, kim_actor, operation_id)
  values (m.id, v_raqam, case when v_bp then 'bp' else 'sp' end, 'yuborilgan', v_param, v_yangi, md5(v_yangi::text || v_param::text),
          nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id, p_operation_id);
  update public.t2_sub_qamrov set yangilandi = now() where id = m.id;
  perform public.t2_audit_yoz(m.kompaniya_id, 'sub_qk_yubor', 'sub_qamrov', m.obyekt_id, format('qamrov=%s versiya=%s', m.id, v_raqam), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', m.id, 'raqam', v_raqam);
end $$;
comment on function public.t2_sub_qamrov_qk_yubor_v1(bigint, bigint, bigint, integer, jsonb, jsonb, text, uuid) is 'versiya: faqat faol qatorlar (versiya_holat = faol, qurish funksiyasi orqali).';

-- SMETA domeni: oyna obyektga qo'shimcha kelishuvni yozish. Faqat o'zgargan/yangi/olingan qatorlar; olingan qator o'chirilmaydi (hajm 0).
create or replace function public.t2_smeta_sub_oyna_ozgartir_v1(
  p_obyekt_id bigint, p_kompaniya_id bigint, p_eski jsonb, p_yangi jsonb, p_xarita jsonb, p_oyna jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r jsonb; c jsonb; v_old jsonb; v_id bigint; v_cid bigint; v_ota bigint; v_t integer; v_xar jsonb := coalesce(p_xarita, '{}'::jsonb);
  v_ish jsonb := '{}'::jsonb; v_bolalar bigint[]; i integer; z record;
begin
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    raise exception 'SUB_OYNA_OBYEKT' using errcode = '22023';
  end if;
  select coalesce(max(q.tartib), 0) into v_t from public.t2_qator q where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol';
  for r in select value from jsonb_array_elements(p_yangi) loop
    select value into v_old from jsonb_array_elements(p_eski) where value->>'qator_id' = r->>'qator_id';
    v_id := nullif(p_oyna->>(r->>'qator_id'), '')::bigint;
    if v_id is not null then
      if v_old = r then continue; end if;
      update public.t2_qator set hajm = (r->>'hajm')::numeric, narx = (r->>'narx')::numeric,
             summa = case when r->>'narx' is not null then (r->>'summa')::numeric end, versiya = versiya + 1
       where id = v_id and obyekt_id = p_obyekt_id and versiya_holat = 'faol';
      if not found then raise exception 'SUB_OYNA_FARQ' using errcode = '22023'; end if;
      v_xar := v_xar || jsonb_build_object(v_id::text, jsonb_build_object('ish', true, 'narx', (r->>'narx')::numeric));
      select array_agg(x.key::bigint order by x.key::bigint) into v_bolalar from jsonb_each(v_xar) x where x.value->>'ota' = v_id::text;
      if coalesce(array_length(v_bolalar, 1), 0) <> jsonb_array_length(r->'bolalar') then raise exception 'SUB_OYNA_FARQ' using errcode = '22023'; end if;
      i := 0;
      for c in select value from jsonb_array_elements(r->'bolalar') loop
        i := i + 1;
        update public.t2_qator set hajm = (c->>'hajm')::numeric, narx = (c->>'narx')::numeric, summa = (c->>'summa')::numeric,
               norma = (c->>'norma')::numeric, versiya = versiya + 1
         where id = v_bolalar[i] and obyekt_id = p_obyekt_id and versiya_holat = 'faol';
        if not found then raise exception 'SUB_OYNA_FARQ' using errcode = '22023'; end if;
        v_xar := v_xar || jsonb_build_object(v_bolalar[i]::text, jsonb_build_object('ish', false, 'ota', v_id, 'narx', (c->>'narx')::numeric,
                   'nisbat', (c->>'hajm')::numeric / (r->>'hajm')::numeric));
      end loop;
    else
      v_ota := null;
      if r->>'bolim' is not null then
        select q.id into v_ota from public.t2_qator q
         where q.obyekt_id = p_obyekt_id and q.tur = 'rz' and q.nom = r->>'bolim' and q.versiya_holat = 'faol' order by q.id limit 1;
        if v_ota is null then
          v_t := v_t + 1;
          insert into public.t2_qator (obyekt_id, kompaniya_id, tur, nom, tartib, daraja, versiya_holat)
          values (p_obyekt_id, p_kompaniya_id, 'rz', r->>'bolim', v_t, 0, 'faol') returning id into v_ota;
        end if;
      end if;
      v_t := v_t + 1;
      insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, transport_usul, tartib, daraja, versiya_holat)
      values (p_obyekt_id, p_kompaniya_id, v_ota, r->>'tur', r->>'kod', r->>'nom', r->>'birlik', (r->>'hajm')::numeric, (r->>'narx')::numeric,
              case when r->>'narx' is not null then (r->>'summa')::numeric end, r->>'kat', r->>'transport_usul', v_t, 1, 'faol')
      returning id into v_id;
      v_ish := v_ish || jsonb_build_object(r->>'qator_id', v_id);
      v_xar := v_xar || jsonb_build_object(v_id::text, jsonb_build_object('ish', true, 'narx', (r->>'narx')::numeric));
      for c in select value from jsonb_array_elements(r->'bolalar') loop
        v_t := v_t + 1;
        insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, norma, transport_usul, tartib, daraja, versiya_holat)
        values (p_obyekt_id, p_kompaniya_id, v_id, c->>'tur', c->>'kod', c->>'nom', c->>'birlik', (c->>'hajm')::numeric, (c->>'narx')::numeric,
                (c->>'summa')::numeric, c->>'kat', (c->>'norma')::numeric, c->>'transport_usul', v_t, 2, 'faol')
        returning id into v_cid;
        v_xar := v_xar || jsonb_build_object(v_cid::text, jsonb_build_object('ish', false, 'ota', v_id, 'narx', (c->>'narx')::numeric,
                   'nisbat', (c->>'hajm')::numeric / (r->>'hajm')::numeric));
      end loop;
    end if;
  end loop;
  -- Kelishuvdan olingan qatorlar: oynada hajm 0, xaritadan chiqadi (F-2 da begona qator bo'ladi).
  for z in select e.value->>'qator_id' as qid from jsonb_array_elements(p_eski) e
            where not exists (select 1 from jsonb_array_elements(p_yangi) y where y->>'qator_id' = e.value->>'qator_id') loop
    v_id := nullif(p_oyna->>z.qid, '')::bigint;
    if v_id is null then continue; end if;
    update public.t2_qator set hajm = 0, summa = case when summa is not null then 0 end, versiya = versiya + 1
     where (id = v_id or ota_id = v_id) and obyekt_id = p_obyekt_id and versiya_holat = 'faol';
    v_xar := v_xar - v_id::text - coalesce((select array_agg(x.key) from jsonb_each(v_xar) x where x.value->>'ota' = v_id::text), '{}'::text[]);
  end loop;
  return jsonb_build_object('ok', true, 'xarita', v_xar, 'ish', v_ish);
end $$;

-- Javob: qabul | rad (qarshi tomon), bekor (yuborgan tomon).
create or replace function public.t2_sub_qamrov_qk_javob_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint, p_raqam integer, p_javob text, p_izoh text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.t2_sub_qamrov; v public.t2_sub_qamrov_versiya; j public.t2_sub_qamrov_versiya; v_bp boolean; v_meniki boolean; v_bad jsonb; v_oyna jsonb;
  v_res jsonb; v_nk jsonb; v_pod jsonb; p record; r record;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi'); end if;
  v_bp := (m.kompaniya_id = p_kompaniya_id);
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_obyekt:' || m.obyekt_id::text, 0));
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id for update;
  select * into j from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = p_raqam;
  if not found or m.holat <> 'imzolangan' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qo''shimcha kelishuv topilmadi'); end if;
  if coalesce(p_javob, '') not in ('qabul', 'rad', 'bekor') then return jsonb_build_object('ok', false, 'code', 'JAVOB_NOTOGRI', 'error', 'javob: qabul | rad | bekor'); end if;
  if j.holat = 'qabul' and p_javob = 'qabul' and m.versiya = p_raqam then return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id, 'raqam', p_raqam, 'holat', 'qabul'); end if;
  if j.holat <> 'yuborilgan' or j.raqam <= m.versiya then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Javob kutilayotgan qo''shimcha kelishuv yo''q'); end if;
  v_meniki := (j.kim_tomon = 'bp') = v_bp;
  if (p_javob = 'bekor') is distinct from v_meniki then return jsonb_build_object('ok', false, 'code', 'NAVBAT_EMAS', 'error', 'Javobni qarshi tomon beradi'); end if;

  if p_javob <> 'qabul' then
    update public.t2_sub_qamrov_versiya set holat = case p_javob when 'rad' then 'rad' else 'eskirdi' end,
           izoh = coalesce(nullif(btrim(coalesce(p_izoh, '')), ''), izoh) where id = j.id;
    update public.t2_sub_qamrov set yangilandi = now() where id = m.id;
    perform public.t2_audit_yoz(m.kompaniya_id, 'sub_qk_' || p_javob, 'sub_qamrov', m.obyekt_id, format('qamrov=%s versiya=%s', m.id, p_raqam), 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'id', m.id, 'raqam', p_raqam, 'holat', p_javob);
  end if;

  if public._t2_sub_qarshi_sub(m.aloqa_id, m.kompaniya_id) is distinct from m.sub_kompaniya_id then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Aloqa faol emas');
  end if;
  select * into v from public.t2_sub_qamrov_versiya where qamrov_id = m.id and raqam = m.versiya;
  if exists (select 1 from jsonb_array_elements(j.qatorlar) e
              where not exists (select 1 from public.t2_qator q where q.id = (e->>'qator_id')::bigint and q.obyekt_id = m.obyekt_id and q.versiya_holat = 'faol')) then
    return jsonb_build_object('ok', false, 'code', 'SMETA_OZGARGAN', 'error', 'Smeta versiyasi o''zgargan - qayta tuzing');
  end if;
  v_bad := public._t2_sub_qk_tekshir_v1(m.id, j.qatorlar);
  if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;

  begin
    perform set_config('t2.sub_qamrov', '1', true);
    select coalesce(jsonb_object_agg(t.qator_id::text, t.oyna_qator_id), '{}'::jsonb) into v_oyna from public.t2_sub_topshiriq t where t.qamrov_id = m.id and t.holat = 'faol';
    update public.t2_sub_topshiriq t set holat = 'bekor', versiya = versiya + 1, yangilandi = now()
     where t.qamrov_id = m.id and t.holat = 'faol' and not exists (select 1 from jsonb_array_elements(j.qatorlar) e where (e->>'qator_id')::bigint = t.qator_id);
    update public.t2_sub_topshiriq t set hajm = (e.value->>'hajm')::numeric, narx = (e.value->>'ish_narx')::numeric, versiya = versiya + 1, yangilandi = now()
      from jsonb_array_elements(j.qatorlar) e
     where t.qamrov_id = m.id and t.holat = 'faol' and (e.value->>'qator_id')::bigint = t.qator_id
       and (t.hajm is distinct from (e.value->>'hajm')::numeric or t.narx is distinct from (e.value->>'ish_narx')::numeric);
    v_res := public.t2_smeta_sub_oyna_ozgartir_v1(m.oyna_obyekt_id, m.sub_kompaniya_id, v.qatorlar, j.qatorlar, m.oyna_xarita, v_oyna);
    for r in select e.value as q from jsonb_array_elements(j.qatorlar) e where v_res->'ish' ? (e.value->>'qator_id') loop
      insert into public.t2_sub_topshiriq (kompaniya_id, sub_kompaniya_id, aloqa_id, obyekt_id, qator_id, shartnoma_id, hajm, narx, qqs_foiz, kim_actor, qamrov_id, oyna_qator_id)
      values (m.kompaniya_id, m.sub_kompaniya_id, m.aloqa_id, m.obyekt_id, (r.q->>'qator_id')::bigint, m.shartnoma_id, (r.q->>'hajm')::numeric, (r.q->>'ish_narx')::numeric,
              m.qqs_foiz, m.kim_actor, m.id, (v_res->'ish'->>(r.q->>'qator_id'))::bigint);
    end loop;
    perform set_config('t2.sub_qamrov', '', true);
  exception
    when check_violation then return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ', 'error', 'Qator hajmi boshqa subpudratchilarga ajratib bo''lingan');
    when unique_violation then return jsonb_build_object('ok', false, 'code', 'QATOR_BAND', 'error', 'Qator bu subpudratchiga allaqachon ajratilgan');
  end;

  -- Foiz usulida foizlar o'zgarsa oyna podvali yangilanadi.
  v_nk := public._t2_sub_qamrov_nk_v1(m.usul, j.param, m.qqs_foiz);
  if v_nk is distinct from public._t2_sub_qamrov_nk_v1(m.usul, v.param, m.qqs_foiz) then
    select x.id, x.versiya into p from public.t2_nakrutka_podval x where x.kompaniya_id = m.sub_kompaniya_id and x.obyekt_id = m.oyna_obyekt_id and x.faol order by x.id desc limit 1;
    select jsonb_agg(jsonb_build_object('kod', 'sub' || e.n::text, 'nom', e.key, 'tur', 'foiz', 'manba', 'smeta', 'koefKod', e.key, 'foiz', e.value) order by e.n)
      into v_pod from jsonb_each(v_nk) with ordinality e(key, value, n);
    v_res := v_res || jsonb_build_object('podval', public.t2_nakrutka_podval_saqla_v1(m.sub_kompaniya_id, m.oyna_obyekt_id, null, 'Subpudrat kelishuvi', v_pod, p.id, p.versiya, null, 'actor:' || p_actor_id::text));
    if not coalesce((v_res->'podval'->>'ok')::boolean, false) then raise exception 'SUB_OYNA_PODVAL: %', v_res->'podval' using errcode = 'P0001'; end if;
  end if;

  update public.t2_sub_qamrov_versiya set holat = 'qabul' where id = j.id;
  update public.t2_sub_qamrov set versiya = p_raqam, oyna_xarita = v_res->'xarita', yangilandi = now() where id = m.id;
  perform public.t2_audit_yoz(m.kompaniya_id, 'sub_qk_qabul', 'sub_qamrov', m.obyekt_id, format('qamrov=%s versiya=%s', m.id, p_raqam), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', m.id, 'raqam', p_raqam, 'holat', 'qabul');
end $$;
comment on function public.t2_sub_qamrov_qk_javob_v1(bigint, bigint, bigint, integer, text, text) is 'versiya: faqat faol qatorlar (versiya_holat = faol).';

-- Ikki tomon bir xil raqam ko'radi: shu qamrov aktlari, to'lov (subpudrat shartnomasi bo'yicha), muddat, ochiq qo'shimcha kelishuv.
-- Ayirma (qarz) bu yerda HISOBLANMAYDI - mijoz hisob-yadrosida. Noma'lum to'lov = NULL + sababi.
create or replace function public.t2_sub_qamrov_hisob_kitob_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v_bp boolean; v_aktlar jsonb; v_tolangan numeric; v_sabab text;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  v_bp := found and m.kompaniya_id = p_kompaniya_id;
  if not found or (not v_bp and not exists (select 1 from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.holat <> 'qoralama')) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'oy', s.oy, 'raqam', s.raqam, 'holat', s.holat, 'taqdim_id', s.taqdim_id,
           -- Jami faqat saqlangan qiymat; saqlanmagan aktda qatorlar beriladi, jamlash mijoz hisob-yadrosida (SQL da yangi QQS formulasi yo'q).
           'jami_qqs_siz', s.summa_qqs_siz, 'jami_qqs_bilan', s.summa_qqs_bilan,
           'qatorlar', case when s.summa_qqs_bilan is null then (select jsonb_agg(jsonb_build_object('hajm', l.hajm, 'narx', l.narx, 'qqs', t.qqs_foiz) order by l.id)
                         from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id where l.sub_akt_id = s.id) end,
           'qaror_izoh', (select t.qaror_izoh from public.t2_tomon_taqdim t where t.id = s.taqdim_id),
           'muddat', (select min(d.muddat) from public.t2_bux_tolov_muddat d where d.kompaniya_id = s.kompaniya_id and (
                        (d.manba_tur = 'xarajat' and d.manba_id = s.xarajat_id)
                        or (d.manba_tur = 'qarz_ish' and d.manba_id in (select z.id from public.t2_qarz_asos z
                              where z.kompaniya_id = s.kompaniya_id and z.operation_id = md5('sub_akt_qarz:' || s.id::text)::uuid))))
         ) order by s.id), '[]'::jsonb) into v_aktlar
    from public.t2_sub_akt s
   where s.kompaniya_id = m.kompaniya_id and s.sub_kompaniya_id = m.sub_kompaniya_id and s.holat <> 'bekor'
     and (v_bp or s.holat <> 'qoralama')
     and exists (select 1 from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id where l.sub_akt_id = s.id and t.qamrov_id = m.id);

  if not v_bp and not public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'tolov_holati', 'korish', m.obyekt_id) then
    v_sabab := 'RUXSAT_YOQ';
  elsif m.shartnoma_id is null then
    v_sabab := 'SHARTNOMA_YOQ';
  elsif not public._t2_sub_shartnoma_ozimniki(m.shartnoma_id, m.sub_kompaniya_id, m.kompaniya_id)
        or exists (select 1 from public.t2_sub_qamrov o where o.shartnoma_id = m.shartnoma_id and o.id <> m.id and o.holat = 'imzolangan') then
    v_sabab := 'SHARTNOMA_UMUMIY';
  else
    select coalesce(sum(case when tl.tur = 'qaytarim' then -abs(tl.summa) else tl.summa end), 0) into v_tolangan
      from public.t2_tolov tl where tl.kompaniya_id = m.kompaniya_id and tl.holat <> 'bekor' and tl.shartnoma_id = m.shartnoma_id;
  end if;

  return jsonb_build_object('ok', true, 'tomon', case when v_bp then 'bp' else 'sp' end, 'aktlar', v_aktlar,
    'tolangan', v_tolangan, 'tolov_sabab', v_sabab,
    'qk', (select jsonb_build_object('raqam', x.raqam, 'kim_tomon', x.kim_tomon) from public.t2_sub_qamrov_versiya x
            where x.qamrov_id = m.id and x.raqam > m.versiya and x.holat = 'yuborilgan' and m.holat = 'imzolangan' order by x.raqam desc limit 1),
    'bp_xarajat', case when v_bp then m.bp_xarajat end);
end $$;

-- Shartnoma tomonlari rekvizitlari (faqat shu qamrov ishtirokchilariga).
create or replace function public.t2_sub_qamrov_rekvizit_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v_bp boolean;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  v_bp := found and m.kompaniya_id = p_kompaniya_id;
  if not found or (not v_bp and not exists (select 1 from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.holat <> 'qoralama')) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi');
  end if;
  return jsonb_build_object('ok', true,
    'bp', (select jsonb_build_object('nom', coalesce(nullif(btrim(k.toliq_nom), ''), k.nom), 'inn', k.inn, 'manzil', k.manzil, 'rahbar', k.rahbar, 'telefon', k.telefon,
                  'bank', k.bank, 'hisob_raqam', k.hisob_raqam, 'mfo', k.mfo) from public.t2_kompaniya k where k.id = m.kompaniya_id),
    'sp', (select jsonb_build_object('nom', coalesce(nullif(btrim(k.toliq_nom), ''), k.nom), 'inn', k.inn, 'manzil', k.manzil, 'rahbar', k.rahbar, 'telefon', k.telefon,
                  'bank', k.bank, 'hisob_raqam', k.hisob_raqam, 'mfo', k.mfo) from public.t2_kompaniya k where k.id = m.sub_kompaniya_id),
    'shartnoma', (select jsonb_build_object('id', s.id, 'raqam', s.raqam, 'sana', s.sana) from public.t2_shartnoma s where s.id = m.shartnoma_id));
end $$;

-- Buxgalteriya domeni: hujjat (manba) bo'yicha to'lov muddati yozuvi. Faqat ichki chaqiruv - ruxsat tekshiruvi chaqiruvchida.
create or replace function public._t2_bux_tolov_muddat_manba_yoz_v1(p_kompaniya_id bigint, p_manba_tur text, p_manba_id bigint, p_muddat date, p_actor_id bigint)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_muddat is null then
    delete from public.t2_bux_tolov_muddat where kompaniya_id = p_kompaniya_id and manba_tur = p_manba_tur and manba_id = p_manba_id;
  else
    insert into public.t2_bux_tolov_muddat(kompaniya_id, manba_tur, manba_id, muddat, aktor_id) values (p_kompaniya_id, p_manba_tur, p_manba_id, p_muddat, p_actor_id)
    on conflict (kompaniya_id, manba_tur, manba_id) do update set muddat = excluded.muddat, aktor_id = excluded.aktor_id, yangilandi = now();
  end if;
end $$;
-- Akt bo'yicha to'lov muddati (mavjud t2_bux_tolov_muddat: xarajat yoki qarz asosi hujjatiga). NULL = o'chirish.
create or replace function public.t2_sub_qamrov_muddat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sub_akt_id bigint, p_muddat date default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_sub_akt; v_tur text; v_id bigint;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into s from public.t2_sub_akt where id = p_sub_akt_id and kompaniya_id = p_kompaniya_id and holat = 'qabul';
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qabul qilingan akt topilmadi'); end if;
  select 'qarz_ish', z.id into v_tur, v_id from public.t2_qarz_asos z where z.kompaniya_id = p_kompaniya_id and z.operation_id = md5('sub_akt_qarz:' || s.id::text)::uuid;
  if v_id is null then v_tur := 'xarajat'; v_id := s.xarajat_id; end if;
  if v_id is null then return jsonb_build_object('ok', false, 'code', 'QARZ_YOZUVI_EMAS', 'error', 'Aktda summa yo''q'); end if;
  perform public._t2_bux_tolov_muddat_manba_yoz_v1(p_kompaniya_id, v_tur, v_id, p_muddat, p_actor_id);

  perform public.t2_audit_yoz(p_kompaniya_id, 'sub_akt_muddat', 'sub_akt', s.obyekt_id, format('akt=%s muddat=%s', s.id, p_muddat), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', s.id);
end $$;

-- Bosh pudratchining o'z xarajat bahosi (qo'lda; foiz o'ylab topilmaydi). NULL = o'chirish.
create or replace function public.t2_sub_qamrov_xarajat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint, p_summa numeric default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_summa < 0 then return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', 'Summa manfiy bo''lmaydi'); end if;
  update public.t2_sub_qamrov set bp_xarajat = p_summa, yangilandi = now() where id = p_qamrov_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi'); end if;
  return jsonb_build_object('ok', true, 'id', p_qamrov_id);
end $$;

-- Imzolangan, shartnomasiz qamrovga subpudrat shartnomasini BIR MARTA bog'lash (to'lovlar shu shartnoma bo'yicha sanaladi).
create or replace function public.t2_sub_qamrov_shartnoma_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and kompaniya_id = p_kompaniya_id for update;
  if not found or m.holat <> 'imzolangan' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Imzolangan qamrov topilmadi'); end if;
  if m.shartnoma_id = p_shartnoma_id then return jsonb_build_object('ok', true, 'qayta', true, 'id', m.id); end if;
  if m.shartnoma_id is not null then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Shartnoma allaqachon bog''langan'); end if;
  if not public._t2_sub_shartnoma_ozimniki(p_shartnoma_id, m.sub_kompaniya_id, m.kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ', 'error', 'Shu subpudratchining subpudrat shartnomasini tanlang');
  end if;
  update public.t2_sub_qamrov set shartnoma_id = p_shartnoma_id, yangilandi = now() where id = m.id;
  perform set_config('t2.sub_qamrov', '1', true);
  update public.t2_sub_topshiriq set shartnoma_id = p_shartnoma_id, versiya = versiya + 1, yangilandi = now() where qamrov_id = m.id and holat = 'faol';
  perform set_config('t2.sub_qamrov', '', true);
  perform public.t2_audit_yoz(p_kompaniya_id, 'sub_qamrov_shartnoma', 'sub_qamrov', m.obyekt_id, format('qamrov=%s shartnoma=%s', m.id, p_shartnoma_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', m.id);
end $$;

revoke all on function public._t2_sub_qk_tekshir_v1(bigint, jsonb), public._t2_sub_qk_xato_v1(jsonb),
  public.t2_smeta_sub_oyna_ozgartir_v1(bigint, bigint, jsonb, jsonb, jsonb, jsonb),
  public._t2_bux_tolov_muddat_manba_yoz_v1(bigint, text, bigint, date, bigint)
  from public, anon, authenticated, service_role;
revoke all on function public.t2_sub_qamrov_qk_yubor_v1(bigint, bigint, bigint, integer, jsonb, jsonb, text, uuid),
  public.t2_sub_qamrov_qk_javob_v1(bigint, bigint, bigint, integer, text, text), public.t2_sub_qamrov_hisob_kitob_v1(bigint, bigint, bigint),
  public.t2_sub_qamrov_rekvizit_v1(bigint, bigint, bigint), public.t2_sub_qamrov_muddat_v1(bigint, bigint, bigint, date),
  public.t2_sub_qamrov_xarajat_v1(bigint, bigint, bigint, numeric), public.t2_sub_qamrov_shartnoma_v1(bigint, bigint, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.t2_sub_qamrov_qk_yubor_v1(bigint, bigint, bigint, integer, jsonb, jsonb, text, uuid),
  public.t2_sub_qamrov_qk_javob_v1(bigint, bigint, bigint, integer, text, text), public.t2_sub_qamrov_hisob_kitob_v1(bigint, bigint, bigint),
  public.t2_sub_qamrov_rekvizit_v1(bigint, bigint, bigint), public.t2_sub_qamrov_muddat_v1(bigint, bigint, bigint, date),
  public.t2_sub_qamrov_xarajat_v1(bigint, bigint, bigint, numeric), public.t2_sub_qamrov_shartnoma_v1(bigint, bigint, bigint, bigint)
  to service_role;
-- Subpudratchi koeffitsient va smeta narxini olmaydi (egasi 28.12): o'qish javobidan olib tashlanadi, qarshi taklif tayyor narxlarda.
do $y$
declare r record; d text;
begin
  for r in select * from (values
    ('public.t2_sub_qamrov_tafsilot_v1(bigint,bigint,bigint)', $a$'param', x.param, 'qatorlar', x.qatorlar,$a$, $a$'param', case when v_bp then x.param else x.param - 'k' end, 'qatorlar', x.qatorlar,$a$),
    ('public.t2_sub_qamrov_tafsilot_v1(bigint,bigint,bigint)', $a$'usul', m.usul, 'sozlama', m.sozlama,$a$, $a$'usul', case when v_bp or m.usul <> 'koef' then m.usul else 'birlik' end, 'sozlama', case when v_bp then m.sozlama end, 'hajm_gina', (not v_bp and m.usul = 'koef'),$a$),
    ('public.t2_sub_qamrov_royxat_v1(bigint,bigint)', $a$'usul', m.usul, 'qqs_foiz', m.qqs_foiz,$a$, $a$'usul', case when m.kompaniya_id = p_kompaniya_id or m.usul <> 'koef' then m.usul else 'birlik' end, 'qqs_foiz', m.qqs_foiz,$a$),
    ('public.t2_sub_qamrov_javob_v1(bigint,bigint,bigint,integer,text,jsonb,jsonb,text,uuid)', $a$if p_narxlar is not null and (m.usul <> 'birlik' or jsonb_typeof(p_narxlar) <> 'array') then$a$, $a$if not v_bp and p_param is not null then return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', 'Qarshi taklif narxlarda beriladi'); end if;
  if not v_bp and m.usul = 'koef' then
    /* SP koeffitsientni ko'rmaydi: qarshi taklif tayyor narxlarda. Kelishuv shu yerdan birlik narx usuliga o'tadi. */
    if jsonb_typeof(p_narxlar) is distinct from 'array' or not exists (select 1 from jsonb_array_elements(v.qatorlar) e
          join jsonb_array_elements(p_narxlar) n on n->>'qator_id' = e->>'qator_id' where (n->>'narx')::numeric is distinct from (e->>'ish_narx')::numeric) then
      return jsonb_build_object('ok', false, 'code', 'OZGARISH_YOQ', 'error', 'Qarshi taklifda o''zgarish yo''q - qabul qiling yoki narxni o''zgartiring');
    end if;
    m.usul := 'birlik'; v.param := '{}'::jsonb;
    select jsonb_agg(e || jsonb_build_object('birlik_narx', e->'ish_narx')) into v.qatorlar from jsonb_array_elements(v.qatorlar) e;
  end if;
  if p_narxlar is not null and (m.usul <> 'birlik' or jsonb_typeof(p_narxlar) <> 'array') then$a$),
    ('public.t2_sub_qamrov_javob_v1(bigint,bigint,bigint,integer,text,jsonb,jsonb,text,uuid)', $a$set versiya = m.versiya + 1, holat = v_holat,$a$, $a$set versiya = m.versiya + 1, usul = m.usul, holat = v_holat,$a$),
    ('public.t2_sub_qamrov_yubor_v1(bigint,bigint,bigint,uuid)', $a$'error', 'Faqat qoralama yuboriladi'); end if;$a$, $a$'error', 'Faqat qoralama yuboriladi'); end if;
  if m.usul = 'foiz' then return jsonb_build_object('ok', false, 'code', 'FOIZ_SMETA_NARXI', 'error', 'Foiz usuli subpudratchiga smeta narxini ochadi - tayyor birlik narxlarda yuboring'); end if;$a$)
  ) as y(fn, eski, yangi) loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    if strpos(d, r.yangi) > 0 then continue; end if;
    if strpos(d, r.eski) = 0 then raise exception 'SUB_SIR_LANGAR: %', r.fn; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $y$;

-- Imzolangan kelishuv ko'zgu obyektida hujjat tomonlari (imzochilar reestri domeni). Qo'lda kiritilgan yozuvga tegilmaydi.
create or replace function public._t2_obyekt_imzochi_oyna_yoz_v1(p_obyekt_id bigint, p_gc bigint, p_sp bigint)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.t2_obyekt_imzochi (daraja, obyekt_id, rol, tomon_kompaniya_id, kiritgan_kompaniya_id, manba, tashkilot, fio)
  select 'obyekt', p_obyekt_id, x.rol, case when x.kid = p_sp then p_sp end, p_sp, case when x.kid = p_sp then 'ozi' else 'kiritilgan' end,
         left(coalesce(nullif(btrim(k.toliq_nom), ''), k.nom), 200), left(nullif(btrim(k.rahbar), ''), 200)
    from (values ('zakazchik', p_gc), ('pudratchi', p_sp)) x(rol, kid) join public.t2_kompaniya k on k.id = x.kid
  on conflict (obyekt_id, rol) where daraja = 'obyekt' do nothing;
$$;
create or replace function public._t2_sub_oyna_tomon_v1()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_obyekt_imzochi_oyna_yoz_v1(new.oyna_obyekt_id, new.kompaniya_id, new.sub_kompaniya_id);
  return null;
end $$;
revoke all on function public._t2_obyekt_imzochi_oyna_yoz_v1(bigint, bigint, bigint), public._t2_sub_oyna_tomon_v1() from public, anon, authenticated, service_role;
drop trigger if exists t2_sub_oyna_tomon_trg on public.t2_sub_qamrov;
create trigger t2_sub_oyna_tomon_trg after update of holat on public.t2_sub_qamrov
  for each row when (new.holat = 'imzolangan' and new.oyna_obyekt_id is not null) execute function public._t2_sub_oyna_tomon_v1();
select public._t2_obyekt_imzochi_oyna_yoz_v1(x.oyna_obyekt_id, x.kompaniya_id, x.sub_kompaniya_id)
  from public.t2_sub_qamrov x where x.holat = 'imzolangan' and x.oyna_obyekt_id is not null;

commit;
