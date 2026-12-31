-- 20270303205400 — NARYAD QABULIDAN OLDIN USTA VA BRIGADIR IMZOSI SHART. Mavjud 3 funksiyaga matn yamog'i (NQI belgilar orasida), yangi jadval va ustun yo'q.
-- Egasining qarori (2026-12-31): naryad qabul qilinishidan oldin usta va brigadir imzolaydi; ustasi yoki brigadiri yo'q kichik firma bundan mustasno.
--   1) o'rin faqat kompaniyada shu lavozimda faol a'zo bo'lsa talab qilinadi: ustasi bor, brigadiri yo'q firmada faqat usta imzolaydi; ikkalasi ham yo'q firmada qabul avvalgidek.
--   2) hajm yoki narx imzodan keyin o'zgargan bo'lsa imzo HISOBGA O'TMAYDI. Qabul paytida yozilgan hajm imzolangan hajmdan farq qilsa ham qabul to'xtaydi: avval hajm yangilanadi
--      («Hajmni yangilash»), keyin qayta imzolanadi. Aks holda imzolangan hajmni qabul paytida bir tomonlama kamaytirish mumkin bo'lardi.
--   3) talab qilingan o'ringa faqat o'sha lavozimdagi odam imzo qo'yadi (prorab usta o'rniga imzolay olmaydi). Oldin boshqa odam qo'ygan imzo shu lavozimdagi odam tomonidan almashtiriladi.
--   4) imzo ro'yxatida har naryadning ishlari HAJMI bilan keladi: odam nimaga imzo qo'yayotganini ko'radi. Narx va summa yo'q.
-- Allaqachon qabul qilingan va hisoblangan naryadlarga tegilmaydi. Pul hisobi o'zgarmaydi.
begin;
set local lock_timeout = '3s';

create or replace function public._t2_naryad_imzo_roli_v1(p_orin text) returns text language sql immutable set search_path = public, pg_temp
as $$ select case p_orin when 'master' then 'usta' when 'brigadir' then 'brigadir' end $$;

-- Shu o'rin imzosi kompaniyada talab qilinadimi: shu lavozimda faol a'zo bor.
create or replace function public._t2_naryad_imzo_kerak_v1(p_kompaniya_id bigint, p_orin text) returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.rol = public._t2_naryad_imzo_roli_v1(p_orin)) $$;

-- Imzo qabulga yaraydimi: hozirgi hajm va narxlarga qo'yilgan va (o'rin talab qilinsa) shu lavozimdagi odamniki. Izi yozilmagan eski imzo naryad o'shandan beri o'zgarmagan bo'lsagina yaraydi.
create or replace function public._t2_naryad_imzo_yaroqli_v1(p_naryad_id bigint, p_orin text) returns boolean language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (select 1 from public.t2_maydon_naryad_imzo z join public.t2_naryad n on n.id = z.naryad_id
    where z.naryad_id = p_naryad_id and z.rol = p_orin
      and case when z.mazmun is null then z.naryad_versiya = n.versiya else z.mazmun = public._t2_naryad_mazmun_v1(n.id) end
      and (not public._t2_naryad_imzo_kerak_v1(n.kompaniya_id, p_orin)
           or exists (select 1 from public.t2_azolik a where a.kompaniya_id = n.kompaniya_id and a.foydalanuvchi_id = z.imzoladi_actor_id and a.rol = public._t2_naryad_imzo_roli_v1(p_orin))))
$$;

-- Qabulga to'siq (yo'q bo'lsa null). Hech narsa yozmaydi: qabul amalidan oldin chaqiriladi.
create or replace function public._t2_naryad_qabul_tosiq_v1(p_naryad_id bigint, p_yuk jsonb) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare n public.t2_naryad; v_kerak text[]; v_yoq text[]; v_biriksiz text[]; v_kim text;
begin
  select * into n from public.t2_naryad where id = p_naryad_id;
  select coalesce(array_agg(o order by o desc), '{}') into v_kerak from unnest(array['master', 'brigadir']) o where public._t2_naryad_imzo_kerak_v1(n.kompaniya_id, o);
  if cardinality(v_kerak) = 0 then return null; end if;
  select string_agg(public._t2_naryad_imzo_roli_v1(o), ' va ' order by o desc) into v_kim from unnest(v_kerak) o;
  if n.holat = 'berildi' then
    return jsonb_build_object('ok', false, 'code', 'IMZO_KERAK', 'kutilmoqda', to_jsonb(v_kerak), 'error', format('Avval bajarilgan hajmni belgilang, keyin %s imzolaydi. Shundan so‘ng qabul qilinadi.', v_kim));
  end if;
  if exists (select 1 from public.t2_naryad_qator q join jsonb_array_elements(coalesce(p_yuk -> 'qatorlar', '[]'::jsonb)) x on public._t2_naryad_son(x -> 'id') = q.id
              where q.naryad_id = n.id and public._t2_naryad_son(x -> 'qabul_hajm') <> q.bajarilgan_hajm) then
    return jsonb_build_object('ok', false, 'code', 'IMZODAN_FARQLI_HAJM', 'kutilmoqda', to_jsonb(v_kerak),
      'error', format('Qabul hajmi imzolangan hajmdan farq qiladi. Avval «Hajmni yangilash»ni bosing, keyin %s qayta imzolaydi.', v_kim));
  end if;
  select coalesce(array_agg(o order by o desc), '{}') into v_yoq from unnest(v_kerak) o where not public._t2_naryad_imzo_yaroqli_v1(n.id, o);
  if cardinality(v_yoq) = 0 then return null; end if;
  -- Imzolay oladigan odam bormi: shu lavozimdagi faol a'zolardan hech biri bu obyektda ishlamasa, prorab avval birini biriktiradi.
  select coalesce(array_agg(o order by o desc), '{}') into v_biriksiz from unnest(v_yoq) o
   where not exists (select 1 from public.t2_azolik a where a.kompaniya_id = n.kompaniya_id and a.holat = 'faol' and a.rol = public._t2_naryad_imzo_roli_v1(o)
                       and coalesce(public._t2_topshiriq_doira(a.foydalanuvchi_id, n.kompaniya_id, n.obyekt_id), false));
  return jsonb_build_object('ok', false, 'code', 'IMZO_KERAK', 'kutilmoqda', to_jsonb(v_yoq), 'biriktirilmagan', to_jsonb(v_biriksiz),
    'error', format('Qabuldan oldin %s imzolashi kerak.', (select string_agg(public._t2_naryad_imzo_roli_v1(o), ' va ' order by o desc) from unnest(v_yoq) o))
      || case when cardinality(v_biriksiz) > 0 then format(' Bu obyektga %s biriktirilmagan: avval «Odamlar» oynasidan qo‘shing.',
           (select string_agg(public._t2_naryad_imzo_roli_v1(o), ' va ' order by o desc) from unnest(v_biriksiz) o)) else '' end);
