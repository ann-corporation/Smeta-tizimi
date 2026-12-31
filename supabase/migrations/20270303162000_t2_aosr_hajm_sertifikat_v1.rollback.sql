-- Rollback 20270303162000: yetti funksiya oldingi ta'rifiga (20270203000800, 20270212002200, 20270212009800) qaytadi, yordamchilar va hajm qorovuli o'chadi.
-- Tasdiqlangan oldingi hajm yozilgan bo'lsa t2_aosr_bog ustunlari saqlanadi (ma'lumot yo'qolmaydi, eski kod ularni o'qimaydi).
begin;
drop trigger if exists t2_aosr_hajm_qorovul on public.t2_aosr;
drop function if exists public._t2_aosr_hajm_qorovul_v1();
create or replace function public.t2_f2_aosr_qamrov_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_taqdim_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q public.t2_tomon_taqdim; v_akt bigint; v_egasi bigint; v_obyekt bigint; v_fakt boolean; v_qatorlar jsonb; v_sum jsonb; v_jami integer;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_taqdim_id is not null then
    select * into q from public.t2_tomon_taqdim where id = p_taqdim_id;
    if not found or q.resurs <> 'f2' or q.manba_jadval <> 't2_akt' or (q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'F2 taqdimi topilmadi');
    end if;
    v_akt := q.manba_id; v_egasi := q.taqdim_etuvchi_kompaniya_id; v_obyekt := q.obyekt_id;
  else
    select a.id, a.kompaniya_id, a.obyekt_id into v_akt, v_egasi, v_obyekt from public.t2_akt a where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2';
    if v_akt is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'F2 topilmadi'); end if;
  end if;
  v_fakt := v_egasi = p_kompaniya_id or public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'fakt', 'korish', v_obyekt);

  with ln as (
    select aq.id as akt_qator_id, aq.qator_id, qq.tur, qq.kod, qq.nom, qq.birlik,
           coalesce(aq.certified_quantity, aq.hajm) as f2_hajm,
           (qq.tur in ('rs', 'mat', 'ob') and pq.tur = 'bl') as resurs,
           case when qq.nom is null or btrim(qq.nom) = '' then null
                when qq.tur not in ('bl', 'mat', 'ob') then false
                else public.t2_yashirin_mi(qq.nom) end as yashirin
      from public.t2_akt_qator aq
      join public.t2_qator qq on qq.id = aq.qator_id
      left join public.t2_qator pq on pq.id = qq.ota_id
     where aq.akt_id = v_akt),
  ax as (
    select a.id, public._t2_aosr_asos_holat_v1(a.id, v_egasi) as asos
      from public.t2_aosr a where a.kompaniya_id = v_egasi and a.obyekt_id = v_obyekt and a.holat <> 'bekor'),
  cv as (
    select l.akt_qator_id,
           count(ax.id) as bog_soni,
           count(ax.id) filter (where ax.asos in ('tasdiqlangan', 'qogoz')) as tasdiq_soni,
           count(ax.id) filter (where ax.asos in ('tasdiqlangan', 'qogoz') and b.hajm is null) as tasdiq_hajmsiz,
           sum(b.hajm) filter (where ax.asos in ('tasdiqlangan', 'qogoz')) as tasdiq_hajm,
           coalesce(jsonb_agg(jsonb_build_object('aosr_id', ax.id, 'asos', ax.asos, 'hajm', b.hajm) order by ax.id) filter (where ax.id is not null), '[]'::jsonb) as aosrlar
      from ln l
      left join public.t2_aosr_bog b on b.qator_id = l.qator_id and not l.resurs
      left join ax on ax.id = b.aosr_id
     group by l.akt_qator_id),
  r as (
    select l.*, c.bog_soni, c.tasdiq_hajm, c.aosrlar,
           case when l.resurs then 'resurs_qatori'
                when c.tasdiq_soni > 0 then
                  case when l.f2_hajm is null or (c.tasdiq_hajm is null) then 'hajm_nomalum'
                       when c.tasdiq_hajm >= l.f2_hajm - 0.0005 then 'qoplangan'
                       when c.tasdiq_hajmsiz > 0 then 'hajm_nomalum'
                       else 'qisman' end
                when c.bog_soni > 0 then 'kutmoqda'
                when l.yashirin is true then 'yoq'
                when l.yashirin is false then 'kerak_emas'
                else 'nomalum' end as holat,
           h.fakt_hajm
      from ln l join cv c using (akt_qator_id)
      left join public.t2_qator_holat h on h.qator_id = l.qator_id)
  select jsonb_build_object(
           'jami_qator', count(*),
           'resurs_qatori', count(*) filter (where holat = 'resurs_qatori'),
           'qoplangan', count(*) filter (where holat = 'qoplangan'),
           'qisman', count(*) filter (where holat = 'qisman'),
           'hajm_nomalum', count(*) filter (where holat = 'hajm_nomalum'),
           'kutmoqda', count(*) filter (where holat = 'kutmoqda'),
           'yoq', count(*) filter (where holat = 'yoq'),
           'nomalum', count(*) filter (where holat = 'nomalum'),
           'kerak_emas', count(*) filter (where holat = 'kerak_emas'),
           'ochiq_soni', count(*) filter (where holat in ('qisman', 'hajm_nomalum', 'kutmoqda', 'yoq', 'nomalum')),
           'fakt_korinadi', v_fakt),
         (select coalesce(jsonb_agg(jsonb_build_object('akt_qator_id', z.akt_qator_id, 'qator_id', z.qator_id, 'kod', z.kod, 'nom', z.nom, 'birlik', z.birlik,
                 'f2_hajm', z.f2_hajm, 'fakt_hajm', case when v_fakt then z.fakt_hajm end, 'yashirin', z.yashirin, 'holat', z.holat,
                 'tasdiq_hajm', z.tasdiq_hajm, 'aosrlar', z.aosrlar) order by z.akt_qator_id), '[]'::jsonb)
            from (select * from r order by akt_qator_id limit 1000) z),
         count(*)::integer
    into v_sum, v_qatorlar, v_jami from r;
  return jsonb_build_object('ok', true, 'akt_id', v_akt, 'xulosa', v_sum, 'qatorlar', v_qatorlar, 'qisqartirilgan', v_jami > 1000);
