-- 20270219130000 qaytarish: yangi funksiyalar olib tashlanadi, almashtirilganlari avvalgi migratsiyadagi ta'rifga qaytadi.
-- Berilgan ruxsat va vakolat qatorlari (t2_tomon_grant, t2_tomon_vakolat) O'CHIRILMAYDI - ular tomonlar o'rtasidagi kelishuv, izi t2_tomon_hodisa da.
begin;
set local lock_timeout = '3s';
-- 20270203000700_t2_kompaniya_taklif_onboard_v1.sql
create or replace function public._t2_kompaniya_taklif_ulash(p_aloqa_id bigint, p_qabul_kompaniya_id bigint, p_inn text, p_actor_id bigint)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_son integer := 0; v_n integer;
begin
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id for update;
  if not found then return 0; end if;
  update public.t2_tomon_aloqa
     set qabul_kompaniya_id = p_qabul_kompaniya_id, holat = 'faol', havola_holat = 'qabul', javob_actor_id = p_actor_id, javob_vaqti = now(),
         kod_xesh = null, kod_muddati = null, versiya = versiya + 1, yangilandi = now()
   where id = p_aloqa_id;
  if a.shartnoma_tomon_id is not null then
    update public.t2_shartnoma_tomon set tomon_kompaniya_id = p_qabul_kompaniya_id
     where id = a.shartnoma_tomon_id and kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null;
    get diagnostics v_n = row_count; v_son := v_son + v_n;
  end if;
  if p_inn is not null then
    update public.t2_shartnoma_tomon set tomon_kompaniya_id = p_qabul_kompaniya_id
     where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null and inn is not null and btrim(inn) = p_inn;
    get diagnostics v_n = row_count; v_son := v_son + v_n;
  end if;
  update public.t2_kontragent set tomon_kompaniya_id = p_qabul_kompaniya_id
   where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null
     and id in (select kontragent_id from public.t2_shartnoma_tomon where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id = p_qabul_kompaniya_id and kontragent_id is not null);
  return v_son;
end $$;

-- 20270203000700_t2_kompaniya_taklif_onboard_v1.sql
create or replace function public.t2_kompaniya_taklif_korish_v1(p_actor_id bigint, p_kod_xesh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_xato integer; v_nom text;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and coalesce(holat, 'faol') = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select count(*) into v_xato from public.t2_tomon_hodisa where actor_id = p_actor_id and tur = 'kod_xato' and vaqt > now() - interval '1 hour';
  if v_xato >= 10 then return jsonb_build_object('ok', false, 'code', 'KOP_XATO', 'error', 'Juda ko''p noto''g''ri urinish — bir soatdan keyin qayta urining'); end if;
  select * into a from public.t2_tomon_aloqa
   where p_kod_xesh ~ '^[0-9a-f]{64}$' and kod_xesh = p_kod_xesh and havola_holat = 'ochiq' and holat = 'taklif' and qabul_kompaniya_id is null and kod_muddati > now();
  if not found then
    perform public._t2_tomon_hodisa_yoz(null, null, null, p_actor_id, 'kod_xato', null);
    return jsonb_build_object('ok', false, 'code', 'TAKLIF_RAD', 'error', 'Havola noto''g''ri, muddati tugagan yoki ishlatilgan');
  end if;
  select nom into v_nom from public.t2_kompaniya where id = a.taklif_kompaniya_id;
  return jsonb_build_object('ok', true, 'taklif', jsonb_build_object(
    'taklif_qiluvchi', v_nom, 'qabul_rol', a.qabul_rol, 'taklif_rol', a.taklif_rol, 'qabul_nom', a.qabul_nom, 'qabul_inn', a.qabul_inn,
    'muddat', a.kod_muddati, 'ozi_azo', exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.kompaniya_id = a.taklif_kompaniya_id and z.holat = 'faol')));
end $$;

