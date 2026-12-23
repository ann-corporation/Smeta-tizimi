-- HAQIQIY NARX — YAGONA KIRISH (docs/TAMINOT_NAZORAT.md, 0-bo'lim). Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori).
-- Har qabul qilingan haqiqiy narx t2_narx_kuzatuv ga kuzatuv bo'lib tushadi (mavjud t2_narx_kuzatuv_yoz_v1 orqali) => narx dinamikasi keshi,
-- sahifasi, Jarvis va MCP parallel mantiqsiz ishlaydi. t2_ombor_narx_keyin — faqat QQS siz narxning ombor hisobotlari uchun nusxasi.
--
--   _t2_haqiqiy_narx_kirim_v1   — ichki yadro: bitta kirimga narx = kuzatuv (+ QQS holati ma'lum bo'lsa narx_keyin). Hamma yo'l shundan o'tadi.
--   _t2_ombor_narx_keyin_yoz_v1 — ombor domenining ichki yozuvchisi: narx_keyin ga faqat shu funksiya yozadi (audit bilan).
--   t2_haqiqiy_narx_yoz_v1      — paket kirish nuqtasi (keyin kiritish, 1C/Excel, ESF, shartnoma): 1..200 qator.
--   t2_haqiqiy_narx_toldir_v1   — eski t2_ombor_narx_keyin qatorlarini kuzatuvga o'tkazish (idempotent, bo'lib-bo'lib; migratsiya o'zi CHAQIRMAYDI).
--   t2_ombor_prixod_v3, t2_ombor_narx_qoy_v1 — imzosi o'zgarmaydi, endi narxni shu yadro orqali yozadi (boshqa yo'l qolmaydi).
--
-- QQS holati HECH QACHON taxmin qilinmaydi va bu yerda hisoblanmaydi: nds_siz | nds_bilan (narx = QQS siz, narx_xom = QQS bilan) | nomalum.
--   nomalum -> faqat kuzatuv yoziladi; narx_keyin («QQS siz» deb o'qiladi) ga yozilmaydi.
-- Ishonchni SERVER belgilaydi (moslik bo'yicha), mijoz tanlamaydi:
--   'oyna' (3 oy ichidagi yoki sanasiz faktura) -> taxminiy;  'aniq' (nom+birlik aniq, sana yaqin) -> kuzatilgan;
--   'tasdiqlangan' (odam tasdiqladi) -> hujjat (raqam yoki manba) VA QQS holati ma'lum bo'lsa tasdiqlangan, aks holda kuzatilgan.
-- Bitta kirimda BITTA faol kuzatuv (unique indeks). Bor narx o'zgarmaydi; istisno: 'taxminiy' narx ishonchliroq narxga almashadi (eskisi 'bekor', o'chirilmaydi).
-- Migratsiyada o'z begin/commit YO'Q. Rollback: 20270214009000_t2_haqiqiy_narx_v1.rollback.sql

create unique index if not exists t2_narx_kuzatuv_prixod_bitta_uq
  on public.t2_narx_kuzatuv (kompaniya_id, manba_id) where manba_tur = 'prixod' and holat = 'faol';

-- OMBOR DOMENI: t2_ombor_narx_keyin ning YAGONA yozuvchisi. Narx domeni jadvalga o'zi yozmaydi, shu funksiyani chaqiradi; ombor hisoboti (qoy_v1) ham shundan o'tadi.
-- Ombor o'z qoidasini o'zi tekshiradi (shu kompaniyaning faol kirimi) va har narxni auditga yozadi. Ruxsat chaqiruvchida tekshirilgan; tashqariga yopiq.
-- t2_ombor_narx_qoy_v1 bu yerda ishlatilmaydi: u ombor tanlanishini (sklad_id) talab qiladi va o'zi narx yadrosini chaqiradi (aylana chaqiruv).
create or replace function public._t2_ombor_narx_keyin_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_harakat_id bigint, p_narx numeric)
returns void
language plpgsql security definer set search_path to ''
as $function$
declare v_sklad bigint;
begin
  select h.c11_sklad_id into v_sklad from public.t2_sklad_harakat h
   where h.id = p_harakat_id and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod';
  if not found then raise exception 'MOVEMENT_NOT_FOUND' using errcode = 'P0001'; end if;
  insert into public.t2_ombor_narx_keyin (kompaniya_id, harakat_id, narx, kim) values (p_kompaniya_id, p_harakat_id, p_narx, 'actor:' || p_actor_id::text)
  on conflict (kompaniya_id, harakat_id) do update set narx = excluded.narx, kim = excluded.kim, yangilandi = pg_catalog.now();
  perform public.t2_audit_yoz(p_kompaniya_id, 'ombor_narx_qoyildi', 'sklad', null::bigint,
    pg_catalog.format('sklad_id=%s; harakat_id=%s; narx=%s', v_sklad, p_harakat_id, p_narx), 'actor:' || p_actor_id::text, null);
