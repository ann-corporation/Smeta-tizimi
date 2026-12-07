-- KOMPANIYA-ONBOARDING-20261203 — tashqi kompaniya superadminsiz platformaga qo'shiladi: taklif havolasi → qabul → kompaniya + shartnoma tomoni ulanishi.
-- SOURCE ONLY — prodga QO'LLANMAGAN (production_write_allowed=false). Slot: 20270203000700.
--
-- NIMA MAVJUD EDI (YANGI jadval YO'Q, E2 §4 qoidasi): t2_tomon_aloqa (handshake, kod_xesh = SHA-256, muddat, bir martalik) + t2_tomon_taklif_v1 /
-- t2_tomon_kod_qabul_v1 (kodni FAQAT allaqachon kompaniyasi bor odam qabul qila olardi), t2_kompaniya_royxat (superadmin tasdiqlaydigan so'rov),
-- t2_kompaniya_ozi_och_v1, t2_onboarding_command_log (operation_id). Yetishmagani: (1) shartnoma tomoni (t2_shartnoma_tomon) qatoridan taklif,
-- (2) kompaniyasi YO'Q taklif oluvchi uchun «qabul = kompaniya yaratish + ulash», (3) INN bo'yicha moslash / noaniqlikda superadmin ko'rigi.
--
-- NIMA QO'SHILADI:
--  * t2_tomon_aloqa.shartnoma_tomon_id, .havola_holat ('ochiq'|'tekshiruvda'|'qabul'|'bekor'; NULL = oddiy kod taklifi) + bitta ochiq taklif/tomon qatori indeksi.
--  * t2_kompaniya_royxat.manba ('ozi'|'taklif'), .aloqa_id, .nishon_kompaniya_id, .sabab_turi, .kandidatlar — taklif ko'rigi shu mavjud so'rov navbatida.
--  * t2_kompaniya_taklif_yarat_v1 / _korish_v1 / _qabul_v1 / _royxat_v1 / _bekor_v1 / _tomonlar_v1, t2_kompaniya_taklif_tekshiruv_royxat_v1 / _qaror_v1.
--  * Mavjud 4 funksiya yamog'i: t2_tomon_kod_qabul_v1 (havola qatorini eski yo'l bilan qabul qilib bo'lmaydi), t2_kompaniya_royxat_royxat_v1
--    (superadmin navbatida faqat 'ozi'), t2_kompaniya_royxat_tasdiqla_v1 / _rad_et_v1 (taklif qatorini yangi RPC ga yo'naltiradi).
--
-- XAVFSIZLIK: faqat service_role; RLS yoqilgan jadvallar, policy yo'q; token bazada FAQAT SHA-256 xesh; taklif yaratish — mavjud 'boshqarish' qobiliyati
-- (_t2_tomon_azo); qabul qiluvchi taklif qilgan kompaniyada HECH QANDAY huquq olmaydi (a'zolik yo'q, grant yo'q; ulanish faqat t2_shartnoma_tomon.tomon_kompaniya_id);
-- INN bo'yicha moslash faqat ANIQ INN (nom bo'yicha hech qachon); mavjud kompaniyaga a'zo bo'lish — faqat o'sha kompaniyaning o'z boshqaruvchisi yoki superadmin qarori.
-- BEGIN/COMMIT yo'q (boshqa migratsiyalar kabi to'g'ridan-to'g'ri). Hodisalar mavjud t2_tomon_hodisa → t2_outbox triggeri orqali chiqadi (yangi outbox turi YO'Q).
set local statement_timeout = '300s';

alter table public.t2_tomon_aloqa add column if not exists shartnoma_tomon_id bigint references public.t2_shartnoma_tomon(id) on delete set null;
alter table public.t2_tomon_aloqa add column if not exists havola_holat text;
alter table public.t2_tomon_aloqa drop constraint if exists t2_tomon_aloqa_havola_holat_check;
alter table public.t2_tomon_aloqa add constraint t2_tomon_aloqa_havola_holat_check check (havola_holat is null or havola_holat in ('ochiq', 'tekshiruvda', 'qabul', 'bekor'));
create index if not exists t2_tomon_aloqa_shtomon_idx on public.t2_tomon_aloqa (shartnoma_tomon_id) where shartnoma_tomon_id is not null;
create unique index if not exists t2_tomon_aloqa_shtomon_ochiq_uq on public.t2_tomon_aloqa (shartnoma_tomon_id)
  where shartnoma_tomon_id is not null and havola_holat in ('ochiq', 'tekshiruvda') and holat = 'taklif';

alter table public.t2_kompaniya_royxat add column if not exists manba text not null default 'ozi';
alter table public.t2_kompaniya_royxat drop constraint if exists t2_kompaniya_royxat_manba_check;
alter table public.t2_kompaniya_royxat add constraint t2_kompaniya_royxat_manba_check check (manba in ('ozi', 'taklif'));
alter table public.t2_kompaniya_royxat add column if not exists aloqa_id bigint references public.t2_tomon_aloqa(id);
alter table public.t2_kompaniya_royxat add column if not exists nishon_kompaniya_id bigint references public.t2_kompaniya(id);
alter table public.t2_kompaniya_royxat add column if not exists sabab_turi text;
alter table public.t2_kompaniya_royxat drop constraint if exists t2_kompaniya_royxat_sabab_turi_check;
alter table public.t2_kompaniya_royxat add constraint t2_kompaniya_royxat_sabab_turi_check check (sabab_turi is null or sabab_turi in ('inn_mavjud', 'noaniq'));
alter table public.t2_kompaniya_royxat add column if not exists kandidatlar jsonb;
create unique index if not exists t2_kompaniya_royxat_aloqa_uq on public.t2_kompaniya_royxat (aloqa_id) where aloqa_id is not null and holat = 'kutilmoqda';
create index if not exists ix_fk_t2_kompaniya_royxat_aloqa_id_fkey on public.t2_kompaniya_royxat (aloqa_id) where aloqa_id is not null;
create index if not exists ix_fk_t2_kompaniya_royxat_nishon_fkey on public.t2_kompaniya_royxat (nishon_kompaniya_id) where nishon_kompaniya_id is not null;

-- ═════════════ MAVJUD FUNKSIYA YAMOQLARI (aslidan nusxa + bitta qator) ═════════════
-- t2_tomon_kod_qabul_v1: havola qatorlari (havola_holat is not null) eski kod yo'li bilan qabul qilinmaydi.
create or replace function public.t2_tomon_kod_qabul_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kod_xesh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_xato integer; e jsonb; v_obyekt bigint; v_son integer := 0;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select count(*) into v_xato from public.t2_tomon_hodisa where actor_id = p_actor_id and tur = 'kod_xato' and vaqt > now() - interval '1 hour';
  if v_xato >= 10 then return jsonb_build_object('ok', false, 'code', 'KOP_XATO', 'error', 'Juda ko''p noto''g''ri urinish — bir soatdan keyin qayta urining'); end if;
  select * into a from public.t2_tomon_aloqa
   where kod_xesh = p_kod_xesh and holat = 'taklif' and qabul_kompaniya_id is null and kod_muddati > now() and havola_holat is null for update;
  if not found or a.taklif_kompaniya_id = p_kompaniya_id then
    perform public._t2_tomon_hodisa_yoz(null, null, p_kompaniya_id, p_actor_id, 'kod_xato', null);
    return jsonb_build_object('ok', false, 'code', 'KOD_NOTOGRI', 'error', 'Kod noto''g''ri yoki muddati o''tgan');
  end if;
  if exists (select 1 from public.t2_tomon_aloqa x
              where x.id <> a.id and x.holat in ('taklif','faol','toxtatilgan') and x.qabul_kompaniya_id is not null
                and least(x.taklif_kompaniya_id, x.qabul_kompaniya_id) = least(a.taklif_kompaniya_id, p_kompaniya_id)
                and greatest(x.taklif_kompaniya_id, x.qabul_kompaniya_id) = greatest(a.taklif_kompaniya_id, p_kompaniya_id)
                and lower(x.turi) = lower(a.turi) and lower(x.taklif_rol) = lower(a.taklif_rol) and lower(x.qabul_rol) = lower(a.qabul_rol)) then
    return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'error', 'Bu ish joyida shu aloqa allaqachon bor');
  end if;
  update public.t2_tomon_aloqa
     set qabul_kompaniya_id = p_kompaniya_id, holat = 'faol', javob_actor_id = p_actor_id, javob_vaqti = now(), kod_xesh = null, kod_muddati = null, versiya = versiya + 1, yangilandi = now()
   where id = a.id;
  perform public._t2_tomon_hodisa_yoz(a.id, null, p_kompaniya_id, p_actor_id, 'qabul', 'Taklif kodi orqali qabul qilindi');
  -- Ulashish havolasi: kutilgan grantlar (obyekt hali beruvchiniki va faol bo'lsa).
  for e in select * from jsonb_array_elements(coalesce(a.kutilgan_grantlar, '[]'::jsonb)) loop
    v_obyekt := nullif(e->>'obyekt_id', '')::bigint;
    continue when v_obyekt is null or not exists (select 1 from public.t2_obyekt o where o.id = v_obyekt and o.kompaniya_id = a.taklif_kompaniya_id and o.holat = 'faol');
    continue when not exists (select 1 from public.t2_tomon_resurs r where r.kalit = e->>'resurs' and r.faol and 'korish' = any (r.amallar));
    insert into public.t2_tomon_grant (aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, berdi_actor_id)
    values (a.id, a.taklif_kompaniya_id, p_kompaniya_id, e->>'resurs', array['korish'], v_obyekt, a.taklif_actor_id)
    on conflict do nothing;
    v_son := v_son + 1;
  end loop;
  if v_son > 0 then
    update public.t2_tomon_aloqa set kutilgan_grantlar = null where id = a.id;
    perform public._t2_tomon_hodisa_yoz(a.id, null, a.taklif_kompaniya_id, a.taklif_actor_id, 'grant', 'Ulashish havolasi qabul qilindi', jsonb_build_object('grantlar', v_son));
  end if;
  return jsonb_build_object('ok', true, 'id', a.id, 'holat', 'faol', 'ulashish', a.turi like 'obyekt:%', 'nom', a.nom);
end $$;
-- t2_kompaniya_royxat_royxat_v1: superadmin navbatida faqat manba=ozi (taklif ko'rigi alohida RPC); javobga manba qo'shildi.
create or replace function public.t2_kompaniya_royxat_royxat_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_superadmin boolean; v_ro jsonb;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  v_superadmin := public.t2_platforma_superadmin(p_actor_id);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'actor_id', r.actor_id, 'login', u.login, 'nom', r.nom, 'inn', r.inn,
           'telefon', r.telefon, 'holat', r.holat, 'kompaniya_id', r.kompaniya_id,
           'manba', r.manba, 'sabab', r.sabab, 'created_at', r.created_at, 'decided_at', r.decided_at)
         order by r.created_at desc), '[]'::jsonb)
    into v_ro
  from public.t2_kompaniya_royxat r
  join public.t2_foydalanuvchi u on u.id = r.actor_id
  where (v_superadmin and r.manba = 'ozi') or r.actor_id = p_actor_id
  limit 200;

  return jsonb_build_object('ok', true, 'superadmin', v_superadmin, 'royxatlar', v_ro);
