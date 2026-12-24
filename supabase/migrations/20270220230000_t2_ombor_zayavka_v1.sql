-- OMBORCHI: tasdiqlangan talabnomani (t2_erp_taminot) o'z omboridan berish. Yangi ruxsat YO'Q: warehouse.write omborchi hozir ham «Berdim» qiladi
-- (t2_sklad_markaziy_berdim_v1); bu yo'l uni talabnomaga bog'laydi, shunda nomni, obyektni va miqdorni qayta yozmaydi va shu material yana sotib olinmaydi.
--
-- Harakat shakli markaziy BERDIM bilan bir xil juftlik: obyektga kirim (c11_berdim_obyekt_v1, t2_skladga_yozish orqali) + ombordan chiqim
-- (c11_warehouse_berdim_v1), shuning uchun qoldiq, M-29 va hisobotlar o'zgarmaydi. Qoldiq - omborning haqiqiy (hamma manbali) qoldig'i.
-- Talabnomaning holati faqat mavjud t2_procurement_request_transition orqali o'zgaradi. Pul yozilmaydi.
-- Kirimni bekor qilish ikki yo'lda bor: t2_ombor_tuzat_v1 (warehouse.write, omborchi) va prixod storno (document.write, 24 soat). Ular bir-birini ko'rmasdi:
-- storno (ZOB-3,4) endi tuzatilgan kirimni ikkinchi marta bekor qilmaydi, harakatlar ro'yxati (ZOB-5) bekor yozuvi, sababi va asl hujjatini ham aytadi.
-- Asl hujjat (nakladnoy surati) kirimga t2_ombor_kirim_hujjat orqali bog'lanadi: harakat qatori append-only, unga tegilmaydi.
-- Ikki mavjud funksiyaga (xarid_oldim, navbatim) belgi (ZOB-1, ZOB-2) orasida bitta ayirma qo'shiladi: ombordan berilgan miqdor «sotib olish kerak» dan chiqadi.

create table if not exists public.t2_zayavka_ombor_berdim (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  zayavka_id bigint not null references public.t2_erp_taminot(id) on delete restrict,
  sklad_id bigint not null references public.t2_sklad_mustaqil(id),
  nomi text not null,
  birligi text not null,
  miqdor numeric not null check (miqdor > 0),
  markaz_harakat_id bigint not null references public.t2_sklad_harakat(id),
  obyekt_harakat_id bigint not null references public.t2_sklad_harakat(id),
  berdi bigint not null,
  berildi timestamptz not null default now(),
  operation_id uuid not null,
  constraint t2_zayavka_ombor_berdim_op_uq unique (kompaniya_id, operation_id)
);
create index if not exists t2_zayavka_ombor_berdim_zayavka_ix on public.t2_zayavka_ombor_berdim(zayavka_id);
alter table public.t2_zayavka_ombor_berdim enable row level security;
revoke all on public.t2_zayavka_ombor_berdim from public, anon, authenticated;
comment on table public.t2_zayavka_ombor_berdim is
  'Talabnoma bo''yicha ombordan berilgan material. Faqat t2_ombor_zayavka_berdim_v1 yozadi; harakat jufti t2_sklad_harakat da.';

create or replace function public._t2_zayavka_ombordan_v1(p_zayavka_id bigint)
returns numeric language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$ select coalesce(sum(b.miqdor), 0) from public.t2_zayavka_ombor_berdim b where b.zayavka_id = p_zayavka_id $function$;

