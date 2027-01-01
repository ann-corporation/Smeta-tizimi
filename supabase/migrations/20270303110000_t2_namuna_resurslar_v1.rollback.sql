-- Rollback 20270303110000_t2_namuna_resurslar_v1: t2_namuna_obyekt_yarat_v1 ning 20270212004960 dagi AYNAN avvalgi ta'rifi. Ma'lumot o'zgarmaydi:
-- yangi shaklda yaratilgan namunalar (resurslari bilan) joyida qoladi va «Namuna - o'chirish» bilan o'chiriladi.
begin;

do $pre$
declare v_h text;
begin
  select md5(regexp_replace(p.prosrc, '\s+', '', 'g')) into v_h from pg_proc p where p.oid = to_regprocedure('public.t2_namuna_obyekt_yarat_v1(bigint,bigint,uuid)');
  if v_h is null or v_h not in ('e405eda72e2907eaebabf9b662c7c3f6', '68507d7c20cfdc855b4f77c02f9d0f99') then
    raise exception 'NAMUNA_RESURSLAR: t2_namuna_obyekt_yarat_v1 kutilgan ta''rifda emas (%) - rollback qo''llanmaydi', v_h;
  end if;
end $pre$;

create or replace function public.t2_namuna_obyekt_yarat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_rol text; v_bor bigint; v_nom text := 'Namuna obyekt'; v_res jsonb; v_ob bigint; v_akt bigint; v_fakt jsonb;
  v_rows jsonb; v_qat jsonb; v_f2 jsonb; v_fk jsonb; v_oy date := date_trunc('month', current_date)::date;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev || jsonb_build_object('takror', true); end if;
  -- Kompaniya 17 (prod, haqiqiy mijoz) hech qachon tegilmaydi.
  if p_kompaniya_id is null or p_kompaniya_id = 17 then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_YOPIQ'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('admin', 'superadmin', 'boss', 'director', 'pto') then raise exception 'WRITE_ROLE_REQUIRED' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_namuna_obyekt:' || p_kompaniya_id, 0));
  -- Kompaniyaga BITTA faol namuna: bor bo'lsa - o'sha (token ham, qator ham ikkinchi marta yaratilmaydi).
  select id into v_bor from public.t2_obyekt where kompaniya_id = p_kompaniya_id and namuna and holat <> 'bekor' limit 1;
  if v_bor is not null then
    return jsonb_build_object('ok', true, 'takror', true, 'obyekt_id', v_bor,
      'akt_id', (select a.id from public.t2_akt a where a.obyekt_id = v_bor and a.tur = 'f2' and a.holat <> 'bekor' order by a.id limit 1));
  end if;
  if exists (select 1 from public.t2_obyekt where kompaniya_id = p_kompaniya_id and nom = v_nom and holat <> 'bekor') then
    v_nom := 'Namuna obyekt ' || to_char(now(), 'YYMMDDHH24MISS');
  end if;

  begin
    v_res := public.t2_obyekt_yarat_v1(p_kompaniya_id, p_actor_id, null, v_nom, md5(p_operation_id::text || ':obyekt')::uuid);
    if coalesce((v_res ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_OBYEKT:%', coalesce(v_res ->> 'code', '?'); end if;
    v_ob := (v_res ->> 'obyekt_id')::bigint;
    update public.t2_obyekt set namuna = true, izoh = 'Namuna (uydirma) ma''lumot - tizimni sinash uchun. Istalgan vaqt o''chirishingiz mumkin.' where id = v_ob;

    -- 2 bo'lim x 9 ish. Narx/hajm butun yoki 1 xonali o'nli son: summa = hajm x narx AYNAN (yaxlitlashsiz). Asl smeta formulasi o'zgarmaydi.
    v_rows := '[
      {"local_id":"s1","tur":"rz","kod":"1","nom":"ЗЕМЛЯНЫЕ И ФУНДАМЕНТНЫЕ РАБОТЫ"},
      {"local_id":"b1","parent_local_id":"s1","tur":"bl","kod":"1.1","nom":"Разработка грунта экскаватором","birlik":"м3","hajm":320,"narx":18500,"summa":5920000},
      {"local_id":"b2","parent_local_id":"s1","tur":"bl","kod":"1.2","nom":"Планировка площадей","birlik":"м2","hajm":480,"narx":4200,"summa":2016000},
      {"local_id":"b3","parent_local_id":"s1","tur":"bl","kod":"1.3","nom":"Уплотнение грунта щебнем","birlik":"м3","hajm":45,"narx":215000,"summa":9675000},
      {"local_id":"b4","parent_local_id":"s1","tur":"bl","kod":"1.4","nom":"Устройство песчаной подготовки","birlik":"м3","hajm":38,"narx":142000,"summa":5396000},
      {"local_id":"b5","parent_local_id":"s1","tur":"bl","kod":"1.5","nom":"Бетонная подготовка В7.5","birlik":"м3","hajm":22,"narx":780000,"summa":17160000},
      {"local_id":"b6","parent_local_id":"s1","tur":"bl","kod":"1.6","nom":"Армирование фундаментов","birlik":"т","hajm":3.5,"narx":9200000,"summa":32200000},
      {"local_id":"b7","parent_local_id":"s1","tur":"bl","kod":"1.7","nom":"Бетон фундаментов В15","birlik":"м3","hajm":64,"narx":920000,"summa":58880000},
      {"local_id":"b8","parent_local_id":"s1","tur":"bl","kod":"1.8","nom":"Гидроизоляция обмазочная","birlik":"м2","hajm":210,"narx":38500,"summa":8085000},
      {"local_id":"b9","parent_local_id":"s1","tur":"bl","kod":"1.9","nom":"Обратная засыпка пазух","birlik":"м3","hajm":150,"narx":26500,"summa":3975000},
      {"local_id":"s2","tur":"rz","kod":"2","nom":"СТЕНЫ И КРОВЛЯ"},
      {"local_id":"b10","parent_local_id":"s2","tur":"bl","kod":"2.1","nom":"Кладка наружных стен из кирпича","birlik":"м3","hajm":85,"narx":1480000,"summa":125800000},
      {"local_id":"b11","parent_local_id":"s2","tur":"bl","kod":"2.2","nom":"Кладка перегородок","birlik":"м2","hajm":260,"narx":118000,"summa":30680000},
      {"local_id":"b12","parent_local_id":"s2","tur":"bl","kod":"2.3","nom":"Устройство перемычек","birlik":"шт","hajm":42,"narx":175000,"summa":7350000},
      {"local_id":"b13","parent_local_id":"s2","tur":"bl","kod":"2.4","nom":"Монтаж плит перекрытия","birlik":"шт","hajm":30,"narx":960000,"summa":28800000},
      {"local_id":"b14","parent_local_id":"s2","tur":"bl","kod":"2.5","nom":"Устройство стяжки","birlik":"м2","hajm":410,"narx":64000,"summa":26240000},
      {"local_id":"b15","parent_local_id":"s2","tur":"bl","kod":"2.6","nom":"Устройство кровли из профнастила","birlik":"м2","hajm":360,"narx":142000,"summa":51120000},
      {"local_id":"b16","parent_local_id":"s2","tur":"bl","kod":"2.7","nom":"Монтаж водосточной системы","birlik":"м","hajm":96,"narx":87000,"summa":8352000},
      {"local_id":"b17","parent_local_id":"s2","tur":"bl","kod":"2.8","nom":"Штукатурка стен","birlik":"м2","hajm":920,"narx":52000,"summa":47840000},
      {"local_id":"b18","parent_local_id":"s2","tur":"bl","kod":"2.9","nom":"Окраска фасада","birlik":"м2","hajm":540,"narx":41000,"summa":22140000}
    ]'::jsonb;
    v_res := public.t2_smeta_import_bulk_v1(p_kompaniya_id, p_actor_id, v_ob, md5(p_operation_id::text || ':smeta')::uuid, null, v_rows);
    if coalesce((v_res ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_SMETA:%', coalesce(v_res ->> 'code', '?'); end if;

    -- FAKT: birinchi 8 ish (bajarilgan hajm; 7-ish qisman). Keyin F-2 qoralama AYNAN shu fakt hajmi bilan (F-2 faktdan oshmaydi).
    select jsonb_agg(jsonb_build_object('qator_id', q.id, 'hajm', f.h) order by q.tartib) into v_fk
      from public.t2_qator q
      join (values ('1.1', 320::numeric), ('1.2', 480), ('1.3', 45), ('1.4', 38), ('1.5', 22), ('1.6', 3.5), ('1.7', 40), ('1.8', 120)) f(kod, h) on f.kod = q.kod
     where q.obyekt_id = v_ob and q.tur = 'bl' and q.versiya_holat = 'faol';
    if v_fk is null or jsonb_array_length(v_fk) <> 8 then raise exception 'NAMUNA_QATOR_TOPILMADI'; end if;
    v_fakt := public.t2_fakt_yoz_v2(v_ob, current_date, v_fk, p_actor_id, md5(p_operation_id::text || ':fakt')::uuid, 'Namuna fakt', null, null);
    if coalesce((v_fakt ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_FAKT:%', coalesce(v_fakt ->> 'code', v_fakt ->> 'sabab', '?'); end if;

    v_f2 := public.t2_akt_yarat(v_ob, 'f2', v_oy, v_fk, 'NAMUNA-1', md5(p_operation_id::text || ':f2')::uuid, 'frontend', 'actor:' || p_actor_id, false);
    if coalesce((v_f2 ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_F2:%', coalesce(v_f2 ->> 'sabab', '?'); end if;
    v_akt := (v_f2 ->> 'akt_id')::bigint;
  exception when others then
    return jsonb_build_object('ok', false, 'code', 'NAMUNA_XATO', 'xato', left(sqlerrm, 200));
  end;

  perform public.t2_audit_yoz(p_kompaniya_id, 'namuna_obyekt_yarat', 'obyekt', v_ob, format('obyekt=%s; akt=%s; actor_id=%s', v_ob, v_akt, p_actor_id), 'actor:' || p_actor_id, null);
  v_prev := jsonb_build_object('ok', true, 'takror', false, 'obyekt_id', v_ob, 'akt_id', v_akt, 'nom', v_nom, 'qator_soni', 20, 'token', 0);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'namuna_obyekt_yarat', v_prev);
  return v_prev;
end $$;

revoke all on function public.t2_namuna_obyekt_yarat_v1(bigint, bigint, uuid) from public, anon, authenticated;
grant execute on function public.t2_namuna_obyekt_yarat_v1(bigint, bigint, uuid) to service_role;

commit;
