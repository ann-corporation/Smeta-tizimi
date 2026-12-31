-- 20270303210800 — YOZISH DARVOZASI v1 (mustaqil tekshiruvning 7, 10, 11, 12-topilmalari). Asos: 20270303210000 … 20270303210500.
--
-- NEGA:
--   7.  document.write bitta keng ruxsat: geodezist (ijro sxemasi uchun) va smetachi (o'z hujjati uchun) shu bilan shartnomani ustidan yozar,
--       AOSR, ombor kirimi/chiqimi amallaridan ham o'tardi. Endi bu sohalarda document.write ustiga SOHA ruxsati so'raladi.
--       Ombor ish joyi eshigi (t2_ombor_kirish_v1: kirim, tuzatish, narx qo'yish, lug'at, sanoq), narx kuzatuvi, nom juftlari va obyektlararo ko'chirish ham shu qoidada.
--   10. «Sizdan kutilmoqda» bajarilgan topshiriqda «Tasdiqlash» ni qaror rollariga ko'rsatardi, t2_topshiriq_otish_v1 esa fakt.write so'raydi
--       (rahbar, bosh muhandis, buyurtmachi, inspektor rad etilardi); murojaat va izohda «Javob» rad etiladigan rollarga ham chiqardi.
--       Tomon taqdimida tugma allaqachon _t2_tomon_navbat_v1 (_t2_tomon_rol_ok 'qaror' yoki quality.decide) dan: o'zgarmaydi, test isbotlaydi.
--   11. t2_membership_command_v3 faqat eski 9 rolni bilardi: a'zoni 20270208000700 dan keyin qo'shilgan rolga o'tkazib bo'lmasdi.
--       Daraja qoidasi ham yo'q edi: admin kompaniya egasini (boss) tushira olardi.
--   12. _t2_f2_tekshiruv_rol_v1 kompaniyaning HAR a'zosini 'pto' derdi (qorovul ham texnadzor taklifiga qaror berardi).
-- NIMA O'ZGARADI:
--   * YANGI _t2_yozuv_soha_v1 / _t2_yozuv_soha_talab_v1: shartnoma — financial.write | project.write | yurist; aosr — fakt.write | f2.prepare | quality.decide;
--     ombor — warehouse.write | fakt.write; kirish_nazorati — fakt.write | quality.inspect | quality.decide. (Yurist: capability ajratmaydi — unda faqat
--     document.write; qo'shni t2_shartnoma_saqla_v2 va _t2_tahrir_rol_ok ham rol ro'yxati.) Shlyuzdagi egizagi: write-command-policy.ts (YOZUV_SOHA_RUXSATI).
--   * YANGI t2_shartnoma_saqla_v3(p_actor_id, ...) — t2_shartnoma_saqla + a'zolik, ruxsat, soha va audit (t2_aosr_yoz_v3 namunasi; yozish mantig'i takrorlanmaydi).
--   * YANGI _t2_azo_daraja_yetadi_v1: hech kim o'z darajasidagi yoki undan yuqori rolni bermaydi/o'zgartirmaydi (platforma superadmini istisno).
-- YAMALGAN (jonli ta'rifdan, langar aynan 1 marta bo'lishi shart): t2_shartnoma_oylik_paket_saqla_v1, t2_shartnoma_hujjat_bogla_v1, t2_shartnoma_hujjat_ajrat_v1,
--   t2_aosr_yoz_v3, t2_sklad_markaziy_prixod_import_v1, t2_sklad_markaziy_prixod_storno_v1, t2_sklad_markaziy_berdim_v1, t2_sklad_kirish_nazorat_yoz_v1,
--   t2_sklad_kirish_nazorat_yop_v1, _t2_kutilmoqda_asos, t2_membership_command_v3, t2_f2_tekshiruv_saqla_v1, t2_f2_tekshiruv_holat_v1, t2_f2_tekshiruv_akt_takliflari_v1.
-- QAYTA YOZILGAN: _t2_f2_tekshiruv_rol_v1 (asos 20270119000100).
-- O'ZGARMAYDI: ijro sxemasi va geodezik hujjat (aosr_ijro_*), laboratoriya protokoli, HSE, t2_shartnoma_saqla_v2, _t2_tomon_rol_ok, rol ruxsatlari ro'yxati.
-- Prodga QO'LLANMAGAN (egasi tasdiqlaydi). Ma'lumot yozilmaydi.
begin;
set local lock_timeout = '3s';

do $do$ begin
  if not ('quality.decide' = any (public.t2_role_permissions_v2('bosh_muhandis'))) or to_regprocedure('public.t2_texnik_qaror_navbat_v1(bigint,bigint,text,integer,integer)') is null then
    raise exception 'AVVAL_KERAK: 20270303210000 va 20270303210200';
  end if;
end $do$;

