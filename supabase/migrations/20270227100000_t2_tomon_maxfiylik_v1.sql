-- 20270227100000 - TOMONLAR MAXFIYLIGI (P3 a). QO'LLANMAGAN: egasi tasdig'i bilan alohida qo'llanadi.
-- Egasi qarorlari:
--   1. Subpudratchi bosh pudratchining F-2 va shartnoma summasini olmaydi: yangi ruxsat rad etiladi, mavjud ruxsat o'qishda hisobga olinmaydi;
--      to'lov holati faqat subpudrat shartnomasi bo'yicha.
--   2. Yuborilmagan F-2 buyurtmachiga va texnik nazoratga ko'rinmaydi.
--   3. Ustamasiz summa va ustama tarkibi buyurtmachi/texnik nazoratga berilmaydi; yuborilgan akt podvali qoladi.
--   4. Buyurtmachi uchun F-2 qatorlari: smeta/oldingi/joriy/qoldiq hajm, ustamali narx-summa, izohlar soni (faqat yuborilgan akt).
--   5. Ish topshirilgan subpudratchining obyekt ro'yxatida obyekt ko'rinadi (narxsiz).
--   6. Chizma faqat shu obyekt ishtirokchilariga chiqariladi.
-- Usul: mavjud o'qish funksiyalari o'zgarmaydi - "_..._asos" deb qayta nomlanadi va ustidan filtrlovchi o'ram qo'yiladi.
-- Saqlangan qiymat va akt arifmetikasi o'zgarmaydi; yangi jadval/indeks yo'q.
-- versiya: tarix (smeta qatori id bo'yicha o'qiladi, o'zgartirilmaydi)
begin;
set local lock_timeout = '3s';

-- 1. Mavjud funksiyalarni "asos" nomiga o'tkazish (takror qo'llash xavfsiz)
do $r$
declare x record;
begin
  for x in select * from (values
    ('t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', '_t2_zakazchik_obyektlar_asos'),
    ('t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer)', '_t2_tomon_taqdimlar_asos'),
    ('t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)', '_t2_tomon_tafsilot_asos'),
    ('t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)', '_t2_kutilmoqda_asos'),
    ('t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', '_t2_tomon_grafik_asos'),
    ('t2_sub_tolov_holati_v1(bigint,bigint)', '_t2_sub_tolov_asos'),
    ('t2_chizma_chiqar_v1(bigint,bigint,bigint,bigint[],text)', '_t2_chizma_chiqar_asos'),
    ('t2_chizma_buyurtmachiga_chiqar_v1(bigint,bigint,bigint,bigint[],text,bigint)', '_t2_chizma_buyurtmachiga_asos'),
    ('t2_chizma_buyurtmachi_v1(bigint,bigint,bigint)', '_t2_chizma_buyurtmachi_asos')
  ) as v(imzo, yangi) loop
    if to_regprocedure('public.' || x.yangi || substr(x.imzo, position('(' in x.imzo))) is null then
      execute format('alter function public.%s rename to %I', x.imzo, x.yangi);
    end if;
  end loop;
end $r$;

-- 2. Rol yordamchilari (p_koruvchi - p_egasi ning faol aloqalaridagi roli)
create or replace function public._t2_tomon_aloqa_sub(p_aloqa_id bigint, p_oluvchi bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_tomon_aloqa a where a.id = p_aloqa_id
    and public._t2_yonalish_munosabat_kalit_v1(case when a.taklif_kompaniya_id = p_oluvchi then a.taklif_rol else a.qabul_rol end) = 'subpudratchi')
$$;

create or replace function public._t2_tomon_sub_mi(p_koruvchi bigint, p_egasi bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_koruvchi is distinct from p_egasi and exists (
    select 1 from public.t2_tomon_aloqa a where a.holat = 'faol'
       and ((a.taklif_kompaniya_id = p_koruvchi and a.qabul_kompaniya_id = p_egasi) or (a.qabul_kompaniya_id = p_koruvchi and a.taklif_kompaniya_id = p_egasi))
       and public._t2_tomon_aloqa_sub(a.id, p_koruvchi))
$$;

-- Buyurtmachi darajasidagi ko'ruvchi (buyurtmachi, texnik nazorat, vakil va pudrat bo'lmagan har qanday rol). Noma'lum rol ham shu (yopiq).
create or replace function public._t2_tomon_mijoz_mi(p_koruvchi bigint, p_egasi bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  with r as (
    select public._t2_yonalish_munosabat_kalit_v1(case when a.taklif_kompaniya_id = p_koruvchi then a.taklif_rol else a.qabul_rol end) as k
      from public.t2_tomon_aloqa a where a.holat = 'faol'
       and ((a.taklif_kompaniya_id = p_koruvchi and a.qabul_kompaniya_id = p_egasi) or (a.qabul_kompaniya_id = p_koruvchi and a.taklif_kompaniya_id = p_egasi))
  )
  select p_koruvchi is distinct from p_egasi
     and not public._t2_tomon_sub_mi(p_koruvchi, p_egasi)
     and (not exists (select 1 from r where r.k = 'bosh_pudratchi') or exists (select 1 from r where r.k is distinct from 'bosh_pudratchi'))
$$;

-- F-2 buyurtmachiga yuborilganmi (qaytarib olingani hisoblanmaydi).
create or replace function public._t2_tomon_f2_yuborilgan(p_akt_id bigint, p_egasi bigint, p_koruvchi bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_tomon_taqdim t
    where t.resurs = 'f2' and t.manba_jadval = 't2_akt' and t.manba_id = p_akt_id and t.taqdim_etuvchi_kompaniya_id = p_egasi
      and t.holat <> 'qaytarilgan'
      and (t.qabul_qiluvchi_kompaniya_id = p_koruvchi or public._t2_tomon_mijoz_mi(t.qabul_qiluvchi_kompaniya_id, p_egasi)))
$$;

-- 3. Qoida 1: mavjud f2 / shartnoma_xulosa ruxsatlari subpudratchi uchun o'qishda hisobga olinmaydi (20261218300000 tanasi + bitta shart).
create or replace function public._t2_tomon_ruxsat_togri(p_oluvchi bigint, p_beruvchi bigint, p_resurs text, p_amal text, p_obyekt_id bigint)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $f$
  select coalesce((
    select true
      from public.t2_tomon_grant g
      join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
      join public.t2_tomon_resurs r on r.kalit = g.resurs and r.faol
      join public.t2_obyekt o on o.id = p_obyekt_id and o.kompaniya_id = g.beruvchi_kompaniya_id and o.holat = 'faol'
     where g.holat = 'faol'
       and g.oluvchi_kompaniya_id = p_oluvchi and g.beruvchi_kompaniya_id = p_beruvchi
       and g.resurs = p_resurs and p_amal = any (g.amallar) and p_amal = any (r.amallar)
       and not (g.resurs in ('f2', 'shartnoma_xulosa')
                and lower(btrim(case when a.taklif_kompaniya_id = p_oluvchi then a.taklif_rol else a.qabul_rol end)) = 'subpudratchi')
       and ((a.taklif_kompaniya_id = p_oluvchi and a.qabul_kompaniya_id = p_beruvchi) or (a.qabul_kompaniya_id = p_oluvchi and a.taklif_kompaniya_id = p_beruvchi))
       and (g.obyekt_id = o.id
            or (g.loyiha_id is not null and o.loyiha_id = g.loyiha_id)
            or (g.shartnoma_id is not null and exists (select 1 from public.t2_shartnoma_bog b where b.obyekt_id = o.id and b.shartnoma_id = g.shartnoma_id and b.holat = 'faol')))
     limit 1
  ), false)
$f$;

-- Avtomatik yo'llar (taklif qabul qilish, ulashish): subpudratchiga bunday ruxsat yozilmaydi (qabul jarayoni to'xtamaydi).
create or replace function public._t2_tomon_grant_sub_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.resurs in ('f2', 'shartnoma_xulosa') and public._t2_tomon_aloqa_sub(new.aloqa_id, new.oluvchi_kompaniya_id) then return null; end if;
  return new;
