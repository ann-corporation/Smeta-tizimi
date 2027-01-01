-- 20270303210970 — PRORAB VA PTO GA TO'LOV, QARZ VA OYLIK YOPILADI v1 (egasi 2026-12-31: qarz hisoboti, maosh va audit jurnali yopilsin; smeta va F-2 ochiq qoladi).
-- NEGA: qarz hisoboti, oylik va audit yo'llari darvozada yopiq edi, lekin o'sha raqamlar yon yo'llardan chiqardi:
--   shartnoma svodi va 1C solishtiruvi (f2.read) har shartnomaning to'lovlarini, ulardan qarz ham hisoblanadi; subpudrat, yetkazuvchi va buyurtmachi
--   ekranlari narx.read yoki faqat a'zolik bilan to'langan summani; oy jadvali (hr.read, hr.tabel.write) hamma xodimning bonus va jarima summasini berardi.
-- QOIDA: to'lov va qarz - financial.read yoki accounting.read (_t2_tolov_korinadi_v1); bonus va jarima summasi - payroll.read yoki hr.write, o'zi yozgan qoralamasi o'ziga ko'rinadi.
--   Yopiq bo'lsa NULL yoki bo'sh ro'yxat va belgi (tolov_yopiq, summa_yashirin, ruxsat=false) qaytadi: 0 deb ko'rsatilmaydi. Shartnoma summasi, F-2, F-3, smeta narxi avvalgidek.
-- KIMGA TA'SIR: pto, prorab, smetachi, bosh_muhandis, kuzatuvchi, pudratchi (to'lov); pto, prorab, brigadir (bonus summasi). Rahbariyat, buxgalter, buyurtmachi, kadr avvalgidek.
--   Yetkazuvchi kompaniya sotuv xodimi (supply.offer, supply.fulfil) o'z buyurtmasining to'lov holatini avvalgidek ko'radi.
-- YAMALGAN (jonli ta'rifdan, langar aynan 1 marta; #1351, #1359, #1360 dagi tanada ham ishlaydi): t2_hr_oy_v1, t2_shartnoma_svod_v1, t2_sverka_moslash_v1, t2_sub_tolov_holati_v1, t2_sub_qamrov_hisob_kitob_v1, t2_yet_tolov_holati_v1, t2_zakazchik_bugun_v1, t2_tomon_grafik_v1, t2_zakazchik_sverka_v1.
-- Jadval/satr va hisob formulasi o'zgarmaydi. Prodga QO'LLANMAGAN. versiya: t2_qator o'qilmaydi.
begin;
set local lock_timeout = '3s';

create or replace function public._t2_tolov_korinadi_v1(p_actor_id bigint, p_kompaniya_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'accounting.read'), false) $$;
revoke all on function public._t2_tolov_korinadi_v1(bigint,bigint) from public, anon, authenticated;
grant execute on function public._t2_tolov_korinadi_v1(bigint,bigint) to service_role;

