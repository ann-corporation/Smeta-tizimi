-- RAHBAR-PANEL-KESH-20261208 (PTO 2026-12-08, kompaniya 123): rahbar_panel timeout (28,5 s) + kesh/jonli farqi (ustama kaskadi).
--
-- SABAB 1 (timeout): _t2_summa_paket_kesh_v1 keshni FAQAT 3 kundan yangi bo'lsa o'qiydi (hisoblandi > now() - 3 days). Keshni tarkibiy
--   yangilovchi joblar qoldi: t2_kesh_yengil (faol) FAQAT iflos/keshsiz obyektni oladi (yosh tekshirmaydi); tungi 'hammasi' job 20261225 da IO
--   uchun olib tashlangan, ogir bosqichli job 47/48 va ustama job 37 nofaol (disk IO / Supabase Free). Natija: 2026-12-08 da 40 obyektdan faqat 2 tasi
--   <3 kun -> qolgani jonli hisob (smeta 4,4 + fakt 19,3 + f2 3,5 + f2_qoralama 1,9 s) -> panel 28,5 s.
-- SABAB 2 (kesh != jonli): kesh yaroqliligi iflos-belgisi (statement triggerlar) ga tayanadi, lekin snapshot.qaytar `session_replication_role = replica`
--   bilan yozadi -> kesh triggerlari ISHLAMAYDI -> tiklashdan keyin kesh «toza» ko'rinadi, aslida eski (3 kun TTL gacha). Shuningdek TTL tugasa jonli/kesh
--   aralashmasi. Bugungi o'lchov (read-only): 38 obyekt, smeta/fakt/f2 ustamali+ustamasiz kesh == jonli (farq 0), ya'ni hozir drift yo'q; farq tiklash/TTL oynasida.
-- YECHIM (yangi pul mantig'i YO'Q; hisob faqat mavjud _t2_summa_paket_v1 / _t2_kesh_yengil_hisobla_v1 orqali):
--   1) snapshot.qaytar oxirida obyekt (va shartnomaga bog'liq obyektlar) iflos belgilanadi (matn almashtirish, anchor tekshiruvi bilan).
--   2) _t2_summa_paket_kesh_v1: TTL 3 -> 14 kun (faqat zaxira); iflos/keshsiz obyekt JONLI hisoblanadi, lekin umumiy vaqt byudjeti (4 s, tranzaksiya
--      bo'yicha) tugasa va eski kesh qatori bor bo'lsa — eski qator beriladi va panel javobida `kesh.eskirgan_obyektlar` bilan BELGILANADI.
--   3) t2_rahbar_panel_v1 javobiga `kesh` bloki (toza/iflos/keshsiz/eng_eski/eskirgan_obyektlar) qo'shiladi.
--   4) t2_kesh_eskirgan_yangila_v1: 4 kundan eski (iflos EMAS) qatorlarni arzon, bosqichli yangilaydi (cron — PR tavsifida; migratsiya cron'ga tegmaydi).
--   5) t2_kesh_farq_v1: kesh va jonli hisobni solishtirish (faqat o'qish, talab bilan) — «farq bormi?» yagona savol.
-- Disk: yangi jadval YO'Q; t2_obyekt_kesh (~0,5 MB) joyida yangilanadi.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Byudjetli o'qish (TTL 14 kun; iflos obyekt jonli, byudjet tugasa — eskirgan belgisi bilan eski qator)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public._t2_summa_paket_kesh_v1(p_obyekt_ids bigint[], p_olchov text, p_dan date default null, p_gacha date default null)
 returns table(obyekt_id bigint, paket jsonb)
 language plpgsql stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_rejim text; v_kalit text; r record; v_toza bigint[] := '{}';
  v_t0 timestamptz; v_byudjet numeric; v_el numeric; v_eski text;
begin
  if p_olchov in ('smeta', 'smeta_joriy', 'fakt', 'f2', 'f2_qoralama') and p_dan is null and p_gacha is null then
    v_rejim := 'jami';
  elsif p_olchov = 'f2' and p_dan is not null and p_gacha is not null
        and p_dan = date_trunc('month', p_dan)::date
        and p_gacha >= p_dan and p_gacha <= (date_trunc('month', p_dan) + interval '1 month')::date - 1
        and not exists (   -- oy ichida p_gacha dan keyingi sanali tasdiqlangan akt bo'lsa, oy-kaliti jonli natijadan farq qiladi
              select 1 from public.t2_akt a
               where a.obyekt_id = any(p_obyekt_ids) and a.tur = 'f2' and a.holat = 'tasdiqlangan'
                 and a.oy > p_gacha and a.oy <= (date_trunc('month', p_dan) + interval '1 month')::date - 1) then
    v_rejim := 'oy';
    v_kalit := to_char(p_dan, 'YYYY-MM');
  else
    return query select * from public._t2_summa_paket_v1(p_obyekt_ids, p_olchov, null, p_dan, p_gacha);
    return;
  end if;

  -- Toza qatorlar: iflos belgisi yo'q (manba o'zgarsa trigger / snapshot.qaytar belgilaydi). 14 kun — faqat zaxira (cron 4 kunda yangilaydi).
  for r in
    select k.obyekt_id as oid,
           case when v_rejim = 'oy' then k.f2_oy->v_kalit
                else case p_olchov when 'smeta' then k.smeta when 'smeta_joriy' then k.smeta_joriy when 'fakt' then k.fakt when 'f2' then k.f2 else k.f2_qoralama end
           end as p
      from public.t2_obyekt_kesh k
     where k.obyekt_id = any(p_obyekt_ids)
       and k.hisoblandi > now() - interval '14 days'
       and not exists (select 1 from public.t2_obyekt_kesh_iflos i where i.obyekt_id = k.obyekt_id)
  loop
    if r.p is not null and jsonb_typeof(r.p) = 'object' then
      obyekt_id := r.oid; paket := r.p; return next;
      v_toza := v_toza || r.oid;
    end if;
  end loop;

  -- Qolgan obyektlar (iflos / keshsiz / eskirgan): JONLI (yagona manba). Arzonlari birinchi; tranzaksiya byudjeti (sukut 4 s) tugasa va
  -- eski kesh qatori bor bo'lsa — eski qator beriladi va t2.kesh_eskirgan ga yoziladi (panel `kesh.eskirgan_obyektlar` da ko'rsatadi).
  v_t0 := nullif(current_setting('t2.kesh_t0', true), '')::timestamptz;
  if v_t0 is null or clock_timestamp() - v_t0 > interval '60 seconds' then
    v_t0 := clock_timestamp();
    perform set_config('t2.kesh_t0', v_t0::text, true);
    perform set_config('t2.kesh_eskirgan', '', true);
  end if;
  v_byudjet := coalesce(nullif(current_setting('t2.kesh_byudjet_s', true), '')::numeric, 4);
  for r in
    select x.id as oid, k.hisob_ms,
           case when v_rejim = 'oy' then k.f2_oy->v_kalit
                else case p_olchov when 'smeta' then k.smeta when 'smeta_joriy' then k.smeta_joriy when 'fakt' then k.fakt when 'f2' then k.f2 else k.f2_qoralama end
           end as p
      from unnest(p_obyekt_ids) x(id)
      left join public.t2_obyekt_kesh k on k.obyekt_id = x.id
     where x.id <> all (v_toza)
     order by coalesce(k.hisob_ms, 0), x.id
  loop
    v_el := extract(epoch from clock_timestamp() - v_t0);
    if r.p is not null and jsonb_typeof(r.p) = 'object' and v_el + coalesce(r.hisob_ms, 0) / 2000.0 > v_byudjet then
      obyekt_id := r.oid; paket := r.p; return next;
      v_eski := coalesce(nullif(current_setting('t2.kesh_eskirgan', true), ''), '');
      if position(',' || r.oid::text || ',' in ',' || v_eski) = 0 then
        perform set_config('t2.kesh_eskirgan', v_eski || r.oid::text || ',', true);
      end if;
    else
      return query select * from public._t2_summa_paket_v1(array[r.oid], p_olchov, null, p_dan, p_gacha);
    end if;
  end loop;
