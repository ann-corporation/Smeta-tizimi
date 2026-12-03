-- t2_bildirishnomalar_v1: javobga obyekt_id, ixtiyoriy p_obyekt_id filtri, sahifalash belgilari (keyingi_id / bor_yana).
-- Yangi ustun, trigger, indeks YO'Q: obyekt t2_outbox.obyekt_id da allaqachon bor (bildirishnoma.outbox_id orqali PK join);
-- eski satrlarda outbox.obyekt_id bo'sh bo'lsa parametrlar.obyekt_id (faqat raqam bo'lsa) olinadi. Noma'lum = null (0 emas).
-- Kursor: id (id desc) — id identity, yaratildi bilan bir tartibda o'sadi va unique; (vaqt,id) juftligi bilan bir xil tartib, mavjud indeks (foydalanuvchi_id, id desc) ishlaydi.
-- Limit <= 50. Eski 4-argumentli imzo olib tashlanadi (ikki imzo PostgREST'da noaniqlik beradi); 4 argumentli chaqiruvlar default bilan ishlayveradi.
begin;

drop function if exists public.t2_bildirishnomalar_v1(bigint, boolean, integer, bigint);

create or replace function public.t2_bildirishnomalar_v1(
  p_actor_id bigint, p_faqat_oqilmagan boolean default false, p_limit integer default 50, p_keyin_id bigint default null,
  p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_oqilmagan integer; v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 50); v_bor boolean := false; v_keyingi bigint;
begin
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR');
  end if;
  with q as (
    select b.id, b.kompaniya_id, b.mavzu, b.sarlavha_kalit, b.parametrlar, b.havola, b.oqildi, b.yaratildi,
           coalesce(o.obyekt_id, case when b.parametrlar->>'obyekt_id' ~ '^[0-9]{1,15}$' then (b.parametrlar->>'obyekt_id')::bigint end) as obyekt_id
      from public.t2_bildirishnoma b
      left join public.t2_outbox o on o.id = b.outbox_id
     where b.foydalanuvchi_id = p_actor_id
       and (not coalesce(p_faqat_oqilmagan, false) or b.oqildi is null)
       and (p_keyin_id is null or b.id < p_keyin_id)
       -- kompaniyadan chiqqan odam o'sha kompaniya bildirishnomalarini ko'rmaydi
       and (b.kompaniya_id is null or exists (select 1 from public.t2_azolik a
              where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = b.kompaniya_id and a.holat = 'faol'))
       and (p_obyekt_id is null
            or coalesce(o.obyekt_id, case when b.parametrlar->>'obyekt_id' ~ '^[0-9]{1,15}$' then (b.parametrlar->>'obyekt_id')::bigint end) = p_obyekt_id)
     order by b.id desc
     limit v_lim + 1)
  select coalesce(jsonb_agg(to_jsonb(r) - 'rn' order by r.id desc) filter (where r.rn <= v_lim), '[]'::jsonb),
         coalesce(bool_or(r.rn > v_lim), false),
         min(r.id) filter (where r.rn <= v_lim)
    into v, v_bor, v_keyingi
    from (select q.*, row_number() over (order by q.id desc) as rn from q) r;
  select count(*) into v_oqilmagan from public.t2_bildirishnoma b
   where b.foydalanuvchi_id = p_actor_id and b.oqildi is null
     and (b.kompaniya_id is null or exists (select 1 from public.t2_azolik a
            where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = b.kompaniya_id and a.holat = 'faol'));
  return jsonb_build_object('ok', true, 'qatorlar', v, 'oqilmagan', v_oqilmagan,
                            'bor_yana', v_bor, 'keyingi_id', case when v_bor then v_keyingi end);
end $$;

revoke all on function public.t2_bildirishnomalar_v1(bigint, boolean, integer, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_bildirishnomalar_v1(bigint, boolean, integer, bigint, bigint) to service_role;

commit;
