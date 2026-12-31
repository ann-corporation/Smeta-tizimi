-- 20270303190000_t2_sub_zanjir_oyna_v1 - SUBPUDRAT ZANJIRI oyna modelida: ikkinchi va undan past daraja (bosh pudratchi -> sub -> sub-sub).
-- Qo'llanmagan: faqat fayl (egasi tasdiqlaydi). Oldingi shart: 20270204000900, 20270212011300, 20270208000500, 20270212004990, 20270219130000, 20270227100000, 20270301110000, 20270302110000.
-- Pul: ushlanma mavjud _t2_akt_hisob_v1 dan (QQS siz summadan). Yangi bitta qoida - subpudratchi aktidan avans zachoti (5a, egasi qarori 2026-12-31). Hujjat: docs/SUBPUDRAT_ZANJIR.md.
--   1. Eski «bitta qator = bitta subpudratchi» indeksi olinadi: u qamrovdagi bo'lib berishni (jami hajm qorovuli bilan) to'sib turardi.
--   2. Halqa va chuqurlik qorovuli oyna obyektlar bo'ylab. Yuqoridagi begona tomonning nomi ham, borligi ham aytilmaydi.
--   3. Qo'shimcha kelishuv hajmni pastga berilgan + o'z faktdan kam qila olmaydi (rozilik beradigan tomon tekshiriladi, bosh pudratchi sababni bilmaydi).
--   4. t2_sub_zanjir_v1 oynani biladi: bir qadam yuqori + bir qadam past, o'z fakt, yuborishga tayyor hajm.
--   5. t2_sub_ishlarim_v1: oyna obyekt va fakt (prorab ekrani). Narx ko'rish ruxsati yo'q xodimga va subpudratchi prorabiga narx/summa berilmaydi.
--   6. t2_sub_qamrov_hisob_kitob_v1: shartnomaning o'z ushlanmasi, qaytish sanasi, avans, aktga bog'langan to'lov.
--      Qaytarim «-abs(summa)» bilan ayiriladi (20270220160000 qoidasi, 20270303100000 tuzatishi saqlanadi).
-- Qayta yozilgan funksiyalar: t2_sub_zanjir_v1, t2_sub_ishlarim_v1, t2_sub_qamrov_hisob_kitob_v1.
-- Yamalgan (aniq langar, siljisa xato): _t2_sub_qamrov_qur_v1, t2_sub_qamrov_qk_yubor_v1, t2_sub_qamrov_qk_javob_v1, _t2_sub_oyna_yarat_v1,
--   t2_sub_qamrov_javob_v1, t2_sub_qamrov_tafsilot_v1, t2_sub_akt_royxat_v1, t2_sub_akt_tafsilot_v1, t2_sub_boshqaruv_v1, t2_sub_oy_xulosa_v1,
--   t2_sub_tolov_holati_v1, t2_tomon_taqdim_tafsilot_v1, t2_tomon_taqdimlar_v1, _t2_kutilmoqda_asos (boshqaruvdan boshlab: narx ruxsati yo'q xodimga pul berilmaydi), t2_sub_topshir_v1 (ulgurji summa smeta puliga mutanosib),
--   _t2_akt_hisob_v1 (kreditor avans zachoti; t2_avans_zachet_v1, t2_tolov_zanjir_v1, t2_retention_holat_v1 shundan oladi), t2_sub_akt_qaror_v1 (o'z aktini qabul qilish yopiladi).
-- Ustun: t2_sub_akt.muhr_ushlanma_foiz, muhr_avans_foiz; trigger t2_sub_foiz_muhr (t2_shartnoma): foiz almashsa qabul qilingan akt eski foizda qoladi (5b).
begin;
set local lock_timeout = '5s';

-- 1. Indekslar
drop index if exists public.t2_sub_topshiriq_qator_ildiz_faol_uq;
create index if not exists t2_sub_topshiriq_oyna_idx on public.t2_sub_topshiriq (oyna_qator_id) where oyna_qator_id is not null;

-- 2. Halqa va chuqurlik. NULL = mumkin; aks holda tayyor rad javobi.
create or replace function public._t2_sub_oyna_zanjir_xato_v1(p_kompaniya_id bigint, p_sub_kompaniya_id bigint, p_obyekt_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob bigint := p_obyekt_id; m public.t2_sub_qamrov; v_n integer := 1;
begin
  if p_sub_kompaniya_id = p_kompaniya_id then
    return jsonb_build_object('ok', false, 'code', 'ZANJIR_HALQA', 'error', 'O''zingizga ish berib bo''lmaydi');
  end if;
  for i in 1..50 loop
    select * into m from public.t2_sub_qamrov where oyna_obyekt_id = v_ob;
    exit when not found;
    v_n := v_n + 1;
    if m.kompaniya_id = p_sub_kompaniya_id then
      -- To'g'ridan-to'g'ri beruvchi menga ma'lum; undan yuqoridagi tomon oshkor qilinmaydi.
      return case when i = 1 then jsonb_build_object('ok', false, 'code', 'ZANJIR_HALQA', 'error', 'Bu ishni sizga shu kompaniya bergan - o''ziga qaytarib bo''lmaydi')
                  else jsonb_build_object('ok', false, 'code', 'ZANJIR_BERILMAYDI', 'error', 'Bu ishni bu kompaniyaga berib bo''lmaydi') end;
    end if;
    v_ob := m.obyekt_id;
  end loop;
  if v_n > public._t2_sub_zanjir_max_daraja() then
    return jsonb_build_object('ok', false, 'code', 'ZANJIR_CHUQUR', 'error', 'Bu ishni yana pastga berib bo''lmaydi: subpudrat zanjiri juda chuqur');
  end if;
  return null;
end $$;

-- Hamma yozish yo'li (kelishuvsiz topshirish ham) uchun qat'iy qorovul.
create or replace function public._t2_sub_oyna_zanjir_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if new.holat = 'faol' and new.ota_topshiriq_id is null then
    v := public._t2_sub_oyna_zanjir_xato_v1(new.kompaniya_id, new.sub_kompaniya_id, new.obyekt_id);
    if v is not null then raise exception '%: %', v->>'code', v->>'error' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
drop trigger if exists t2_sub_oyna_zanjir_qorovul on public.t2_sub_topshiriq;
create trigger t2_sub_oyna_zanjir_qorovul before insert on public.t2_sub_topshiriq
  for each row execute function public._t2_sub_oyna_zanjir_qorovul();

-- 3. Qo'shimcha kelishuv: subpudratchining o'z fakti + pastga berib bo'lgan hajmi saqlanadi. Oyna obyekt qulfi pastga imzolash bilan ketma-ketlikni beradi.
create or replace function public._t2_sub_qk_pastga_v1(p_qamrov_id bigint, p_yangi jsonb, p_bp boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; t record; v_kerak numeric; v_past numeric; v_yangi numeric; v_bad jsonb := '[]'::jsonb;
begin
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id;
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_obyekt:' || m.oyna_obyekt_id::text, 0));
  for t in select x.qator_id, x.oyna_qator_id from public.t2_sub_topshiriq x where x.qamrov_id = m.id and x.holat = 'faol' and x.oyna_qator_id is not null order by x.id loop
    select sum(p.hajm) into v_past from public.t2_sub_topshiriq p where p.qator_id = t.oyna_qator_id and p.holat = 'faol';
    v_kerak := coalesce(v_past, 0) + public._t2_sub_gc_fakt(t.oyna_qator_id);
    select (e->>'hajm')::numeric into v_yangi from jsonb_array_elements(p_yangi) e where (e->>'qator_id')::bigint = t.qator_id;
    if coalesce(v_yangi, 0) + 0.000001 < v_kerak then
      v_bad := v_bad || jsonb_build_object('qator_id', t.qator_id, 'sabab', 'QK_PASTGA_BERILGAN', 'qolgan_hajm', v_kerak);
    end if;
    v_yangi := null;
  end loop;
  if v_bad = '[]'::jsonb then return null; end if;
  if p_bp then
    return jsonb_build_object('ok', false, 'code', 'QK_TAKLIF_ESKIRGAN', 'error', 'Subpudratchining taklifi eskirgan - qayta yuborishini so''rang');
  end if;
  return jsonb_build_object('ok', false, 'code', 'QK_PASTGA_BERILGAN', 'error', 'Hajm pastga berilgan ish va o''z faktingizdan kam bo''lmaydi', 'qatorlar', v_bad);
end $$;

create or replace function pg_temp.sub_yama(p_fn regprocedure, p_juft text[]) returns void language plpgsql as $y$
declare d text := replace(pg_get_functiondef(p_fn), chr(13), ''); i integer;
begin
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and position(p_juft[i][1] in p_juft[i][2]) > 0 then continue; end if;
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      if position(p_juft[i][2] in d) > 0 then continue; end if;
      raise exception 'SUB_YAMA_DRIFT: % - langar topilmadi: %', p_fn, p_juft[i][1];
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

select pg_temp.sub_yama('public._t2_sub_qamrov_qur_v1(bigint,bigint,bigint,text,jsonb,jsonb,jsonb,bigint,boolean)', array[
  array[$a$  drop table if exists _t2_sub_qur;$a$, $b$  -- Zanjir: ish o'zini bergan kompaniyaga (yoki undan yuqoriga) qaytarilmaydi, chuqurlik chegarali. Imzolangan kelishuvga tegilmaydi.
  if not exists (select 1 from public.t2_sub_qamrov m0 where m0.id = p_qamrov_id and m0.holat = 'imzolangan') then
    declare v_zx jsonb := public._t2_sub_oyna_zanjir_xato_v1(p_gc, p_sub, p_obyekt_id);
    begin if v_zx is not null then return v_zx; end if; end;
  end if;
  drop table if exists _t2_sub_qur;$b$]]);
select pg_temp.sub_yama('public._t2_sub_qamrov_qur_v1(bigint,bigint,bigint,text,jsonb,jsonb,jsonb,bigint,boolean)', array[
  array[$a$join public.t2_qator x on x.id = d.id and x.versiya_holat = 'faol' order by x.tartib, x.id$a$, $b$join public.t2_qator x on x.id = d.id and x.versiya_holat = 'faol'
       -- Yuqori kelishuvning «kelishilgan narx» satri pastga ko'chmaydi: har bo'g'inda o'ziniki qo'shiladi.
       where not (p_usul = 'birlik' and x.kod is null and x.nom = 'Согласованная цена работ'
             -- shu qoidadan oldin imzolangan kelishuvda satr bor: qo'shimcha kelishuvda tarkib o'zgarmasin
             and not exists (select 1 from public.t2_sub_qamrov m0 join public.t2_sub_qamrov_versiya v0 on v0.qamrov_id = m0.id and v0.raqam = m0.versiya
                              cross join lateral jsonb_array_elements(v0.qatorlar) e0 cross join lateral jsonb_array_elements(e0->'bolalar') b0
                              where m0.id = p_qamrov_id and m0.holat = 'imzolangan' and b0->>'qator_id' = x.id::text)) order by x.tartib, x.id$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_qk_yubor_v1(bigint,bigint,bigint,integer,jsonb,jsonb,text,uuid)', array[
  array[$a$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;$a$, $b$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;
  if not v_bp then v_bad := public._t2_sub_qk_pastga_v1(m.id, v_yangi, false); if v_bad is not null then return v_bad; end if; end if;$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_qk_javob_v1(bigint,bigint,bigint,integer,text,text)', array[
  array[$a$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;$a$, $b$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;
  v_bad := public._t2_sub_qk_pastga_v1(m.id, j.qatorlar, v_bp); if v_bad is not null then return v_bad; end if;$b$]]);
select pg_temp.sub_yama('public._t2_sub_oyna_yarat_v1(bigint,bigint)', array[
  array[$a$v_nom || ' (subpudrat '$a$, $b$regexp_replace(v_nom, '( \(subpudrat [0-9]+\))+$', '') || ' (subpudrat '$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_javob_v1(bigint,bigint,bigint,integer,text,jsonb,jsonb,text,uuid)', array[
  array[$a$when check_violation then return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ',$a$, $b$when check_violation then
        -- Kim bosganidan qat'i nazar betaraf matn: zanjirdagi begona tomon aytilmaydi.
        if sqlerrm like 'ZANJIR_%' then return jsonb_build_object('ok', false, 'code', case when sqlerrm like 'ZANJIR_CHUQUR%' then 'ZANJIR_CHUQUR' else 'ZANJIR_BERILMAYDI' end, 'error', 'Bu ishni bu kompaniyaga berib bo''lmaydi'); end if;
        return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ',$b$]]);
-- Subpudratchi prorabi HAJMNI ko'radi, NARXNI emas (egasi qarori 2026-12-31). Rol ro'yxati o'zgarmaydi: prorabdagi narx.read faqat kompaniyaning o'z obyektida kuchda;
-- begona (bosh pudratchi) obyekti va kelishuvdan tug'ilgan oyna obyektda financial.read kerak - rahbar uni xodimga alohida ruxsat bilan ocha oladi. Obyekt noma'lum = yopiq.
create or replace function public._t2_sub_pul_korinadi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) and (
       public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read')
    or not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and lower(a.rol) = 'prorab')
    or (exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id)
        and not exists (select 1 from public.t2_sub_qamrov m where m.oyna_obyekt_id = p_obyekt_id)))
$$;
revoke all on function public._t2_sub_pul_korinadi_v1(bigint, bigint, bigint) from public, anon, authenticated, service_role;

select pg_temp.sub_yama('public.t2_sub_boshqaruv_v1(bigint,bigint,bigint)', array[
  array[$a$'smeta_narx', q.narx,$a$, $b$'smeta_narx', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then q.narx end, 'narx_yopiq', not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, p_obyekt_id),$b$]]);
select pg_temp.sub_yama('public.t2_sub_boshqaruv_v1(bigint,bigint,bigint)', array[
  array[$a$'narx', t.narx, 'qqs_foiz'$a$, $b$'narx', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then t.narx end, 'qqs_foiz'$b$]]);
select pg_temp.sub_yama('public.t2_sub_oy_xulosa_v1(bigint,bigint,date,bigint)', array[
  array[$a$'summa_qqs_siz', case when c.qator_soni > 0 and not c.narxsiz then$a$, $b$'summa_qqs_siz', case when c.qator_soni > 0 and not c.narxsiz and public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, s.obyekt_id) then$b$]]);
select pg_temp.sub_yama('public.t2_sub_tolov_holati_v1(bigint,bigint)', array[
  array[$a$then z.e else z.e || jsonb_build_object('tolangan', null) end order by z.n)$a$, $b$then z.e
                 -- Shartnoma ma'lum va to'lov yozuvi umuman yo'q = 0 (qarz to'liq). Yozuv bor-u summasi noma'lum bo'lsa NULL qoladi.
                 || case when z.e->>'shartnoma_id' is not null and z.e->>'tolangan' is null and not exists (select 1 from public.t2_tolov tl
                           where tl.kompaniya_id = s.kompaniya_id and tl.shartnoma_id = (z.e->>'shartnoma_id')::bigint and tl.holat <> 'bekor') then '{"tolangan": 0}'::jsonb else '{}'::jsonb end
               else z.e || jsonb_build_object('tolangan', null) end
      || case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, s.obyekt_id) then '{}'::jsonb else '{"ruxsat": false, "jami_qqs_siz": null, "shartnoma_id": null, "shartnoma_qabul_qqs_siz": null, "tolangan": null}'::jsonb end order by z.n)$b$]]);
select pg_temp.sub_yama('public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$  if (v->>'ok') is distinct from 'true' then return v; end if;$a$, $b$  if (v->>'ok') is distinct from 'true' then return v; end if;
  -- Subpudrat akti nusxasida qator narxi va jami bor: narx ruxsati yo'q xodimga berilmaydi.
  if v->'taqdim'->>'resurs' = 'sub_akt' and not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, (select x.obyekt_id from public.t2_tomon_taqdim x where x.id = p_taqdim_id)) then
    return jsonb_set(jsonb_set(v, '{taqdim,summa}', 'null'::jsonb), '{taqdim,snapshot}', (coalesce(v->'taqdim'->'snapshot', '{}'::jsonb) - 'jami_qqs_siz') || jsonb_build_object('qatorlar',
      (select coalesce(jsonb_agg(z.e - 'narx' order by z.n), '[]'::jsonb) from jsonb_array_elements(coalesce(v->'taqdim'->'snapshot'->'qatorlar', '[]'::jsonb)) with ordinality z(e, n))));
  end if;$b$]]);
