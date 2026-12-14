-- T2-IMZO-ZANJIR-V1 (pre-launch audit: imzo zanjiri). QO'LLANMAYDI (egasi tasdiqlaydi). Prodga yozuv YO'Q — faqat sxema + RPC + trigger.
-- Acceptance: 20270212004910_t2_imzo_zanjir_v1.acceptance.sql; pglite: supabase/tests/imzo-zanjir-pglite.mjs; rollback: .rollback.sql.
--
-- 1) t2_shartnoma va t2_bitim: IMZO HOLATI + o'zgarmaslik.
--    Holatlar: qoralama -> imzolashda -> imzolangan, keyin MAVJUD faol / yopilgan / bekor (eskilari o'zgarmadi).
--    imzo_vaqti, imzoladi_actor, imzo_usul ('hisob' = tekshirilgan hisob; 'havola' = havola orqali, TASDIQLANMAGAN — PR #1017 bajardi_usul bilan bir xil
--    so'z; 'migratsiya' = shu migratsiyadan oldingi faol qatorlar). Imzo faqat t2_shartnoma_imzo_v1 / t2_bitim_imzo_v1 orqali (GUC t2.imzo_rpc).
--    Guard (t2_akt_lifecycle_projection_guard_v1 uslubida): imzolangan hujjatning PUL va SHARTLARI o'zgarmaydi; o'zgartirish faqat
--    qo'shimcha kelishuv (shartnoma: t2_shartnoma_ds, bitim: ota_bitim_id bilan bog'langan yangi bitim) orqali. Ma'lum qiymat o'zgarmaydi;
--    NULL (noma'lum) -> qiymat to'ldirish mumkin (NULL != 0). Pul arifmetikasi YO'Q: hech qaysi summa qayta hisoblanmaydi.
--    Backfill: hozirgi faol/yopilgan qatorlar «imzolangan deb hisoblanadi» (imzo_usul='migratsiya'); ular uchun guard BLOKLAMAYDI, balki
--    audit yozadi (joriy ish jarayonlari — qarzdorlik importi, to'lov parametrlari — buzilmasin). Qat'iylashtirish — alohida bir qatorli migratsiya.
--    Kompaniya 17 qatorlariga backfill TEGMAYDI. Prod tekshiruvi (faqat SELECT): 6 shartnoma + 5 bitim, hammasi faol, kompaniya 123.
-- 2) F-2 (t2_akt): tasdiqlash/bekor — tekshirilgan actor_id bilan _v1 RPC; eskilari yupqa o'ram (p_kim = 'actor:<id>', aks holda ACTOR_REQUIRED).
--    Maker-checker: yaratuvchi o'z F-2 sini tasdiqlamaydi, agar kompaniyada f2.approve li faol a'zo BITTAdan ko'p bo'lsa.
--    Bildirishnoma: akt tasdiqlandi / rad etildi / bekor qilindi -> yaratuvchiga va qarshi tomonga (outbox -> bildirishnoma). AOSR qaytarish va
--    sub-akt qarori ALLAQACHON t2_tomon_hodisa -> outbox trigger orqali xabar beradi (20261108000000) — takror qo'shilmadi.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '120s';

-- ───────────── 1. Ustunlar va cheklovlar ─────────────
alter table public.t2_shartnoma add column if not exists imzo_vaqti timestamptz;
alter table public.t2_shartnoma add column if not exists imzoladi_actor bigint;
alter table public.t2_shartnoma add column if not exists imzo_usul text;
alter table public.t2_bitim add column if not exists imzo_vaqti timestamptz;
alter table public.t2_bitim add column if not exists imzoladi_actor bigint;
alter table public.t2_bitim add column if not exists imzo_usul text;

alter table public.t2_shartnoma drop constraint if exists t2_shartnoma_holat_check;
alter table public.t2_shartnoma add constraint t2_shartnoma_holat_check
  check (holat in ('qoralama','imzolashda','imzolangan','faol','yopilgan','bekor'));
alter table public.t2_bitim drop constraint if exists t2_bitim_holat_check;
alter table public.t2_bitim add constraint t2_bitim_holat_check
  check (holat in ('qoralama','imzolashda','imzolangan','faol','yopilgan','bekor'));

alter table public.t2_shartnoma drop constraint if exists t2_shartnoma_imzo_chk;
alter table public.t2_shartnoma add constraint t2_shartnoma_imzo_chk check (
  (imzo_usul is null or imzo_usul in ('hisob','havola','migratsiya'))
  and (imzo_vaqti is null) = (imzo_usul is null)
  and (holat <> 'imzolangan' or imzo_vaqti is not null));
alter table public.t2_bitim drop constraint if exists t2_bitim_imzo_chk;
alter table public.t2_bitim add constraint t2_bitim_imzo_chk check (
  (imzo_usul is null or imzo_usul in ('hisob','havola','migratsiya'))
  and (imzo_vaqti is null) = (imzo_usul is null)
  and (holat <> 'imzolangan' or imzo_vaqti is not null));

comment on column public.t2_shartnoma.imzo_vaqti is 'Imzolangan vaqti. NULL = imzolanmagan. Faqat t2_shartnoma_imzo_v1 yozadi; keyin o''zgarmaydi.';
comment on column public.t2_shartnoma.imzo_usul is 'hisob = tekshirilgan hisob; havola = havola orqali, tasdiqlanmagan; migratsiya = eski faol qator.';
comment on column public.t2_bitim.imzo_usul is 'hisob = tekshirilgan hisob; havola = havola orqali, tasdiqlanmagan (mehmon); migratsiya = eski faol qator.';

-- ───────────── 2. Backfill: hozirgi faol/yopilgan = imzolangan deb hisoblanadi (kompaniya 17 — tegilmaydi) ─────────────
update public.t2_shartnoma set imzo_vaqti = coalesce(yaratildi, now()), imzo_usul = 'migratsiya'
 where holat in ('faol','yopilgan') and imzo_vaqti is null and kompaniya_id is distinct from 17;
update public.t2_bitim set imzo_vaqti = coalesce(yaratildi, now()), imzo_usul = 'migratsiya'
 where holat in ('faol','yopilgan') and imzo_vaqti is null and egasi_kompaniya_id is distinct from 17;

-- ───────────── 3. Guard trigger ─────────────
create or replace function public.t2_imzo_hujjat_guard_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rpc boolean := coalesce(current_setting('t2.imzo_rpc', true), '') = '1';
  v_old jsonb; v_new jsonb; v_k text; v_buz text[] := '{}';
  v_maydon text[];
  v_komp bigint;
begin
  if tg_op = 'INSERT' then
    if (new.imzo_vaqti is not null or new.imzoladi_actor is not null or new.imzo_usul is not null or new.holat = 'imzolangan') and not v_rpc then
      raise exception 'IMZO_FAQAT_RPC: imzo holatini faqat imzo RPC si yozadi' using errcode = '55000';
    end if;
    return new;
  end if;

  if old.imzo_vaqti is null then
    -- Imzolanmagan: imzo maydonlari faqat imzo RPC orqali o'rnatiladi.
    if (new.imzo_vaqti is not null or new.imzoladi_actor is not null or new.imzo_usul is not null) and not v_rpc then
      raise exception 'IMZO_FAQAT_RPC: imzo holatini faqat imzo RPC si yozadi' using errcode = '55000';
    end if;
    if new.holat = 'imzolangan' and not v_rpc then
      raise exception 'IMZO_FAQAT_RPC: «imzolangan» holatiga faqat imzo RPC si o''tkazadi' using errcode = '55000';
    end if;
    return new;
  end if;

  -- Imzolangan: imzo izi o'zgarmaydi, orqaga qaytmaydi.
  if new.imzo_vaqti is distinct from old.imzo_vaqti or new.imzoladi_actor is distinct from old.imzoladi_actor
     or new.imzo_usul is distinct from old.imzo_usul then
    raise exception 'IMZO_IZI_OZGARMAYDI: imzo vaqti/imzolagan/usul o''zgarmaydi' using errcode = '55000';
  end if;
  if new.holat in ('qoralama','imzolashda') then
    raise exception 'IMZO_ORQAGA_YOQ: imzolangan hujjat %''ga qaytmaydi', new.holat using errcode = '55000';
  end if;

  v_maydon := case tg_table_name
    when 't2_shartnoma' then array['kompaniya_id','raqam','taraf','sana','predmet','summa_bez_nds','nds','jami_nds_bilan','chel_stavka',
                                   'zakazchik_kompaniya_id','zakazchik_inn','retention_foiz','retention_baza','avans_zachet_foiz','kafolat_oy']
    else array['turi','egasi_kompaniya_id','ota_bitim_id','manba_jadval','manba_id','nom'] end;
  v_old := to_jsonb(old); v_new := to_jsonb(new);
  foreach v_k in array v_maydon loop
    if coalesce(jsonb_typeof(v_old -> v_k), 'null') <> 'null' and (v_new -> v_k) is distinct from (v_old -> v_k) then
      v_buz := v_buz || v_k;
    end if;
  end loop;
  if cardinality(v_buz) = 0 then return new; end if;

  if old.imzo_usul = 'migratsiya' then
    -- Joriy ish jarayonlari bloklanmaydi: eski faol qator o'zgarsa audit yoziladi (qat'iylashtirish — keyingi migratsiya).
    v_komp := case tg_table_name when 't2_shartnoma' then (v_old ->> 'kompaniya_id')::bigint else (v_old ->> 'egasi_kompaniya_id')::bigint end;
    if to_regprocedure('public.t2_audit_yoz(bigint,text,text,bigint,text,text,text)') is not null then
      perform public.t2_audit_yoz(v_komp, 'imzolangan_ozgardi', 'imzo', null,
        format('%s id=%s maydonlar=%s (imzo_usul=migratsiya: ruxsat berildi, audit)', tg_table_name, old.id, array_to_string(v_buz, ',')), 'trigger', null);
    end if;
    return new;
  end if;

  raise exception 'IMZOLANGAN_HUJJAT: % o''zgarmaydi — qo''shimcha kelishuv (DS) orqali o''zgartiring', array_to_string(v_buz, ', ') using errcode = '55000';
end $$;

drop trigger if exists t2_shartnoma_imzo_guard_trg on public.t2_shartnoma;
create trigger t2_shartnoma_imzo_guard_trg before insert or update on public.t2_shartnoma
  for each row execute function public.t2_imzo_hujjat_guard_v1();
drop trigger if exists t2_bitim_imzo_guard_trg on public.t2_bitim;
create trigger t2_bitim_imzo_guard_trg before insert or update on public.t2_bitim
  for each row execute function public.t2_imzo_hujjat_guard_v1();

-- ───────────── 4. Imzo RPC lari ─────────────
-- Shartnoma: yubor (qoralama->imzolashda) | qaytar (imzolashda->qoralama) | imzola (imzolashda->imzolangan) | faollashtir (imzolangan->faol).
create or replace function public.t2_shartnoma_imzo_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_amal text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_prev jsonb; v_sh public.t2_shartnoma%rowtype; v_res jsonb; v_yangi text;
begin
  if p_amal is null or p_amal not in ('yubor','qaytar','imzola','faollashtir') then return jsonb_build_object('ok', false, 'code', 'AMAL_INVALID'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('admin', 'superadmin', 'boss', 'director', 'pto', 'bugalter') then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  v_yangi := case when p_amal = 'yubor' and v_sh.holat = 'qoralama' then 'imzolashda'
                  when p_amal = 'qaytar' and v_sh.holat = 'imzolashda' then 'qoralama'
                  when p_amal = 'imzola' and v_sh.holat = 'imzolashda' then 'imzolangan'
                  when p_amal = 'faollashtir' and v_sh.holat = 'imzolangan' then 'faol' end;
  if v_yangi is null then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', v_sh.holat, 'amal', p_amal); end if;
  if v_yangi = 'imzolangan' then
    perform set_config('t2.imzo_rpc', '1', true);
    update public.t2_shartnoma set holat = v_yangi, imzo_vaqti = now(), imzoladi_actor = p_actor_id, imzo_usul = 'hisob', versiya = versiya + 1, yangilandi = now()
     where id = v_sh.id returning * into v_sh;
    perform set_config('t2.imzo_rpc', '', true);
  else
    update public.t2_shartnoma set holat = v_yangi, versiya = versiya + 1, yangilandi = now() where id = v_sh.id returning * into v_sh;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_imzo', 'shartnoma', null, format('shartnoma=%s amal=%s holat=%s', p_shartnoma_id, p_amal, v_yangi), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_sh.id, 'holat', v_sh.holat, 'versiya', v_sh.versiya, 'imzo_usul', v_sh.imzo_usul, 'imzo_vaqti', v_sh.imzo_vaqti);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_imzo_v1', v_res);
  return v_res;
end $$;

-- Bitim: xuddi shu holat mashinasi. p_usul = 'hisob' (tekshirilgan a'zo; actor majburiy) | 'havola' (mehmon, TASDIQLANMAGAN; faqat 'imzola'; actor yo'q).
create or replace function public.t2_bitim_imzo_v1(p_actor_id bigint, p_bitim_id bigint, p_amal text, p_usul text default 'hisob', p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim%rowtype; v_prev jsonb; v_yangi text; v_res jsonb; v_rol text; v_ok boolean := false; k bigint;
begin
  if p_amal is null or p_amal not in ('yubor','qaytar','imzola','faollashtir') then return jsonb_build_object('ok', false, 'code', 'AMAL_INVALID'); end if;
  if p_usul is null or p_usul not in ('hisob','havola') then return jsonb_build_object('ok', false, 'code', 'USUL_INVALID'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_usul = 'havola' and (p_amal <> 'imzola' or p_actor_id is not null) then return jsonb_build_object('ok', false, 'code', 'HAVOLA_FAQAT_IMZO'); end if;
  if p_usul = 'hisob' and p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'ACTOR_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  select * into b from public.t2_bitim where id = p_bitim_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BITIM_NOT_FOUND'); end if;
  if p_usul = 'hisob' then
    -- Bitim egasi yoki uning faol tomonlaridan birining yozuv rolli a'zosi.
    for k in select b.egasi_kompaniya_id union select t.kompaniya_id from public.t2_bitim_tomon t where t.bitim_id = b.id and t.kompaniya_id is not null loop
      begin
        v_rol := public.t2_actor_kompaniya_azo_tekshir(k, p_actor_id);
        if v_rol in ('admin', 'superadmin', 'boss', 'director', 'pto', 'bugalter') then v_ok := true; exit; end if;
      exception when others then null;
      end;
    end loop;
    if not v_ok then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  end if;
  v_yangi := case when p_amal = 'yubor' and b.holat = 'qoralama' then 'imzolashda'
                  when p_amal = 'qaytar' and b.holat = 'imzolashda' then 'qoralama'
                  when p_amal = 'imzola' and b.holat = 'imzolashda' then 'imzolangan'
                  when p_amal = 'faollashtir' and b.holat = 'imzolangan' then 'faol' end;
  if v_yangi is null then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', b.holat, 'amal', p_amal); end if;
  if v_yangi = 'imzolangan' then
    perform set_config('t2.imzo_rpc', '1', true);
    update public.t2_bitim set holat = v_yangi, imzo_vaqti = now(), imzoladi_actor = p_actor_id, imzo_usul = p_usul where id = b.id returning * into b;
    perform set_config('t2.imzo_rpc', '', true);
  else
    update public.t2_bitim set holat = v_yangi where id = b.id returning * into b;
  end if;
  v_res := jsonb_build_object('ok', true, 'id', b.id, 'holat', b.holat, 'imzo_usul', b.imzo_usul, 'imzo_vaqti', b.imzo_vaqti,
                              'tasdiqlangan', b.imzo_usul is distinct from 'havola');
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, coalesce(p_actor_id, 0), 'bitim_imzo_v1', v_res);  -- havola (mehmon): actor yo'q -> 0 (jurnal ustuni NOT NULL)
  return v_res;
end $$;

-- ───────────── 5. F-2: maker, tasdiqlovchilar soni, _v1 tasdiqlash / bekor ─────────────
create or replace function public._t2_akt_yaratuvchi_v1(p_akt_id bigint) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select h.actor_id from public.t2_akt_holat_tarix h where h.akt_id = p_akt_id and h.to_status in ('draft','submitted') order by h.id limit 1),
    (select substring(a.kim from '^actor:([0-9]+)$')::bigint from public.t2_akt a where a.id = p_akt_id))