end $function$;

-- p_ustiga: 'yoq' — bor narx qoladi (faqat taxminiy narx ishonchlirog'iga almashadi); 'majbur' — tuzatish (qoy_v1).
create or replace function public._t2_haqiqiy_narx_kirim_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_op uuid, p_harakat_id bigint, p_narx numeric, p_nds text, p_xom numeric,
  p_ishonch text, p_snapshot jsonb, p_ustiga text
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare v_h record; v_k record; v_t record; v_r jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('haqiqiy_narx:' || p_kompaniya_id::text || ':' || p_harakat_id::text, 0));
  select h.id, h.nomi, h.birligi, h.sana, h.postavshik, h.narx, h.c11_sklad_id into v_h
    from public.t2_sklad_harakat h where h.id = p_harakat_id and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod';
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_FOUND'); end if;

  select k.id, k.narx, k.kompaniya_id into v_t from public.t2_narx_kuzatuv k where k.operation_id = p_op;
  if found then
    if v_t.kompaniya_id <> p_kompaniya_id or v_t.narx <> p_narx then return pg_catalog.jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return pg_catalog.jsonb_build_object('ok', true, 'id', v_t.id, 'takror', true);
  end if;

  select k.id, k.ishonch, k.versiya into v_k from public.t2_narx_kuzatuv k
   where k.kompaniya_id = p_kompaniya_id and k.manba_tur = 'prixod' and k.manba_id = p_harakat_id and k.holat = 'faol';
  if found then
    if p_ustiga <> 'majbur' and not (v_k.ishonch = 'taxminiy' and p_ishonch <> 'taxminiy') then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'NARX_BOR');
    end if;
    v_r := public.t2_narx_kuzatuv_bekor_v1(p_kompaniya_id, p_actor_id, v_k.id, v_k.versiya);
    if coalesce((v_r ->> 'ok')::boolean, false) is not true then raise exception 'KUZATUV_XATO: %', v_r ->> 'code'; end if;
  end if;

  v_r := public.t2_narx_kuzatuv_yoz_v1(p_kompaniya_id, p_actor_id, p_op, null, v_h.nomi, v_h.birligi, 'МАТ', null, v_h.sana::date, p_narx, p_nds,
    case when p_nds = 'nds_bilan' then p_xom end, 'prixod', p_harakat_id,
    pg_catalog.jsonb_strip_nulls(coalesce(p_snapshot, '{}'::jsonb) || pg_catalog.jsonb_build_object('nom', v_h.nomi, 'birlik', v_h.birligi,
      'sklad_id', v_h.c11_sklad_id, 'postavshik', nullif(pg_catalog.btrim(coalesce(v_h.postavshik, '')), ''))), p_ishonch, null);
  if coalesce((v_r ->> 'ok')::boolean, false) is not true then raise exception 'KUZATUV_XATO: %', v_r ->> 'code'; end if;

  if v_h.narx is null and p_nds <> 'nomalum' then
    perform public._t2_ombor_narx_keyin_yoz_v1(p_actor_id, p_kompaniya_id, p_harakat_id, p_narx);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'id', v_r -> 'id', 'takror', false);
end $function$;

