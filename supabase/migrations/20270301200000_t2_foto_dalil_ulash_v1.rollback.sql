-- 20270301200000 ni qaytarish: foto lentasi yana faqat egasiga; 'foto' resursi yana nofaol (berilgan ruxsatlar kuchsiz qoladi - fail-closed).
create or replace function public.t2_foto_dalil_royxat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_razdel_id bigint, p_manba_turi text, p_manba_id bigint,
  p_dan date, p_gacha date, p_limit integer, p_keyin_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 120), 1), 500); v_items jsonb; v_sanalar jsonb; v_razdellar jsonb; v_jami bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  select coalesce(jsonb_agg(x order by x.sana desc, x.id desc), '[]'::jsonb) into v_items from (
    select f.id, f.document_id, f.manba_turi, f.manba_id, f.razdel_id, f.razdel_nom, f.sana, f.lat, f.lng, f.izoh, f.ai_izoh, f.ai_taklif, f.ai_tasdiq,
           f.actor_id, f.yaratildi, d.original_filename, d.size_bytes, d.mime_type,
           case f.manba_turi
             when 'qator' then (select btrim(coalesce(q.kod,'') || ' ' || coalesce(q.nom,'')) from public.t2_qator q where q.id = f.manba_id)
             when 'fakt' then (select btrim(coalesce(q.kod,'') || ' ' || coalesce(q.nom,'')) from public.t2_akt_qator aq join public.t2_qator q on q.id = aq.qator_id where aq.id = f.manba_id)
             when 'aosr' then (select btrim(coalesce(a.raqam,'') || ' ' || coalesce(a.ish_nomi,'')) from public.t2_aosr a where a.id = f.manba_id)
             when 'predpisaniya' then (select m.sarlavha from public.t2_tomon_murojaat m where m.id = f.manba_id)
             when 'murojaat' then (select m.sarlavha from public.t2_tomon_murojaat m where m.id = f.manba_id)
             else null end as manba_nom
      from public.t2_foto_dalil f join public.t2_document_registry d on d.id = f.document_id
     where f.kompaniya_id = p_kompaniya_id and f.obyekt_id = p_obyekt_id and f.holat = 'faol'
       and (p_razdel_id is null or f.razdel_id = p_razdel_id)
       and (p_manba_turi is null or f.manba_turi = p_manba_turi)
       and (p_manba_id is null or f.manba_id = p_manba_id)
       and (p_dan is null or f.sana >= p_dan) and (p_gacha is null or f.sana <= p_gacha)
       and (p_keyin_id is null or f.id < p_keyin_id)
     order by f.id desc limit v_lim) x;
  select count(*) into v_jami from public.t2_foto_dalil f
   where f.kompaniya_id = p_kompaniya_id and f.obyekt_id = p_obyekt_id and f.holat = 'faol'
     and (p_razdel_id is null or f.razdel_id = p_razdel_id) and (p_manba_turi is null or f.manba_turi = p_manba_turi)
     and (p_manba_id is null or f.manba_id = p_manba_id) and (p_dan is null or f.sana >= p_dan) and (p_gacha is null or f.sana <= p_gacha);
  select coalesce(jsonb_agg(jsonb_build_object('sana', s.sana, 'soni', s.n) order by s.sana desc), '[]'::jsonb) into v_sanalar
    from (select f.sana, count(*) n from public.t2_foto_dalil f where f.kompaniya_id = p_kompaniya_id and f.obyekt_id = p_obyekt_id and f.holat = 'faol' group by f.sana order by f.sana desc limit 400) s;
  select coalesce(jsonb_agg(jsonb_build_object('razdel_id', r.razdel_id, 'nom', r.nom, 'soni', r.n) order by r.n desc), '[]'::jsonb) into v_razdellar
    from (select f.razdel_id, max(f.razdel_nom) nom, count(*) n from public.t2_foto_dalil f where f.kompaniya_id = p_kompaniya_id and f.obyekt_id = p_obyekt_id and f.holat = 'faol' group by f.razdel_id limit 200) r;
  return jsonb_build_object('ok', true, 'jami', v_jami, 'fotolar', v_items, 'sanalar', v_sanalar, 'razdellar', v_razdellar);
end $$;

drop function if exists public.t2_foto_dalil_hujjat_ol_v1(bigint, bigint);
update public.t2_tomon_resurs set faol = false, izoh = 'Keyingi bosqich' where kalit = 'foto';

notify pgrst, 'reload schema';
