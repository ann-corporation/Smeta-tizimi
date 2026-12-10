-- Rollback 20270212003100_t2_aosr_yadro_rpc_v1: yangi RPC/trigger olib tashlanadi; t2_aosr_yoz_v2 va t2_aosr_asos_qoralama_v1 oldingi
-- (20270212002200) matniga qaytariladi. Keyin 20270212003000.rollback.sql ni ishga tushiring.
drop trigger if exists t2_aosr_bosqich_qorovul on public.t2_aosr;
drop function if exists public._t2_aosr_bosqich_qorovul_v1();
drop function if exists public.t2_aosr_qoralama_v2(bigint, bigint, bigint, jsonb, uuid, text);
drop function if exists public.t2_aosr_tahrir_v1(bigint, bigint, bigint, jsonb, integer, boolean, uuid);
drop function if exists public.t2_aosr_ijro_holat_v1(bigint, bigint, bigint, text);
drop function if exists public.t2_aosr_ijro_bogla_v1(bigint, bigint, bigint, jsonb, uuid);
drop function if exists public._t2_aosr_ijro_bogla_v1(bigint, bigint, bigint, jsonb);
drop function if exists public.t2_aosr_sinov_yoz_v1(bigint, bigint, bigint, jsonb, bigint, uuid);
drop function if exists public._t2_aosr_sinov_yoz_v1(bigint, bigint, jsonb);
drop function if exists public.t2_aosr_shablon_yoz_v1(bigint, bigint, bigint, text, text, jsonb, boolean, boolean, uuid);
drop function if exists public.t2_aosr_seriya_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_aosr_seriya_yoz_v1(bigint, bigint, bigint, text, text, text, text, text, uuid);
drop function if exists public._t2_aosr_log_oqi_v1(uuid);
drop function if exists public._t2_aosr_keyingi_raqam_v1(bigint);
drop function if exists public._t2_aosr_materiallar_norm_v1(jsonb);
drop function if exists public._t2_aosr_komissiya_norm_v1(jsonb);
create or replace function public.t2_aosr_yoz_v2(p_kompaniya_id bigint, p_obyekt_id bigint, p_malumot jsonb, p_id bigint default null, p_kutilgan_versiya integer default null, p_operation_id uuid default null, p_kim text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare
  v_komp bigint; v_bordagi integer; v_holat text; v_id bigint; m jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_komissiya jsonb;
begin
  select kompaniya_id into v_komp from t2_obyekt where id = p_obyekt_id;
  if v_komp is null or v_komp <> p_kompaniya_id then
    return jsonb_build_object('ok', false, 'error', 'Obyekt bu kompaniyaga tegishli emas');
  end if;
  if m ? 'tur' and (m->>'tur') not in ('aosr', 'oraliq_qabul', 'sinov') then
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


drop function if exists public.t2_aosr_asos_qoralama_v1(bigint, bigint, bigint, bigint[], uuid, text, jsonb, boolean);
create or replace function public.t2_aosr_asos_qoralama_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_ids bigint[], p_operation_id uuid, p_kim text default null,
  p_hajm jsonb default null, p_parallel boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_q bigint; h record; v_op uuid; v_id bigint; r jsonb; v_taklif numeric; v_n integer; v_raqam text; v_nom text; en jsonb;
  poz public.t2_aosr_pozitsiya; v_hn numeric; v_rem numeric; v_rs numeric; v_ochiq record; v_b text; v_used numeric;
  v_yar jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb; v_ogoh jsonb := '[]'::jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy');
  end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if coalesce(array_length(p_qator_ids, 1), 0) = 0 or array_length(p_qator_ids, 1) > 200 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_KERAK', 'error', '1 dan 200 tagacha qator tanlang');
  end if;
  if p_hajm is not null and jsonb_typeof(p_hajm) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'p_hajm {"<qator_id>": {hajm_natural, birlik, jami_natural, hajm}} ko''rinishida bo''lsin');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_raqam:' || p_obyekt_id::text, 0));
  for v_q in select distinct x from unnest(p_qator_ids) x order by x loop
    v_op := md5(p_operation_id::text || ':' || v_q::text)::uuid;
    if exists (select 1 from public.t2_aosr where operation_id = v_op) then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'allaqachon');
      continue;
    end if;
    select hh.qator_id, hh.tur, hh.kod, hh.nom, hh.fakt_hajm, p.tur as ota_tur into h
      from public.t2_qator_holat hh
      left join public.t2_qator p on p.id = hh.ota_id
     where hh.qator_id = v_q and hh.obyekt_id = p_obyekt_id and hh.versiya_holat = 'faol';
    if not found or h.tur = 'rz' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qator_yoq'); continue;
    end if;
    if h.tur in ('rs', 'mat', 'ob') and h.ota_tur = 'bl' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'resurs_qatori'); continue;   -- АОСР ishga bog'lanadi, resursga emas
    end if;
    if coalesce(h.fakt_hajm, 0) <= 0 then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'fakt_yoq'); continue;
    end if;
    en := coalesce(p_hajm -> v_q::text, '{}'::jsonb);
    if jsonb_typeof(en) <> 'object' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue;
    end if;
    v_b := nullif(btrim(coalesce(en->>'birlik', '')), '');
    if en ? 'jami_natural' and jsonb_typeof(en->'jami_natural') = 'number' then
      r := public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id, v_q, (en->>'jami_natural')::numeric, v_b);
      if (r->>'ok')::boolean is not true then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'jami_notogri', 'tafsilot', r->>'error'); continue;
      end if;
    end if;
    -- ketma-ketlik: qatorda ochiq ('yangi') akt bo'lsa, yangisi faqat avvalgisi yopilgach (yoki p_parallel)
    select a.id, a.raqam into v_ochiq from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat = 'yangi'
     where b.qator_id = v_q order by a.id limit 1;
    if found then
      if not coalesce(p_parallel, false) then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'avvalgi_akt_ochiq', 'aosr_id', v_ochiq.id, 'raqam', v_ochiq.raqam); continue;
      end if;
      v_ogoh := v_ogoh || jsonb_build_object('qator_id', v_q, 'ogohlantirish', 'parallel: avvalgi akt hali yopilmagan', 'aosr_id', v_ochiq.id, 'raqam', v_ochiq.raqam);
    end if;
    v_hn := null; v_b := null;
    select * into poz from public.t2_aosr_pozitsiya where qator_id = v_q;
    if found then
      if nullif(btrim(coalesce(en->>'birlik', '')), '') is not null and lower(btrim(en->>'birlik')) <> lower(poz.birlik) then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'birlik_nomos', 'birlik', poz.birlik); continue;
      end if;
      v_used := public._t2_aosr_natural_ishlatilgan_v1(v_q);
      v_rem := poz.jami_natural - v_used;
      if v_rem <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue; end if;
      if jsonb_typeof(en->'hajm_natural') = 'number' then v_hn := (en->>'hajm_natural')::numeric; else v_hn := v_rem; end if;
      if v_hn <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue; end if;
      if v_hn > v_rem then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'natural_ortiqcha', 'qoldiq_natural', v_rem, 'birlik', poz.birlik, 'sorandi', v_hn); continue;
      end if;
      v_rs := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      v_taklif := least(round(v_hn / poz.jami_natural * h.fakt_hajm, 6), greatest(v_rs, 0));
      v_b := poz.birlik;
    else
      if jsonb_typeof(en->'hajm_natural') = 'number' then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'pozitsiya_jami_yoq', 'tafsilot', 'jami_natural (+birlik) bering'); continue;
      end if;
      v_taklif := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      if v_taklif <= 0.000001 then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue;
      end if;
      if jsonb_typeof(en->'hajm') = 'number' then
        if (en->>'hajm')::numeric <= 0 or (en->>'hajm')::numeric > v_taklif then
          v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_ortiqcha', 'qoldiq', v_taklif); continue;
        end if;
        v_taklif := (en->>'hajm')::numeric;
      end if;
    end if;
    select coalesce(max((substring(a.raqam from '^A-(\d+)$'))::integer), 0) + 1 into v_n from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.tur = 'aosr';
    v_raqam := 'A-' || lpad(v_n::text, 4, '0');
    v_nom := left(coalesce(nullif(btrim(h.nom), ''), nullif(btrim(h.kod), ''), 'qator ' || v_q::text), 300);
    r := public.t2_aosr_yoz_v2(p_kompaniya_id, p_obyekt_id,
           jsonb_build_object('tur', 'aosr', 'raqam', v_raqam, 'ish_nomi', v_nom, 'sana', current_date,
                              'izoh', 'avto: slichitelniy asosi (hajm fakt jurnalidan taklif qilingan)'),
           null, null, v_op, coalesce(p_kim, 'slichitelniy'));
    if r is null or coalesce((r->>'ok')::boolean, false) is not true then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'yozilmadi', 'tafsilot', left(coalesce(r::text, ''), 300)); continue;
    end if;
    v_id := (r->>'id')::bigint;
    insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm, hajm_natural, birlik) values (v_id, v_q, p_kompaniya_id, v_taklif, v_hn, v_b)
      on conflict (aosr_id, qator_id) do update set hajm = excluded.hajm, hajm_natural = excluded.hajm_natural, birlik = excluded.birlik;
    v_yar := v_yar || jsonb_strip_nulls(jsonb_build_object('qator_id', v_q, 'aosr_id', v_id, 'raqam', v_raqam, 'hajm', v_taklif,
                'hajm_natural', v_hn, 'birlik', v_b, 'qoldiq_natural', case when v_hn is null then null else v_rem - v_hn end));
  end loop;
  return jsonb_build_object('ok', true, 'yaratildi', v_yar, 'otkazildi', v_otk, 'ogohlantirish', v_ogoh);
end $$;


do $$
declare f text;
begin
  foreach f in array array['t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)', 't2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;