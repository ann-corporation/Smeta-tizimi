-- 20270208000200 - Q2: t2_zakazchik_bugun_v1 NULL qoidasi (egasi: NULL = noma'lum, 0 emas). QO'LLANMAYDI (egasi tasdiqlaydi).
-- Muammo (Quruvchi xaritasi S7): to'lov yozuvi yo'q bo'lganda 'tolangan'.summa = coalesce(sum, 0) -> 0 qaytardi. Endi NULL
-- (t2_sub_tolov_holati_v1 bilan bir xil). Qarz o'zgarmaydi: ruxsat bo'lsa qarz = F3 - coalesce(to'langan, 0) - avval ham aynan shu natija edi.
-- Boshqa hech narsa o'zgarmadi (matn 20261214000000 dagi aynan nusxa + 2 o'zgarish). Yangi jadval/indeks yo'q, DB 0 MB.
begin;
set local lock_timeout = '3s';

create or replace function public.t2_zakazchik_bugun_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob jsonb; v_kut jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  -- qarz = F3 (QQS bilan) - to'langan; F3 yoki to'lov RUXSATI yo'q bo'lsa NULL. To'lov yozuvi yo'q: tolangan.summa NULL (noma'lum, 0 emas), qarz = F3 (20270208000200)
  select coalesce(jsonb_agg(x2 order by x2->>'qarshi_nom', x2->>'obyekt_nom'), '[]'::jsonb) into v_ob from (
   select x || jsonb_build_object('qarz', case when jsonb_typeof(x->'f3') = 'object' and jsonb_typeof(x->'tolangan') = 'object' and (x->'f3'->>'summa') is not null
                                              then (x->'f3'->>'summa')::numeric - coalesce((x->'tolangan'->>'summa')::numeric, 0) end) x2 from (
    select jsonb_build_object(
      'aloqa_id', a.id, 'qarshi_kompaniya_id', c.id, 'qarshi_nom', c.nom, 'obyekt_id', o.id, 'obyekt_nom', o.nom,
      'shartnoma_id', sh.id, 'shartnoma_raqam', sh.raqam,
      'shartnoma_summa', case when sh.id is not null and public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'shartnoma_xulosa', 'korish', o.id)
        then coalesce((select d.jami_nds_bilan from public.t2_shartnoma_ds d where d.shartnoma_id = sh.id and d.holat = 'faol' order by d.sana desc, d.id desc limit 1), sh.jami_nds_bilan) end,
      -- Smeta / fakt / F2: YAGONA hisob yadrosi _t2_summa_paket_v1 (pudratchi ekranidagi raqam bilan aynan bir xil), grant bo'yicha qirqilgan.
      'smeta', public._t2_zakazchik_paket_v1(p_kompaniya_id, c.id, o.id, 'shartnoma_xulosa', 'smeta'),
      'fakt', public._t2_zakazchik_paket_v1(p_kompaniya_id, c.id, o.id, 'fakt', 'fakt'),
      'f2', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'f2', 'korish', o.id) then (
          select jsonb_build_object('soni', count(*), 'oxirgi_oy', max(t.oy))
            from public.t2_akt t where t.obyekt_id = o.id and t.kompaniya_id = c.id and t.tur = 'f2' and t.holat = 'tasdiqlangan')
          || coalesce(public._t2_zakazchik_paket_v1(p_kompaniya_id, c.id, o.id, 'f2', 'f2'), '{}'::jsonb) end,
      'f3', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'tolov_holati', 'korish', o.id) then (
          select jsonb_build_object('soni', count(*), 'summa', sum(f.sotuv_summa), 'oxirgi_sana', max(f.sotuv_sana))
            from public.t2_forma3 f where f.kompaniya_id = c.id and f.manba = 'sotuv' and f.holat <> 'bekor'
             and (f.obyekt_id = o.id or (sh.id is not null and f.shartnoma_id = sh.id))) end,
      'tolangan', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'tolov_holati', 'korish', o.id) then (
          select jsonb_build_object('soni', count(*), 'summa', sum(case when t3.tur = 'qaytarim' then -t3.summa else t3.summa end), 'oxirgi_sana', max(t3.sana))
            from public.t2_tolov t3 where t3.kompaniya_id = c.id and t3.holat <> 'bekor'
             and (t3.obyekt_id = o.id or (sh.id is not null and t3.shartnoma_id = sh.id))) end,
      'xabar_kutilmoqda', (select coalesce(sum(x2.summa), 0) from public.t2_tomon_tolov x2 where x2.tolovchi_kompaniya_id = p_kompaniya_id and x2.obyekt_id = o.id and x2.holat = 'xabar'),
      'kutayotgan_taqdim', (select count(*) from public.t2_tomon_taqdim q3 where q3.obyekt_id = o.id and q3.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q3.holat in ('yuborilgan','ko_rilmoqda')),
      'ochiq_murojaat', (select count(*) from public.t2_tomon_murojaat m where m.obyekt_id = o.id and m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat in ('ochiq','bajarildi'))
    ) x
      from public.t2_tomon_aloqa a
      join public.t2_kompaniya c on c.id = public._t2_tomon_qarshi(a, p_kompaniya_id)
      join public.t2_obyekt o on o.kompaniya_id = c.id and o.holat = 'faol'
      left join lateral (select s.id, s.raqam, s.jami_nds_bilan from public.t2_shartnoma s join public.t2_shartnoma_bog b on b.shartnoma_id = s.id and b.holat = 'faol'
                          where b.obyekt_id = o.id and s.holat = 'faol' order by s.asosiy desc nulls last, s.id limit 1) sh on true
     where a.holat = 'faol' and (a.taklif_kompaniya_id = p_kompaniya_id or a.qabul_kompaniya_id = p_kompaniya_id)
       and public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'obyekt_holat', 'korish', o.id)
   ) s0
  ) s;

  select jsonb_build_object(
    'taqdim', coalesce((select jsonb_object_agg(r, n) from (select q.resurs r, count(*) n from public.t2_tomon_taqdim q
                         where q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat in ('yuborilgan','ko_rilmoqda') group by q.resurs) z), '{}'::jsonb),
    'murojaat_menga_ochiq', (select count(*) from public.t2_tomon_murojaat m where m.ijrochi_kompaniya_id = p_kompaniya_id and m.holat = 'ochiq'),
    'murojaat_tekshiruv', (select count(*) from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat = 'bajarildi'),
    'murojaat_kechikkan', (select count(*) from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat = 'ochiq' and m.muddat < current_date),
    'tolov_xabar_kutilmoqda', (select count(*) from public.t2_tomon_tolov x where x.tolovchi_kompaniya_id = p_kompaniya_id and x.holat = 'xabar')
  ) into v_kut;
  return jsonb_build_object('ok', true, 'obyektlar', v_ob, 'kutayotgan', v_kut, 'sana', current_date);
end $$;


revoke all on function public.t2_zakazchik_bugun_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_zakazchik_bugun_v1(bigint, bigint) to service_role;

commit;
