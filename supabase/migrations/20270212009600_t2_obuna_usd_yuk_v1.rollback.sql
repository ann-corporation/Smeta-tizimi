-- Qaytarish: 20270212009600_t2_obuna_usd_yuk_v1. 20270212009500 holatiga qaytadi (yech/holat/rejalar/sorov tanalari AYNAN tiklanadi).
-- MA'LUMOT: oylik_usd/yillik_usd ustunlari, yuk narxlari, sozlama va yuk keshi o'chiriladi (egasi qarori bilan). Yangi rejalar (oddiy, kuchli, ekotizim,
--   jamoa_*) faqat obuna/so'rovga bog'lanmagan bo'lsa o'chiriladi; aks holda qoladi (narxsiz). Eski pro/max/jamoa_pro/jamoa_max qayta faollashadi.
set local statement_timeout = '60s';

create or replace function public._t2_obuna_yech_v1(p_kompaniya_id bigint, p_actor_id bigint, p_token numeric,
  p_majburiy boolean default false, p_sinov boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype; r public.t2_obuna_oyna%rowtype; j public.t2_obuna_reja%rowtype; v_hamyon bigint := p_kompaniya_id;
  v5b timestamptz; v5s numeric; vhb timestamptz; vhs numeric; v_sig5 boolean; v_sigh boolean; v_tik timestamptz;
begin
  if p_actor_id is null or p_token is null or p_token <= 0 then return jsonb_build_object('manba', 'balans', 'hamyon', p_kompaniya_id); end if;
  o := public._t2_obuna_kontekst_v1(p_kompaniya_id, p_actor_id, not coalesce(p_sinov, false));
  if o.id is null then return jsonb_build_object('manba', 'balans', 'hamyon', p_kompaniya_id); end if;
  if o.daraja = 'shaxsiy' then
    v_hamyon := coalesce((select k.id from public.t2_kompaniya k where k.shaxsiy_egasi_id = p_actor_id), p_kompaniya_id);
  end if;
  select * into j from public.t2_obuna_reja where kod = o.reja_kod;
  if coalesce(p_sinov, false) then
    select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
  else
    perform pg_advisory_xact_lock(hashtextextended('t2_obuna_oyna:' || o.id || ':' || p_actor_id, 0));
    insert into public.t2_obuna_oyna(obuna_id, foydalanuvchi_id) values (o.id, p_actor_id) on conflict do nothing;
    select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id for update;
  end if;
  v5b := case when r.oyna5_boshlandi is not null and now() < r.oyna5_boshlandi + interval '5 hours' then r.oyna5_boshlandi end;
  v5s := case when v5b is not null then r.oyna5_sarf else 0 end;
  vhb := public._t2_obuna_hafta_boshi_v1(o.boshlandi, now());
  vhs := case when r.hafta_boshlandi = vhb then r.hafta_sarf else 0 end;
  v_sig5 := j.limit_5soat is not null and v5s + p_token <= j.limit_5soat;
  v_sigh := j.limit_hafta is not null and vhs + p_token <= j.limit_hafta;
  if (v_sig5 and v_sigh) or (coalesce(p_majburiy, false) and not o.ortiqcha_ruxsat) then
    if not coalesce(p_sinov, false) then
      update public.t2_obuna_oyna set oyna5_boshlandi = coalesce(v5b, now()), oyna5_sarf = v5s + p_token, hafta_boshlandi = vhb, hafta_sarf = vhs + p_token
       where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
    end if;
    return jsonb_build_object('manba', 'obuna', 'obuna_id', o.id, 'hamyon', v_hamyon);
  end if;
  if o.ortiqcha_ruxsat then return jsonb_build_object('manba', 'balans', 'ortiqcha', true, 'obuna_id', o.id, 'hamyon', v_hamyon); end if;
  v_tik := greatest(case when not v_sig5 then v5b + interval '5 hours' end, case when not v_sigh then vhb + interval '7 days' end);
  return jsonb_build_object('manba', null, 'code', 'LIMIT_TUGADI', 'tiklanadi', v_tik, 'oyna', case when not v_sigh then 'hafta' else '5soat' end, 'obuna_id', o.id);
end $$;

create or replace function public.t2_obuna_holat_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o public.t2_obuna_faol%rowtype; j public.t2_obuna_reja%rowtype; r public.t2_obuna_oyna%rowtype; v5b timestamptz; v5s numeric; vhb timestamptz; vhs numeric;
  v_sorov jsonb; v_foiz5 integer; v_foizh integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select jsonb_build_object('reja_kod', s.reja_kod, 'davr', s.davr, 'holat', s.holat, 'yaratildi', s.yaratildi) into v_sorov
    from public.t2_obuna_sorov s where s.foydalanuvchi_id = p_actor_id and s.holat = 'kutilmoqda' order by s.id desc limit 1;
  o := public._t2_obuna_kontekst_v1(p_kompaniya_id, p_actor_id, false);
  if o.id is null then
    return jsonb_build_object('ok', true, 'obuna', null, 'oyna_5soat', null, 'hafta', null, 'balans', public.t2_token_balans(p_kompaniya_id), 'sorov', v_sorov);
  end if;
  select * into j from public.t2_obuna_reja where kod = o.reja_kod;
  select * into r from public.t2_obuna_oyna where obuna_id = o.id and foydalanuvchi_id = p_actor_id;
  v5b := case when r.oyna5_boshlandi is not null and now() < r.oyna5_boshlandi + interval '5 hours' then r.oyna5_boshlandi end;
  v5s := case when v5b is not null then r.oyna5_sarf else 0 end;
  vhb := public._t2_obuna_hafta_boshi_v1(o.boshlandi, now());
  vhs := case when r.hafta_boshlandi = vhb then r.hafta_sarf else 0 end;
  v_foiz5 := case when j.limit_5soat is null then null when j.limit_5soat <= 0 then 100 else least(100, floor(v5s * 100 / j.limit_5soat))::integer end;
  v_foizh := case when j.limit_hafta is null then null when j.limit_hafta <= 0 then 100 else least(100, floor(vhs * 100 / j.limit_hafta))::integer end;
  return jsonb_build_object('ok', true,
    'obuna', jsonb_build_object('reja_kod', o.reja_kod, 'nom', j.nom, 'daraja', o.daraja, 'davr', o.davr, 'tugaydi', o.tugaydi,
      'ortiqcha_ruxsat', o.ortiqcha_ruxsat, 'ortiqcha_kim', o.daraja,
      'boshqara_oladi', case when o.daraja = 'kompaniya' then public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) else true end),
    'oyna_5soat', case when v_foiz5 is null then null else jsonb_build_object('foiz', v_foiz5, 'tiklanadi', v5b + interval '5 hours') end,
    'hafta', case when v_foizh is null then null else jsonb_build_object('foiz', v_foizh, 'tiklanadi', vhb + interval '7 days') end,
    'balans', public.t2_token_balans(p_kompaniya_id), 'sorov', v_sorov);
