-- 20270302130000 - LABORATORIYA: beton quyilgan fakt -> «namuna olindimi?» taklifi (o'qish funksiyasi, hech narsa yozmaydi).
-- Ko'rinish: faqat t2_lab_obyektlar_v1 bilan AYNAN bir xil shart (faol aloqada laboratoriya roli, lab_protokol granti va ruxsati).
-- Qaytadi: obyekt, sana, ish nomi. HAJM, PUL va boshqa smeta ma'lumoti YO'Q. Shu obyekt+sana bo'yicha namuna yozilgan bo'lsa chiqmaydi.
-- versiya: tarix — fakt yozilgan smeta qatori id bo'yicha o'qiladi (eski versiya qatorida ham bo'lishi mumkin).
begin;

create or replace function public.t2_lab_beton_fakt_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'natija', coalesce((
    with ob as (
      select distinct on (o.id) g.aloqa_id, o.id as obyekt_id, o.nom as obyekt_nom
        from public.t2_tomon_grant g
        join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
        join public.t2_obyekt o on o.kompaniya_id = g.beruvchi_kompaniya_id and o.holat = 'faol'
       where g.oluvchi_kompaniya_id = p_kompaniya_id and g.resurs = 'lab_protokol' and g.holat = 'faol'
         and lower(btrim(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end)) = 'laboratoriya'
         and public.t2_tomon_ruxsat_bor(p_kompaniya_id, g.beruvchi_kompaniya_id, 'lab_protokol', 'taqdim', o.id)
       order by o.id, g.aloqa_id limit 100),
    f as (
      -- versiya: tarix (fakt qatori id bo'yicha; t2_qator faqat ish nomi va birligi uchun)
      select ob.aloqa_id, ob.obyekt_id, ob.obyekt_nom, (k.sana)::date as sana, q.nom
        from ob
        join public.t2_akt k on k.obyekt_id = ob.obyekt_id and k.tur = 'fakt' and k.holat is distinct from 'bekor' and (k.sana)::date between current_date - 14 and current_date + 1
        join public.t2_akt_qator aq on aq.akt_id = k.id
        join public.t2_qator q on q.id = aq.qator_id and q.tur = 'bl'
       where q.nom ~* '(бетон|beton)' and q.nom !~* '(разборк|демонтаж|сборн|разруш|сверлен|пробивк|buzish|yig''ma)'
         and lower(replace(replace(coalesce(q.birlik, ''), ' ', ''), '³', '3')) ~ '^[0-9]*(м3|m3)$'
       group by ob.aloqa_id, ob.obyekt_id, ob.obyekt_nom, (k.sana)::date, q.nom
      having sum(aq.hajm) > 0)
    select jsonb_agg(jsonb_build_object('aloqa_id', z.aloqa_id, 'obyekt_id', z.obyekt_id, 'obyekt_nom', z.obyekt_nom, 'sana', z.sana, 'ish_nomi', left(z.nom, 300)) order by z.sana desc, z.obyekt_id, z.nom)
      from (select * from f
             where not exists (select 1 from public.t2_lab_namuna n where n.kompaniya_id = p_kompaniya_id and n.obyekt_id = f.obyekt_id and n.quyish_sana = f.sana and n.holat = 'faol')
             order by f.sana desc, f.obyekt_id, f.nom limit 20) z), '[]'::jsonb));
end $$;

revoke all on function public.t2_lab_beton_fakt_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_lab_beton_fakt_v1(bigint, bigint) to service_role;

comment on function public.t2_lab_beton_fakt_v1(bigint, bigint) is 'Laboratoriya: namunasi yozilmagan beton faktlari (hajmsiz, pulsiz). versiya: tarix.';

commit;