-- p_manba: {kelib: keyin|import|esf|shartnoma, manba_id: t2_narx_manba.id?, hujjat_raqam?, hujjat_sana?, izoh?}
-- p_qatorlar: [{harakat_id, narx, nds_holati, narx_xom?, moslik, asl_nom?}]           — omborga kirgan material narxi (kuzatuv manba_tur='prixod')
--             [{nom, birlik, sana, narx, nds_holati, narx_xom?, moslik, postavshik?, asl_nom?}] — hujjatdagi narx (manba_id SHART; manba_tur = faktura | kp)
create or replace function public.t2_haqiqiy_narx_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_manba jsonb, p_qatorlar jsonb
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare
  v_bugun date := (pg_catalog.now() at time zone 'Asia/Tashkent')::date;
  v_kelib text := p_manba ->> 'kelib'; v_raqam text := nullif(pg_catalog.btrim(coalesce(p_manba ->> 'hujjat_raqam', '')), '');
  v_hsana date; v_mid bigint; v_mtur text; v_ombor boolean; v_narxy boolean; v_asos jsonb; v_snap jsonb;
  e jsonb; v_hid bigint; v_narx numeric; v_xom numeric; v_nds text; v_mos text; v_ish text; v_r jsonb; v_bor boolean; v_h numeric; v_op uuid;
  v_yozildi integer := 0; v_takror integer := 0; v_hujjat integer := 0; v_otk jsonb := '[]'::jsonb;
