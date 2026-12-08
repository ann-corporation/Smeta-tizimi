-- SHAXSIY-ISH-JOYI-20261208 (egasi qarori 2026-12-08): kompaniyasiz odam ham TO'LIQ ishlay olishi kerak. Har foydalanuvchiga avtomatik SHAXSIY ish joyi:
--   haqiqiy t2_kompaniya (turi='shaxsiy'), foydalanuvchi o'zi boss, o'z token hamyoni (t2_token_harakat kompaniya bo'yicha), o'z disk kvotasi,
--   topshiriq/buyurtma olish-berish va F-2 qilish (oddiy boss ruxsati). Yangi jadval YO'Q: t2_kompaniya.turi='shaxsiy' allaqachon bor (20261106740000),
--   shaxsiy ish joyini egasi bilan bog'lash uchun YAGONA ustun qo'shiladi (shaxsiy_egasi_id + unikal indeks = qat'iy idempotentlik, bitta odam - bitta joy).
-- Nima o'zgaradi:
--   1) t2_kompaniya.shaxsiy_egasi_id (+ unikal indeks).
--   2) t2_kompaniya_shaxsiy_ta_minla_v1(actor, operation_id, bonus) - IDEMPOTENT: bor bo'lsa qaytaradi; sinov/ish_joyi_yarat orqali ochilgan shaxsiy joy
--      (o'zi yagona a'zo) bog'lanadi, yangisi ochilmaydi; yo'q bo'lsa yaratadi (_t2_kompaniya_yarat_asosiy qayta ishlatildi). Bir martalik boshlang'ich
--      bonus MAVJUD yo'ldagi kabi (royxat_bonus_token, operation_id=md5('sinov_boshlangich:'||actor)): faqat boshqa ish joyida a'zoligi yo'q foydalanuvchiga,
--      umrida bir marta (sinov bilan ikki marta berilmaydi). Pul arifmetikasi YO'Q.
--   3) t2_kompaniya_shaxsiy_backfill_v1(haqiqiy, limit) - mavjud foydalanuvchilar uchun. AVTO ISHLAMAYDI: bosh sessiya qo'lda yuritadi; sukut = quruq hisob.
--      Backfill bonus BERMAYDI (hamyon ochiladi, balans 0); bonus keyingi kirishdagi ta'minlashda (bonus=true) qoidaga ko'ra beriladi.
--   4) t2_shaxs_yonalish_royxat_v1 (faqat o'qish): «Men kimman» ekrani uchun katalog + o'z yo'nalishlari. Yozish - mavjud t2_shaxs_yonalish_saqla_v1.
--   5) _t2_hm_limit_v1: shaxsiy ish joyi uchun BEPUL LIMIT 100 MB (disk_bepul_shaxsiy_bayt), tashkilot - 300 MB (o'zgarmagan). Ortig'i (hm_sozlama.ortiqcha,
--      oylik yig'ish, qarz, to'ldirishda avto-yechish) - mavjud kompaniya yo'li, narx - mavjud t2_token_narx_tolovchi 'disk_ortiqcha'. Yangi narx/koeff YO'Q.
-- Himoyalar: faqat service_role; actor har doim sessiyadan (API qatlami); advisory lock; audit; operation_id. t2_qator o'quvchisi YO'Q (versiya: texnik).
-- BEGIN/COMMIT yo'q. Qaytarish: .rollback.sql. Qabul: .acceptance.sql.
set local statement_timeout = '300s';

alter table public.t2_kompaniya add column if not exists shaxsiy_egasi_id bigint references public.t2_foydalanuvchi(id);
create unique index if not exists t2_kompaniya_shaxsiy_egasi_uq on public.t2_kompaniya (shaxsiy_egasi_id) where shaxsiy_egasi_id is not null;
comment on column public.t2_kompaniya.shaxsiy_egasi_id is 'Shaxsiy ish joyi (turi=shaxsiy) egasi: har foydalanuvchida BITTA; tashkilotda NULL.';

create or replace function public.t2_kompaniya_shaxsiy_ta_minla_v1(p_actor_id bigint, p_operation_id uuid default null, p_bonus boolean default true)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_nom text; v_kid bigint; v_k jsonb; v_yangi boolean := false; v_bog boolean := false; v_n integer;
  v_bonus numeric; v_bonus_berildi boolean := false; v_res jsonb;
begin
  if p_operation_id is not null then
    select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then
      if v_prev.actor_id <> p_actor_id or v_prev.command <> 'shaxsiy_ish_joyi' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
      return v_prev.natija || '{"takror":true}'::jsonb;
    end if;
  end if;
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select coalesce(nullif(btrim(left(ism, 80)), ''), nullif(btrim(left(login, 80)), ''), 'foydalanuvchi') into v_nom
    from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_shaxsiy_ish_joyi:' || p_actor_id, 0));

  select id into v_kid from public.t2_kompaniya where shaxsiy_egasi_id = p_actor_id;
  if v_kid is null then
    -- Avvalgi yo'llar (sinov, ish_joyi_yarat) ochgan shaxsiy joy: o'zi yagona a'zo va boss bo'lsa - shu joy bog'lanadi (yangi ochilmaydi).
    select k.id into v_kid from public.t2_kompaniya k
      join public.t2_azolik a on a.kompaniya_id = k.id and a.foydalanuvchi_id = p_actor_id and a.rol = 'boss' and a.holat = 'faol'
     where k.turi = 'shaxsiy' and k.faol and k.shaxsiy_egasi_id is null
       and not exists (select 1 from public.t2_azolik b where b.kompaniya_id = k.id and b.holat = 'faol' and b.foydalanuvchi_id <> p_actor_id)
     order by k.id limit 1;
    if v_kid is not null then
      update public.t2_kompaniya set shaxsiy_egasi_id = p_actor_id where id = v_kid;
      v_bog := true;
    end if;
  end if;
  if v_kid is null then
    v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, 'Shaxsiy — ' || v_nom, null, null);
    if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
    v_kid := (v_k->>'kompaniya_id')::bigint;
    update public.t2_kompaniya set turi = 'shaxsiy', shaxsiy_egasi_id = p_actor_id where id = v_kid;
    v_yangi := true;
  else
    -- Egasi a'zoligi saqlansin (olib tashlangan bo'lsa tiklanadi): shaxsiy joyda egasi doim boss.
    update public.t2_azolik set rol = 'boss', holat = 'faol' where foydalanuvchi_id = p_actor_id and kompaniya_id = v_kid and (rol <> 'boss' or holat <> 'faol');
    if not exists (select 1 from public.t2_azolik where foydalanuvchi_id = p_actor_id and kompaniya_id = v_kid) then
      insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (p_actor_id, v_kid, 'boss', 'faol');
    end if;
  end if;

  -- Bir martalik boshlang'ich token (mavjud sinov bonusi bilan BIR operation_id: umrida bir marta). Faqat boshqa ish joyida a'zoligi yo'q foydalanuvchiga.
  if coalesce(p_bonus, false)
     and not exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.kompaniya_id <> v_kid) then
    select royxat_bonus_token into v_bonus from public.t2_token_sozlama where id = 1;
    if coalesce(v_bonus, 0) > 0 then
      insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, meta, operation_id)
      values (v_kid, p_actor_id, v_bonus, 'bonus', 'sinov_boshlangich', 'sinov_boshlangich', jsonb_build_object('sabab', 'shaxsiy_ish_joyi'),
              md5('sinov_boshlangich:' || p_actor_id)::uuid)
      on conflict (operation_id) do nothing;
      get diagnostics v_n = row_count;
      v_bonus_berildi := v_n > 0;
    end if;
  end if;

  if v_yangi or v_bog then
    perform public.t2_audit_yoz(v_kid, 'shaxsiy_ish_joyi', 'onboarding', null,
      format('kompaniya=%s %s (turi=shaxsiy, egasi boss)', v_kid, case when v_yangi then 'yaratildi' else 'mavjud joy bog''landi' end), 'actor:' || p_actor_id, null);
  end if;
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_kid, 'turi', 'shaxsiy', 'rol', 'boss', 'yangi', v_yangi, 'bogland', v_bog,
    'bonus_berildi', v_bonus_berildi, 'balans', public.t2_token_balans(v_kid));
  if p_operation_id is not null and (v_yangi or v_bog) then
    insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shaxsiy_ish_joyi', v_res)
    on conflict (operation_id) do nothing;
  end if;
  return v_res;