select pg_temp.sub_yama('public.t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer)', array[
  array[$a$then z.e || jsonb_build_object('summa', null) else z.e end order by z.n), '[]'::jsonb)$a$, $b$then z.e || jsonb_build_object('summa', null)
                                 when q.resurs = 'sub_akt' and not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, q.obyekt_id) then z.e || jsonb_build_object('summa', null) else z.e end order by z.n), '[]'::jsonb)$b$]]);
select pg_temp.sub_yama('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)', array[
  array[$a$case when v_pul then t.summa end, t.vaqt$a$, $b$case when v_pul and (t.resurs <> 'sub_akt' or public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, t.obyekt_id)) then t.summa end, t.vaqt$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');$a$, $b$perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, (select x.obyekt_id from public.t2_sub_qamrov x where x.id = p_qamrov_id)) then
    return jsonb_build_object('ok', false, 'code', 'PUL_YOPIQ', 'error', 'Narxlarni ko''rishga ruxsatingiz yo''q');
  end if;$b$]]);
select pg_temp.sub_yama('public.t2_sub_akt_royxat_v1(bigint,bigint,text)', array[
  array[$a$'jami_qqs_siz', coalesce(s.summa_qqs_siz, case when j.narxsiz = 0 then j.jami end)$a$, $b$'f2_dan', s.f2_akt_id is not null, 'jami_qqs_siz', case when (v_pul->>(s.obyekt_id::text))::boolean then coalesce(s.summa_qqs_siz, case when j.narxsiz = 0 then j.jami end) end$b$]]);