begin
  if p_actor_id is null or p_kompaniya_id is null then return pg_catalog.jsonb_build_object('ok', false, 'code', 'REQUIRED_FIELD'); end if;
  if p_operation_id is null then return pg_catalog.jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if pg_catalog.jsonb_typeof(p_manba) is distinct from 'object' or v_kelib is null or v_kelib not in ('keyin', 'import', 'esf', 'shartnoma')
     or coalesce(p_manba ->> 'manba_id', '1') !~ '^[0-9]{1,18}$' or coalesce(p_manba ->> 'hujjat_sana', '2000-01-01') !~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
     or pg_catalog.length(coalesce(v_raqam, '')) > 100 or pg_catalog.length(coalesce(p_manba ->> 'izoh', '')) > 300
     or pg_catalog.jsonb_typeof(p_qatorlar) is distinct from 'array' or pg_catalog.jsonb_array_length(p_qatorlar) not between 1 and 200 then
    return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  v_mid := (p_manba ->> 'manba_id')::bigint; v_hsana := (p_manba ->> 'hujjat_sana')::date;
  if v_hsana > v_bugun + 1 then return pg_catalog.jsonb_build_object('ok', false, 'code', 'DATE_IN_FUTURE'); end if;
  if v_mid is not null then
    select m.tur into v_mtur from public.t2_narx_manba m where m.id = v_mid and m.kompaniya_id = p_kompaniya_id and m.tur in ('faktura', 'kp');
    if not found then return pg_catalog.jsonb_build_object('ok', false, 'code', 'MANBA_NOT_FOUND'); end if;
  end if;
  v_ombor := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write');
  v_narxy := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'narx.write');

  -- 1-o'tish: shakl, doira, ruxsat. Birorta xato bo'lsa hech narsa yozilmaydi.
  for e in select x.value from pg_catalog.jsonb_array_elements(p_qatorlar) as x(value) loop
    if pg_catalog.jsonb_typeof(e) <> 'object' or coalesce(e ->> 'narx', '') !~ '^[0-9]{1,13}(\.[0-9]{1,6})?$' or coalesce(e ->> 'narx_xom', '1') !~ '^[0-9]{1,13}(\.[0-9]{1,6})?$'
       or coalesce(e ->> 'harakat_id', '1') !~ '^[0-9]{1,18}$' or coalesce(e ->> 'moslik', '') not in ('aniq', 'oyna', 'tasdiqlangan') then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
    end if;
    v_narx := (e ->> 'narx')::numeric; v_xom := (e ->> 'narx_xom')::numeric; v_nds := e ->> 'nds_holati'; v_hid := (e ->> 'harakat_id')::bigint;
    if v_narx <= 0 or v_narx > 1000000000000 then return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
    if v_nds is null or v_nds not in ('nds_siz', 'nds_bilan', 'nomalum') then return pg_catalog.jsonb_build_object('ok', false, 'code', 'NDS_REQUIRED'); end if;
    if v_nds = 'nds_bilan' and (v_xom is null or v_xom < v_narx or v_xom > 1000000000000) then return pg_catalog.jsonb_build_object('ok', false, 'code', 'NARX_XOM_REQUIRED'); end if;
    if v_hid is not null then
      if not v_ombor then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
      if not exists (select 1 from public.t2_sklad_harakat h where h.id = v_hid and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod') then
        return pg_catalog.jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_FOUND', 'harakat_id', v_hid);
      end if;
    else
      if not v_narxy then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
      if v_mid is null then return pg_catalog.jsonb_build_object('ok', false, 'code', 'MANBA_REQUIRED'); end if;
      if nullif(pg_catalog.btrim(coalesce(e ->> 'nom', '')), '') is null or nullif(pg_catalog.btrim(coalesce(e ->> 'birlik', '')), '') is null
         or coalesce(e ->> 'sana', '') !~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then
        return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
      end if;
      if (e ->> 'sana')::date > v_bugun + 1 then return pg_catalog.jsonb_build_object('ok', false, 'code', 'DATE_IN_FUTURE'); end if;
    end if;
  end loop;

  v_asos := pg_catalog.jsonb_build_object('kelib', v_kelib, 'narx_manba_id', v_mid, 'hujjat_raqam', v_raqam, 'hujjat_sana', v_hsana, 'izoh', nullif(pg_catalog.btrim(coalesce(p_manba ->> 'izoh', '')), ''));
  -- 2-o'tish: yozish.
  for e in select x.value from pg_catalog.jsonb_array_elements(p_qatorlar) as x(value) loop
    v_narx := (e ->> 'narx')::numeric; v_xom := (e ->> 'narx_xom')::numeric; v_nds := e ->> 'nds_holati'; v_hid := (e ->> 'harakat_id')::bigint; v_mos := e ->> 'moslik';
    v_ish := case when v_mos = 'oyna' then 'taxminiy' when v_mos = 'tasdiqlangan' and v_nds <> 'nomalum' and (v_raqam is not null or v_mid is not null) then 'tasdiqlangan' else 'kuzatilgan' end;
    v_snap := v_asos || pg_catalog.jsonb_build_object('moslik', v_mos, 'asl_nom', pg_catalog.left(nullif(pg_catalog.btrim(coalesce(e ->> 'asl_nom', '')), ''), 500));
    if v_hid is not null then
      v_op := pg_catalog.md5('haqiqiy_narx:' || p_operation_id::text || ':' || v_hid::text)::uuid;
      -- Kirimning o'zida yozilgan narx (append-only) yoki hali kuzatuvga o'tmagan eski narx: ustidan yozilmaydi; eskisi faqat ishonchlirog'iga almashadi.
      select h.narx into v_h from public.t2_sklad_harakat h where h.id = v_hid and h.kompaniya_id = p_kompaniya_id;
      v_bor := exists (select 1 from public.t2_ombor_narx_keyin k where k.kompaniya_id = p_kompaniya_id and k.harakat_id = v_hid)
        and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = v_hid and z.holat = 'faol');
      if v_h is not null or (v_bor and v_ish = 'taxminiy') then v_r := pg_catalog.jsonb_build_object('ok', false, 'code', 'NARX_BOR');
      else v_r := public._t2_haqiqiy_narx_kirim_v1(p_kompaniya_id, p_actor_id, v_op, v_hid, v_narx, v_nds, v_xom, v_ish, v_snap, 'yoq'); end if;
    else
      -- Hujjat qatori mazmuni bo'yicha bitta: keyingi oy hisobotida o'sha faktura yana kelsa, ikkinchi kuzatuv yozilmaydi.
      v_op := pg_catalog.md5(pg_catalog.concat_ws('|', 'haqiqiy_narx_hujjat', p_kompaniya_id, v_mtur, public.t2_resurs_nom_kalit(e ->> 'nom'), public.t2_resurs_birlik_kalit(e ->> 'birlik'),
        e ->> 'sana', v_narx::numeric(24, 6), v_nds, pg_catalog.lower(pg_catalog.btrim(coalesce(e ->> 'postavshik', '')))))::uuid;
      v_r := public.t2_narx_kuzatuv_yoz_v1(p_kompaniya_id, p_actor_id, v_op, null, e ->> 'nom', e ->> 'birlik', 'МАТ', null, (e ->> 'sana')::date, v_narx, v_nds,
        case when v_nds = 'nds_bilan' then v_xom end, v_mtur, v_mid,
        pg_catalog.jsonb_strip_nulls(v_snap || pg_catalog.jsonb_build_object('nom', e ->> 'nom', 'birlik', e ->> 'birlik', 'postavshik', nullif(pg_catalog.btrim(coalesce(e ->> 'postavshik', '')), ''))), v_ish, null);
    end if;
    if coalesce((v_r ->> 'ok')::boolean, false) then
      if coalesce((v_r ->> 'takror')::boolean, false) then v_takror := v_takror + 1; elsif v_hid is null then v_hujjat := v_hujjat + 1; else v_yozildi := v_yozildi + 1; end if;
    elsif v_r ->> 'code' = 'OPERATION_ID_CONFLICT' then raise exception 'OPERATION_ID_CONFLICT' using errcode = 'P0001';
    else v_otk := v_otk || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('harakat_id', v_hid, 'sabab', v_r ->> 'code'));
    end if;
  end loop;

  if v_yozildi + v_hujjat > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'haqiqiy_narx_yozildi', 'narx_kuzatuv', v_mid,
      pg_catalog.format('kelib=%s; kirim=%s; hujjat_qatori=%s; otkazildi=%s; hujjat=%s; operation_id=%s', v_kelib, v_yozildi, v_hujjat, pg_catalog.jsonb_array_length(v_otk), coalesce(v_raqam, '-'), p_operation_id),
      'actor:' || p_actor_id::text, null);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'yozildi', v_yozildi, 'hujjat', v_hujjat, 'takror', v_takror, 'otkazildi', v_otk);
