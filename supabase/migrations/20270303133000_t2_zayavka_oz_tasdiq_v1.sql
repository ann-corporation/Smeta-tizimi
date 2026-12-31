-- 20270303133000 — so'rovchi o'z so'rovini o'zi tasdiqlamaydi (egasi qarori, 31.12.2026).
-- Nega: ta'minotchi va tender roli ham so'raydi, ham tasdiqlaydi, ham sotib oladi. Bir odam xohlagan molini nazoratsiz oldira olardi.
-- Qoida: tasdiqlovchi — so'rovni yuborgan odamning o'zi bo'lsa va kompaniyada tasdiqlay oladigan BOSHQA faol a'zo bo'lsa — rad (OZ_SOROVI, kimlar tasdiqlashi aytiladi).
--   Boshqa hech kim bo'lmasa (bir kishilik firma) — tasdiqlanadi, so'rov izohiga va jurnalga «o'zi tasdiqladi» belgisi tushadi. Platforma xodimi «boshqa tasdiqlovchi» hisoblanmaydi; kompaniyaga rahbar bo'lib yozilgan platforma egasi — faqat kompaniyaning o'z rahbari bo'lmasa.
--   So'rovchi yoki tasdiqlovchi kimligi aniqlanmasa — tasdiqlanmaydi (ZAYAVKA_KIM_NOMALUM). So'rovchi har doim yuborgan odam: t2_erp_amal uni payload'dan olmaydi.
--   O'z so'rovini rad etish (qaytarib olish) avvalgidek erkin. Qoida ishga tushganda navbatda turgan so'rovlarga ham tegishli; tasdiqlanib bo'lganlarga tegmaydi.
-- Bitta to'siq joyi: t2_procurement_request_transition (hamma yo'l shu funksiyadan o'tadi: Xarid sahifasi, yordamchi kartasi, eski Zayavkalar sahifasi).
-- YANGI: _t2_zayavka_kishi_v1, _t2_zayavka_oz_tasdiq_v1 (ichki). JONLI TA'RIFGA YAMA (langar aynan bir marta, tanasi ko'chirilmagan): t2_procurement_request_transition, t2_zayavka_tasdiq_v1, t2_zayavka_navbatim_v1, t2_erp_amal.
-- Ruxsatlar ro'yxati (rollar) o'zgarmaydi. Jadval va ustun qo'shilmaydi. Orqaga: .rollback.sql.
begin;
set local lock_timeout = '3s';

-- Yozuvdagi «kim» matnidan odam: 'actor:<id>', yordamchi yozgan 'mcp:actor:<id>' yoki eski yo'ldagi login pochtasi. NULL — aniqlanmadi.
create or replace function public._t2_zayavka_kishi_v1(p_kim text) returns bigint
language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$
  select u.id from public.t2_foydalanuvchi u
   where case when btrim(p_kim) ~ '^(mcp:)?actor:[0-9]{1,18}$' then u.id = substring(btrim(p_kim) from '[0-9]+$')::bigint
     else nullif(lower(btrim(p_kim)), '') in (lower(u.email), lower(u.login)) end
   order by u.id limit 1
$function$;
comment on function public._t2_zayavka_kishi_v1(text) is 'So''rov yozuvidagi kim matnidan foydalanuvchi raqami (actor, mcp:actor yoki login). Ichki, STABLE.';
revoke all on function public._t2_zayavka_kishi_v1(text) from public, anon, authenticated;
grant execute on function public._t2_zayavka_kishi_v1(text) to service_role;