-- O'qish: berish mumkin bo'lgan talabnomalar va har biriga shu ombordagi mos material (nom o'xshashligi + bir xil birlik).
create or replace function public.t2_ombor_zayavka_navbat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_k text; v_r jsonb; v_jami int;
begin
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  if v_k <> 'OK' then return jsonb_build_object('ok', false, 'code', v_k); end if;
  with z as materialized (
    select t.id, t.obyekt_id, o.nom obyekt, t.item_text nomi, t.unit birligi, t.requested_qty miqdor, t.required_date kerak_sana, t.note izoh,
      t.requested_qty - public._t2_zayavka_ombordan_v1(t.id)
        - coalesce((select sum(x.miqdor) from public.t2_zayavka_xarid x where x.zayavka_id = t.id and x.holat <> 'bekor'), 0) qolgan
    from public.t2_erp_taminot t join public.t2_obyekt o on o.id = t.obyekt_id
    where t.kompaniya_id = p_kompaniya_id and t.status in ('approved', 'procurement', 'ordered', 'partially_delivered')
      and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id)
  ), n as materialized (
    select z.*, public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, z.nomi) kalit, public.t2_ombor_birlik_v1(z.birligi) bk
    from z where z.qolgan > 0 order by z.kerak_sana nulls last, z.id limit 30
  ), g as materialized (
    select v.material_nomi nomi, v.birligi, v.qoldiq, public.t2_ombor_guruh_kaliti_v1(p_kompaniya_id, v.material_nomi) kalit,
      public.t2_ombor_birlik_v1(v.birligi) bk
    from public.t2_sklad_ombor_qoldiq_v1 v where v.kompaniya_id = p_kompaniya_id and v.sklad_id = p_sklad_id
  ), s as materialized (
    -- Bir materialning yozilish variantlari bitta qoldiq: eng ko'p turgan nom ko'rsatiladi.
    select kalit, bk, sum(qoldiq) qoldiq, (array_agg(nomi order by qoldiq desc, nomi))[1] nomi, (array_agg(birligi order by qoldiq desc, nomi))[1] birligi
    from g group by kalit, bk having sum(qoldiq) > 0
  )
  select (select count(*) from z where qolgan > 0), coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'obyekt_id', n.obyekt_id, 'obyekt', n.obyekt,
      'nomi', n.nomi, 'birligi', n.birligi, 'miqdor', n.miqdor, 'qolgan', n.qolgan, 'kerak_sana', n.kerak_sana, 'izoh', n.izoh,
      'omborda', coalesce(m.r, '[]'::jsonb)) order by (m.r is null), n.kerak_sana nulls last, n.id), '[]'::jsonb)
    into v_jami, v_r
  from n left join lateral (
    select jsonb_agg(jsonb_build_object('nomi', c.nomi, 'birligi', c.birligi, 'qoldiq', c.qoldiq) order by c.ball desc, c.qoldiq desc) r from (
      select s.nomi, s.birligi, s.qoldiq, public.t2_ombor_moslik_v1(n.kalit, s.kalit) ball
      from s where (n.bk is null or s.bk = n.bk) and (s.kalit = n.kalit or extensions.similarity(s.kalit, n.kalit) > 0.15)
      order by 4 desc, 3 desc limit 3) c where c.ball >= 0.45) m on true;
  return jsonb_build_object('ok', true, 'jami', v_jami, 'qatorlar', v_r);
end $function$;

