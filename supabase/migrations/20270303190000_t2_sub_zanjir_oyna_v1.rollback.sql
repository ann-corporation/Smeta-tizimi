-- Rollback: 20270303190000_t2_sub_zanjir_oyna_v1. Funksiyalar avvalgi ta'rifiga qaytadi. Qator bir nechta subpudratchiga bo'lingan bo'lsa RAD (eski indeks tiklanmaydi).
-- Bitta ataylab farq: hisob-kitobda qaytarim «-abs(summa)» bo'lib qoladi, aks holda rollback 20270303100000 tuzatishini bekor qilardi.
begin;
set local lock_timeout = '5s';
do $g$ begin
  if exists (select 1 from public.t2_sub_topshiriq where holat = 'faol' and ota_topshiriq_id is null group by qator_id having count(*) > 1) then
    raise exception 'SUB_ZANJIR_OYNA_ROLLBACK_NONEMPTY: bitta qator bir nechta subpudratchiga berilgan';
  end if;
end $g$;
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
  array[$a$  -- Zanjir: ish o'zini bergan kompaniyaga (yoki undan yuqoriga) qaytarilmaydi, chuqurlik chegarali. Imzolangan kelishuvga tegilmaydi.
  if not exists (select 1 from public.t2_sub_qamrov m0 where m0.id = p_qamrov_id and m0.holat = 'imzolangan') then
    declare v_zx jsonb := public._t2_sub_oyna_zanjir_xato_v1(p_gc, p_sub, p_obyekt_id);
    begin if v_zx is not null then return v_zx; end if; end;
  end if;
  drop table if exists _t2_sub_qur;$a$, $b$  drop table if exists _t2_sub_qur;$b$]]);
