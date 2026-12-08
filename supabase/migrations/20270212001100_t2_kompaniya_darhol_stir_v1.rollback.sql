-- Rollback: 20270212001100_t2_kompaniya_darhol_stir_v1 — funksiyalarning avvalgi tanalarini qaytaradi, STIR ustunlari/sozlama/trigger olib tashlanadi.
-- DIQQAT: stir_* ustunlari o'chiriladi (tasdiq tarixi audit jurnalida qoladi).
drop trigger if exists t2_kompaniya_stir_trg on public.t2_kompaniya;
create or replace function public._t2_tender_azo(p_actor_id bigint, p_kompaniya_id bigint, p_amal text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_amal = 'yoz' then perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.write');
  elsif p_amal = 'tasdiq' then perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.approve');
  elsif p_amal = 'taklif' then perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'supply.offer');
  elsif p_amal = 'korish' then
    if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.read')
            or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.offer')
            or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.fulfil')) then
      raise exception 'PERMISSION_DENIED' using errcode = '42501';
    end if;
  else raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
end $$;;

create or replace function public.t2_zakazchik_tolov_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_forma3_id bigint, p_summa numeric, p_sana date,
  p_hujjat_raqam text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obyekt; v_a public.t2_tomon_aloqa; v_old public.t2_tomon_tolov; v_sh bigint; v_f3sh bigint; f public.t2_forma3; v_id bigint;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_tolov where tolovchi_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  end if;
  if p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'SUMMA', 'error', 'Summa noldan katta bo‘lishi kerak'); end if;
  if p_sana is null or p_sana > current_date + 1 then return jsonb_build_object('ok', false, 'code', 'SANA', 'error', 'To‘lov sanasi noto‘g‘ri'); end if;
  select * into o from public.t2_obyekt where id = p_obyekt_id and holat = 'faol';
  if not found or o.kompaniya_id = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi'); end if;
  select * into v_a from public.t2_tomon_aloqa a
   where a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id) or (a.qabul_kompaniya_id = p_kompaniya_id and a.taklif_kompaniya_id = o.kompaniya_id))
   order by a.id limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Pudratchi bilan faol aloqa yo‘q'); end if;
  if not public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'tolov_holati', 'korish', o.id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Pudratchi bu obyekt uchun to‘lov holatini sizga ochmagan');
  end if;
  if p_forma3_id is not null then
    select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = o.kompaniya_id and holat <> 'bekor' and (obyekt_id = o.id or obyekt_id is null);
    if not found then return jsonb_build_object('ok', false, 'code', 'F3_YOQ', 'error', 'Forma-3 topilmadi'); end if;
    v_f3sh := f.shartnoma_id;
  end if;
  select b.shartnoma_id into v_sh from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id and s.holat = 'faol'
   where b.obyekt_id = o.id and b.holat = 'faol' order by s.asosiy desc nulls last, s.id limit 1;
  insert into public.t2_tomon_tolov (aloqa_id, tolovchi_kompaniya_id, oluvchi_kompaniya_id, obyekt_id, shartnoma_id, forma3_id, summa, sana, hujjat_raqam, izoh, actor_id, operation_id)
  values (v_a.id, p_kompaniya_id, o.kompaniya_id, o.id, coalesce(v_sh, v_f3sh), p_forma3_id, round(p_summa, 2), p_sana,
          nullif(btrim(coalesce(p_hujjat_raqam, '')), ''), nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id, p_operation_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'xabar');
end $$;;

