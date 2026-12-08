-- T2-KOMPANIYA-DARHOL-STIR-V1 (egasi qarori 2026-12-08): har kim kompaniyani DARHOL ochadi va ishlay boshlaydi; STIR (INN) tekshiruvi KEYIN
-- (superadmin qo'lda, kelajakda avtomatik) o'tadi va «tasdiqlangan ✓» belgisini beradi. FAQAT tasdiqlangan kompaniya tender (birja_rfq) va KATTA to'lovdan foydalanadi.
-- Avval: 2-va undan keyingi kompaniya STIR + superadmin tasdig'isiz ishlamasdi (t2_kompaniya_royxat_soraw_v1), 1-kompaniya darhol (20261217210000).
--
-- NIMA O'ZGARADI
--  1) t2_kompaniya.stir_holat ('tasdiqlanmagan'|'kutilmoqda'|'tasdiqlangan'|'rad') + kim (stir_tekshirgan_id; avtomatik bo'lsa NULL) / qachon (stir_vaqt) / sabab (stir_sabab) / usul ('qolda'|'avto'|'meros').
--     Trigger: STIR (inn) o'zgarsa tasdiq/rad bekor bo'lib qayta tekshiruvga tushadi; 'tasdiqlangan' ga FAQAT stir qaror RPC si (sessiya belgisi) o'tkazadi.
--  2) t2_platforma_sozlama (kalit -> jsonb): tender talabi, katta to'lov chegarasi (so'm), kompaniya ochish limitlari — KODDA qattiq yozilmagan.
--  3) Darvoza: _t2_stir_tekshir_v1 (jsonb yoki NULL) / _t2_stir_darvoza_v1 (istisno). Foydalanuvchilar:
--       tender  — _t2_tender_azo (yoz/tasdiq/taklif amallari: barcha t2_tender_* va t2_tn_* yozuvchi RPC lar shu orqali o'tadi; o'qish 'korish' ochiq);
--       to'lov  — t2_zakazchik_tolov_yoz_v1 (to'lovchi) va t2_tomon_tolov_qaror_v1 'tasdiq' (oluvchi): summa >= chegara bo'lsa.
--  4) Superadmin: t2_kompaniya_stir_qaror_v1 (tasdiqlash/rad), t2_boshqaruv_stir_navbat_v1 (navbat va belgilar). Egasi: t2_kompaniya_stir_yubor_v1 (STIR ni qayta tekshiruvga yuborish).
--  5) Kompaniya ochish: t2_kompaniya_ozi_och_v1 endi 1 ta bilan cheklanmaydi (sozlamadagi limitlar: jami va kunlik); sinov bonusi FAQAT 1-kompaniyaga (suiiste'molga qarshi);
--     band STIR faqat TASDIQLANGAN kompaniyada bo'lsa rad (boshqaning STIR i bilan ochish tasdiqsiz foyda bermaydi).
--     t2_kompaniya_royxat_soraw_v1 eski so'rov oqimi o'rniga shu darhol ochishga yo'naltiriladi (eski so'rov yozuvlari tarixda qoladi).
--  6) MEROS: avval tasdiq bilan ochilgan kompaniyalar (tasdiqlangan so'rov yoki superadmin ochgan 'tashkilot', o'zi-ochgan emas) -> tasdiqlangan (usul='meros').
-- Pul arifmetikasi YO'Q (faqat chegara bilan solishtirish). BEGIN/COMMIT yo'q. Faqat service_role. t2_qator o'quvchisi YO'Q (versiya: texnik).
set local statement_timeout = '300s';