end $$;
-- t2_kompaniya_royxat_tasdiqla_v1 / _rad_et_v1: taklif qatorini eski yo'l bilan hal qilib bo'lmaydi (nusxa-kompaniya yaratib yuborardi).
create or replace function public.t2_kompaniya_royxat_tasdiqla_v1(
  p_actor_id bigint, p_royxat_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_prev jsonb; v_ro public.t2_kompaniya_royxat%rowtype; v_natija jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;

  if not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok',false,'code','SUPERADMIN_REQUIRED');
  end if;

  select * into v_ro from public.t2_kompaniya_royxat where id = p_royxat_id for update;
  if not found then return jsonb_build_object('ok',false,'code','REQUEST_NOT_FOUND'); end if;
  if v_ro.holat <> 'kutilmoqda' then
    return jsonb_build_object('ok',false,'code','REQUEST_NOT_PENDING','holat',v_ro.holat);
  end if;

  if v_ro.manba = 'taklif' then return jsonb_build_object('ok',false,'code','TAKLIF_TEKSHIRUVI'); end if;
  -- Kompaniya SO'ROVNI YUBORGAN foydalanuvchi (v_ro.actor_id) nomiga
  -- yaratiladi va u boss bo'ladi — tasdiqlovchi superadmin emas.
  v_natija := public._t2_kompaniya_yarat_asosiy(v_ro.actor_id, v_ro.nom, v_ro.inn, v_ro.telefon);
  if not (v_natija->>'ok')::boolean then return v_natija; end if;

  update public.t2_kompaniya_royxat
     set holat = 'tasdiqlandi', kompaniya_id = (v_natija->>'kompaniya_id')::bigint,
         decided_by = p_actor_id, decided_at = now()
   where id = p_royxat_id;

  -- ⚠️ `t2_audit_log.obyekt_id` HAQIQIY qurilish obyektiga (t2_obyekt) FK —
  -- so'rov IDsi bu yerga YOZILMAYDI (FK buzilishiga olib keladi). ID
  -- matn ichida.
  perform public.t2_audit_yoz((v_natija->>'kompaniya_id')::bigint, 'kompaniya_royxat_tasdiqla', 'onboarding', null,
    format('royxat_id=%s nom=%s so''ragan=actor:%s tasdiqlagan=actor:%s', p_royxat_id, v_ro.nom, v_ro.actor_id, p_actor_id),
    'actor:'||p_actor_id, null);

  v_prev := v_natija || jsonb_build_object('royxat_id', p_royxat_id);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'kompaniya_royxat_tasdiqla', v_prev);
  return v_prev;