end $$;
drop trigger if exists t2_tomon_grant_sub_qorovul on public.t2_tomon_grant;
create trigger t2_tomon_grant_sub_qorovul before insert on public.t2_tomon_grant
  for each row execute function public._t2_tomon_grant_sub_qorovul();

create or replace function public._t2_tomon_taqdim_sub_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.resurs = 'f2' and public._t2_tomon_aloqa_sub(new.aloqa_id, new.qabul_qiluvchi_kompaniya_id) then
    raise exception 'SUB_PUL_TAQIQ: F-2 subpudratchiga yuborilmaydi' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists t2_tomon_taqdim_sub_qorovul on public.t2_tomon_taqdim;
create trigger t2_tomon_taqdim_sub_qorovul before insert on public.t2_tomon_taqdim
  for each row execute function public._t2_tomon_taqdim_sub_qorovul();

create or replace function public.t2_tomon_grant_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_grantlar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.t2_tomon_aloqa; v_qarshi bigint; e jsonb; r public.t2_tomon_resurs; v_amallar text[]; v_loyiha bigint; v_obyekt bigint; v_shart bigint;
  v_son integer := 0; v_id bigint;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if jsonb_typeof(p_grantlar) <> 'array' or jsonb_array_length(p_grantlar) not between 1 and 200 then
    return jsonb_build_object('ok', false, 'code', 'GRANT_KERAK', 'error', 'grantlar: 1–200 ta element');
  end if;
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or (a.taklif_kompaniya_id <> p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  if a.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Ruxsat faqat faol aloqada beriladi'); end if;
  v_qarshi := public._t2_tomon_qarshi(a, p_kompaniya_id);
  -- Maxfiylik: subpudratchiga bosh pudratchining F-2 va shartnoma summasi ochilmaydi (yozuvdan oldin, butun so'rov rad etiladi).
  if lower(btrim(case when a.taklif_kompaniya_id = v_qarshi then a.taklif_rol else a.qabul_rol end)) = 'subpudratchi'
     and exists (select 1 from jsonb_array_elements(p_grantlar) g where g->>'resurs' in ('f2', 'shartnoma_xulosa')) then
    return jsonb_build_object('ok', false, 'code', 'SUB_PUL_TAQIQ', 'error', 'Subpudratchiga F-2 va shartnoma summasi ochilmaydi');
  end if;
  for e in select * from jsonb_array_elements(p_grantlar) loop
    select * into r from public.t2_tomon_resurs where kalit = e->>'resurs' and faol;
    if not found then return jsonb_build_object('ok', false, 'code', 'RESURS_YOQ', 'error', 'Resurs ochiq emas: ' || coalesce(e->>'resurs', '?')); end if;
    select array_agg(distinct x) into v_amallar from jsonb_array_elements_text(coalesce(e->'amallar', '[]'::jsonb)) x;
    if v_amallar is null or not (v_amallar <@ r.amallar) then
      return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI', 'error', 'Amallar resursga mos emas: ' || r.kalit);
    end if;
    v_loyiha := nullif(e->>'loyiha_id', '')::bigint; v_obyekt := nullif(e->>'obyekt_id', '')::bigint; v_shart := nullif(e->>'shartnoma_id', '')::bigint;
    if (v_loyiha is not null)::int + (v_obyekt is not null)::int + (v_shart is not null)::int <> 1 then
      return jsonb_build_object('ok', false, 'code', 'DOIRA_KERAK', 'error', 'Aynan bitta doira kerak: loyiha_id YOKI obyekt_id YOKI shartnoma_id');
    end if;
    if v_obyekt is not null and not exists (select 1 from public.t2_obyekt where id = v_obyekt and kompaniya_id = p_kompaniya_id and holat = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'DOIRA_BEGONA', 'error', 'Obyekt sizning kompaniyangizniki emas');
    end if;
    if v_loyiha is not null and not exists (select 1 from public.t2_loyiha where id = v_loyiha and kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'DOIRA_BEGONA', 'error', 'Loyiha sizning kompaniyangizniki emas');
    end if;
    if v_shart is not null and not exists (select 1 from public.t2_shartnoma where id = v_shart and kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'DOIRA_BEGONA', 'error', 'Shartnoma sizning kompaniyangizniki emas');
    end if;
    select g.id into v_id from public.t2_tomon_grant g
     where g.aloqa_id = a.id and g.beruvchi_kompaniya_id = p_kompaniya_id and g.resurs = r.kalit and g.holat = 'faol'
       and coalesce(g.loyiha_id, 0) = coalesce(v_loyiha, 0) and coalesce(g.obyekt_id, 0) = coalesce(v_obyekt, 0) and coalesce(g.shartnoma_id, 0) = coalesce(v_shart, 0);
    if found then
      update public.t2_tomon_grant set amallar = v_amallar where id = v_id;
    else
      insert into public.t2_tomon_grant (aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, loyiha_id, obyekt_id, shartnoma_id, berdi_actor_id)
      values (a.id, p_kompaniya_id, v_qarshi, r.kalit, v_amallar, v_loyiha, v_obyekt, v_shart, p_actor_id) returning id into v_id;
    end if;
    perform public._t2_tomon_hodisa_yoz(a.id, null, p_kompaniya_id, p_actor_id, 'grant', null,
      jsonb_build_object('grant_id', v_id, 'resurs', r.kalit, 'amallar', v_amallar, 'loyiha_id', v_loyiha, 'obyekt_id', v_obyekt, 'shartnoma_id', v_shart));
    v_son := v_son + 1;
    -- Avto-grant: obyekt ochilganda fakt (faqat ko'rish), agar oldin bekor qilinmagan bo'lsa.
    if r.kalit = 'obyekt_holat' and 'korish' = any (v_amallar)
       and exists (select 1 from public.t2_tomon_resurs fr where fr.kalit = 'fakt' and fr.faol)
       and not exists (select 1 from public.t2_tomon_grant g where g.aloqa_id = a.id and g.beruvchi_kompaniya_id = p_kompaniya_id and g.resurs = 'fakt'
                          and coalesce(g.loyiha_id, 0) = coalesce(v_loyiha, 0) and coalesce(g.obyekt_id, 0) = coalesce(v_obyekt, 0) and coalesce(g.shartnoma_id, 0) = coalesce(v_shart, 0)) then
      insert into public.t2_tomon_grant (aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, loyiha_id, obyekt_id, shartnoma_id, berdi_actor_id)
      values (a.id, p_kompaniya_id, v_qarshi, 'fakt', array['korish'], v_loyiha, v_obyekt, v_shart, p_actor_id) returning id into v_id;
      perform public._t2_tomon_hodisa_yoz(a.id, null, p_kompaniya_id, p_actor_id, 'grant', null,
        jsonb_build_object('grant_id', v_id, 'resurs', 'fakt', 'amallar', jsonb_build_array('korish'), 'loyiha_id', v_loyiha, 'obyekt_id', v_obyekt, 'shartnoma_id', v_shart, 'avto', true));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'saqlandi', v_son);
end $$;

-- 4. Obyektlar ro'yxati
create or replace function public.t2_zakazchik_obyektlar_v2(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_ustama boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; x jsonb; f jsonb; v_out jsonb := '[]'::jsonb; v_egasi bigint; v_ids bigint[]; v_royxat jsonb; v_oy date; v_jami jsonb;
begin
  v := public._t2_zakazchik_obyektlar_asos(p_actor_id, p_kompaniya_id, p_obyekt_id, p_ustama);
  for x in select * from jsonb_array_elements(v) loop
    v_egasi := (x->>'qarshi_kompaniya_id')::bigint;
    if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then
      x := x || jsonb_build_object('shartnoma', null, 'f2', null);
    elsif public._t2_tomon_mijoz_mi(p_kompaniya_id, v_egasi) and jsonb_typeof(x->'f2') = 'object' then
      f := x->'f2';
      select coalesce(array_agg((r->>'akt_id')::bigint), '{}'::bigint[]),
             coalesce(jsonb_agg((r - 'jami' - 'ustama')
               || jsonb_build_object('jami', null)
               || case when jsonb_typeof(r->'ustama') = 'object' then jsonb_build_object('ustama', jsonb_build_object(
                    'ustamali', r->'ustama'->'ustamali', 'podval', r->'ustama'->'podval', 'narxsiz_qator', r->'ustama'->'narxsiz_qator')) else '{}'::jsonb end
               order by n), '[]'::jsonb),
             max((r->>'oy')::date)
        into v_ids, v_royxat, v_oy
        from jsonb_array_elements(f->'royxat') with ordinality z(r, n)
       where public._t2_tomon_f2_yuborilgan((r->>'akt_id')::bigint, v_egasi, p_kompaniya_id);
      v_jami := null;
      if p_ustama and cardinality(v_ids) > 0 then
        v_jami := case when cardinality(v_ids) = (f->>'soni')::integer then f->'ustama_jami' else public._t2_f2_ustamali(v_egasi, null, v_ids) end;
      end if;
      x := x || jsonb_build_object('f2', jsonb_build_object('soni', cardinality(v_ids), 'jami', null, 'oxirgi_oy', v_oy, 'royxat', v_royxat)
             || case when v_jami is not null then jsonb_build_object('ustama_jami', jsonb_build_object(
                  'ustamali', v_jami->'ustamali', 'podval', v_jami->'podval', 'narxsiz_qator', v_jami->'narxsiz_qator')) else '{}'::jsonb end);
    end if;
    v_out := v_out || jsonb_build_array(x);
  end loop;
  -- Qoida 5: ish topshirilgan subpudratchi obyektni ko'radi (shartnoma/F-2 siz).
  select v_out || coalesce(jsonb_agg(jsonb_build_object(
           'aloqa_id', z.aloqa_id, 'qarshi_kompaniya_id', c.id, 'qarshi_nom', c.nom,
           'qarshi_rol', case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_rol else a.taklif_rol end,
           'obyekt_id', o.id, 'obyekt_nom', o.nom, 'shartnoma', null, 'f2', null,
           'kutayotgan_taqdim', (select count(*) from public.t2_tomon_taqdim q where q.obyekt_id = o.id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat in ('yuborilgan', 'ko_rilmoqda'))
         ) order by c.nom, o.nom), '[]'::jsonb)
    into v_out
    from (select distinct on (s.kompaniya_id, s.obyekt_id) s.kompaniya_id, s.obyekt_id, s.aloqa_id
            from public.t2_sub_topshiriq s where s.sub_kompaniya_id = p_kompaniya_id and s.holat = 'faol'
           order by s.kompaniya_id, s.obyekt_id, s.id) z
    join public.t2_tomon_aloqa a on a.id = z.aloqa_id and a.holat = 'faol'
    join public.t2_kompaniya c on c.id = z.kompaniya_id
    join public.t2_obyekt o on o.id = z.obyekt_id and o.kompaniya_id = z.kompaniya_id and o.holat = 'faol'
   where (p_obyekt_id is null or o.id = p_obyekt_id)
     and public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'sub_ish', 'korish', o.id)
     and not exists (select 1 from jsonb_array_elements(v_out) y where (y->>'obyekt_id')::bigint = o.id and (y->>'qarshi_kompaniya_id')::bigint = c.id);
  return v_out;
end $$;

-- 5. "Bugun"
create or replace function public.t2_zakazchik_bugun_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob jsonb; v_kut jsonb; v jsonb; vx jsonb; vk text; v_out jsonb := '[]'::jsonb; v_egasi bigint; v_obid bigint; v_ids bigint[]; v_oy date; v_p jsonb; v_f2 jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  -- qarz = F3 (QQS bilan) - to'langan; F3 yoki to'lov RUXSATI yo'q bo'lsa NULL. To'lov yozuvi yo'q: tolangan.summa NULL (noma'lum, 0 emas), qarz = F3 (20270208000200)
  select coalesce(jsonb_agg(x2 order by x2->>'qarshi_nom', x2->>'obyekt_nom'), '[]'::jsonb) into v_ob from (
   select x || jsonb_build_object('qarz', case when jsonb_typeof(x->'f3') = 'object' and jsonb_typeof(x->'tolangan') = 'object' and (x->'f3'->>'summa') is not null
                                              then (x->'f3'->>'summa')::numeric - coalesce((x->'tolangan'->>'summa')::numeric, 0) end) x2 from (
    select jsonb_build_object(
      'aloqa_id', a.id, 'qarshi_kompaniya_id', c.id, 'qarshi_nom', c.nom, 'obyekt_id', o.id, 'obyekt_nom', o.nom,
      'shartnoma_id', sh.id, 'shartnoma_raqam', sh.raqam,
      'shartnoma_summa', case when sh.id is not null and public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'shartnoma_xulosa', 'korish', o.id)
        then coalesce((select d.jami_nds_bilan from public.t2_shartnoma_ds d where d.shartnoma_id = sh.id and d.holat = 'faol' order by d.sana desc, d.id desc limit 1), sh.jami_nds_bilan) end,
      -- Smeta / fakt / F2: YAGONA hisob yadrosi _t2_summa_paket_v1 (pudratchi ekranidagi raqam bilan aynan bir xil), grant bo'yicha qirqilgan.
      'smeta', public._t2_zakazchik_paket_v1(p_kompaniya_id, c.id, o.id, 'shartnoma_xulosa', 'smeta'),
      'fakt', public._t2_zakazchik_paket_v1(p_kompaniya_id, c.id, o.id, 'fakt', 'fakt'),
      'f2', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'f2', 'korish', o.id) then (
          select jsonb_build_object('soni', count(*), 'oxirgi_oy', max(t.oy))
            from public.t2_akt t where t.obyekt_id = o.id and t.kompaniya_id = c.id and t.tur = 'f2' and t.holat = 'tasdiqlangan')
          || coalesce(public._t2_zakazchik_paket_v1(p_kompaniya_id, c.id, o.id, 'f2', 'f2'), '{}'::jsonb) end,
      'f3', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'tolov_holati', 'korish', o.id) then (
          select jsonb_build_object('soni', count(*), 'summa', sum(f.sotuv_summa), 'oxirgi_sana', max(f.sotuv_sana))
            from public.t2_forma3 f where f.kompaniya_id = c.id and f.manba = 'sotuv' and f.holat <> 'bekor'
             and (f.obyekt_id = o.id or (sh.id is not null and f.shartnoma_id = sh.id))) end,
      'tolangan', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'tolov_holati', 'korish', o.id) then (
          select jsonb_build_object('soni', count(*), 'summa', sum(case when t3.tur = 'qaytarim' then -abs(t3.summa) else t3.summa end), 'oxirgi_sana', max(t3.sana))
            from public.t2_tolov t3 where t3.kompaniya_id = c.id and t3.holat <> 'bekor'
             and (t3.obyekt_id = o.id or (sh.id is not null and t3.shartnoma_id = sh.id))) end,
      'xabar_kutilmoqda', (select coalesce(sum(x2.summa), 0) from public.t2_tomon_tolov x2 where x2.tolovchi_kompaniya_id = p_kompaniya_id and x2.obyekt_id = o.id and x2.holat = 'xabar'),
      'kutayotgan_taqdim', (select count(*) from public.t2_tomon_taqdim q3 where q3.obyekt_id = o.id and q3.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q3.holat in ('yuborilgan','ko_rilmoqda')),
      'ochiq_murojaat', (select count(*) from public.t2_tomon_murojaat m where m.obyekt_id = o.id and m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat in ('ochiq','bajarildi'))
    ) x
      from public.t2_tomon_aloqa a
      join public.t2_kompaniya c on c.id = public._t2_tomon_qarshi(a, p_kompaniya_id)
      join public.t2_obyekt o on o.kompaniya_id = c.id and o.holat = 'faol'
      left join lateral (select s.id, s.raqam, s.jami_nds_bilan from public.t2_shartnoma s join public.t2_shartnoma_bog b on b.shartnoma_id = s.id and b.holat = 'faol'
                          where b.obyekt_id = o.id and s.holat = 'faol' order by s.asosiy desc nulls last, s.id limit 1) sh on true
     where a.holat = 'faol' and (a.taklif_kompaniya_id = p_kompaniya_id or a.qabul_kompaniya_id = p_kompaniya_id)
       and public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'obyekt_holat', 'korish', o.id)
   ) s0
  ) s;

  select jsonb_build_object(
    'taqdim', coalesce((select jsonb_object_agg(r, n) from (select q.resurs r, count(*) n from public.t2_tomon_taqdim q
                         where q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat in ('yuborilgan','ko_rilmoqda') group by q.resurs) z), '{}'::jsonb),
    'murojaat_menga_ochiq', (select count(*) from public.t2_tomon_murojaat m where m.ijrochi_kompaniya_id = p_kompaniya_id and m.holat = 'ochiq'),
    'murojaat_tekshiruv', (select count(*) from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat = 'bajarildi'),
    'murojaat_kechikkan', (select count(*) from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat = 'ochiq' and m.muddat < current_date),
    'tolov_xabar_kutilmoqda', (select count(*) from public.t2_tomon_tolov x where x.tolovchi_kompaniya_id = p_kompaniya_id and x.holat = 'xabar')
  ) into v_kut;
  v := jsonb_build_object('ok', true, 'obyektlar', v_ob, 'kutayotgan', v_kut, 'sana', current_date);

  -- Maxfiylik (20270227100000): subpudratchiga pulsiz; buyurtmachi darajasiga ustamasiz va yuborilmagan F-2 siz.
  for vx in select * from jsonb_array_elements(v->'obyektlar') loop
    v_egasi := (vx->>'qarshi_kompaniya_id')::bigint; v_obid := (vx->>'obyekt_id')::bigint;
    if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then
      vx := vx || jsonb_build_object('shartnoma_id', null, 'shartnoma_raqam', null, 'shartnoma_summa', null, 'smeta', null, 'fakt', null,
                                   'f2', null, 'f3', null, 'tolangan', null, 'qarz', null);
    elsif public._t2_tomon_mijoz_mi(p_kompaniya_id, v_egasi) then
      foreach vk in array array['smeta', 'fakt'] loop
        if jsonb_typeof(vx->vk) = 'object' then vx := jsonb_set(vx, array[vk], (vx->vk) - 'ustamasiz'); end if;
      end loop;
      if jsonb_typeof(vx->'f2') = 'object' then
        select coalesce(array_agg(t.id), '{}'::bigint[]), max(t.oy) into v_ids, v_oy from public.t2_akt t
         where t.obyekt_id = v_obid and t.kompaniya_id = v_egasi and t.tur = 'f2' and t.holat = 'tasdiqlangan'
           and public._t2_tomon_f2_yuborilgan(t.id, v_egasi, p_kompaniya_id);
        v_f2 := jsonb_build_object('soni', cardinality(v_ids), 'oxirgi_oy', v_oy);
        if cardinality(v_ids) > 0 then
          select s.paket into v_p from public._t2_summa_paket_v1(array[v_obid], 'aktlar', v_ids) s where s.obyekt_id = v_obid;
          if v_p is not null then
            v_f2 := v_f2 || jsonb_build_object('qqs_bilan', v_p->'qqs_bilan', 'ustamali', v_p->'ustamali',
              'narxsiz_soni', coalesce((v_p->>'narxsiz_soni')::integer, 0), 'qator_soni', coalesce((v_p->>'qator_soni')::integer, 0));
          end if;
        end if;
        vx := jsonb_set(vx, array['f2'], v_f2);
      end if;
    end if;
    v_out := v_out || jsonb_build_array(vx);
  end loop;
  select v_out || coalesce(jsonb_agg(jsonb_build_object(
           'aloqa_id', z.aloqa_id, 'qarshi_kompaniya_id', c.id, 'qarshi_nom', c.nom, 'obyekt_id', o.id, 'obyekt_nom', o.nom,
           'shartnoma_id', null, 'shartnoma_raqam', null, 'shartnoma_summa', null, 'smeta', null, 'fakt', null, 'f2', null, 'f3', null,
           'tolangan', null, 'qarz', null, 'xabar_kutilmoqda', 0,
           'kutayotgan_taqdim', (select count(*) from public.t2_tomon_taqdim q where q.obyekt_id = o.id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat in ('yuborilgan', 'ko_rilmoqda')),
           'ochiq_murojaat', (select count(*) from public.t2_tomon_murojaat m where m.obyekt_id = o.id and m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat in ('ochiq', 'bajarildi'))
         ) order by c.nom, o.nom), '[]'::jsonb)
    into v_out
    from (select distinct on (s.kompaniya_id, s.obyekt_id) s.kompaniya_id, s.obyekt_id, s.aloqa_id
            from public.t2_sub_topshiriq s where s.sub_kompaniya_id = p_kompaniya_id and s.holat = 'faol'
           order by s.kompaniya_id, s.obyekt_id, s.id) z
    join public.t2_tomon_aloqa a on a.id = z.aloqa_id and a.holat = 'faol'
    join public.t2_kompaniya c on c.id = z.kompaniya_id
    join public.t2_obyekt o on o.id = z.obyekt_id and o.kompaniya_id = z.kompaniya_id and o.holat = 'faol'
   where public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'sub_ish', 'korish', o.id)
     and not exists (select 1 from jsonb_array_elements(v_out) y where (y->>'obyekt_id')::bigint = o.id and (y->>'qarshi_kompaniya_id')::bigint = c.id);
  return v || jsonb_build_object('obyektlar', v_out);