select pg_temp.sub_yama('public._t2_sub_qamrov_qur_v1(bigint,bigint,bigint,text,jsonb,jsonb,jsonb,bigint,boolean)', array[
  array[$a$join public.t2_qator x on x.id = d.id and x.versiya_holat = 'faol'
       -- Yuqori kelishuvning «kelishilgan narx» satri pastga ko'chmaydi: har bo'g'inda o'ziniki qo'shiladi.
       where not (p_usul = 'birlik' and x.kod is null and x.nom = 'Согласованная цена работ'
             -- shu qoidadan oldin imzolangan kelishuvda satr bor: qo'shimcha kelishuvda tarkib o'zgarmasin
             and not exists (select 1 from public.t2_sub_qamrov m0 join public.t2_sub_qamrov_versiya v0 on v0.qamrov_id = m0.id and v0.raqam = m0.versiya
                              cross join lateral jsonb_array_elements(v0.qatorlar) e0 cross join lateral jsonb_array_elements(e0->'bolalar') b0
                              where m0.id = p_qamrov_id and m0.holat = 'imzolangan' and b0->>'qator_id' = x.id::text)) order by x.tartib, x.id$a$, $b$join public.t2_qator x on x.id = d.id and x.versiya_holat = 'faol' order by x.tartib, x.id$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_qk_yubor_v1(bigint,bigint,bigint,integer,jsonb,jsonb,text,uuid)', array[
  array[$a$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;
  if not v_bp then v_bad := public._t2_sub_qk_pastga_v1(m.id, v_yangi, false); if v_bad is not null then return v_bad; end if; end if;$a$, $b$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_qk_javob_v1(bigint,bigint,bigint,integer,text,text)', array[
  array[$a$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;
  v_bad := public._t2_sub_qk_pastga_v1(m.id, j.qatorlar, v_bp); if v_bad is not null then return v_bad; end if;$a$, $b$if v_bad is not null then return public._t2_sub_qk_xato_v1(v_bad); end if;$b$]]);
select pg_temp.sub_yama('public._t2_sub_oyna_yarat_v1(bigint,bigint)', array[
  array[$a$regexp_replace(v_nom, '( \(subpudrat [0-9]+\))+$', '') || ' (subpudrat '$a$, $b$v_nom || ' (subpudrat '$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_javob_v1(bigint,bigint,bigint,integer,text,jsonb,jsonb,text,uuid)', array[
  array[$a$when check_violation then
        -- Kim bosganidan qat'i nazar betaraf matn: zanjirdagi begona tomon aytilmaydi.
        if sqlerrm like 'ZANJIR_%' then return jsonb_build_object('ok', false, 'code', case when sqlerrm like 'ZANJIR_CHUQUR%' then 'ZANJIR_CHUQUR' else 'ZANJIR_BERILMAYDI' end, 'error', 'Bu ishni bu kompaniyaga berib bo''lmaydi'); end if;
        return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ',$a$, $b$when check_violation then return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ',$b$]]);
select pg_temp.sub_yama('public.t2_sub_boshqaruv_v1(bigint,bigint,bigint)', array[
  array[$a$'smeta_narx', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then q.narx end, 'narx_yopiq', not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, p_obyekt_id),$a$, $b$'smeta_narx', q.narx,$b$]]);
select pg_temp.sub_yama('public.t2_sub_boshqaruv_v1(bigint,bigint,bigint)', array[
  array[$a$'narx', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then t.narx end, 'qqs_foiz'$a$, $b$'narx', t.narx, 'qqs_foiz'$b$]]);
select pg_temp.sub_yama('public.t2_sub_oy_xulosa_v1(bigint,bigint,date,bigint)', array[
  array[$a$'summa_qqs_siz', case when c.qator_soni > 0 and not c.narxsiz and public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, s.obyekt_id) then$a$, $b$'summa_qqs_siz', case when c.qator_soni > 0 and not c.narxsiz then$b$]]);
select pg_temp.sub_yama('public.t2_sub_topshir_v1(bigint,bigint,bigint,bigint,jsonb,bigint,bigint,numeric,numeric)', array[
  array[$a$  alter table _t2_sub_kir add column birlik numeric, add column narxsiz integer;
  if p_umumiy_summa is not null then
    update _t2_sub_kir k set (birlik, narxsiz) = (select z.birlik, z.narxsiz from public._t2_sub_ish_smeta_v1(k.qator_id) z);
    -- Bir ishning smeta puli ma'lum, boshqasiniki umuman noma'lum: noma'lumi 0 so'm olib qolmasin.
    if exists (select 1 from _t2_sub_kir where birlik > 0) and exists (select 1 from _t2_sub_kir where birlik is null) then
      return jsonb_build_object('ok', false, 'code', 'SMETA_NARXI_YOQ', 'error', 'Ba''zi ishlarning smeta narxi yo''q: ulgurji summani bo''lib bo''lmaydi. Ularga narxni alohida yozing',
        'qatorlar', (select jsonb_agg(jsonb_build_object('qator_id', k.qator_id, 'sabab', 'SMETA_NARXI_YOQ') order by k.qator_id) from _t2_sub_kir k where k.birlik is null));
    end if;
  end if;

  -- 2-o'tish: yozish$a$, $b$  -- 2-o'tish: yozish$b$],
  array[$a$select sum(coalesce(k.birlik, 0) * t.hajm), sum(t.hajm), count(*) into$a$, $b$select sum(coalesce(q.narx, 0) * t.hajm), sum(t.hajm), count(*) into$b$],
  array[$a$case when v_sw > 0 then coalesce(k.birlik, 0) * t.hajm else t.hajm end as w$a$, $b$case when v_sw > 0 then coalesce(q.narx, 0) * t.hajm else t.hajm end as w$b$],
  array[$a$'grant_yaratildi', v_grant, 'sub_kompaniya_id', v_sub)
    || case when p_umumiy_summa is null then '{}'::jsonb else jsonb_build_object('taqsim', case when v_sw > 0 then 'smeta' else 'hajm' end,
         'narxsiz_ish', (select count(*) from _t2_sub_kir k where k.narxsiz > 0)) end$a$, $b$'grant_yaratildi', v_grant, 'sub_kompaniya_id', v_sub)$b$]]);
