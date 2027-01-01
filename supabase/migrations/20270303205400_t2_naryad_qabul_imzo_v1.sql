-- 20270303205400 — NARYAD QABULIDAN OLDIN USTA VA BRIGADIR IMZOSI SHART. Mavjud 3 funksiyaga matn yamog'i (NQI belgilar orasida), bitta ustun: t2_naryad_qator.narx_qulf.
-- Egasining qarori (2026-12-31): naryad qabul qilinishidan oldin usta va brigadir imzolaydi; ustasi yoki brigadiri yo'q kichik firma bundan mustasno.
--   1) o'rin faqat kompaniyada shu lavozimda faol a'zo bo'lsa talab qilinadi: ustasi bor, brigadiri yo'q firmada faqat usta imzolaydi; ikkalasi ham yo'q firmada qabul avvalgidek.
--   2) hajm yoki narx imzodan keyin o'zgargan bo'lsa imzo HISOBGA O'TMAYDI. Qabul paytida yozilgan hajm imzolangan hajmdan farq qilsa ham qabul to'xtaydi: avval hajm yangilanadi
--      («Hajmni yangilash»), keyin qayta imzolanadi. Aks holda imzolangan hajmni qabul paytida bir tomonlama kamaytirish mumkin bo'lardi.
--   3) talab qilingan o'ringa faqat o'sha lavozimdagi odam imzo qo'yadi (prorab usta o'rniga imzolay olmaydi). Oldin boshqa odam qo'ygan imzo shu lavozimdagi odam tomonidan almashtiriladi.
--   4) imzo ro'yxatida har naryadning HAR satri (mehnat, material, mashina) hajmi bilan keladi: odam nimaga imzo qo'yayotganini ko'radi. Narx va summa yo'q.
--   5) imzo ko'rilgan versiyaga qo'yiladi: ekrandagi versiya bazadagidan eski bo'lsa imzo rad, ro'yxat qayta o'qiladi. Shart o'rinda versiya majburiy.
--   6) naryad brigadirga yozilgan bo'lsa brigadir o'rniga faqat O'SHA brigadir imzo qo'yadi; u ishdan ketgan yoki bloklangan bo'lsa boshqa brigadir.
--   7) imzolangan narx qabuldan keyin o'zgarmaydi (narx_qulf): faqat qabulda narxi yo'q bo'lgan satrga narx qo'yiladi. Imzosiz kichik firmada avvalgidek.
--   8) platformada bloklangan odam talab ham, kutilayotgan imzo ham hosil qilmaydi.
-- Allaqachon qabul qilingan va hisoblangan naryadlarga tegilmaydi. Pul hisobi o'zgarmaydi.
begin;
set local lock_timeout = '3s';

alter table public.t2_naryad_qator add column if not exists narx_qulf boolean;
comment on column public.t2_naryad_qator.narx_qulf is 'Qabulda imzolangan narxi bor edi: shu satr narxi endi o''zgarmaydi. null - imzosiz qabul yoki qoidadan oldingi naryad.';

create or replace function public._t2_naryad_imzo_roli_v1(p_orin text) returns text language sql immutable set search_path = public, pg_temp
as $$ select case p_orin when 'master' then 'usta' when 'brigadir' then 'brigadir' end $$;

-- Shu o'rin imzosi kompaniyada talab qilinadimi: shu lavozimda faol a'zo bor.
create or replace function public._t2_naryad_imzo_kerak_v1(p_kompaniya_id bigint, p_orin text) returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.rol = public._t2_naryad_imzo_roli_v1(p_orin)) $$;

-- Naryad kimga yozilgan bo'lsa va u hozir ishlayotgan brigadir bo'lsa: brigadir o'rniga faqat shu odam imzo qo'yadi. Aks holda null (har qanday brigadir).
create or replace function public._t2_naryad_brigadir_egasi_v1(p_naryad_id bigint) returns bigint language sql stable security definer set search_path = public, pg_temp
as $$ select a.foydalanuvchi_id from public.t2_naryad n join public.t2_azolik a on a.kompaniya_id = n.kompaniya_id and a.foydalanuvchi_id = n.usta_foydalanuvchi_id and a.holat = 'faol' and a.rol = 'brigadir'
     join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol' where n.id = p_naryad_id limit 1 $$;