select pg_temp.sub_yama('public.t2_sub_akt_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$'narx', coalesce(l.narx, t.narx), 'topshirilgan_hajm'$a$, $b$'narx', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, a.obyekt_id) then coalesce(l.narx, t.narx) end, 'topshirilgan_hajm'$b$]]);
select pg_temp.sub_yama('public.t2_sub_akt_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$'jami_qqs_siz', coalesce(a.summa_qqs_siz, case when v_narxsiz = 0 then v_jami end)$a$, $b$'jami_qqs_siz', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, a.obyekt_id) then coalesce(a.summa_qqs_siz, case when v_narxsiz = 0 then v_jami end) end$b$]]);

-- 3a. Ulgurji summa smeta PULIGA mutanosib bo'linadi (ekrandagi va'da). Ish (bl) qatorida narx yo'q: puli resurslarida, shuning uchun ilgari HAJM bo'yicha bo'linardi.
--     Qoida t2_sub_qamrov_hisob_v1 bilan bir xil: faol barglar summasi. narxsiz = puli noma'lum resurslar soni (0 emas, alohida aytiladi).
create or replace function public._t2_sub_ish_smeta_v1(p_qator_id bigint, out birlik numeric, out narxsiz integer)
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive d(id) as (
    select p_qator_id union all select x.id from d join public.t2_qator x on x.ota_id = d.id and x.versiya_holat = 'faol'
  ), b as (
    select b.hajm, b.summa from d join public.t2_qator b on b.id = d.id and b.versiya_holat = 'faol'
     where not exists (select 1 from public.t2_qator c where c.ota_id = b.id and c.versiya_holat = 'faol')
  )
  select coalesce(q.narx, (select sum(b.summa) from b) / nullif(q.hajm, 0)),
         case when q.narx is null then (select count(*)::integer from b where b.summa is null and coalesce(b.hajm, 0) <> 0) else 0 end
    from public.t2_qator q where q.id = p_qator_id
$$;
comment on function public._t2_sub_ish_smeta_v1(bigint) is 'versiya: faqat faol smeta qatorlari (versiya_holat = faol).';
revoke all on function public._t2_sub_ish_smeta_v1(bigint) from public, anon, authenticated, service_role;

select pg_temp.sub_yama('public.t2_sub_topshir_v1(bigint,bigint,bigint,bigint,jsonb,bigint,bigint,numeric,numeric)', array[
  array[$a$  -- 2-o'tish: yozish$a$, $b$  alter table _t2_sub_kir add column birlik numeric, add column narxsiz integer;
  if p_umumiy_summa is not null then
    update _t2_sub_kir k set (birlik, narxsiz) = (select z.birlik, z.narxsiz from public._t2_sub_ish_smeta_v1(k.qator_id) z);
    -- Bir ishning smeta puli ma'lum, boshqasiniki umuman noma'lum: noma'lumi 0 so'm olib qolmasin.
    if exists (select 1 from _t2_sub_kir where birlik > 0) and exists (select 1 from _t2_sub_kir where birlik is null) then
      return jsonb_build_object('ok', false, 'code', 'SMETA_NARXI_YOQ', 'error', 'Ba''zi ishlarning smeta narxi yo''q: ulgurji summani bo''lib bo''lmaydi. Ularga narxni alohida yozing',
        'qatorlar', (select jsonb_agg(jsonb_build_object('qator_id', k.qator_id, 'sabab', 'SMETA_NARXI_YOQ') order by k.qator_id) from _t2_sub_kir k where k.birlik is null));
    end if;
  end if;

  -- 2-o'tish: yozish$b$],
  array[$a$select sum(coalesce(q.narx, 0) * t.hajm), sum(t.hajm), count(*) into$a$, $b$select sum(coalesce(k.birlik, 0) * t.hajm), sum(t.hajm), count(*) into$b$],
  array[$a$case when v_sw > 0 then coalesce(q.narx, 0) * t.hajm else t.hajm end as w$a$, $b$case when v_sw > 0 then coalesce(k.birlik, 0) * t.hajm else t.hajm end as w$b$],
  array[$a$'grant_yaratildi', v_grant, 'sub_kompaniya_id', v_sub)$a$, $b$'grant_yaratildi', v_grant, 'sub_kompaniya_id', v_sub)
    || case when p_umumiy_summa is null then '{}'::jsonb else jsonb_build_object('taqsim', case when v_sw > 0 then 'smeta' else 'hajm' end,
         'narxsiz_ish', (select count(*) from _t2_sub_kir k where k.narxsiz > 0)) end$b$]]);

-- 4. Zanjir ko'rinishi. Daraja raqami faqat bosh pudratchining o'ziga: pastdagilar yuqorida nechta kompaniya borligini bilmaydi.