-- Yozish: ombordan berish. Miqdor talabnomaning qolganidan va ombor qoldig'idan oshmaydi; birlik mos kelishi shart; qayta yuborish takror yozmaydi.
create or replace function public.t2_ombor_zayavka_berdim_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_zayavka_id bigint,
  p_nomi text, p_birligi text, p_miqdor numeric, p_qabul_qiluvchi text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_k text; z public.t2_erp_taminot; b public.t2_zayavka_ombor_berdim; v_nomi text := nullif(btrim(coalesce(p_nomi, '')), '');
  v_birligi text := nullif(btrim(coalesce(p_birligi, '')), ''); v_qabul text := nullif(btrim(coalesce(p_qabul_qiluvchi, '')), '');
  v_kim text := 'actor:' || p_actor_id; v_sana date := (now() at time zone 'Asia/Tashkent')::date;
  v_qolgan numeric; v_qoldiq numeric; v_obyekt numeric; r jsonb; v_oh bigint; v_mh bigint; v_holat text; v_ver int; v_yetdi numeric; v_hash text;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  if v_k <> 'OK' then return jsonb_build_object('ok', false, 'code', v_k); end if;
  if v_nomi is null or v_birligi is null or p_miqdor is null or p_miqdor <= 0 or length(v_nomi) > 500 or length(v_birligi) > 100
     or length(coalesce(v_qabul, '')) > 300 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  perform pg_advisory_xact_lock(hashtextextended('c11-warehouse:' || p_kompaniya_id || ':' || p_operation_id, 0));
  select * into b from public.t2_zayavka_ombor_berdim where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if b.zayavka_id <> p_zayavka_id or b.sklad_id <> p_sklad_id or b.miqdor <> p_miqdor or b.nomi <> v_nomi or b.berdi <> p_actor_id then
      return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'markaz_harakat_id', b.markaz_harakat_id, 'obyekt_harakat_id', b.obyekt_harakat_id);
  end if;
  if exists (select 1 from public.t2_sklad_harakat h where h.kompaniya_id = p_kompaniya_id and h.c11_operation_id = p_operation_id) then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;

  select * into z from public.t2_erp_taminot where id = p_zayavka_id and kompaniya_id = p_kompaniya_id for update;
  if not found or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id), false) then
    return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
  if z.status not in ('approved', 'procurement', 'ordered', 'partially_delivered') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI', 'holat', z.status); end if;
  if nullif(btrim(coalesce(z.unit, '')), '') is not null and public.t2_ombor_birlik_v1(z.unit) is distinct from public.t2_ombor_birlik_v1(v_birligi) then
    return jsonb_build_object('ok', false, 'code', 'BIRLIK_FARQ', 'kerak', z.unit); end if;
  v_qolgan := z.requested_qty - public._t2_zayavka_ombordan_v1(z.id)
    - coalesce((select sum(x.miqdor) from public.t2_zayavka_xarid x where x.zayavka_id = z.id and x.holat <> 'bekor'), 0);
  if p_miqdor > v_qolgan then return jsonb_build_object('ok', false, 'code', 'MIQDOR_KOP', 'qolgan', v_qolgan); end if;

  -- Ombor qulfi (kirim, chiqim, tuzatish shu qulfda) va markaziy BERDIM material qulfi: qoldiq ikki marta «yetarli» bo'lmasin.
  perform pg_advisory_xact_lock(hashtextextended('ombor:' || p_kompaniya_id || ':' || p_sklad_id, 0));
  perform pg_advisory_xact_lock(hashtextextended('c11-stock:' || p_kompaniya_id || ':' || p_sklad_id || ':' || v_nomi || ':' || v_birligi, 0));
  v_qoldiq := public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id, p_sklad_id, v_nomi, v_birligi);
  if coalesce(v_qoldiq, 0) < p_miqdor then return jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI', 'qoldiq', coalesce(v_qoldiq, 0)); end if;

  r := public.t2_skladga_yozish(p_kompaniya_id, 'prixod', z.obyekt_id, 'mat', v_sana, v_nomi, v_birligi, p_miqdor, 'Markaziy ombor #' || p_sklad_id,
    v_qabul, 'markaziy_ombor', 'Talabnoma #' || z.id || ' bo''yicha ombordan berildi',
    md5('c11_berdim_obyekt:' || p_kompaniya_id || ':' || p_operation_id)::uuid, 'c11_berdim_obyekt_v1', v_kim);
  if coalesce((r->>'ok')::boolean, false) is not true then raise exception 'BERDIM_OBYEKT_YOZISH_RAD: %', r using errcode = 'P0001'; end if;
  v_oh := (r->>'harakat_id')::bigint;
  update public.t2_sklad_harakat set c11_taminot_id = z.id where id = v_oh and kompaniya_id = p_kompaniya_id;
  v_hash := encode(sha256(convert_to(jsonb_build_object('a', p_actor_id, 's', p_sklad_id, 'z', z.id, 'n', v_nomi, 'b', v_birligi, 'm', p_miqdor::text)::text, 'UTF8')), 'hex');
  insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, qabul_qiluvchi, qabul_turi, izoh, holat,
      operation_id, manba, kim, c11_sklad_id, c11_operation_id, c11_request_hash, c11_actor_id, c11_hedef_obyekt_id, c11_juft_id, c11_taminot_id)
    values (p_kompaniya_id, null, 'rasxod', 'mat', v_sana, v_nomi, v_birligi, p_miqdor, v_qabul, 'obyekt', 'Talabnoma #' || z.id || ' bo''yicha obyektga berildi', 'faol',
      md5('c11_berdim_markaz:' || p_kompaniya_id || ':' || p_operation_id)::uuid, 'c11_warehouse_berdim_v1', v_kim, p_sklad_id, p_operation_id, v_hash,
      p_actor_id, z.obyekt_id, v_oh, z.id)
    returning id into v_mh;
  insert into public.t2_zayavka_ombor_berdim (kompaniya_id, zayavka_id, sklad_id, nomi, birligi, miqdor, markaz_harakat_id, obyekt_harakat_id, berdi, operation_id)
    values (p_kompaniya_id, z.id, p_sklad_id, v_nomi, v_birligi, p_miqdor, v_mh, v_oh, p_actor_id, p_operation_id);

  v_holat := z.status; v_ver := z.version;
  if v_holat = 'approved' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'procurement', gen_random_uuid(), v_kim, null);
    v_holat := 'procurement'; v_ver := v_ver + 1;
  end if;
  if v_holat = 'procurement' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'ordered', gen_random_uuid(), v_kim, null);
    v_holat := 'ordered'; v_ver := v_ver + 1;
  end if;
  v_yetdi := least(z.requested_qty, coalesce(z.delivered_qty, 0) + p_miqdor);
  if v_yetdi >= z.requested_qty then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'delivered', gen_random_uuid(), v_kim, z.requested_qty); v_holat := 'delivered';
  else
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'partially_delivered', gen_random_uuid(), v_kim, v_yetdi); v_holat := 'partially_delivered';
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_ombordan_berildi', 'sklad', z.obyekt_id,
    format('zayavka=%s; sklad_id=%s; miqdor=%s; markaz=%s; obyekt_harakat=%s; operation_id=%s', z.id, p_sklad_id, p_miqdor, v_mh, v_oh, p_operation_id), v_kim, null);
  return jsonb_build_object('ok', true, 'takror', false, 'markaz_harakat_id', v_mh, 'obyekt_harakat_id', v_oh, 'zayavka_holat', v_holat,
    'qolgan', v_qolgan - p_miqdor, 'qoldiq_keyin', v_qoldiq - p_miqdor);