end $$;
revoke all on function public.t2_f2_aosr_qamrov_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_f2_aosr_qamrov_v1(bigint, bigint, bigint, bigint) to service_role;
-- Buyurtmachi vakili yo'li (20270303181000) qo'llangan bo'lsa uning sharti saqlanadi: vakil ham F-2 ning yashirin ishlar qamrovini ochadi.
do $yama$ declare d text; eski constant text := $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id)$q$; begin
  if to_regprocedure('public._t2_tomon_qabul_tomoni_v1(bigint,public.t2_tomon_taqdim)') is null then return; end if;
  d := pg_get_functiondef('public.t2_f2_aosr_qamrov_v1(bigint,bigint,bigint,bigint)'::regprocedure);
  if position('_t2_tomon_qabul_tomoni_v1' in d) > 0 then return; end if;
  if position(eski in d) = 0 then raise exception '20270303162000: t2_f2_aosr_qamrov_v1 da vakil sharti uchun langar topilmadi'; end if;
  execute replace(d, eski, $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q))$q$);
end $yama$;
create or replace function public._t2_aosr_natural_ishlatilgan_v1(p_qator_id bigint, p_istisno_aosr_id bigint default null)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(b.hajm_natural), 0)
    from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
   where b.qator_id = p_qator_id and b.hajm_natural is not null and (p_istisno_aosr_id is null or b.aosr_id <> p_istisno_aosr_id)
$$;

