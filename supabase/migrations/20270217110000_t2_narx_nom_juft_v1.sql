-- 1C NOMLARINI MOSLASH: tasdiqlangan juftlar (kompaniya bo'yicha) + QQS siz manbadagi o'rtacha narx. Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori).
--   t2_narx_nom_juft                — kirimdagi nom -> 1C dagi nom. Bir kirim nomiga bitta juft (oxirgi tasdiq). Keyingi yuklashda o'zi bog'lanadi.
--   t2_narx_nom_juft_yoz_v1         — 1..500 juft. Qayta yuborish xavfsiz (o'zgarmagan juft yozilmaydi). Audit operation_id bilan.
--   t2_narx_nom_juft_royxat_v1      — kompaniyaning juftlari.
--   _t2_narx_manba_ortacha_v1       — QQS siz manbada shu material narxlarining eng kichigi va eng kattasi orasidagi (davr o'rtachasi) kirim narxlari.
--   t2_haqiqiy_narx_toldir_v1       — 20270215130000 dagi funksiyaning o'zi, farqi: p_manba_id QQS siz bo'lsa o'rtacha narx ham shu manbadan deb olinadi
--                                     (ilgari narxi aynan teng bo'lmagani uchun «nomalum» bo'lib qolardi). Mavjud kuzatuvlar o'zgarmaydi.
-- Migratsiyada o'z begin/commit YO'Q. Rollback: 20270217110000_t2_narx_nom_juft_v1.rollback.sql

create table if not exists public.t2_narx_nom_juft (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  kirim_kalit text not null, birlik_kalit text not null,
  kirim_nom text not null, kirim_birlik text not null,
  manba_nom text not null, manba_birlik text not null,
  actor_id bigint not null, operation_id uuid not null,
  yangilandi timestamptz not null default now(),
  constraint t2_narx_nom_juft_bitta_uq unique (kompaniya_id, kirim_kalit, birlik_kalit)
);
alter table public.t2_narx_nom_juft enable row level security;
revoke all on table public.t2_narx_nom_juft from public, anon, authenticated;

create or replace function public.t2_narx_nom_juft_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_juftlar jsonb)
returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare v_n integer := 0;
begin
  if p_actor_id is null or p_kompaniya_id is null then return pg_catalog.jsonb_build_object('ok', false, 'code', 'REQUIRED_FIELD'); end if;
  if p_operation_id is null then return pg_catalog.jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if pg_catalog.jsonb_typeof(p_juftlar) is distinct from 'array' or pg_catalog.jsonb_array_length(p_juftlar) not between 1 and 500 then
    return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_juftlar) x(e)
      cross join (values ('kirim_nom', 500), ('kirim_birlik', 40), ('manba_nom', 500), ('manba_birlik', 40)) f(k, uz)
     where pg_catalog.length(pg_catalog.btrim(coalesce(x.e ->> f.k, ''))) not between 1 and f.uz) then
    return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  insert into public.t2_narx_nom_juft as j (kompaniya_id, kirim_kalit, birlik_kalit, kirim_nom, kirim_birlik, manba_nom, manba_birlik, actor_id, operation_id)
  select p_kompaniya_id, t.kk, t.bk, t.kn, t.kb, t.mn, t.mb, p_actor_id, p_operation_id
    from (
      select distinct on (s.kk, s.bk) s.* from (
        select pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(x.e ->> 'kirim_nom', '\s+', ' ', 'g'))) kk,
               public.t2_resurs_birlik_kalit(x.e ->> 'kirim_birlik') bk,
               pg_catalog.btrim(x.e ->> 'kirim_nom') kn, pg_catalog.btrim(x.e ->> 'kirim_birlik') kb,
               pg_catalog.btrim(x.e ->> 'manba_nom') mn, pg_catalog.btrim(x.e ->> 'manba_birlik') mb, x.i
          from pg_catalog.jsonb_array_elements(p_juftlar) with ordinality x(e, i)) s
       order by s.kk, s.bk, s.i desc) t
  on conflict (kompaniya_id, kirim_kalit, birlik_kalit) do update
    set kirim_nom = excluded.kirim_nom, kirim_birlik = excluded.kirim_birlik, manba_nom = excluded.manba_nom, manba_birlik = excluded.manba_birlik,
        actor_id = excluded.actor_id, operation_id = excluded.operation_id, yangilandi = pg_catalog.now()
    where (j.manba_nom, j.manba_birlik) is distinct from (excluded.manba_nom, excluded.manba_birlik);
  get diagnostics v_n = row_count;
  if v_n > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'narx_nom_juft_tasdiqlandi', 'narx_kuzatuv', null::bigint,
      pg_catalog.format('juft=%s; operation_id=%s', v_n, p_operation_id), 'actor:' || p_actor_id::text, null);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'yozildi', v_n);
