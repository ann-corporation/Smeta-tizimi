-- T2-SOTUV-OCHIQ-V1: Uy sotish ochiq sahifasi (xaridor ko'radi) + so'rov (lid) qabuli. QO'LLANMAYDI (egasi tasdiqlaydi).
-- Hujjat: docs/architecture/EKOTIZIM_QAMROV_2026-12.md В§3.13 (xaridor havolasi), 04_FABLE_ARXITEKTURA (uy sotish = ochiq kanal, bitim 2-to'lqin).
--
-- NIMA QO'SHILADI (mavjud t2_sotuv_* jadvallari QAYTA QURILMAYDI; pul/grafik/to'lov mantig'iga TEGILMAYDI):
--   1. t2_sotuv_loyiha ga ochiq sahifa maydonlari: ochiq_slug (URL), ochiq_yoqilgan, aloqa (tel/telegram), ochiq_versiya (snapshot muhri).
--   2. ochiq_versiya STATEMENT-darajali triggerlar bilan o'sadi: t2_sotuv_birlik va t2_sotuv_planirovka o'zgarsa, shu loyihaning muhri +1
--      (faqat ochiq_yoqilgan loyihalar; boshqa loyihalarga yozuv yo'q). Snapshot R2 da muhr bilan saqlanadi; ochiq o'qish bazaga KIRMAYDI.
--   3. t2_sotuv_ochiq_snapshot_v1(slug): ommaviy JSON (mijoz, bitim, shartnoma, to'lov, ism, telefon YO'Q; faqat bo'sh/bron/sotilgan birliklar,
--      narx m2 va jami, planirovka). t2_sotuv_ochiq_muhr_v1(slug): bitta indeksli qator.
--   4. t2_sotuv_ochiq_lid_v1(slug, yuk, operation_id): xaridor so'rovi -> mijoz (telefon bo'yicha) + bitim bosqich 'lid' (manba sayt|telegram).
--      Takror so'rov (24 soat, shu mijoz+loyiha) yangi bitim ochmaydi. Chegara: telefon 5/sutka, loyiha 300/soat. Outbox 'sotuv.lid' -> bildirishnoma.
--   5. t2_sotuv_ochiq_sozla_v1: sotuvchi sahifani yoqadi/o'chiradi (sales.price). Sotuvga chiqarish qoidasi (reyestr raqam, PP-4732) saqlanadi.
-- Faqat service_role (shlyuz /api/uy-ochiq, /api/uy-ochiq-lid). anon/authenticated yopiq. Jadval hajmi: loyihaga ~10 ustun; yangi jadval YO'Q.
set local statement_timeout = '120s';

-- в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ 1. Maydonlar в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
alter table public.t2_sotuv_loyiha
  add column if not exists ochiq_slug text,
  add column if not exists ochiq_yoqilgan boolean not null default false,
  add column if not exists ochiq_nom text,
  add column if not exists ochiq_tel text,
  add column if not exists ochiq_telegram text,
  add column if not exists ochiq_versiya bigint not null default 1;

do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_sotuv_loyiha_ochiq_chk') then
    alter table public.t2_sotuv_loyiha add constraint t2_sotuv_loyiha_ochiq_chk check (
      (ochiq_slug is null or ochiq_slug ~ '^[a-z0-9][a-z0-9-]{2,48}$')
      and (not ochiq_yoqilgan or (sotuvda and ochiq_slug is not null))
      and (ochiq_telegram is null or ochiq_telegram ~ '^[A-Za-z0-9_]{4,32}$')
      and (ochiq_tel is null or ochiq_tel ~ '^[0-9+() -]{7,20}$')
      and (ochiq_nom is null or length(btrim(ochiq_nom)) between 2 and 120));
  end if;
end $c$;
create unique index if not exists t2_sotuv_loyiha_ochiq_slug_uq on public.t2_sotuv_loyiha (ochiq_slug) where ochiq_slug is not null;

-- в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ 2. Muhr (snapshot versiyasi) в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
create or replace function public._t2_sotuv_ochiq_bump_v1(p_obyekt_idlar bigint[], p_loyiha_idlar bigint[] default '{}')
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.t2_sotuv_loyiha l set ochiq_versiya = l.ochiq_versiya + 1
   where l.ochiq_yoqilgan
     and (l.loyiha_id = any (coalesce(p_loyiha_idlar, '{}'))
          or l.loyiha_id in (select o.loyiha_id from public.t2_obyekt o where o.id = any (coalesce(p_obyekt_idlar, '{}'))));
$$;

create or replace function public._t2_sotuv_ochiq_birlik_ins_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform public._t2_sotuv_ochiq_bump_v1(array(select distinct n.obyekt_id from new_t n));
  return null;
end $$;
create or replace function public._t2_sotuv_ochiq_birlik_upd_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  -- faqat haqiqatan o'zgargan qatorlar (versiya/yangilandi hisobga olinmaydi)
  perform public._t2_sotuv_ochiq_bump_v1(array(
    select distinct n.obyekt_id from new_t n join old_t o on o.id = n.id
     where (to_jsonb(n) - 'versiya' - 'yangilandi') is distinct from (to_jsonb(o) - 'versiya' - 'yangilandi')));
  return null;
end $$;
create or replace function public._t2_sotuv_ochiq_birlik_del_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform public._t2_sotuv_ochiq_bump_v1(array(select distinct o.obyekt_id from old_t o));
  return null;
end $$;

drop trigger if exists t2_sotuv_ochiq_birlik_ins on public.t2_sotuv_birlik;
create trigger t2_sotuv_ochiq_birlik_ins after insert on public.t2_sotuv_birlik
  referencing new table as new_t for each statement execute function public._t2_sotuv_ochiq_birlik_ins_v1();
drop trigger if exists t2_sotuv_ochiq_birlik_upd on public.t2_sotuv_birlik;
create trigger t2_sotuv_ochiq_birlik_upd after update on public.t2_sotuv_birlik
  referencing old table as old_t new table as new_t for each statement execute function public._t2_sotuv_ochiq_birlik_upd_v1();
drop trigger if exists t2_sotuv_ochiq_birlik_del on public.t2_sotuv_birlik;
create trigger t2_sotuv_ochiq_birlik_del after delete on public.t2_sotuv_birlik
  referencing old table as old_t for each statement execute function public._t2_sotuv_ochiq_birlik_del_v1();

create or replace function public._t2_sotuv_ochiq_plan_ins_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform public._t2_sotuv_ochiq_bump_v1('{}', array(select distinct n.loyiha_id from new_t n where n.loyiha_id is not null));
  return null;
end $$;
create or replace function public._t2_sotuv_ochiq_plan_upd_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform public._t2_sotuv_ochiq_bump_v1('{}', array(select distinct n.loyiha_id from new_t n join old_t o on o.id = n.id
     where n.loyiha_id is not null and (to_jsonb(n) - 'versiya') is distinct from (to_jsonb(o) - 'versiya')));
  return null;
end $$;
create or replace function public._t2_sotuv_ochiq_plan_del_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform public._t2_sotuv_ochiq_bump_v1('{}', array(select distinct o.loyiha_id from old_t o where o.loyiha_id is not null));
  return null;
end $$;
drop trigger if exists t2_sotuv_ochiq_plan_ins on public.t2_sotuv_planirovka;
create trigger t2_sotuv_ochiq_plan_ins after insert on public.t2_sotuv_planirovka
  referencing new table as new_t for each statement execute function public._t2_sotuv_ochiq_plan_ins_v1();
drop trigger if exists t2_sotuv_ochiq_plan_upd on public.t2_sotuv_planirovka;
create trigger t2_sotuv_ochiq_plan_upd after update on public.t2_sotuv_planirovka
  referencing old table as old_t new table as new_t for each statement execute function public._t2_sotuv_ochiq_plan_upd_v1();
drop trigger if exists t2_sotuv_ochiq_plan_del on public.t2_sotuv_planirovka;
create trigger t2_sotuv_ochiq_plan_del after delete on public.t2_sotuv_planirovka
  referencing old table as old_t for each statement execute function public._t2_sotuv_ochiq_plan_del_v1();

-- Loyihaning o'z ommaviy maydonlari o'zgarsa ham muhr o'sadi (ochiq_versiya ning o'zi hisobga olinmaydi).
create or replace function public._t2_sotuv_ochiq_loyiha_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if (to_jsonb(new) - 'ochiq_versiya' - 'versiya' - 'yangilandi' - 'eskrou_bank' - 'eskrou_hisob')
     is distinct from (to_jsonb(old) - 'ochiq_versiya' - 'versiya' - 'yangilandi' - 'eskrou_bank' - 'eskrou_hisob')
     and (new.ochiq_yoqilgan or old.ochiq_yoqilgan) then
    new.ochiq_versiya := old.ochiq_versiya + 1;
  end if;
  return new;
end $$;
drop trigger if exists t2_sotuv_ochiq_loyiha_bu on public.t2_sotuv_loyiha;
create trigger t2_sotuv_ochiq_loyiha_bu before update on public.t2_sotuv_loyiha
  for each row execute function public._t2_sotuv_ochiq_loyiha_v1();

-- в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ 3. Ommaviy snapshot (R2 uchun tana) в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
-- Kalitlar qisqa (hajm): i id, b bino(obyekt_id), p podyezd, q qavat, r raqam, t tur, x xona, m maydon, my yashash, mo oshxona, mb balkon,
-- n narx m2, j narx jami, v valyuta, h holat (b bo'sh | r bron | s sotilgan), e bron tugashi (epoch, faqat h=r), pl planirovka, pd pardoz, yo yon.
-- Sotilgan birlikda narx YO'Q. Narxsiz birlik: n/j null (NULL != 0).
create or replace function public.t2_sotuv_ochiq_snapshot_v1(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare l record; v jsonb;
begin
  select sl.*, ly.nom as loyiha_nom, ly.hudud as loyiha_hudud into l
    from public.t2_sotuv_loyiha sl join public.t2_loyiha ly on ly.id = sl.loyiha_id
   where sl.ochiq_slug = lower(btrim(coalesce(p_slug, ''))) and sl.ochiq_yoqilgan and sl.sotuvda;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;

  with u as (
    select s.*, o.nom as bino_nom, o.manzil as bino_manzil,
           case when s.holat = 'bron' and not exists (select 1 from public.t2_sotuv_bron br where br.birlik_id = s.id and br.holat = 'faol' and br.tugaydi > now())
                then 'bosh' else s.holat end as h,
           (select br.tugaydi from public.t2_sotuv_bron br where br.birlik_id = s.id and br.holat = 'faol' and br.tugaydi > now() limit 1) as bron_tugaydi
      from public.t2_sotuv_birlik s
      join public.t2_obyekt o on o.id = s.obyekt_id and o.loyiha_id = l.loyiha_id
     where s.kompaniya_id = l.kompaniya_id and s.holat in ('bosh', 'bron', 'sotilgan')
  )
  select jsonb_build_object(
    'ok', true, 'muhr', l.ochiq_versiya, 'yaratildi', now(),
    'loyiha', jsonb_build_object('slug', l.ochiq_slug, 'nom', l.loyiha_nom, 'hudud', l.loyiha_hudud, 'sotuvchi', l.ochiq_nom,
      'tel', l.ochiq_tel, 'telegram', l.ochiq_telegram, 'tavsif', l.tavsif, 'topshirish_sana', l.topshirish_sana,
      'reyestr_raqam', l.reyestr_raqam, 'reyestr_sana', l.reyestr_sana, 'bron_soat', l.bron_soat),
    'binolar', coalesce((select jsonb_agg(jsonb_build_object('id', b.obyekt_id, 'nom', b.bino_nom, 'manzil', b.bino_manzil) order by b.bino_nom, b.obyekt_id)
                           from (select distinct u2.obyekt_id, u2.bino_nom, u2.bino_manzil from u u2) b), '[]'::jsonb),
    'planirovkalar', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom, 'xona', p.xona_soni, 'maydon', p.maydon,
                                  'yashash', p.maydon_yashash, 'oshxona', p.maydon_oshxona) order by p.xona_soni, p.maydon, p.id)
                           from public.t2_sotuv_planirovka p
                          where p.kompaniya_id = l.kompaniya_id and (p.loyiha_id = l.loyiha_id or p.id in (select u3.planirovka_id from u u3))), '[]'::jsonb),
    'birliklar', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'i', u.id, 'b', u.obyekt_id, 'p', u.podyezd, 'q', u.qavat, 'r', u.raqam, 't', u.tur, 'x', u.xona_soni, 'm', u.maydon,
        'my', u.maydon_yashash, 'mo', u.maydon_oshxona, 'mb', u.maydon_balkon, 'v', u.valyuta,
        'n', case when u.h <> 'sotilgan' then u.narx_m2 end, 'j', case when u.h <> 'sotilgan' then u.narx_jami end,
        'h', case u.h when 'bosh' then 'b' when 'bron' then 'r' else 's' end,
        'e', case when u.h = 'bron' then extract(epoch from u.bron_tugaydi)::bigint end,
        'pl', u.planirovka_id, 'pd', u.pardoz, 'yo', u.yon))
        order by u.obyekt_id, u.podyezd, u.qavat desc, u.raqam) from u), '[]'::jsonb),
    'hisob', (select jsonb_strip_nulls(jsonb_build_object('jami', count(*), 'bosh', count(*) filter (where u.h = 'bosh'),
        'bron', count(*) filter (where u.h = 'bron'), 'sotilgan', count(*) filter (where u.h = 'sotilgan'),
        'min_m2', min(u.narx_m2) filter (where u.h = 'bosh'), 'max_m2', max(u.narx_m2) filter (where u.h = 'bosh'),
        'min_jami', min(u.narx_jami) filter (where u.h = 'bosh'))) from u))
  into v;
  return v;