create or replace function public.t2_sub_zanjir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  a public.t2_tomon_aloqa; n record; u public.t2_sub_topshiriq; c public.t2_sub_topshiriq; v_u jsonb; v_ochiq boolean; v_past jsonb; v_b jsonb;
  v_pastga numeric; v_pq numeric; v_pk numeric; v_yq numeric; v_ber numeric; v_out jsonb := '[]'::jsonb; v_soni integer := 0;
  v_kod text; v_nom text; v_birlik text; v_meniki boolean; v_oz numeric; v_yk numeric; v_pul boolean;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or (a.taklif_kompaniya_id is distinct from p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  for n in
    -- O'z qatorim: oyna qatori (kelishuv), bosh pudratchida o'z smeta qatori, eski (oynasiz) topshiriqda topshirilgan qator.
    -- Yuqori bo'g'in: ota bog'i yoki shu qatorni oyna qilib bergan kelishuv.
    select distinct z.yuqori_id, z.qator_id, z.obyekt_id, z.oyna from (
      select t.id as yuqori_id, coalesce(t.oyna_qator_id, t.qator_id) as qator_id, coalesce(m.oyna_obyekt_id, t.obyekt_id) as obyekt_id, t.oyna_qator_id is not null as oyna
        from public.t2_sub_topshiriq t left join public.t2_sub_qamrov m on m.id = t.qamrov_id
       where t.aloqa_id = p_aloqa_id and t.holat = 'faol' and t.sub_kompaniya_id = p_kompaniya_id
      union all
      select coalesce(t.ota_topshiriq_id, y.id), t.qator_id, t.obyekt_id, t.ota_topshiriq_id is null and y.id is not null
        from public.t2_sub_topshiriq t
        left join lateral (select x.id from public.t2_sub_topshiriq x where t.ota_topshiriq_id is null and x.oyna_qator_id = t.qator_id
                             and x.sub_kompaniya_id = p_kompaniya_id and x.holat = 'faol' order by x.id desc limit 1) y on true
       where t.aloqa_id = p_aloqa_id and t.holat = 'faol' and t.kompaniya_id = p_kompaniya_id) z
     order by 2, 1 limit 300
  loop
    v_u := null; v_ochiq := false; v_ber := null; v_yq := null; v_yk := null;
    v_meniki := exists (select 1 from public.t2_obyekt o where o.id = n.obyekt_id and o.kompaniya_id = p_kompaniya_id);
    v_oz := case when v_meniki then public._t2_sub_gc_fakt(n.qator_id) end;
    if n.yuqori_id is not null then
      select * into u from public.t2_sub_topshiriq where id = n.yuqori_id;
      v_ochiq := found and u.sub_kompaniya_id = p_kompaniya_id and public._t2_sub_zanjir_yuqori_ochiq(p_kompaniya_id, u.id);
      if v_ochiq then
        v_u := public._t2_sub_zanjir_bogin(u, p_kompaniya_id);
        v_ber := u.hajm; v_yq := (v_u->>'qabul_hajm')::numeric; v_yk := (v_u->>'kutilayotgan_hajm')::numeric;
        v_pul := public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, u.obyekt_id);
        v_u := v_u || jsonb_build_object('narx_yopiq', not v_pul, 'daraja', null) || case when v_pul then '{}'::jsonb else '{"narx": null, "qabul_summa_qqs_siz": null}'::jsonb end;
      end if;
    elsif v_meniki then
      v_ochiq := true;
      select coalesce(sum(aq.hajm), 0) into v_yq from public.t2_akt_qator aq join public.t2_akt k on k.id = aq.akt_id
       where aq.qator_id = n.qator_id and k.kompaniya_id = p_kompaniya_id and k.tur = 'f2' and k.holat = 'tasdiqlangan';
    else
      continue;  -- ildiz, lekin obyekt aktorniki emas: ko'rsatilmaydi
    end if;
    v_past := '[]'::jsonb; v_pastga := 0; v_pq := 0; v_pk := 0;
    for c in
      select * from public.t2_sub_topshiriq x
       where x.holat = 'faol' and x.kompaniya_id = p_kompaniya_id
         and (x.ota_topshiriq_id = n.yuqori_id or (x.ota_topshiriq_id is null and x.qator_id = n.qator_id))
       order by x.id
    loop
      v_b := public._t2_sub_zanjir_bogin(c, p_kompaniya_id);
      v_pul := public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, c.obyekt_id);
      v_past := v_past || jsonb_build_array(v_b || jsonb_build_object('narx_yopiq', not v_pul, 'daraja', case when n.yuqori_id is null then 1 end)
        || case when v_pul then '{}'::jsonb else '{"narx": null, "qabul_summa_qqs_siz": null}'::jsonb end);
      v_pastga := v_pastga + c.hajm; v_pq := v_pq + (v_b->>'qabul_hajm')::numeric; v_pk := v_pk + (v_b->>'kutilayotgan_hajm')::numeric;
    end loop;
    if v_u is null and jsonb_array_length(v_past) = 0 then continue; end if;
    v_soni := v_soni + 1;
    select q.kod, q.nom, q.birlik into v_kod, v_nom, v_birlik from public.t2_qator q where q.id = n.qator_id;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'qator_id', n.qator_id, 'obyekt_id', n.obyekt_id,
      'obyekt_nom', (select nom from public.t2_obyekt where id = n.obyekt_id),
      'kod', v_kod, 'nom', v_nom, 'birlik', v_birlik,
      'men_daraja', case when n.yuqori_id is null then 0 end,
      'ildiz', n.yuqori_id is null, 'oyna', n.oyna, 'yuqori_yopiq', n.yuqori_id is not null and not v_ochiq,
      'yuqori', v_u, 'pastki', v_past,
      'hisob', jsonb_build_object(
        'berilgan', v_ber, 'pastga', v_pastga, 'ozimda', v_ber - v_pastga,
        'yuqoriga_qabul', v_yq, 'yuqoriga_manba', case when n.yuqori_id is null then 'f2' else 'sub_akt' end,
        'pastdan_qabul', v_pq, 'pastda_kutilmoqda', v_pk, 'farq', v_yq - v_pq,
        -- O'z kuchim bilan bajarilgan + pastdan qabul qilingan - yuqoriga o'tgan (qabul va kutilayotgan). NULL = noma'lum.
        'oz_fakt', v_oz, 'yuqoriga_kutilmoqda', v_yk,
        'yuborishga_tayyor', v_oz + v_pq - v_yq - case when n.yuqori_id is null then 0 else v_yk end)));
  end loop;
  return jsonb_build_object('ok', true, 'aloqa_id', p_aloqa_id, 'max_daraja', public._t2_sub_zanjir_max_daraja(), 'tugunlar', v_out);
end $$;

-- 5. Subpudratchining ishlari
create or replace function public.t2_sub_ishlarim_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; v_pul boolean; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  v_pul := public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, null);
  select coalesce(jsonb_agg(r order by (r->>'obyekt_id')::bigint, (r->>'tartib')::integer, (r->>'id')::bigint), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'id', t.id, 'aloqa_id', t.aloqa_id, 'gc_kompaniya_id', t.kompaniya_id, 'gc_nom', k.nom, 'obyekt_id', t.obyekt_id, 'obyekt_nom', o.nom,
      'tartib', q.tartib, 'kod', q.kod, 'nom', q.nom, 'birlik', q.birlik,
      'hajm', t.hajm, 'narx', case when v_pul then t.narx end, 'narx_yopiq', not v_pul, 'qqs_foiz', t.qqs_foiz,
      -- Kelishuvdan kelgan ish: hajm oyna obyektning fakt jurnalida yoziladi (mening ma'lumotim), akt F-2 dan yuboriladi.
      'qamrov_id', t.qamrov_id, 'oyna_obyekt_id', m.oyna_obyekt_id, 'oyna_qator_id', t.oyna_qator_id,
      'fakt_hajm', case when t.oyna_qator_id is not null then f.jami end, 'bugun_hajm', case when t.oyna_qator_id is not null then f.bugun end,
      'pastga_hajm', case when t.oyna_qator_id is not null then (select coalesce(sum(p.hajm), 0) from public.t2_sub_topshiriq p
                            where p.qator_id = t.oyna_qator_id and p.kompaniya_id = p_kompaniya_id and p.holat = 'faol') end,
      'qabul_hajm', (select coalesce(sum(l.hajm), 0) from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id where l.topshiriq_id = t.id and s.holat = 'qabul'),
      'kutilayotgan_hajm', (select coalesce(sum(l.hajm), 0) from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id where l.topshiriq_id = t.id and s.holat = 'yuborilgan'),
      'qoralama_hajm', (select coalesce(sum(l.hajm), 0) from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id where l.topshiriq_id = t.id and s.holat in ('qoralama', 'tuzatish'))) as r
      from public.t2_sub_topshiriq t
      join public.t2_qator q on q.id = t.qator_id
      join public.t2_kompaniya k on k.id = t.kompaniya_id
      join public.t2_obyekt o on o.id = t.obyekt_id
      left join public.t2_sub_qamrov m on m.id = t.qamrov_id
      left join lateral (select coalesce(sum(aq.hajm), 0) as jami, coalesce(sum(aq.hajm) filter (where a.sana = v_bugun
                             -- Pastdagi subpudratchidan qabul qilingan akt fakti prorabning bugungi yozuvi emas (u qabul kuni sanasi bilan tushadi).
                             and not exists (select 1 from public.t2_sub_akt sa where sa.fakt_akt_id = a.id)), 0) as bugun
                           from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                          where aq.qator_id = t.oyna_qator_id and a.tur = 'fakt' and a.holat is distinct from 'bekor') f on t.oyna_qator_id is not null
     where t.sub_kompaniya_id = p_kompaniya_id and t.holat = 'faol'
       and public.t2_tomon_ruxsat_bor(p_kompaniya_id, t.kompaniya_id, 'sub_ish', 'korish', t.obyekt_id)
     limit 500) z;
  return jsonb_build_object('ok', true, 'ishlar', v);
end $$;

