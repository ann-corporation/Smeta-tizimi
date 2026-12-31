-- ROLLBACK 20270303210970: 9 ta funksiya avvalgi ta'rifiga qaytadi, yordamchi o'chadi. Ma'lumot o'zgarmaydi. DIQQAT: prorab va PTO shartnoma to'lovlarini va hamma xodimning bonus summasini yana ko'radi.
begin;
set local lock_timeout = '3s';
do $do$
declare r record; v_oid oid; d text; v_n integer;
begin
  for r in select * from (values
    (1, 't2_zakazchik_sverka_v1', 4, $y$where (select public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id)) and public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'tolov_holati', 'korish', i);$y$,
      $y$where public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'tolov_holati', 'korish', i);$y$),
    (2, 't2_tomon_grafik_v1', 4, $y$'tolov_holati', 'korish', p_obyekt_id) or not public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then
    v := v || jsonb_build_object('tolov_oylik', '[]'::jsonb, 'tolov_yashirin', true);$y$,
      $y$'tolov_holati', 'korish', p_obyekt_id) then
    v := v || jsonb_build_object('tolov_oylik', '[]'::jsonb);$y$),
    (3, 't2_zakazchik_bugun_v1', 2, $y$'xabar_kutilmoqda', (select case when public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then coalesce(sum(x2.summa), 0) end from$y$,
      $y$'xabar_kutilmoqda', (select coalesce(sum(x2.summa), 0) from$y$),
    (4, 't2_zakazchik_bugun_v1', 2, $y$'tolangan', case when (select public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id)) and public.t2_tomon_ruxsat_bor($y$,
      $y$'tolangan', case when public.t2_tomon_ruxsat_bor($y$),
    (5, 't2_yet_tolov_holati_v1', 2, $y$'tolov_holati', 'korish', b.obyekt_id)
               and (public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.offer')
                    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.fulfil')) as ruxsat,$y$,
      $y$'tolov_holati', 'korish', b.obyekt_id) as ruxsat,$y$),
    (6, 't2_sub_qamrov_hisob_kitob_v1', 3, $y$  if not public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then
    v_sabab := 'LAVOZIM_YOPIQ';
  elsif not v_bp and not public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'tolov_holati'$y$,
      $y$  if not v_bp and not public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'tolov_holati'$y$),
    (7, 't2_sub_tolov_holati_v1', 2, $y$  v := public._t2_sub_tolov_asos(p_actor_id, p_kompaniya_id);
  if not public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then
    v := v || jsonb_build_object('aktlar', coalesce((select jsonb_agg(e || '{"ruxsat": false, "shartnoma_id": null, "shartnoma_qabul_qqs_siz": null, "tolangan": null}'::jsonb order by n)
      from jsonb_array_elements(v->'aktlar') with ordinality q(e, n)), '[]'::jsonb));
  end if;$y$,
      $y$  v := public._t2_sub_tolov_asos(p_actor_id, p_kompaniya_id);$y$),
    (8, 't2_sverka_moslash_v1', 2, $y$from public.t2_tolov t where v_tolov and t.shartnoma_id = s.id and t.holat <> 'bekor')$y$,
      $y$from public.t2_tolov t where t.shartnoma_id = s.id and t.holat <> 'bekor')$y$),
    (9, 't2_sverka_moslash_v1', 2, $y$'tolov_yopiq', not v_tolov, 'tolovlar', (select$y$,
      $y$'tolovlar', (select$y$),
    (10, 't2_sverka_moslash_v1', 2, $y$declare v_res jsonb; v_tolov boolean := public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id);$y$,
      $y$declare v_res jsonb;$y$),
    (11, 't2_shartnoma_svod_v1', 2, $y$from public.t2_tolov t where v_tolov and t.shartnoma_id = s.id and t.holat <> 'bekor')$y$,
      $y$from public.t2_tolov t where t.shartnoma_id = s.id and t.holat <> 'bekor')$y$),
    (12, 't2_shartnoma_svod_v1', 2, $y$'tolov_yopiq', not v_tolov, 'tolovlar', (select$y$,
      $y$'tolovlar', (select$y$),
    (13, 't2_shartnoma_svod_v1', 2, $y$declare v_res jsonb; v_tolov boolean := public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id);$y$,
      $y$declare v_res jsonb;$y$),
    (14, 't2_hr_oy_v1', 3, $y$'summa', case when v_oylik or z.yaratgan = p_actor_id then z.summa end, 'foiz', case when v_oylik or z.yaratgan = p_actor_id then z.foiz end,
                'summa_yashirin', not coalesce(v_oylik or z.yaratgan = p_actor_id, false),$y$,
      $y$'summa', z.summa, 'foiz', z.foiz,$y$),
    (15, 't2_hr_oy_v1', 3, $y$declare v_oy date; v_oxir date; v_soat numeric; v_res jsonb;
  v_oylik boolean := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.write');$y$,
      $y$declare v_oy date; v_oxir date; v_soat numeric; v_res jsonb;$y$)
  ) z(tartib, nom, arg, eski, yangi) order by tartib loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    continue when v_n = 0;
    d := pg_get_functiondef(v_oid);
    if position(r.eski in d) = 0 then continue; end if;
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $do$;
drop function if exists public._t2_tolov_korinadi_v1(bigint,bigint);
commit;