end $$;

create or replace function public.t2_sotuv_ochiq_muhr_v1(p_slug text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('ok', true, 'muhr', sl.ochiq_versiya)
                     from public.t2_sotuv_loyiha sl
                    where sl.ochiq_slug = lower(btrim(coalesce(p_slug, ''))) and sl.ochiq_yoqilgan and sl.sotuvda),
                  jsonb_build_object('ok', false, 'code', 'TOPILMADI'));
$$;

-- Kompaniyaning ochiq sahifalari (mutatsiyadan keyin R2 ni qayta qurish uchun): faqat slug va muhr.
create or replace function public.t2_sotuv_ochiq_slug_royxat_v1(p_kompaniya_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'sahifalar', coalesce(jsonb_agg(jsonb_build_object('slug', sl.ochiq_slug, 'muhr', sl.ochiq_versiya) order by sl.ochiq_slug), '[]'::jsonb))
    from public.t2_sotuv_loyiha sl where sl.kompaniya_id = p_kompaniya_id and sl.ochiq_yoqilgan and sl.sotuvda;
$$;

-- в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ 4. Xaridor so'rovi (lid) в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
create or replace function public.t2_sotuv_ochiq_lid_v1(p_slug text, p jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  l record; v jsonb; v_tel text; v_ism text; v_tg text; v_usul text; v_manba text; v_birlik bigint; v_raqam text; v_band boolean := false;
  v_mijoz bigint; v_bitim bigint; v_izoh text; v_takror boolean := false; r jsonb;
begin
  select sl.* into l from public.t2_sotuv_loyiha sl
   where sl.ochiq_slug = lower(btrim(coalesce(p_slug, ''))) and sl.ochiq_yoqilgan and sl.sotuvda;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  v := public._t2_sotuv_op(p_operation_id, l.kompaniya_id); if v is not null then return v - 'takror' || jsonb_build_object('takror', true); end if;

  -- Ochiq (anonim) kiritma: boshqaruv belgilari va <> olib tashlanadi (bildirishnoma/Telegram/HTML ko'rinishida in'ektsiya bo'lmasin).
  v_ism := nullif(btrim(regexp_replace(coalesce(p->>'ism', ''), '[[:cntrl:]<>]', ' ', 'g')), '');
  v_tel := public._t2_sotuv_tel(p->>'telefon');
  v_tg := nullif(regexp_replace(btrim(coalesce(p->>'telegram', '')), '^@', ''), '');
  v_usul := coalesce(nullif(p->>'usul', ''), 'qongiroq');
  if v_ism is null or length(v_ism) < 2 or length(v_ism) > 100 then return jsonb_build_object('ok', false, 'code', 'ISM_NOTOGRI'); end if;
  if v_tel !~ '^[0-9]{9,15}$' then return jsonb_build_object('ok', false, 'code', 'TELEFON_NOTOGRI'); end if;
  if v_usul not in ('qongiroq', 'telegram') then return jsonb_build_object('ok', false, 'code', 'USUL_NOTOGRI'); end if;
  if v_tg is not null and v_tg !~ '^[A-Za-z0-9_]{4,32}$' then return jsonb_build_object('ok', false, 'code', 'TELEGRAM_NOTOGRI'); end if;
  if v_usul = 'telegram' and v_tg is null then return jsonb_build_object('ok', false, 'code', 'TELEGRAM_KERAK'); end if;
  if coalesce((p->>'rozilik')::boolean, false) is not true then return jsonb_build_object('ok', false, 'code', 'ROZILIK_KERAK'); end if;
  v_manba := case when v_usul = 'telegram' then 'telegram' else 'sayt' end;

  -- Chegara: loyihaga soatiga 300; telefon bo'yicha sutkasiga 5 (spam/DoS himoyasi; shlyuzda IP chegarasi ham bor).
  if (select count(*) from public.t2_sotuv_bitim b where b.kompaniya_id = l.kompaniya_id and b.loyiha_id = l.loyiha_id
         and b.utm->>'via' = 'ochiq' and b.yaratildi > now() - interval '1 hour') >= 300 then
    return jsonb_build_object('ok', false, 'code', 'KOP_SOROV'); end if;
  -- Telefon chegarasi: yangi so'rovlar + mavjud lidga qo'shilgan takror so'rovlar (utm.takror) hammasi hisoblanadi.
  if (select coalesce(sum(1 + coalesce(nullif(b.utm->>'takror', '')::int, 0)), 0) from public.t2_sotuv_bitim b join public.t2_sotuv_mijoz m on m.id = b.mijoz_id
       where b.kompaniya_id = l.kompaniya_id and m.telefon_norm = v_tel and b.utm->>'via' = 'ochiq' and b.yaratildi > now() - interval '24 hours') >= 5 then
    return jsonb_build_object('ok', false, 'code', 'KOP_SOROV'); end if;

  -- Birlik (ixtiyoriy): shu loyihaning birligi bo'lishi shart; band bo'lsa so'rov baribir qabul qilinadi (menejer boshqa variant beradi).
  v_birlik := nullif(p->>'birlik_id', '')::bigint;
  if v_birlik is not null then
    select s.raqam, (s.holat = 'bosh' or (s.holat = 'bron' and not exists (select 1 from public.t2_sotuv_bron br where br.birlik_id = s.id and br.holat = 'faol' and br.tugaydi > now())))
      into v_raqam, v_band
      from public.t2_sotuv_birlik s join public.t2_obyekt o on o.id = s.obyekt_id
     where s.id = v_birlik and s.kompaniya_id = l.kompaniya_id and o.loyiha_id = l.loyiha_id;
    if v_raqam is null then v_birlik := null; v_band := false; else v_band := not coalesce(v_band, false); end if;
  end if;

  v_izoh := 'Ochiq sahifadan so''rov (' || case v_usul when 'telegram' then 'Telegram' else 'qo''ng''iroq' end || ')'
            || case when v_tg is not null then '; Telegram: @' || v_tg else '' end
            || case when v_raqam is not null then '; xonadon ' || v_raqam || case when v_band then ' (hozir band)' else '' end else '' end
            || coalesce('; ' || left(nullif(btrim(regexp_replace(coalesce(p->>'izoh', ''), '[[:cntrl:]<>]', ' ', 'g')), ''), 300), '');
  v_izoh := left(v_izoh, 500);  -- qo'shiladigan matn har holda 500 belgidan oshmaydi

  insert into public.t2_sotuv_mijoz as m (kompaniya_id, tur, fio, telefon, telefon_norm, manba, rozilik_sana)
  values (l.kompaniya_id, 'jismoniy', v_ism, '+' || v_tel, v_tel, v_manba, now())
  -- Mavjud mijozda rozilik_sana ga TEGILMAYDI: rozilik uydirilmaydi (faqat yangi yozuv o'z roziligi bilan yaratiladi).
  on conflict (kompaniya_id, telefon_norm) do update set yangilandi = now()
  returning m.id into v_mijoz;

  select b.id into v_bitim from public.t2_sotuv_bitim b
   where b.kompaniya_id = l.kompaniya_id and b.mijoz_id = v_mijoz and b.loyiha_id = l.loyiha_id and b.bosqich = 'lid'
     and b.yaratildi > now() - interval '24 hours' order by b.id desc limit 1 for update;
  if v_bitim is not null then
    v_takror := true;
    update public.t2_sotuv_bitim set birlik_id = coalesce(v_birlik, birlik_id), izoh = left(coalesce(izoh, '') || E'\n' || v_izoh, 1000),
           utm = jsonb_set(coalesce(utm, '{}'::jsonb), '{takror}', to_jsonb(coalesce(nullif(utm->>'takror', '')::int, 0) + 1)),
           keyingi_aloqa = least(coalesce(keyingi_aloqa, now() + interval '1 hour'), now() + interval '1 hour'),
           versiya = versiya + 1, yangilandi = now() where id = v_bitim;
  else
    insert into public.t2_sotuv_bitim (kompaniya_id, mijoz_id, birlik_id, loyiha_id, bosqich, manba, utm, keyingi_aloqa, izoh)
    values (l.kompaniya_id, v_mijoz, v_birlik, l.loyiha_id, 'lid', v_manba,
            jsonb_build_object('via', 'ochiq', 'slug', l.ochiq_slug, 'usul', v_usul), now() + interval '1 hour', v_izoh)
    returning id into v_bitim;
    perform public._t2_sotuv_audit(l.kompaniya_id, 'bitim', v_bitim, 'ochiq_lid', null,
      jsonb_build_object('manba', v_manba, 'birlik_id', v_birlik, 'slug', l.ochiq_slug), null, p_operation_id);
    -- Sotuvchi tomonga hodisa (bildirishnoma); outbox xatosi so'rovni YO'QOTMAYDI.
    begin
      perform public.t2_outbox_yoz(l.kompaniya_id, 'sotuv.lid', 't2_sotuv_bitim', v_bitim,
        jsonb_build_object('bitim_id', v_bitim, 'manba', v_manba, 'xonadon', v_raqam, 'loyiha_id', l.loyiha_id, 'ism', v_ism),
        null, p_operation_id, null, null, array[l.kompaniya_id], '{}');
    exception when others then null;
    end;
  end if;

  r := jsonb_build_object('ok', true, 'takror', v_takror, 'birlik_band', v_band);
  return public._t2_sotuv_op_yoz(p_operation_id, l.kompaniya_id, 'ochiq_lid', r);
end $$;

-- Sotuv xodimlari 'sotuv.lid' hodisasini oladi (mavjud t2_outbox_mavzu_ruxsat jadvali; yangi mexanizm yo'q).
do $o$ begin
  if to_regclass('public.t2_outbox_mavzu_ruxsat') is not null then
    insert into public.t2_outbox_mavzu_ruxsat (mavzu_naqsh, ruxsatlar, izoh)
    values ('sotuv.lid', array['sales.write'], 'uy sotish: ochiq sahifadan yangi so''rov вЂ” sotuv xodimlari')
    on conflict (mavzu_naqsh) do nothing;
  end if;
end $o$;

-- в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ 5. Sotuvchi sozlamasi в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
create or replace function public.t2_sotuv_ochiq_sozla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_loyiha_id bigint, p jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; v_eski jsonb; m jsonb; v_slug text; r jsonb;
begin
  v := public._t2_sotuv_op(p_operation_id, p_kompaniya_id); if v is not null then return v; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'sales.price');
  if not exists (select 1 from public.t2_loyiha where id = p_loyiha_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'LOYIHA_NOT_FOUND'); end if;
  select jsonb_build_object('ochiq_slug', l.ochiq_slug, 'ochiq_yoqilgan', l.ochiq_yoqilgan, 'ochiq_nom', l.ochiq_nom, 'ochiq_tel', l.ochiq_tel,
                            'ochiq_telegram', l.ochiq_telegram, 'sotuvda', l.sotuvda, 'reyestr_raqam', l.reyestr_raqam)
    into v_eski from public.t2_sotuv_loyiha l where l.loyiha_id = p_loyiha_id;
  m := coalesce(v_eski, '{}'::jsonb) || coalesce(p, '{}'::jsonb);
  v_slug := nullif(lower(btrim(coalesce(m->>'ochiq_slug', ''))), '');
  if v_slug is not null and v_slug !~ '^[a-z0-9][a-z0-9-]{2,48}$' then return jsonb_build_object('ok', false, 'code', 'SLUG_NOTOGRI'); end if;
  if coalesce((m->>'ochiq_yoqilgan')::boolean, false) then
    if v_slug is null then return jsonb_build_object('ok', false, 'code', 'SLUG_KERAK'); end if;
    if not coalesce((m->>'sotuvda')::boolean, false) then return jsonb_build_object('ok', false, 'code', 'SOTUVGA_CHIQARILMAGAN'); end if;
    if nullif(btrim(coalesce(m->>'ochiq_tel', '')), '') is null and nullif(btrim(coalesce(m->>'ochiq_telegram', '')), '') is null then
      return jsonb_build_object('ok', false, 'code', 'ALOQA_KERAK'); end if;
  end if;
  insert into public.t2_sotuv_loyiha as l (loyiha_id, kompaniya_id, sotuvda, reyestr_raqam, ochiq_slug, ochiq_yoqilgan, ochiq_nom, ochiq_tel, ochiq_telegram)
  values (p_loyiha_id, p_kompaniya_id, coalesce((m->>'sotuvda')::boolean, false), m->>'reyestr_raqam', v_slug, coalesce((m->>'ochiq_yoqilgan')::boolean, false), nullif(btrim(m->>'ochiq_nom'), ''),
          nullif(btrim(m->>'ochiq_tel'), ''), nullif(regexp_replace(btrim(coalesce(m->>'ochiq_telegram', '')), '^@', ''), ''))
  on conflict (loyiha_id) do update set ochiq_slug = excluded.ochiq_slug, ochiq_yoqilgan = excluded.ochiq_yoqilgan, ochiq_nom = excluded.ochiq_nom,
    ochiq_tel = excluded.ochiq_tel, ochiq_telegram = excluded.ochiq_telegram, versiya = l.versiya + 1, yangilandi = now();
  perform public._t2_sotuv_audit(p_kompaniya_id, 'loyiha', p_loyiha_id, 'ochiq_sozla', v_eski, p, p_actor_id, p_operation_id);
  r := jsonb_build_object('ok', true, 'loyiha_id', p_loyiha_id, 'slug', v_slug, 'eski_slug', v_eski->>'ochiq_slug',
    'yoqilgan', coalesce((m->>'ochiq_yoqilgan')::boolean, false));
  return public._t2_sotuv_op_yoz(p_operation_id, p_kompaniya_id, 'ochiq_sozla', r);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'code', 'SLUG_BAND');
end $$;

-- в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ 6. Huquqlar в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
do $g$ declare f text; begin
  foreach f in array array[
    'public._t2_sotuv_ochiq_bump_v1(bigint[],bigint[])', 'public._t2_sotuv_ochiq_birlik_ins_v1()', 'public._t2_sotuv_ochiq_birlik_upd_v1()', 'public._t2_sotuv_ochiq_birlik_del_v1()',
    'public._t2_sotuv_ochiq_plan_ins_v1()', 'public._t2_sotuv_ochiq_plan_upd_v1()', 'public._t2_sotuv_ochiq_plan_del_v1()', 'public._t2_sotuv_ochiq_loyiha_v1()',
    'public.t2_sotuv_ochiq_snapshot_v1(text)', 'public.t2_sotuv_ochiq_muhr_v1(text)', 'public.t2_sotuv_ochiq_slug_royxat_v1(bigint)',
    'public.t2_sotuv_ochiq_lid_v1(text,jsonb,uuid)', 'public.t2_sotuv_ochiq_sozla_v1(bigint,bigint,bigint,jsonb,uuid)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $g$;