end $function$;

-- Eski narxlar (t2_ombor_narx_keyin): manba hujjati, QQS holati va o'z sanasi yozilmagan. Shuning uchun taxminiy + nomalum + izoh. narx_keyin o'zgarmaydi.
-- p_manba_id berilsa: faqat narxi va birligi shu manbada (t2_narx_manba_qator) haqiqatan bor qatorlar o'tadi; QQS holati MANBADAN olinadi (taxmin emas), ishonch baribir taxminiy.
-- Narx tengligi tiyingacha, markaziy _t2_pul_yaxlit_v1 bilan solishtiriladi (faqat taqqoslash; saqlanadigan narx o'zgarmaydi).
-- Takror chaqirish xavfsiz; `qoldi` = 0 bo'lguncha chaqiriladi (bir chaqiruv ko'pi bilan p_limit qator — prod IO uchun).
create or replace function public.t2_haqiqiy_narx_toldir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_limit integer default 100,
  p_izoh text default '1C davr o''rtacha narxi: nakladnoyning o''z narxi emas', p_manba_id bigint default null)
returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare v record; v_r jsonb; v_n integer := 0; v_x integer := 0; v_qoldi bigint; v_nds text := 'nomalum';
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_manba_id is not null then
    select m.nds_holati into v_nds from public.t2_narx_manba m where m.id = p_manba_id and m.kompaniya_id = p_kompaniya_id and m.tur in ('faktura', 'kp');
    if not found then return pg_catalog.jsonb_build_object('ok', false, 'code', 'MANBA_NOT_FOUND'); end if;
    -- narx_keyin «QQS siz» deb o'qiladi: QQS bilan yozilgan manbaning narxi unga aynan teng bo'la olmaydi.
    if v_nds = 'nds_bilan' then return pg_catalog.jsonb_build_object('ok', false, 'code', 'NDS_MOS_EMAS'); end if;
  end if;
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  for v in
    select k.harakat_id, k.narx, k.kim from public.t2_ombor_narx_keyin k
      join public.t2_sklad_harakat h on h.id = k.harakat_id and h.kompaniya_id = k.kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod'
     where k.kompaniya_id = p_kompaniya_id and pg_catalog.btrim(coalesce(h.nomi, '')) <> ''
       and (p_manba_id is null or (public._t2_pul_yaxlit_v1(k.narx), public.t2_resurs_birlik_kalit(h.birligi)) in (
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null))
       and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = k.harakat_id and z.holat = 'faol')
       and not exists (select 1 from public.t2_narx_kuzatuv z where z.operation_id = pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || k.harakat_id::text)::uuid)
     order by k.harakat_id limit least(greatest(coalesce(p_limit, 100), 1), 500)
  loop
    begin
      v_r := public.t2_narx_kuzatuv_yoz_v1(p_kompaniya_id, p_actor_id, pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || v.harakat_id::text)::uuid,
        null, h.nomi, h.birligi, 'МАТ', null, h.sana::date, v.narx, v_nds, null, 'prixod', v.harakat_id,
        pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object('kelib', 'toldirish', 'narx_manba_id', p_manba_id, 'izoh', p_izoh, 'kim', v.kim, 'nom', h.nomi, 'birlik', h.birligi, 'sklad_id', h.c11_sklad_id,
          'postavshik', nullif(pg_catalog.btrim(coalesce(h.postavshik, '')), ''))), 'taxminiy', null)
        from public.t2_sklad_harakat h where h.id = v.harakat_id and h.kompaniya_id = p_kompaniya_id;
    exception when others then v_r := null;   -- bitta yaroqsiz qator qolganini to'xtatmaydi
    end;
    if coalesce((v_r ->> 'ok')::boolean, false) then v_n := v_n + 1; else v_x := v_x + 1; end if;
  end loop;
  select count(*) into v_qoldi from public.t2_ombor_narx_keyin k
    join public.t2_sklad_harakat h on h.id = k.harakat_id and h.kompaniya_id = k.kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod'
   where k.kompaniya_id = p_kompaniya_id and pg_catalog.btrim(coalesce(h.nomi, '')) <> ''
       and (p_manba_id is null or (public._t2_pul_yaxlit_v1(k.narx), public.t2_resurs_birlik_kalit(h.birligi)) in (
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null))
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = k.harakat_id and z.holat = 'faol')
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.operation_id = pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || k.harakat_id::text)::uuid);
  return pg_catalog.jsonb_build_object('ok', true, 'yozildi', v_n, 'xato', v_x, 'qoldi', v_qoldi);