end $$;

-- 6. Taqdimlar ro'yxati
create or replace function public.t2_tomon_taqdimlar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_yonalish text, p_holat text, p_aloqa_id bigint, p_limit integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  v := public._t2_tomon_taqdimlar_asos(p_actor_id, p_kompaniya_id, p_yonalish, p_holat, p_aloqa_id, p_limit);
  select coalesce(jsonb_agg(case when q.resurs = 'f2' and q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id
                                      and public._t2_tomon_mijoz_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id)
                                 then z.e || jsonb_build_object('summa', null) else z.e end order by z.n), '[]'::jsonb)
    into v
    from jsonb_array_elements(v) with ordinality z(e, n)
    join public.t2_tomon_taqdim q on q.id = (z.e->>'id')::bigint
   where not (q.resurs = 'f2' and q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and public._t2_tomon_sub_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id));
  return v;
end $$;

-- 7. Qoida 4: buyurtmachi darajasidagi qator o'qishi: hajm kesimi, izohlar soni va akt jami (yadro: _t2_f2_ustamali).
--    Qator bo'yicha summa/narx BERILMAYDI: ustamali summaning qator kesimi yadroda yo'q.
create or replace function public.t2_tomon_taqdim_tafsilot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; q public.t2_tomon_taqdim; a public.t2_akt; v_q jsonb := '[]'::jsonb; v_u jsonb;
begin
  v := public._t2_tomon_tafsilot_asos(p_actor_id, p_kompaniya_id, p_taqdim_id);
  if (v->>'ok') is distinct from 'true' then return v; end if;
  select * into q from public.t2_tomon_taqdim where id = p_taqdim_id;
  if q.resurs <> 'f2' or q.manba_jadval <> 't2_akt' or q.taqdim_etuvchi_kompaniya_id = p_kompaniya_id then return v; end if;
  if public._t2_tomon_sub_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Taqdim topilmadi');
  end if;
  if not public._t2_tomon_mijoz_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then return v; end if;
  v := jsonb_set(v, '{taqdim,summa}', 'null'::jsonb);
  v := jsonb_set(v, '{taqdim,snapshot}', coalesce(v->'taqdim'->'snapshot', '{}'::jsonb) - 'hujjat_jami');
  if not public._t2_tomon_f2_yuborilgan(q.manba_id, q.taqdim_etuvchi_kompaniya_id, p_kompaniya_id) then
    return v || jsonb_build_object('qatorlar', '[]'::jsonb, 'qator_jami', 0, 'qisqartirilgan', false);
  end if;
  select * into a from public.t2_akt where id = q.manba_id;
  if public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then v_u := public._t2_f2_ustamali(q.taqdim_etuvchi_kompaniya_id, null, array[a.id]); end if;
  with oldingi as (
    select aq.qator_id, sum(coalesce(aq.certified_quantity, aq.hajm)) as h
      from public.t2_akt b join public.t2_akt_qator aq on aq.akt_id = b.id
     where b.obyekt_id = a.obyekt_id and b.kompaniya_id = a.kompaniya_id and b.tur = 'f2' and b.lifecycle_status = 'approved' and b.holat is distinct from 'bekor'
       and (coalesce(b.oy, date '1900-01-01'), b.id) < (coalesce(a.oy, date '1900-01-01'), a.id)
       and public._t2_tomon_f2_yuborilgan(b.id, q.taqdim_etuvchi_kompaniya_id, q.qabul_qiluvchi_kompaniya_id)
     group by aq.qator_id
  )
  select coalesce(jsonb_agg((z.e - 'narx' - 'summa' - 'narx_manba') || jsonb_build_object(
           'narx', null, 'summa', null,
           'smeta_hajm', qq.hajm,
           'oldingi_hajm', coalesce(o.h, 0),
           'joriy_hajm', z.e->'hajm',
           'qoldiq_hajm', qq.hajm - coalesce(o.h, 0) - (z.e->>'hajm')::numeric,
           'izoh_soni', (select count(*) from public.t2_izoh i where i.manba_jadval = 't2_akt_qator' and i.manba_id = (z.e->>'akt_qator_id')::bigint
                          and (i.kompaniya_id = p_kompaniya_id or i.aloqa_id = q.aloqa_id)),
           'izoh_ochiq', (select count(*) from public.t2_izoh i where i.manba_jadval = 't2_akt_qator' and i.manba_id = (z.e->>'akt_qator_id')::bigint
                          and i.holat = 'faol' and (i.kompaniya_id = p_kompaniya_id or i.aloqa_id = q.aloqa_id))
         ) order by z.n), '[]'::jsonb)
    into v_q
    from jsonb_array_elements(v->'qatorlar') with ordinality z(e, n)
    left join public.t2_qator qq on qq.id = (z.e->>'qator_id')::bigint
    left join oldingi o on o.qator_id = qq.id;
  return v || jsonb_build_object('qatorlar', v_q, 'mijoz_jami', case when v_u is not null then
    jsonb_build_object('ustamali', v_u->'ustamali', 'qqs_bilan', v_u->'paket'->'qqs_bilan', 'narxsiz_soni', v_u->'narxsiz_qator') end);