$$;

create or replace function public._t2_f2_tasdiqlovchilar_soni_v1(p_kompaniya_id bigint) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select count(distinct a.foydalanuvchi_id)::integer from public.t2_azolik a
   where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol'
     and public.t2_permission_allowed_v2(p_kompaniya_id, a.foydalanuvchi_id, 'f2.approve')
$$;

-- Eski funksiyalarning ASL tanasi (prod, 2026-12-14) — yadro sifatida saqlanadi; hech qanday mantiq o'zgarmagan.
create or replace function public._t2_akt_tasdiqlash_yadro_v1(p_akt_id bigint, p_kutilgan_versiya integer, p_kim text, p_operation_id uuid)
returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare
  v_akt t2_akt%rowtype; v_buzilish jsonb; v_narxsiz int;
begin
  select * into v_akt from t2_akt where id = p_akt_id for update;
  if not found then
    return jsonb_build_object('ok',false,'sabab','yoq','xabar','Hujjat topilmadi: '||p_akt_id);
  end if;
  if v_akt.holat = 'tasdiqlangan' then
    return jsonb_build_object('ok',true,'takror',true,'akt_id',p_akt_id,
      'holat','tasdiqlangan','izoh','Hujjat allaqachon tasdiqlangan.');
  end if;
  if v_akt.holat = 'bekor' then
    return jsonb_build_object('ok',false,'sabab','bekor',
      'xabar','Bekor qilingan hujjatni tasdiqlab bo''lmaydi.');
  end if;
  if p_kutilgan_versiya is not null and v_akt.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok',false,'sabab','ziddiyat',
      'xabar','Hujjat oradan o''zgargan. Yangilang va qayta urinib ko''ring.',
      'sizning_versiya',p_kutilgan_versiya,'bazadagi_versiya',v_akt.versiya);
  end if;
  select jsonb_agg(jsonb_build_object(
           'qator_id',t.qator_id,'nom',t.nom,'jami',t.bor,'chegara',t.chegara))
    into v_buzilish
  from (
    select aq.qator_id, h.nom,
           case when v_akt.tur='fakt' then h.fakt_hajm else h.f2_hajm end bor,
           case when v_akt.tur='fakt' then h.smeta_hajm else h.fakt_hajm end chegara
    from t2_akt_qator aq join t2_qator_holat h on h.id = aq.qator_id and h.obyekt_id = v_akt.obyekt_id
    where aq.akt_id = p_akt_id
  ) t
  where t.chegara is not null
    and (abs(t.bor) > abs(t.chegara)+0.000001 or t.bor*t.chegara < 0);
  if v_buzilish is not null then
    return jsonb_build_object('ok',false,'sabab','invariant',
      'xabar','Qoralama yaratilgandan keyin qoldiq o''zgargan — endi chegaradan oshadi.',
      'buzilish',v_buzilish,
      'maslahat','Hajmlarni kamaytiring yoki hujjatni bekor qiling.');
  end if;
  select count(*) filter (where summa is null) into v_narxsiz
  from t2_akt_qator where akt_id = p_akt_id;
  update t2_akt
     set holat='tasdiqlangan',
         kim = coalesce(p_kim, kim),
         operation_id = coalesce(operation_id, p_operation_id)
   where id = p_akt_id;
  return jsonb_build_object('ok',true,'takror',false,'akt_id',p_akt_id,
    'holat','tasdiqlangan','jami',v_akt.hujjat_jami,'narxsiz',v_narxsiz,
    'toliq',(v_narxsiz=0),
    'izoh', case when v_narxsiz>0
                 then v_narxsiz||' qatorda narx yo''q — JAMI TO''LIQ EMAS, lekin hujjat tasdiqlandi.'
                 else 'Tasdiqlandi.' end);