-- 5a. Avans zachoti (egasi qarori 2026-12-31): har qabul qilingan aktdan shartnomadagi foiz bo'yicha, avans qoldig'idan oshmasdan ayiriladi (tiyingacha).
--     QORALAMADAGI TANLOV (egasidan so'raladi): ayirma akt qabul qilingan paytda muhrlanadi va faqat shu kungacha berilgan avans olinadi. Keyin berilgan avans, almashgan foiz,
--     keyin qabul qilingan oldingi oyning akti yoki topshiriqning boshqa shartnomaga o'tishi qabul qilingan aktni o'zgartirmaydi.
-- 5b. Foiz muhri: foiz almashganda eski (ma'lum) qiymat shu shartnomaning qabul qilingan aktlariga yoziladi. Foiz ilgari yozilmagan bo'lsa (NULL) muhr yo'q:
--     birinchi kiritilgan foiz eski aktlarga ham kuchga kiradi (noma'lum -> ma'lum), keyingi almashishda muhrlanadi.
alter table public.t2_sub_akt add column if not exists muhr_ushlanma_foiz numeric, add column if not exists muhr_avans_foiz numeric,
  add column if not exists muhr_vaqt timestamptz, add column if not exists muhr_shartnoma_id bigint, add column if not exists muhr_zachet numeric;
comment on column public.t2_sub_akt.muhr_ushlanma_foiz is 'Shartnoma ushlanma foizi almashgan paytdagi eski qiymat; NULL = muhr yo''q, shartnomaning hozirgi foizi.';
comment on column public.t2_sub_akt.muhr_avans_foiz is 'Shartnoma avans zachoti foizi almashgan paytdagi eski qiymat; NULL = muhr yo''q, shartnomaning hozirgi foizi.';
comment on column public.t2_sub_akt.muhr_vaqt is 'Akt qabul qilingan vaqt: avans zachoti tartibi va qaysi avans hisobga olinishi shundan.';
comment on column public.t2_sub_akt.muhr_shartnoma_id is 'Akt qabul qilinganda qaysi shartnomaga yozilgani; NULL = o''shanda shartnoma yo''q edi, topshiriqning hozirgi shartnomasi.';
comment on column public.t2_sub_akt.muhr_zachet is 'Qabulda ayirilgan avans (QQS bilan); NULL = hali noma''lum (foiz yoki summa yozilmagan), 0 emas.';

-- Aktning shartnomasi: muhr, bo'lmasa qatorlardagi yagona shartnoma.
create or replace function public._t2_sub_akt_shartnoma_v1(p_sub_akt_id bigint) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select a.muhr_shartnoma_id from public.t2_sub_akt a where a.id = p_sub_akt_id),
    (select case when count(distinct t.shartnoma_id) = 1 and bool_and(t.shartnoma_id is not null) then max(t.shartnoma_id) end
       from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id where l.sub_akt_id = p_sub_akt_id))
$$;