end $$;

-- 8. "Mendan nima kutilyapti"
create or replace function public.t2_kutilmoqda_v1(p_kompaniya_id bigint, p_actor_id bigint, p_limit integer default 50, p_offset integer default 0, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; e jsonb; q public.t2_tomon_taqdim; v_out jsonb := '[]'::jsonb; v_minus integer := 0; v_oqimagan integer := 0;
begin
  v := public._t2_kutilmoqda_asos(p_kompaniya_id, p_actor_id, p_limit, p_offset, p_obyekt_id);
  for e in select * from jsonb_array_elements(v->'qatorlar') loop
    if e->>'manba_jadval' = 't2_tomon_taqdim' then
      select * into q from public.t2_tomon_taqdim where id = (e->>'manba_id')::bigint;
      if q.resurs = 'f2' and q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id then
        if public._t2_tomon_sub_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then
          v_minus := v_minus + 1;
          if (e->>'oqilmagan') = 'true' then v_oqimagan := v_oqimagan + 1; end if;
          continue;
        end if;
        if public._t2_tomon_mijoz_mi(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then e := e || jsonb_build_object('summa', null); end if;
      end if;
    end if;
    v_out := v_out || jsonb_build_array(e);
  end loop;
  return v || jsonb_build_object('qatorlar', v_out, 'jami', (v->>'jami')::integer - v_minus, 'oqilmagan', (v->>'oqilmagan')::integer - v_oqimagan);
end $$;

-- 9. Tomon grafigi: pudratchidan boshqa ko'ruvchiga F-2 reestri, tannarx summalari berilmaydi.
create or replace function public.t2_tomon_grafik_v1(p_actor_id bigint, p_kompaniya_id bigint, p_beruvchi_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_sub boolean; k text;
begin
  v := public._t2_tomon_grafik_asos(p_actor_id, p_kompaniya_id, p_beruvchi_kompaniya_id, p_obyekt_id);
  v_sub := public._t2_tomon_sub_mi(p_kompaniya_id, p_beruvchi_kompaniya_id);
  if not v_sub and not public._t2_tomon_mijoz_mi(p_kompaniya_id, p_beruvchi_kompaniya_id) then return v; end if;
  v := v || jsonb_build_object('f2_oylik', '[]'::jsonb, 'razdellar', coalesce((
         select jsonb_agg(z.r || jsonb_build_object('summa', null, 'fakt_summa', null) order by z.n)
           from jsonb_array_elements(v->'razdellar') with ordinality z(r, n)), '[]'::jsonb));
  foreach k in array array['paket_smeta', 'paket_fakt'] loop
    v := v || jsonb_build_object(k, case when not v_sub and jsonb_typeof(v->k) = 'object' then jsonb_build_object(
           'qqs_bilan', v->k->'qqs_bilan', 'ustamali', v->k->'ustamali', 'qqs', v->k->'qqs', 'qqs_foiz', v->k->'qqs_foiz',
           'narxsiz_soni', v->k->'narxsiz_soni', 'qator_soni', v->k->'qator_soni') end);
  end loop;
  if v_sub or not public.t2_tomon_ruxsat_bor(p_kompaniya_id, p_beruvchi_kompaniya_id, 'tolov_holati', 'korish', p_obyekt_id) then
    v := v || jsonb_build_object('tolov_oylik', '[]'::jsonb);
  end if;
  return v;
end $$;

-- 10. Subpudratchi to'lovi: faqat SHU subpudratchining subpudrat shartnomasi bo'yicha. Asosiy shartnoma tanlangan bo'lsa - noma'lum (NULL).
create or replace function public._t2_sub_shartnoma_ozimniki(p_shartnoma_id bigint, p_sub bigint, p_gc bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_gc and lower(coalesce(s.turi, '')) like '%subpud%')
     and not exists (select 1 from public.t2_sub_topshiriq t where t.shartnoma_id = p_shartnoma_id and t.sub_kompaniya_id <> p_sub)
     and not exists (select 1 from public.t2_shartnoma_tomon x where x.shartnoma_id = p_shartnoma_id and lower(x.rol) like '%sub%'
                      and x.tomon_kompaniya_id is not null and x.tomon_kompaniya_id <> p_sub)
$$;

create or replace function public.t2_sub_tolov_holati_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  v := public._t2_sub_tolov_asos(p_actor_id, p_kompaniya_id);
  return v || jsonb_build_object('aktlar', coalesce((
    select jsonb_agg(case when public._t2_sub_shartnoma_ozimniki((z.e->>'shartnoma_id')::bigint, p_kompaniya_id, s.kompaniya_id)
                          then z.e else z.e || jsonb_build_object('tolangan', null) end order by z.n)
      from jsonb_array_elements(v->'aktlar') with ordinality z(e, n)
      join public.t2_sub_akt s on s.id = (z.e->>'akt_id')::bigint), '[]'::jsonb));
end $$;

-- 11. Qoida 6: chizma faqat obyekt ishtirokchilariga.
create or replace function public._t2_obyekt_ishtirokchi(p_kompaniya_id bigint, p_obyekt_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and (
       o.kompaniya_id = p_kompaniya_id
    or exists (select 1 from public.t2_tomon_grant g join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
                where g.holat = 'faol' and g.beruvchi_kompaniya_id = o.kompaniya_id and g.oluvchi_kompaniya_id = p_kompaniya_id
                  and (g.obyekt_id = o.id or (g.loyiha_id is not null and g.loyiha_id = o.loyiha_id)
                       or (g.shartnoma_id is not null and exists (select 1 from public.t2_shartnoma_bog b where b.obyekt_id = o.id and b.shartnoma_id = g.shartnoma_id and b.holat = 'faol'))))
    or exists (select 1 from public.t2_sub_topshiriq s where s.obyekt_id = o.id and s.sub_kompaniya_id = p_kompaniya_id and s.holat = 'faol')
    or exists (select 1 from public.t2_tomon_vakolat v join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
                where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.obyekt_id = o.id)
    or exists (select 1 from public.t2_tomon_taqdim q where q.obyekt_id = o.id and q.resurs <> 'chizma' and q.holat <> 'qaytarilgan'
                and ((q.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id = o.kompaniya_id)
                  or (q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.taqdim_etuvchi_kompaniya_id = o.kompaniya_id)))))
$$;

-- Obyektga aloqasi yo'q qabul qiluvchi bor-yo'qligi (boshqa xatolar "asos" funksiyada tekshiriladi).
create or replace function public._t2_chizma_begona_aloqa(p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[])
returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select a.id
    from public.t2_chizma_revizya r
    join public.t2_chizma_toplam t on t.id = r.toplam_id and t.kompaniya_id = p_kompaniya_id
    join public.t2_tomon_aloqa a on a.id = any (coalesce(nullif(p_aloqa_idlar, '{}'::bigint[]), array[t.aloqa_id]))
   where r.id = p_revizya_id and a.holat = 'faol' and (a.taklif_kompaniya_id = p_kompaniya_id or a.qabul_kompaniya_id = p_kompaniya_id)
     and a.id is distinct from t.aloqa_id
     and not public._t2_obyekt_ishtirokchi(public._t2_tomon_qarshi(a, p_kompaniya_id), t.obyekt_id)
   order by a.id limit 1
$$;

create or replace function public.t2_chizma_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[], p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'design.issue');
  if public._t2_chizma_begona_aloqa(p_kompaniya_id, p_revizya_id, p_aloqa_idlar) is not null then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_OBYEKTDA_EMAS', 'error', 'Qabul qiluvchi bu obyekt ishtirokchisi emas');
  end if;
  return public._t2_chizma_chiqar_asos(p_actor_id, p_kompaniya_id, p_revizya_id, p_aloqa_idlar, p_izoh);
end $$;

create or replace function public.t2_chizma_buyurtmachiga_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[],
  p_izoh text, p_buyurtmachi_aloqa_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'design.issue');
  if public._t2_chizma_begona_aloqa(p_kompaniya_id, p_revizya_id, p_aloqa_idlar) is not null
     or (p_buyurtmachi_aloqa_id is not null and public._t2_chizma_begona_aloqa(p_kompaniya_id, p_revizya_id, array[p_buyurtmachi_aloqa_id]) is not null) then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_OBYEKTDA_EMAS', 'error', 'Qabul qiluvchi bu obyekt ishtirokchisi emas');
  end if;
  return public._t2_chizma_buyurtmachiga_asos(p_actor_id, p_kompaniya_id, p_revizya_id, p_aloqa_idlar, p_izoh, p_buyurtmachi_aloqa_id);
end $$;

-- Ro'yxat: mavjud javob + 'ishtirokchilar' (tanlash mumkin bo'lgan aloqa id lari).
create or replace function public.t2_chizma_buyurtmachi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_toplam_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  v := public._t2_chizma_buyurtmachi_asos(p_actor_id, p_kompaniya_id, p_toplam_id);
  if (v->>'ok') is distinct from 'true' then return v; end if;
  return v || jsonb_build_object('ishtirokchilar', coalesce((
    select jsonb_agg(a.id order by a.id)
      from public.t2_chizma_toplam t
      join public.t2_tomon_aloqa a on a.holat = 'faol' and (a.taklif_kompaniya_id = p_kompaniya_id or a.qabul_kompaniya_id = p_kompaniya_id)
     where t.id = p_toplam_id and t.kompaniya_id = p_kompaniya_id
       and (a.id = t.aloqa_id or public._t2_obyekt_ishtirokchi(public._t2_tomon_qarshi(a, p_kompaniya_id), t.obyekt_id))), '[]'::jsonb));