create or replace function public.t2_tomon_tolov_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_qaror text, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_tomon_tolov; v_tid bigint;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_qaror not in ('tasdiq', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR', 'error', 'Qaror: tasdiq yoki rad'); end if;
  select * into t from public.t2_tomon_tolov where id = p_id and oluvchi_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'To‘lov xabari topilmadi'); end if;
  if t.holat <> 'xabar' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu xabar bo‘yicha qaror allaqachon chiqarilgan'); end if;
  if p_qaror = 'rad' and length(btrim(coalesce(p_izoh, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Rad etish sababini yozing'); end if;
  if p_qaror = 'tasdiq' then
    if t.shartnoma_id is null then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ', 'error', 'Obyektga asosiy shartnoma bog‘lanmagan - to‘lovni qarzga yozib bo‘lmaydi'); end if;
    insert into public.t2_tolov (kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh, holat, hujjat_raqam, manba, kim)
    values (t.oluvchi_kompaniya_id, t.shartnoma_id, t.obyekt_id, t.sana, t.summa, 'tolov', coalesce(t.izoh, 'Buyurtmachi xabari bo‘yicha'), 'faol', t.hujjat_raqam, 'zakazchik_xabar', 'tomon_tolov:' || t.id)
    returning id into v_tid;
  end if;
  update public.t2_tomon_tolov set holat = case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, tolov_id = v_tid,
         qaror_actor_id = p_actor_id, qaror_vaqti = now(), qaror_izoh = nullif(btrim(coalesce(p_izoh, '')), '') where id = t.id;
  return jsonb_build_object('ok', true, 'id', t.id, 'holat', case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, 'tolov_id', v_tid);
end $$;;

create or replace function public.t2_kompaniya_ozi_och_v1(p_actor_id bigint, p_nom text, p_inn text, p_telefon text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_nom text := btrim(coalesce(p_nom, '')); v_inn text := nullif(btrim(coalesce(p_inn, '')), '');
  v_tel text := nullif(btrim(left(coalesce(p_telefon, ''), 40)), ''); v_k jsonb; v_kid bigint; v_res jsonb; v_sinov bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'kompaniya_ozi_och' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_kompaniya_ozi_och:' || p_actor_id, 0));
  if exists (select 1 from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'kompaniya_ozi_och') then
    return jsonb_build_object('ok', false, 'code', 'OZI_OCHILGAN', 'xato', 'Siz allaqachon o''zingiz kompaniya ochgansiz. Qo''shimcha kompaniya — so''rov orqali (STIR bilan).');
  end if;
  if length(v_nom) < 2 or length(v_nom) > 200 then return jsonb_build_object('ok', false, 'code', 'COMPANY_NAME_REQUIRED'); end if;
  if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_INVALID', 'xato', 'STIR 9 ta raqam'); end if;
  if v_inn is not null then
    perform pg_advisory_xact_lock(hashtextextended('t2_kompaniya_inn:' || v_inn, 0));
    if exists (select 1 from public.t2_kompaniya where inn = v_inn)
       or exists (select 1 from public.t2_kompaniya_royxat where inn = v_inn and holat = 'kutilmoqda') then
      return jsonb_build_object('ok', false, 'code', 'INN_BAND', 'xato', 'Bu kompaniya tizimda mavjud. Uning egasidan taklif so''rang.');
    end if;
  end if;
  -- Sinov ish joyi bor (va hali o'zi boss) — YANGI kompaniya ochilmaydi: sinov kompaniyasi haqiqiyga aylanadi (tokenlar, demo saqlanadi).
  select (natija->>'kompaniya_id')::bigint into v_sinov from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'sinov_boshlash' order by created_at limit 1;
  if v_sinov is not null and exists (select 1 from public.t2_azolik where foydalanuvchi_id = p_actor_id and kompaniya_id = v_sinov and holat = 'faol' and rol = 'boss') then
    update public.t2_kompaniya set nom = v_nom, inn = v_inn, telefon = coalesce(v_tel, telefon), kod = public.t2_kompaniya_kod_yasa(v_nom, v_sinov) where id = v_sinov;
    perform public.t2_audit_yoz(v_sinov, 'kompaniya_ozi_och', 'onboarding', null, format('kompaniya=%s sinovdan haqiqiyga (bonus qayta berilmadi)', v_sinov), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_sinov, 'kod', (select kod from public.t2_kompaniya where id = v_sinov), 'rol', 'boss', 'sinovdan', true);
    insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_ozi_och', v_res);
    return v_res;
  end if;
  v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, v_nom, v_inn, v_tel);
  if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
  v_kid := (v_k->>'kompaniya_id')::bigint;
  perform public._t2_sinov_bonus(v_kid, p_actor_id);
  perform public.t2_audit_yoz(v_kid, 'kompaniya_ozi_och', 'onboarding', null, format('kompaniya=%s boss=azolik:%s (tasdiqsiz, 1-kompaniya)', v_kid, v_k->>'azolik_id'), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_kid, 'kod', v_k->>'kod', 'rol', 'boss', 'azolik_id', (v_k->>'azolik_id')::bigint);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_ozi_och', v_res);
  return v_res;
end $f$;

create or replace function public.t2_kompaniya_royxat_soraw_v1(
  p_actor_id bigint, p_nom text, p_inn text, p_telefon text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_prev jsonb; v_royxat_id bigint; v_nom text; v_inn text;
begin
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;

  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and coalesce(holat,'faol') = 'faol') then
    return jsonb_build_object('ok',false,'code','ACTOR_NOT_FOUND');
  end if;

  v_nom := btrim(coalesce(p_nom,''));
  if length(v_nom) < 2 then return jsonb_build_object('ok',false,'code','COMPANY_NAME_REQUIRED'); end if;
  v_inn := btrim(coalesce(p_inn,''));
  if v_inn !~ '^\d{9}$' then
    return jsonb_build_object('ok',false,'code','INN_REQUIRED','xato','STIR majburiy: 9 ta raqam');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_kompaniya_royxat:' || p_actor_id, 0));
  if exists (select 1 from public.t2_kompaniya_royxat where actor_id = p_actor_id and holat = 'kutilmoqda') then
    return jsonb_build_object('ok',false,'code','SOROV_KUTILMOQDA','xato','Sizda ko''rib chiqilayotgan so''rov bor. Javobini kuting.');
  end if;
  if (select count(*) from public.t2_kompaniya_royxat where actor_id = p_actor_id and created_at > now() - interval '30 days') >= 3 then
    return jsonb_build_object('ok',false,'code','SOROV_LIMIT','xato','30 kunda 3 tadan ortiq so''rov yuborib bo''lmaydi.');
  end if;
  if exists (select 1 from public.t2_kompaniya where inn = v_inn and turi = 'tashkilot') then
    return jsonb_build_object('ok',false,'code','INN_BAND','xato','Bu STIR bilan kompaniya tizimda allaqachon bor. Uning rahbaridan taklif havolasini so''rang.');
  end if;
  if exists (select 1 from public.t2_kompaniya_royxat where inn = v_inn and holat = 'kutilmoqda') then
    return jsonb_build_object('ok',false,'code','INN_KUTILMOQDA','xato','Bu STIR bo''yicha so''rov allaqachon ko''rib chiqilmoqda.');
  end if;

  insert into public.t2_kompaniya_royxat (actor_id, nom, inn, telefon, operation_id)
  values (p_actor_id, v_nom, v_inn, nullif(btrim(coalesce(p_telefon,'')),''), p_operation_id)
  returning id into v_royxat_id;

  v_prev := jsonb_build_object('ok',true,'royxat_id',v_royxat_id,'holat','kutilmoqda');
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'kompaniya_royxat_soraw', v_prev);
  return v_prev;
end $$;;

drop function if exists public.t2_kompaniya_stir_yubor_v1(bigint, bigint, text, uuid);
drop function if exists public.t2_boshqaruv_stir_navbat_v1(bigint);
drop function if exists public.t2_kompaniya_stir_qaror_v1(bigint, bigint, text, text, uuid);
drop function if exists public._t2_stir_darvoza_v1(bigint, text, numeric);
drop function if exists public._t2_stir_tekshir_v1(bigint, text, numeric);
drop function if exists public._t2_kompaniya_stir_trg();
drop function if exists public._t2_platforma_sozlama_ol_v1(text);
drop table if exists public.t2_platforma_sozlama;
drop index if exists public.t2_kompaniya_stir_holat_idx;
alter table public.t2_kompaniya drop constraint if exists t2_kompaniya_stir_holat_chk, drop constraint if exists t2_kompaniya_stir_usul_chk;
alter table public.t2_kompaniya drop column if exists stir_holat, drop column if exists stir_tekshirgan_id, drop column if exists stir_vaqt, drop column if exists stir_sabab, drop column if exists stir_usul;
notify pgrst, 'reload schema';