-- Akt jami QQS bilan: saqlangan qiymat yoki qabulda yozilgan qarz asosi (yangi QQS formulasi yo'q). Hamma narxi ma'lum va jami aynan 0 bo'lgan akt = 0 (qarz asosi yozilmaydi), noma'lum emas.
create or replace function public._t2_sub_akt_qqs_bilan_v1(p_sub_akt_id bigint) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(s.summa_qqs_bilan, (select q.summa from public.t2_qarz_asos q where q.kompaniya_id = s.kompaniya_id and q.operation_id = md5('sub_akt_qarz:' || s.id::text)::uuid and q.holat = 'faol'),
                  (select 0::numeric from public.t2_sub_akt_qator l where l.sub_akt_id = s.id having count(*) > 0 and bool_and(l.narx is not null) and sum(l.hajm * l.narx) = 0))
    from public.t2_sub_akt s where s.id = p_sub_akt_id
$$;

-- Shartnoma bo'yicha p_kun gacha berilgan sof avans (NULL kun = hammasi). jami NULL = noma'lum, sababi bilan.
--   Aktga bog'lanmagan qaytarim: shu paytgacha avansdan boshqa to'lov bo'lmagan bo'lsa u faqat avansdan qaytgan bo'lishi mumkin va ayiriladi.
--   Oddiy to'lov ham bo'lgan bo'lsa qaysi biridan qaytgani yozuvdan bilinmaydi, taxmin qilinmaydi.
create or replace function public._t2_sub_avans_bor_v1(p_kompaniya_id bigint, p_shartnoma_id bigint, p_kun date)
returns table(soni bigint, jami numeric, sabab text)
language sql stable security definer set search_path = public, pg_temp as $$
  with t as (select x.tur, x.sana, x.summa, x.sub_akt_id from public.t2_tolov x
              where x.shartnoma_id = p_shartnoma_id and x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor' and (p_kun is null or x.sana <= p_kun)),
  a as (select count(*) as soni, case when count(*) = count(t.summa) then sum(t.summa) end as jami from t where t.tur = 'avans'),
  q as (select coalesce(sum(abs(r.summa)), 0) as jami,
               coalesce(bool_or(r.summa is null or exists (select 1 from t o where o.tur = 'tolov' and o.sana <= r.sana)
                                or not exists (select 1 from t o where o.tur = 'avans' and o.sana <= r.sana)), false) as bogsiz
          from t r where r.tur = 'qaytarim' and r.sub_akt_id is null)
  select a.soni, case when a.soni > 0 and not q.bogsiz then a.jami - q.jami end,
         case when a.soni = 0 then 'AVANS_YOQ' when a.jami is null then 'AVANS_SUMMA_NOMALUM' when q.bogsiz then 'QAYTARIM_BOGSIZ' end
    from a cross join q
$$;

-- Har akt bitta qator (qabul qilingan tartibda); oxirgi qator (sub_akt_id = NULL) - shartnoma qoldig'i.
create or replace function public._t2_sub_avans_zachet_v1(p_kompaniya_id bigint, p_shartnoma_id bigint)
returns table(sub_akt_id bigint, baza_qqs_bilan numeric, zachet_qqs_bilan numeric, qoldiq_qqs_bilan numeric, sabab text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_shartnoma; r record; b record; h record; v_jami numeric := 0; v_nomalum boolean := false; v_foiz numeric; v_rf numeric; v_chek numeric; v_kun date;
begin
  select * into s from public.t2_shartnoma x where x.id = p_shartnoma_id and x.kompaniya_id = p_kompaniya_id;
  if not found then return; end if;
  select * into h from public._t2_sub_avans_bor_v1(p_kompaniya_id, p_shartnoma_id, null);
  for r in
    select a.id, a.muhr_avans_foiz, a.muhr_ushlanma_foiz, a.muhr_zachet, (coalesce(a.muhr_vaqt, a.yangilandi) at time zone 'Asia/Tashkent')::date as kun,
           coalesce(a.summa_qqs_siz, (select sum(l.hajm * l.narx) from public.t2_sub_akt_qator l where l.sub_akt_id = a.id)) as qqs_siz
      from public.t2_sub_akt a
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'qabul' and public._t2_sub_akt_shartnoma_v1(a.id) = p_shartnoma_id
     order by coalesce(a.muhr_vaqt, a.yangilandi), a.id
  loop
    sub_akt_id := r.id; baza_qqs_bilan := public._t2_sub_akt_qqs_bilan_v1(r.id); zachet_qqs_bilan := null; sabab := null;
    v_foiz := coalesce(r.muhr_avans_foiz, s.avans_zachet_foiz); v_rf := coalesce(r.muhr_ushlanma_foiz, s.retention_foiz);
    -- Avans aktdan ushlanma chegirilgandan keyin qolgan summadan oshmaydi: «to'lanadi» manfiy bo'lmaydi.
    v_chek := greatest(baza_qqs_bilan - coalesce(case when coalesce(s.retention_baza, 'f2_ustamali') = 'f2_ustamali' then public._t2_pul_yaxlit_v1(r.qqs_siz * v_rf / 100) end, 0), 0);
    if v_kun is distinct from r.kun then select * into b from public._t2_sub_avans_bor_v1(p_kompaniya_id, p_shartnoma_id, r.kun); v_kun := r.kun; end if;
    if r.muhr_zachet is not null then
      -- Muhr o'zgarmaydi; faqat avansning o'zi bekor qilinsa yoki qaytarilsa, yo'q puldan ayirma ham qolmaydi.
      zachet_qqs_bilan := greatest(least(r.muhr_zachet, v_chek, case when h.soni = 0 then 0 when not v_nomalum then h.jami - v_jami end), 0);
    elsif b.soni = 0 then zachet_qqs_bilan := 0; -- shu aktgacha avans berilmagan
    elsif b.sabab is not null then sabab := b.sabab;
    elsif not v_nomalum and b.jami - v_jami <= 0 then zachet_qqs_bilan := 0; -- avans tugagan, foiz kerak emas
    elsif v_foiz is null then sabab := 'ZACHET_FOIZ_NOMALUM';
    elsif v_nomalum then sabab := 'AVANS_QOLDIQ_NOMALUM';
    elsif baza_qqs_bilan is null then sabab := 'AKT_SUMMA_NOMALUM';
    else zachet_qqs_bilan := greatest(least(public._t2_pul_yaxlit_v1(baza_qqs_bilan * v_foiz / 100), v_chek, b.jami - v_jami, h.jami - v_jami), 0);
    end if;
    if zachet_qqs_bilan is null then v_nomalum := true; else v_jami := v_jami + zachet_qqs_bilan; end if;
    qoldiq_qqs_bilan := case when not v_nomalum then b.jami - v_jami end;
    return next;
  end loop;
  sub_akt_id := null; baza_qqs_bilan := null; zachet_qqs_bilan := null; qoldiq_qqs_bilan := case when not v_nomalum then h.jami - v_jami end; sabab := h.sabab;
  return next;
end $$;

-- Ma'lum bo'lgan ayirmalarni muhrlaydi. Noma'lumi muhrsiz qoladi: sababi yo'qolgach (foiz, summa yozilgach) shu qoida bilan muhrlanadi.
create or replace function public._t2_sub_avans_muhrla_v1(p_kompaniya_id bigint, p_shartnoma_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_shartnoma_id is null then return; end if;
  -- Bir shartnomaning ikki akti bir vaqtda qabul qilinsa ikkalasi bitta qoldiqni olmasin.
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_avans:' || p_shartnoma_id::text, 0));
  update public.t2_sub_akt a set muhr_zachet = z.zachet_qqs_bilan, muhr_shartnoma_id = p_shartnoma_id
    from public._t2_sub_avans_zachet_v1(p_kompaniya_id, p_shartnoma_id) z
   where a.id = z.sub_akt_id and a.muhr_zachet is null and z.zachet_qqs_bilan is not null;
end $$;

create or replace function public._t2_sub_akt_qabul_muhr() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.holat = 'qabul' then
    update public.t2_sub_akt set muhr_vaqt = clock_timestamp(), muhr_shartnoma_id = public._t2_sub_akt_shartnoma_v1(new.id) where id = new.id;
    perform public._t2_sub_avans_muhrla_v1(new.kompaniya_id, public._t2_sub_akt_shartnoma_v1(new.id));
  else
    update public.t2_sub_akt set muhr_vaqt = null, muhr_shartnoma_id = null, muhr_zachet = null, muhr_avans_foiz = null, muhr_ushlanma_foiz = null where id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists t2_sub_akt_qabul_muhr on public.t2_sub_akt;
create trigger t2_sub_akt_qabul_muhr after update of holat on public.t2_sub_akt for each row
  when (old.holat is distinct from new.holat and (old.holat = 'qabul' or new.holat = 'qabul')) execute function public._t2_sub_akt_qabul_muhr();

create or replace function public._t2_sub_foiz_muhr() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.t2_sub_akt a
     set muhr_ushlanma_foiz = case when new.retention_foiz is distinct from old.retention_foiz then coalesce(a.muhr_ushlanma_foiz, old.retention_foiz) else a.muhr_ushlanma_foiz end,
         muhr_avans_foiz = case when new.avans_zachet_foiz is distinct from old.avans_zachet_foiz then coalesce(a.muhr_avans_foiz, old.avans_zachet_foiz) else a.muhr_avans_foiz end
   where a.kompaniya_id = old.kompaniya_id and a.holat = 'qabul' and public._t2_sub_akt_shartnoma_v1(a.id) = old.id;
  perform public._t2_sub_avans_muhrla_v1(old.kompaniya_id, old.id);
  return null;
end $$;
drop trigger if exists t2_sub_foiz_muhr on public.t2_shartnoma;
create trigger t2_sub_foiz_muhr after update of retention_foiz, avans_zachet_foiz on public.t2_shartnoma for each row
  when (old.retention_foiz is distinct from new.retention_foiz or old.avans_zachet_foiz is distinct from new.avans_zachet_foiz) execute function public._t2_sub_foiz_muhr();
revoke all on function public._t2_sub_akt_shartnoma_v1(bigint), public._t2_sub_akt_qqs_bilan_v1(bigint), public._t2_sub_avans_bor_v1(bigint, bigint, date), public._t2_sub_avans_zachet_v1(bigint, bigint),
  public._t2_sub_avans_muhrla_v1(bigint, bigint), public._t2_sub_akt_qabul_muhr(), public._t2_sub_foiz_muhr() from public, anon, authenticated, service_role;

-- Ilgari qabul qilingan aktlar: qabul vaqti qarordan, shartnoma qabulda yozilgan qarz asosi yoki xarajatdan.
update public.t2_sub_akt a
   set muhr_vaqt = coalesce((select q.qaror_vaqti from public.t2_tomon_taqdim q where q.id = a.taqdim_id and q.holat = 'qabul'), a.yangilandi),
       muhr_shartnoma_id = coalesce((select q.shartnoma_id from public.t2_qarz_asos q where q.kompaniya_id = a.kompaniya_id and q.operation_id = md5('sub_akt_qarz:' || a.id::text)::uuid limit 1),
                                    (select x.shartnoma_id from public.t2_xarajat x where x.id = a.xarajat_id))
 where a.holat = 'qabul' and a.muhr_vaqt is null;
select public._t2_sub_avans_muhrla_v1(z.kompaniya_id, z.sh) from (
  select distinct a.kompaniya_id, public._t2_sub_akt_shartnoma_v1(a.id) as sh from public.t2_sub_akt a where a.holat = 'qabul') z where z.sh is not null;

select pg_temp.sub_yama('public._t2_akt_hisob_v1(bigint,jsonb,jsonb,jsonb)', array[
  -- Har akt o'z foizida: muhr bo'lsa o'sha, aks holda shartnomaniki (buyurtmachi tomoni o'zgarmaydi).
  array[$a$  v_ret_jami numeric; v_ret_nomalum int;$a$, $b$  v_rf numeric; v_af numeric; v_zm jsonb; v_ret_jami numeric; v_ret_nomalum int;$b$],
  -- Zachet shartnoma bo'yicha bir marta hisoblanadi (har aktda qayta emas).
  array[$a$    v_akt := '[]'::jsonb; v_ret_jami := 0;$a$, $b$    v_zm := case when not v_debitor and v_av_soni > 0 then
      (select jsonb_object_agg(coalesce(z.sub_akt_id, 0)::text, to_jsonb(z)) from public._t2_sub_avans_zachet_v1(p_kompaniya_id, v_sh) z) end;
    v_akt := '[]'::jsonb; v_ret_jami := 0;$b$],
  array[$a$      v_ret := case when s.retention_foiz is not null and v_baza is not null then v_baza * s.retention_foiz / 100 end;
      v_ret_holat := case when s.retention_foiz is null then 'nomalum'
                          when s.retention_foiz = 0 then 'yoq'$a$, $b$      v_rf := s.retention_foiz; v_af := s.avans_zachet_foiz;
      if not v_debitor then
        select coalesce(x.muhr_ushlanma_foiz, v_rf), coalesce(x.muhr_avans_foiz, v_af) into v_rf, v_af from public.t2_sub_akt x where x.id = (e->>'id')::bigint;
      end if;
      v_ret := case when v_rf is not null and v_baza is not null then v_baza * v_rf / 100 end;
      v_ret_holat := case when v_rf is null then 'nomalum'
                          when v_rf = 0 then 'yoq'$b$],
  array[$a$'foiz', s.retention_foiz, 'summa', v_ret,$a$, $b$'foiz', v_rf, 'summa', v_ret,$b$],
  array[$a$'foiz', s.avans_zachet_foiz, 'summa_qqs_bilan', v_z,$a$, $b$'foiz', v_af, 'summa_qqs_bilan', v_z,$b$],
  array[$a$      elsif not v_debitor then
        v_z_sabab := 'KREDITOR_DARAJA_MOS_EMAS'; v_qoldiq := null;$a$, $b$      elsif not v_debitor then
        -- Subpudratchi: akt jami QQS bilan (avans ham QQS bilan), hisob shartnomaning HAMMA qabul qilingan aktidan - filtr yoki ro'yxat chegarasi balansga ta'sir qilmaydi.
        v_z_sabab := case when v_zm ? (e->>'id') then v_zm->(e->>'id')->>'sabab' else 'AKT_SUMMA_NOMALUM' end;
        v_zb := (v_zm->(e->>'id')->>'baza_qqs_bilan')::numeric; v_z := (v_zm->(e->>'id')->>'zachet_qqs_bilan')::numeric; v_qoldiq := (v_zm->(e->>'id')->>'qoldiq_qqs_bilan')::numeric;$b$],
  array[$a$    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'shartnoma_id', v_sh, 'raqam', s.raqam,$a$, $b$    if not v_debitor and v_av_soni > 0 then
      select coalesce(sum((z.value->>'zachet_qqs_bilan')::numeric), 0), count(*) filter (where z.value->>'zachet_qqs_bilan' is null)
        into v_z_jami, v_z_nomalum from jsonb_each(v_zm) z where z.key <> '0';
      v_qoldiq := (v_zm->'0'->>'qoldiq_qqs_bilan')::numeric;
    end if;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'shartnoma_id', v_sh, 'raqam', s.raqam,$b$]]);

-- 6. Hisob-kitob (ikki tomon)
create or replace function public.t2_sub_qamrov_hisob_kitob_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v_bp boolean; v_aktlar jsonb; v_tolangan numeric; v_sabab text; v_h jsonb; v_shart jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, (select x.obyekt_id from public.t2_sub_qamrov x where x.id = p_qamrov_id)) then
    return jsonb_build_object('ok', false, 'code', 'PUL_YOPIQ', 'error', 'Narxlarni ko''rishga ruxsatingiz yo''q');
  end if;
  select * into m from public.t2_sub_qamrov where id = p_qamrov_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  v_bp := found and m.kompaniya_id = p_kompaniya_id;
  if not found or (not v_bp and not exists (select 1 from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.holat <> 'qoralama')) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Qamrov topilmadi');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'oy', s.oy, 'raqam', s.raqam, 'holat', s.holat, 'taqdim_id', s.taqdim_id,
           -- Jami faqat saqlangan qiymat; saqlanmagan aktda qatorlar beriladi, jamlash mijoz hisob-yadrosida (SQL da yangi QQS formulasi yo'q).
           'jami_qqs_siz', s.summa_qqs_siz, 'jami_qqs_bilan', s.summa_qqs_bilan,
           'qatorlar', case when s.summa_qqs_bilan is null then (select jsonb_agg(jsonb_build_object('hajm', l.hajm, 'narx', l.narx, 'qqs', t.qqs_foiz) order by l.id)
                         from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id where l.sub_akt_id = s.id) end,
           'qaror_izoh', (select t.qaror_izoh from public.t2_tomon_taqdim t where t.id = s.taqdim_id),
           'muddat', (select min(d.muddat) from public.t2_bux_tolov_muddat d where d.kompaniya_id = s.kompaniya_id and (
                        (d.manba_tur = 'xarajat' and d.manba_id = s.xarajat_id)
                        or (d.manba_tur = 'qarz_ish' and d.manba_id in (select z.id from public.t2_qarz_asos z
                              where z.kompaniya_id = s.kompaniya_id and z.operation_id = md5('sub_akt_qarz:' || s.id::text)::uuid))))
         ) order by s.id), '[]'::jsonb) into v_aktlar
    from public.t2_sub_akt s
   where s.kompaniya_id = m.kompaniya_id and s.sub_kompaniya_id = m.sub_kompaniya_id and s.holat <> 'bekor'
     and (v_bp or s.holat <> 'qoralama')
     and exists (select 1 from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id where l.sub_akt_id = s.id and t.qamrov_id = m.id);

  if not v_bp and not public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'tolov_holati', 'korish', m.obyekt_id) then
    v_sabab := 'RUXSAT_YOQ';
  elsif m.shartnoma_id is null then
    v_sabab := 'SHARTNOMA_YOQ';
  elsif not public._t2_sub_shartnoma_ozimniki(m.shartnoma_id, m.sub_kompaniya_id, m.kompaniya_id)
        or exists (select 1 from public.t2_sub_qamrov o where o.shartnoma_id = m.shartnoma_id and o.id <> m.id and o.holat = 'imzolangan') then
    v_sabab := 'SHARTNOMA_UMUMIY';
  else
    select coalesce(sum(case when tl.tur = 'qaytarim' then -abs(tl.summa) else tl.summa end), 0) into v_tolangan
      from public.t2_tolov tl where tl.kompaniya_id = m.kompaniya_id and tl.holat <> 'bekor' and tl.shartnoma_id = m.shartnoma_id;
  end if;

  -- Har shartnomaning O'Z shartlari: ushlanma va qaytish sanasi mavjud yadroda (_t2_akt_hisob_v1, R1-R3). Noma'lum = NULL + sababi, sof «to'lanadigan» summa yo'q.
  if v_sabab is null then
    v_h := public._t2_akt_hisob_v1(m.kompaniya_id, jsonb_build_array(jsonb_build_object('shartnoma_id', m.shartnoma_id, 'yonalish', 'kreditor')), '[]'::jsonb,
      (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'oy', s.oy, 'obyekt_id', s.obyekt_id, 'shartnoma_id', m.shartnoma_id, 'holat', s.holat,
                'jami_qqs_siz', coalesce(s.summa_qqs_siz, (select sum(l.hajm * l.narx) from public.t2_sub_akt_qator l where l.sub_akt_id = s.id)))), '[]'::jsonb)
         from public.t2_sub_akt s
        where s.holat = 'qabul' and coalesce(public._t2_sub_akt_shartnoma_v1(s.id), m.shartnoma_id) = m.shartnoma_id and s.id in (select (e->>'id')::bigint from jsonb_array_elements(v_aktlar) e)))->0;
    select coalesce(jsonb_agg(e.value || jsonb_build_object(
             'ushlanma', (select jsonb_build_object('foiz', r->'foiz', 'summa_qqs_siz', r->'summa', 'holat', r->'holat', 'qaytarish_sanasi', r->'qaytarish_sanasi', 'sana_sabab', r->'sana_sabab')
                            from jsonb_array_elements(v_h->'aktlar') x cross join lateral (select x.value->'retention' as r) z where (x.value->>'sub_akt_id')::bigint = (e.value->>'id')::bigint),
             'avans_zachet', (select jsonb_build_object('foiz', r->'foiz', 'summa_qqs_bilan', r->'summa_qqs_bilan', 'sabab', r->'sabab')
                            from jsonb_array_elements(v_h->'aktlar') x cross join lateral (select x.value->'avans_zachet' as r) z where (x.value->>'sub_akt_id')::bigint = (e.value->>'id')::bigint),
             'tolangan_aktga_qqs_bilan', (select sum(case when tl.tur = 'qaytarim' then -abs(tl.summa) else tl.summa end) from public.t2_tolov tl
                            where tl.sub_akt_id = (e.value->>'id')::bigint and tl.kompaniya_id = m.kompaniya_id and tl.holat <> 'bekor')) order by e.n), '[]'::jsonb)
      into v_aktlar from jsonb_array_elements(v_aktlar) with ordinality e(value, n);
    -- To'lanadi (QQS bilan) = akt - ushlanma (qaytish vaqti kelgani ushlanmaydi) - avans zachoti. Bittasi noma'lum bo'lsa NULL + sababi.
    select coalesce(jsonb_agg(case when e.value->>'holat' <> 'qabul' then e.value else e.value || jsonb_build_object('tolanadi_qqs_bilan', z.akt - z.ush - z.av,
             'tolanadi_sabab', case when z.boshqa then 'BOSHQA_SHARTNOMA' when z.akt is null then 'AKT_SUMMA_NOMALUM' when z.ush is null then 'USHLANMA_NOMALUM' when z.av is null then e.value->'avans_zachet'->>'sabab' end) end order by e.n), '[]'::jsonb)
      into v_aktlar from jsonb_array_elements(v_aktlar) with ordinality e(value, n)
      cross join lateral (select public._t2_sub_akt_qqs_bilan_v1((e.value->>'id')::bigint) as akt,
             coalesce(public._t2_sub_akt_shartnoma_v1((e.value->>'id')::bigint) <> m.shartnoma_id, false) as boshqa,
             case when e.value->'ushlanma'->>'holat' in ('yoq', 'qaytarish_vaqti') then 0 else public._t2_pul_yaxlit_v1((e.value->'ushlanma'->>'summa_qqs_siz')::numeric) end as ush,
             case when e.value->'avans_zachet'->>'sabab' = 'AVANS_YOQ' then 0 else (e.value->'avans_zachet'->>'summa_qqs_bilan')::numeric end as av) z;
    v_shart := jsonb_build_object('retention_foiz', v_h->'parametr'->'retention_foiz', 'kafolat_oy', v_h->'parametr'->'kafolat_oy', 'avans_zachet_foiz', v_h->'parametr'->'avans_zachet_foiz',
      'retention_jami_qqs_siz', v_h->'retention_jami', 'retention_nomalum_akt', v_h->'retention_nomalum_akt',
      'qaytarish_sanasi', v_h->'qaytarish_sanasi', 'sana_sabab', v_h->'sana_sabab', 'avans_jami_qqs_bilan', v_h->'avans_qqs_bilan', 'avans_soni', v_h->'avans_soni',
      'zachet_jami_qqs_bilan', v_h->'zachet_jami_qqs_bilan', 'zachet_nomalum_akt', v_h->'zachet_nomalum_akt', 'avans_qoldiq_qqs_bilan', v_h->'avans_qoldiq_qqs_bilan',
      'avans_qoldiq_sabab', (select b.sabab from public._t2_sub_avans_bor_v1(m.kompaniya_id, m.shartnoma_id, null) b));
  end if;

  return jsonb_build_object('ok', true, 'tomon', case when v_bp then 'bp' else 'sp' end, 'aktlar', v_aktlar,
    'tolangan', v_tolangan, 'tolov_sabab', v_sabab, 'shartlar', v_shart,
    -- Foizlarni bosh pudratchi shu ekrandan yozadi (mavjud t2_shartnoma_tolov_param_v1): shartnoma va versiyasi faqat unga beriladi.
    'shartnoma', case when v_bp and v_sabab is null then (select jsonb_build_object('id', x.id, 'versiya', x.versiya) from public.t2_shartnoma x where x.id = m.shartnoma_id) end,
    'qk', (select jsonb_build_object('raqam', x.raqam, 'kim_tomon', x.kim_tomon) from public.t2_sub_qamrov_versiya x
            where x.qamrov_id = m.id and x.raqam > m.versiya and x.holat = 'yuborilgan' and m.holat = 'imzolangan' order by x.raqam desc limit 1),
    'bp_xarajat', case when v_bp then m.bp_xarajat end);
