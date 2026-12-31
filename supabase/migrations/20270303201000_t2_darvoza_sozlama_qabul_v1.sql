-- 20270303201000 — DARVOZA 2: aylanib chiqish vaqti har obyektda sozlanadi; darvozadan kirgan yuk omborchi oldiga tayyor chiqadi.
--
-- NEGA: (1) aylanish vaqti kodda qotirilgan edi (20:00-06:00, har 2 soat). (2) Qorovul kiritgan mashina omborchiga qabul uchun chiqmasdi: u raqam, yetkazuvchi,
--   material va miqdorni qayta yozardi va qaysi mashina qabul qilinmay qolganini hech kim ko'rmasdi.
-- NIMA QO'SHILADI:
--   * t2_dv_sozlama — aylanish sozlamasi tarixi (o'zgarmas qatorlar; amaldagisi — oxirgisi). Qator yo'q obyekt — avvalgi qoida: 20:00-06:00, har 2 soatda.
--     Yozadi: `biriktir` huquqi (control.company.write yoki object.write: rahbariyat, prorab, PTO) — qorovulni obyektga kim qo'ysa, aylanish tartibini ham o'sha belgilaydi.
--     `ruxsat` huquqi kengroq (omborchi va logist propusk beradi) — ularga qorovulning ish tartibi kerak emas. Qorovulning o'zi o'zgartira olmaydi.
--   * t2_dv_holat_v2 — t2_dv_holat_v1 javobi + sozlama va shu sozlamaga yetarli davrdagi aylanishlar. v1 O'ZGARMAYDI (eski mijoz ishlayveradi).
--   * t2_dv_qabul_v1 — FAQAT O'QIYDI: darvozadan kirgan, hali qabul qilinmagan mashinalar. Yangi «qoralama» jadvali YO'Q.
-- ZAXIRA O'ZGARMAYDI: kirim mavjud buyruqlar bilan yoziladi (ombor kirimi, xarid «keldi», buyurtma qabuli). Darvoza yozuvi bilan bog'lanish — shu buyruqlarga beriladigan
--   operation_id: u darvoza yozuvidan hosil qilinadi (_t2_dv_qabul_op_v1), shuning uchun ikki odam yoki qayta bosish ikkinchi kirim yozmaydi va yangi jadval kerak emas.
-- KO'CHIRISH: t2_sklad_kochirish yozilgan zahoti qabul qiluvchi obyekt qoldig'iga tushadi — bunday mashina «qabul qiling» deb SO'RALMAYDI (ikki marta kirim bo'lardi).
-- RAQAM: kirillda yozilgan o'xshash harflar lotinga keltiriladi (01А123ВС = 01A123BC). Avvalgi yozuvlar qayta yozilmaydi.
-- PUL YO'Q: narx va summa o'qilmaydi va qaytarilmaydi. Hamma funksiya faqat service_role. Prodga QO'LLANMAGAN. Additiv.

begin;

do $$ begin
  if to_regclass('public.t2_dv_yozuv') is null or to_regprocedure('public.t2_dv_holat_v1(bigint,bigint,jsonb)') is null then
    raise exception 'DARVOZA_YOQ: avval 20270220100000_t2_darvoza_v1';
  end if;
end $$;

-- ───────────── 1. Mashina raqami (oxirgi tana: 20270220100000; faqat o'xshash kirill harflari qo'shildi) ─────────────
create or replace function public._t2_dv_raqam_v1(p text) returns text language sql immutable set search_path = public, pg_temp as $$
  select nullif(upper(translate(regexp_replace(coalesce(p, ''), '[^0-9A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ]', '', 'g'), 'АВЕКМНОРСТУХавекмнорстух', 'ABEKMHOPCTYXABEKMHOPCTYX')), '') $$;

-- ───────────── 2. Aylanish sozlamasi ─────────────
create table if not exists public.t2_dv_sozlama (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint  not null references public.t2_kompaniya(id),
  obyekt_id     bigint  not null references public.t2_obyekt(id),
  faol          boolean not null,                                                       -- false: bu obyektda aylanish so'ralmaydi
  boshi         integer not null check (boshi between 0 and 1439),                      -- kun boshidan daqiqa, Toshkent vaqti
  oxiri         integer not null check (oxiri between 0 and 1439),                      -- oxiri < boshi: yarim tundan o'tadi; teng: sutka bo'yi
  oraliq        integer not null check (oraliq between 15 and 1440),                    -- daqiqa
  operation_id  uuid    not null,
  yaratgan      bigint  not null references public.t2_foydalanuvchi(id),
  yaratildi     timestamptz not null default clock_timestamp(),
  unique (kompaniya_id, operation_id)
);
create index if not exists t2_dv_sozlama_obyekt_idx on public.t2_dv_sozlama (obyekt_id, id desc);
drop trigger if exists t2_dv_sozlama_qotir on public.t2_dv_sozlama;
create trigger t2_dv_sozlama_qotir before update or delete on public.t2_dv_sozlama for each row execute function public._t2_dv_qotir();
alter table public.t2_dv_sozlama enable row level security;
revoke all on public.t2_dv_sozlama from public, anon, authenticated, service_role;
grant select on public.t2_dv_sozlama to service_role;