create or replace function public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id bigint, p_qator_id bigint, p_jami numeric, p_birlik text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare q record; poz public.t2_aosr_pozitsiya; v_used numeric; v_b text := btrim(coalesce(p_birlik, ''));
begin
  if p_jami is null or p_jami <= 0 then
    return jsonb_build_object('ok', false, 'code', 'JAMI_NOTOGRI', 'error', 'jami_natural > 0 bo''lishi shart: qator ' || p_qator_id);
  end if;
  select qq.id, qq.tur into q from public.t2_qator qq join public.t2_obyekt o on o.id = qq.obyekt_id and o.kompaniya_id = p_kompaniya_id
   where qq.id = p_qator_id and coalesce(qq.versiya_holat, 'faol') = 'faol';
  if not found or q.tur not in ('bl', 'mat', 'ob') then
    return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ', 'error', 'Qator (ish/material/uskuna) topilmadi: ' || p_qator_id);
  end if;
  select * into poz from public.t2_aosr_pozitsiya where qator_id = p_qator_id for update;
  if found then
    if v_b = '' then v_b := poz.birlik; end if;
    v_used := public._t2_aosr_natural_ishlatilgan_v1(p_qator_id);
    if lower(v_b) <> lower(poz.birlik) and v_used > 0 then
      return jsonb_build_object('ok', false, 'code', 'BIRLIK_NOMOS', 'error', 'Aktlar ' || poz.birlik || ' da yozilgan, birlikni o''zgartirib bo''lmaydi: qator ' || p_qator_id);
    end if;
    if p_jami < v_used then
      return jsonb_build_object('ok', false, 'code', 'JAMI_KICHIK', 'error', 'jami_natural aktlar yopgan hajmdan (' || v_used || ') kichik bo''lmasin: qator ' || p_qator_id);
    end if;
  elsif v_b = '' then
    return jsonb_build_object('ok', false, 'code', 'BIRLIK_KERAK', 'error', 'birlik majburiy (dona, kompl, m...): qator ' || p_qator_id);
  end if;
  insert into public.t2_aosr_pozitsiya (qator_id, kompaniya_id, jami_natural, birlik) values (p_qator_id, p_kompaniya_id, p_jami, v_b)
    on conflict (qator_id) do update set jami_natural = excluded.jami_natural, birlik = excluded.birlik, yangilandi = now();
  return jsonb_build_object('ok', true, 'qator_id', p_qator_id, 'jami_natural', p_jami, 'birlik', v_b);
end $$;

create or replace function public._t2_aosr_bog_natural_tr_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare poz public.t2_aosr_pozitsiya; v_holat text; v_used numeric;
begin
  if new.hajm_natural is null then return new; end if;
  select holat into v_holat from public.t2_aosr where id = new.aosr_id;
  select * into poz from public.t2_aosr_pozitsiya where qator_id = new.qator_id for update;
  if not found then
    raise exception 'POZITSIYA_JAMI_YOQ: natural hajm uchun avval pozitsiya jami (jami_natural, birlik) belgilansin: qator %', new.qator_id;
  end if;
  if new.birlik is null then new.birlik := poz.birlik;
  elsif lower(btrim(new.birlik)) <> lower(poz.birlik) then
    raise exception 'BIRLIK_NOMOS: pozitsiya birligi %, akt birligi %: qator %', poz.birlik, new.birlik, new.qator_id;
  end if;
  if v_holat is not distinct from 'bekor' then return new; end if;
  select coalesce(sum(b.hajm_natural), 0) into v_used
    from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
   where b.qator_id = new.qator_id and b.hajm_natural is not null and b.aosr_id <> new.aosr_id;
  if v_used + new.hajm_natural > poz.jami_natural then
    raise exception 'NATURAL_ORTIQCHA: qator % jami % %, boshqa aktlar % yopgan, bu akt % - oshib ketadi', new.qator_id, poz.jami_natural, poz.birlik, v_used, new.hajm_natural;
  end if;
  return new;
end $$;