end $f$;

create or replace function public.t2_kompaniya_shaxsiy_backfill_v1(p_haqiqiy boolean default false, p_limit integer default 100)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $f$
declare u record; r jsonb; v_nomzod integer; v_yangi integer := 0; v_bog integer := 0; v_xato integer := 0; v_lim integer := greatest(least(coalesce(p_limit, 100), 500), 1);
begin
  select count(*) into v_nomzod from public.t2_foydalanuvchi f where f.holat = 'faol' and not exists (select 1 from public.t2_kompaniya k where k.shaxsiy_egasi_id = f.id);
  if coalesce(p_haqiqiy, false) is not true then
    return jsonb_build_object('ok', true, 'quruq', true, 'nomzod', v_nomzod);   -- hech narsa yozilmaydi
  end if;
  for u in select f.id from public.t2_foydalanuvchi f where f.holat = 'faol'
            and not exists (select 1 from public.t2_kompaniya k where k.shaxsiy_egasi_id = f.id) order by f.id limit v_lim loop
    r := public.t2_kompaniya_shaxsiy_ta_minla_v1(u.id, md5('shaxsiy_backfill:' || u.id)::uuid, false);   -- bonus BERILMAYDI
    if coalesce((r->>'ok')::boolean, false) is not true then v_xato := v_xato + 1;
    elsif coalesce((r->>'yangi')::boolean, false) then v_yangi := v_yangi + 1;
    else v_bog := v_bog + 1; end if;
  end loop;
  return jsonb_build_object('ok', true, 'quruq', false, 'nomzod', v_nomzod, 'yaratildi', v_yangi, 'bogland', v_bog, 'xato', v_xato,
    'qolgan', (select count(*) from public.t2_foydalanuvchi f where f.holat = 'faol' and not exists (select 1 from public.t2_kompaniya k where k.shaxsiy_egasi_id = f.id)));
