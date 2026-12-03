-- Qaytarish: 4 argumentli asl imzo (20261108000000_t2_ekotizim_f1_yadro_v1) tiklanadi.
begin;
drop function if exists public.t2_bildirishnomalar_v1(bigint, boolean, integer, bigint, bigint);
create or replace function public.t2_bildirishnomalar_v1(
  p_actor_id bigint, p_faqat_oqilmagan boolean default false, p_limit integer default 50, p_keyin_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_oqilmagan integer;
begin
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR');
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc), '[]'::jsonb) into v from (
    select b.id, b.kompaniya_id, b.mavzu, b.sarlavha_kalit, b.parametrlar, b.havola, b.oqildi, b.yaratildi
      from public.t2_bildirishnoma b
     where b.foydalanuvchi_id = p_actor_id
       and (not coalesce(p_faqat_oqilmagan, false) or b.oqildi is null)
       and (p_keyin_id is null or b.id < p_keyin_id)
       and (b.kompaniya_id is null or exists (select 1 from public.t2_azolik a
              where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = b.kompaniya_id and a.holat = 'faol'))
     order by b.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200)) r;
  select count(*) into v_oqilmagan from public.t2_bildirishnoma b
   where b.foydalanuvchi_id = p_actor_id and b.oqildi is null
     and (b.kompaniya_id is null or exists (select 1 from public.t2_azolik a
            where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = b.kompaniya_id and a.holat = 'faol'));
  return jsonb_build_object('ok', true, 'qatorlar', v, 'oqilmagan', v_oqilmagan);
end $$;
revoke all on function public.t2_bildirishnomalar_v1(bigint, boolean, integer, bigint) from public, anon, authenticated;
grant execute on function public.t2_bildirishnomalar_v1(bigint, boolean, integer, bigint) to service_role;
commit;