create or replace view public.t2_aosr_natural_qamrov_v1 with (security_invoker = true) as
select p.qator_id, h.obyekt_id, p.kompaniya_id, h.kod, h.nom, p.birlik, p.jami_natural,
       coalesce(sum(b.hajm_natural) filter (where a.id is not null), 0) as qamralgan_natural,
       coalesce(sum(b.hajm_natural) filter (where a.holat in ('tasdiqlangan', 'qogoz')), 0) as tasdiqlangan_natural,
       p.jami_natural - coalesce(sum(b.hajm_natural) filter (where a.id is not null), 0) as qoldiq_natural,
       (count(a.id))::integer as akt_soni,
       (count(a.id) filter (where a.holat = 'yangi'))::integer as ochiq_akt_soni,
       trim_scale(coalesce(sum(b.hajm_natural) filter (where a.id is not null), 0))::text || '/' || trim_scale(p.jami_natural)::text || ' ' || p.birlik || ' yopildi' as matn
  from public.t2_aosr_pozitsiya p
  left join public.t2_qator_holat h on h.qator_id = p.qator_id
  left join public.t2_aosr_bog b on b.qator_id = p.qator_id and b.hajm_natural is not null
  left join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
 group by p.qator_id, h.obyekt_id, p.kompaniya_id, h.kod, h.nom, p.birlik, p.jami_natural;

create or replace function public._t2_aosr_ulush_ishlatilgan_v1(p_qator_id bigint, p_istisno_aosr_id bigint default null)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(b.hajm), 0)
    from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
   where b.qator_id = p_qator_id and (p_istisno_aosr_id is null or b.aosr_id <> p_istisno_aosr_id)
$$;

create or replace function public._t2_aosr_toldir_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_loyiha bigint; v_razdel bigint; v_ids bigint[]; v_n integer;
  v_reg jsonb := '{}'::jsonb; v_rol text; v_i record; v_ord text[]; v_blank text; v_bor boolean := false;
  v_ox record; v_oxk jsonb := '[]'::jsonb; v_e jsonb; v_el jsonb; v_maprol text; v_k jsonb := '[]'::jsonb; v_man jsonb := '{}'::jsonb;
  v_yet jsonb := '[]'::jsonb; v_dan date; v_gacha date; v_sana date; v_lt text; v_keyingi text; v_mat text; v_maxt numeric; v_ota bigint;
