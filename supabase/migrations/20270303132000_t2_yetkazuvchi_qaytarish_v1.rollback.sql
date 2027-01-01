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
-- 9-bo'lim: o'quvchilar eski matniga qaytadi.
do $yopiq$
declare r record; d text;
begin
  for r in select * from (values
    ('t2_sklad_kirish_nazorat_yoz_v1', $a$where sklad_harakat_id = h.id and holat <> 'bekor' and not exists (select 1 from public.t2_yetkazuvchi_qaytarish yq where yq.nazorat_id = t2_sklad_kirish_nazorat.id);$a$, $a$where sklad_harakat_id = h.id and holat <> 'bekor';$a$, 1),
    ('t2_sklad_kirish_nazorat_yoz_v1', $a$x.birligi, x.obyomi - public._t2_sklad_qaytarilgan_v1(x.id) as obyomi into h from$a$, $a$x.birligi, x.obyomi into h from$a$, 1),
    ('t2_sklad_navbatim_v1', $a$and h.sana > current_date - 60 and h.obyomi > 0$a$, $a$and h.sana > current_date - 60$a$, 1),
    ('t2_sklad_mjsh_holat_v1', $a$and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0$a$, $a$and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'$a$, 2),
    ('_t2_pul_material_v1', $a$case when h.operatsiya = 'prixod' and h.obyomi > 0 then h.narx end as narx,$a$, $a$case when h.operatsiya = 'prixod' then h.narx end as narx,$a$, 1),
    ('_t2_pul_material_v1', $a$h.operatsiya = 'prixod' and h.obyomi > 0 and h.narx is null as narxsiz$a$, $a$h.operatsiya = 'prixod' and h.narx is null as narxsiz$a$, 1),
    ('t2_sklad_partiya_izi_v1', $a$select nx.* from public.t2_sklad_harakat h cross join lateral jsonb_populate_record(h, jsonb_build_object('obyomi', h.obyomi - public._t2_sklad_qaytarilgan_v1(h.id))) nx
$a$, $a$select h.* from public.t2_sklad_harakat h
$a$, 1),
    ('t2_sklad_partiya_izi_v1', $a$and h.operatsiya in ('prixod', 'rasxod') and h.obyomi > 0$a$, $a$and h.operatsiya in ('prixod', 'rasxod')$a$, 1),
    ('t2_pul_narx_tarixi_v1', $a$h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0 and h.sana is not null$a$, $a$h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.sana is not null$a$, 1),
    ('_t2_narx_nazorat_kirim_v1', $a$h.operatsiya = 'prixod' and h.obyomi > 0 and h.sana is not null$a$, $a$h.operatsiya = 'prixod' and h.sana is not null$a$, 1),
    ('_t2_nashr_manba_holat_v2', $a$and h.holat = 'faol' and h.operatsiya = c.operatsiya and h.obyomi > 0 and h.sana is not distinct from c.sana$a$, $a$and h.holat = 'faol' and h.operatsiya = c.operatsiya and h.sana is not distinct from c.sana$a$, 1),
    ('t2_ombor_zayavka_qaytar_v1', $a$select coalesce(sum(x.obyomi - public._t2_sklad_qaytarilgan_v1(x.id)), 0) into v_sof$a$, $a$select coalesce(sum(x.obyomi), 0) into v_sof$a$, 1),
    ('t2_zayavka_xarid_storno_v1', $a$(select sum(q.obyomi - public._t2_sklad_qaytarilgan_v1(q.id)) from public.t2_zayavka_xarid y$a$, $a$(select sum(q.obyomi) from public.t2_zayavka_xarid y$a$, 1),
    ('t2_zayavka_xarid_storno_v1', $a$(select sum(m.obyomi - public._t2_sklad_qaytarilgan_v1(m.id)) from public.t2_sklad_harakat m$a$, $a$(select sum(m.obyomi) from public.t2_sklad_harakat m$a$, 1),
    ('_t2_sklad_obyekt_zaxira_v1', $a$h.birligi, h.obyomi - case when h.operatsiya = 'prixod' then public._t2_sklad_qaytarilgan_v1(h.id) else 0 end as obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx,$a$, $a$h.birligi, h.obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx,$a$, 1),
    ('_t2_sklad_obyekt_zaxira_v1', $a$and (h.obyekt_id is null or h.obyekt_id = any (ob.ids)) and not exists (select 1 from public.t2_yetkazuvchi_qaytarish yq where yq.qaytarish_harakat_id = h.id)
  ), oz as ($a$, $a$and (h.obyekt_id is null or h.obyekt_id = any (ob.ids))
  ), oz as ($a$, 1),
    ('t2_pul_qotgan_v1', $a$h.birligi, h.obyomi - case when h.operatsiya = 'prixod' then public._t2_sklad_qaytarilgan_v1(h.id) else 0 end as obyomi, coalesce(nullif(h.narx, 0), nk.narx) as narx,$a$, $a$h.birligi, h.obyomi, coalesce(nullif(h.narx, 0), nk.narx) as narx,$a$, 1),
    ('t2_pul_qotgan_v1', $a$and (h.obyekt_id is null or h.obyekt_id = any (v_ob)) and not exists (select 1 from public.t2_yetkazuvchi_qaytarish yq where yq.qaytarish_harakat_id = h.id)
  ), q as ($a$, $a$and (h.obyekt_id is null or h.obyekt_id = any (v_ob))
  ), q as ($a$, 1),
    ('_t2_bux_m29_hisobla', $a$p.sana, p.obyomi, case when p.obyomi < 0 then (select a.narx from public.t2_sklad_harakat a where a.id = p.c11_juft_id) else p.narx end as narx
$a$, $a$p.sana, p.obyomi, p.narx
$a$, 1),
    ('_t2_bux_m29_hisobla', $a$and p.obyomi is not null and p.obyomi <> 0 and case when p.obyomi < 0 then (select a.narx from public.t2_sklad_harakat a where a.id = p.c11_juft_id) else p.narx end is not null$a$, $a$and p.narx is not null and p.obyomi is not null and p.obyomi > 0$a$, 1)
  ) as t(fn, hozir, eski, soni) loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    if position(r.hozir in d) > 0 then execute replace(d, r.hozir, r.eski); end if;
  end loop;
end $yopiq$;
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
drop trigger if exists t2_qaytarish_kirim_qoriq_faol on public.t2_sklad_harakat;
drop trigger if exists t2_qaytarish_kirim_qoriq_ins on public.t2_sklad_harakat;
drop function if exists public._t2_qaytarish_kirim_qoriq_trg();
drop trigger if exists t2_qaytarish_narx on public.t2_ombor_narx_keyin;
drop function if exists public._t2_qaytarish_narx_trg();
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
drop trigger if exists t2_qarz_asos_qaytish on public.t2_qarz_asos;
drop function if exists public._t2_qarz_asos_qaytish_trg();
drop function if exists public._t2_qarz_asos_qaytar_v1(bigint, bigint, bigint, bigint, numeric, numeric, numeric, text, date, text, uuid);
drop function if exists public._t2_sklad_qaytarilgan_v1(bigint);
-- Eski yagonalik indekslari: yopiq oydan qaytarilganda qo'shilgan ikkinchi yozuvlar sig'ishi uchun nazoratning «qaytarildi» yozuvi 'bekor' bo'ladi, minus qarz qatori buyurtma qatoridan uziladi
-- (summasi va shartnomasi qoladi).
update public.t2_sklad_kirish_nazorat n set holat = 'bekor' where n.holat = 'qaytarildi' and exists (select 1 from public.t2_sklad_kirish_nazorat k where k.sklad_harakat_id = n.sklad_harakat_id and k.id > n.id and k.holat <> 'bekor');
drop index if exists public.t2_sklad_kirish_nazorat_harakat_uq;
create unique index t2_sklad_kirish_nazorat_harakat_uq on public.t2_sklad_kirish_nazorat (sklad_harakat_id) where holat <> 'bekor';
update public.t2_qarz_asos set buyurtma_qator_id = null where buyurtma_qator_id is not null and hajm < 0 and sklad_harakat_id in (select qaytarish_harakat_id from public.t2_yetkazuvchi_qaytarish);
drop index if exists public.t2_qarz_asos_buyurtma_qator_uq;
create unique index t2_qarz_asos_buyurtma_qator_uq on public.t2_qarz_asos (buyurtma_qator_id) where buyurtma_qator_id is not null and holat = 'faol';
-- Minus yozuv bo'lsa eski shart ularga tegmaydi (NOT VALID), yangi yozuvlar yana faqat musbat.
alter table public.t2_sklad_harakat drop constraint if exists t2_sklad_harakat_obyomi_check;
alter table public.t2_sklad_harakat add constraint t2_sklad_harakat_obyomi_check check (obyomi > 0) not valid;
drop index if exists public.t2_qarz_asos_asl_ix;
alter table public.t2_qarz_asos drop column if exists asl_asos_id;
drop table if exists public.t2_yetkazuvchi_qaytarish;
notify pgrst, 'reload schema';
commit;
