-- 20270204001000 - IMZO: ochiq tekshiruv KODI (/tekshir/:kod) + «boshqa kompaniya nomidan imzolash» taqiqi (egasi qarori C4, 04.12).
-- CODEMAP: shaxsiy imzo (20261218000000) KENGAYTIRILADI, yangi jadval YO'Q. Imzo mazmun xeshi (mazmun_xesh), zanjir xeshi, QR (/t/:token) va
-- ochiq sahifa allaqachon bor; bu yerda faqat:
--   1) _t2_imzo_kod_v1(xesh) - TS qisqaKod() bilan AYNAN bir xil (zanjir xeshining birinchi 50 biti, Crockford base32, XXXXX-XXXXX) + funksional indeks;
--   2) t2_imzo_kod_ochiq_v1(kod) - kod -> imzo -> mavjud t2_imzo_ochiq_v1 javobi (SUMMA/ichki id yo'q; faqat service_role);
--   3) t2_imzo_manba_v1 - p_nomidan_id bo'sh bo'lmasa IMZO_BOSHQA_KOMPANIYA (t2_imzo_yoz_v1 ham shu manbadan o'tadi).
-- Pul raqamlari YO'Q. Qayta ishga tushirish xavfsiz (create or replace / if not exists).
set local statement_timeout = '300s';

create or replace function public._t2_imzo_kod_v1(p_xesh text) returns text
language plpgsql immutable strict set search_path = public, pg_temp as $$
declare v bigint; s text := ''; a constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; i int;
begin
  if p_xesh !~ '^[0-9a-f]{64}$' then return null; end if;
  v := (('x' || substr(p_xesh, 1, 13))::bit(52)::bigint) >> 2;   -- 52 bit -> 50 bit
  for i in reverse 9..0 loop s := s || substr(a, ((v >> (i * 5)) & 31)::int + 1, 1); end loop;
  return substr(s, 1, 5) || '-' || substr(s, 6, 5);
end $$;

create index if not exists t2_imzo_kod_ix on public.t2_imzo (public._t2_imzo_kod_v1(xesh));

create or replace function public.t2_imzo_kod_ochiq_v1(p_kod text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_token text;
begin
  if p_kod is null or p_kod !~ '^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select i.token into v_token from public.t2_imzo i where public._t2_imzo_kod_v1(i.xesh) = p_kod order by i.id desc limit 1;
  if v_token is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  return public.t2_imzo_ochiq_v1(v_token);
end $$;

create or replace function public.t2_imzo_manba_v1(p_actor_id bigint, p_hujjat_id bigint, p_kalit_id uuid, p_imzo_kompaniya_id bigint, p_tomon text, p_nomidan_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_u public.t2_foydalanuvchi%rowtype; k public.t2_imzo_kalit%rowtype; d public.t2_document_registry%rowtype;
  v_s bigint; v_rol text; v_prev text; v_ruxsat boolean := false; v_snom text; v_nnom text;
begin
  if p_actor_id is null then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into v_u from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into k from public.t2_imzo_kalit where id = p_kalit_id and foydalanuvchi_id = p_actor_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'KALIT_YOQ'); end if;
  if k.bekor_vaqt is not null then return jsonb_build_object('ok', false, 'code', 'KALIT_BEKOR'); end if;
  if p_tomon is null or p_tomon not in ('pudratchi', 'subpudratchi', 'buyurtmachi', 'texnadzor', 'loyihachi', 'laboratoriya', 'yetkazuvchi', 'boshqa') then
    return jsonb_build_object('ok', false, 'code', 'TOMON_NOTOGRI');
  end if;
  -- EGASI QARORI C4 (04.12): boshqa kompaniya NOMIDAN imzolash taqiqlangan - imzolovchi kompaniyasi o'zi imzolayotgan tomon bo'lishi shart.
  -- (Imzolovchi kompaniyasi uchun faol a'zolik pastda tekshiriladi; `nomidan` ustunlari eski yozuvlar uchun saqlanadi, yangisi yozilmaydi.)
  if p_nomidan_id is not null then return jsonb_build_object('ok', false, 'code', 'IMZO_BOSHQA_KOMPANIYA'); end if;
  select * into d from public.t2_document_registry where id = p_hujjat_id;
  if found then
    v_s := coalesce(p_imzo_kompaniya_id, d.kompaniya_id);
    select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = v_s and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' order by a.id limit 1;
    if v_rol is not null then
      if v_s = d.kompaniya_id then v_ruxsat := true;
      else
        v_ruxsat := coalesce((public.t2_tomon_hujjat_ol_v1(p_actor_id, d.id)->>'ok')::boolean, false)
          and exists (select 1 from public.t2_tomon_aloqa a where a.holat = 'faol'
            and ((a.taklif_kompaniya_id = v_s and a.qabul_kompaniya_id = d.kompaniya_id) or (a.qabul_kompaniya_id = v_s and a.taklif_kompaniya_id = d.kompaniya_id)));
      end if;
    end if;
  end if;
  -- hujjat yo'q yoki ruxsat yo'q: bir xil javob (mavjudligi sezdirilmaydi)
  if d.id is null or not v_ruxsat then return jsonb_build_object('ok', false, 'code', 'HUJJAT_TOPILMADI'); end if;
  if p_nomidan_id is not null then
    if p_nomidan_id = v_s or not exists (select 1 from public.t2_tomon_aloqa a where a.holat = 'faol'
        and ((a.taklif_kompaniya_id = v_s and a.qabul_kompaniya_id = p_nomidan_id) or (a.qabul_kompaniya_id = v_s and a.taklif_kompaniya_id = p_nomidan_id))) then
      return jsonb_build_object('ok', false, 'code', 'VAKOLAT_YOQ');
    end if;
    select left(nom, 200) into v_nnom from public.t2_kompaniya where id = p_nomidan_id;
  end if;
  if d.canonical_storage_status <> 'stored' or d.status <> 'active' or d.sha256 is null or d.sha256 !~ '^[0-9a-f]{64}$' or d.r2_key is null then
    return jsonb_build_object('ok', false, 'code', 'HUJJAT_TAYYOR_EMAS');
  end if;
  select left(nom, 200) into v_snom from public.t2_kompaniya where id = v_s;
  select i.xesh into v_prev from public.t2_imzo i where i.hujjat_id = d.id order by i.id desc limit 1;
  return jsonb_build_object('ok', true, 'kompaniya_id', d.kompaniya_id, 'obyekt_id', d.obyekt_id, 'hujjat_id', d.id,
    'hujjat_sha256', d.sha256, 'foydalanuvchi_id', v_u.id, 'imzolovchi', left(coalesce(nullif(btrim(v_u.ism), ''), v_u.login), 200),
    'rol', left(v_rol, 60), 'usul', 'tizim', 'tomon', p_tomon, 'imzolovchi_kompaniya_id', v_s, 'imzolovchi_kompaniya', v_snom,
    'nomidan_kompaniya_id', p_nomidan_id, 'nomidan_kompaniya', v_nnom,
    'oldingi_xesh', coalesce(v_prev, repeat('0', 64)), 'ochiq_kalit', k.ochiq_kalit,
    'r2_obyekt', coalesce(d.blob_key, d.r2_key), 'mime_type', d.mime_type, 'fayl_nomi', d.original_filename, 'hajm', d.size_bytes);
end $$;

do $g$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('_t2_imzo_kod_v1', 't2_imzo_kod_ochiq_v1', 't2_imzo_manba_v1') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $g$;