end $$;

-- 12. Huquqlar: faqat service_role; "asos" va yordamchilar to'g'ridan chaqirilmaydi.
revoke all on function public._t2_zakazchik_obyektlar_asos(bigint, bigint, bigint, boolean),
  public._t2_tomon_taqdimlar_asos(bigint, bigint, text, text, bigint, integer), public._t2_tomon_tafsilot_asos(bigint, bigint, bigint),
  public._t2_kutilmoqda_asos(bigint, bigint, integer, integer, bigint), public._t2_tomon_grafik_asos(bigint, bigint, bigint, bigint),
  public._t2_sub_tolov_asos(bigint, bigint),
  public._t2_chizma_chiqar_asos(bigint, bigint, bigint, bigint[], text), public._t2_chizma_buyurtmachiga_asos(bigint, bigint, bigint, bigint[], text, bigint),
  public._t2_chizma_buyurtmachi_asos(bigint, bigint, bigint), public._t2_tomon_aloqa_sub(bigint, bigint), public._t2_tomon_sub_mi(bigint, bigint),
  public._t2_tomon_mijoz_mi(bigint, bigint), public._t2_tomon_f2_yuborilgan(bigint, bigint, bigint), public._t2_tomon_grant_sub_qorovul(),
  public._t2_tomon_taqdim_sub_qorovul(), public._t2_sub_shartnoma_ozimniki(bigint, bigint, bigint),
  public._t2_obyekt_ishtirokchi(bigint, bigint), public._t2_chizma_begona_aloqa(bigint, bigint, bigint[])
  from public, anon, authenticated, service_role;