end $$;

create or replace function public.t2_obuna_rejalar_v1(p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  return jsonb_build_object('ok', true, 'qqs_foiz', (select qqs_foiz from public.t2_token_sozlama where id = 1),
    'rejalar', coalesce((select jsonb_agg(jsonb_build_object('kod', r.kod, 'nom', r.nom, 'daraja', r.daraja, 'tavsif', r.tavsif,
        'oylik_som', case when coalesce(r.narx_belgilandi, false) then r.oylik_som end,
        'yillik_som', case when coalesce(r.narx_belgilandi, false) then r.yillik_som end,
        'narx_belgilandi', coalesce(r.narx_belgilandi, false), 'imkoniyatlar', r.imkoniyatlar) order by r.tartib, r.kod)
      from public.t2_obuna_reja r where r.faol), '[]'::jsonb));
end $$;

create or replace function public.t2_obuna_sorov_v1(p_kompaniya_id bigint, p_actor_id bigint, p_reja_kod text, p_davr text, p_orinlar integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev public.t2_obuna_sorov%rowtype; j public.t2_obuna_reja%rowtype; v_id bigint; v_orin integer; v_kid bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select * into v_prev from public.t2_obuna_sorov where operation_id = p_operation_id;
  if found then
    if v_prev.foydalanuvchi_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'sorov_id', v_prev.id, 'holat', v_prev.holat);
  end if;
  select * into j from public.t2_obuna_reja where kod = p_reja_kod and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'REJA_TOPILMADI'); end if;
  if p_davr is null or p_davr not in ('oylik', 'yillik') then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  if not coalesce(j.narx_belgilandi, false) or (case when p_davr = 'oylik' then j.oylik_som else j.yillik_som end) is null then
    return jsonb_build_object('ok', false, 'code', 'NARX_BELGILANMAGAN');
  end if;
  if j.daraja = 'kompaniya' then
    if not public._t2_obuna_boshqaruvchi_v1(p_kompaniya_id, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
    if p_orinlar is null or p_orinlar < 1 or p_orinlar > 1000 then return jsonb_build_object('ok', false, 'code', 'ORINLAR_NOTOGRI'); end if;
    v_orin := p_orinlar; v_kid := p_kompaniya_id;
  else
    v_orin := 1; v_kid := null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_obuna_sorov:' || p_actor_id, 0));
  -- bir foydalanuvchi — bitta kutilayotgan so'rov (shu doirada): eskisi bekor qilinadi (o'chirilmaydi)
  update public.t2_obuna_sorov set holat = 'bekor', sabab = 'yangi so''rov', hal_qilindi = now()
   where foydalanuvchi_id = p_actor_id and holat = 'kutilmoqda' and kompaniya_id is not distinct from v_kid;
  insert into public.t2_obuna_sorov(foydalanuvchi_id, kompaniya_id, reja_kod, davr, orinlar, operation_id)
  values (p_actor_id, v_kid, j.kod, p_davr, v_orin, p_operation_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'obuna_sorov', 'obuna', v_id, format('reja=%s davr=%s orinlar=%s', j.kod, p_davr, v_orin), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'sorov_id', v_id, 'holat', 'kutilmoqda');