select pg_temp.sub_yama('public.t2_sub_tolov_holati_v1(bigint,bigint)', array[
  array[$a$then z.e
                 -- Shartnoma ma'lum va to'lov yozuvi umuman yo'q = 0 (qarz to'liq). Yozuv bor-u summasi noma'lum bo'lsa NULL qoladi.
                 || case when z.e->>'shartnoma_id' is not null and z.e->>'tolangan' is null and not exists (select 1 from public.t2_tolov tl
                           where tl.kompaniya_id = s.kompaniya_id and tl.shartnoma_id = (z.e->>'shartnoma_id')::bigint and tl.holat <> 'bekor') then '{"tolangan": 0}'::jsonb else '{}'::jsonb end
               else z.e || jsonb_build_object('tolangan', null) end
      || case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, s.obyekt_id) then '{}'::jsonb else '{"ruxsat": false, "jami_qqs_siz": null, "shartnoma_id": null, "shartnoma_qabul_qqs_siz": null, "tolangan": null}'::jsonb end order by z.n)$a$, $b$then z.e else z.e || jsonb_build_object('tolangan', null) end order by z.n)$b$]]);
select pg_temp.sub_yama('public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$  if (v->>'ok') is distinct from 'true' then return v; end if;
  -- Subpudrat akti nusxasida qator narxi va jami bor: narx ruxsati yo'q xodimga berilmaydi.
  if v->'taqdim'->>'resurs' = 'sub_akt' and not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, (select x.obyekt_id from public.t2_tomon_taqdim x where x.id = p_taqdim_id)) then
    return jsonb_set(jsonb_set(v, '{taqdim,summa}', 'null'::jsonb), '{taqdim,snapshot}', (coalesce(v->'taqdim'->'snapshot', '{}'::jsonb) - 'jami_qqs_siz') || jsonb_build_object('qatorlar',
      (select coalesce(jsonb_agg(z.e - 'narx' order by z.n), '[]'::jsonb) from jsonb_array_elements(coalesce(v->'taqdim'->'snapshot'->'qatorlar', '[]'::jsonb)) with ordinality z(e, n))));
  end if;$a$, $b$  if (v->>'ok') is distinct from 'true' then return v; end if;$b$]]);
select pg_temp.sub_yama('public.t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer)', array[
  array[$a$then z.e || jsonb_build_object('summa', null)
                                 when q.resurs = 'sub_akt' and not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, q.obyekt_id) then z.e || jsonb_build_object('summa', null) else z.e end order by z.n), '[]'::jsonb)$a$, $b$then z.e || jsonb_build_object('summa', null) else z.e end order by z.n), '[]'::jsonb)$b$]]);