end $function$;

create or replace function public._t2_akt_bekor_yadro_v1(p_akt_id bigint, p_sabab text, p_kutilgan_versiya integer, p_kim text)
returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare v_akt t2_akt%rowtype;
begin
  select * into v_akt from t2_akt where id = p_akt_id for update;
  if not found then
    return jsonb_build_object('ok',false,'sabab','yoq','xabar','Hujjat topilmadi: '||p_akt_id);
  end if;
  if v_akt.holat = 'bekor' then
    return jsonb_build_object('ok',true,'takror',true,'akt_id',p_akt_id,
      'holat','bekor','izoh','Hujjat allaqachon bekor qilingan.');
  end if;
  if p_kutilgan_versiya is not null and v_akt.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok',false,'sabab','ziddiyat',
      'xabar','Hujjat oradan o''zgargan. Yangilang va qayta urinib ko''ring.',
      'sizning_versiya',p_kutilgan_versiya,'bazadagi_versiya',v_akt.versiya);
  end if;
  update t2_akt
     set holat='bekor',
         izoh = trim(both ' | ' from coalesce(izoh,'') || ' | BEKOR: ' ||
                     coalesce(nullif(btrim(p_sabab),''),'sabab ko''rsatilmagan')),
         kim = coalesce(p_kim, kim)
   where id = p_akt_id;
  return jsonb_build_object('ok',true,'takror',false,'akt_id',p_akt_id,
    'holat','bekor','izoh','Bekor qilindi. Hujjat saqlanib qoladi, lekin hisobga kirmaydi.');
