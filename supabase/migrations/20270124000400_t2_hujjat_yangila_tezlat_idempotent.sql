-- Paketda qayta so‘rash F-2 navbatini qaytadan yozmasin.
create or replace function public.t2_hujjat_yangila_tezlat_v1(p_kompaniya bigint, p_tur text, p_idlar bigint[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare v_n integer := 0; v_idlar bigint[];
begin
  if p_kompaniya is null or p_tur is null or p_tur not in ('f2', 'forma3', 'nakopitelniy', 'm29', 'slichitelniy', 'ostatka') then
    return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI');
  end if;
  v_idlar := coalesce((select array_agg(x) from (select unnest(p_idlar) x limit 500) q), '{}');
  if p_tur = 'f2' then
    insert into public.t2_hujjat_yangila_navbat (kompaniya_id, tur, manba_id, obyekt_id, keyingi_vaqt)
    select a.kompaniya_id, 'f2', a.id, a.obyekt_id, now()
      from public.t2_akt a
     where a.id = any(v_idlar) and a.kompaniya_id = p_kompaniya and a.tur = 'f2' and a.holat <> 'bekor'
       and not public._t2_f2_taxminiy_v1(a.raqam, a.izoh)
       and not exists (select 1 from public.t2_hujjat_yangila_navbat n where n.tur = 'f2' and n.manba_id = a.id)
    on conflict (tur, manba_id) do nothing;
  end if;
  -- So‘rovni takrorlash faol versiyani o‘zgartirmaydi va xato backoff’ini buzmaydi.
  update public.t2_hujjat_yangila_navbat set keyingi_vaqt = now()
   where kompaniya_id = p_kompaniya and tur = p_tur and manba_id = any(v_idlar)
     and holat = 'kutmoqda' and urinish = 0 and keyingi_vaqt > now();
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'tezlatildi', v_n);
end $fn$;

revoke all on function public.t2_hujjat_yangila_tezlat_v1(bigint, text, bigint[]) from public, anon, authenticated;
grant execute on function public.t2_hujjat_yangila_tezlat_v1(bigint, text, bigint[]) to service_role;