end $function$;

create table if not exists public.t2_ombor_kirim_hujjat (
  harakat_id bigint primary key references public.t2_sklad_harakat(id) on delete restrict,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  document_id bigint not null references public.t2_document_registry(id),
  bogladi bigint not null,
  boglandi timestamptz not null default now()
);
alter table public.t2_ombor_kirim_hujjat enable row level security;
revoke all on public.t2_ombor_kirim_hujjat from public, anon, authenticated;

-- Kirim qatorining qo'shimcha izi: asl hujjat va bekor qilgan yozuv (ikkala bekor yo'li uchun bitta javob).
create or replace function public._t2_ombor_harakat_qoshimcha_v1(p_harakat_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('hujjat_id', coalesce(h.c11_document_id, (select k.document_id from public.t2_ombor_kirim_hujjat k where k.harakat_id = h.id)),
    'bekor_id', r.id, 'bekor_sabab', nullif(btrim(regexp_replace(coalesce(r.izoh, ''), '^Tuzatish #[0-9]+: ', '')), ''), 'bekor_vaqt', r.yaratildi)
    from public.t2_sklad_harakat h
    left join lateral (select x.id, x.izoh, x.yaratildi from public.t2_sklad_harakat x
      where x.kompaniya_id = h.kompaniya_id and x.holat = 'faol'
        and (x.c11_storno_of_id = h.id or (x.c11_juft_id = h.id and x.manba = 'ombor_tuzat_storno_v1')) order by x.id limit 1) r on true
   where h.id = p_harakat_id
$f$;

-- Kirimga asl hujjatni bog'lash. Bir marta bog'langan hujjat almashtirilmaydi (dalil); takror chaqiruv - o'zgarishsiz.
create or replace function public.t2_ombor_kirim_hujjat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_document_id bigint, p_harakatlar bigint[]) returns jsonb
language plpgsql security definer set search_path = '' as $f$
declare v_k text; v_n integer; v_b integer;
begin
  v_k := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  if v_k <> 'OK' then return jsonb_build_object('ok', false, 'code', v_k); end if;
  if p_document_id is null or coalesce(cardinality(p_harakatlar), 0) not between 1 and 200 then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if not exists (select 1 from public.t2_document_registry d where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'HUJJAT_TOPILMADI'); end if;
  select count(*) into v_n from public.t2_sklad_harakat h
   where h.id = any(p_harakatlar) and h.kompaniya_id = p_kompaniya_id and h.c11_sklad_id = p_sklad_id and h.operatsiya = 'prixod' and h.holat = 'faol';
  if v_n <> (select count(distinct x) from unnest(p_harakatlar) x) then return jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_FOUND'); end if;
  insert into public.t2_ombor_kirim_hujjat(harakat_id, kompaniya_id, document_id, bogladi)
  select h.id, p_kompaniya_id, p_document_id, p_actor_id from public.t2_sklad_harakat h where h.id = any(p_harakatlar) and h.c11_document_id is null
  on conflict (harakat_id) do nothing;
  get diagnostics v_b = row_count;
  if v_b > 0 then perform public.t2_audit_yoz(p_kompaniya_id, 'ombor_kirim_hujjat', 'sklad', null::bigint,
    format('sklad_id=%s; hujjat=%s; kirimlar=%s', p_sklad_id, p_document_id, array_to_string(p_harakatlar, ',')), 'actor:' || p_actor_id, null); end if;
  return jsonb_build_object('ok', true, 'boglandi', v_b);
