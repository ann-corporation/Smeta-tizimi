-- 20270303110000 - NAMUNA OBYEKT resurslari v1. Faqat t2_namuna_obyekt_yarat_v1 (20270212004960) almashtiriladi: imzo, SECURITY DEFINER, search_path, grant,
-- idempotentlik, kompaniya 17 bloki, 0 token va atomiklik o'zgarmaydi. Jadval/ustun/indeks yo'q, mavjud ma'lumotga tegilmaydi.
-- MUAMMO: namunaning 18 ishi narxni o'zida olib yurardi, resurs qatori yo'q edi. F-2 tahrirlagich va hujjat (f2Qatorlar, f2Hujjat) pulni FAQAT resurslardan
--   oladi - yangi foydalanuvchi ko'rgan birinchi F-2 «0,00» chiqardi. Ustiga import oxiridagi t2_rollup bolasi yo'q ish summasini NULL qiladi - obyekt jami bo'sh edi.
-- YECHIM: 1) har ishga resurslar (tur 'rs', ЧЕЛ/МАШ/МАТ): birlik narxi o'zgarmagan, to'g'ridan-to'g'ri xarajat jami avvalgidek 491 629 000 (ustamasiz, QQS siz);
--   2) F-2 qoralama sahifaning o'z yo'li bilan yoziladi (t2_akt_yarat_v2 + native_f2_preparation): ish narxsiz, resurs narx va summa bilan, jami 113 787 000.
-- Yangi pul formulasi yo'q: jami yadrodan (t2_rollup, t2_obyekt_jami, t2_akt_qator.summa). Beton va rastvor (М3) ni mavjud trigger БЕЗСКЛАД qiladi - bu ham material.
--   3) ESKI namuna (faol resurs qatori yo'q - F-2 si 0,00) shu tugma bosilganda yangisiga ALMASHADI: eskisi korzinkaga (holat='bekor', aktlari t2_akt_bekor bilan,
--      ya'ni tarix saqlanadi), yangisi o'rniga. Hammasi bitta blokda: yangisi yaratilmasa eskisi ham joyida qoladi. Tasdiqlangan akti bor namunaga tegilmaydi.
-- Domen: loyiha (t2_namuna_obyekt prefiksi). Applied: YO'Q (L0 qo'llaydi: avval acceptance, ROLLBACK).
-- versiya: t2_qator o'quvchisi faqat versiya_holat='faol' (smeta asosi, A toifa).

begin;