-- NULL — so'rov boshqa odamniki. {"nomalum": true} — so'rovchi yoki tasdiqlovchi kimligi aniqlanmadi (tasdiqlanmaydi: o'ziniki emasligini bilib bo'lmaydi).
-- Aks holda {"boshqalar": [tasdiqlay oladigan boshqa a'zolar ismi]}; bo'sh ro'yxat — boshqa hech kim yo'q.
create or replace function public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id bigint, p_sorovchi text, p_kim text) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_a bigint := public._t2_zayavka_kishi_v1(p_kim); v_s bigint := public._t2_zayavka_kishi_v1(p_sorovchi); v jsonb;
begin
  if v_a is null or v_s is null then return jsonb_build_object('nomalum', true); end if;
  if v_a <> v_s then return null; end if;
  select jsonb_agg(coalesce(nullif(btrim(u.ism), ''), '№' || u.id) order by u.ism, u.id) into v
    from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
   where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and u.id <> v_a and 'procurement.approve' = any (public.t2_azolik_permissions_v2(a.id))
     -- Kompaniya ochilganda platforma egasi ham rahbar bo'lib yoziladi. Kompaniyaning o'z rahbari bo'lsa u sanalmaydi; yagona rahbar bo'lsa — haqiqiy tasdiqlovchi.
     and not (public.t2_platforma_superadmin(u.id) and exists (select 1 from public.t2_azolik b join public.t2_foydalanuvchi w on w.id = b.foydalanuvchi_id and w.holat = 'faol'
       where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.rol = 'boss' and b.foydalanuvchi_id <> u.id));
  return jsonb_build_object('boshqalar', coalesce(v, '[]'::jsonb));
end $function$;
comment on function public._t2_zayavka_oz_tasdiq_v1(bigint, text, text) is 'So''rovchi va tasdiqlovchi bitta odammi; bo''lsa — kompaniyada yana kim tasdiqlay oladi. Ichki, STABLE.';
revoke all on function public._t2_zayavka_oz_tasdiq_v1(bigint, text, text) from public, anon, authenticated;
grant execute on function public._t2_zayavka_oz_tasdiq_v1(bigint, text, text) to service_role;

do $oz$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    -- 1. Umumiy to'siq va belgi.
    ('t2_procurement_request_transition', $a$  IF NOT v_allowed THEN$a$, $a$  -- 20270303133000: o'z so'rovi
  IF p_new_status = 'approved' AND v_allowed AND public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, v_request.requested_by, p_actor) IS NOT NULL THEN
    IF public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, v_request.requested_by, p_actor) ? 'nomalum' THEN
      RAISE EXCEPTION 'ZAYAVKA_KIM_NOMALUM' USING ERRCODE = 'P0001';
    END IF;
    IF jsonb_array_length(public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, v_request.requested_by, p_actor)->'boshqalar') > 0 THEN
      RAISE EXCEPTION 'OZ_SOROVI' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.t2_erp_taminot SET note = right(concat_ws(E'\n', NULLIF(btrim(note), ''), 'O''zi tasdiqladi: kompaniyada boshqa tasdiqlovchi yo''q'), 1000) WHERE id = v_request.id;
    PERFORM public.t2_audit_yoz(p_kompaniya_id, 'zayavka_ozi_tasdiqladi', 'taminot', v_request.obyekt_id, format('zayavka=%s; boshqa tasdiqlovchi yo''q', v_request.id), btrim(p_actor), null);
  END IF;
  IF NOT v_allowed THEN$a$),
    -- 2. Xarid sahifasi: tushunarli javob, hech narsa yozilmaydi.
    ('t2_zayavka_tasdiq_v1', $a$  r := public.t2_procurement_request_transition($a$, $a$  -- 20270303133000: o'z so'rovi
  if p_qaror = 'tasdiq' then
    r := public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, z.requested_by, 'actor:' || p_actor_id);
    if r ? 'nomalum' then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_KIM_NOMALUM'); end if;
    if jsonb_array_length(coalesce(r->'boshqalar', '[]'::jsonb)) > 0 then return jsonb_build_object('ok', false, 'code', 'OZ_SOROVI', 'tasdiqlovchilar', r->'boshqalar'); end if;
  end if;
  r := public.t2_procurement_request_transition($a$),
    -- 3. Navbat: ekran tugma o'rniga sababini ko'rsatadi.
    ('t2_zayavka_navbatim_v1', $a$'kim', z.requested_by, 'sana', z.created_at) r$a$, $a$'kim', z.requested_by, 'sana', z.created_at, 'oz_sorovi', public._t2_zayavka_oz_tasdiq_v1(p_kompaniya_id, z.requested_by, v_kim)->'boshqalar') r$a$),
    -- 4. So'rovchini mijoz yozib yubora olmaydi; pochta keyin o'zgarsa ham odam tanilishi uchun raqami yoziladi.
    ('t2_erp_amal', $a$      COALESCE(NULLIF(p_payload->>'requested_by', ''), p_kim),$a$, $a$      COALESCE('actor:' || public._t2_zayavka_kishi_v1(p_kim), p_kim), -- 20270303133000: so'rovchi — yuborgan odamning o'zi, payload'dan olinmaydi$a$)
  ) as t(fn, eski, yangi) loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.yangi in d) > 0 then continue; end if;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> 1 then raise exception '20270303133000: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $oz$;
notify pgrst, 'reload schema';
commit;