end $$;
create or replace function public.t2_kompaniya_royxat_rad_et_v1(
  p_actor_id bigint, p_royxat_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_prev jsonb; v_ro public.t2_kompaniya_royxat%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;

  if not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok',false,'code','SUPERADMIN_REQUIRED');
  end if;

  select * into v_ro from public.t2_kompaniya_royxat where id = p_royxat_id for update;
  if not found then return jsonb_build_object('ok',false,'code','REQUEST_NOT_FOUND'); end if;
  if v_ro.holat <> 'kutilmoqda' then
    return jsonb_build_object('ok',false,'code','REQUEST_NOT_PENDING','holat',v_ro.holat);
  end if;

  if v_ro.manba = 'taklif' then return jsonb_build_object('ok',false,'code','TAKLIF_TEKSHIRUVI'); end if;
  update public.t2_kompaniya_royxat
     set holat = 'rad_etildi', sabab = nullif(btrim(coalesce(p_sabab,'')),''),
         decided_by = p_actor_id, decided_at = now()
   where id = p_royxat_id;

  -- Kompaniya yaratilmagani uchun umumiy audit jurnaliga yozilmaydi (yuqoridagi
  -- izohga qarang) — qaror `t2_kompaniya_royxat.decided_by/decided_at/sabab`da.

  v_prev := jsonb_build_object('ok',true,'royxat_id',p_royxat_id,'holat','rad_etildi');
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
    values (p_operation_id, p_actor_id, 'kompaniya_royxat_rad_et', v_prev);
  return v_prev;
end $$;

revoke all on function public.t2_tomon_kod_qabul_v1(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_royxat_royxat_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_royxat_tasdiqla_v1(bigint, bigint, uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_royxat_rad_et_v1(bigint, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_tomon_kod_qabul_v1(bigint, bigint, text) to service_role;
grant execute on function public.t2_kompaniya_royxat_royxat_v1(bigint) to service_role;
grant execute on function public.t2_kompaniya_royxat_tasdiqla_v1(bigint, bigint, uuid) to service_role;
grant execute on function public.t2_kompaniya_royxat_rad_et_v1(bigint, bigint, text, uuid) to service_role;

-- ═════════════ YANGI RPC lar ═════════════

-- Ichki: taklifni faollashtiradi va shartnoma tomonini ulaydi. Faqat ASL INN (tasdiqlangan kompaniya INN i) bo'yicha; boshqa tenantga tegmaydi.
create or replace function public._t2_kompaniya_taklif_ulash(p_aloqa_id bigint, p_qabul_kompaniya_id bigint, p_inn text, p_actor_id bigint)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_son integer := 0; v_n integer;
begin
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id for update;
  if not found then return 0; end if;
  update public.t2_tomon_aloqa
     set qabul_kompaniya_id = p_qabul_kompaniya_id, holat = 'faol', havola_holat = 'qabul', javob_actor_id = p_actor_id, javob_vaqti = now(),
         kod_xesh = null, kod_muddati = null, versiya = versiya + 1, yangilandi = now()
   where id = p_aloqa_id;
  if a.shartnoma_tomon_id is not null then
    update public.t2_shartnoma_tomon set tomon_kompaniya_id = p_qabul_kompaniya_id
     where id = a.shartnoma_tomon_id and kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null;
    get diagnostics v_n = row_count; v_son := v_son + v_n;
  end if;
  if p_inn is not null then
    update public.t2_shartnoma_tomon set tomon_kompaniya_id = p_qabul_kompaniya_id
     where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null and inn is not null and btrim(inn) = p_inn;
    get diagnostics v_n = row_count; v_son := v_son + v_n;
  end if;
  update public.t2_kontragent set tomon_kompaniya_id = p_qabul_kompaniya_id
   where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null
     and id in (select kontragent_id from public.t2_shartnoma_tomon where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id = p_qabul_kompaniya_id and kontragent_id is not null);
  return v_son;
end $$;

-- 1) Taklif yaratish: tomon qatoridan (p_shartnoma_tomon_id) yoki INN/nom bo'yicha. Ochiq token bazaga BORMAYDI (p_kod_xesh = SHA-256).
create or replace function public.t2_kompaniya_taklif_yarat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_tomon_id bigint, p_inn text, p_nom text,
  p_taklif_rol text, p_qabul_rol text, p_muddat_kun integer, p_kod_xesh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old public.t2_tomon_aloqa; v_st public.t2_shartnoma_tomon; v_inn text := nullif(btrim(coalesce(p_inn, '')), '');
  v_nom text := nullif(btrim(coalesce(p_nom, '')), ''); v_tr text := btrim(coalesce(p_taklif_rol, '')); v_qr text := btrim(coalesce(p_qabul_rol, ''));
  v_kun integer := least(greatest(coalesce(p_muddat_kun, 7), 1), 7); v_id bigint; v_son integer; v_oz_inn text;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_old from public.t2_tomon_aloqa where taklif_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'takror', true, 'kod_kerak', false); end if;
  if p_kod_xesh is null or p_kod_xesh !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'code', 'KOD_KERAK'); end if;
  if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_NOTOGRI', 'error', 'INN 9 raqamdan iborat bo''lishi kerak'); end if;
  if p_shartnoma_tomon_id is not null then
    select * into v_st from public.t2_shartnoma_tomon where id = p_shartnoma_tomon_id and kompaniya_id = p_kompaniya_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOMON_YOQ', 'error', 'Shartnoma tomoni topilmadi'); end if;
    if v_st.tomon_kompaniya_id is not null then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_ULANGAN', 'error', 'Bu tomon allaqachon platformadagi kompaniyaga ulangan'); end if;
    v_nom := coalesce(v_nom, nullif(btrim(v_st.nom), ''));
    v_inn := coalesce(v_inn, nullif(btrim(coalesce(v_st.inn, '')), ''));
    if v_qr = '' then v_qr := btrim(coalesce(v_st.rol, '')); end if;
    if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_NOTOGRI', 'error', 'Tomon qatoridagi INN noto''g''ri — INN ni kiriting'); end if;
  end if;
  if v_nom is null or length(v_nom) < 2 or length(v_nom) > 200 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK', 'error', 'Tomon nomi kerak (2–200 belgi)'); end if;
  if length(v_tr) < 2 or length(v_tr) > 40 or length(v_qr) < 2 or length(v_qr) > 40 then
    return jsonb_build_object('ok', false, 'code', 'ROL_KERAK', 'error', 'Ikkala tomonning roli kerak (2–40 belgi)');
  end if;
  select inn into v_oz_inn from public.t2_kompaniya where id = p_kompaniya_id;
  if v_inn is not null and v_inn = v_oz_inn then return jsonb_build_object('ok', false, 'code', 'OZI', 'error', 'Kompaniya o''zini taklif qila olmaydi'); end if;
  select count(*) into v_son from public.t2_tomon_hodisa
   where actor_id = p_actor_id and tur = 'taklif' and meta->>'havola' = 'true' and vaqt > now() - interval '1 hour';
  if v_son >= 10 then return jsonb_build_object('ok', false, 'code', 'KOP_TAKLIF', 'error', 'Juda ko''p taklif — keyinroq urinib ko''ring'); end if;
  select count(*) into v_son from public.t2_tomon_aloqa
   where taklif_kompaniya_id = p_kompaniya_id and holat = 'taklif' and havola_holat in ('ochiq', 'tekshiruvda');
  if v_son >= 100 then return jsonb_build_object('ok', false, 'code', 'KOP_TAKLIF', 'error', 'Kutilayotgan takliflar juda ko''p — keraksizlarini bekor qiling'); end if;
  begin
    insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, nom, qabul_nom, qabul_inn, kod_xesh, kod_muddati,
                                       holat, taklif_actor_id, operation_id, shartnoma_tomon_id, havola_holat)
    values (p_kompaniya_id, null, v_tr, v_qr, 'shartnoma', v_nom, v_nom, v_inn, p_kod_xesh, now() + make_interval(days => v_kun),
            'taklif', p_actor_id, p_operation_id, p_shartnoma_tomon_id, 'ochiq')
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'error', 'Bu tomon uchun ochiq taklif allaqachon bor — avval uni bekor qiling');
  end;
  perform public._t2_tomon_hodisa_yoz(v_id, null, p_kompaniya_id, p_actor_id, 'taklif', null,
    jsonb_build_object('havola', true, 'shartnoma_tomon_id', p_shartnoma_tomon_id, 'qabul_rol', v_qr));
  perform public.t2_audit_yoz(p_kompaniya_id, 'kompaniya_taklif_yarat', 'onboarding', null,
    format('aloqa=%s shartnoma_tomon=%s muddat=%s kun', v_id, coalesce(p_shartnoma_tomon_id::text, '-'), v_kun), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'taklif', 'kod_kerak', true, 'muddat_kun', v_kun);