end $$;

do $r$ declare f text; begin
  foreach f in array array['_t2_naryad_imzo_roli_v1(text)', '_t2_naryad_imzo_kerak_v1(bigint,text)', '_t2_naryad_imzo_yaroqli_v1(bigint,text)', '_t2_naryad_qabul_tosiq_v1(bigint,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $r$;

do $p$
declare r record; d text;
begin
  for r in select * from (values
    ('t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', $l$    for v_q in select * from public.t2_naryad_qator where naryad_id = n.id order by tartib loop$l$,
      $l$/*NQI*/    v_r := public._t2_naryad_qabul_tosiq_v1(n.id, p_yuk); if v_r is not null then return v_r; end if;
/*/NQI*/    for v_q in select * from public.t2_naryad_qator where naryad_id = n.id order by tartib loop$l$),
    -- Yaroqsiz imzo (eskirgan yoki o'rniga boshqa odam qo'ygani) qabulgacha qayta qo'yiladi; qabuldan keyin avvalgi qoida.
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', $l$/*/MYD*/ then
    return public._t2_maydon_jurnal($l$, $l$/*/MYD*//*NQI*/ and (n.holat <> 'bajarildi' or public._t2_naryad_imzo_yaroqli_v1(n.id, p_rol))/*/NQI*/ then
    return public._t2_maydon_jurnal($l$),
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', $l$  if v_old.id is not null then -- hajm yoki narx$l$,
      $l$/*NQI*/  if public._t2_naryad_imzo_kerak_v1(p_kompaniya_id, p_rol) and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id
       and a.holat = 'faol' and a.rol = public._t2_naryad_imzo_roli_v1(p_rol)) then
    return jsonb_build_object('ok', false, 'code', 'IMZO_ORNI_BOSHQA', 'error', 'Bu o‘rin sizniki emas: usta usta o‘rnida, brigadir brigadir o‘rnida imzolaydi.');
  end if;
/*/NQI*/  if v_old.id is not null then -- hajm yoki narx$l$),
    ('t2_maydon_ol_v1(bigint,bigint,text,jsonb)', $l$i.mazmun <> public._t2_naryad_mazmun_v1(i.naryad_id) end/*/MYD*/$l$,
      $l$i.mazmun <> public._t2_naryad_mazmun_v1(i.naryad_id) end/*/MYD*//*NQI*/, 'yaroqli', public._t2_naryad_imzo_yaroqli_v1(i.naryad_id, i.rol)/*/NQI*/$l$),
    ('t2_maydon_ol_v1(bigint,bigint,text,jsonb)', $l$/*MYD*/, 'naryadlar', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id,$l$,
      $l$/*NQI*/, 'kerak', (select coalesce(jsonb_agg(o order by o desc), '[]'::jsonb) from unnest(array['master', 'brigadir']) o where public._t2_naryad_imzo_kerak_v1(p_kompaniya_id, o))/*/NQI*//*MYD*/, 'naryadlar', (select coalesce(jsonb_agg(jsonb_build_object(/*NQI*/'satrlar', (select coalesce(jsonb_agg(jsonb_build_object('nom', b.nom, 'birlik', s.birlik, 'hajm', coalesce(s.qabul_hajm, s.bajarilgan_hajm)) order by s.tartib), '[]'::jsonb)
        from public.t2_naryad_qator s join public.t2_qator b on b.id = s.qator_id where s.naryad_id = z.id and not exists (select 1 from public.t2_naryad_qator y where y.naryad_id = s.naryad_id and y.qator_id = s.qator_id and y.tartib < s.tartib)),/*/NQI*/'id', z.id,$l$)
  ) v(f, langar, yangi) loop
    d := pg_get_functiondef(('public.' || r.f)::regprocedure);
    if position(r.yangi in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.langar, ''))) / length(r.langar) <> 1 then raise exception 'NQI langari bitta emas: %', r.f; end if;
    execute replace(d, r.langar, r.yangi);
  end loop;
end $p$;
commit;