-- Drift himoyasi: jonli tana 20270212004960 dagi yoki shu migratsiyaning o'zi bo'lishi shart (md5, bo'shliqsiz) - aks holda rollback noto'g'ri narsani tiklaydi.
do $pre$
declare v_h text;
begin
  select md5(regexp_replace(p.prosrc, '\s+', '', 'g')) into v_h from pg_proc p where p.oid = to_regprocedure('public.t2_namuna_obyekt_yarat_v1(bigint,bigint,uuid)');
  if v_h is null or v_h not in ('68507d7c20cfdc855b4f77c02f9d0f99', 'e405eda72e2907eaebabf9b662c7c3f6') then
    raise exception 'NAMUNA_RESURSLAR: t2_namuna_obyekt_yarat_v1 kutilgan ta''rifda emas (%) - rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
end $pre$;

create or replace function public.t2_namuna_obyekt_yarat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_rol text; v_bor bigint; v_nom text := 'Namuna obyekt'; v_res jsonb; v_ob bigint; v_akt bigint; v_fakt jsonb;
  v_rows jsonb; v_f2 jsonb; v_f2q jsonb; v_fk jsonb; v_oy date := date_trunc('month', current_date)::date; v_eski bigint; v_a record;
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
  -- Eski shakldagi namuna (resurs qatori yo'q): F-2 si 0,00 chiqadi - pastda yangisiga almashadi (tasdiqlangan F-2 si bo'lmasa).
  if v_bor is not null and not exists (select 1 from public.t2_qator where obyekt_id = v_bor and tur = 'rs' and versiya_holat = 'faol')
     and not exists (select 1 from public.t2_akt where obyekt_id = v_bor and tur = 'f2' and holat = 'tasdiqlangan') then
    v_eski := v_bor; v_bor := null;
  end if;
  if v_bor is not null then
    return jsonb_build_object('ok', true, 'takror', true, 'obyekt_id', v_bor,
      'akt_id', (select a.id from public.t2_akt a where a.obyekt_id = v_bor and a.tur = 'f2' and a.holat <> 'bekor' order by a.id limit 1));
  end if;
  if exists (select 1 from public.t2_obyekt where kompaniya_id = p_kompaniya_id and nom = v_nom and holat <> 'bekor' and id is distinct from v_eski) then
    v_nom := 'Namuna obyekt ' || to_char(now(), 'YYMMDDHH24MISS');
  end if;

  begin
    if v_eski is not null then
      for v_a in select id from public.t2_akt where obyekt_id = v_eski and holat <> 'bekor' order by id loop
        perform public.t2_akt_bekor(v_a.id, 'namuna yangilandi', null, 'actor:' || p_actor_id);
      end loop;
      update public.t2_obyekt set holat = 'bekor' where id = v_eski;
    end if;
    v_res := public.t2_obyekt_yarat_v1(p_kompaniya_id, p_actor_id, null, v_nom, md5(p_operation_id::text || ':obyekt')::uuid);
    if coalesce((v_res ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_OBYEKT:%', coalesce(v_res ->> 'code', '?'); end if;
    v_ob := (v_res ->> 'obyekt_id')::bigint;
    update public.t2_obyekt set namuna = true, izoh = 'Namuna (uydirma) ma''lumot - tizimni sinash uchun. Istalgan vaqt o''chirishingiz mumkin.' where id = v_ob;

    -- namuna_resurslar_v1: 2 bo'lim x 9 ish, har ishning resurslari bilan (haqiqiy LRV + RES importi shakli). Ish: hajm va summa (= resurslari yig'indisi,
    -- narxi yo'q - NULL, 0 emas); pul resurslarda: hajm = norma x ish hajmi, summa = hajm x narx AYNAN (yaxlitlashsiz). Import oxiridagi t2_rollup
    -- ish va bo'lim summasini resurslardan yig'adi, obyekt jami esa faqat barglardan - ikki marta sanalmaydi.
    v_rows := '[
      {"local_id":"s1","tur":"rz","kod":"1","nom":"ЗЕМЛЯНЫЕ И ФУНДАМЕНТНЫЕ РАБОТЫ"},
      {"local_id":"b1","parent_local_id":"s1","tur":"bl","kod":"1.1","nom":"Разработка грунта экскаватором","birlik":"м3","hajm":320,"summa":5920000},
        {"local_id":"b1r1","parent_local_id":"b1","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.05,"hajm":16,"narx":30000,"summa":480000},
        {"local_id":"b1r2","parent_local_id":"b1","tur":"rs","nom":"Экскаватор","birlik":"МАШ.-Ч","norma":0.05,"hajm":16,"narx":340000,"summa":5440000},
      {"local_id":"b2","parent_local_id":"s1","tur":"bl","kod":"1.2","nom":"Планировка площадей","birlik":"м2","hajm":480,"summa":2016000},
        {"local_id":"b2r1","parent_local_id":"b2","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.02,"hajm":9.6,"narx":30000,"summa":288000},
        {"local_id":"b2r2","parent_local_id":"b2","tur":"rs","nom":"Бульдозер","birlik":"МАШ.-Ч","norma":0.012,"hajm":5.76,"narx":300000,"summa":1728000},
      {"local_id":"b3","parent_local_id":"s1","tur":"bl","kod":"1.3","nom":"Уплотнение грунта щебнем","birlik":"м3","hajm":45,"summa":9675000},
        {"local_id":"b3r1","parent_local_id":"b3","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.9,"hajm":40.5,"narx":30000,"summa":1215000},
        {"local_id":"b3r2","parent_local_id":"b3","tur":"rs","nom":"Трамбовка пневматическая","birlik":"МАШ.-Ч","norma":0.4,"hajm":18,"narx":45000,"summa":810000},
        {"local_id":"b3r3","parent_local_id":"b3","tur":"rs","nom":"Щебень","birlik":"М3","norma":1.25,"hajm":56.25,"narx":136000,"summa":7650000},
      {"local_id":"b4","parent_local_id":"s1","tur":"bl","kod":"1.4","nom":"Устройство песчаной подготовки","birlik":"м3","hajm":38,"summa":5396000},
        {"local_id":"b4r1","parent_local_id":"b4","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":1.2,"hajm":45.6,"narx":30000,"summa":1368000},
        {"local_id":"b4r2","parent_local_id":"b4","tur":"rs","nom":"Песок строительный","birlik":"М3","norma":1.06,"hajm":40.28,"narx":100000,"summa":4028000},
      {"local_id":"b5","parent_local_id":"s1","tur":"bl","kod":"1.5","nom":"Бетонная подготовка В7.5","birlik":"м3","hajm":22,"summa":17160000},
        {"local_id":"b5r1","parent_local_id":"b5","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":2,"hajm":44,"narx":30000,"summa":1320000},
        {"local_id":"b5r2","parent_local_id":"b5","tur":"rs","nom":"Вибратор глубинный","birlik":"МАШ.-Ч","norma":0.3,"hajm":6.6,"narx":20000,"summa":132000},
        {"local_id":"b5r3","parent_local_id":"b5","tur":"rs","nom":"Бетон В7.5","birlik":"М3","norma":1.02,"hajm":22.44,"narx":700000,"summa":15708000},
      {"local_id":"b6","parent_local_id":"s1","tur":"bl","kod":"1.6","nom":"Армирование фундаментов","birlik":"т","hajm":3.5,"summa":32200000},
        {"local_id":"b6r1","parent_local_id":"b6","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":24,"hajm":84,"narx":30000,"summa":2520000},
        {"local_id":"b6r2","parent_local_id":"b6","tur":"rs","nom":"Кран автомобильный","birlik":"МАШ.-Ч","norma":0.5,"hajm":1.75,"narx":400000,"summa":700000},
        {"local_id":"b6r3","parent_local_id":"b6","tur":"rs","nom":"Арматура А-III","birlik":"Т","norma":1.035,"hajm":3.6225,"narx":8000000,"summa":28980000},
      {"local_id":"b7","parent_local_id":"s1","tur":"bl","kod":"1.7","nom":"Бетон фундаментов В15","birlik":"м3","hajm":64,"summa":58880000},
        {"local_id":"b7r1","parent_local_id":"b7","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":3,"hajm":192,"narx":30000,"summa":5760000},
        {"local_id":"b7r2","parent_local_id":"b7","tur":"rs","nom":"Вибратор глубинный","birlik":"МАШ.-Ч","norma":0.9,"hajm":57.6,"narx":20000,"summa":1152000},
        {"local_id":"b7r3","parent_local_id":"b7","tur":"rs","nom":"Бетон В15","birlik":"М3","norma":1.015,"hajm":64.96,"narx":800000,"summa":51968000},
      {"local_id":"b8","parent_local_id":"s1","tur":"bl","kod":"1.8","nom":"Гидроизоляция обмазочная","birlik":"м2","hajm":210,"summa":8085000},
        {"local_id":"b8r1","parent_local_id":"b8","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.35,"hajm":73.5,"narx":30000,"summa":2205000},
        {"local_id":"b8r2","parent_local_id":"b8","tur":"rs","nom":"Мастика битумная","birlik":"КГ","norma":2,"hajm":420,"narx":14000,"summa":5880000},
      {"local_id":"b9","parent_local_id":"s1","tur":"bl","kod":"1.9","nom":"Обратная засыпка пазух","birlik":"м3","hajm":150,"summa":3975000},
        {"local_id":"b9r1","parent_local_id":"b9","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.25,"hajm":37.5,"narx":30000,"summa":1125000},
        {"local_id":"b9r2","parent_local_id":"b9","tur":"rs","nom":"Бульдозер","birlik":"МАШ.-Ч","norma":0.06,"hajm":9,"narx":300000,"summa":2700000},
        {"local_id":"b9r3","parent_local_id":"b9","tur":"rs","nom":"Вода","birlik":"М3","norma":0.1,"hajm":15,"narx":10000,"summa":150000},
      {"local_id":"s2","tur":"rz","kod":"2","nom":"СТЕНЫ И КРОВЛЯ"},
      {"local_id":"b10","parent_local_id":"s2","tur":"bl","kod":"2.1","nom":"Кладка наружных стен из кирпича","birlik":"м3","hajm":85,"summa":125800000},
        {"local_id":"b10r1","parent_local_id":"b10","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":5.2,"hajm":442,"narx":30000,"summa":13260000},
        {"local_id":"b10r2","parent_local_id":"b10","tur":"rs","nom":"Кран автомобильный","birlik":"МАШ.-Ч","norma":0.2,"hajm":17,"narx":400000,"summa":6800000},
        {"local_id":"b10r3","parent_local_id":"b10","tur":"rs","nom":"Раствор кладочный","birlik":"М3","norma":0.24,"hajm":20.4,"narx":600000,"summa":12240000},
        {"local_id":"b10r4","parent_local_id":"b10","tur":"rs","nom":"Кирпич керамический","birlik":"ТЫС.ШТ","norma":0.4,"hajm":34,"narx":2750000,"summa":93500000},
      {"local_id":"b11","parent_local_id":"s2","tur":"bl","kod":"2.2","nom":"Кладка перегородок","birlik":"м2","hajm":260,"summa":30680000},
        {"local_id":"b11r1","parent_local_id":"b11","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":1.2,"hajm":312,"narx":30000,"summa":9360000},
        {"local_id":"b11r2","parent_local_id":"b11","tur":"rs","nom":"Кран автомобильный","birlik":"МАШ.-Ч","norma":0.01,"hajm":2.6,"narx":400000,"summa":1040000},
        {"local_id":"b11r3","parent_local_id":"b11","tur":"rs","nom":"Раствор кладочный","birlik":"М3","norma":0.02,"hajm":5.2,"narx":600000,"summa":3120000},
        {"local_id":"b11r4","parent_local_id":"b11","tur":"rs","nom":"Кирпич керамический","birlik":"ТЫС.ШТ","norma":0.024,"hajm":6.24,"narx":2750000,"summa":17160000},
      {"local_id":"b12","parent_local_id":"s2","tur":"bl","kod":"2.3","nom":"Устройство перемычек","birlik":"шт","hajm":42,"summa":7350000},
        {"local_id":"b12r1","parent_local_id":"b12","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.5,"hajm":21,"narx":30000,"summa":630000},
        {"local_id":"b12r2","parent_local_id":"b12","tur":"rs","nom":"Кран автомобильный","birlik":"МАШ.-Ч","norma":0.1,"hajm":4.2,"narx":400000,"summa":1680000},
        {"local_id":"b12r3","parent_local_id":"b12","tur":"rs","nom":"Перемычка железобетонная","birlik":"ШТ","norma":1,"hajm":42,"narx":120000,"summa":5040000},
      {"local_id":"b13","parent_local_id":"s2","tur":"bl","kod":"2.4","nom":"Монтаж плит перекрытия","birlik":"шт","hajm":30,"summa":28800000},
        {"local_id":"b13r1","parent_local_id":"b13","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":2,"hajm":60,"narx":30000,"summa":1800000},
        {"local_id":"b13r2","parent_local_id":"b13","tur":"rs","nom":"Кран автомобильный","birlik":"МАШ.-Ч","norma":0.25,"hajm":7.5,"narx":400000,"summa":3000000},
        {"local_id":"b13r3","parent_local_id":"b13","tur":"rs","nom":"Раствор кладочный","birlik":"М3","norma":0.05,"hajm":1.5,"narx":600000,"summa":900000},
        {"local_id":"b13r4","parent_local_id":"b13","tur":"rs","nom":"Плита перекрытия","birlik":"ШТ","norma":1,"hajm":30,"narx":770000,"summa":23100000},
      {"local_id":"b14","parent_local_id":"s2","tur":"bl","kod":"2.5","nom":"Устройство стяжки","birlik":"м2","hajm":410,"summa":26240000},
        {"local_id":"b14r1","parent_local_id":"b14","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.6,"hajm":246,"narx":30000,"summa":7380000},
        {"local_id":"b14r2","parent_local_id":"b14","tur":"rs","nom":"Кран автомобильный","birlik":"МАШ.-Ч","norma":0.01,"hajm":4.1,"narx":400000,"summa":1640000},
        {"local_id":"b14r3","parent_local_id":"b14","tur":"rs","nom":"Раствор цементный","birlik":"М3","norma":0.07,"hajm":28.7,"narx":600000,"summa":17220000},
      {"local_id":"b15","parent_local_id":"s2","tur":"bl","kod":"2.6","nom":"Устройство кровли из профнастила","birlik":"м2","hajm":360,"summa":51120000},
        {"local_id":"b15r1","parent_local_id":"b15","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.8,"hajm":288,"narx":30000,"summa":8640000},
        {"local_id":"b15r2","parent_local_id":"b15","tur":"rs","nom":"Кран автомобильный","birlik":"МАШ.-Ч","norma":0.02,"hajm":7.2,"narx":400000,"summa":2880000},
        {"local_id":"b15r3","parent_local_id":"b15","tur":"rs","nom":"Профнастил","birlik":"М2","norma":1.1,"hajm":396,"narx":100000,"summa":39600000},
      {"local_id":"b16","parent_local_id":"s2","tur":"bl","kod":"2.7","nom":"Монтаж водосточной системы","birlik":"м","hajm":96,"summa":8352000},
        {"local_id":"b16r1","parent_local_id":"b16","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.4,"hajm":38.4,"narx":30000,"summa":1152000},
        {"local_id":"b16r2","parent_local_id":"b16","tur":"rs","nom":"Труба водосточная","birlik":"М","norma":1,"hajm":96,"narx":75000,"summa":7200000},
      {"local_id":"b17","parent_local_id":"s2","tur":"bl","kod":"2.8","nom":"Штукатурка стен","birlik":"м2","hajm":920,"summa":47840000},
        {"local_id":"b17r1","parent_local_id":"b17","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.9,"hajm":828,"narx":30000,"summa":24840000},
        {"local_id":"b17r2","parent_local_id":"b17","tur":"rs","nom":"Раствор цементный","birlik":"М3","norma":0.04,"hajm":36.8,"narx":600000,"summa":22080000},
        {"local_id":"b17r3","parent_local_id":"b17","tur":"rs","nom":"Вода","birlik":"М3","norma":0.1,"hajm":92,"narx":10000,"summa":920000},
      {"local_id":"b18","parent_local_id":"s2","tur":"bl","kod":"2.9","nom":"Окраска фасада","birlik":"м2","hajm":540,"summa":22140000},
        {"local_id":"b18r1","parent_local_id":"b18","tur":"rs","nom":"Затраты труда рабочих","birlik":"ЧЕЛ.-Ч","norma":0.5,"hajm":270,"narx":30000,"summa":8100000},
        {"local_id":"b18r2","parent_local_id":"b18","tur":"rs","nom":"Краска фасадная","birlik":"КГ","norma":0.5,"hajm":270,"narx":50000,"summa":13500000},
        {"local_id":"b18r3","parent_local_id":"b18","tur":"rs","nom":"Вода","birlik":"М3","norma":0.1,"hajm":54,"narx":10000,"summa":540000}
    ]'::jsonb;
    v_res := public.t2_smeta_import_bulk_v1(p_kompaniya_id, p_actor_id, v_ob, md5(p_operation_id::text || ':smeta')::uuid, null, v_rows);
    if coalesce((v_res ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_SMETA:%', coalesce(v_res ->> 'code', '?'); end if;

    -- FAKT: birinchi 8 ish (bajarilgan hajm; 7- va 8-ish qisman), faqat ish qatoriga - resurs fakti normadan hosila. Keyin F-2 qoralama AYNAN shu fakt hajmi bilan.
    select jsonb_agg(jsonb_build_object('qator_id', q.id, 'hajm', f.h) order by q.tartib) into v_fk
      from public.t2_qator q
      join (values ('1.1', 320::numeric), ('1.2', 480), ('1.3', 45), ('1.4', 38), ('1.5', 22), ('1.6', 3.5), ('1.7', 40), ('1.8', 120)) f(kod, h) on f.kod = q.kod
     where q.obyekt_id = v_ob and q.tur = 'bl' and q.versiya_holat = 'faol';
    if v_fk is null or jsonb_array_length(v_fk) <> 8 then raise exception 'NAMUNA_QATOR_TOPILMADI'; end if;
    v_fakt := public.t2_fakt_yoz_v2(v_ob, current_date, v_fk, p_actor_id, md5(p_operation_id::text || ':fakt')::uuid, 'Namuna fakt', null, null);
    if coalesce((v_fakt ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_FAKT:%', coalesce(v_fakt ->> 'code', v_fakt ->> 'sabab', '?'); end if;

    -- F-2 qoralama - «F-2 tayyorlash» sahifasining o'z saqlash yo'li (t2_akt_yarat_v2) va o'z yuki (f2Yuk, lib/f2-tayyor.ts): ish - faqat hajm, narxsiz;
    -- resurs - hajm (norma x bajarilgan hajm), narx, summa. raw_snapshot.source shu sahifaniki: qoralama ochilganda kiritmalar tiklanadi (davomMumkinmi).
    select jsonb_agg(x.q order by x.tartib) into v_f2q from (
      select b.tartib, jsonb_build_object('qator_id', b.id, 'certified_quantity', f.h, 'price_intentionally_absent', true,
               'raw_snapshot', jsonb_build_object('source', 'native_f2_preparation', 'sourceReference', 'Ф-2 № NAMUNA-1', 'enteredQuantity', f.h, 'hajmManba', 'fakt')) q
        from (select (e ->> 'qator_id')::bigint id, (e ->> 'hajm')::numeric h from jsonb_array_elements(v_fk) e) f
        join public.t2_qator b on b.id = f.id
      union all
      select r.tartib, jsonb_build_object('qator_id', r.id, 'certified_quantity', h.h, 'certified_unit_price', r.narx, 'certified_amount', trim_scale(h.h * r.narx), 'price_intentionally_absent', false,
               'raw_snapshot', jsonb_build_object('source', 'native_f2_preparation', 'sourceReference', 'Ф-2 № NAMUNA-1; цена по смете', 'enteredQuantity', h.h,
                 'enteredUnitPrice', r.narx, 'enteredAmount', trim_scale(h.h * r.narx), 'hajmManba', 'fakt')) q
        from (select (e ->> 'qator_id')::bigint id, (e ->> 'hajm')::numeric h from jsonb_array_elements(v_fk) e) f
        join public.t2_qator r on r.ota_id = f.id and r.tur = 'rs' and r.versiya_holat = 'faol'
        cross join lateral (select trim_scale(f.h * r.norma) h) h
    ) x;
    v_f2 := public.t2_akt_yarat_v2(v_ob, v_oy, v_f2q, p_actor_id, 'NAMUNA-1', md5(p_operation_id::text || ':f2')::uuid, 'frontend_v2');
    if coalesce((v_f2 ->> 'ok')::boolean, false) is not true then raise exception 'NAMUNA_F2:%', coalesce(v_f2 ->> 'code', v_f2 ->> 'sabab', '?'); end if;
    v_akt := (v_f2 ->> 'akt_id')::bigint;
  exception when others then
    return jsonb_build_object('ok', false, 'code', 'NAMUNA_XATO', 'xato', left(sqlerrm, 200));
  end;

  perform public.t2_audit_yoz(p_kompaniya_id, 'namuna_obyekt_yarat', 'obyekt', v_ob, format('obyekt=%s; akt=%s; eski=%s; actor_id=%s', v_ob, v_akt, v_eski, p_actor_id), 'actor:' || p_actor_id, null);
  v_prev := jsonb_build_object('ok', true, 'takror', false, 'obyekt_id', v_ob, 'akt_id', v_akt, 'nom', v_nom, 'qator_soni', jsonb_array_length(v_rows), 'token', 0, 'yangilandi', v_eski is not null);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'namuna_obyekt_yarat', v_prev);
  return v_prev;
end $$;

revoke all on function public.t2_namuna_obyekt_yarat_v1(bigint, bigint, uuid) from public, anon, authenticated;
grant execute on function public.t2_namuna_obyekt_yarat_v1(bigint, bigint, uuid) to service_role;

commit;