end $function$;

create or replace function public.t2_narx_nom_juft_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $function$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  return pg_catalog.jsonb_build_object('ok', true, 'juftlar', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('kirim_nom', j.kirim_nom, 'kirim_birlik', j.kirim_birlik, 'manba_nom', j.manba_nom, 'manba_birlik', j.manba_birlik) order by j.id)
      from public.t2_narx_nom_juft j where j.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $function$;

-- Davr o'rtachasi: material (nomi aynan yoki tasdiqlangan juft orqali) va birligi mos manba qatorlarining eng kichigi..eng kattasi oralig'i.
-- Faqat QQS siz manba. Natija — kirim idlari (bir marta hisoblanadi, har kirim uchun manba qayta o'qilmaydi).
create or replace function public._t2_narx_manba_ortacha_v1(p_kompaniya_id bigint, p_manba_id bigint)
returns setof bigint
language sql stable security definer set search_path to ''
as $function$
  with q as (
    select pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(x.nom, '\s+', ' ', 'g'))) nk, public.t2_resurs_birlik_kalit(x.birlik) bk, public._t2_pul_yaxlit_v1(x.narx) narx
      from public.t2_narx_manba_qator x
      join public.t2_narx_manba m on m.id = x.manba_id and m.kompaniya_id = x.kompaniya_id and m.tur in ('faktura', 'kp') and m.nds_holati = 'nds_siz'
     where x.manba_id = p_manba_id and x.kompaniya_id = p_kompaniya_id and x.narx is not null
  ), nomlar as (
    select q.nk, q.bk, q.narx from q
    union all
    select j.kirim_kalit, j.birlik_kalit, q.narx from q
      join public.t2_narx_nom_juft j on j.kompaniya_id = p_kompaniya_id
       and pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(j.manba_nom, '\s+', ' ', 'g'))) = q.nk and public.t2_resurs_birlik_kalit(j.manba_birlik) = q.bk
  ), oraliq as (
    select n.nk, n.bk, pg_catalog.min(n.narx) kam, pg_catalog.max(n.narx) kop from nomlar n group by n.nk, n.bk
  )
  select k.harakat_id from public.t2_ombor_narx_keyin k
    join public.t2_sklad_harakat h on h.id = k.harakat_id and h.kompaniya_id = k.kompaniya_id
    join oraliq o on o.nk = pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(h.nomi, '\s+', ' ', 'g'))) and o.bk = public.t2_resurs_birlik_kalit(h.birligi)
   where k.kompaniya_id = p_kompaniya_id and public._t2_pul_yaxlit_v1(k.narx) between o.kam and o.kop
$function$;

create or replace function public.t2_haqiqiy_narx_toldir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_limit integer default 100,
  p_izoh text default '1C davr o''rtacha narxi: nakladnoyning o''z narxi emas', p_manba_id bigint default null)
returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare v record; v_r jsonb; v_n integer := 0; v_x integer := 0; v_qoldi bigint; v_nds text := 'nomalum';
  v_xatolar jsonb := '{}'::jsonb; v_kod text; v_state text; v_cheklov text; v_matn text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_manba_id is not null then
    select m.nds_holati into v_nds from public.t2_narx_manba m where m.id = p_manba_id and m.kompaniya_id = p_kompaniya_id and m.tur in ('faktura', 'kp');
    if not found then return pg_catalog.jsonb_build_object('ok', false, 'code', 'MANBA_NOT_FOUND'); end if;
    -- narx_keyin «QQS siz» deb o'qiladi: QQS bilan yozilgan manbaning narxi unga aynan teng bo'la olmaydi.
    if v_nds = 'nds_bilan' then return pg_catalog.jsonb_build_object('ok', false, 'code', 'NDS_MOS_EMAS'); end if;
  end if;
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  for v in
    select k.harakat_id, k.narx, k.kim from public.t2_ombor_narx_keyin k
      join public.t2_sklad_harakat h on h.id = k.harakat_id and h.kompaniya_id = k.kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod'
     where k.kompaniya_id = p_kompaniya_id and pg_catalog.btrim(coalesce(h.nomi, '')) <> ''
       and (p_manba_id is null or (public._t2_pul_yaxlit_v1(k.narx), public.t2_resurs_birlik_kalit(h.birligi)) in (
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null)
         or k.harakat_id in (select public._t2_narx_manba_ortacha_v1(p_kompaniya_id, p_manba_id)))
       and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = k.harakat_id and z.holat = 'faol')
       and not exists (select 1 from public.t2_narx_kuzatuv z where z.operation_id = pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || k.harakat_id::text)::uuid)
     order by k.harakat_id limit least(greatest(coalesce(p_limit, 100), 1), 500)
  loop
    v_kod := null; v_r := null;
    begin
      v_r := public.t2_narx_kuzatuv_yoz_v1(p_kompaniya_id, p_actor_id, pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || v.harakat_id::text)::uuid,
        null, h.nomi, h.birligi, 'МАТ', null, h.sana::date, v.narx, v_nds, null, 'prixod', v.harakat_id,
        pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object('kelib', 'toldirish', 'narx_manba_id', p_manba_id, 'izoh', p_izoh, 'kim', v.kim, 'nom', h.nomi, 'birlik', h.birligi, 'sklad_id', h.c11_sklad_id,
          'postavshik', nullif(pg_catalog.btrim(coalesce(h.postavshik, '')), ''))), 'taxminiy', null)
        from public.t2_sklad_harakat h where h.id = v.harakat_id and h.kompaniya_id = p_kompaniya_id;
    exception when others then   -- bitta yaroqsiz qator qolganini to'xtatmaydi, lekin sababi javobda ko'rinadi
      get stacked diagnostics v_state = returned_sqlstate, v_cheklov = constraint_name, v_matn = message_text;
      v_r := null; v_kod := v_state || ': ' || coalesce(nullif(v_cheklov, ''), pg_catalog.left(v_matn, 120));
    end;
    if coalesce((v_r ->> 'ok')::boolean, false) then v_n := v_n + 1;
    else
      v_x := v_x + 1; v_kod := coalesce(v_kod, v_r ->> 'code', 'NATIJA_YOQ');
      v_xatolar := v_xatolar || pg_catalog.jsonb_build_object(v_kod, coalesce((v_xatolar ->> v_kod)::integer, 0) + 1);
    end if;
  end loop;
  select count(*) into v_qoldi from public.t2_ombor_narx_keyin k
    join public.t2_sklad_harakat h on h.id = k.harakat_id and h.kompaniya_id = k.kompaniya_id and h.holat = 'faol' and h.operatsiya = 'prixod'
   where k.kompaniya_id = p_kompaniya_id and pg_catalog.btrim(coalesce(h.nomi, '')) <> ''
       and (p_manba_id is null or (public._t2_pul_yaxlit_v1(k.narx), public.t2_resurs_birlik_kalit(h.birligi)) in (
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null)
         or k.harakat_id in (select public._t2_narx_manba_ortacha_v1(p_kompaniya_id, p_manba_id)))
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = k.harakat_id and z.holat = 'faol')
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.operation_id = pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || k.harakat_id::text)::uuid);
  return pg_catalog.jsonb_build_object('ok', true, 'yozildi', v_n, 'xato', v_x, 'qoldi', v_qoldi)
    || case when v_x > 0 then pg_catalog.jsonb_build_object('xatolar', v_xatolar) else '{}'::jsonb end;
end $function$;

revoke all on function public.t2_narx_nom_juft_yoz_v1(bigint, bigint, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.t2_narx_nom_juft_royxat_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_narx_manba_ortacha_v1(bigint, bigint) from public, anon, authenticated, service_role;
grant execute on function public.t2_narx_nom_juft_yoz_v1(bigint, bigint, uuid, jsonb) to service_role;
grant execute on function public.t2_narx_nom_juft_royxat_v1(bigint, bigint) to service_role;
revoke all on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) from public, anon, authenticated;
grant execute on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) to service_role;

comment on function public.t2_narx_nom_juft_yoz_v1(bigint, bigint, uuid, jsonb) is '1C moslashda odam tasdiqlagan nom juftlari (idempotent, auditli). versiya: texnik';
comment on function public.t2_narx_nom_juft_royxat_v1(bigint, bigint) is '1C moslash nom juftlari. versiya: texnik';