-- Imzo qabulga yaraydimi: hozirgi hajm va narxlarga qo'yilgan va (o'rin talab qilinsa) shu lavozimdagi odamniki. Izi yozilmagan eski imzo naryad o'shandan beri o'zgarmagan bo'lsagina yaraydi.
create or replace function public._t2_naryad_imzo_yaroqli_v1(p_naryad_id bigint, p_orin text) returns boolean language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (select 1 from public.t2_maydon_naryad_imzo z join public.t2_naryad n on n.id = z.naryad_id
    where z.naryad_id = p_naryad_id and z.rol = p_orin
      and case when z.mazmun is null then z.naryad_versiya = n.versiya else z.mazmun = public._t2_naryad_mazmun_v1(n.id) end
      and (not public._t2_naryad_imzo_kerak_v1(n.kompaniya_id, p_orin)
           or exists (select 1 from public.t2_azolik a where a.kompaniya_id = n.kompaniya_id and a.foydalanuvchi_id = z.imzoladi_actor_id and a.rol = public._t2_naryad_imzo_roli_v1(p_orin)))
      and (p_orin <> 'brigadir' or coalesce(public._t2_naryad_brigadir_egasi_v1(n.id), z.imzoladi_actor_id) = z.imzoladi_actor_id))
$$;

-- Shu naryadni shu o'rinda imzolay oladigan odam obyektga biriktirilmaganmi: imzo hech qachon kelmaydi, avval odam qo'shiladi.
create or replace function public._t2_naryad_imzo_biriksiz_v1(p_naryad_id bigint, p_orin text) returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select not exists (select 1 from public.t2_naryad n join public.t2_azolik a on a.kompaniya_id = n.kompaniya_id and a.holat = 'faol' and a.rol = public._t2_naryad_imzo_roli_v1(p_orin)
       join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
      where n.id = p_naryad_id and (p_orin <> 'brigadir' or a.foydalanuvchi_id = coalesce(public._t2_naryad_brigadir_egasi_v1(n.id), a.foydalanuvchi_id))
        and coalesce(public._t2_topshiriq_doira(a.foydalanuvchi_id, n.kompaniya_id, n.obyekt_id), false)) $$;