-- Amaldagi sozlama. `sukut`: hech kim o'zgartirmagan (avvalgi qoida).
create or replace function public._t2_dv_aylanma_v1(p_obyekt_id bigint) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('faol', s.faol, 'boshi', s.boshi, 'oxiri', s.oxiri, 'oraliq', s.oraliq, 'sukut', false, 'kim', f.ism, 'vaqt', s.yaratildi)
                     from public.t2_dv_sozlama s left join public.t2_foydalanuvchi f on f.id = s.yaratgan where s.obyekt_id = p_obyekt_id order by s.id desc limit 1),
                  jsonb_build_object('faol', true, 'boshi', 1200, 'oxiri', 360, 'oraliq', 120, 'sukut', true, 'kim', null, 'vaqt', null)) $$;

create or replace function public.t2_dv_sozlama_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ob bigint; v_faol boolean; v_boshi integer; v_oxiri integer; v_oraliq integer; v_old public.t2_dv_sozlama; v_hozir jsonb; v_id bigint; v_davom integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public._t2_dv_huquq_v1(p_kompaniya_id, p_actor_id)->>'biriktir')::boolean then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_ob := case when p_data->>'obyekt_id' ~ '^[0-9]{1,18}$' then (p_data->>'obyekt_id')::bigint end;
  if v_ob is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_dv_sozlama:' || v_ob, 0));
  select * into v_old from public.t2_dv_sozlama where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if v_old.yaratgan <> p_actor_id or v_old.obyekt_id <> v_ob then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'id', v_old.id, 'takror', true, 'aylanma', public._t2_dv_aylanma_v1(v_ob));
  end if;

  if coalesce(p_data->>'faol', '') not in ('true', 'false') then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_INVALID'); end if;
  v_faol := (p_data->>'faol')::boolean;
  v_hozir := public._t2_dv_aylanma_v1(v_ob);
  if v_faol then
    if coalesce(p_data->>'boshi', '') !~ '^[0-9]{1,4}$' or coalesce(p_data->>'oxiri', '') !~ '^[0-9]{1,4}$' then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_VAQT'); end if;
    if coalesce(p_data->>'oraliq', '') !~ '^[0-9]{1,4}$' then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_ORALIQ'); end if;
    v_boshi := (p_data->>'boshi')::int; v_oxiri := (p_data->>'oxiri')::int; v_oraliq := (p_data->>'oraliq')::int;
    if v_boshi > 1439 or v_oxiri > 1439 then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_VAQT'); end if;
    v_davom := case when v_oxiri > v_boshi then v_oxiri - v_boshi else v_oxiri - v_boshi + 1440 end;   -- teng bo'lsa 1440
    if v_oraliq < 15 or v_oraliq > v_davom then return jsonb_build_object('ok', false, 'code', 'SOZLAMA_ORALIQ'); end if;
  else
    -- O'chirilganda avvalgi vaqtlar saqlanadi: qayta yoqilsa qaytadan terilmaydi.
    v_boshi := (v_hozir->>'boshi')::int; v_oxiri := (v_hozir->>'oxiri')::int; v_oraliq := (v_hozir->>'oraliq')::int;
  end if;
  insert into public.t2_dv_sozlama (kompaniya_id, obyekt_id, faol, boshi, oxiri, oraliq, operation_id, yaratgan)
  values (p_kompaniya_id, v_ob, v_faol, v_boshi, v_oxiri, v_oraliq, p_operation_id, p_actor_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'aylanish_sozlandi', 'darvoza', v_ob,
    format('faol:%s boshi:%s oxiri:%s oraliq:%s; oldin faol:%s boshi:%s oxiri:%s oraliq:%s', v_faol, v_boshi, v_oxiri, v_oraliq, v_hozir->>'faol', v_hozir->>'boshi', v_hozir->>'oxiri', v_hozir->>'oraliq'),
    'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'aylanma', public._t2_dv_aylanma_v1(v_ob));
end $$;

-- ───────────── 3. Darvoza holati v2 = v1 + sozlama ─────────────
create or replace function public.t2_dv_holat_v2(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb; v_ob bigint; v_dan timestamptz;
begin
  r := public.t2_dv_holat_v1(p_kompaniya_id, p_actor_id, p_data);   -- a'zolik, huquq va obyekt doirasi o'sha yerda
  if coalesce(r->>'ok', '') <> 'true' or not (r ? 'obyekt') then return r; end if;
  v_ob := (r->'obyekt'->>'id')::bigint; v_dan := (r->>'kun')::date::timestamp at time zone 'Asia/Tashkent';
  -- Oraliq bir sutkagacha: oxirgi aylanish kechagi kundan ham olinadi (v1 faqat kechagi 20:00 dan beradi).
  return r || jsonb_build_object('aylanma', public._t2_dv_aylanma_v1(v_ob),
    'aylanmalar', (select coalesce(jsonb_agg(y.vaqt order by y.vaqt), '[]'::jsonb) from public.t2_dv_yozuv y
       where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = v_ob and y.tur = 'aylanma' and y.vaqt >= v_dan - interval '1 day' and y.vaqt < v_dan + interval '30 hours'
         and not public._t2_dv_tuzatilgan_v1(y.id)));
end $$;

-- ───────────── 4. Darvozadan kirdi, hali qabul qilinmagan ─────────────
-- Darvoza yozuvi bo'yicha n-kirimning operation_id si (uuid v4 ko'rinishida). Bitta mashinada bir necha material bo'lishi mumkin: har biri keyingi n.
create or replace function public._t2_dv_qabul_op_v1(p_op uuid, p_n integer) returns uuid language sql immutable set search_path = public, pg_temp as $$
  select overlay(overlay(md5('dv_qabul:' || p_op::text || ':' || p_n::text) placing '4' from 13 for 1) placing '8' from 17 for 1)::uuid $$;

-- Kirim yozuvi hali kuchdami: storno qilinmagan yoki tuzatib qayta yozilgan (t2_ombor_tuzat_v1: storno va yangi qator bitta c11_operation_id da).
create or replace function public._t2_dv_kirim_tirik_v1(p_kompaniya_id bigint, p_harakat_id bigint) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v bigint := p_harakat_id; v_op uuid; v_holat text; i integer;
begin
  for i in 1..20 loop
    select coalesce(h.holat, 'faol') into v_holat from public.t2_sklad_harakat h where h.id = v and h.kompaniya_id = p_kompaniya_id;
    if not found or v_holat <> 'faol' then return false; end if;
    if exists (select 1 from public.t2_sklad_harakat s where s.kompaniya_id = p_kompaniya_id and s.c11_storno_of_id = v) then return false; end if;
    select s.c11_operation_id into v_op from public.t2_sklad_harakat s where s.kompaniya_id = p_kompaniya_id and s.c11_juft_id = v and s.manba = 'ombor_tuzat_storno_v1' limit 1;
    if not found then return true; end if;
    select n.id into v from public.t2_sklad_harakat n where n.kompaniya_id = p_kompaniya_id and n.c11_operation_id = v_op and n.manba = 'ombor_prixod_v1' limit 1;
    if not found then return false; end if;
  end loop;
  return true;
end $$;

-- Kim: kirim yoza oladigan odam (omborchi, prorab, PTO, rahbariyat). Qorovul, logist va kuzatuvchi — yo'q. obyekt_id berilmasa — odam ko'ra oladigan hamma obyekt.
create or replace function public.t2_dv_qabul_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob bigint; v_oblar bigint[]; v_kecha timestamptz; y record; v_out jsonb := '[]'::jsonb; v_soni integer; v_keyingi uuid; v_h bigint; v_holat text; v_n integer := 0; i integer;
        v_yuk jsonb; v_bid bigint; v_zid bigint; v_b record; v_buyurtma jsonb; v_xarid jsonb; v_qator jsonb; v_kimdan text; v_yopildi boolean; v_kech boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive'), false)
       or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write'), false)
       or (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write'), false)
           and coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'object.write'), false))) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  v_ob := case when p_data->>'obyekt_id' ~ '^[0-9]{1,18}$' then (p_data->>'obyekt_id')::bigint end;
  if v_ob is not null then
    if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
    v_oblar := array[v_ob];
  else
    select array_agg(x.obyekt_id) into v_oblar from (select distinct d.obyekt_id from public.t2_dv_yozuv d where d.kompaniya_id = p_kompaniya_id and d.tur = 'mashina_kirdi'
      and d.vaqt > now() - interval '7 days') x where public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, x.obyekt_id);
  end if;
  v_kecha := ((now() at time zone 'Asia/Tashkent')::date - 1)::timestamp at time zone 'Asia/Tashkent';

  for y in
    select d.id, d.operation_id, d.obyekt_id, o.nom obyekt, d.vaqt, d.raqam, d.matn, d.manba_tur, d.manba_id, d.foto_r2 is not null foto, f.ism kim,
           (select c.vaqt from public.t2_dv_yozuv c where c.bog_id = d.id and c.tur = 'mashina_chiqdi' and not public._t2_dv_tuzatilgan_v1(c.id) order by c.id limit 1) chiqdi
      from public.t2_dv_yozuv d join public.t2_obyekt o on o.id = d.obyekt_id left join public.t2_foydalanuvchi f on f.id = d.yaratgan
     where d.kompaniya_id = p_kompaniya_id and d.obyekt_id = any (v_oblar) and d.tur = 'mashina_kirdi' and d.vaqt > now() - interval '7 days' and not public._t2_dv_tuzatilgan_v1(d.id)
     order by (d.manba_id is not null) desc, d.vaqt desc limit 150
  loop
    exit when v_n >= 40;
    -- Manbasi noma'lum mashina har doim ham yuk emas: kecha-bugun kirgani yoki hali ichkaridagisi ko'rsatiladi.
    continue when y.manba_id is null and y.vaqt < v_kecha and y.chiqdi is not null;
    v_yuk := null; v_bid := null; v_zid := null; v_buyurtma := null; v_xarid := null; v_qator := '[]'::jsonb; v_kimdan := null; v_yopildi := false;

    -- Manba: nima, qancha va kimdan (narxsiz). Boshqa kompaniya hujjati ulanib qolsa ham o'qilmaydi.
    if y.manba_tur = 'yuk' and to_regclass('public.t2_yb_yuk') is not null then
      select to_jsonb(k) into v_yuk from public.t2_yb_yuk k where k.id = y.manba_id and k.kompaniya_id = p_kompaniya_id;
      v_bid := (v_yuk->>'buyurtma_id')::bigint; v_zid := (v_yuk->>'zayavka_id')::bigint; v_kimdan := nullif(btrim(coalesce(v_yuk->>'a_nom', '')), '');
      if v_yuk is not null then
        v_qator := jsonb_build_array(jsonb_build_object('nom', v_yuk->>'nom', 'birlik', case when v_yuk->>'tonna' is not null then 't' when v_yuk->>'hajm_m3' is not null then 'm3' end,
          'miqdor', trim_scale(coalesce(v_yuk->>'tonna', v_yuk->>'hajm_m3')::numeric)));
      end if;
    elsif y.manba_tur = 'buyurtma' then v_bid := y.manba_id;
    end if;
    if v_bid is not null and to_regclass('public.t2_buyurtma') is not null then
      select b.id, b.holat, b.yangilandi, k.nom ijrochi into v_b from public.t2_buyurtma b left join public.t2_kompaniya k on k.id = b.ijrochi_kompaniya_id where b.id = v_bid and b.kompaniya_id = p_kompaniya_id;
      if found then
        v_kimdan := coalesce(v_b.ijrochi, v_kimdan);
        -- Buyurtma bir marta qabul qilinadi: qabul shu paytgacha kirgan mashinalarni yopadi. Undan KEYIN kelgan mashina (qisman kelgan buyurtmaning qolgani) yo'qolmaydi -
        -- buyurtma orqali ikkinchi qabul yo'q, shuning uchun oddiy kirim qilinadi va faqat hali kelmagan miqdor taklif etiladi.
        v_yopildi := v_b.holat in ('qabul_qilindi_yakuniy', 'qisman', 'nizo') and y.vaqt <= v_b.yangilandi;
        v_kech := v_b.holat in ('qabul_qilindi_yakuniy', 'qisman', 'nizo') and not v_yopildi;
        -- Bekor qilingan buyurtma orqali ham qabul yurmaydi: oddiy kirim qilinadi.
        if v_b.holat not in ('bekor', 'rad') and not v_kech then v_buyurtma := jsonb_build_object('id', v_b.id, 'holat', v_b.holat); end if;
        select coalesce(jsonb_agg(jsonb_build_object('nom', q.nom, 'birlik', q.birlik, 'miqdor', trim_scale(q.miqdor - case when v_kech then coalesce(q.qabul_miqdor, 0) else 0 end)) order by q.qator_no), case when v_kech then '[]'::jsonb else v_qator end) into v_qator
          from (select * from public.t2_buyurtma_qator where buyurtma_id = v_b.id and (not v_kech or miqdor > coalesce(qabul_miqdor, 0)) order by qator_no limit 30) q;
      end if;
    elsif v_zid is not null and to_regclass('public.t2_zayavka_xarid') is not null then
      select jsonb_build_object('id', x.id, 'zayavka_id', x.zayavka_id, 'nomi', x.nomi, 'birligi', x.birligi, 'miqdor', trim_scale(x.miqdor), 'yetkazuvchi', x.yetkazuvchi) into v_xarid
        from public.t2_zayavka_xarid x where x.zayavka_id = v_zid and x.kompaniya_id = p_kompaniya_id and x.obyekt_id = y.obyekt_id and x.holat = 'olindi' order by x.id limit 1;
      if v_xarid is null then
        v_yopildi := exists (select 1 from public.t2_zayavka_xarid x where x.zayavka_id = v_zid and x.kompaniya_id = p_kompaniya_id and x.obyekt_id = y.obyekt_id and x.holat = 'keldi' and x.keldi_vaqt >= y.vaqt);
      end if;
    elsif y.manba_tur = 'kochirish' and to_regclass('public.t2_sklad_kochirish') is not null then
      select coalesce(jsonb_agg(jsonb_build_object('nom', h.nomi, 'birlik', h.birligi, 'miqdor', trim_scale(h.miqdor)) order by h.qator_no), '[]'::jsonb) into v_qator
        from public.t2_sklad_kochirish_harakat h join public.t2_sklad_kochirish k on k.id = h.kochirish_id and k.kompaniya_id = p_kompaniya_id where h.kochirish_id = y.manba_id and h.tomon = 'kirim';
      select o.nom into v_kimdan from public.t2_sklad_kochirish k join public.t2_obyekt o on o.id = k.beruvchi_obyekt_id where k.id = y.manba_id and k.kompaniya_id = p_kompaniya_id;
    end if;

    -- Shu mashina bo'yicha yozilgan kirimlar (operation_id bo'yicha): nechtasi kuchda va keyingisining kaliti.
    v_soni := 0; v_keyingi := null;
    if to_regclass('public.t2_sklad_harakat') is not null then
      for i in 1..20 loop
        v_keyingi := public._t2_dv_qabul_op_v1(y.operation_id, i); v_h := null;
        select h.id into v_h from public.t2_sklad_harakat h where h.kompaniya_id = p_kompaniya_id and h.c11_operation_id = v_keyingi and h.operatsiya = 'prixod' order by h.id limit 1;
        if v_h is null then select h.id into v_h from public.t2_sklad_harakat h where h.operation_id = v_keyingi and h.kompaniya_id = p_kompaniya_id limit 1; end if;
        exit when v_h is null;
        if public._t2_dv_kirim_tirik_v1(p_kompaniya_id, v_h) then v_soni := v_soni + 1; end if;
        v_keyingi := null;
      end loop;
    end if;

    v_holat := case when y.manba_tur = 'kochirish' then 'kochirish' when v_soni > 0 or v_yopildi then 'qabul_qilindi' when y.chiqdi is not null then 'chiqib_ketdi' else 'kutmoqda' end;
    continue when v_holat in ('qabul_qilindi', 'kochirish') and y.vaqt < v_kecha;
    v_n := v_n + 1;
    v_out := v_out || jsonb_build_object('id', y.id, 'operation_id', y.operation_id, 'obyekt_id', y.obyekt_id, 'obyekt', y.obyekt, 'vaqt', y.vaqt, 'raqam', y.raqam, 'matn', y.matn, 'foto', y.foto, 'kim', y.kim,
      'manba_tur', y.manba_tur, 'holat', v_holat, 'chiqdi', y.chiqdi, 'qabul_soni', v_soni, 'keyingi_op', v_keyingi, 'yetkazuvchi', v_kimdan, 'buyurtma', v_buyurtma, 'xarid', v_xarid, 'qatorlar', v_qator);
  end loop;
  return jsonb_build_object('ok', true, 'kirganlar', v_out);
end $$;

do $$ declare f text; begin
  foreach f in array array['_t2_dv_raqam_v1(text)', '_t2_dv_aylanma_v1(bigint)', 't2_dv_sozlama_yoz_v1(bigint,bigint,uuid,jsonb)', 't2_dv_holat_v2(bigint,bigint,jsonb)', '_t2_dv_qabul_op_v1(uuid,integer)',
    '_t2_dv_kirim_tirik_v1(bigint,bigint)', 't2_dv_qabul_v1(bigint,bigint,jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

commit;