end $$;

drop function if exists public.t2_boshqaruv_obuna_sozlama_saqla_v1(bigint, numeric, numeric, integer, uuid);
drop function if exists public.t2_boshqaruv_obuna_yuk_saqla_v1(bigint, text, text, numeric, numeric, numeric, uuid);
drop function if exists public.t2_boshqaruv_obuna_narx_saqla_v1(bigint, text, numeric, numeric, numeric, numeric, numeric, boolean, uuid, boolean);
drop function if exists public.t2_boshqaruv_obuna_usd_v1(bigint);
drop function if exists public.t2_obuna_yuk_hisob_v1(bigint, bigint, text);
drop function if exists public.t2_obuna_yuk_kesh_yangila_v1(bigint, boolean);
drop function if exists public._t2_obuna_yuk_ol_v1(bigint);
drop function if exists public._t2_obuna_yuk_olchash_v1(bigint);
drop function if exists public._t2_obuna_limit_v1(public.t2_obuna_reja);
drop table if exists public.t2_obuna_yuk_kesh;
drop table if exists public.t2_obuna_yuk_narx;
drop table if exists public.t2_obuna_sozlama;
update public.t2_obuna_reja set faol = true, yangilandi = now() where kod in ('pro', 'max', 'jamoa_pro', 'jamoa_max');
delete from public.t2_obuna_reja r where r.kod in ('oddiy', 'kuchli', 'ekotizim', 'jamoa_oddiy', 'jamoa_kuchli', 'jamoa_ekotizim')
  and not exists (select 1 from public.t2_obuna_faol f where f.reja_kod = r.kod) and not exists (select 1 from public.t2_obuna_sorov s where s.reja_kod = r.kod);
update public.t2_obuna_reja set narx_belgilandi = null where kod = 'bepul' and oylik_som is null;
alter table public.t2_obuna_reja drop column if exists limit_asos_usd;
alter table public.t2_obuna_reja drop column if exists yillik_usd;
alter table public.t2_obuna_reja drop column if exists oylik_usd;
revoke all on function public._t2_obuna_yech_v1(bigint, bigint, numeric, boolean, boolean), public.t2_obuna_holat_v1(bigint, bigint),
  public.t2_obuna_rejalar_v1(bigint, bigint), public.t2_obuna_sorov_v1(bigint, bigint, text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.t2_obuna_holat_v1(bigint, bigint), public.t2_obuna_rejalar_v1(bigint, bigint),
  public.t2_obuna_sorov_v1(bigint, bigint, text, text, integer, uuid) to service_role;