end $$;

-- 2) Qabul qiluvchiga oldindan ko'rish (faqat token egasi). Noto'g'ri urinishlar soatiga 10 tadan oshmaydi.
create or replace function public.t2_kompaniya_taklif_korish_v1(p_actor_id bigint, p_kod_xesh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_xato integer; v_nom text;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and coalesce(holat, 'faol') = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select count(*) into v_xato from public.t2_tomon_hodisa where actor_id = p_actor_id and tur = 'kod_xato' and vaqt > now() - interval '1 hour';
  if v_xato >= 10 then return jsonb_build_object('ok', false, 'code', 'KOP_XATO', 'error', 'Juda ko''p noto''g''ri urinish — bir soatdan keyin qayta urining'); end if;
  select * into a from public.t2_tomon_aloqa
   where p_kod_xesh ~ '^[0-9a-f]{64}$' and kod_xesh = p_kod_xesh and havola_holat = 'ochiq' and holat = 'taklif' and qabul_kompaniya_id is null and kod_muddati > now();
  if not found then
    perform public._t2_tomon_hodisa_yoz(null, null, null, p_actor_id, 'kod_xato', null);
    return jsonb_build_object('ok', false, 'code', 'TAKLIF_RAD', 'error', 'Havola noto''g''ri, muddati tugagan yoki ishlatilgan');
  end if;
  select nom into v_nom from public.t2_kompaniya where id = a.taklif_kompaniya_id;
  return jsonb_build_object('ok', true, 'taklif', jsonb_build_object(
    'taklif_qiluvchi', v_nom, 'qabul_rol', a.qabul_rol, 'taklif_rol', a.taklif_rol, 'qabul_nom', a.qabul_nom, 'qabul_inn', a.qabul_inn,
    'muddat', a.kod_muddati, 'ozi_azo', exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.kompaniya_id = a.taklif_kompaniya_id and z.holat = 'faol')));