select pg_temp.sub_yama('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)', array[
  array[$a$case when v_pul and (t.resurs <> 'sub_akt' or public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, t.obyekt_id)) then t.summa end, t.vaqt$a$, $b$case when v_pul then t.summa end, t.vaqt$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, (select x.obyekt_id from public.t2_sub_qamrov x where x.id = p_qamrov_id)) then
    return jsonb_build_object('ok', false, 'code', 'PUL_YOPIQ', 'error', 'Narxlarni ko''rishga ruxsatingiz yo''q');
  end if;$a$, $b$perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');$b$]]);
select pg_temp.sub_yama('public.t2_sub_akt_royxat_v1(bigint,bigint,text)', array[
  array[$a$'f2_dan', s.f2_akt_id is not null, 'jami_qqs_siz', case when (v_pul->>(s.obyekt_id::text))::boolean then coalesce(s.summa_qqs_siz, case when j.narxsiz = 0 then j.jami end) end$a$, $b$'jami_qqs_siz', coalesce(s.summa_qqs_siz, case when j.narxsiz = 0 then j.jami end)$b$]]);
select pg_temp.sub_yama('public.t2_sub_akt_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$'narx', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, a.obyekt_id) then coalesce(l.narx, t.narx) end, 'topshirilgan_hajm'$a$, $b$'narx', coalesce(l.narx, t.narx), 'topshirilgan_hajm'$b$]]);
select pg_temp.sub_yama('public.t2_sub_akt_tafsilot_v1(bigint,bigint,bigint)', array[
  array[$a$'jami_qqs_siz', case when public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, a.obyekt_id) then coalesce(a.summa_qqs_siz, case when v_narxsiz = 0 then v_jami end) end$a$, $b$'jami_qqs_siz', coalesce(a.summa_qqs_siz, case when v_narxsiz = 0 then v_jami end)$b$]]);

drop trigger if exists t2_sub_oyna_zanjir_qorovul on public.t2_sub_topshiriq;

create or replace function public.t2_sub_zanjir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  a public.t2_tomon_aloqa; n record; u public.t2_sub_topshiriq; c public.t2_sub_topshiriq; v_u jsonb; v_ochiq boolean; v_past jsonb; v_b jsonb;
  v_pastga numeric; v_pq numeric; v_pk numeric; v_yq numeric; v_ber numeric; v_out jsonb := '[]'::jsonb; v_soni integer := 0;
  v_kod text; v_nom text; v_birlik text;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or (a.taklif_kompaniya_id is distinct from p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  for n in
    select distinct case when t.sub_kompaniya_id = p_kompaniya_id then t.id else t.ota_topshiriq_id end as yuqori_id, t.qator_id, t.obyekt_id
      from public.t2_sub_topshiriq t
     where t.aloqa_id = p_aloqa_id and t.holat = 'faol' and (t.kompaniya_id = p_kompaniya_id or t.sub_kompaniya_id = p_kompaniya_id)
     order by 2, 1 limit 300
  loop
    v_u := null; v_ochiq := false; v_ber := null; v_yq := null;
    if n.yuqori_id is not null then
      select * into u from public.t2_sub_topshiriq where id = n.yuqori_id;
      v_ochiq := found and u.sub_kompaniya_id = p_kompaniya_id and public._t2_sub_zanjir_yuqori_ochiq(p_kompaniya_id, u.id);
      if v_ochiq then
        v_u := public._t2_sub_zanjir_bogin(u, p_kompaniya_id);
        v_ber := u.hajm; v_yq := (v_u->>'qabul_hajm')::numeric;
      end if;
    elsif exists (select 1 from public.t2_obyekt o where o.id = n.obyekt_id and o.kompaniya_id = p_kompaniya_id) then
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
         and ((n.yuqori_id is not null and x.ota_topshiriq_id = n.yuqori_id)
           or (n.yuqori_id is null and x.ota_topshiriq_id is null and x.qator_id = n.qator_id))
       order by x.id
    loop
      v_b := public._t2_sub_zanjir_bogin(c, p_kompaniya_id);
      v_past := v_past || jsonb_build_array(v_b);
      v_pastga := v_pastga + c.hajm; v_pq := v_pq + (v_b->>'qabul_hajm')::numeric; v_pk := v_pk + (v_b->>'kutilayotgan_hajm')::numeric;
    end loop;
    if v_u is null and jsonb_array_length(v_past) = 0 then continue; end if;
    v_soni := v_soni + 1;
    select q.kod, q.nom, q.birlik into v_kod, v_nom, v_birlik from public.t2_qator q where q.id = n.qator_id;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'qator_id', n.qator_id, 'obyekt_id', n.obyekt_id,
      'obyekt_nom', (select nom from public.t2_obyekt where id = n.obyekt_id),
      'kod', v_kod, 'nom', v_nom, 'birlik', v_birlik,
      'men_daraja', case when n.yuqori_id is null then 0 else public._t2_sub_zanjir_daraja(n.yuqori_id) end,
      'ildiz', n.yuqori_id is null, 'yuqori_yopiq', n.yuqori_id is not null and not v_ochiq,
      'yuqori', v_u, 'pastki', v_past,
      'hisob', jsonb_build_object(
        'berilgan', v_ber, 'pastga', v_pastga, 'ozimda', v_ber - v_pastga,
        'yuqoriga_qabul', v_yq, 'yuqoriga_manba', case when n.yuqori_id is null then 'f2' else 'sub_akt' end,
        'pastdan_qabul', v_pq, 'pastda_kutilmoqda', v_pk, 'farq', v_yq - v_pq)));
  end loop;
  return jsonb_build_object('ok', true, 'aloqa_id', p_aloqa_id, 'max_daraja', public._t2_sub_zanjir_max_daraja(), 'tugunlar', v_out);