-- ───────────── 1. Ustunlar ─────────────
alter table public.t2_kompaniya add column if not exists stir_holat text not null default 'tasdiqlanmagan';
alter table public.t2_kompaniya add column if not exists stir_tekshirgan_id bigint references public.t2_foydalanuvchi(id);
alter table public.t2_kompaniya add column if not exists stir_vaqt timestamptz;
alter table public.t2_kompaniya add column if not exists stir_sabab text;
alter table public.t2_kompaniya add column if not exists stir_usul text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_kompaniya_stir_holat_chk') then
    alter table public.t2_kompaniya add constraint t2_kompaniya_stir_holat_chk check (stir_holat in ('tasdiqlanmagan', 'kutilmoqda', 'tasdiqlangan', 'rad'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_kompaniya_stir_usul_chk') then
    alter table public.t2_kompaniya add constraint t2_kompaniya_stir_usul_chk check (stir_usul is null or stir_usul in ('qolda', 'avto', 'meros'));
  end if;
end $$;
create index if not exists t2_kompaniya_stir_holat_idx on public.t2_kompaniya (stir_holat) where stir_holat <> 'tasdiqlangan';

-- ───────────── 2. Sozlamalar jadvali ─────────────
create table if not exists public.t2_platforma_sozlama (
  kalit text primary key,
  qiymat jsonb not null,
  izoh text,
  yangilandi timestamptz not null default now(),
  yangilagan_id bigint
);
alter table public.t2_platforma_sozlama enable row level security;
revoke all on public.t2_platforma_sozlama from anon, authenticated;
insert into public.t2_platforma_sozlama (kalit, qiymat, izoh) values
  ('stir.tender_talab', 'true'::jsonb, 'true: tender (birja_rfq) faqat STIR tasdiqlangan kompaniyaga'),
  ('stir.katta_tolov_limit_som', '50000000'::jsonb, 'Shu summa va undan katta (NDS siz, so''m) kompaniyalararo to''lov faqat STIR tasdiqlangan kompaniyaga'),
  ('kompaniya.limit_jami', '5'::jsonb, 'Bir foydalanuvchi darhol ocha oladigan kompaniyalar soni (jami)'),
  ('kompaniya.limit_kunlik', '3'::jsonb, 'Bir foydalanuvchi 24 soatda darhol ocha oladigan kompaniyalar soni')
on conflict (kalit) do nothing;

create or replace function public._t2_platforma_sozlama_ol_v1(p_kalit text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as
$$ select qiymat from public.t2_platforma_sozlama where kalit = p_kalit $$;
revoke all on function public._t2_platforma_sozlama_ol_v1(text) from public, anon, authenticated;
grant execute on function public._t2_platforma_sozlama_ol_v1(text) to service_role;

-- ───────────── 3. Trigger: STIR o'zgarishi va 'tasdiqlangan' qo'riqchisi ─────────────
create or replace function public._t2_kompaniya_stir_trg() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.stir_holat = 'tasdiqlanmagan' and nullif(btrim(coalesce(new.inn, '')), '') is not null then new.stir_holat := 'kutilmoqda'; end if;
    if new.stir_holat = 'tasdiqlangan' and coalesce(current_setting('t2.stir_qaror', true), '') <> 'on' then
      raise exception 'STIR_QAROR_RPC_KERAK: tasdiqlangan holat faqat qaror RPC orqali' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.inn is distinct from old.inn then
    -- STIR almashdi: avvalgi tasdiq/rad yangi STIR ga o'tmaydi.
    new.stir_holat := case when nullif(btrim(coalesce(new.inn, '')), '') is null then 'tasdiqlanmagan' else 'kutilmoqda' end;
    new.stir_tekshirgan_id := null; new.stir_vaqt := null; new.stir_sabab := null; new.stir_usul := null;
  elsif new.stir_holat = 'tasdiqlangan' and old.stir_holat is distinct from 'tasdiqlangan' and coalesce(current_setting('t2.stir_qaror', true), '') <> 'on' then
    raise exception 'STIR_QAROR_RPC_KERAK: tasdiqlangan holat faqat qaror RPC orqali' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists t2_kompaniya_stir_trg on public.t2_kompaniya;
create trigger t2_kompaniya_stir_trg before insert or update on public.t2_kompaniya for each row execute function public._t2_kompaniya_stir_trg();

-- MEROS: avval tasdiq bilan ochilganlar -> tasdiqlangan (o'zi-ochgan va shaxsiy ish joylari emas; o'chirilgan/demo emas).
select set_config('t2.stir_qaror', 'on', true);
update public.t2_kompaniya k
   set stir_holat = 'tasdiqlangan', stir_usul = 'meros', stir_vaqt = now(), stir_sabab = 'Meros: avvalgi tasdiq oqimi (20270212001100)'
 where k.stir_holat <> 'tasdiqlangan' and k.faol
   and (exists (select 1 from public.t2_kompaniya_royxat r where r.kompaniya_id = k.id and r.holat = 'tasdiqlandi')
        or (k.turi = 'tashkilot' and not exists (select 1 from public.t2_obuna o where o.kompaniya_id = k.id and o.kim in ('ozi_och', 'ish_joyi_yarat'))));
-- Qolgan (o'zi-ochgan) kompaniyalarda STIR kiritilgan bo'lsa — superadmin navbatiga tushadi.
update public.t2_kompaniya set stir_holat = 'kutilmoqda' where stir_holat = 'tasdiqlanmagan' and inn ~ '^[0-9]{9}$';
select set_config('t2.stir_qaror', 'off', true);

-- ───────────── 4. Darvoza ─────────────
-- NULL = ruxsat; aks holda {ok:false, code:'STIR_TASDIQ_KERAK', ...} (to'lov RPC lari shuni qaytaradi; tender uchun _t2_stir_darvoza_v1 istisno ko'taradi).
-- Fail-closed: sozlama qatori yo'q/buzuq yoki summa noma'lum (NULL != 0) bo'lsa — yopiq.
create or replace function public._t2_stir_tekshir_v1(p_kompaniya_id bigint, p_amal text, p_summa numeric default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_h text; v_sabab text; v_set jsonb; v_lim numeric; v_blok boolean := false; v_xabar text;
begin
  select stir_holat, stir_sabab into v_h, v_sabab from public.t2_kompaniya where id = p_kompaniya_id;
  if not found or v_h = 'tasdiqlangan' then return null; end if; -- tenant/a'zolik tekshiruvi chaqiruvchida
  if p_amal = 'tender' then
    v_set := public._t2_platforma_sozlama_ol_v1('stir.tender_talab');
    v_blok := v_set is distinct from 'false'::jsonb;
  elsif p_amal = 'katta_tolov' then
    v_set := public._t2_platforma_sozlama_ol_v1('stir.katta_tolov_limit_som');
    if v_set is null or jsonb_typeof(v_set) <> 'number' then v_blok := true;
    else v_lim := (v_set #>> '{}')::numeric; v_blok := p_summa is null or p_summa >= v_lim; end if;
  else v_blok := true;
  end if;
  if not v_blok then return null; end if;
  v_xabar := case v_h
    when 'kutilmoqda' then 'Kompaniyangiz STIR i tekshirilmoqda. Tasdiqlangach bu amal ochiladi.'
    when 'rad' then 'Kompaniyangiz STIR tekshiruvi rad etilgan' || coalesce(' (' || v_sabab || ')', '') || '. STIR ni to''g''rilab qayta yuboring.'
    else 'Bu amal uchun kompaniya STIR i tasdiqlangan bo''lishi kerak. Kompaniya profilida STIR ni kiriting — administrator tekshiradi.' end;
  return jsonb_build_object('ok', false, 'code', 'STIR_TASDIQ_KERAK', 'amal', p_amal, 'stir_holat', v_h, 'limit_som', v_lim, 'error', v_xabar);
end $$;

create or replace function public._t2_stir_darvoza_v1(p_kompaniya_id bigint, p_amal text, p_summa numeric default null) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb := public._t2_stir_tekshir_v1(p_kompaniya_id, p_amal, p_summa);
begin
  if v is not null then raise exception 'STIR_TASDIQ_KERAK: %', v->>'error' using errcode = 'P0001'; end if;
end $$;
revoke all on function public._t2_stir_tekshir_v1(bigint, text, numeric) from public, anon, authenticated;
revoke all on function public._t2_stir_darvoza_v1(bigint, text, numeric) from public, anon, authenticated;
grant execute on function public._t2_stir_tekshir_v1(bigint, text, numeric) to service_role;
grant execute on function public._t2_stir_darvoza_v1(bigint, text, numeric) to service_role;

-- Tender: barcha yozuvchi RPC lar (yoz/tasdiq/taklif) shu yagona nuqtadan o'tadi; avval ruxsat (42501), keyin STIR.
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
  if p_amal <> 'korish' then perform public._t2_stir_darvoza_v1(p_kompaniya_id, 'tender'); end if;
end $$;

-- Katta to'lov (to'lovchi): to'lov xabarini yozish.
create or replace function public.t2_zakazchik_tolov_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_forma3_id bigint, p_summa numeric, p_sana date,
  p_hujjat_raqam text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obyekt; v_a public.t2_tomon_aloqa; v_old public.t2_tomon_tolov; v_sh bigint; v_f3sh bigint; f public.t2_forma3; v_id bigint; v_g jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_tolov where tolovchi_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  end if;
  if p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'SUMMA', 'error', 'Summa noldan katta bo‘lishi kerak'); end if;
  v_g := public._t2_stir_tekshir_v1(p_kompaniya_id, 'katta_tolov', p_summa);
  if v_g is not null then return v_g; end if;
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
end $$;

-- Katta to'lov (oluvchi): tasdiqlash to'lovni oluvchi kompaniya daftariga yozadi (t2_tolov) — rad etish ochiq qoladi.
create or replace function public.t2_tomon_tolov_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_qaror text, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_tomon_tolov; v_tid bigint; v_g jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_qaror not in ('tasdiq', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR', 'error', 'Qaror: tasdiq yoki rad'); end if;
  select * into t from public.t2_tomon_tolov where id = p_id and oluvchi_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'To‘lov xabari topilmadi'); end if;
  if t.holat <> 'xabar' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu xabar bo‘yicha qaror allaqachon chiqarilgan'); end if;
  if p_qaror = 'rad' and length(btrim(coalesce(p_izoh, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Rad etish sababini yozing'); end if;
  if p_qaror = 'tasdiq' then
    v_g := public._t2_stir_tekshir_v1(p_kompaniya_id, 'katta_tolov', t.summa);
    if v_g is not null then return v_g; end if;
    if t.shartnoma_id is null then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ', 'error', 'Obyektga asosiy shartnoma bog‘lanmagan - to‘lovni qarzga yozib bo‘lmaydi'); end if;
    insert into public.t2_tolov (kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh, holat, hujjat_raqam, manba, kim)
    values (t.oluvchi_kompaniya_id, t.shartnoma_id, t.obyekt_id, t.sana, t.summa, 'tolov', coalesce(t.izoh, 'Buyurtmachi xabari bo‘yicha'), 'faol', t.hujjat_raqam, 'zakazchik_xabar', 'tomon_tolov:' || t.id)
    returning id into v_tid;
  end if;
  update public.t2_tomon_tolov set holat = case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, tolov_id = v_tid,
         qaror_actor_id = p_actor_id, qaror_vaqti = now(), qaror_izoh = nullif(btrim(coalesce(p_izoh, '')), '') where id = t.id;
  return jsonb_build_object('ok', true, 'id', t.id, 'holat', case when p_qaror = 'tasdiq' then 'tasdiqlangan' else 'rad' end, 'tolov_id', v_tid);
end $$;
revoke all on function public.t2_zakazchik_tolov_yoz_v1(bigint, bigint, bigint, bigint, numeric, date, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_zakazchik_tolov_yoz_v1(bigint, bigint, bigint, bigint, numeric, date, text, text, uuid) to service_role;
revoke all on function public.t2_tomon_tolov_qaror_v1(bigint, bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.t2_tomon_tolov_qaror_v1(bigint, bigint, bigint, text, text) to service_role;

-- ───────────── 5. Superadmin: STIR qarori va navbat ─────────────
create or replace function public.t2_kompaniya_stir_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qaror text, p_sabab text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_onboarding_command_log%rowtype; v_k public.t2_kompaniya%rowtype; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), ''); v_yangi text; v_res jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id); -- superadmin bo'lmasa 42501 SUPERADMIN_KERAK
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'kompaniya_stir_qaror' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_qaror not in ('tasdiqla', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  if p_qaror = 'rad' and (v_sabab is null or length(v_sabab) < 3) then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Rad etish sababini yozing (kamida 3 belgi)'); end if;
  select * into v_k from public.t2_kompaniya where id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'COMPANY_NOT_FOUND'); end if;
  if p_qaror = 'tasdiqla' then
    if nullif(btrim(coalesce(v_k.inn, '')), '') is null or v_k.inn !~ '^[0-9]{9}$' then
      return jsonb_build_object('ok', false, 'code', 'STIR_YOQ', 'error', 'Kompaniyada STIR (9 raqam) kiritilmagan'); end if;
    if exists (select 1 from public.t2_kompaniya x where x.inn = v_k.inn and x.id <> v_k.id and x.stir_holat = 'tasdiqlangan') then
      return jsonb_build_object('ok', false, 'code', 'INN_BAND', 'error', 'Bu STIR boshqa kompaniyada allaqachon tasdiqlangan'); end if;
  end if;
  v_yangi := case when p_qaror = 'tasdiqla' then 'tasdiqlangan' else 'rad' end;
  perform set_config('t2.stir_qaror', 'on', true);
  update public.t2_kompaniya set stir_holat = v_yangi, stir_tekshirgan_id = p_actor_id, stir_vaqt = now(), stir_sabab = v_sabab, stir_usul = 'qolda' where id = v_k.id;
  perform set_config('t2.stir_qaror', 'off', true);
  perform public.t2_audit_yoz(v_k.id, 'kompaniya_stir_qaror', 'onboarding', null,
    format('stir=%s: %s -> %s sabab=%s tekshirgan=actor:%s', coalesce(v_k.inn, '-'), v_k.stir_holat, v_yangi, coalesce(left(v_sabab, 200), '-'), p_actor_id), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_k.id, 'stir_holat', v_yangi);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_stir_qaror', v_res);
  return v_res;
end $$;

-- Navbat va belgilar: superadmin barcha faol kompaniyalarning STIR holatini ko'radi (kutilmoqda birinchi).
create or replace function public.t2_boshqaruv_stir_navbat_v1(p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  select coalesce(jsonb_agg(x.j order by x.o, x.id desc), '[]'::jsonb) into v from (
    select k.id, case k.stir_holat when 'kutilmoqda' then 0 when 'rad' then 2 when 'tasdiqlanmagan' then 3 else 4 end as o,
      jsonb_build_object('id', k.id, 'nom', k.nom, 'kod', k.kod, 'inn', k.inn, 'stir_holat', k.stir_holat, 'stir_sabab', k.stir_sabab, 'stir_vaqt', k.stir_vaqt, 'stir_usul', k.stir_usul,
        'tekshirgan', (select u.login from public.t2_foydalanuvchi u where u.id = k.stir_tekshirgan_id),
        'boss', (select u.login from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id where a.kompaniya_id = k.id and a.rol = 'boss' and a.holat = 'faol' order by a.id limit 1),
        'inn_takror', case when k.inn is null then 0 else (select count(*) from public.t2_kompaniya z where z.inn = k.inn and z.id <> k.id) end,
        'yaratildi', k.yaratildi) as j
      from public.t2_kompaniya k where k.faol order by k.id desc limit 1000) x;
  return jsonb_build_object('ok', true, 'kompaniyalar', v);
end $$;

-- Egasi: STIR ni kiritadi/to'g'rilaydi va tekshiruvga yuboradi (rad dan keyin ham). Tasdiqni FAQAT superadmin beradi.
create or replace function public.t2_kompaniya_stir_yubor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_inn text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_onboarding_command_log%rowtype; v_inn text := btrim(coalesce(p_inn, '')); v_k public.t2_kompaniya%rowtype; v_auth jsonb; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'kompaniya_stir_yubor' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_actor_id is null or p_actor_id <= 0 or p_kompaniya_id is null or p_kompaniya_id <= 0 then return jsonb_build_object('ok', false, 'code', 'REQUEST_INVALID'); end if;
  v_auth := public.t2_effective_authorization_v1(p_actor_id, p_kompaniya_id, null, null, 'company.profile.update', null);
  if coalesce((v_auth->>'allowed')::boolean, false) is distinct from true then return jsonb_build_object('ok', false, 'code', 'AUTHORIZATION_DENIED', 'reason', v_auth->>'reason'); end if;
  if v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_INVALID', 'xato', 'STIR 9 ta raqam'); end if;
  select * into v_k from public.t2_kompaniya where id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'COMPANY_NOT_FOUND'); end if;
  if v_k.stir_holat = 'tasdiqlangan' and v_k.inn = v_inn then return jsonb_build_object('ok', true, 'kompaniya_id', v_k.id, 'stir_holat', 'tasdiqlangan'); end if;
  if exists (select 1 from public.t2_kompaniya x where x.inn = v_inn and x.id <> v_k.id and x.stir_holat = 'tasdiqlangan') then
    return jsonb_build_object('ok', false, 'code', 'INN_BAND', 'xato', 'Bu kompaniya tizimda mavjud. Uning egasidan taklif so''rang.'); end if;
  -- inn o'zgarsa trigger holatni 'kutilmoqda' qiladi; o'zgarmagan (rad dan keyin qayta yuborish) holda ham aniq yozamiz.
  update public.t2_kompaniya set inn = v_inn, stir_holat = 'kutilmoqda', stir_tekshirgan_id = null, stir_vaqt = null, stir_sabab = null, stir_usul = null, versiya = versiya + 1 where id = v_k.id;
  perform public.t2_audit_yoz(v_k.id, 'kompaniya_stir_yubor', 'onboarding', null, format('stir=%s: %s -> kutilmoqda', v_inn, v_k.stir_holat), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_k.id, 'stir_holat', 'kutilmoqda');
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_stir_yubor', v_res);
  return v_res;
end $$;
revoke all on function public.t2_kompaniya_stir_qaror_v1(bigint, bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_boshqaruv_stir_navbat_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_stir_yubor_v1(bigint, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_kompaniya_stir_qaror_v1(bigint, bigint, text, text, uuid) to service_role;
grant execute on function public.t2_boshqaruv_stir_navbat_v1(bigint) to service_role;
grant execute on function public.t2_kompaniya_stir_yubor_v1(bigint, bigint, text, uuid) to service_role;

-- ───────────── 6. Kompaniyani darhol ochish (limitlar sozlamada) ─────────────
create or replace function public.t2_kompaniya_ozi_och_v1(p_actor_id bigint, p_nom text, p_inn text, p_telefon text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_nom text := btrim(coalesce(p_nom, '')); v_inn text := nullif(btrim(coalesce(p_inn, '')), '');
  v_tel text := nullif(btrim(left(coalesce(p_telefon, ''), 40)), ''); v_k jsonb; v_kid bigint; v_res jsonb; v_jami integer; v_kunlik integer; v_lj jsonb; v_lk jsonb; v_mj numeric; v_mk numeric;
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
  -- Limitlar (suiiste'molga qarshi) sozlama jadvalidan; qator yo'q/buzuq bo'lsa eng qattiq (jami 1 ta, kuniga 1 ta).
  v_lj := public._t2_platforma_sozlama_ol_v1('kompaniya.limit_jami'); v_lk := public._t2_platforma_sozlama_ol_v1('kompaniya.limit_kunlik');
  v_mj := case when jsonb_typeof(v_lj) = 'number' then (v_lj #>> '{}')::numeric else 1 end;
  v_mk := case when jsonb_typeof(v_lk) = 'number' then (v_lk #>> '{}')::numeric else 1 end;
  select count(*), count(*) filter (where created_at > now() - interval '24 hours') into v_jami, v_kunlik
    from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'kompaniya_ozi_och';
  if v_jami >= v_mj then
    return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_LIMIT', 'xato', 'Siz ocha oladigan kompaniyalar soni chegarasiga yetdingiz. Ko''proq kerak bo''lsa administratorga yozing.');
  end if;
  if v_kunlik >= v_mk then
    return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_LIMIT', 'xato', 'Bugun juda ko''p kompaniya ochildi. Ertaga qayta urinib ko''ring.');
  end if;
  if length(v_nom) < 2 or length(v_nom) > 200 then return jsonb_build_object('ok', false, 'code', 'COMPANY_NAME_REQUIRED'); end if;
  if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_INVALID', 'xato', 'STIR 9 ta raqam'); end if;
  if v_inn is not null then
    perform pg_advisory_xact_lock(hashtextextended('t2_kompaniya_inn:' || v_inn, 0));
    -- Faqat TASDIQLANGAN kompaniya STIR ni band qiladi; tasdiqlanmaganini egasi tasdiqsiz «egallay» olmaydi (superadmin tekshiradi).
    if exists (select 1 from public.t2_kompaniya where inn = v_inn and stir_holat = 'tasdiqlangan')
       or exists (select 1 from public.t2_kompaniya_royxat where inn = v_inn and holat = 'kutilmoqda') then
      return jsonb_build_object('ok', false, 'code', 'INN_BAND', 'xato', 'Bu kompaniya tizimda mavjud. Uning egasidan taklif so''rang.');
    end if;
  end if;
  v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, v_nom, v_inn, v_tel);
  if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
  v_kid := (v_k->>'kompaniya_id')::bigint;
  insert into public.t2_obuna (kompaniya_id, tarif_kod, boshlandi, tugaydi, kim) values (v_kid, 'free', current_date, (current_date + interval '1 month')::date, 'ozi_och');
  if v_jami = 0 then perform public._t2_sinov_bonus(v_kid, p_actor_id); end if; -- sinov bonusi faqat 1-kompaniyaga
  perform public.t2_audit_yoz(v_kid, 'kompaniya_ozi_och', 'onboarding', null, format('kompaniya=%s boss=azolik:%s (darhol, STIR keyin; %s-kompaniya)', v_kid, v_k->>'azolik_id', v_jami + 1), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_kid, 'kod', v_k->>'kod', 'rol', 'boss', 'azolik_id', (v_k->>'azolik_id')::bigint,
    'stir_holat', (select stir_holat from public.t2_kompaniya where id = v_kid));
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_ozi_och', v_res);
  return v_res;
end $f$;

-- Eski «so'rov» oqimi: endi so'rov emas — shu darhol ochish (nomi/imzosi saqlangan: eski mijozlar sinmasin).
create or replace function public.t2_kompaniya_royxat_soraw_v1(p_actor_id bigint, p_nom text, p_inn text, p_telefon text, p_operation_id uuid) returns jsonb
language sql security definer set search_path = public, pg_temp as
$$ select public.t2_kompaniya_ozi_och_v1(p_actor_id, p_nom, p_inn, p_telefon, p_operation_id) $$;
revoke all on function public.t2_kompaniya_ozi_och_v1(bigint, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_royxat_soraw_v1(bigint, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_kompaniya_ozi_och_v1(bigint, text, text, text, uuid) to service_role;
grant execute on function public.t2_kompaniya_royxat_soraw_v1(bigint, text, text, text, uuid) to service_role;
notify pgrst, 'reload schema';