end $$;

-- 3) Qabul: yangi kompaniya (INN topilmasa) yoki mavjud kompaniyaga ulanish (faqat aniq INN + o'sha kompaniya boshqaruvchisi); aks holda — superadmin ko'rigi.
create or replace function public.t2_kompaniya_taklif_qabul_v1(
  p_actor_id bigint, p_kod_xesh text, p_rejim text, p_mavjud_kompaniya_id bigint, p_nom text, p_inn text, p_telefon text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare
  v_prev public.t2_onboarding_command_log%rowtype; a public.t2_tomon_aloqa; v_rejim text := coalesce(nullif(btrim(coalesce(p_rejim, '')), ''), 'yangi');
  v_inn text := nullif(btrim(coalesce(p_inn, '')), ''); v_nom text := nullif(btrim(coalesce(p_nom, '')), '');
  v_tel text := nullif(btrim(left(coalesce(p_telefon, ''), 40)), ''); v_xato integer; v_son integer; v_cand jsonb; v_kid bigint;
  v_k jsonb; v_res jsonb; v_ulandi integer; v_rid bigint; v_yangi boolean := false; v_mavjud public.t2_kompaniya; v_sabab text; v_oz_inn text; v_nom_oxshash integer := 0;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id is distinct from p_actor_id or v_prev.command <> 'kompaniya_taklif_qabul' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and coalesce(holat, 'faol') = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if v_rejim not in ('yangi', 'mavjud') then return jsonb_build_object('ok', false, 'code', 'REJIM_NOTOGRI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_taklif_qabul:' || p_actor_id, 0));
  select count(*) into v_xato from public.t2_tomon_hodisa where actor_id = p_actor_id and tur = 'kod_xato' and vaqt > now() - interval '1 hour';
  if v_xato >= 10 then return jsonb_build_object('ok', false, 'code', 'KOP_XATO', 'error', 'Juda ko''p noto''g''ri urinish — bir soatdan keyin qayta urining'); end if;
  select * into a from public.t2_tomon_aloqa
   where p_kod_xesh ~ '^[0-9a-f]{64}$' and kod_xesh = p_kod_xesh and havola_holat = 'ochiq' and holat = 'taklif' and qabul_kompaniya_id is null and kod_muddati > now() for update;
  if not found then
    perform public._t2_tomon_hodisa_yoz(null, null, null, p_actor_id, 'kod_xato', null);
    return jsonb_build_object('ok', false, 'code', 'TAKLIF_RAD', 'error', 'Havola noto''g''ri, muddati tugagan yoki ishlatilgan');
  end if;
  if exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.kompaniya_id = a.taklif_kompaniya_id and z.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'OZI_KOMPANIYA', 'error', 'Taklif qiluvchi kompaniya a''zosi bu taklifni qabul qila olmaydi');
  end if;
  if a.qabul_inn is not null and v_inn is not null and a.qabul_inn <> v_inn then
    return jsonb_build_object('ok', false, 'code', 'INN_MOS_EMAS', 'error', 'Kiritilgan INN taklifdagi INN ga mos emas');
  end if;
  v_inn := coalesce(v_inn, a.qabul_inn);
  if v_inn is null or v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_KERAK', 'error', 'INN (9 raqam) kerak'); end if;
  select inn into v_oz_inn from public.t2_kompaniya where id = a.taklif_kompaniya_id;
  if v_inn = v_oz_inn then return jsonb_build_object('ok', false, 'code', 'OZI_KOMPANIYA', 'error', 'Bu INN taklif qiluvchi kompaniyaniki'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_kompaniya_inn:' || v_inn, 0));

  if v_rejim = 'mavjud' then
    select * into v_mavjud from public.t2_kompaniya where id = p_mavjud_kompaniya_id;
    if not found or v_mavjud.id = a.taklif_kompaniya_id or v_mavjud.inn is distinct from v_inn then
      return jsonb_build_object('ok', false, 'code', 'INN_MOS_EMAS', 'error', 'Tanlangan kompaniya INN si taklifga mos emas');
    end if;
    if not exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.kompaniya_id = v_mavjud.id and z.holat = 'faol' and public._t2_tomon_rol_ok(z.rol, 'boshqarish')) then
      return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Bu kompaniyada boshqaruvchi emassiz');
    end if;
    v_kid := v_mavjud.id;
  else
    select count(*) into v_son from public.t2_kompaniya where inn = v_inn;
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.nom, 'inn', c.inn) order by c.id), '[]'::jsonb) into v_cand
      from (select id, nom, inn from public.t2_kompaniya where inn = v_inn order by id limit 5) c;
    if v_son = 1 then
      select id into v_kid from public.t2_kompaniya where inn = v_inn;
      if v_kid = a.taklif_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OZI_KOMPANIYA'); end if;
      if not exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.kompaniya_id = v_kid and z.holat = 'faol' and public._t2_tomon_rol_ok(z.rol, 'boshqarish')) then
        v_kid := null; v_sabab := 'inn_mavjud';
      end if;
    elsif v_son > 1 then
      v_kid := null; v_sabab := 'noaniq';
    else
      select count(*) into v_nom_oxshash from public.t2_kompaniya where lower(btrim(nom)) = lower(btrim(coalesce(v_nom, a.qabul_nom, '')));
      if (select count(*) from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'kompaniya_taklif_qabul'
             and natija->>'yangi' = 'true' and created_at > now() - interval '30 days') >= 3 then
        return jsonb_build_object('ok', false, 'code', 'KOP_KOMPANIYA', 'error', 'Taklif orqali 30 kunda 3 tadan ko''p kompaniya ochib bo''lmaydi');
      end if;
      v_nom := coalesce(v_nom, a.qabul_nom);
      v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, v_nom, v_inn, v_tel);
      if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
      v_kid := (v_k->>'kompaniya_id')::bigint; v_yangi := true;
      insert into public.t2_obuna (kompaniya_id, tarif_kod, boshlandi, tugaydi, kim) values (v_kid, 'free', current_date, (current_date + interval '1 month')::date, 'taklif');
      perform public.t2_audit_yoz(v_kid, 'kompaniya_taklif_qabul', 'onboarding', null,
        format('kompaniya=%s boss=azolik:%s taklif_aloqa=%s nom_oxshash=%s', v_kid, v_k->>'azolik_id', a.id, v_nom_oxshash), 'actor:' || p_actor_id, null);
    end if;
  end if;

  if v_kid is null then
    v_nom := coalesce(v_nom, a.qabul_nom);
    if v_nom is null or length(v_nom) < 2 then return jsonb_build_object('ok', false, 'code', 'COMPANY_NAME_REQUIRED'); end if;
    if exists (select 1 from public.t2_kompaniya_royxat r where r.actor_id = p_actor_id and r.holat = 'kutilmoqda' and r.manba = 'taklif') then
      return jsonb_build_object('ok', false, 'code', 'SOROV_KUTILMOQDA', 'error', 'Sizda ko''rib chiqilayotgan taklif so''rovi bor');
    end if;
    insert into public.t2_kompaniya_royxat (actor_id, nom, inn, telefon, operation_id, manba, aloqa_id, nishon_kompaniya_id, sabab_turi, kandidatlar)
    values (p_actor_id, v_nom, v_inn, v_tel, p_operation_id, 'taklif', a.id, case when v_sabab = 'inn_mavjud' then (v_cand->0->>'id')::bigint end, v_sabab, v_cand)
    returning id into v_rid;
    update public.t2_tomon_aloqa set havola_holat = 'tekshiruvda', versiya = versiya + 1, yangilandi = now() where id = a.id;
    perform public._t2_tomon_hodisa_yoz(a.id, null, a.taklif_kompaniya_id, p_actor_id, 'izoh', 'Taklif qabul qilishga urinildi — superadmin ko''rigi kutilmoqda',
      jsonb_build_object('havola', true, 'sabab_turi', v_sabab));
    perform public.t2_audit_yoz(a.taklif_kompaniya_id, 'kompaniya_taklif_tekshiruv', 'onboarding', null,
      format('aloqa=%s royxat=%s sabab=%s so''ragan=actor:%s', a.id, v_rid, v_sabab, p_actor_id), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'holat', 'tekshiruvda', 'royxat_id', v_rid, 'sabab_turi', v_sabab, 'yangi', false);
    insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_taklif_qabul', v_res);
    return v_res;
  end if;

  begin
    v_ulandi := public._t2_kompaniya_taklif_ulash(a.id, v_kid, v_inn, p_actor_id);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'error', 'Bu kompaniyalar o''rtasida shu aloqa allaqachon bor');
  end;
  perform public._t2_tomon_hodisa_yoz(a.id, null, v_kid, p_actor_id, 'qabul', 'Taklif havolasi orqali qabul qilindi', jsonb_build_object('havola', true, 'yangi', v_yangi));
  perform public.t2_audit_yoz(a.taklif_kompaniya_id, 'kompaniya_taklif_qabul', 'onboarding', null,
    format('aloqa=%s qabul_kompaniya=%s yangi=%s ulangan_tomon=%s', a.id, v_kid, v_yangi, v_ulandi), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'holat', 'faol', 'kompaniya_id', v_kid, 'aloqa_id', a.id, 'yangi', v_yangi, 'ulangan_tomon', v_ulandi, 'rol', case when v_yangi then 'boss' end);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_taklif_qabul', v_res);
  return v_res;