-- 20261218300000_t2_nazorat_uch_tur_v1.sql
create or replace function public.t2_nazorat_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint, p_qaror text, p_izoh text)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare q public.t2_tomon_taqdim; v_tur text; v_nomidan bigint; v_id bigint; v_nom text;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into q from public.t2_tomon_taqdim where id = p_taqdim_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p_qaror is null or p_qaror not in ('qabul', 'tuzatish', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  if p_qaror <> 'qabul' and length(btrim(coalesce(p_izoh, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK'); end if;
  if q.holat not in ('yuborilgan', 'ko_rilmoqda') then return jsonb_build_object('ok', false, 'code', 'HOLAT'); end if;
  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then
      raise exception 'NAZORAT_RUXSAT_YOQ: texnik qaror uchun quality.decide kerak' using errcode = '42501';
    end if;
    v_tur := 'buyurtmachi_xodimi'; v_nomidan := p_kompaniya_id;
  elsif exists (select 1 from public.t2_tomon_vakolat v join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
                 where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id
                   and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror'])
        and public._t2_tomon_ruxsat_togri(q.qabul_qiluvchi_kompaniya_id, q.taqdim_etuvchi_kompaniya_id, q.resurs, 'korish', q.obyekt_id) then
    v_tur := 'vakil'; v_nomidan := q.qabul_qiluvchi_kompaniya_id;
  else
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
  end if;
  insert into public.t2_nazorat_qaror (kompaniya_id, nomidan_kompaniya_id, nazorat_turi, resurs, manba_id, taqdim_id, qaror, izoh, actor_id)
  values (p_kompaniya_id, v_nomidan, v_tur, q.resurs, q.manba_id, q.id, p_qaror, nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id) returning id into v_id;
  select nom into v_nom from public.t2_kompaniya where id = v_nomidan;
  perform public._t2_tomon_hodisa_yoz(q.aloqa_id, q.id, v_nomidan, p_actor_id, 'izoh', 'Texnik nazorat, ' || coalesce(v_nom, '?') || ': ' || p_qaror || coalesce(' - ' || nullif(btrim(coalesce(p_izoh, '')), ''), ''),
    jsonb_build_object('nazorat', 'texnik', 'qaror', p_qaror, 'nazorat_turi', v_tur));
  return jsonb_build_object('ok', true, 'id', v_id, 'nazorat_turi', v_tur, 'nomidan_kompaniya_id', v_nomidan);
end $fn$;

-- 20270206000100_t2_kutilmoqda_v1.sql
create or replace function public.t2_kutilmoqda_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_limit integer default 50, p_offset integer default 0, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_off integer := least(greatest(coalesce(p_offset, 0), 0), 500);
  v_rol text; v_qaror boolean; v_dala boolean;
  v_qator jsonb; v_jami integer; v_oqilmagan integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select a.rol into v_rol from public.t2_azolik a
   where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  v_qaror := public.t2_platforma_superadmin(p_actor_id)
             or coalesce(v_rol in ('superadmin','admin','boss','rahbar','director','pto','buyurtmachi','inspektor'), false);
  v_dala := coalesce(v_rol in ('usta','brigadir','haydovchi'), false);

  with ok as (
    select o.entity_jadval, o.entity_id, array_agg(b.id order by b.id) as idlar
      from (select x.id, x.outbox_id from public.t2_bildirishnoma x
             where x.foydalanuvchi_id = p_actor_id and x.oqildi is null
               and (x.kompaniya_id is null or x.kompaniya_id = p_kompaniya_id)
             order by x.id desc limit 500) b
      join public.t2_outbox o on o.id = b.outbox_id
     group by o.entity_jadval, o.entity_id
  ),
  u as (
    (select 'tasdiq'::text as tur, 't2_hujjat_zanjir'::text as manba_jadval, z.id as manba_id, z.obyekt_id,
            left(z.sarlavha, 200) as sarlavha, k.nom as kimdan, s.muddat, 'yuborildi'::text as holat,
            case when v_qaror then '["ochish","tasdiqlash","rad","izoh"]'::jsonb else '["ochish"]'::jsonb end as amallar,
            null::numeric as summa, z.yaratildi as yaratilgan
       from public.t2_hujjat_zanjir_qadam s
       join public.t2_hujjat_zanjir z on z.id = s.zanjir_id and z.holat = 'jarayonda'
       join public.t2_kompaniya k on k.id = z.kompaniya_id
      where s.kompaniya_id = p_kompaniya_id and s.holat = 'navbat'
        and (z.obyekt_id is null or z.kompaniya_id <> p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id))
      order by z.id desc limit 100)
    union all
    (select 'imzo', 't2_tomon_taqdim', t.id, t.obyekt_id, left(t.nom, 200), k.nom, null::date,
            case when t.holat = 'ko_rilmoqda' then 'korildi' else 'yuborildi' end,
            case when v_qaror then '["ochish","tasdiqlash","rad","izoh"]'::jsonb else '["ochish"]'::jsonb end,
            t.summa, t.taqdim_vaqti
       from public.t2_tomon_taqdim t
       join public.t2_kompaniya k on k.id = t.taqdim_etuvchi_kompaniya_id
      where t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat in ('yuborilgan','ko_rilmoqda')
      order by t.taqdim_vaqti desc limit 100)
    union all
    (select 'javob', 't2_tomon_murojaat', r.id, r.obyekt_id, left(r.sarlavha, 200), k.nom, r.muddat, 'yuborildi',
            '["ochish","javob"]'::jsonb, null::numeric, r.yaratildi
       from public.t2_tomon_murojaat r
       join public.t2_kompaniya k on k.id = r.beruvchi_kompaniya_id
      where r.ijrochi_kompaniya_id = p_kompaniya_id and r.holat = 'ochiq'
      order by r.id desc limit 100)
    union all
    (select 'javob', 't2_xat', x.id, x.obyekt_id, left(x.mavzu, 200), k.nom, x.javob_muddati,
            case when x.holat = 'olindi' then 'korildi' else 'yuborildi' end,
            '["ochish","javob"]'::jsonb, null::numeric, x.yaratildi
       from public.t2_xat x
       join public.t2_kompaniya k on k.id = x.kompaniya_id
      where x.qabul_kompaniya_id = p_kompaniya_id and x.holat in ('yuborilgan','olindi')
      order by x.id desc limit 100)
    union all
    (select 'javob', 't2_izoh', i.id, null::bigint, left(i.matn, 200), k.nom, null::date, 'yuborildi',
            '["ochish","izoh"]'::jsonb, null::numeric, i.yaratildi
       from public.t2_izoh i
       join public.t2_kompaniya k on k.id = i.kompaniya_id
      where i.egasi_kompaniya_id = p_kompaniya_id and i.kompaniya_id <> p_kompaniya_id
        and i.holat = 'faol' and i.aloqa_id is not null and i.yaratildi > now() - interval '90 days'
      order by i.id desc limit 100)
    union all
    (select 'yuklash', 't2_topshiriq', t.id, t.obyekt_id, left(t.sarlavha, 200), k.nom, t.muddat,
            case when t.holat = 'berildi' then 'yuborildi' else 'korildi' end,
            case when t.holat = 'berildi' then '["ochish","qabul"]'::jsonb else '["ochish","yuklash"]'::jsonb end,
            null::numeric, t.yaratildi
       from public.t2_topshiriq t
       join public.t2_kompaniya k on k.id = t.kompaniya_id
      where t.ijrochi_kompaniya_id = p_kompaniya_id
        and t.holat in ('berildi','qabul_qilindi','bajarilmoqda','qaytarildi')
        and (not v_dala or t.ijrochi_foydalanuvchi_id = p_actor_id)
        and (t.obyekt_id is null or t.kompaniya_id <> p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id))
      order by t.id desc limit 100)
    union all
    (select 'tasdiq', 't2_topshiriq', t.id, t.obyekt_id, left(t.sarlavha, 200), k.nom, t.muddat, 'yuborildi',
            case when v_qaror then '["ochish","tasdiqlash"]'::jsonb else '["ochish"]'::jsonb end,
            null::numeric, t.yangilandi
       from public.t2_topshiriq t
       join public.t2_kompaniya k on k.id = t.ijrochi_kompaniya_id
      where t.kompaniya_id = p_kompaniya_id and t.holat = 'bajarildi' and not v_dala
        and (t.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id))
      order by t.id desc limit 100)
  ),
  j as (
    select u.*, ok.idlar,
           row_number() over (order by (u.muddat is null), u.muddat, u.summa desc nulls last, u.yaratilgan desc, u.manba_jadval, u.manba_id, u.tur) as rn,
           count(*) over () as jami, count(ok.idlar) over () as oqilmagan
      from u left join ok on ok.entity_jadval = u.manba_jadval and ok.entity_id = u.manba_id
     where p_obyekt_id is null or u.obyekt_id = p_obyekt_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'tur', j.tur, 'manba_jadval', j.manba_jadval, 'manba_id', j.manba_id, 'obyekt_id', j.obyekt_id,
           'sarlavha', j.sarlavha, 'kimdan', j.kimdan, 'muddat', j.muddat, 'holat', j.holat, 'amallar', j.amallar,
           'summa', j.summa, 'yaratilgan', j.yaratilgan, 'kechikkan', j.muddat is not null and j.muddat < current_date,
           'oqilmagan', j.idlar is not null, 'bildirishnoma_idlar', coalesce(to_jsonb(j.idlar), '[]'::jsonb)) order by j.rn), '[]'::jsonb),
         coalesce(max(j.jami), 0), coalesce(max(j.oqilmagan), 0)
    into v_qator, v_jami, v_oqilmagan
    from j where j.rn > v_off and j.rn <= v_off + v_lim;
  return jsonb_build_object('ok', true, 'qatorlar', v_qator, 'jami', v_jami, 'oqilmagan', v_oqilmagan);