end $$;

create or replace function public.t2_sub_ishlarim_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(r order by (r->>'obyekt_id')::bigint, (r->>'tartib')::integer, (r->>'id')::bigint), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'id', t.id, 'aloqa_id', t.aloqa_id, 'gc_kompaniya_id', t.kompaniya_id, 'gc_nom', k.nom, 'obyekt_id', t.obyekt_id, 'obyekt_nom', o.nom,
      'tartib', q.tartib, 'kod', q.kod, 'nom', q.nom, 'birlik', q.birlik,
      'hajm', t.hajm, 'narx', t.narx, 'qqs_foiz', t.qqs_foiz,
      'qabul_hajm', (select coalesce(sum(l.hajm), 0) from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id where l.topshiriq_id = t.id and s.holat = 'qabul'),
      'kutilayotgan_hajm', (select coalesce(sum(l.hajm), 0) from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id where l.topshiriq_id = t.id and s.holat = 'yuborilgan'),
      'qoralama_hajm', (select coalesce(sum(l.hajm), 0) from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id where l.topshiriq_id = t.id and s.holat in ('qoralama', 'tuzatish'))) as r
      from public.t2_sub_topshiriq t
      join public.t2_qator q on q.id = t.qator_id
      join public.t2_kompaniya k on k.id = t.kompaniya_id
      join public.t2_obyekt o on o.id = t.obyekt_id
     where t.sub_kompaniya_id = p_kompaniya_id and t.holat = 'faol'
       and public.t2_tomon_ruxsat_bor(p_kompaniya_id, t.kompaniya_id, 'sub_ish', 'korish', t.obyekt_id)
     limit 500) z;
  return jsonb_build_object('ok', true, 'ishlar', v);
end $$;

create or replace function public.t2_sub_qamrov_hisob_kitob_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qamrov_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_sub_qamrov; v_bp boolean; v_aktlar jsonb; v_tolangan numeric; v_sabab text;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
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

  return jsonb_build_object('ok', true, 'tomon', case when v_bp then 'bp' else 'sp' end, 'aktlar', v_aktlar,
    'tolangan', v_tolangan, 'tolov_sabab', v_sabab,
    'qk', (select jsonb_build_object('raqam', x.raqam, 'kim_tomon', x.kim_tomon) from public.t2_sub_qamrov_versiya x
            where x.qamrov_id = m.id and x.raqam > m.versiya and x.holat = 'yuborilgan' and m.holat = 'imzolangan' order by x.raqam desc limit 1),
    'bp_xarajat', case when v_bp then m.bp_xarajat end);
end $$;