end $f$;

-- 4) Taklif qiluvchi: o'z kompaniyasi takliflari.
create or replace function public.t2_kompaniya_taklif_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]'::jsonb) into v from (
    select a.id, a.holat, a.havola_holat, a.qabul_nom, a.qabul_inn, a.qabul_rol, a.shartnoma_tomon_id, a.kod_muddati, a.taklif_vaqti,
           (a.holat = 'taklif' and a.havola_holat = 'ochiq' and a.kod_muddati <= now()) as muddati_otgan,
           a.qabul_kompaniya_id, k.nom as qabul_kompaniya_nom
      from public.t2_tomon_aloqa a left join public.t2_kompaniya k on k.id = a.qabul_kompaniya_id
     where a.taklif_kompaniya_id = p_kompaniya_id and a.havola_holat is not null
     order by a.id desc limit 100) x;
  return jsonb_build_object('ok', true, 'takliflar', v);
end $$;

-- 5) Bekor qilish.
create or replace function public.t2_kompaniya_taklif_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id and taklif_kompaniya_id = p_kompaniya_id and holat = 'taklif' and havola_holat in ('ochiq', 'tekshiruvda') for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Taklif topilmadi yoki allaqachon yopilgan'); end if;
  update public.t2_tomon_aloqa set holat = 'bekor', havola_holat = 'bekor', kod_xesh = null, kod_muddati = null, versiya = versiya + 1, yangilandi = now(),
         yopish_actor_id = p_actor_id, yopilgan_vaqti = now(), yopish_sababi = 'Taklif qiluvchi bekor qildi' where id = a.id;
  update public.t2_kompaniya_royxat set holat = 'rad_etildi', sabab = 'Taklif qiluvchi bekor qildi', decided_by = p_actor_id, decided_at = now()
   where aloqa_id = a.id and holat = 'kutilmoqda';
  perform public._t2_tomon_hodisa_yoz(a.id, null, p_kompaniya_id, p_actor_id, 'bekor', 'Taklif havolasi bekor qilindi', jsonb_build_object('havola', true));
  perform public.t2_audit_yoz(p_kompaniya_id, 'kompaniya_taklif_bekor', 'onboarding', null, format('aloqa=%s', a.id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', a.id, 'holat', 'bekor');
end $$;

-- 6) Platformaga ulanmagan shartnoma tomonlari (faqat o'z kompaniyasi).
create or replace function public.t2_kompaniya_taklif_tomonlar_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]'::jsonb) into v from (
    select t.id, t.rol, t.nom, t.inn, s.raqam as shartnoma_raqam, s.nom as shartnoma_nom,
           exists (select 1 from public.t2_tomon_aloqa a where a.shartnoma_tomon_id = t.id and a.holat = 'taklif' and a.havola_holat in ('ochiq', 'tekshiruvda')) as taklif_bor
      from public.t2_shartnoma_tomon t join public.t2_shartnoma s on s.id = t.shartnoma_id
     where t.kompaniya_id = p_kompaniya_id and t.tomon_kompaniya_id is null
     order by t.id desc limit 200) x;
  return jsonb_build_object('ok', true, 'tomonlar', v);