-- Qabulga to'siq (yo'q bo'lsa null). Hech narsa yozmaydi: qabul amalidan oldin chaqiriladi.
create or replace function public._t2_naryad_qabul_tosiq_v1(p_naryad_id bigint, p_actor_id bigint, p_yuk jsonb) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare n public.t2_naryad; v_kerak text[]; v_yoq text[]; v_biriksiz text[]; v_kim text; v_egasi bigint; v_odam text; v_yoqlar text;
begin
  select * into n from public.t2_naryad where id = p_naryad_id;
  select coalesce(array_agg(o order by o desc), '{}') into v_kerak from unnest(array['master', 'brigadir']) o where public._t2_naryad_imzo_kerak_v1(n.kompaniya_id, o);
  if cardinality(v_kerak) = 0 then return null; end if;
  select string_agg(public._t2_naryad_imzo_roli_v1(o), ' va ' order by o desc) into v_kim from unnest(v_kerak) o;
  if n.holat = 'berildi' then
    return jsonb_build_object('ok', false, 'code', 'IMZO_KERAK', 'kutilmoqda', to_jsonb(v_kerak), 'error', format('Avval bajarilgan hajmni belgilang, keyin %s imzolaydi. Shundan so‘ng qabul qilinadi.', v_kim));
  end if;
  if exists (select 1 from public.t2_naryad_qator q join jsonb_array_elements(coalesce(p_yuk -> 'qatorlar', '[]'::jsonb)) x on public._t2_naryad_son(x -> 'id')::bigint = q.id
              where q.naryad_id = n.id and public._t2_naryad_son(x -> 'qabul_hajm') <> q.bajarilgan_hajm) then
    return jsonb_build_object('ok', false, 'code', 'IMZODAN_FARQLI_HAJM', 'kutilmoqda', to_jsonb(v_kerak),
      'error', format('Qabul hajmi imzolangan hajmdan farq qiladi. Avval «Hajmni yangilash»ni bosing, keyin %s qayta imzolaydi.', v_kim));
  end if;
  select coalesce(array_agg(o order by o desc), '{}') into v_yoq from unnest(v_kerak) o where not public._t2_naryad_imzo_yaroqli_v1(n.id, o);
  if cardinality(v_yoq) = 0 then return null; end if;
  v_egasi := public._t2_naryad_brigadir_egasi_v1(n.id); select u.ism into v_odam from public.t2_foydalanuvchi u where u.id = v_egasi;
  select string_agg(public._t2_naryad_imzo_roli_v1(o) || case when o = 'brigadir' and v_odam is not null then ' ' || v_odam else '' end, ' va ' order by o desc) into v_yoqlar from unnest(v_yoq) o;
  -- Imzolay oladigan odam bormi: shu lavozimdagi faol a'zolardan hech biri bu obyektda ishlamasa, avval birini biriktirish kerak (buni kim qila olishi ham aytiladi).
  select coalesce(array_agg(o order by o desc), '{}') into v_biriksiz from unnest(v_yoq) o where public._t2_naryad_imzo_biriksiz_v1(n.id, o);
  return jsonb_build_object('ok', false, 'code', 'IMZO_KERAK', 'kutilmoqda', to_jsonb(v_yoq), 'biriktirilmagan', to_jsonb(v_biriksiz),
    'error', format('Qabuldan oldin %s imzolashi kerak.', v_yoqlar)
      || case when cardinality(v_biriksiz) > 0 then format(case when public._t2_obyekt_prorabniki_v1(n.kompaniya_id, p_actor_id, n.obyekt_id) or coalesce(public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'company.member.manage'), false)
             then ' Bu obyektga %s biriktirilmagan: avval «Odamlar» oynasidan qo‘shing.' else ' Bu obyektga %s biriktirilmagan: rahbaringizga ayting, u biriktiradi.' end,
           (select string_agg(public._t2_naryad_imzo_roli_v1(o), ' va ' order by o desc) from unnest(v_biriksiz) o)) else '' end);
end $$;