select pg_temp.sub_yama('public._t2_akt_hisob_v1(bigint,jsonb,jsonb,jsonb)', array[
  array[$a$  v_rf numeric; v_af numeric; v_zm jsonb; v_ret_jami numeric; v_ret_nomalum int;$a$, $b$  v_ret_jami numeric; v_ret_nomalum int;$b$],
  array[$a$    v_zm := case when not v_debitor and v_av_soni > 0 then
      (select jsonb_object_agg(coalesce(z.sub_akt_id, 0)::text, to_jsonb(z)) from public._t2_sub_avans_zachet_v1(p_kompaniya_id, v_sh) z) end;
    v_akt := '[]'::jsonb; v_ret_jami := 0;$a$, $b$    v_akt := '[]'::jsonb; v_ret_jami := 0;$b$],
  array[$a$      v_rf := s.retention_foiz; v_af := s.avans_zachet_foiz;
      if not v_debitor then
        select coalesce(x.muhr_ushlanma_foiz, v_rf), coalesce(x.muhr_avans_foiz, v_af) into v_rf, v_af from public.t2_sub_akt x where x.id = (e->>'id')::bigint;
      end if;
      v_ret := case when v_rf is not null and v_baza is not null then v_baza * v_rf / 100 end;
      v_ret_holat := case when v_rf is null then 'nomalum'
                          when v_rf = 0 then 'yoq'$a$, $b$      v_ret := case when s.retention_foiz is not null and v_baza is not null then v_baza * s.retention_foiz / 100 end;
      v_ret_holat := case when s.retention_foiz is null then 'nomalum'
                          when s.retention_foiz = 0 then 'yoq'$b$],
  array[$a$'foiz', v_rf, 'summa', v_ret,$a$, $b$'foiz', s.retention_foiz, 'summa', v_ret,$b$],
  array[$a$'foiz', v_af, 'summa_qqs_bilan', v_z,$a$, $b$'foiz', s.avans_zachet_foiz, 'summa_qqs_bilan', v_z,$b$],
  array[$a$      elsif not v_debitor then
        -- Subpudratchi: akt jami QQS bilan (avans ham QQS bilan), hisob shartnomaning HAMMA qabul qilingan aktidan - filtr yoki ro'yxat chegarasi balansga ta'sir qilmaydi.
        v_z_sabab := case when v_zm ? (e->>'id') then v_zm->(e->>'id')->>'sabab' else 'AKT_SUMMA_NOMALUM' end;
        v_zb := (v_zm->(e->>'id')->>'baza_qqs_bilan')::numeric; v_z := (v_zm->(e->>'id')->>'zachet_qqs_bilan')::numeric; v_qoldiq := (v_zm->(e->>'id')->>'qoldiq_qqs_bilan')::numeric;$a$, $b$      elsif not v_debitor then
        v_z_sabab := 'KREDITOR_DARAJA_MOS_EMAS'; v_qoldiq := null;$b$],
  array[$a$    if not v_debitor and v_av_soni > 0 then
      select coalesce(sum((z.value->>'zachet_qqs_bilan')::numeric), 0), count(*) filter (where z.value->>'zachet_qqs_bilan' is null)
        into v_z_jami, v_z_nomalum from jsonb_each(v_zm) z where z.key <> '0';
      v_qoldiq := (v_zm->'0'->>'qoldiq_qqs_bilan')::numeric;
    end if;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'shartnoma_id', v_sh, 'raqam', s.raqam,$a$, $b$    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'shartnoma_id', v_sh, 'raqam', s.raqam,$b$]]);

select pg_temp.sub_yama('public.t2_sub_akt_qaror_v1(bigint,bigint,bigint,text,text)', array[
  array[$a$  -- Aktni yozgan yoki yuborgan odam, shuningdek yuborgan kompaniyaning hozirgi a'zosi uni qabul qilmaydi (rad va tuzatish ochiq).
  if v_yangi = 'qabul' and (p_actor_id in (q.taqdim_actor_id, a.kim_actor)
       or exists (select 1 from public.t2_azolik z where z.kompaniya_id = q.taqdim_etuvchi_kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol')) then
    return public._t2_sub_oz_akt_rad_v1(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id, array[q.taqdim_actor_id, a.kim_actor]);
  end if;
  if v_yangi = 'qabul' then
    if public._t2_sub_akt_xesh(a.id)$a$, $b$  if v_yangi = 'qabul' then
    if public._t2_sub_akt_xesh(a.id)$b$]]);

select pg_temp.sub_yama('public.t2_sub_akt_royxat_v1(bigint,bigint,text)', array[
  array[$a$v_kelgan boolean := (p_yonalish in ('kelgan', 'kelgan_toliq')); v_soni bigint; v_pul jsonb;$a$, $b$v_kelgan boolean := (p_yonalish = 'kelgan');$b$],
  array[$a$  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  -- Narx ruxsati har obyekt uchun bir marta tekshiriladi (har aktda emas).
  select jsonb_object_agg(x.obyekt_id::text, public._t2_sub_pul_korinadi_v1(p_actor_id, p_kompaniya_id, x.obyekt_id)) into v_pul
    from (select distinct s.obyekt_id from public.t2_sub_akt s where p_kompaniya_id in (s.kompaniya_id, s.sub_kompaniya_id)) x;
  select coalesce(jsonb_agg(r order by (r->>'id')::bigint desc)$a$, $b$  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(r order by (r->>'id')::bigint desc)$b$],
  array[$a$order by s.id desc limit case when p_yonalish = 'kelgan_toliq' then null else 1000 end) z;
  select count(*) into v_soni from public.t2_sub_akt s
   where (v_kelgan and s.kompaniya_id = p_kompaniya_id and s.holat in ('yuborilgan', 'qabul', 'tuzatish')) or (not v_kelgan and s.sub_kompaniya_id = p_kompaniya_id and s.holat <> 'bekor');
  return jsonb_build_object('ok', true, 'aktlar', v, 'jami_soni', v_soni);$a$, $b$order by s.id desc limit 200) z;
  return jsonb_build_object('ok', true, 'aktlar', v);$b$]]);
select pg_temp.sub_yama('public._t2_tolov_zanjir_sub_aktlar_v1(bigint,bigint,bigint,bigint)', array[
  array[$a$t2_sub_akt_royxat_v1(p_actor_id, p_kompaniya_id, 'kelgan_toliq')$a$, $b$t2_sub_akt_royxat_v1(p_actor_id, p_kompaniya_id, 'kelgan')$b$],
  array[$a$      select public._t2_sub_akt_shartnoma_v1((e->>'id')::bigint) as sh) j$a$, $b$      select case when count(distinct t.shartnoma_id) = 1 and bool_and(t.shartnoma_id is not null) then max(t.shartnoma_id) end as sh
        from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
       where l.sub_akt_id = (e->>'id')::bigint) j$b$]]);