end $$;

-- 7) Superadmin ko'rigi navbati.
create or replace function public.t2_kompaniya_taklif_tekshiruv_royxat_v1(p_actor_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not coalesce(public.t2_platforma_superadmin(p_actor_id), false) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_REQUIRED'); end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]'::jsonb) into v from (
    select r.id, r.actor_id, u.login, r.nom, r.inn, r.telefon, r.sabab_turi, r.kandidatlar, r.nishon_kompaniya_id, r.aloqa_id, r.created_at,
           a.taklif_kompaniya_id, k.nom as taklif_qiluvchi
      from public.t2_kompaniya_royxat r
      join public.t2_foydalanuvchi u on u.id = r.actor_id
      left join public.t2_tomon_aloqa a on a.id = r.aloqa_id
      left join public.t2_kompaniya k on k.id = a.taklif_kompaniya_id
     where r.manba = 'taklif' and r.holat = 'kutilmoqda' order by r.id desc limit 200) x;
  return jsonb_build_object('ok', true, 'royxatlar', v);
end $$;

-- 8) Superadmin qarori: 'ulash' (faqat ANIQ INN li kompaniya), 'yangi', 'rad'.
create or replace function public.t2_kompaniya_taklif_tekshiruv_qaror_v1(
  p_actor_id bigint, p_royxat_id bigint, p_qaror text, p_kompaniya_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare
  v_prev jsonb; r public.t2_kompaniya_royxat; a public.t2_tomon_aloqa; v_k jsonb; v_kid bigint; v_ulandi integer := 0; v_res jsonb; v_yangi boolean := false;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev || '{"takror":true}'::jsonb; end if;
  if not coalesce(public.t2_platforma_superadmin(p_actor_id), false) then return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_REQUIRED'); end if;
  if p_qaror not in ('ulash', 'yangi', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  select * into r from public.t2_kompaniya_royxat where id = p_royxat_id and manba = 'taklif' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'REQUEST_NOT_FOUND'); end if;
  if r.holat <> 'kutilmoqda' then return jsonb_build_object('ok', false, 'code', 'REQUEST_NOT_PENDING', 'holat', r.holat); end if;
  select * into a from public.t2_tomon_aloqa where id = r.aloqa_id for update;
  if not found or a.holat <> 'taklif' or a.havola_holat <> 'tekshiruvda' then return jsonb_build_object('ok', false, 'code', 'TAKLIF_YOPILGAN'); end if;

  if p_qaror = 'rad' then
    update public.t2_kompaniya_royxat set holat = 'rad_etildi', sabab = nullif(btrim(coalesce(p_sabab, '')), ''), decided_by = p_actor_id, decided_at = now() where id = r.id;
    update public.t2_tomon_aloqa set holat = 'rad', havola_holat = 'bekor', kod_xesh = null, kod_muddati = null, javob_actor_id = p_actor_id, javob_vaqti = now(),
           javob_izoh = nullif(btrim(coalesce(p_sabab, '')), ''), versiya = versiya + 1, yangilandi = now() where id = a.id;
    perform public._t2_tomon_hodisa_yoz(a.id, null, a.taklif_kompaniya_id, p_actor_id, 'rad', 'Superadmin ko''rigi: rad etildi', jsonb_build_object('havola', true));
    perform public.t2_audit_yoz(a.taklif_kompaniya_id, 'kompaniya_taklif_rad', 'onboarding', null, format('aloqa=%s royxat=%s qaror=actor:%s', a.id, r.id, p_actor_id), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'royxat_id', r.id, 'holat', 'rad_etildi');
  else
    if p_qaror = 'ulash' then
      if p_kompaniya_id is null or not exists (select 1 from public.t2_kompaniya where id = p_kompaniya_id and inn = r.inn) or p_kompaniya_id = a.taklif_kompaniya_id then
        return jsonb_build_object('ok', false, 'code', 'INN_MOS_EMAS', 'error', 'Kompaniya INN si so''rovdagi INN ga teng bo''lishi kerak');
      end if;
      v_kid := p_kompaniya_id;
      update public.t2_azolik set rol = 'boss', holat = 'faol' where foydalanuvchi_id = r.actor_id and kompaniya_id = v_kid;
      if not found then insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (r.actor_id, v_kid, 'boss', 'faol'); end if;
    else
      if exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = r.actor_id and z.kompaniya_id = a.taklif_kompaniya_id and z.holat = 'faol') then
        return jsonb_build_object('ok', false, 'code', 'OZI_KOMPANIYA');
      end if;
      v_k := public._t2_kompaniya_yarat_asosiy(r.actor_id, r.nom, r.inn, r.telefon);
      if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
      v_kid := (v_k->>'kompaniya_id')::bigint; v_yangi := true;
      insert into public.t2_obuna (kompaniya_id, tarif_kod, boshlandi, tugaydi, kim) values (v_kid, 'free', current_date, (current_date + interval '1 month')::date, 'taklif');
    end if;
    begin
      v_ulandi := public._t2_kompaniya_taklif_ulash(a.id, v_kid, r.inn, r.actor_id);
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'code', 'ALLAQACHON');
    end;
    update public.t2_kompaniya_royxat set holat = 'tasdiqlandi', kompaniya_id = v_kid, sabab = nullif(btrim(coalesce(p_sabab, '')), ''), decided_by = p_actor_id, decided_at = now() where id = r.id;
    perform public._t2_tomon_hodisa_yoz(a.id, null, v_kid, r.actor_id, 'qabul', 'Superadmin ko''rigi: tasdiqlandi', jsonb_build_object('havola', true, 'yangi', v_yangi, 'qaror', p_qaror));
    perform public.t2_audit_yoz(v_kid, 'kompaniya_taklif_tasdiq', 'onboarding', null,
      format('aloqa=%s royxat=%s qaror=%s boss=actor:%s tasdiqlagan=actor:%s', a.id, r.id, p_qaror, r.actor_id, p_actor_id), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'royxat_id', r.id, 'holat', 'tasdiqlandi', 'kompaniya_id', v_kid, 'yangi', v_yangi, 'ulangan_tomon', v_ulandi);
  end if;
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'kompaniya_taklif_qaror', v_res);
  return v_res;
