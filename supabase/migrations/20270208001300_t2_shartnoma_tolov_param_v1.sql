-- Q2-SHARTNOMA-TOLOV-PARAM-20261205 — shartnoma to'lov parametrlari YOZUVCHISI (retention_foiz, retention_baza, avans_zachet_foiz, kafolat_oy).
-- QO'LLANMAYDI (egasi tasdiqlaydi). Bog'liq: 20270208000500_t2_tolov_zanjir_v1 (PR #897 — ustunlar va o'qish RPC lari).
--
-- Egasi qarori (2026-12-05): parametrlar shartnoma kartasidan yoziladi; NULL = noma'lum / yo'nalish standarti (HECH QACHON 0 ga aylantirilmaydi);
-- yakuniy_qabul_sana BU yerda YOZILMAYDI (uni Nazorat #904 to'ldiradi).
--
-- Mavjud yozish yo'li (qayta ishlatildi): MCP `shartnoma_boshqar` -> RPC `t2_shartnoma_saqla_v2` (to'liq karta: raqam/loyiha majburiy, jsonb dagi yo'q kalit NULL ga
--   tushadi). To'lov parametrlari uchun u noqulay (yo'q kalit = o'chirish xavfi), shuning uchun saqla_v2 O'ZGARTIRILMADI (rollback = faqat DROP), balki
--   shu yo'lning yonida tor RPC qo'shildi: u xuddi shu qoliplarni ishlatadi — security definer, t2_actor_kompaniya_azo_tekshir + yozuv rollari,
--   t2_onboarding_command_log (operation_id idempotentlik), t2_audit_yoz, versiya + kutilgan_versiya (STALE_VERSION), pg_advisory/for update.
--
-- Kontrakt: t2_shartnoma_tolov_param_v1(p_actor_id, p_kompaniya_id, p_shartnoma_id, p_kutilgan_versiya, p_param jsonb, p_manba, p_tasdiq, p_operation_id)
--   * p_param kalitlari: retention_foiz (number 0..100 | null), retention_baza ('f3_qqs'|'f2_ustamali'|null), avans_zachet_foiz (number 0..100 | null),
--     kafolat_oy (butun 0..240 | null). Kalit YO'Q = o'zgarmaydi; kalit null = NULL (noma'lum) ga qaytarish. Satr ("5") va boshqa kalitlar RAD etiladi (majburlash yo'q).
--   * p_manba: 'qolda' (foydalanuvchi kiritdi) | 'ai_taklif' (AI shartnoma faylini o'qib taklif qildi).
--     'ai_taklif' + p_tasdiq=false -> FAQAT O'QISH: tekshiradi va nima o'zgarishini qaytaradi, YOZMAYDI (command_log ham, audit ham yo'q).
--     'ai_taklif' + p_tasdiq=true  -> foydalanuvchi tasdiqlagandan keyin yoziladi; audit da manba=ai_taklif, actor = tasdiqlagan odam.
--   * Yozishda p_operation_id (uuid) majburiy; takror -> avvalgi natija (ikkinchi yozuv/audit yo'q).
--
-- t2_tolov_yoz: O'ZGARTIRILMADI. Retention va avans zachoti to'lov paytida YOZILMAYDI — ular #897 dagi t2_tolov_zanjir_v1 / t2_retention_holat_v1 /
--   t2_avans_zachet_v1 da shartnoma parametri x akt summasi sifatida HISOBLANADI (egasi R1-R3). To'lov yozuviga qo'shimcha ustun kerak emas.
-- Hajm: 0 ustun, 0 jadval, 1 funksiya.
begin;
set local lock_timeout = '3s';

create or replace function public.t2_shartnoma_tolov_param_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_kutilgan_versiya integer,
  p_param jsonb, p_manba text default 'qolda', p_tasdiq boolean default false, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rol text; v_prev jsonb; v_sh public.t2_shartnoma%rowtype; v_key text; v_val jsonb; v_t text; v_n numeric;
  v_foiz numeric; v_baza text; v_zachet numeric; v_kafolat integer;
  v_set_foiz boolean := false; v_set_baza boolean := false; v_set_zachet boolean := false; v_set_kafolat boolean := false;
  v_yozish boolean; v_ozgarish jsonb := '{}'::jsonb; v_res jsonb;
begin
  if p_manba is null or p_manba not in ('qolda', 'ai_taklif') then return jsonb_build_object('ok', false, 'code', 'MANBA_INVALID'); end if;
  if p_param is null or jsonb_typeof(p_param) <> 'object' or p_param = '{}'::jsonb then return jsonb_build_object('ok', false, 'code', 'PARAM_BOSH'); end if;
  v_yozish := p_manba = 'qolda' or coalesce(p_tasdiq, false);
  if v_yozish and p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if v_yozish then
    select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then return v_prev; end if;
  end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('admin', 'superadmin', 'boss', 'director', 'pto', 'bugalter') then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;

  -- Validatsiya: faqat 4 kalit; tur qat'iy (satr/majburlash yo'q); NULL = noma'lum (0 emas).
  for v_key, v_val in select key, value from jsonb_each(p_param) loop
    v_t := jsonb_typeof(v_val);
    if v_key in ('retention_foiz', 'avans_zachet_foiz') then
      if v_t not in ('number', 'null') then return jsonb_build_object('ok', false, 'code', 'FOIZ_INVALID', 'kalit', v_key); end if;
      if v_t = 'number' then
        v_n := (v_val #>> '{}')::numeric;
        if v_n < 0 or v_n > 100 then return jsonb_build_object('ok', false, 'code', 'FOIZ_0_100', 'kalit', v_key); end if;
      else v_n := null; end if;
      if v_key = 'retention_foiz' then v_foiz := v_n; v_set_foiz := true; else v_zachet := v_n; v_set_zachet := true; end if;
    elsif v_key = 'kafolat_oy' then
      if v_t not in ('number', 'null') then return jsonb_build_object('ok', false, 'code', 'KAFOLAT_OY_INVALID'); end if;
      if v_t = 'number' then
        v_n := (v_val #>> '{}')::numeric;
        if v_n <> trunc(v_n) or v_n < 0 or v_n > 240 then return jsonb_build_object('ok', false, 'code', 'KAFOLAT_OY_0_240'); end if;
        v_kafolat := v_n::integer;
      else v_kafolat := null; end if;
      v_set_kafolat := true;
    elsif v_key = 'retention_baza' then
      if v_t not in ('string', 'null') then return jsonb_build_object('ok', false, 'code', 'BAZA_INVALID'); end if;
      v_baza := case when v_t = 'string' then v_val #>> '{}' else null end;
      if v_baza is not null and v_baza not in ('f3_qqs', 'f2_ustamali') then return jsonb_build_object('ok', false, 'code', 'BAZA_INVALID'); end if;
      v_set_baza := true;
    else
      return jsonb_build_object('ok', false, 'code', 'PARAM_NOMA_LUM_KALIT', 'kalit', v_key);
    end if;
  end loop;

  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  if p_kutilgan_versiya is not null and v_sh.versiya <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_sh.versiya); end if;

  -- Nima o'zgaradi (eski -> yangi); qiymatlar aynan bir xil bo'lsa — o'zgarish yo'q.
  if v_set_foiz and v_foiz is distinct from v_sh.retention_foiz then v_ozgarish := v_ozgarish || jsonb_build_object('retention_foiz', jsonb_build_object('eski', v_sh.retention_foiz, 'yangi', v_foiz)); end if;
  if v_set_baza and v_baza is distinct from v_sh.retention_baza then v_ozgarish := v_ozgarish || jsonb_build_object('retention_baza', jsonb_build_object('eski', v_sh.retention_baza, 'yangi', v_baza)); end if;
  if v_set_zachet and v_zachet is distinct from v_sh.avans_zachet_foiz then v_ozgarish := v_ozgarish || jsonb_build_object('avans_zachet_foiz', jsonb_build_object('eski', v_sh.avans_zachet_foiz, 'yangi', v_zachet)); end if;
  if v_set_kafolat and v_kafolat is distinct from v_sh.kafolat_oy then v_ozgarish := v_ozgarish || jsonb_build_object('kafolat_oy', jsonb_build_object('eski', v_sh.kafolat_oy, 'yangi', v_kafolat)); end if;

  if not v_yozish then  -- AI taklifi, tasdiqsiz: faqat o'qish, hech narsa yozilmaydi
    return jsonb_build_object('ok', true, 'yozilmadi', true, 'code', 'AI_TAKLIF_TASDIQ_KERAK', 'manba', p_manba, 'shartnoma_id', p_shartnoma_id,
                              'versiya', v_sh.versiya, 'ozgarish', v_ozgarish);
  end if;

  if v_ozgarish = '{}'::jsonb then
    v_res := jsonb_build_object('ok', true, 'id', p_shartnoma_id, 'versiya', v_sh.versiya, 'ozgarish', v_ozgarish, 'ozgarish_yoq', true);
  else
    update public.t2_shartnoma set
           retention_foiz = case when v_set_foiz then v_foiz else retention_foiz end,
           retention_baza = case when v_set_baza then v_baza else retention_baza end,
           avans_zachet_foiz = case when v_set_zachet then v_zachet else avans_zachet_foiz end,
           kafolat_oy = case when v_set_kafolat then v_kafolat else kafolat_oy end,
           versiya = versiya + 1, yangilandi = now()
     where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id returning * into v_sh;
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_tolov_param', 'shartnoma', null,
      format('shartnoma=%s manba=%s tasdiq=%s ozgarish=%s', p_shartnoma_id, p_manba, coalesce(p_tasdiq, false)::text, v_ozgarish::text), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', p_shartnoma_id, 'versiya', v_sh.versiya, 'ozgarish', v_ozgarish, 'manba', p_manba);
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_tolov_param_v1', v_res);
  return v_res;
end $$;
comment on function public.t2_shartnoma_tolov_param_v1(bigint, bigint, bigint, integer, jsonb, text, boolean, uuid) is
  'versiya: texnik - t2_qator o''qilmaydi. Shartnoma to''lov parametrlari yozuvchisi; NULL = noma''lum; ai_taklif tasdiqsiz yozmaydi.';

revoke all on function public.t2_shartnoma_tolov_param_v1(bigint, bigint, bigint, integer, jsonb, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.t2_shartnoma_tolov_param_v1(bigint, bigint, bigint, integer, jsonb, text, boolean, uuid) to service_role;

commit;