drop trigger if exists t2_sub_foiz_muhr on public.t2_shartnoma;
drop trigger if exists t2_sub_akt_qabul_muhr on public.t2_sub_akt;
drop function if exists public._t2_sub_foiz_muhr();
drop function if exists public._t2_sub_akt_qabul_muhr();
drop function if exists public._t2_sub_avans_muhrla_v1(bigint, bigint);
-- Muhrlangan foiz yoki ayirma bo'lsa ustunlar qoladi (ma'lumot yo'qolmaydi), qayta qo'llanganda yana ishlaydi. Qabul vaqti va shartnoma boshqa jadvallardan tiklanadi.
-- Ustunlar yo'q bo'lsa (rollback takror yurgizilgan) hech narsa qilinmaydi.
do $$ declare v_bor boolean; begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_sub_akt' and column_name = 'muhr_zachet') then return; end if;
  execute 'select exists (select 1 from public.t2_sub_akt where muhr_ushlanma_foiz is not null or muhr_avans_foiz is not null or muhr_zachet is not null)' into v_bor;
  if not v_bor then
    alter table public.t2_sub_akt drop column if exists muhr_ushlanma_foiz, drop column if exists muhr_avans_foiz, drop column if exists muhr_vaqt,
      drop column if exists muhr_shartnoma_id, drop column if exists muhr_zachet;
  end if;
end $$;
drop function if exists public._t2_sub_oyna_zanjir_qorovul();
drop function if exists public._t2_sub_oz_akt_rad_v1(bigint, bigint, bigint[]);
drop function if exists public._t2_sub_oyna_zanjir_xato_v1(bigint, bigint, bigint);
drop function if exists public._t2_sub_qk_pastga_v1(bigint, jsonb, boolean);
drop function if exists public._t2_sub_ish_smeta_v1(bigint);
drop function if exists public._t2_sub_avans_zachet_v1(bigint, bigint);
drop function if exists public._t2_sub_avans_bor_v1(bigint, bigint, date);
drop function if exists public._t2_sub_akt_qqs_bilan_v1(bigint);
drop function if exists public._t2_sub_akt_shartnoma_v1(bigint);
drop function if exists public._t2_sub_pul_korinadi_v1(bigint, bigint, bigint);
drop index if exists public.t2_sub_topshiriq_oyna_idx;
create unique index if not exists t2_sub_topshiriq_qator_ildiz_faol_uq on public.t2_sub_topshiriq (qator_id) where holat = 'faol' and ota_topshiriq_id is null;
commit;