end $function$;

-- Tekshirilgan actor bilan tasdiqlash: a'zolik + f2.approve (ruxsat matritsasi) + maker-checker.
create or replace function public.t2_akt_tasdiqlash_v1(p_akt_id bigint, p_actor_id bigint, p_kutilgan_versiya integer default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_akt public.t2_akt%rowtype; v_maker bigint; v_res jsonb;
begin
  if p_actor_id is null then return jsonb_build_object('ok', false, 'sabab', 'actor', 'code', 'ACTOR_REQUIRED', 'xabar', 'Tasdiqlovchi aniqlanmadi'); end if;
  select * into v_akt from public.t2_akt where id = p_akt_id;
  if not found then return jsonb_build_object('ok', false, 'sabab', 'yoq', 'xabar', 'Hujjat topilmadi: ' || p_akt_id); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_akt.kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(v_akt.kompaniya_id, p_actor_id, 'f2.approve');
  if v_akt.holat is distinct from 'tasdiqlangan' then
    v_maker := public._t2_akt_yaratuvchi_v1(p_akt_id);
    if v_maker is not null and v_maker = p_actor_id and public._t2_f2_tasdiqlovchilar_soni_v1(v_akt.kompaniya_id) > 1 then
      return jsonb_build_object('ok', false, 'sabab', 'maker_checker', 'code', 'MAKER_CHECKER',
        'xabar', 'O''z F-2 hujjatingizni o''zingiz tasdiqlay olmaysiz — boshqa tasdiqlovchi kerak.');
    end if;
  end if;
  perform set_config('t2.akt.bildirish_actor', p_actor_id::text, true);
  v_res := public._t2_akt_tasdiqlash_yadro_v1(p_akt_id, p_kutilgan_versiya, 'actor:' || p_actor_id, p_operation_id);
  perform set_config('t2.akt.bildirish_actor', '', true);
  return v_res;
end $$;

create or replace function public.t2_akt_bekor_v1(p_akt_id bigint, p_actor_id bigint, p_sabab text default null, p_kutilgan_versiya integer default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_akt public.t2_akt%rowtype; v_res jsonb; v_prev jsonb;
begin
  if p_actor_id is null then return jsonb_build_object('ok', false, 'sabab', 'actor', 'code', 'ACTOR_REQUIRED', 'xabar', 'Bekor qiluvchi aniqlanmadi'); end if;
  -- Idempotentlik: operation_id berilsa takror = avvalgi natija (jurnal); bermasa ham yadro 'allaqachon bekor' ni takror deb qaytaradi.
  if p_operation_id is not null then
    select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then return v_prev; end if;
  end if;
  select * into v_akt from public.t2_akt where id = p_akt_id;
  if not found then return jsonb_build_object('ok', false, 'sabab', 'yoq', 'xabar', 'Hujjat topilmadi: ' || p_akt_id); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_akt.kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(v_akt.kompaniya_id, p_actor_id, 'f2.cancel');
  perform set_config('t2.akt.bildirish_actor', p_actor_id::text, true);
  v_res := public._t2_akt_bekor_yadro_v1(p_akt_id, p_sabab, p_kutilgan_versiya, 'actor:' || p_actor_id);
  perform set_config('t2.akt.bildirish_actor', '', true);
  if p_operation_id is not null and coalesce((v_res ->> 'ok')::boolean, false) then
    insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 't2_akt_bekor_v1', v_res) on conflict do nothing;
  end if;
  return v_res;
end $$;

-- Eski imzolar — yupqa o'ram (p_kim = 'actor:<id>' bo'lsa _v1 ga; aks holda tekshirilmagan chaqiruv RAD).
create or replace function public.t2_akt_tasdiqlash(p_akt_id bigint, p_kutilgan_versiya integer default null, p_kim text default null, p_operation_id uuid default null)
returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $$
declare v_actor bigint := substring(p_kim from '^actor:([0-9]+)$')::bigint;
begin
  if v_actor is null then
    return jsonb_build_object('ok', false, 'sabab', 'actor', 'code', 'ACTOR_REQUIRED', 'xabar', 'Tasdiqlash uchun tekshirilgan actor kerak (p_kim = actor:<id>); t2_akt_tasdiqlash_v1 dan foydalaning');
  end if;
  return public.t2_akt_tasdiqlash_v1(p_akt_id, v_actor, p_kutilgan_versiya, p_operation_id);
