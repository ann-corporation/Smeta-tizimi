-- Rollback: 20270304140000_t2_sub_akt_tuzatish_v1. Birorta tuzatish akti yozilgan bo'lsa RAD: ikki firma tasdiqlagan hujjat jim o'chirilmaydi.
begin;
set local lock_timeout = '5s';
do $g$ declare v boolean := false; begin
  if to_regclass('public.t2_sub_akt_tuzatish') is not null then execute 'select exists (select 1 from public.t2_sub_akt_tuzatish)' into v; end if;
  if v then raise exception 'SUB_TUZATISH_ROLLBACK_NONEMPTY: tuzatish aktlari bor'; end if;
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

select pg_temp.sub_yama('public._t2_bux_kerak_v4(bigint,boolean,jsonb)', array[
  array[$a$v_foiz numeric; v_bolak jsonb := '[]'::jsonb;
  -- Subpudrat foizini tuzatish aktlari (20270304140000): muhr, aktdan yozilgan avans, hali to'liq yozilmagan aktlar.
  v_muhr jsonb; v_olindi jsonb := '{}'::jsonb; v_kam jsonb := '{}'::jsonb; v_kalit_kam text; v_id text; v_maqsad numeric; k record;$a$, $b$v_foiz numeric; v_bolak jsonb := '[]'::jsonb;$b$],
  array[$a$  select jsonb_object_agg(z.qarz_asos_id::text, z.summa) into v_muhr from public._t2_sub_tuzatish_bux_v1(p_kompaniya_id) z where z.tur = 'muhr';
  for r in
    with q as ($a$, $b$  for r in
    with q as ($b$],
  array[$a$and q.kt_kod = v_zc_dt group by 1, 2, 3, 5, 6, 7
      union all
      select 'chiqim', q.shartnoma_id, greatest(z.kun, q.sana), 3 + z.tartib, q.manba_id, q.kontragent_id, q.obyekt_id, z.summa
        from public._t2_sub_tuzatish_bux_v1(p_kompaniya_id) z
        join (select distinct on (x.manba_id) x.* from q x where x.manba_tur = 'qarz_ish' and x.kt_kod = v_zc_dt order by x.manba_id) q on q.manba_id = z.qarz_asos_id
       where v_muhr is not null and z.tur = 'tuzatish'
    )$a$, $b$and q.kt_kod = v_zc_dt group by 1, 2, 3, 5, 6, 7
    )$b$],
  array[$a$    if v_muhr is not null and r.yon = 'chiqim' and v_zc_dt is not null and (r.tartib in (1, 3) or r.tartib > 3) then
      -- Tuzatish akti bor shartnoma: aktning ayirmasi foizdan emas, muhr va tasdiqlangan farqdan. Akt sanasida ochiq avans yetmasa qolgani avans ochilgan birinchi kuni yoziladi.
      if v_kalit_kam is distinct from v_kalit then v_kam := '{}'::jsonb; v_kalit_kam := v_kalit; end if;
      v_id := r.manba_id::text;
      if r.tartib = 1 then v_ochiq := v_ochiq + r.jami;
      elsif r.tartib > 3 or v_muhr ? v_id then
        v_maqsad := case when r.tartib > 3 then r.jami else (v_muhr ->> v_id)::numeric end;
        v_z := v_maqsad - coalesce((v_olindi ->> v_id)::numeric, 0);
        v_kam := v_kam - v_id;
        if v_z > 0 then v_kam := v_kam || jsonb_build_object(v_id, jsonb_build_object('z', v_z, 'k', r.kontragent_id, 'o', r.obyekt_id));
        elsif v_z < 0 then
          v_zachet := v_zachet || jsonb_build_array(jsonb_build_object('manba_tur', 'zachet_xarid', 'manba_id', r.manba_id, 'qism', 'asosiy', 'sana', r.sana,
            'dt_kod', v_zc_dt, 'kt_kod', v_zc_kt, 'summa', v_z, 'kontragent_id', r.kontragent_id, 'shartnoma_id', r.shartnoma_id, 'obyekt_id', r.obyekt_id));
          v_ochiq := v_ochiq - v_z; v_olindi := v_olindi || jsonb_build_object(v_id, v_maqsad);
        end if;
      end if;
      for k in select x.key, (x.value ->> 'z')::numeric as z, (x.value ->> 'k')::bigint as kid, (x.value ->> 'o')::bigint as oid from jsonb_each(v_kam) x order by x.key::bigint loop
        exit when v_ochiq <= 0;
        v_z := least(k.z, v_ochiq);
        v_zachet := v_zachet || jsonb_build_array(jsonb_build_object('manba_tur', 'zachet_xarid', 'manba_id', k.key::bigint, 'qism', 'asosiy', 'sana', r.sana,
          'dt_kod', v_zc_dt, 'kt_kod', v_zc_kt, 'summa', v_z, 'kontragent_id', k.kid, 'shartnoma_id', r.shartnoma_id, 'obyekt_id', k.oid));
        v_ochiq := v_ochiq - v_z; v_olindi := v_olindi || jsonb_build_object(k.key, coalesce((v_olindi ->> k.key)::numeric, 0) + v_z);
        v_kam := case when v_z = k.z then v_kam - k.key else jsonb_set(v_kam, array[k.key, 'z'], to_jsonb(k.z - v_z)) end;
      end loop;
      if r.tartib <> 3 or v_muhr ? v_id then continue; end if;
    end if;
    if r.tartib = 1 then v_ochiq := v_ochiq + r.jami; continue; end if;$a$, $b$    if r.tartib = 1 then v_ochiq := v_ochiq + r.jami; continue; end if;$b$]]);
