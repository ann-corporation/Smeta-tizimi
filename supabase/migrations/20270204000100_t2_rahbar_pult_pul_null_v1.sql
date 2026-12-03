-- 20270204000100 t2_rahbar_pult_pul_null_v1 — NULL-AUDIT-2 (PUL_NULL_AUDIT_2026-12, rahbar_pult pul_tasiri).
-- Sabab: t2_rahbar_pult_v1 "xavfli obyektlar" reytingida greatest(coalesce(qarz,0),0) noma'lum qarzni 0 qilib yashirardi.
-- Endi qarz (yoki f2_faktdan_oshgan summa_tasir) noma'lum bo'lsa pul_tasiri = null, 'pul_tasiri_nomalum' = true,
-- tartibda noma'lumlar oxirida (nulls last), javobda 'xavfli_pul_nomalum' (top-5 dagi noma'lumlar soni).
-- Hammasi ma'lum bo'lsa natija ESKISI bilan bir xil (test: supabase/tests/rahbar-pult-null-pglite.mjs).
-- Asos: ENG SO'NGGI ta'rif — 20261214400000_t2_direktor_pult_kesh_v1.sql §6 (boshqa migratsiya tegmagan).
create or replace function public.t2_rahbar_pult_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_dan date; v_gacha date; v_p jsonb; v_hujjat jsonb; v_kech jsonb; v_xavfli jsonb; v_kesh jsonb; v_xavfli_nomalum int;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  v_dan := date_trunc('month', v_bugun)::date;
  v_gacha := (v_dan + interval '1 month')::date - 1;

  v_p := public.t2_rahbar_panel_v1(p_kompaniya_id, p_actor_id, v_dan, v_gacha, null);
  if coalesce((v_p->>'ok')::boolean, false) is not true then return v_p; end if;

  -- F2 / F3 holati: hujjat sanoqlari (yengil).
  select jsonb_build_object(
           'f2_tasdiqlangan', count(*) filter (where a.holat = 'tasdiqlangan'),
           'f2_qoralama', count(*) filter (where a.holat = 'qoralama'),
           'f2_tekshiruvda', count(*) filter (where a.holat = 'qoralama' and a.lifecycle_status in ('submitted', 'checked')),
           'f3_chiqarilmagan', count(*) filter (where a.holat = 'tasdiqlangan' and a.forma3_id is null))
    into v_hujjat
    from public.t2_akt a where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2';
  v_hujjat := v_hujjat || jsonb_build_object(
    'f3_soni', (select count(*) from public.t2_forma3 f where f.kompaniya_id = p_kompaniya_id and f.holat <> 'bekor'),
    'f3_chiqarilmagan_summa', (select (d->>'summa_tasir')::numeric from jsonb_array_elements(v_p->'diqqat') d where d->>'kod' = 'f3_chiqarilmagan' and d->>'obyekt_id' is null limit 1));

  -- Kechikkan predpisaniya (bizga yo'llangan, ochiq, muddati o'tgan) va topshiriqlar.
  v_kech := jsonb_build_object(
    'predpisaniya', jsonb_build_object(
      'ochiq', (select count(*) from public.t2_tomon_murojaat m where m.ijrochi_kompaniya_id = p_kompaniya_id and m.turi = 'predpisaniya' and m.holat = 'ochiq'),
      'kechikkan', (select count(*) from public.t2_tomon_murojaat m where m.ijrochi_kompaniya_id = p_kompaniya_id and m.turi = 'predpisaniya' and m.holat = 'ochiq' and m.muddat < v_bugun)),
    'topshiriq', jsonb_build_object(
      'ochiq', (select count(*) from public.t2_topshiriq t where t.kompaniya_id = p_kompaniya_id and t.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi')),
      'kechikkan', (select count(*) from public.t2_topshiriq t where t.kompaniya_id = p_kompaniya_id and t.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi') and t.muddat < v_bugun)));

  -- Xavfli obyektlar: kritik signal va diqqat sabablari bo'yicha top-5.
  -- pul_tasiri: qarz noma'lum (null) yoki f2_faktdan_oshgan summasi noma'lum bo'lsa — NOMA'LUM (null), 0 emas.
  -- Tartib: ma'lum pul kamayish bo'yicha, noma'lumlar oxirida (nulls last); hammasi ma'lum bo'lsa eski tartib bilan bir xil.
  select coalesce(jsonb_agg(z.j order by z.pul desc nulls last, z.ball desc, z.nom), '[]'::jsonb),
         count(*) filter (where z.pul is null)
    into v_xavfli, v_xavfli_nomalum
    from (
      select o->>'nom' as nom, (case when dq.pul_nomalum = 0 and (o->>'qarz') is not null then dq.pul + greatest((o->>'qarz')::numeric, 0) end) as pul,
             (coalesce((o->'signal'->>'kritik')::int, 0) * 100 + coalesce(dq.n, 0) * 10 + least(coalesce((o->'signal'->>'soni')::int, 0), 9)) as ball,
             jsonb_build_object('obyekt_id', (o->>'obyekt_id')::bigint, 'nom', o->>'nom', 'kritik', coalesce((o->'signal'->>'kritik')::int, 0),
               'signal_soni', coalesce((o->'signal'->>'soni')::int, 0), 'sabablar', coalesce(dq.kodlar, '[]'::jsonb),
               'qarz', o->'qarz', 'f2_qqs_bilan', o->'f2'->'qqs_bilan',
               'pul_tasiri', case when dq.pul_nomalum = 0 and (o->>'qarz') is not null then dq.pul + greatest((o->>'qarz')::numeric, 0) end,
               'pul_tasiri_nomalum', not (dq.pul_nomalum = 0 and (o->>'qarz') is not null)) as j
        from jsonb_array_elements(v_p->'obyektlar') o
        left join lateral (select jsonb_agg(d->>'kod') as kodlar, count(*) as n,
                                  coalesce(sum((d->>'summa_tasir')::numeric) filter (where d->>'kod' = 'f2_faktdan_oshgan'), 0) as pul,
                                  count(*) filter (where d->>'kod' = 'f2_faktdan_oshgan' and (d->>'summa_tasir') is null) as pul_nomalum
                             from jsonb_array_elements(v_p->'diqqat') d where d->>'obyekt_id' = o->>'obyekt_id') dq on true
       where coalesce((o->'signal'->>'kritik')::int, 0) > 0 or coalesce(dq.n, 0) > 0
       order by 2 desc nulls last, 3 desc, 1 limit 5) z;

  -- Kesh holati (shaffoflik): nechta obyekt tayyor hisobdan o'qildi.
  select jsonb_build_object('obyekt_soni', count(*),
           'toza_soni', count(*) filter (where k.obyekt_id is not null and i.obyekt_id is null),
           'eng_eski', min(k.hisoblandi))
    into v_kesh
    from public.t2_obyekt o
    left join public.t2_obyekt_kesh k on k.obyekt_id = o.id
    left join public.t2_obyekt_kesh_iflos i on i.obyekt_id = o.id
   where o.kompaniya_id = p_kompaniya_id;

  return jsonb_build_object(
    'ok', true, 'generated_at', now(), 'versiya', 1,
    'oy', jsonb_build_object('oy', to_char(v_dan, 'YYYY-MM'), 'dan', v_dan, 'gacha', v_gacha),
    'portfel', jsonb_build_object(
      'obyekt_soni', v_p->'qamrov'->'obyekt_soni',
      'shartnoma_qqs_bilan', v_p->'kartalar'->'portfel'->'shartnoma_qqs_bilan',
      'shartnoma_soni', v_p->'kartalar'->'portfel'->'shartnoma_soni',
      'smeta', v_p->'kartalar'->'portfel'->'smeta',
      'f2_jami', v_p->'kartalar'->'bajarildi'->'jami',
      'foiz_shartnoma', v_p->'kartalar'->'bajarildi'->'foiz_shartnoma'),
    'bajarildi_oy', jsonb_build_object('paket', v_p->'kartalar'->'bajarildi'->'davr', 'akt_soni', v_p->'kartalar'->'bajarildi'->'akt_soni'),
    'hujjat', v_hujjat,
    'qarz', jsonb_build_object('debitor', v_p->'kartalar'->'debitor', 'tolandi', v_p->'kartalar'->'tolandi'),
    'kechikkan', v_kech,
    'xavfli', v_xavfli,
    'xavfli_pul_nomalum', v_xavfli_nomalum,
    'kesh', v_kesh);
end $fn$;
revoke all on function public.t2_rahbar_pult_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_rahbar_pult_v1(bigint, bigint) to service_role;
