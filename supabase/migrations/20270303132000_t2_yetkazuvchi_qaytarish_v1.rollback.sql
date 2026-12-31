-- Rollback 20270303132000: funksiyalar, triggerlar, kunlik ish va dalolatnoma jadvali olinadi, t2_korzinka 20270303131000 dagi ta'rifiga qaytadi.
-- DIQQAT: t2_yetkazuvchi_qaytarish dagi dalolatnomalar yo'qoladi (oldin eksport qiling). Qaytarishning natijasi (qoldiq, kirim yozuvlari, xarid, so'rov) QOLADI;
-- xarid orqali kelmagan qaytarilgan kirim yana korzinkada ko'rinadi: uni tiklash qoldiqni ikki marta qo'shadi.
begin;
-- Rad qarori ruxsati eski shartiga qaytadi (20270303210800 ning soha tekshiruvi bo'lsa, joyida qoladi).
do $yama$
declare f regprocedure; d text; v_shart text;
  c_langar constant text := $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$;
  c_soha constant text := $s$ perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'kirish_nazorati');$s$;
  c_bosh constant text := $s$if not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide'), false) then $s$;
begin
  foreach f in array array['public.t2_sklad_kirish_nazorat_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)'::regprocedure,
    'public.t2_sklad_kirish_nazorat_yop_v1(bigint,bigint,bigint,text,text,uuid)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position(c_bosh in d) = 0 then continue; end if;
    v_shart := case when position(c_langar || c_soha in d) > 0 then c_langar || c_soha else c_langar end;
    if position(c_bosh || v_shart || ' end if;' in d) = 0 then raise exception 'rollback 20270303132000: % ruxsat sharti kutilgandek emas', f; end if;
    execute replace(d, c_bosh || v_shart || ' end if;', v_shart);
  end loop;
end $yama$;
do $cron$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2-yetkazish-kechikish-kunlik') then perform cron.unschedule('t2-yetkazish-kechikish-kunlik'); end if;
  end if;
end $cron$;
create or replace function public._t2_bildirishnoma_guruhlar_v1() returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$ select array['hujjat','akt','tomon','chizma','narx','bitim','hse','darvoza'] $$;
revoke all on function public._t2_bildirishnoma_guruhlar_v1() from public, anon, authenticated;
delete from public.t2_outbox_mavzu_ruxsat where mavzu_naqsh in ('taminot.kechikdi', 'buyurtma.kechikdi', 'buyurtma.topshirish_kechikdi');
drop trigger if exists t2_qaytarish_kirim_qoriq_upd on public.t2_sklad_harakat;
drop trigger if exists t2_qaytarish_kirim_qoriq_del on public.t2_sklad_harakat;
drop function if exists public._t2_qaytarish_kirim_qoriq_trg();
create or replace view public.t2_korzinka as
 select t2_obyekt.id, t2_obyekt.nom as nomi, 't2_obyekt'::text as jadval, t2_obyekt.kompaniya_id, t2_obyekt.yangilandi as ochirilgan_vaqt,
        null::bigint as ochirgan_id
   from t2_obyekt where t2_obyekt.holat = 'bekor'
 union all
 select t2_shaxsiy_smeta.id, t2_shaxsiy_smeta.nom, 't2_shaxsiy_smeta'::text, t2_shaxsiy_smeta.kompaniya_id, t2_shaxsiy_smeta.yangilandi,
        null::bigint
   from t2_shaxsiy_smeta where t2_shaxsiy_smeta.holat = 'bekor'
 union all
 select t2_sklad_harakat.id, t2_sklad_harakat.nomi, 't2_sklad_harakat'::text, t2_sklad_harakat.kompaniya_id, t2_sklad_harakat.yaratildi,
        null::bigint
   from t2_sklad_harakat where t2_sklad_harakat.holat = 'bekor'
    -- Xarid bo'limida qaytarilgan kirim korzinkada emas: uni tiklash yoki o'chirish mumkin emas.
    and not (t2_sklad_harakat.manba is not distinct from 'zayavka_xarid' and exists (select 1 from t2_zayavka_xarid x where x.zayavka_id = t2_sklad_harakat.c11_taminot_id
      and x.storno_tarix @> jsonb_build_array(jsonb_build_object('harakat_id', t2_sklad_harakat.id))))
 union all
 select l.id, l.nom, 't2_loyiha'::text, l.kompaniya_id, a.vaqt, a.kim_id
   from t2_loyiha l join t2_arxiv_yozuv a on a.tur = 'loyiha' and a.rid = l.id where l.holat = 'bekor'
 union all
 select s.id, btrim(coalesce(s.raqam, '') || ' ' || coalesce(s.nom, '')), 't2_shartnoma'::text, s.kompaniya_id, a.vaqt, a.kim_id
   from t2_shartnoma s join t2_arxiv_yozuv a on a.tur = 'shartnoma' and a.rid = s.id where s.holat = 'bekor'
 union all
 select k.id, k.nom, 't2_kontragent'::text, k.kompaniya_id, a.vaqt, a.kim_id
   from t2_kontragent k join t2_arxiv_yozuv a on a.tur = 'kontragent' and a.rid = k.id where k.holat = 'bekor'
 union all
 select r.id, 'AOSR ' || coalesce(r.raqam, ''), 't2_aosr'::text, r.kompaniya_id, a.vaqt, a.kim_id
   from t2_aosr r join t2_arxiv_yozuv a on a.tur = 'aosr' and a.rid = r.id where r.holat = 'bekor'
 union all
 select f.id, 'F2 ' || coalesce(f.raqam, ''), 't2_akt'::text, f.kompaniya_id, a.vaqt, a.kim_id
   from t2_akt f join t2_arxiv_yozuv a on a.tur = 'akt' and a.rid = f.id where f.holat = 'bekor';
drop function if exists public.t2_yetkazish_kechikish_v1(date);
drop function if exists public.t2_ombor_zayavka_keldi_v1(bigint, bigint, bigint, bigint, bigint);
drop function if exists public.t2_yetkazuvchi_qaytarish_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_yetkazuvchiga_qaytar_v1(bigint, bigint, bigint, jsonb, uuid);
drop table if exists public.t2_yetkazuvchi_qaytarish;
notify pgrst, 'reload schema';
commit;