end $f$;

do $p$
declare d text; n text;
begin
  d := pg_get_functiondef('public.t2_zayavka_xarid_oldim_v1(bigint,bigint,bigint,numeric,numeric,numeric,text,bigint,text,text,uuid)'::regprocedure);
  if position('ZOB-1' in d) = 0 then
    n := replace(d, 'v_qolgan := z.requested_qty - v_olingan;', 'v_qolgan := z.requested_qty - v_olingan/*ZOB-1*/ - public._t2_zayavka_ombordan_v1(z.id)/*/ZOB-1*/;');
    if n = d then raise exception 'xarid_oldim: qolgan langari topilmadi'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.t2_zayavka_navbatim_v1(bigint,bigint)'::regprocedure);
  if position('ZOB-2' in d) = 0 then
    n := replace(d, 'x.holat <> ''bekor''), 0) qolgan', 'x.holat <> ''bekor''), 0)/*ZOB-2*/ - public._t2_zayavka_ombordan_v1(z.id)/*/ZOB-2*/ qolgan');
    if n = d then raise exception 'navbatim: qolgan langari topilmadi'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.t2_sklad_markaziy_prixod_storno_v1(bigint,bigint,bigint,text,uuid)'::regprocedure);
  if position('ZOB-3' in d) = 0 then
    n := replace(d, 'AND h.c11_storno_of_id = p_harakat_id', 'AND /*ZOB-3*/(h.manba = ''ombor_tuzat_storno_v1'' AND h.c11_juft_id = p_harakat_id OR /*/ZOB-3*/h.c11_storno_of_id = p_harakat_id/*ZOB-4*/)/*/ZOB-4*/');
    if n = d then raise exception 'prixod storno: takror langari topilmadi'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.t2_ombor_harakat_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)'::regprocedure);
  if position('ZOB-5' in d) = 0 then
    n := replace(d, '''teskari'', s.teskari_id IS NOT NULL, ''yaratildi''', '''teskari'', s.teskari_id IS NOT NULL, /*ZOB-5*/''qoshimcha'', public._t2_ombor_harakat_qoshimcha_v1(s.id), /*/ZOB-5*/''yaratildi''');
    if n = d then raise exception 'harakat_royxat: teskari langari topilmadi'; end if;
    execute n;
  end if;
end $p$;

revoke all on function public._t2_ombor_harakat_qoshimcha_v1(bigint) from public, anon, authenticated, service_role;
revoke all on function public.t2_ombor_kirim_hujjat_v1(bigint, bigint, bigint, bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.t2_ombor_kirim_hujjat_v1(bigint, bigint, bigint, bigint, bigint[]) to service_role;
revoke all on function public._t2_zayavka_ombordan_v1(bigint) from public, anon, authenticated, service_role;
revoke all on function public.t2_ombor_zayavka_navbat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_ombor_zayavka_navbat_v1(bigint, bigint, bigint) to service_role;
revoke all on function public.t2_ombor_zayavka_berdim_v1(bigint, bigint, bigint, bigint, text, text, numeric, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_ombor_zayavka_berdim_v1(bigint, bigint, bigint, bigint, text, text, numeric, text, uuid) to service_role;
notify pgrst, 'reload schema';