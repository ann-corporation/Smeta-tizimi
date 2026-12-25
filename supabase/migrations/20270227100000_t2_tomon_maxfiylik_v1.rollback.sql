-- ORQAGA: 20270227100000. O'ramlar olib tashlanadi, "asos" funksiyalar eski nomiga qaytadi.
begin;
set local lock_timeout = '3s';
drop trigger if exists t2_tomon_grant_sub_qorovul on public.t2_tomon_grant;
drop trigger if exists t2_tomon_taqdim_sub_qorovul on public.t2_tomon_taqdim;
do $r$
begin
  if to_regprocedure('public._t2_zakazchik_obyektlar_asos(bigint,bigint,bigint,boolean)') is not null then
    drop function public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean);
    alter function public._t2_zakazchik_obyektlar_asos(bigint,bigint,bigint,boolean) rename to t2_zakazchik_obyektlar_v2;
    revoke all on function public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean) from public, anon, authenticated;
    grant execute on function public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean) to service_role;
  end if;
  if to_regprocedure('public._t2_zakazchik_bugun_asos(bigint,bigint)') is not null then
    drop function public.t2_zakazchik_bugun_v1(bigint,bigint);
    alter function public._t2_zakazchik_bugun_asos(bigint,bigint) rename to t2_zakazchik_bugun_v1;
    revoke all on function public.t2_zakazchik_bugun_v1(bigint,bigint) from public, anon, authenticated;
    grant execute on function public.t2_zakazchik_bugun_v1(bigint,bigint) to service_role;
  end if;
  if to_regprocedure('public._t2_tomon_taqdimlar_asos(bigint,bigint,text,text,bigint,integer)') is not null then
    drop function public.t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer);
    alter function public._t2_tomon_taqdimlar_asos(bigint,bigint,text,text,bigint,integer) rename to t2_tomon_taqdimlar_v1;
    revoke all on function public.t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer) from public, anon, authenticated;
    grant execute on function public.t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer) to service_role;
  end if;
  if to_regprocedure('public._t2_tomon_tafsilot_asos(bigint,bigint,bigint)') is not null then
    drop function public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint);
    alter function public._t2_tomon_tafsilot_asos(bigint,bigint,bigint) rename to t2_tomon_taqdim_tafsilot_v1;
    revoke all on function public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint) from public, anon, authenticated;
    grant execute on function public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint) to service_role;
  end if;
  if to_regprocedure('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)') is not null then
    drop function public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint);
    alter function public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint) rename to t2_kutilmoqda_v1;
    revoke all on function public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint) from public, anon, authenticated;
    grant execute on function public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint) to service_role;
  end if;
  if to_regprocedure('public._t2_tomon_grafik_asos(bigint,bigint,bigint,bigint)') is not null then
    drop function public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint);
    alter function public._t2_tomon_grafik_asos(bigint,bigint,bigint,bigint) rename to t2_tomon_grafik_v1;
    revoke all on function public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint) from public, anon, authenticated;
    grant execute on function public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint) to service_role;
  end if;
  if to_regprocedure('public._t2_sub_tolov_asos(bigint,bigint)') is not null then
    drop function public.t2_sub_tolov_holati_v1(bigint,bigint);
    alter function public._t2_sub_tolov_asos(bigint,bigint) rename to t2_sub_tolov_holati_v1;
    revoke all on function public.t2_sub_tolov_holati_v1(bigint,bigint) from public, anon, authenticated;
    grant execute on function public.t2_sub_tolov_holati_v1(bigint,bigint) to service_role;
  end if;
  if to_regprocedure('public._t2_chizma_chiqar_asos(bigint,bigint,bigint,bigint[],text)') is not null then
    drop function public.t2_chizma_chiqar_v1(bigint,bigint,bigint,bigint[],text);
    alter function public._t2_chizma_chiqar_asos(bigint,bigint,bigint,bigint[],text) rename to t2_chizma_chiqar_v1;
    revoke all on function public.t2_chizma_chiqar_v1(bigint,bigint,bigint,bigint[],text) from public, anon, authenticated;
    grant execute on function public.t2_chizma_chiqar_v1(bigint,bigint,bigint,bigint[],text) to service_role;
  end if;
  if to_regprocedure('public._t2_chizma_buyurtmachiga_asos(bigint,bigint,bigint,bigint[],text,bigint)') is not null then
    drop function public.t2_chizma_buyurtmachiga_chiqar_v1(bigint,bigint,bigint,bigint[],text,bigint);
    alter function public._t2_chizma_buyurtmachiga_asos(bigint,bigint,bigint,bigint[],text,bigint) rename to t2_chizma_buyurtmachiga_chiqar_v1;
    revoke all on function public.t2_chizma_buyurtmachiga_chiqar_v1(bigint,bigint,bigint,bigint[],text,bigint) from public, anon, authenticated;
    grant execute on function public.t2_chizma_buyurtmachiga_chiqar_v1(bigint,bigint,bigint,bigint[],text,bigint) to service_role;
  end if;
  if to_regprocedure('public._t2_chizma_buyurtmachi_asos(bigint,bigint,bigint)') is not null then
    drop function public.t2_chizma_buyurtmachi_v1(bigint,bigint,bigint);
    alter function public._t2_chizma_buyurtmachi_asos(bigint,bigint,bigint) rename to t2_chizma_buyurtmachi_v1;
    revoke all on function public.t2_chizma_buyurtmachi_v1(bigint,bigint,bigint) from public, anon, authenticated;
    grant execute on function public.t2_chizma_buyurtmachi_v1(bigint,bigint,bigint) to service_role;
  end if;
end $r$;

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
       and ((a.taklif_kompaniya_id = p_oluvchi and a.qabul_kompaniya_id = p_beruvchi) or (a.qabul_kompaniya_id = p_oluvchi and a.taklif_kompaniya_id = p_beruvchi))
       and (g.obyekt_id = o.id
            or (g.loyiha_id is not null and o.loyiha_id = g.loyiha_id)
            or (g.shartnoma_id is not null and exists (select 1 from public.t2_shartnoma_bog b where b.obyekt_id = o.id and b.shartnoma_id = g.shartnoma_id and b.holat = 'faol')))
     limit 1
  ), false)
$f$;

drop function if exists public._t2_tomon_aloqa_sub(bigint, bigint), public._t2_tomon_sub_mi(bigint, bigint), public._t2_tomon_mijoz_mi(bigint, bigint),
  public._t2_tomon_f2_yuborilgan(bigint, bigint, bigint), public._t2_tomon_grant_sub_qorovul(), public._t2_tomon_taqdim_sub_qorovul(),
  public._t2_f2_mijoz_taqsim_v1(bigint, bigint), public._t2_sub_shartnoma_ozimniki(bigint, bigint, bigint), public._t2_obyekt_ishtirokchi(bigint, bigint),
  public._t2_chizma_begona_aloqa(bigint, bigint, bigint[]);
grant execute on function public.t2_zakazchik_obyektlar_v1(bigint, bigint) to service_role;
commit;