end $$;

do $p$
declare d text;
begin
  d := pg_get_functiondef('public.t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer)'::regprocedure);
  d := replace(d, '''summa'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then q.summa end,', '''summa'', q.summa,');
  execute d;
  d := pg_get_functiondef('public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)'::regprocedure);
  d := replace(d, '''summa'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then q.summa end,', '''summa'', q.summa,');
  d := replace(d, '''snapshot'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then q.snapshot else q.snapshot - ''hujjat_jami'' end,', '''snapshot'', q.snapshot,');
  d := replace(d, '''narx'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then coalesce(aq.certified_unit_price, aq.narx) end, ''summa'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then coalesce(aq.certified_amount, aq.summa) end', '''narx'', coalesce(aq.certified_unit_price, aq.narx), ''summa'', coalesce(aq.certified_amount, aq.summa)');
  execute d;
end $p$;
drop function if exists public.t2_kompaniya_taklif_yarat_v2(bigint, bigint, bigint, text, text, text, text, integer, text, bigint[], bigint, uuid);
drop function if exists public.t2_tomon_doira_ber_v1(bigint, bigint, bigint, bigint[], bigint, uuid);
drop function if exists public.t2_tomon_doira_variant_v1(bigint, bigint, text);
drop function if exists public.t2_tomon_yol_v1(bigint, bigint, bigint);
drop function if exists public._t2_tomon_navbat_v1(bigint, bigint, bigint);
drop function if exists public._t2_tomon_doira_kut(bigint, bigint, jsonb);
drop function if exists public._t2_tomon_doira_koruv(jsonb);
drop function if exists public._t2_tomon_doira_qollash(bigint, bigint, jsonb, bigint);
drop function if exists public._t2_tomon_doira_tuz(bigint, bigint, text, bigint[], bigint);
drop function if exists public._t2_tomon_ochilgan_obyektlar(bigint);
drop function if exists public._t2_tomon_rol_resurslari(text);
drop function if exists public._t2_tomon_aloqa_rol_kalit(text);
drop function if exists public._t2_tomon_pul_korinadi(bigint, bigint);
delete from public.t2_tomon_grant_shablon where (aloqa_turi, qabul_rol, resurs) in
  (('shartnoma', 'buyurtmachi', 'aosr'), ('shartnoma', 'buyurtmachi', 'hujjat'), ('loyiha', 'loyihachi', 'obyekt_holat'), ('loyiha', 'loyihachi', 'aosr'));
commit;
