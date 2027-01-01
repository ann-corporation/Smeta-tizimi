-- Rollback 20270303160000: yangi o'qish funksiyasi o'chadi, t2_sklad_mjsh_holat_v1 20270212009200 dagi ta'rifga qaytadi. Ma'lumot o'zgarmaydi.
begin;
drop function if exists public.t2_m29_manba_v1(bigint, bigint, bigint);

create or replace function public.t2_sklad_mjsh_holat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read')
          or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'mjsh', (select jsonb_build_object('id', m.id, 'foydalanuvchi_id', m.foydalanuvchi_id, 'ism', u.ism, 'boshlandi', m.boshlandi,
               'men', m.foydalanuvchi_id = p_actor_id)
               from public.t2_sklad_mjsh m left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
              where m.obyekt_id = p_obyekt_id and m.holat = 'faol'),
    'kutilmoqda', (select jsonb_build_object('id', m.id, 'foydalanuvchi_id', m.foydalanuvchi_id, 'ism', u.ism, 'tayinlandi', m.tayinlandi,
               'men', m.foydalanuvchi_id = p_actor_id,
               'akt_id', (select a.id from public.t2_sklad_mjsh_akt a where a.qabul_mjsh_id = m.id and a.holat = 'kutilmoqda'))
               from public.t2_sklad_mjsh m left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
              where m.obyekt_id = p_obyekt_id and m.holat = 'kutilmoqda'),
    'aktlar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
               select jsonb_build_object('id', a.id, 'holat', a.holat, 'yaratildi', a.yaratildi, 'qabul_vaqt', a.qabul_vaqt,
                 'qabul_ism', u.ism, 'material_soni', jsonb_array_length(a.qoldiq), 'farq_soni', a.farq_soni, 'farqlar', a.farqlar,
                 'qoldiq', case when a.holat = 'kutilmoqda' then a.qoldiq end) x
                 from public.t2_sklad_mjsh_akt a join public.t2_sklad_mjsh m on m.id = a.qabul_mjsh_id
                 left join public.t2_foydalanuvchi u on u.id = m.foydalanuvchi_id
                where a.obyekt_id = p_obyekt_id order by a.id desc limit 20) z), '[]'::jsonb),
    'spisaniyalar', coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
               select jsonb_build_object('id', t.id, 'davr', t.davr, 'holat', t.holat, 'tuzildi', t.tuzildi,
                 'material_soni', jsonb_array_length(t.qatorlar), 'norma_ortiq', t.norma_ortiq, 'pto_sabablar', t.pto_sabablar,
                 'm29_hujjat_id', t.m29_hujjat_id, 'rad_bosqich', t.rad_bosqich, 'rad_sabab', t.rad_sabab,
                 'tuzdi', t.tuzdi, 'men_tuzdim', t.tuzdi = p_actor_id,
                 'qatorlar', case when t.holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda') then t.qatorlar end) x
                 from public.t2_m29_tasdiq t where t.obyekt_id = p_obyekt_id order by t.id desc limit 24) z), '[]'::jsonb),
    'tasdiqlanmagan_kirim', (select count(*) from public.t2_sklad_harakat h
               where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
                 and not exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id)),
    'kirimlar', coalesce((select jsonb_agg(jsonb_build_object('sklad_harakat_id', z.id, 'sana', z.sana, 'nomi', z.nomi, 'birligi', z.birligi,
               'miqdor', z.obyomi, 'manba', z.manba) order by z.sana desc, z.id desc) from (
               select h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.manba from public.t2_sklad_harakat h
                where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
                  and not exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id)
                order by h.sana desc, h.id desc limit 100) z), '[]'::jsonb),
    'qoldiq', coalesce((select jsonb_agg(jsonb_build_object('nomi', q.nomi, 'birligi', q.birligi, 'qoldiq', q.qoldiq) order by q.nomi)
               from public.t2_sklad_qoldiq q where q.obyekt_id = p_obyekt_id and q.qoldiq <> 0), '[]'::jsonb))
    into v;
  return v;
end $function$;
revoke all on function public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_sklad_mjsh_holat_v1(bigint, bigint, bigint) to service_role;
-- Yetkazuvchiga qaytarish (20270303132000) qo'llangan bo'lsa uning sharti saqlanadi: minus yozuv «tasdiqlanmagan kirim» emas.
do $yama$ declare d text; begin
  if to_regclass('public.t2_yetkazuvchi_qaytarish') is null then return; end if;
  d := pg_get_functiondef('public.t2_sklad_mjsh_holat_v1(bigint,bigint,bigint)'::regprocedure);
  if position('h.obyomi > 0' in d) = 0 then
    execute replace(d, $q$and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'$q$, $q$and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0$q$);
  end if;
end $yama$;
commit;