end $function$;
revoke all on function public._t2_summa_paket_kesh_v1(bigint[], text, date, date) from public, anon, authenticated;
grant execute on function public._t2_summa_paket_kesh_v1(bigint[], text, date, date) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Kesh holati (panel javobiga): shaffoflik — nechta obyekt toza, nechtasi eskirgan holda berilgan
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public._t2_kesh_panel_holat_v1(p_ids bigint[])
 returns jsonb
 language plpgsql stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_eskirgan bigint[]; v_j jsonb;
begin
  v_eskirgan := coalesce(
    (select array_agg(nullif(t, '')::bigint order by nullif(t, '')::bigint)
       from unnest(string_to_array(coalesce(current_setting('t2.kesh_eskirgan', true), ''), ',')) t where nullif(t, '') is not null), '{}'::bigint[]);
  select jsonb_build_object(
           'obyekt_soni', count(*),
           'toza_soni', count(*) filter (where k.obyekt_id is not null and i.obyekt_id is null and k.hisoblandi > now() - interval '14 days'),
           'iflos_soni', count(*) filter (where i.obyekt_id is not null),
           'keshsiz_soni', count(*) filter (where k.obyekt_id is null),
           'eng_eski', min(k.hisoblandi),
           'eskirgan_obyektlar', to_jsonb(v_eskirgan),
           'holat', case when cardinality(v_eskirgan) > 0 then 'eskirgan_bor' else 'toza' end,
           'izoh', case when cardinality(v_eskirgan) > 0
                        then 'Ba''zi obyektlar uchun jonli hisob vaqt byudjetiga sig''madi: oxirgi tayyor hisob berildi (yangilanishi kutilmoqda).'
                        else 'Barcha raqamlar jonli hisob yoki manba o''zgarishi bilan tekshirilgan tayyor hisobdan.' end)
    into v_j
    from unnest(coalesce(p_ids, '{}'::bigint[])) x(id)
    left join public.t2_obyekt_kesh k on k.obyekt_id = x.id
    left join public.t2_obyekt_kesh_iflos i on i.obyekt_id = x.id;
  return v_j;