do $r$ declare f text; begin
  foreach f in array array['_t2_naryad_imzo_roli_v1(text)', '_t2_naryad_imzo_kerak_v1(bigint,text)', '_t2_naryad_brigadir_egasi_v1(bigint)', '_t2_naryad_imzo_yaroqli_v1(bigint,text)', '_t2_naryad_imzo_biriksiz_v1(bigint,text)', '_t2_naryad_qabul_tosiq_v1(bigint,bigint,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f); execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $r$;

-- Imzo funksiyasiga ko'rilgan versiya qo'shiladi (oxirgi, ixtiyoriy parametr): eski olti parametrli ko'rinish o'rniga bitta yangisi qoladi.
do $s$
declare d text; eski constant text := 'public.t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)'; yangi constant text := 'public.t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)';
begin
  if to_regprocedure(yangi) is null then
    d := pg_get_functiondef(eski::regprocedure);
    if (length(d) - length(replace(d, 'p_izoh text)', ''))) / length('p_izoh text)') <> 1 then raise exception 'NQI imzo parametrlari kutilgandek emas'; end if;
    execute replace(d, 'p_izoh text)', 'p_izoh text, p_versiya integer DEFAULT NULL::integer)');
    execute 'drop function ' || eski;
    execute 'revoke all on function ' || yangi || ' from public, anon, authenticated'; execute 'grant execute on function ' || yangi || ' to service_role';
  end if;
end $s$;

do $p$
declare r record; d text;
begin
  for r in select * from (values
    ('t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', $l$    for v_q in select * from public.t2_naryad_qator where naryad_id = n.id order by tartib loop$l$,
      $l$/*NQI*/    v_r := public._t2_naryad_qabul_tosiq_v1(n.id, p_actor_id, p_yuk); if v_r is not null then return v_r; end if;
/*/NQI*/    for v_q in select * from public.t2_naryad_qator where naryad_id = n.id order by tartib loop$l$),
    ('t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', $l$    update public.t2_naryad set holat = 'qabul',$l$,
      $l$/*NQI*/    update public.t2_naryad_qator set narx_qulf = (usta_narx is not null or usta_narx_birlik is not null) where naryad_id = n.id and exists (select 1 from public.t2_maydon_naryad_imzo z where z.naryad_id = n.id);
/*/NQI*/    update public.t2_naryad set holat = 'qabul',$l$),
    ('t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', $l$    if n.holat not in ('berildi', 'bajarildi', 'qabul') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', n.holat); end if;$l$,
      $l$    if n.holat not in ('berildi', 'bajarildi', 'qabul') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', n.holat); end if;/*NQI*/
    if n.holat = 'qabul' and exists (select 1 from public.t2_naryad_qator q join jsonb_array_elements(coalesce(p_yuk -> 'qatorlar', '[]'::jsonb)) x on public._t2_naryad_son(x -> 'id')::bigint = q.id
         where q.naryad_id = n.id and q.narx_qulf and not (case when public._t2_naryad_son(x -> 'usta_narx_birlik') is not null
           then public._t2_naryad_son(x -> 'usta_narx_birlik') is not distinct from q.usta_narx_birlik and coalesce(public._t2_naryad_son(x -> 'koef'), q.koef) is not distinct from q.koef
                and coalesce(nullif(left(btrim(coalesce(x ->> 'usta_birlik', '')), 40), ''), q.usta_birlik) is not distinct from q.usta_birlik
           else q.usta_narx_birlik is null and public._t2_naryad_son(x -> 'usta_narx') is not distinct from q.usta_narx end)) then
      return jsonb_build_object('ok', false, 'code', 'NARX_QULFLANGAN', 'error', 'Naryad imzolangan va qabul qilingan: narxi o‘zgarmaydi. Faqat narxi yo‘q ishga narx qo‘yiladi.');
    end if;/*/NQI*/$l$),
    -- Imzoli qabuldan keyin narxsiz satrga qo'yilgan BIRINCHI narx ham shu zahoti qulflanadi: aks holda bo'sh satr narxi keyin istalgancha almashtirilardi.
    ('t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', $l$koef = v_koef, usta_birlik = v_ub where id = v_q.id;$l$,
      $l$koef = v_koef, usta_birlik = v_ub/*NQI*/, narx_qulf = case when n.holat = 'qabul' and v_q.narx_qulf is not null then true else v_q.narx_qulf end/*/NQI*/ where id = v_q.id;$l$),
    -- Yaroqsiz imzo (eskirgan yoki o'rniga boshqa odam qo'ygani) faqat qabulgacha qayta qo'yiladi. Qabuldan keyin qo'yilgan imzo o'rnida qoladi: narxsiz satrga narx yozilishi ham uni almashtirmaydi va o'chirmaydi.
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)', $l$/*/MYD*/ then
    return public._t2_maydon_jurnal($l$, $l$/*/MYD*//*NQI*/ and (n.holat <> 'bajarildi' or public._t2_naryad_imzo_yaroqli_v1(n.id, p_rol)) or found and n.holat <> 'bajarildi'/*/NQI*/ then
    return public._t2_maydon_jurnal($l$),
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)', $l$  if v_old.id is not null then -- hajm yoki narx$l$,
      $l$/*NQI*/  if public._t2_naryad_imzo_kerak_v1(p_kompaniya_id, p_rol) and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id
       and a.holat = 'faol' and a.rol = public._t2_naryad_imzo_roli_v1(p_rol)) then
    return jsonb_build_object('ok', false, 'code', 'IMZO_ORNI_BOSHQA', 'error', 'Bu o‘rin sizniki emas: usta usta o‘rnida, brigadir brigadir o‘rnida imzolaydi.');
  end if;
  if p_rol = 'brigadir' and coalesce(public._t2_naryad_brigadir_egasi_v1(n.id), p_actor_id) <> p_actor_id then
    return jsonb_build_object('ok', false, 'code', 'IMZO_EGASI_BOSHQA', 'error', 'Bu naryad boshqa brigadirga yozilgan: brigadir imzosini o‘sha odam qo‘yadi.');
  end if;
  -- Odam ko'rgan holat hozirgisi bilan bir xilmi: orada hajm o'zgargan bo'lsa ko'rmagan narsasiga imzo qo'yilmaydi.
  if p_versiya is distinct from n.versiya and (p_versiya is not null or public._t2_naryad_imzo_kerak_v1(p_kompaniya_id, p_rol)) then
    return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'sizning_versiya', p_versiya, 'bazadagi_versiya', n.versiya, 'error', 'Naryad siz ko‘rgandan keyin o‘zgargan. Yangi hajmni ko‘rib, qayta imzolang.');
  end if;
