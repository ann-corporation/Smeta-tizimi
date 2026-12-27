-- T2-FOTO-DALIL-ULASH v1 (egasi tasdiqlagan, 2026-12-26): ulashilgan obyekt fotolarini amaldagi «foto/korish» ruxsati bor kompaniya KO'RADI.
-- Yozish (yuklash/bog'lash/o'chirish) - faqat obyekt egasi (o'zgarmaydi). Ruxsat yo'q / bekor qilingan / boshqa obyekt -> OBYEKT_BEGONA.
-- Katalogdagi 'foto' resursi yoqiladi (avval faol=false). Jadval/ustun o'zgarmaydi. begin/commit YO'Q. QO'LLANMAGAN. versiya: texnik

DO $pre$
BEGIN
  IF to_regprocedure('public.t2_tomon_ruxsat_bor(bigint,bigint,text,text,bigint)') IS NULL
     OR to_regprocedure('public.t2_foto_dalil_royxat_v1(bigint,bigint,bigint,bigint,text,bigint,date,date,integer,bigint)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.t2_tomon_resurs WHERE kalit = 'foto') THEN
    RAISE EXCEPTION 'T2-FOTO-DALIL-ULASH prerequisites missing (20261215100000, 20261218300000)';
  END IF;
END
$pre$;

update public.t2_tomon_resurs set faol = true, izoh = 'Obyekt foto-dalillari - faqat ko''rish' where kalit = 'foto';

create or replace function public.t2_foto_dalil_royxat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_razdel_id bigint, p_manba_turi text, p_manba_id bigint,
  p_dan date, p_gacha date, p_limit integer, p_keyin_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_egasi bigint; v_oz boolean; v_lim integer := least(greatest(coalesce(p_limit, 120), 1), 500); v_items jsonb; v_sanalar jsonb; v_razdellar jsonb; v_jami bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select o.kompaniya_id into v_egasi from public.t2_obyekt o where o.id = p_obyekt_id;
  v_oz := v_egasi is not distinct from p_kompaniya_id and v_egasi is not null;
  -- Egasi emas: faqat shu obyektga amaldagi «foto/korish» ruxsati bo'lsa; aks holda obyekt yo'qdek javob (fail-closed).
  if not v_oz and (v_egasi is null or not coalesce(public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'foto', 'korish', p_obyekt_id), false)) then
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
     where f.kompaniya_id = v_egasi and f.obyekt_id = p_obyekt_id and f.holat = 'faol'
       and (p_razdel_id is null or f.razdel_id = p_razdel_id)
       and (p_manba_turi is null or f.manba_turi = p_manba_turi)
       and (p_manba_id is null or f.manba_id = p_manba_id)
       and (p_dan is null or f.sana >= p_dan) and (p_gacha is null or f.sana <= p_gacha)
       and (p_keyin_id is null or f.id < p_keyin_id)
     order by f.id desc limit v_lim) x;
  select count(*) into v_jami from public.t2_foto_dalil f
   where f.kompaniya_id = v_egasi and f.obyekt_id = p_obyekt_id and f.holat = 'faol'
     and (p_razdel_id is null or f.razdel_id = p_razdel_id) and (p_manba_turi is null or f.manba_turi = p_manba_turi)
     and (p_manba_id is null or f.manba_id = p_manba_id) and (p_dan is null or f.sana >= p_dan) and (p_gacha is null or f.sana <= p_gacha);
  select coalesce(jsonb_agg(jsonb_build_object('sana', s.sana, 'soni', s.n) order by s.sana desc), '[]'::jsonb) into v_sanalar
    from (select f.sana, count(*) n from public.t2_foto_dalil f where f.kompaniya_id = v_egasi and f.obyekt_id = p_obyekt_id and f.holat = 'faol' group by f.sana order by f.sana desc limit 400) s;
  select coalesce(jsonb_agg(jsonb_build_object('razdel_id', r.razdel_id, 'nom', r.nom, 'soni', r.n) order by r.n desc), '[]'::jsonb) into v_razdellar
    from (select f.razdel_id, max(f.razdel_nom) nom, count(*) n from public.t2_foto_dalil f where f.kompaniya_id = v_egasi and f.obyekt_id = p_obyekt_id and f.holat = 'faol' group by f.razdel_id limit 200) r;
  -- Ulashilgan ko'rinish: smeta/murojaat nomlari, AI taklifi, muallif va koordinata ruxsat doirasiga kirmaydi.
  if not v_oz then
    select coalesce(jsonb_agg(e || jsonb_build_object('manba_nom', null, 'manba_id', null, 'ai_izoh', null, 'ai_taklif', null, 'actor_id', null, 'lat', null, 'lng', null) order by n), '[]'::jsonb)
      into v_items from jsonb_array_elements(v_items) with ordinality as x(e, n);
  end if;
  return jsonb_build_object('ok', true, 'faqat_oqish', not v_oz, 'jami', v_jami, 'fotolar', v_items, 'sanalar', v_sanalar, 'razdellar', v_razdellar);
end $$;

comment on function public.t2_foto_dalil_royxat_v1(bigint, bigint, bigint, bigint, text, bigint, date, date, integer, bigint) is 'versiya: texnik - foto lentasi; t2_qator faqat manba nomini ko''rsatish uchun id bo''yicha o''qiladi, hajm/summa hisoblanmaydi.';

-- Rasm baytlari: faqat faol foto-dalilga bog'langan hujjat va faqat shu obyektga «foto» ruxsati bor kompaniya a'zosi.
create or replace function public.t2_foto_dalil_hujjat_ol_v1(p_actor_id bigint, p_document_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d public.t2_document_registry;
begin
  select r.* into d
    from public.t2_foto_dalil f
    join public.t2_document_registry r on r.id = f.document_id and r.kompaniya_id = f.kompaniya_id and r.document_type = 'foto_dalil'
   where f.document_id = p_document_id and f.holat = 'faol'
     and exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol'
                   and public.t2_tomon_ruxsat_bor(z.kompaniya_id, f.kompaniya_id, 'foto', 'korish', f.obyekt_id))
   limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN'); end if;
  if d.canonical_storage_status is distinct from 'stored' or d.r2_key is null then return jsonb_build_object('ok', false, 'code', 'CANONICAL_BINARY_MISSING'); end if;
  return jsonb_build_object('ok', true, 'document_id', d.id, 'r2_key', d.r2_key, 'blob_key', coalesce(d.blob_key, d.r2_key), 'mime_type', d.mime_type, 'original_filename', d.original_filename, 'size_bytes', d.size_bytes, 'sha256', d.sha256);
end $$;

revoke all on function public.t2_foto_dalil_hujjat_ol_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_foto_dalil_hujjat_ol_v1(bigint, bigint) to service_role;
revoke all on function public.t2_foto_dalil_royxat_v1(bigint, bigint, bigint, bigint, text, bigint, date, date, integer, bigint) from public, anon, authenticated;
grant execute on function public.t2_foto_dalil_royxat_v1(bigint, bigint, bigint, bigint, text, bigint, date, date, integer, bigint) to service_role;

notify pgrst, 'reload schema';