end $function$;

-- Kirim formasi: 20270201000200 dagi funksiyaning o'zi, farqi — kuzatuv umumiy yadro orqali va hujjat raqami (p_sf) bilan yoziladi.
create or replace function public.t2_ombor_prixod_v3(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text, p_miqdor numeric, p_sana date,
  p_postavshik text, p_tur text, p_izoh text, p_sf text,
  p_narx numeric, p_nds_holati text, p_narx_xom numeric, p_operation_id uuid,
  p_ishonch text default 'kuzatilgan'
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare
  v_nds text := coalesce(nullif(pg_catalog.btrim(p_nds_holati), ''), 'nomalum');
  v_sana date := coalesce(p_sana, (pg_catalog.now() at time zone 'Asia/Tashkent')::date);
  v_res jsonb; v_k jsonb;
begin
  if v_nds not in ('nds_siz', 'nds_bilan', 'nomalum') or coalesce(p_ishonch, 'kuzatilgan') not in ('kuzatilgan', 'taxminiy') then
    return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  if p_narx is not null then
    if p_narx <= 0 or p_narx > 1000000000000 then return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
    if v_nds = 'nds_bilan' and (p_narx_xom is null or p_narx_xom < p_narx or p_narx_xom > 1000000000000) then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'NARX_XOM_REQUIRED');
    end if;
  end if;
  v_res := public.t2_ombor_yozuv_v2(p_actor_id, p_kompaniya_id, p_sklad_id, 'prixod', p_nomi, p_birligi, p_miqdor, v_sana,
    p_postavshik, p_tur, p_izoh, p_sf, null, null, p_operation_id, false,
    case when v_nds = 'nomalum' then null else p_narx end);
  if coalesce((v_res ->> 'ok')::boolean, false) is not true or p_narx is null then
    return v_res || pg_catalog.jsonb_build_object('kuzatuv', null);
  end if;
  begin
    v_k := public._t2_haqiqiy_narx_kirim_v1(p_kompaniya_id, p_actor_id, pg_catalog.md5('narx_kuzatuv_prixod:' || p_operation_id::text)::uuid,
      (v_res ->> 'harakat_id')::bigint, p_narx, v_nds, p_narx_xom, coalesce(p_ishonch, 'kuzatilgan'),
      pg_catalog.jsonb_build_object('kelib', 'prixod_shakl', 'hujjat_raqam', nullif(pg_catalog.btrim(coalesce(p_sf, '')), '')), 'yoq');
  exception when others then
    v_k := pg_catalog.jsonb_build_object('ok', false, 'code', 'KUZATUV_XATO');   -- ombor ishi to'smaydi: prixod saqlanadi
  end;
  return v_res || pg_catalog.jsonb_build_object('kuzatuv', pg_catalog.jsonb_build_object(
    'ok', coalesce((v_k ->> 'ok')::boolean, false), 'id', v_k -> 'id', 'takror', v_k -> 'takror', 'code', v_k -> 'code'));