/*/NQI*/  if v_old.id is not null then -- hajm yoki narx$l$),
    -- Ko'rish va yozish orasida naryad o'zgarmasin.
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)', $l$where x.id = p_naryad_id and x.kompaniya_id = p_kompaniya_id;$l$, $l$where x.id = p_naryad_id and x.kompaniya_id = p_kompaniya_id/*NQI*/ for update/*/NQI*/;$l$),
    -- Ustadan brigadirga ko'tarilgan odam: eski o'rindagi yaroqsiz imzosi yangi o'rinda imzolashga to'siq emas.
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)', $l$z.rol <> p_rol and z.imzoladi_actor_id = p_actor_id$l$, $l$z.rol <> p_rol and z.imzoladi_actor_id = p_actor_id/*NQI*/ and public._t2_naryad_imzo_yaroqli_v1(n.id, z.rol)/*/NQI*/$l$),
    ('t2_maydon_ol_v1(bigint,bigint,text,jsonb)', $l$i.mazmun <> public._t2_naryad_mazmun_v1(i.naryad_id) end/*/MYD*/$l$,
      $l$i.mazmun <> public._t2_naryad_mazmun_v1(i.naryad_id) end/*/MYD*//*NQI*/, 'yaroqli', public._t2_naryad_imzo_yaroqli_v1(i.naryad_id, i.rol)/*/NQI*/$l$),
    ('t2_maydon_ol_v1(bigint,bigint,text,jsonb)', $l$/*MYD*/, 'naryadlar', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id,$l$,
      $l$/*NQI*/, 'kerak', (select coalesce(jsonb_agg(o order by o desc), '[]'::jsonb) from unnest(array['master', 'brigadir']) o where public._t2_naryad_imzo_kerak_v1(p_kompaniya_id, o))/*/NQI*//*MYD*/, 'naryadlar', (select coalesce(jsonb_agg(jsonb_build_object(/*NQI*/'satrlar', (select coalesce(jsonb_agg(jsonb_build_object('nom', s.nom, 'birlik', s.birlik, 'kat', s.kat, 'hajm', coalesce(s.qabul_hajm, s.bajarilgan_hajm)) order by s.tartib), '[]'::jsonb)
        from public.t2_naryad_qator s where s.naryad_id = z.id), 'versiya', z.versiya,
        'biriktirilmagan', case when z.holat = 'bajarildi' then (select coalesce(jsonb_agg(o order by o desc), '[]'::jsonb) from unnest(array['master', 'brigadir']) o where public._t2_naryad_imzo_kerak_v1(p_kompaniya_id, o) and public._t2_naryad_imzo_biriksiz_v1(z.id, o)) end,
        'brigadir_ism', (select u.ism from public.t2_foydalanuvchi u where u.id = public._t2_naryad_brigadir_egasi_v1(z.id)), 'boshqa_brigadirniki', coalesce(public._t2_naryad_brigadir_egasi_v1(z.id) <> p_actor_id, false),/*/NQI*/'id', z.id,$l$)
  ) v(f, langar, yangi) loop
    d := pg_get_functiondef(('public.' || r.f)::regprocedure);
    if position(r.yangi in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.langar, ''))) / length(r.langar) <> 1 then raise exception 'NQI langari bitta emas: %', r.f; end if;
    execute replace(d, r.langar, r.yangi);
  end loop;
end $p$;
commit;