select pg_temp.sub_yama('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)', array[
  array[$a$    (select 'javob', 't2_sub_akt_tuzatish', z.id, case when z.kompaniya_id = p_kompaniya_id then m.obyekt_id else m.oyna_obyekt_id end,
            'Subpudrat akti ' || to_char(sa.oy, 'YYYY-MM') || ': foizni tuzatish', k.nom, null::date, 'yuborildi', '["ochish"]'::jsonb, null::numeric, z.yaratildi, jsonb_build_object('qamrov_id', z.qamrov_id)
       from public.t2_sub_akt_tuzatish z
       join public.t2_sub_akt sa on sa.id = z.sub_akt_id
       join public.t2_sub_qamrov m on m.id = z.qamrov_id
       join public.t2_kompaniya k on k.id = case z.kim_tomon when 'bp' then z.kompaniya_id else z.sub_kompaniya_id end
      where z.holat = 'yuborilgan' and p_kompaniya_id = case z.kim_tomon when 'bp' then z.sub_kompaniya_id else z.kompaniya_id end
        and public._t2_sub_tuzatish_huquq_v1(p_actor_id, p_kompaniya_id, 'yozish')
      order by z.id desc limit 100)
    union all
    (select 'yuklash', 't2_topshiriq', t.id, t.obyekt_id,$a$, $b$    (select 'yuklash', 't2_topshiriq', t.id, t.obyekt_id,$b$]]);
select pg_temp.sub_yama('public.t2_sub_qamrov_hisob_kitob_v1(bigint,bigint,bigint)', array[
  array[$a$'aktlar', public._t2_sub_tuzatish_ol_v1(v_aktlar, p_kompaniya_id, p_actor_id),$a$, $b$'aktlar', v_aktlar,$b$]]);
select pg_temp.sub_yama('public._t2_akt_hisob_v1(bigint,jsonb,jsonb,jsonb)', array[
  array[$a$        select coalesce(tz.ushlanma_foiz, x.muhr_ushlanma_foiz, v_rf), coalesce(tz.avans_foiz, x.muhr_avans_foiz, v_af) into v_rf, v_af
          from public.t2_sub_akt x cross join lateral public._t2_sub_tuzatish_amal_v1(x.id) tz where x.id = (e->>'id')::bigint;$a$, $b$        select coalesce(x.muhr_ushlanma_foiz, v_rf), coalesce(x.muhr_avans_foiz, v_af) into v_rf, v_af from public.t2_sub_akt x where x.id = (e->>'id')::bigint;$b$]]);
select pg_temp.sub_yama('public._t2_sub_avans_zachet_v1(bigint,bigint)', array[
  array[$a$    select a.id, coalesce(tz.avans_foiz, a.muhr_avans_foiz) as muhr_avans_foiz, coalesce(tz.ushlanma_foiz, a.muhr_ushlanma_foiz) as muhr_ushlanma_foiz, a.muhr_zachet + tz.zachet_farq as muhr_zachet, ($a$, $b$    select a.id, a.muhr_avans_foiz, a.muhr_ushlanma_foiz, a.muhr_zachet, ($b$],
  array[$a$      from public.t2_sub_akt a cross join lateral public._t2_sub_tuzatish_amal_v1(a.id) tz
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'qabul'$a$, $b$      from public.t2_sub_akt a
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'qabul'$b$]]);

drop trigger if exists t2_sub_tuzatish_akt_qorovul on public.t2_sub_akt;
drop function if exists public.t2_sub_akt_tuzatish_yubor_v1(bigint, bigint, bigint, numeric, numeric, text, boolean, uuid), public.t2_sub_akt_tuzatish_javob_v1(bigint, bigint, bigint, text, text),
  public._t2_sub_tuzatish_ol_v1(jsonb, bigint, bigint), public._t2_sub_tuzatish_bux_v1(bigint), public._t2_sub_oz_tuzatish_rad_v1(bigint, bigint, bigint), public._t2_sub_tuzatish_huquq_v1(bigint, bigint, text),
  public._t2_sub_tuzatish_hisob_v1(bigint, bigint, numeric, numeric), public._t2_sub_tuzatish_farq_v1(bigint, numeric, numeric), public._t2_sub_akt_hisob_bir_v1(bigint), public._t2_sub_tuzatish_amal_v1(bigint),
  public._t2_sub_tuzatish_akt_qorovul();
drop table if exists public.t2_sub_akt_tuzatish;
drop function if exists public._t2_sub_tuzatish_qorovul();
commit;