end $$;

create or replace function public.t2_akt_bekor(p_akt_id bigint, p_sabab text default null, p_kutilgan_versiya integer default null, p_kim text default null)
returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $$
declare v_actor bigint := substring(p_kim from '^actor:([0-9]+)$')::bigint;
begin
  if v_actor is null then
    return jsonb_build_object('ok', false, 'sabab', 'actor', 'code', 'ACTOR_REQUIRED', 'xabar', 'Bekor qilish uchun tekshirilgan actor kerak (p_kim = actor:<id>); t2_akt_bekor_v1 dan foydalaning');
  end if;
  return public.t2_akt_bekor_v1(p_akt_id, v_actor, p_sabab, p_kutilgan_versiya);
end $$;

-- ───────────── 6. F-2 bildirishnomasi: tasdiqlandi / rad etildi / bekor qilindi (barcha yo'llar uchun bitta AFTER trigger) ─────────────
create or replace function public._t2_akt_bildirish_trg_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_mavzu text; v_actor bigint; v_maker bigint; v_qarshi bigint; v_op uuid;
begin
  if new.tur is distinct from 'f2' then return new; end if;
  if new.lifecycle_status is distinct from old.lifecycle_status then
    v_mavzu := case new.lifecycle_status when 'approved' then 'akt.tasdiqlandi' when 'rejected' then 'akt.rad_etildi' when 'cancelled' then 'akt.bekor_qilindi' end;
  end if;
  if v_mavzu is null and new.holat is distinct from old.holat then
    v_mavzu := case new.holat when 'tasdiqlangan' then 'akt.tasdiqlandi' when 'bekor' then 'akt.bekor_qilindi' end;
  end if;
  if v_mavzu is null then return new; end if;
  begin
    v_actor := coalesce(nullif(current_setting('t2.akt.actor_id', true), '')::bigint, nullif(current_setting('t2.akt.bildirish_actor', true), '')::bigint);
    v_maker := public._t2_akt_yaratuvchi_v1(new.id);
    select s.zakazchik_kompaniya_id into v_qarshi from public.t2_shartnoma s
     where s.id = coalesce(new.shartnoma_id, (select g.shartnoma_id from public.t2_shartnoma_bog g where g.obyekt_id = new.obyekt_id and g.holat = 'faol' order by g.id limit 1));
    v_op := md5(new.id::text || ':' || v_mavzu || ':' || txid_current()::text)::uuid;
    perform public.t2_outbox_yoz(new.kompaniya_id, v_mavzu, 't2_akt', new.id,
      jsonb_strip_nulls(jsonb_build_object('akt_id', new.id, 'raqam', new.raqam, 'obyekt_id', new.obyekt_id, 'tur', new.tur,
        'sabab', case when v_mavzu <> 'akt.tasdiqlandi' then left(new.lifecycle_reason, 500) end)),
      v_actor, v_op, new.obyekt_id, null,
      case when v_qarshi is not null and v_qarshi <> new.kompaniya_id then array[v_qarshi] else '{}'::bigint[] end,
      case when v_maker is null then '{}'::bigint[] else array[v_maker] end);
  exception when others then
    raise warning 'T2_AKT_BILDIRISH: akt % bildirishnomasi yozilmadi: %', new.id, sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists t2_akt_bildirish_trg on public.t2_akt;
create trigger t2_akt_bildirish_trg after update of holat, lifecycle_status on public.t2_akt
  for each row execute function public._t2_akt_bildirish_trg_v1();

-- ───────────── 7. Ruxsatlar ─────────────
revoke all on function public.t2_imzo_hujjat_guard_v1() from public, anon, authenticated;
revoke all on function public.t2_shartnoma_imzo_v1(bigint, bigint, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.t2_bitim_imzo_v1(bigint, bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public._t2_akt_yaratuvchi_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_f2_tasdiqlovchilar_soni_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_akt_tasdiqlash_yadro_v1(bigint, integer, text, uuid) from public, anon, authenticated;
revoke all on function public._t2_akt_bekor_yadro_v1(bigint, text, integer, text) from public, anon, authenticated;
revoke all on function public.t2_akt_tasdiqlash_v1(bigint, bigint, integer, uuid) from public, anon, authenticated;
revoke all on function public.t2_akt_bekor_v1(bigint, bigint, text, integer, uuid) from public, anon, authenticated;
revoke all on function public._t2_akt_bildirish_trg_v1() from public, anon, authenticated;
grant execute on function public.t2_shartnoma_imzo_v1(bigint, bigint, bigint, text, uuid) to service_role;
grant execute on function public.t2_bitim_imzo_v1(bigint, bigint, text, text, uuid) to service_role;
grant execute on function public.t2_akt_tasdiqlash_v1(bigint, bigint, integer, uuid) to service_role;
grant execute on function public.t2_akt_bekor_v1(bigint, bigint, text, integer, uuid) to service_role;

comment on function public.t2_shartnoma_imzo_v1(bigint, bigint, bigint, text, uuid) is 'versiya: texnik - smeta qatorlari o''qilmaydi. Shartnoma imzo holat mashinasi.';
comment on function public.t2_bitim_imzo_v1(bigint, bigint, text, text, uuid) is 'versiya: texnik - smeta qatorlari o''qilmaydi. Bitim imzo holat mashinasi; havola = tasdiqlanmagan.';
comment on function public.t2_akt_tasdiqlash_v1(bigint, bigint, integer, uuid) is 'versiya: tarix - akt qatorlari id bo''yicha. Tekshirilgan actor + f2.approve + maker-checker.';
comment on function public.t2_akt_bekor_v1(bigint, bigint, text, integer, uuid) is 'versiya: tarix - akt qatorlari id bo''yicha. Tekshirilgan actor + f2.cancel.';

commit;