-- ───────────── 1. Soha ruxsati (7) ─────────────
create or replace function public._t2_yozuv_soha_v1(p_kompaniya_id bigint, p_actor_id bigint, p_soha text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if p_soha is null or p_soha not in ('shartnoma', 'aosr', 'ombor', 'kirish_nazorati') then raise exception 'SOHA_NOTOGRI: %', p_soha using errcode = '22023'; end if;
  if p_soha <> 'shartnoma' and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write') then return true; end if;
  if p_soha = 'shartnoma' and (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.write')) then return true; end if;
  if p_soha = 'aosr' and (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.prepare') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide')) then return true; end if;
  if p_soha = 'ombor' and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') then return true; end if;
  if p_soha = 'kirish_nazorati' and (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.inspect') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide')) then return true; end if;
  -- Yurist: shartnoma uning ishi, lekin rolida document.write dan boshqa yozish ruxsati yo'q (capability bilan ajralmaydi).
  return p_soha = 'shartnoma' and coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write'), false)
     and exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol = 'yurist');
end $f$;
create or replace function public._t2_yozuv_soha_talab_v1(p_kompaniya_id bigint, p_actor_id bigint, p_soha text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $f$
begin
  if not public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, p_soha) then raise exception 'PERMISSION_DENIED: %', p_soha using errcode = '42501'; end if;
end $f$;
revoke all on function public._t2_yozuv_soha_v1(bigint, bigint, text), public._t2_yozuv_soha_talab_v1(bigint, bigint, text) from public, anon, authenticated;

create or replace function public.t2_shartnoma_saqla_v3(
  p_actor_id bigint, p_raqam text, p_nom text default null, p_taraf text default null, p_summa_bez_nds numeric default null, p_nds numeric default null,
  p_jami_nds_bilan numeric default null, p_chel_stavka numeric default null, p_izoh text default null, p_kutilgan_versiya integer default null,
  p_kompaniya_id bigint default null, p_manba text default 'frontend', p_kim text default null, p_zakazchik_toliq_nom text default null,
  p_zakazchik_manzil text default null, p_zakazchik_telefon text default null, p_zakazchik_hisob_raqam text default null, p_zakazchik_bank text default null,
  p_zakazchik_mfo text default null, p_zakazchik_inn text default null, p_zakazchik_oked text default null, p_zakazchik_kompaniya_id bigint default null,
  p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v jsonb; v_yangi boolean; v_buyruq text := 'shartnoma_saqla_v3:' || p_kompaniya_id; v_log public.t2_onboarding_command_log%rowtype;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'shartnoma');
  -- Takror (o'sha operation_id): ikkinchi marta yozilmaydi, birinchi javob qaytadi; boshqa odam yoki kompaniyaniki bo'lsa — rad.
  if p_operation_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_operation_id::text, 0));
    select * into v_log from public.t2_onboarding_command_log l where l.operation_id = p_operation_id;
    if found then
      if v_log.actor_id = p_actor_id and v_log.command = v_buyruq then return v_log.natija || jsonb_build_object('takror', true); end if;
      return jsonb_build_object('ok', false, 'sabab', 'operation_id', 'code', 'OPERATION_ID_BAND',
        'xabar', 'Bu operation_id boshqa yozuvga tegishli — yangi operation_id bilan qayta yuboring');
    end if;
  end if;
  v_yangi := not exists (select 1 from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.raqam = btrim(p_raqam));
  v := public.t2_shartnoma_saqla(p_raqam => p_raqam, p_nom => p_nom, p_taraf => p_taraf, p_summa_bez_nds => p_summa_bez_nds, p_nds => p_nds, p_jami_nds_bilan => p_jami_nds_bilan,
    p_chel_stavka => p_chel_stavka, p_izoh => p_izoh, p_kutilgan_versiya => p_kutilgan_versiya, p_kompaniya_id => p_kompaniya_id, p_manba => p_manba,
    p_kim => coalesce(nullif(btrim(p_kim), ''), 'actor:' || p_actor_id), p_zakazchik_toliq_nom => p_zakazchik_toliq_nom, p_zakazchik_manzil => p_zakazchik_manzil,
    p_zakazchik_telefon => p_zakazchik_telefon, p_zakazchik_hisob_raqam => p_zakazchik_hisob_raqam, p_zakazchik_bank => p_zakazchik_bank, p_zakazchik_mfo => p_zakazchik_mfo,
    p_zakazchik_inn => p_zakazchik_inn, p_zakazchik_oked => p_zakazchik_oked, p_zakazchik_kompaniya_id => p_zakazchik_kompaniya_id);
  if (v->>'ok') = 'true' then
    perform public.t2_audit_yoz(p_kompaniya_id, case when v_yangi then 'shartnoma_yarat' else 'shartnoma_tahrir' end, 'shartnoma', null,
      format('shartnoma=%s versiya=%s', v->>'shartnoma_id', v->>'versiya'), 'actor:' || p_actor_id, null);
    if p_operation_id is not null then
      insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, v_buyruq, v);
    end if;
  end if;
  return v;