begin
  select o.loyiha_id into v_loyiha from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select count(distinct x) into v_n from unnest(coalesce(p_qator_ids, '{}'::bigint[])) x;
  -- Ishlar + ularning bevosita resurs qatorlari (fakt resursga ham yozilgan bo'lishi mumkin).
  select coalesce(array_agg(distinct q.id), '{}'::bigint[]) into v_ids
    from public.t2_qator q where q.obyekt_id = p_obyekt_id and (q.id = any (p_qator_ids) or q.ota_id = any (p_qator_ids));

  -- Razdel: barcha tanlangan ishlar uchun bitta umumiy eng yaqin razdel bo'lsa shu (aks holda obyekt darajasi).
  with recursive up(start_id, id, ota_id, tur, d) as (
    select q.id, q.id, q.ota_id, q.tur, 0 from public.t2_qator q where q.id = any (p_qator_ids) and q.obyekt_id = p_obyekt_id
    union all
    select u.start_id, q.id, q.ota_id, q.tur, u.d + 1 from up u join public.t2_qator q on q.id = u.ota_id where u.tur is distinct from 'rz' and u.d < 64)
  select case when count(distinct u.id) = 1 and count(distinct u.start_id) = v_n then min(u.id) end into v_razdel from up u where u.tur = 'rz';

  -- Imzochilar: razdel -> obyekt -> loyiha (butun yozuv, maydonlar aralashtirilmaydi - t2_obyekt_imzochilar_v1 bilan bir xil).
  foreach v_rol in array array['subpudratchi', 'pudratchi', 'texnadzor', 'loyihachi'] loop
    select x.tashkilot, x.lavozim, x.fio, x.daraja into v_i from public.t2_obyekt_imzochi x
     where x.rol = v_rol
       and ((x.daraja = 'razdel' and v_razdel is not null and x.razdel_id = v_razdel and x.obyekt_id = p_obyekt_id)
         or (x.daraja = 'obyekt' and x.obyekt_id = p_obyekt_id)
         or (x.daraja = 'loyiha' and v_loyiha is not null and x.loyiha_id = v_loyiha))
     order by case x.daraja when 'razdel' then 0 when 'obyekt' then 1 else 2 end limit 1;
    if found then
      v_bor := true;
      v_reg := v_reg || jsonb_build_object(v_rol, jsonb_strip_nulls(jsonb_build_object('tashkilot', nullif(btrim(coalesce(v_i.tashkilot, '')), ''),
        'lavozim', nullif(btrim(coalesce(v_i.lavozim, '')), ''), 'fio', nullif(btrim(coalesce(v_i.fio, '')), ''), 'daraja', v_i.daraja)));
    end if;
  end loop;

  -- Zaxira: obyektning eng to'liq (FIO li) komissiyali, bekor qilinmagan oxirgi akti.
  select a.komissiya, a.loyiha_tashkiloti, a.blank_varianti into v_ox from public.t2_aosr a
   where a.obyekt_id = p_obyekt_id and a.holat <> 'bekor' and jsonb_typeof(a.komissiya) = 'array' and jsonb_array_length(a.komissiya) > 0
   order by (select count(*) from jsonb_array_elements(a.komissiya) e where btrim(coalesce(e->>'fio', '')) <> '') desc, a.id desc limit 1;
  if found then v_oxk := v_ox.komissiya; end if;

  v_blank := case when v_bor then (case when v_reg ? 'subpudratchi' then 'subpudratchili' else 'subpudratchisiz' end)
                  when v_ox.blank_varianti in ('subpudratchili', 'subpudratchisiz') then v_ox.blank_varianti else 'subpudratchisiz' end;
  v_ord := case when v_blank = 'subpudratchili' then array['subpudratchi', 'pudratchi', 'texnadzor', 'loyihachi'] else array['pudratchi', 'texnadzor', 'loyihachi'] end;
  foreach v_rol in array v_ord loop
    v_maprol := case v_rol when 'pudratchi' then (case when v_blank = 'subpudratchili' then 'bosh_pudratchi' else 'smo' end) else v_rol end;
    v_el := null;
    if v_reg ? v_rol then
      v_el := jsonb_build_object('rol', v_maprol) || ((v_reg->v_rol) - 'daraja');
      v_man := v_man || jsonb_build_object(v_maprol, v_reg->v_rol->>'daraja');
    else
      select jsonb_build_object('rol', v_maprol) || jsonb_strip_nulls(jsonb_build_object('tashkilot', nullif(btrim(coalesce(e->>'tashkilot', '')), ''),
          'lavozim', nullif(btrim(coalesce(e->>'lavozim', '')), ''), 'fio', nullif(btrim(coalesce(e->>'fio', '')), ''))) into v_el
        from jsonb_array_elements(v_oxk) e
       where e->>'rol' = v_maprol or (v_rol = 'pudratchi' and e->>'rol' in ('smo', 'bosh_pudratchi'))
       order by (e->>'rol' = v_maprol) desc limit 1;
      if v_el is not null then v_man := v_man || jsonb_build_object(v_maprol, 'oxirgi_akt'); end if;
    end if;
    if v_el is not null then v_k := v_k || jsonb_build_array(v_el); end if;
    if v_el is null or btrim(coalesce(v_el->>'fio', '')) = '' then v_yet := v_yet || to_jsonb('komissiya.' || v_maprol); end if;
  end loop;

  -- Sanalar: fakt aktlari (t2_akt tur = 'fakt'); bugundan keyin bo'lmaydi (sana qorovuli).
  select min(a.sana::date), max(a.sana::date) into v_dan, v_gacha
    from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id
   where a.obyekt_id = p_obyekt_id and a.tur = 'fakt' and a.holat <> 'bekor' and a.sana is not null and aq.qator_id = any (v_ids);
  if v_dan is not null then v_dan := least(v_dan, v_bugun); v_gacha := least(v_gacha, v_bugun); end if;
  v_sana := coalesce(v_gacha, v_bugun);
  if v_dan is null then v_yet := v_yet || to_jsonb('sanalar'::text); end if;

  -- Loyiha tashkiloti.
  v_lt := coalesce(nullif(v_reg->'loyihachi'->>'tashkilot', ''), nullif(btrim(coalesce(v_ox.loyiha_tashkiloti, '')), ''));
  if v_lt is null then v_yet := v_yet || to_jsonb('loyiha_tashkiloti'::text); end if;

  -- Keyingi ish: tanlangan ishlardan eng keyingisining (tartib) ota qatori ostidagi navbatdagi ish.
  select q.tartib, q.ota_id into v_maxt, v_ota from public.t2_qator q
   where q.id = any (p_qator_ids) and q.obyekt_id = p_obyekt_id and q.tur = 'bl' order by q.tartib desc nulls last, q.id desc limit 1;
  if v_maxt is not null then
    select left(btrim(h.nom), 300) into v_keyingi from public.t2_qator q
      join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol'
     where q.obyekt_id = p_obyekt_id and q.ota_id is not distinct from v_ota and q.tur = 'bl' and q.tartib > v_maxt
       and not (q.id = any (p_qator_ids)) and btrim(coalesce(h.nom, '')) <> '' order by q.tartib, q.id limit 1;
  end if;
  if v_keyingi is null then v_yet := v_yet || to_jsonb('keyingi_ishlar'::text); end if;

  -- Materiallar: ishlarning bevosita material/uskuna qatorlari (fakt > 0), bir xil nom+birlik jamlanadi.
  select string_agg(z.s, '; ' order by z.mn) into v_mat from (
    select min(h.qator_id) as mn,
           btrim(h.nom) || ' — ' || trim(trailing '.' from trim(trailing '0' from round(sum(h.fakt_hajm), 3)::text)) || coalesce(' ' || nullif(btrim(h.birlik), ''), '') as s
      from public.t2_qator_holat h join public.t2_qator q on q.id = h.qator_id
     where h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol' and h.tur in ('mat', 'ob') and q.ota_id = any (p_qator_ids)
       and coalesce(h.fakt_hajm, 0) > 0 and btrim(coalesce(h.nom, '')) <> ''
     group by btrim(h.nom), btrim(h.birlik)) z;

  return jsonb_build_object('ok', true, 'razdel_id', v_razdel, 'komissiya', v_k, 'blank_varianti', v_blank, 'komissiya_manba', v_man,
    'boshlanish_sana', v_dan, 'tugash_sana', v_gacha, 'sana', v_sana, 'loyiha_tashkiloti', v_lt, 'keyingi_ishlar', v_keyingi,
    'materiallar', v_mat, 'yetishmaydi', v_yet);
end $$;

create or replace function public.t2_aosr_asos_qoralama_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_ids bigint[], p_operation_id uuid, p_kim text default null,
  p_hajm jsonb default null, p_parallel boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_q bigint; h record; v_op uuid; v_id bigint; r jsonb; v_taklif numeric; v_n integer; v_raqam text; v_nom text; en jsonb;
  poz public.t2_aosr_pozitsiya; v_hn numeric; v_rem numeric; v_rs numeric; v_ochiq record; v_b text; v_used numeric; v_bos integer;
  v_yar jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb; v_ogoh jsonb := '[]'::jsonb; v_t jsonb; v_mal jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy');
  end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if coalesce(array_length(p_qator_ids, 1), 0) = 0 or array_length(p_qator_ids, 1) > 200 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_KERAK', 'error', '1 dan 200 tagacha qator tanlang');
  end if;
  if p_hajm is not null and jsonb_typeof(p_hajm) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'p_hajm {"<qator_id>": {hajm_natural, birlik, jami_natural, hajm}} ko''rinishida bo''lsin');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_raqam:' || p_obyekt_id::text, 0));
  for v_q in select distinct x from unnest(p_qator_ids) x order by x loop
    v_op := md5(p_operation_id::text || ':' || v_q::text)::uuid;
    if exists (select 1 from public.t2_aosr where operation_id = v_op) then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'allaqachon');
      continue;
    end if;
    select hh.qator_id, hh.tur, hh.kod, hh.nom, hh.fakt_hajm, p.tur as ota_tur into h
      from public.t2_qator_holat hh
      left join public.t2_qator p on p.id = hh.ota_id
     where hh.qator_id = v_q and hh.obyekt_id = p_obyekt_id and hh.versiya_holat = 'faol';
    if not found or h.tur = 'rz' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qator_yoq'); continue;
    end if;
    if h.tur in ('rs', 'mat', 'ob') and h.ota_tur = 'bl' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'resurs_qatori'); continue;   -- АОСР ishga bog'lanadi, resursga emas
    end if;
    if coalesce(h.fakt_hajm, 0) <= 0 then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'fakt_yoq'); continue;
    end if;
    en := coalesce(p_hajm -> v_q::text, '{}'::jsonb);
    if jsonb_typeof(en) <> 'object' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue;
    end if;
    v_b := nullif(btrim(coalesce(en->>'birlik', '')), '');
    if en ? 'jami_natural' and jsonb_typeof(en->'jami_natural') = 'number' then
      r := public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id, v_q, (en->>'jami_natural')::numeric, v_b);
      if (r->>'ok')::boolean is not true then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'jami_notogri', 'tafsilot', r->>'error'); continue;
      end if;
    end if;
    -- bosqich: ikkinchi va keyingi aktlar RAD ETILMAYDI. Avvalgi akt yopilmagan bo'lsa - ogohlantirish; imzolash tartibi trigger bilan (AOSR_BOSQICH_KETMA).
    select a.id, a.raqam into v_ochiq from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat = 'yangi'
     where b.qator_id = v_q order by a.id limit 1;
    if found then
      v_ogoh := v_ogoh || jsonb_build_object('qator_id', v_q, 'ogohlantirish', 'keyingi bosqich: avvalgi akt yopilmaguncha bu aktni imzolab/tasdiqlab bo''lmaydi', 'aosr_id', v_ochiq.id, 'raqam', v_ochiq.raqam);
    end if;
    select greatest(coalesce(max(b.bosqich), 0), count(*)::integer) + 1 into v_bos from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor' where b.qator_id = v_q;
    v_hn := null; v_b := null;
    select * into poz from public.t2_aosr_pozitsiya where qator_id = v_q;
    if found then
      if nullif(btrim(coalesce(en->>'birlik', '')), '') is not null and lower(btrim(en->>'birlik')) <> lower(poz.birlik) then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'birlik_nomos', 'birlik', poz.birlik); continue;
      end if;
      v_used := public._t2_aosr_natural_ishlatilgan_v1(v_q);
      v_rem := poz.jami_natural - v_used;
      if v_rem <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue; end if;
      if jsonb_typeof(en->'hajm_natural') = 'number' then v_hn := (en->>'hajm_natural')::numeric; else v_hn := v_rem; end if;
      if v_hn <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue; end if;
      if v_hn > v_rem then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'natural_ortiqcha', 'qoldiq_natural', v_rem, 'birlik', poz.birlik, 'sorandi', v_hn); continue;
      end if;
      v_rs := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      v_taklif := least(round(v_hn / poz.jami_natural * h.fakt_hajm, 6), greatest(v_rs, 0));
      v_b := poz.birlik;
    else
      if jsonb_typeof(en->'hajm_natural') = 'number' then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'pozitsiya_jami_yoq', 'tafsilot', 'jami_natural (+birlik) bering'); continue;
      end if;
      v_taklif := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      if v_taklif <= 0.000001 then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue;
      end if;
      if jsonb_typeof(en->'hajm') = 'number' then
        if (en->>'hajm')::numeric <= 0 or (en->>'hajm')::numeric > v_taklif then
          v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_ortiqcha', 'qoldiq', v_taklif); continue;
        end if;
        v_taklif := (en->>'hajm')::numeric;
      end if;
    end if;
    select coalesce(max((substring(a.raqam from '^A-(\d+)$'))::integer), 0) + 1 into v_n from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.tur = 'aosr';
    v_raqam := 'A-' || lpad(v_n::text, 4, '0');
    v_nom := left(coalesce(nullif(btrim(h.nom), ''), nullif(btrim(h.kod), ''), 'qator ' || v_q::text), 300);
    -- O'zi to'ldirish (yangi qoralama): komissiya, sanalar, loyiha tashkiloti, keyingi ish, materiallar. Xato bo'lsa qoralama baribir yaratiladi (bo'sh maydonlar bilan).
    begin v_t := public._t2_aosr_toldir_v1(p_kompaniya_id, p_obyekt_id, array[v_q]);
    exception when others then v_t := null; end;
    if v_t is null or (v_t->>'ok')::boolean is not true then v_t := jsonb_build_object('sana', (now() at time zone 'Asia/Tashkent')::date); end if;
    v_mal := jsonb_build_object('tur', 'aosr', 'raqam', v_raqam, 'ish_nomi', v_nom, 'sana', v_t->>'sana',
                                'izoh', 'avto: slichitelniy asosi (hajm fakt jurnalidan taklif qilingan)')
          || jsonb_strip_nulls(jsonb_build_object('boshlanish_sana', v_t->>'boshlanish_sana', 'tugash_sana', v_t->>'tugash_sana',
               'komissiya', v_t->'komissiya', 'blank_varianti', v_t->>'blank_varianti', 'loyiha_tashkiloti', v_t->>'loyiha_tashkiloti',
               'keyingi_ishlar', v_t->>'keyingi_ishlar', 'materiallar', v_t->>'materiallar'));
    r := public.t2_aosr_yoz_v2(p_kompaniya_id, p_obyekt_id, v_mal, null, null, v_op, coalesce(p_kim, 'slichitelniy'));
    if r is null or coalesce((r->>'ok')::boolean, false) is not true then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'yozilmadi', 'tafsilot', left(coalesce(r::text, ''), 300)); continue;
    end if;
    v_id := (r->>'id')::bigint;
    insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm, hajm_natural, birlik, bosqich) values (v_id, v_q, p_kompaniya_id, v_taklif, v_hn, v_b, v_bos)
      on conflict (aosr_id, qator_id) do update set hajm = excluded.hajm, hajm_natural = excluded.hajm_natural, birlik = excluded.birlik, bosqich = excluded.bosqich;
    v_yar := v_yar || jsonb_strip_nulls(jsonb_build_object('qator_id', v_q, 'aosr_id', v_id, 'raqam', v_raqam, 'hajm', v_taklif, 'bosqich', v_bos,
                'hajm_natural', v_hn, 'birlik', v_b, 'qoldiq_natural', case when v_hn is null then null else v_rem - v_hn end,
                'yetishmaydi', v_t->'yetishmaydi', 'yetishmaydi_soni', jsonb_array_length(coalesce(v_t->'yetishmaydi', '[]'::jsonb))));
  end loop;
  return jsonb_build_object('ok', true, 'yaratildi', v_yar, 'otkazildi', v_otk, 'ogohlantirish', v_ogoh);
end $$;

revoke all on function public._t2_aosr_ulush_ishlatilgan_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_aosr_ulush_ishlatilgan_v1(bigint, bigint) to service_role;
revoke all on function public._t2_aosr_toldir_v1(bigint, bigint, bigint[]) from public, anon, authenticated;
grant execute on function public._t2_aosr_toldir_v1(bigint, bigint, bigint[]) to service_role;
revoke all on function public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean) to service_role;
drop function if exists public._t2_aosr_material_kalit_v1(text);
drop function if exists public._t2_aosr_tiklash_eski_v1(bigint, boolean, bigint);
drop function if exists public._t2_aosr_eski_hajm_v1(bigint, boolean, bigint);
do $$ begin
  if exists (select 1 from public.t2_aosr_bog where oldingi_hajm is not null or oldingi_natural is not null) then
    raise notice '20270303162000 rollback: oldingi hajm tasdiqlari bor - ustunlar saqlandi';
  else
    alter table public.t2_aosr_bog drop constraint if exists t2_aosr_bog_oldingi_ck, drop column if exists oldingi_hajm, drop column if exists oldingi_aktlar,
      drop column if exists oldingi_natural, drop column if exists oldingi_natural_aktlar;
  end if;
end $$;
commit;