end $function$;
revoke all on function public._t2_kesh_panel_holat_v1(bigint[]) from public, anon, authenticated;
grant execute on function public._t2_kesh_panel_holat_v1(bigint[]) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Panel: javobga `kesh` bloki (matn almashtirish, drift himoyasi: anchor topilmasa — to'xtaydi)
-- ─────────────────────────────────────────────────────────────────────────────
do $patch$
declare
  v_eski text; v_yangi text; v_a text := $a$'ok', true, 'generated_at', now(), 'versiya', 1,$a$;
begin
  select pg_get_functiondef('public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure) into v_eski;
  if v_eski is null then raise exception 'KESH_PATCH: t2_rahbar_panel_v1 topilmadi'; end if;
  if position('_t2_kesh_panel_holat_v1' in v_eski) > 0 then return; end if;
  if (length(v_eski) - length(replace(v_eski, v_a, ''))) / length(v_a) <> 1 then raise exception 'KESH_PATCH: panel anchor aniq 1 marta emas'; end if;
  v_yangi := replace(v_eski, v_a, v_a || $b$ 'kesh', public._t2_kesh_panel_holat_v1(v_ob),$b$);
  execute v_yangi;
end $patch$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. snapshot.qaytar: tiklashdan keyin obyekt(lar) iflos (replica rejimida kesh triggerlari ishlamaydi)
-- ─────────────────────────────────────────────────────────────────────────────
do $patch$
declare
  v_eski text; v_yangi text; v_a text := $a$execute format('set local session_replication_role = %s', v_srr);$a$;
begin
  select pg_get_functiondef('snapshot.qaytar(bigint,text,text)'::regprocedure) into v_eski;
  if v_eski is null then raise exception 'KESH_PATCH: snapshot.qaytar topilmadi'; end if;
  if position('_t2_kesh_belgila_v1' in v_eski) > 0 then return; end if;
  if (length(v_eski) - length(replace(v_eski, v_a, ''))) / length(v_a) <> 1 then raise exception 'KESH_PATCH: qaytar anchor aniq 1 marta emas'; end if;
  v_yangi := replace(v_eski, v_a, v_a || $b$
  perform public._t2_kesh_belgila_v1(
    array_cat(array[v_s.obyekt_id], coalesce((select array_agg(distinct b.obyekt_id) from public.t2_shartnoma_bog b where b.shartnoma_id = any (v_sh)), '{}'::bigint[])),
    'snapshot_qaytar');$b$);
  execute v_yangi;
end $patch$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Arzon zaxira yangilash: 4 kundan eski (iflos emas) qatorlar, eng eskisidan, <=p_max obyekt, obyektlar orasida vaqt byudjeti.
--    Yengil hisob (_t2_kesh_yengil_hisobla_v1) — yengil job bilan bir xil umumiy lock; iflos belgisi O'CHIRILMAYDI (poyga himoyasi).
--    Cron migratsiyada YO'Q (egasi qarori): PR tavsifidagi SQL.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.t2_kesh_eskirgan_yangila_v1(p_max integer default 3, p_byudjet_s integer default 30, p_yosh_kun integer default 4)
 returns jsonb
 language plpgsql volatile security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  r record; v_t0 timestamptz := clock_timestamp(); v_soni int := 0;
begin
  perform set_config('lock_timeout', '3s', true);
  if not pg_try_advisory_xact_lock(hashtext('t2_kesh_yangila_umumiy')) then
    return jsonb_build_object('ok', true, 'o_tkazildi', 'band');
  end if;
  for r in
    select k.obyekt_id
      from public.t2_obyekt_kesh k
     where k.hisoblandi <= now() - make_interval(days => greatest(coalesce(p_yosh_kun, 4), 0))
       and not exists (select 1 from public.t2_obyekt_kesh_iflos i where i.obyekt_id = k.obyekt_id)
     order by k.hisoblandi, k.obyekt_id
     limit greatest(coalesce(p_max, 3), 1)
  loop
    if extract(epoch from clock_timestamp() - v_t0) >= greatest(coalesce(p_byudjet_s, 30), 1) then exit; end if;
    perform public._t2_kesh_yengil_hisobla_v1(r.obyekt_id);
    v_soni := v_soni + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hisoblandi', v_soni,
    'qoldi', (select count(*) from public.t2_obyekt_kesh k
               where k.hisoblandi <= now() - make_interval(days => greatest(coalesce(p_yosh_kun, 4), 0))
                 and not exists (select 1 from public.t2_obyekt_kesh_iflos i where i.obyekt_id = k.obyekt_id)));
end $function$;
revoke all on function public.t2_kesh_eskirgan_yangila_v1(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.t2_kesh_eskirgan_yangila_v1(integer, integer, integer) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Kesh == jonli? (faqat o'qish, talab bilan; og'ir: obyektga ~1-7 s). Arifmetika YO'Q: jsonb tengligi.
--    Qaytaradi: farq bo'lgan obyekt/o'lchovlar (kesh va jonli ustamasiz/ustamali/qqs_bilan yonma-yon).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.t2_kesh_farq_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_ids bigint[] default null)
 returns jsonb
 language plpgsql stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_ids bigint[]; r record; o text; v_k jsonb; v_l jsonb; v_kk jsonb; v_ll jsonb; v_ol jsonb; v_farqlar jsonb := '[]'::jsonb; v_tekshirildi int := 0;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  select coalesce(array_agg(x.id order by x.id), '{}') into v_ids
    from public.t2_obyekt x
   where x.kompaniya_id = p_kompaniya_id and (p_obyekt_ids is null or x.id = any(p_obyekt_ids));
  for r in
    select k.obyekt_id, k.hisoblandi, k.smeta, k.fakt, k.f2,
           exists (select 1 from public.t2_obyekt_kesh_iflos i where i.obyekt_id = k.obyekt_id) as iflos
      from public.t2_obyekt_kesh k where k.obyekt_id = any(v_ids) order by k.obyekt_id
  loop
    v_tekshirildi := v_tekshirildi + 1;
    v_ol := '{}'::jsonb;
    foreach o in array array['smeta', 'fakt', 'f2'] loop
      v_k := case o when 'smeta' then r.smeta when 'fakt' then r.fakt else r.f2 end;
      select p.paket into v_l from public._t2_summa_paket_v1(array[r.obyekt_id], o) p;
      v_kk := jsonb_build_object('ustamasiz', v_k->'ustamasiz', 'ustamali', v_k->'ustamali', 'qqs_bilan', v_k->'qqs_bilan');
      v_ll := jsonb_build_object('ustamasiz', v_l->'ustamasiz', 'ustamali', v_l->'ustamali', 'qqs_bilan', v_l->'qqs_bilan');
      if v_kk is distinct from v_ll then
        v_ol := v_ol || jsonb_build_object(o, jsonb_build_object('kesh', v_kk, 'jonli', v_ll));
      end if;
    end loop;
    if v_ol <> '{}'::jsonb then
      v_farqlar := v_farqlar || jsonb_build_array(jsonb_build_object(
        'obyekt_id', r.obyekt_id, 'kesh_hisoblandi', r.hisoblandi, 'iflos', r.iflos, 'olchovlar', v_ol));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'generated_at', now(), 'tekshirildi', v_tekshirildi,
    'farq_soni', jsonb_array_length(v_farqlar), 'farqlar', v_farqlar,
    'izoh', 'Manba: jonli hisob (_t2_summa_paket_v1). iflos=true bo''lsa farq kutilgan (kesh qayta hisoblanmoqda).');
end $function$;
revoke all on function public.t2_kesh_farq_v1(bigint, bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.t2_kesh_farq_v1(bigint, bigint, bigint[]) to service_role;
comment on function public.t2_kesh_farq_v1(bigint, bigint, bigint[]) is 'versiya: texnik. Kesh va jonli hisob farqi (faqat o''qish).';
comment on function public.t2_kesh_eskirgan_yangila_v1(integer, integer, integer) is 'versiya: texnik. 4 kundan eski keshni bosqichli yangilaydi (cron: PR tavsifi).';
comment on function public._t2_kesh_panel_holat_v1(bigint[]) is 'versiya: texnik. Rahbar paneli javobidagi kesh holati bloki.';
