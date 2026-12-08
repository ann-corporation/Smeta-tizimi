-- Rollback 20270212002200_t2_aosr_kop_akt_v1: eski funksiyalar tiklanadi; natural ustunlar va pozitsiya jadvali OLIB TASHLANADI (natural ma'lumot yo'qoladi; ulush hajm saqlanadi).
drop view if exists public.t2_aosr_natural_qamrov_v1;
drop trigger if exists t2_aosr_bog_natural_tr on public.t2_aosr_bog;
drop function if exists public._t2_aosr_bog_natural_tr_v1();
drop function if exists public.t2_aosr_pozitsiya_jami_v1(bigint, bigint, bigint, numeric, text, uuid);
drop function if exists public.t2_aosr_asos_qoralama_v1(bigint, bigint, bigint, bigint[], uuid, text, jsonb, boolean);
CREATE OR REPLACE FUNCTION public.t2_aosr_asos_qoralama_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_ids bigint[], p_operation_id uuid, p_kim text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_q bigint; h record; v_op uuid; v_id bigint; r jsonb; v_taklif numeric; v_n integer; v_raqam text; v_nom text;
  v_yar jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb;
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
    v_taklif := h.fakt_hajm - coalesce((select sum(b.hajm) from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor' where b.qator_id = v_q), 0);
    if v_taklif <= 0.000001 then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue;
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
    insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm) values (v_id, v_q, p_kompaniya_id, v_taklif)
      on conflict (aosr_id, qator_id) do update set hajm = excluded.hajm;
    v_yar := v_yar || jsonb_build_object('qator_id', v_q, 'aosr_id', v_id, 'raqam', v_raqam, 'hajm', v_taklif);
  end loop;
  return jsonb_build_object('ok', true, 'yaratildi', v_yar, 'otkazildi', v_otk);
end $function$;
CREATE OR REPLACE FUNCTION public.t2_aosr_bog_hajm_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint, p_bog jsonb, p_operation_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  a public.t2_aosr; e jsonb; v_q bigint; v_h numeric; v_son integer := 0; v_chiq integer := 0;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');   -- texnadzor ('inspektor') yoza olmaydi
  select * into a from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id and holat <> 'bekor' for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi');
  end if;
  if a.holat = 'tasdiqlangan' then
    return jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan aktning bog''i o''zgarmaydi');
  end if;
  if exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = p_aosr_id and q.holat in ('yuborilgan', 'ko_rilmoqda')) then
    return jsonb_build_object('ok', false, 'code', 'TAQDIMDA', 'error', 'Akt qarshi tomonga yuborilgan, qaror kutilmoqda - avval qaytarib oling');
  end if;
  if p_bog is null or jsonb_typeof(p_bog) <> 'array' or jsonb_array_length(p_bog) = 0 or jsonb_array_length(p_bog) > 500 then
    return jsonb_build_object('ok', false, 'code', 'BOG_KERAK', 'error', '1 dan 500 tagacha qator tanlang');
  end if;
  for e in select x from jsonb_array_elements(p_bog) x loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'qator_id', '') !~ '^\d{1,18}$' then
      return jsonb_build_object('ok', false, 'code', 'BOG_NOTOGRI', 'error', 'qator_id raqam bo''lishi shart');
    end if;
    v_q := (e->>'qator_id')::bigint;
    if not exists (select 1 from public.t2_qator q where q.id = v_q and q.obyekt_id = a.obyekt_id and coalesce(q.versiya_holat, 'faol') = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ', 'error', 'Qator bu obyektning joriy smetasida topilmadi: ' || v_q);
    end if;
    if coalesce((e->>'ochir')::boolean, false) then
      delete from public.t2_aosr_bog where aosr_id = p_aosr_id and qator_id = v_q;
      if found then v_chiq := v_chiq + 1; end if;
      continue;
    end if;
    v_h := null;
    if jsonb_typeof(e->'hajm') = 'number' then
      v_h := (e->>'hajm')::numeric;
      if v_h < 0 then return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'Hajm manfiy bo''lmasin: qator ' || v_q); end if;
    elsif e ? 'hajm' and jsonb_typeof(e->'hajm') <> 'null' then
      return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'Hajm raqam bo''lishi shart: qator ' || v_q);
    end if;
    insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm) values (p_aosr_id, v_q, p_kompaniya_id, v_h)
      on conflict (aosr_id, qator_id) do update set hajm = excluded.hajm;
    v_son := v_son + 1;
  end loop;
  return jsonb_build_object('ok', true, 'aosr_id', p_aosr_id, 'saqlandi', v_son, 'olib_tashlandi', v_chiq);
end $function$;
drop function if exists public._t2_aosr_pozitsiya_belgila_v1(bigint, bigint, numeric, text);
drop function if exists public._t2_aosr_natural_ishlatilgan_v1(bigint, bigint);
drop function if exists public._t2_aosr_ulush_ishlatilgan_v1(bigint, bigint);
alter table public.t2_aosr_bog drop constraint if exists t2_aosr_bog_hajm_natural_check;
alter table public.t2_aosr_bog drop column if exists hajm_natural;
alter table public.t2_aosr_bog drop column if exists birlik;
drop table if exists public.t2_aosr_pozitsiya;
revoke all on function public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text) from public, anon, authenticated;
grant execute on function public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text) to service_role;