end $$;

-- 7. Bir odam ikkala kompaniyada a'zo bo'lsa yoki aktni o'zi yozgan yoki yuborgan bo'lsa (keyin u kompaniyadan chiqib ketgan bo'lsa ham) o'z subpudrat aktini qabul qilmaydi.
--    Usul 20270303180000 dagi F-2 qoidasi (_t2_tomon_oz_f2_rad_v1) bilan bir xil: javob kim qabul qila olishini aytadi, hech kim bo'lmasa a'zo qo'shishni.
--    EGASIDAN SO'RALADI: F-2 uchun hal qilingan, subpudrat akti uchun hali yo'q.
create or replace function public._t2_sub_oz_akt_rad_v1(p_kompaniya_id bigint, p_yuboruvchi bigint, p_mualliflar bigint[])
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select jsonb_build_object('ok', false, 'code', 'OZ_AKT_QABUL', 'kim_qabul_qiladi', to_jsonb(x.kim), 'error',
      'Bu aktni o''zingiz yuborgansiz yoki yuborgan kompaniyada ham a''zosiz, shuning uchun uni o''zingiz qabul qila olmaysiz. '
      || case when cardinality(x.kim) = 0 then 'Hozir boshqa qabul qila oladigan a''zo yo''q: kompaniyangizga yana bir rahbar yoki PTO qo''shing'
              else 'Qabul qila oladi: ' || array_to_string(x.kim[1:5], ', ') || case when cardinality(x.kim) > 5 then ' va yana ' || (cardinality(x.kim) - 5) || ' kishi' else '' end end)
    from (select coalesce(array_agg(coalesce(nullif(btrim(f.ism), ''), f.login) order by f.ism, f.id), '{}'::text[]) as kim
            from public.t2_azolik z join public.t2_foydalanuvchi f on f.id = z.foydalanuvchi_id and f.holat = 'faol'
           where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol' and public._t2_sub_rol_ok(z.rol, 'boshqarish') and z.foydalanuvchi_id <> all (array_remove(p_mualliflar, null))
             and not exists (select 1 from public.t2_azolik y where y.kompaniya_id = p_yuboruvchi and y.foydalanuvchi_id = z.foydalanuvchi_id and y.holat = 'faol')) x
$fn$;
revoke all on function public._t2_sub_oz_akt_rad_v1(bigint, bigint, bigint[]) from public, anon, authenticated, service_role;
select pg_temp.sub_yama('public.t2_sub_akt_qaror_v1(bigint,bigint,bigint,text,text)', array[
  array[$a$  if v_yangi = 'qabul' then
    if public._t2_sub_akt_xesh(a.id)$a$, $b$  -- Aktni yozgan yoki yuborgan odam, shuningdek yuborgan kompaniyaning hozirgi a'zosi uni qabul qilmaydi (rad va tuzatish ochiq).
  if v_yangi = 'qabul' and (p_actor_id in (q.taqdim_actor_id, a.kim_actor)
       or exists (select 1 from public.t2_azolik z where z.kompaniya_id = q.taqdim_etuvchi_kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol')) then
    return public._t2_sub_oz_akt_rad_v1(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id, array[q.taqdim_actor_id, a.kim_actor]);
  end if;
  if v_yangi = 'qabul' then
    if public._t2_sub_akt_xesh(a.id)$b$]]);

-- 8. Aktlar ro'yxati: ekranga oxirgi 1000 ta va jami soni (kesilgani ko'rinadi). Buxgalteriya zanjiri hammasini oladi: ilgari 200 dan keyingi akt shartnoma hisobidan tushib qolardi.
select pg_temp.sub_yama('public.t2_sub_akt_royxat_v1(bigint,bigint,text)', array[
  array[$a$v_kelgan boolean := (p_yonalish = 'kelgan');$a$, $b$v_kelgan boolean := (p_yonalish in ('kelgan', 'kelgan_toliq')); v_soni bigint; v_pul jsonb;$b$],
  array[$a$  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(r order by (r->>'id')::bigint desc)$a$, $b$  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  -- Narx ruxsati har obyekt uchun bir marta tekshiriladi (har aktda emas).
  select jsonb_object_agg(x.obyekt_id::text, public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, x.obyekt_id)) into v_pul
    from (select distinct s.obyekt_id from public.t2_sub_akt s where p_kompaniya_id in (s.kompaniya_id, s.sub_kompaniya_id)) x;
  select coalesce(jsonb_agg(r order by (r->>'id')::bigint desc)$b$],
  array[$a$order by s.id desc limit 200) z;
  return jsonb_build_object('ok', true, 'aktlar', v);$a$, $b$order by s.id desc limit case when p_yonalish = 'kelgan_toliq' then null else 1000 end) z;
  select count(*) into v_soni from public.t2_sub_akt s
   where (v_kelgan and s.kompaniya_id = p_kompaniya_id and s.holat in ('yuborilgan', 'qabul', 'tuzatish')) or (not v_kelgan and s.sub_kompaniya_id = p_kompaniya_id and s.holat <> 'bekor');
  return jsonb_build_object('ok', true, 'aktlar', v, 'jami_soni', v_soni);$b$]]);