do $do$
declare r record; v_oid oid; d text; v_n integer;
begin
  for r in select * from (values
    (1, 't2_hr_oy_v1', 3, $y$declare v_oy date; v_oxir date; v_soat numeric; v_res jsonb;$y$,
      $y$declare v_oy date; v_oxir date; v_soat numeric; v_res jsonb;
  v_oylik boolean := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.write');$y$),
    (2, 't2_hr_oy_v1', 3, $y$'summa', z.summa, 'foiz', z.foiz,$y$,
      $y$'summa', case when v_oylik or z.yaratgan = p_actor_id then z.summa end, 'foiz', case when v_oylik or z.yaratgan = p_actor_id then z.foiz end,
                'summa_yashirin', not coalesce(v_oylik or z.yaratgan = p_actor_id, false),$y$),
    (3, 't2_shartnoma_svod_v1', 2, $y$declare v_res jsonb;$y$,
      $y$declare v_res jsonb; v_tolov boolean := public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id);$y$),
    (4, 't2_shartnoma_svod_v1', 2, $y$'tolovlar', (select$y$,
      $y$'tolov_yopiq', not v_tolov, 'tolovlar', (select$y$),
    (5, 't2_shartnoma_svod_v1', 2, $y$from public.t2_tolov t where t.shartnoma_id = s.id and t.holat <> 'bekor')$y$,
      $y$from public.t2_tolov t where v_tolov and t.shartnoma_id = s.id and t.holat <> 'bekor')$y$),
    (6, 't2_sverka_moslash_v1', 2, $y$declare v_res jsonb;$y$,
      $y$declare v_res jsonb; v_tolov boolean := public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id);$y$),
    (7, 't2_sverka_moslash_v1', 2, $y$'tolovlar', (select$y$,
      $y$'tolov_yopiq', not v_tolov, 'tolovlar', (select$y$),
    (8, 't2_sverka_moslash_v1', 2, $y$from public.t2_tolov t where t.shartnoma_id = s.id and t.holat <> 'bekor')$y$,
      $y$from public.t2_tolov t where v_tolov and t.shartnoma_id = s.id and t.holat <> 'bekor')$y$),
    (9, 't2_sub_tolov_holati_v1', 2, $y$  v := public._t2_sub_tolov_asos(p_actor_id, p_kompaniya_id);$y$,
      $y$  v := public._t2_sub_tolov_asos(p_actor_id, p_kompaniya_id);
  if not public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then
    v := v || jsonb_build_object('aktlar', coalesce((select jsonb_agg(e || '{"ruxsat": false, "shartnoma_id": null, "shartnoma_qabul_qqs_siz": null, "tolangan": null}'::jsonb order by n)
      from jsonb_array_elements(v->'aktlar') with ordinality q(e, n)), '[]'::jsonb));
  end if;$y$),
    (10, 't2_sub_qamrov_hisob_kitob_v1', 3, $y$  if not v_bp and not public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'tolov_holati'$y$,
      $y$  if not public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then
    v_sabab := 'LAVOZIM_YOPIQ';
  elsif not v_bp and not public.t2_tomon_ruxsat_bor(m.sub_kompaniya_id, m.kompaniya_id, 'tolov_holati'$y$),
    (11, 't2_yet_tolov_holati_v1', 2, $y$'tolov_holati', 'korish', b.obyekt_id) as ruxsat,$y$,
      $y$'tolov_holati', 'korish', b.obyekt_id)
               and (public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.offer')
                    or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'supply.fulfil')) as ruxsat,$y$),
    (12, 't2_zakazchik_bugun_v1', 2, $y$'tolangan', case when public.t2_tomon_ruxsat_bor($y$,
      $y$'tolangan', case when (select public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id)) and public.t2_tomon_ruxsat_bor($y$),
    (13, 't2_zakazchik_bugun_v1', 2, $y$'xabar_kutilmoqda', (select coalesce(sum(x2.summa), 0) from$y$,
      $y$'xabar_kutilmoqda', (select case when public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then coalesce(sum(x2.summa), 0) end from$y$),
    (14, 't2_tomon_grafik_v1', 4, $y$'tolov_holati', 'korish', p_obyekt_id) then
    v := v || jsonb_build_object('tolov_oylik', '[]'::jsonb);$y$,
      $y$'tolov_holati', 'korish', p_obyekt_id) or not public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id) then
    v := v || jsonb_build_object('tolov_oylik', '[]'::jsonb, 'tolov_yashirin', true);$y$),
    (15, 't2_zakazchik_sverka_v1', 4, $y$where public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'tolov_holati', 'korish', i);$y$,
      $y$where (select public._t2_tolov_korinadi_v1(p_actor_id, p_kompaniya_id)) and public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'tolov_holati', 'korish', i);$y$)
  ) z(tartib, nom, arg, eski, yangi) order by tartib loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    if v_n <> 1 then raise exception 'KUTILMAGAN_TANA: %/% topilmadi (%)', r.nom, r.arg, v_n; end if;
    d := pg_get_functiondef(v_oid);
    if position(r.yangi in d) > 0 then continue; end if; -- allaqachon yamalgan
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $do$;

commit;