end $f$;

create or replace function public.t2_shaxs_yonalish_royxat_v1(p_actor_id bigint)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $f$
begin
  if p_actor_id is null or p_actor_id <= 0 or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED');
  end if;
  return jsonb_build_object('ok', true,
    'katalog', (select coalesce(jsonb_agg(jsonb_build_object('kalit', y.kalit, 'nom', y.nom, 'nom_ru', y.nom_ru, 'guruh', y.guruh) order by y.tartib, y.kalit), '[]'::jsonb)
                  from public.t2_yonalish y where y.faol and 'shaxs' = any (y.qollanish)),
    'mening', (select coalesce(jsonb_agg(jsonb_build_object('yonalish', s.yonalish, 'hudud', s.hudud, 'tajriba_yil', s.tajriba_yil, 'ochiq', s.ochiq) order by s.yonalish), '[]'::jsonb)
                 from public.t2_shaxs_yonalish s where s.foydalanuvchi_id = p_actor_id and s.holat = 'faol'),
    'shaxsiy_kompaniya_id', (select k.id from public.t2_kompaniya k where k.shaxsiy_egasi_id = p_actor_id));
end $f$;

-- Bepul disk limiti: shaxsiy ish joyi 100 MB (foydalanuvchi bepul limiti), tashkilot 300 MB. Qolgan yo'l (ortiqcha, qarz, yig'ish) o'zgarmagan.
create or replace function public._t2_hm_limit_v1(p_kompaniya bigint)
 returns bigint language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_b bigint; v_shaxsiy boolean;
begin
  if p_kompaniya is null then
    return coalesce((select disk_bepul_shaxsiy_bayt from public.t2_token_sozlama where id = 1), 104857600);
  end if;
  v_b := (select max(t.disk_bayt) from public.t2_hm_reja r join public.t2_tarif t on t.kod = r.tarif_kod
           where r.kompaniya_id = p_kompaniya and r.holat = 'faol' and r.tugaydi >= current_date);
  v_shaxsiy := exists (select 1 from public.t2_kompaniya k where k.id = p_kompaniya and k.turi = 'shaxsiy');
  if v_shaxsiy then
    return greatest(coalesce(v_b, 0), coalesce((select disk_bepul_shaxsiy_bayt from public.t2_token_sozlama where id = 1), 104857600));
  end if;
  return greatest(coalesce(v_b, 0), coalesce((select disk_bepul_kompaniya_bayt from public.t2_token_sozlama where id = 1), 314572800));
end $function$;

revoke all on function public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint, uuid, boolean) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_shaxsiy_backfill_v1(boolean, integer) from public, anon, authenticated;
revoke all on function public.t2_shaxs_yonalish_royxat_v1(bigint) from public, anon, authenticated;
grant execute on function public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint, uuid, boolean) to service_role;
grant execute on function public.t2_kompaniya_shaxsiy_backfill_v1(boolean, integer) to service_role;
grant execute on function public.t2_shaxs_yonalish_royxat_v1(bigint) to service_role;
notify pgrst, 'reload schema';