end $f$;

-- ═════════════ GRANTLAR (faqat service_role) ═════════════
revoke all on function public._t2_kompaniya_taklif_ulash(bigint, bigint, text, bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_yarat_v1(bigint, bigint, bigint, text, text, text, text, integer, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_korish_v1(bigint, text) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_qabul_v1(bigint, text, text, bigint, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_royxat_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_bekor_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_tomonlar_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_tekshiruv_royxat_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_taklif_tekshiruv_qaror_v1(bigint, bigint, text, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_kompaniya_taklif_yarat_v1(bigint, bigint, bigint, text, text, text, text, integer, text, uuid) to service_role;
grant execute on function public.t2_kompaniya_taklif_korish_v1(bigint, text) to service_role;
grant execute on function public.t2_kompaniya_taklif_qabul_v1(bigint, text, text, bigint, text, text, text, uuid) to service_role;
grant execute on function public.t2_kompaniya_taklif_royxat_v1(bigint, bigint) to service_role;
grant execute on function public.t2_kompaniya_taklif_bekor_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_kompaniya_taklif_tomonlar_v1(bigint, bigint) to service_role;
grant execute on function public.t2_kompaniya_taklif_tekshiruv_royxat_v1(bigint) to service_role;
grant execute on function public.t2_kompaniya_taklif_tekshiruv_qaror_v1(bigint, bigint, text, bigint, text, uuid) to service_role;
grant execute on function public._t2_kompaniya_taklif_ulash(bigint, bigint, text, bigint) to service_role;
notify pgrst, 'reload schema';
