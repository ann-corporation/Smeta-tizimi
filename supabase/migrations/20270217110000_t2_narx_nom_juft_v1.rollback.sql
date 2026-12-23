-- Qaytarish: toldir_v1 20270215130000 dagi holatiga; yangi funksiyalar o'chiriladi. t2_narx_nom_juft jadvali QOLADI (odam tasdiqlagan ma'lumot o'chirilmaydi).
drop function if exists public.t2_narx_nom_juft_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_narx_nom_juft_royxat_v1(bigint, bigint);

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
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null))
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
         select public._t2_pul_yaxlit_v1(q.narx), public.t2_resurs_birlik_kalit(q.birlik) from public.t2_narx_manba_qator q where q.manba_id = p_manba_id and q.kompaniya_id = p_kompaniya_id and q.narx is not null))
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.kompaniya_id = p_kompaniya_id and z.manba_tur = 'prixod' and z.manba_id = k.harakat_id and z.holat = 'faol')
     and not exists (select 1 from public.t2_narx_kuzatuv z where z.operation_id = pg_catalog.md5('haqiqiy_narx_toldir:' || p_kompaniya_id::text || ':' || k.harakat_id::text)::uuid);
  return pg_catalog.jsonb_build_object('ok', true, 'yozildi', v_n, 'xato', v_x, 'qoldi', v_qoldi)
    || case when v_x > 0 then pg_catalog.jsonb_build_object('xatolar', v_xatolar) else '{}'::jsonb end;
end $function$;

drop function if exists public._t2_narx_manba_ortacha_v1(bigint, bigint);
revoke all on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) from public, anon, authenticated;
grant execute on function public.t2_haqiqiy_narx_toldir_v1(bigint, bigint, integer, text, bigint) to service_role;