select pg_temp.sub_yama('public._t2_tolov_zanjir_sub_aktlar_v1(bigint,bigint,bigint,bigint)', array[
  array[$a$t2_sub_akt_royxat_v1(p_actor_id, p_kompaniya_id, 'kelgan')$a$, $b$t2_sub_akt_royxat_v1(p_actor_id, p_kompaniya_id, 'kelgan_toliq')$b$],
  -- Shartnoma qabul paytidagisi (topshiriq keyin boshqa shartnomaga o'tsa ham).
  array[$a$      select case when count(distinct t.shartnoma_id) = 1 and bool_and(t.shartnoma_id is not null) then max(t.shartnoma_id) end as sh
        from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
       where l.sub_akt_id = (e->>'id')::bigint) j$a$, $b$      select public._t2_sub_akt_shartnoma_v1((e->>'id')::bigint) as sh) j$b$]]);

comment on function public.t2_sub_zanjir_v1(bigint, bigint, bigint) is
  'versiya: tarix - kelishilgan qator nomi/birligi id bo''yicha; smeta narxi chiqmaydi; narx faqat aktor tomon bo''lgan bog''inda.';
comment on function public.t2_sub_ishlarim_v1(bigint, bigint) is 'versiya: tarix - topshirilgan qator nomi/birligi id bo''yicha; smeta narxi chiqmaydi.';
revoke all on function public._t2_sub_oyna_zanjir_xato_v1(bigint, bigint, bigint), public._t2_sub_oyna_zanjir_qorovul(), public._t2_sub_qk_pastga_v1(bigint, jsonb, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.t2_sub_zanjir_v1(bigint, bigint, bigint), public.t2_sub_ishlarim_v1(bigint, bigint), public.t2_sub_qamrov_hisob_kitob_v1(bigint, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.t2_sub_zanjir_v1(bigint, bigint, bigint), public.t2_sub_ishlarim_v1(bigint, bigint), public.t2_sub_qamrov_hisob_kitob_v1(bigint, bigint, bigint)
  to service_role;
commit;