revoke all on function public.t2_tomon_grant_saqla_v1(bigint, bigint, bigint, jsonb), public.t2_zakazchik_obyektlar_v2(bigint, bigint, bigint, boolean),
  public.t2_zakazchik_bugun_v1(bigint, bigint), public.t2_tomon_taqdimlar_v1(bigint, bigint, text, text, bigint, integer),
  public.t2_tomon_taqdim_tafsilot_v1(bigint, bigint, bigint), public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint),
  public.t2_tomon_grafik_v1(bigint, bigint, bigint, bigint), public.t2_sub_tolov_holati_v1(bigint, bigint),
  public.t2_chizma_chiqar_v1(bigint, bigint, bigint, bigint[], text), public.t2_chizma_buyurtmachiga_chiqar_v1(bigint, bigint, bigint, bigint[], text, bigint),
  public.t2_chizma_buyurtmachi_v1(bigint, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.t2_tomon_grant_saqla_v1(bigint, bigint, bigint, jsonb), public.t2_zakazchik_obyektlar_v2(bigint, bigint, bigint, boolean),
  public.t2_zakazchik_bugun_v1(bigint, bigint), public.t2_tomon_taqdimlar_v1(bigint, bigint, text, text, bigint, integer),
  public.t2_tomon_taqdim_tafsilot_v1(bigint, bigint, bigint), public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint),
  public.t2_tomon_grafik_v1(bigint, bigint, bigint, bigint), public.t2_sub_tolov_holati_v1(bigint, bigint),
  public.t2_chizma_chiqar_v1(bigint, bigint, bigint, bigint[], text), public.t2_chizma_buyurtmachiga_chiqar_v1(bigint, bigint, bigint, bigint[], text, bigint),
  public.t2_chizma_buyurtmachi_v1(bigint, bigint, bigint)
  to service_role;
-- Eski v1 ro'yxat (shlyuz ishlatmaydi, filtrsiz F-2 summasi beradi) yopiladi.
revoke all on function public.t2_zakazchik_obyektlar_v1(bigint, bigint) from public, anon, authenticated, service_role;

comment on function public.t2_tomon_taqdim_tafsilot_v1(bigint, bigint, bigint) is 'versiya: tarix - buyurtmachi qatorlari smeta qatorini id bo''yicha o''qiydi.';
commit;