end $f$;
revoke all on function public.t2_shartnoma_saqla_v3(bigint, text, text, text, numeric, numeric, numeric, numeric, text, integer, bigint, text, text, text, text, text, text, text, text, text, text, bigint, uuid) from public, anon, authenticated;
grant execute on function public.t2_shartnoma_saqla_v3(bigint, text, text, text, numeric, numeric, numeric, numeric, text, integer, bigint, text, text, text, text, text, text, text, text, text, text, bigint, uuid) to service_role;

-- ───────────── 2. A'zolik darajasi (11) ─────────────
create or replace function public._t2_azo_daraja_yetadi_v1(p_kompaniya_id bigint, p_actor_id bigint, p_rol text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select public.t2_platforma_superadmin(p_actor_id)
      or public._t2_rol_daraja_v1(public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id)) > public._t2_rol_daraja_v1(case p_rol when 'director' then 'boss' else p_rol end);
$f$;
revoke all on function public._t2_azo_daraja_yetadi_v1(bigint, bigint, text) from public, anon, authenticated;

-- ───────────── 3. F-2 tekshiruvi: kim «PTO tomoni» (12) ─────────────
-- 'pto' — F-2 ni tayyorlaydigan yoki tasdiqlaydigan (f2.prepare | f2.approve) va kompaniya rahbariyati (control.company.read + f2.read: rahbar avvalgidek).
-- 'azo' — F-2 ni faqat ko'radigan a'zo (f2.read): ochadi, taklif yozmaydi va qaror bermaydi. F-2 huquqi yo'q a'zo — boshqa tomon granti bo'lmasa, rad.
create or replace function public._t2_f2_tekshiruv_rol_v1(p_actor bigint, p_bog_id bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_f2_tekshiruv_bog%rowtype; v_azo boolean;
begin
  if p_actor is null or p_actor <= 0 then return null; end if;
  select * into b from public.t2_f2_tekshiruv_bog where id = p_bog_id;
  if not found then return null; end if;
  if not exists (select 1 from public.t2_foydalanuvchi u where u.id = p_actor and u.holat = 'faol') then return null; end if;
  v_azo := exists (select 1 from public.t2_azolik a where a.kompaniya_id = b.kompaniya_id and a.foydalanuvchi_id = p_actor and a.holat = 'faol');
  if v_azo then
    if public.t2_permission_allowed_v2(b.kompaniya_id, p_actor, 'f2.prepare') or public.t2_permission_allowed_v2(b.kompaniya_id, p_actor, 'f2.approve') then return 'pto'; end if;
    if public.t2_permission_allowed_v2(b.kompaniya_id, p_actor, 'f2.read') then
      return case when public.t2_permission_allowed_v2(b.kompaniya_id, p_actor, 'control.company.read') then 'pto' else 'azo' end;
    end if;
  end if;
  if public._t2_imzo_grant_v1(p_actor, b.kompaniya_id, b.obyekt_id) then return 'tekshiruvchi'; end if;
  -- Bir martalik kod tashqi tekshiruvchi uchun: o'z kompaniyasining F-2 huquqi yo'q a'zosi u bilan «texnadzor» bo'lib qolmaydi.
  if not v_azo and exists (select 1 from public.t2_f2_tekshiruv_ruxsat r where r.bog_id = b.id and r.foydalanuvchi_id = p_actor and r.bekor is null and r.muddat > now()) then return 'tekshiruvchi'; end if;
  return null;
end $$;

-- ───────────── 4. Yamalar ─────────────
do $mig$
declare x record; f record; d text; n integer; soni integer;
begin
  for x in select * from (values
    ('t2_shartnoma_oylik_paket_saqla_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'shartnoma');$s$),
    ('t2_shartnoma_hujjat_bogla_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'shartnoma');$s$),
    ('t2_shartnoma_hujjat_ajrat_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'shartnoma');$s$),
    ('t2_aosr_yoz_v3', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'aosr');$s$),
    ('t2_sklad_markaziy_prixod_import_v1', $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); PERFORM public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'ombor');$s$),
    ('t2_sklad_markaziy_prixod_storno_v1', $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$PERFORM public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); PERFORM public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'ombor');$s$),
    ('t2_sklad_markaziy_berdim_v1', $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write'))$s$,
      $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') AND public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor'))$s$),
    ('t2_ombor_kirish_v1', $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) THEN$s$,
      $s$OR public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') AND public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor')) THEN$s$),
    ('t2_haqiqiy_narx_yoz_v1', $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') and public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor');$s$),
    ('t2_narx_nom_juft_yoz_v1', $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) then$s$,
      $s$or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') and public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor')) then$s$),
    ('_t2_sklad_kochirish_ruxsat', $s$where coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, x.p), false)) then$s$,
      $s$where coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, x.p), false))
     or (p_yozish and not public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'ombor')) then$s$),
    ('t2_sklad_kirish_nazorat_yoz_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'kirish_nazorati');$s$),
    ('t2_sklad_kirish_nazorat_yop_v1', $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$,
      $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write'); perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'kirish_nazorati');$s$),
    -- (10) Bajarilgan topshiriqni tasdiqlash: t2_topshiriq_otish_v1 fakt.write so'raydi.
    ('_t2_kutilmoqda_asos', $s$case when v_qaror then '["ochish","tasdiqlash"]'::jsonb$s$,
      $s$case when v_qaror and (select public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write')) then '["ochish","tasdiqlash"]'::jsonb$s$),
    ('_t2_kutilmoqda_asos', $s$'["ochish","javob"]'::jsonb, null::numeric, r.yaratildi$s$,
      $s$case when public.t2_platforma_superadmin(p_actor_id) or public._t2_tomon_rol_ok(v_rol, 'murojaat') then '["ochish","javob"]'::jsonb else '["ochish"]'::jsonb end, null::numeric, r.yaratildi$s$),
    ('_t2_kutilmoqda_asos', $s$'["ochish","izoh"]'::jsonb, null::numeric, i.yaratildi$s$,
      $s$case when public.t2_platforma_superadmin(p_actor_id) or public._t2_tomon_rol_ok(v_rol, 'izoh') then '["ochish","izoh"]'::jsonb else '["ochish"]'::jsonb end, null::numeric, i.yaratildi$s$),
    -- (11) A'zoning lavozimini taklif qilinadigan har rolga o'zgartirish mumkin; to'g'ridan qo'shish avvalgi 9 rolda qoladi (boshqalar taklif havolasi bilan, o'zi qabul qiladi); daraja qoidasi.
    ('t2_membership_command_v3', $s$requested_role not in ('boss','admin','rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi')) then return jsonb_build_object('ok',false,'code','ROLE_INVALID'); end if;$s$,
      $s$not (case when p_command='azolik_qosh' then requested_role in ('boss','admin','rahbar','bugalter','pto','prorab','buyurtmachi','pudratchi','kuzatuvchi') else requested_role in ('boss','admin') or public._t2_kirish_taklif_rol_yaroqli_v1(requested_role,'boshqaruv') end)) then return jsonb_build_object('ok',false,'code','ROLE_INVALID'); end if;
 if p_command<>'azolik_ochir' and not public._t2_azo_daraja_yetadi_v1(company_id,p_actor_id,requested_role) then return jsonb_build_object('ok',false,'code','ROLE_RANK_LIMIT'); end if;$s$),
    -- O'zi haqidagi istisno: a'zo o'zi chiqib ketishi mumkin (avvalgidek, oxirgi direktor bo'lmasa), lekin o'z lavozimini o'zgartirmaydi.
    ('t2_membership_command_v3', $s$  if p_command='azolik_ochir' then
   update public.t2_azolik set holat='bekor'$s$,
      $s$  if not (p_command='azolik_ochir' and member.foydalanuvchi_id=p_actor_id) and not public._t2_azo_daraja_yetadi_v1(company_id,p_actor_id,member.rol) then return jsonb_build_object('ok',false,'code','PROTECTED_AUTHORITY'); end if;
  if p_command='azolik_ochir' then
   update public.t2_azolik set holat='bekor'$s$),
    -- (12) Faqat ko'radigan a'zo taklif yozmaydi; ro'yxat F-2 o'qish ruxsati bilan.
    ('t2_f2_tekshiruv_saqla_v1', $s$if v_rol is null then$s$, $s$if v_rol is null or v_rol = 'azo' then$s$),
    ('t2_f2_tekshiruv_holat_v1', $s$if v_rol is null then$s$, $s$if v_rol is null or v_rol = 'azo' then$s$),
    ('t2_f2_tekshiruv_akt_takliflari_v1', $s$and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol') then$s$,
      $s$and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol')
     or not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.read') then$s$)
  ) v(nom, eski, yangi) loop
    soni := 0;
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.nom loop
      soni := soni + 1; d := pg_get_functiondef(f.oid);
      continue when position(x.yangi in d) > 0;
      n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
      if n <> 1 then raise exception 'KUTILMAGAN_TANA: % (langar % marta): %', x.nom, n, left(x.eski, 60); end if;
      execute replace(d, x.eski, x.yangi);
    end loop;
    if soni <> 1 then raise exception 'KUTILMAGAN_SONI: % (% ta)', x.nom, soni; end if;
  end loop;
end $mig$;

commit;
