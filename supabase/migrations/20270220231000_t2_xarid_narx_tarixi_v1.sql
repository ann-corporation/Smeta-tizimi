-- TA'MINOTCHI: material narxi 12 oyda qanday o'zgardi va kim arzon bergan. FAQAT O'QISH + kesh; yangi jadval, trigger, pul formulasi YO'Q.
-- Javobda faqat xarid: sana, material, miqdor, bir birlik narxi, yetkazib beruvchi. Smeta narxi, F-2, foyda va obyekt xarajati BERILMAYDI.
-- Kirim ta'rifi t2_pul_narx_tarixi_v1 (20270219170000) dagidek: storno, bekor qilingan va ombordan obyektga ichki berish kirmaydi.
-- Narx: t2_narx_kuzatuv (faol, prixod) -> kirimning o'z narxi -> keyin qo'yilgan narx. null = noma'lum (0 emas). QQS holati alohida aytiladi.
-- Ruxsat: procurement.approve (ta'minotchi, rahbar; prorabda YO'Q) YOKI financial.read. Obyekt doirasi: biriktirilgan bo'lsa faqat o'sha obyektlar (va markaziy ombor).

create or replace function public._t2_xarid_narx_ruxsat_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns void language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.approve'), false)
          or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false)) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
end $$;

create or replace function public.t2_xarid_narx_tarixi_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare v_dan date := (date_trunc('month', now() at time zone 'Asia/Tashkent') - interval '11 months')::date; v_r jsonb; v_jami bigint; v_chegara constant int := 10000;
begin
  perform public._t2_xarid_narx_ruxsat_v1(p_kompaniya_id, p_actor_id);
  with ob as materialized (
    select o.id from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)
  ), bekor as materialized (
    select distinct coalesce(s.c11_storno_of_id, s.c11_juft_id) id from public.t2_sklad_harakat s
     where s.kompaniya_id = p_kompaniya_id and s.manba in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1') and coalesce(s.c11_storno_of_id, s.c11_juft_id) is not null
  ), z as materialized (
    select h.id, h.sana, h.nomi, h.birligi, h.obyomi miqdor, h.narx, nullif(btrim(coalesce(h.postavshik, '')), '') taminotchi
      from public.t2_sklad_harakat h left join bekor b on b.id = h.id
     where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.sana >= v_dan and b.id is null
       and coalesce(h.manba, '') not in ('c11_warehouse_storno_v1', 'ombor_tuzat_storno_v1', 'ombor_chiqim_qaytarish_v1', 'c11_berdim_obyekt_v1')
       and (coalesce(h.obyekt_id, h.c11_hedef_obyekt_id) is null or coalesce(h.obyekt_id, h.c11_hedef_obyekt_id) in (select ob.id from ob))
  ), t as (select * from z order by z.sana desc, z.id desc limit v_chegara)
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'sana', t.sana, 'nomi', t.nomi, 'birligi', t.birligi, 'miqdor', t.miqdor,
           'narx', coalesce(kz.narx, nullif(t.narx, 0), kn.narx), 'taminotchi', t.taminotchi,
           'nds', case when kz.nds_holati in ('nds_siz', 'nds_bilan') then 'siz' else 'nomalum' end) order by t.sana, t.id), '[]'::jsonb), (select count(*) from z)
    into v_r, v_jami
  from t
  left join lateral (select n.narx, n.nds_holati from public.t2_narx_kuzatuv n where n.kompaniya_id = p_kompaniya_id and n.manba_tur = 'prixod' and n.manba_id = t.id
                       and n.holat = 'faol' order by n.id desc limit 1) kz on true
  left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = p_kompaniya_id and x.harakat_id = t.id limit 1) kn on true;
  return jsonb_build_object('ok', true, 'versiya', 1, 'dan', v_dan, 'kirimlar', v_r, 'jami', v_jami);
end $$;

-- Bir marta hisoblanadi: kirim, narx yoki kuzatuv o'zgarsa kalit o'zgaradi (t2_kesh_pul_narx_tarixi_v1 kaliti bilan bir xil manba) + oy + obyekt doirasi.
create or replace function public.t2_kesh_pul_xarid_narx_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare v_ver text; v_k text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_xarid_narx_ruxsat_v1(p_kompaniya_id, p_actor_id);
  v_k := 'k=' || p_kompaniya_id || ';oy=' || to_char(now() at time zone 'Asia/Tashkent', 'YYYY-MM') || ';o=' || coalesce((select md5(string_agg(o.id::text, ',' order by o.id))
    from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)), '-');
  v_ver := md5(public._t2_pul_tannarx_versiya_v1(p_kompaniya_id, 0) || (select md5(p.prosrc) from pg_proc p where p.oid = 'public.t2_xarid_narx_tarixi_v1(bigint,bigint)'::regprocedure));
  v_r := public._t2_kesh_ol('pul_xarid_narx', 0, v_k, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_xarid_narx_tarixi_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_kesh_yoz('pul_xarid_narx', p_kompaniya_id, 0, v_k, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  return v_r;
end $$;

revoke all on function public._t2_xarid_narx_ruxsat_v1(bigint, bigint), public.t2_xarid_narx_tarixi_v1(bigint, bigint), public.t2_kesh_pul_xarid_narx_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_xarid_narx_ruxsat_v1(bigint, bigint) from service_role;
grant execute on function public.t2_xarid_narx_tarixi_v1(bigint, bigint), public.t2_kesh_pul_xarid_narx_v1(bigint, bigint) to service_role;
comment on function public.t2_xarid_narx_tarixi_v1(bigint, bigint) is 'Xarid narxlari, oxirgi 12 oy (faqat o''qish): kirim, narx, yetkazib beruvchi. Smeta va F-2 summasi yo''q. null = noma''lum.';
notify pgrst, 'reload schema';