end $function$;

-- Ombor hisobotidagi «narx qo'yish» (tuzatish ham shu): imzo va javob o'zgarmaydi. QQS holati so'ralmaydi => kuzatuvda 'nomalum'.
create or replace function public.t2_ombor_narx_qoy_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_harakat_id bigint, p_narx numeric)
returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare v_k text; v_r jsonb;
begin
  if p_harakat_id is null or p_narx is null or p_narx <= 0 or p_narx > 1000000000000 then return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  if v_k <> 'OK' then return pg_catalog.jsonb_build_object('ok', false, 'code', v_k); end if;
  if not exists (select 1 from public.t2_sklad_harakat h where h.id = p_harakat_id and h.kompaniya_id = p_kompaniya_id and h.c11_sklad_id = p_sklad_id and h.holat = 'faol' and h.operatsiya = 'prixod') then
    return pg_catalog.jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_FOUND');
  end if;
  v_r := public._t2_haqiqiy_narx_kirim_v1(p_kompaniya_id, p_actor_id, pg_catalog.gen_random_uuid(), p_harakat_id, p_narx, 'nomalum', null, 'kuzatilgan',
    pg_catalog.jsonb_build_object('kelib', 'ombor_hisobot'), 'majbur');
  if coalesce((v_r ->> 'ok')::boolean, false) is not true then return v_r; end if;
  perform public._t2_ombor_narx_keyin_yoz_v1(p_actor_id, p_kompaniya_id, p_harakat_id, p_narx);
  return pg_catalog.jsonb_build_object('ok', true, 'harakat_id', p_harakat_id, 'narx', p_narx);
end $function$;

revoke all on function public._t2_ombor_narx_keyin_yoz_v1(bigint, bigint, bigint, numeric) from public, anon, authenticated, service_role;
revoke all on function public._t2_haqiqiy_narx_kirim_v1(bigint, bigint, uuid, bigint, numeric, text, numeric, text, jsonb, text) from public, anon, authenticated, service_role;
revoke all on function public.t2_haqiqiy_narx_yoz_v1(bigint, bigint, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) from public, anon, authenticated;
grant execute on function public.t2_haqiqiy_narx_yoz_v1(bigint, bigint, uuid, jsonb, jsonb) to service_role;
grant execute on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) to service_role;

comment on function public.t2_haqiqiy_narx_yoz_v1(bigint, bigint, uuid, jsonb, jsonb) is
  'Haqiqiy narxning yagona kirish nuqtasi: QQS holati, manba hujjati, aktor, operation_id -> t2_narx_kuzatuv (+ QQS siz bo''lsa t2_ombor_narx_keyin). versiya: texnik';
comment on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) is
  'Eski t2_ombor_narx_keyin narxlarini kuzatuvga o''tkazish: taxminiy; QQS nomalum yoki ko''rsatilgan manbadan. Idempotent. versiya: texnik';
