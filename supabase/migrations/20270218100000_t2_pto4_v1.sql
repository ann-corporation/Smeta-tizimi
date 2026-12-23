-- 20270218100000_t2_pto4_v1 — PTO agentlari topgan tizim kamchiliklari (4-to'plam). Mavjud ma'lumot O'ZGARMAYDI.
--  1) t2_obyekt_f2_bolim_paket_v1 — bo'lim F-2 jami YAGONA yadrodan (har akt o'z podvali bilan): _t2_summa_paket_v1 ga aktning
--     SHU bo'limdagi qatorlari beriladi (saqlanmagan qoralama uchun mavjud kirish, 20270203000300), natijalar _t2_summa_paket_jam_v1 bilan
--     qo'shiladi. Yangi formula YO'Q. Faqat o'qish.
--  2) «Smetadan oshgan» (fakt paketi): manfiy (minus) smeta qatori endi musbat oshish bo'lib sanalmaydi. Faqat shu ko'rsatkich;
--     summalar o'zgarmaydi. Ta'sirlangan obyektlarning hosila keshi eskirgan deb belgilanadi.
-- Migratsiyani EGASI qo'llaydi (20270203000300 kerak). Rollback: *.rollback.sql, qabul: *.acceptance.sql, test: supabase/tests/pto4-pglite.mjs.
begin;

do $mig$
declare
  v text;
  v_eski constant text := 'coalesce(h.f2_hajm, 0) > coalesce(h.smeta_hajm, 0) and h.smeta_narx is not null';
  v_yangi constant text := 'coalesce(h.f2_hajm, 0) > coalesce(h.smeta_hajm, 0) and coalesce(h.smeta_hajm, 0) >= 0 and h.smeta_narx is not null';
  v_ids bigint[];
begin
  if to_regprocedure('public._t2_summa_paket_v1(bigint[],text,bigint[],date,date,jsonb)') is null then
    raise exception 'pto4: avval 20270203000300 (qoralama preview yadrosi) qo''llanishi kerak';
  end if;
  v := pg_get_functiondef('public._t2_summa_agg_v1(bigint[],text,bigint[],date,date,text,text,jsonb)'::regprocedure);
  if position(v_yangi in v) = 0 then
    if position(v_eski in v) = 0 then raise exception 'pto4: _t2_summa_agg_v1 ta''rifi kutilganidan farq qiladi'; end if;
    execute replace(v, v_eski, v_yangi);
    select coalesce(array_agg(distinct h.obyekt_id), '{}') into v_ids from public.t2_qator_holat h
     where h.smeta_hajm < 0 and coalesce(h.f2_hajm, 0) > h.smeta_hajm;
    if to_regprocedure('public._t2_kesh_belgila_v1(bigint[],text)') is not null and cardinality(v_ids) > 0 then
      perform public._t2_kesh_belgila_v1(v_ids, 'pto4: smetadan oshgan');
    end if;
  end if;
end $mig$;

create or replace function public.t2_obyekt_f2_bolim_paket_v1(p_obyekt_id bigint, p_actor_id bigint, p_bolim_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout = '20s' as $$
declare
  v_k bigint; v_b bigint; v_qatorlar bigint[]; v_paket jsonb; v_out jsonb := '{}'::jsonb;
begin
  select o.kompaniya_id into v_k from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_k is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_k, p_actor_id);
  perform public.t2_require_permission_v2(v_k, p_actor_id, 'f2.read');
  if coalesce(cardinality(p_bolim_ids), 0) not between 1 and 60 then return jsonb_build_object('ok', false, 'code', 'BOLIM_SONI'); end if;
  foreach v_b in array p_bolim_ids loop
    -- versiya: tarix — tasdiqlangan F-2 aktlari (t2_akt_qator) almashtirilgan versiya qatorlariga ham tegishli bo'lishi mumkin;
    -- daraxt faqat bo'lim ostidagi qator id larini yig'adi, smeta summasi bu yerda hisoblanmaydi.
    with recursive z as (
      select q.id from public.t2_qator q where q.id = v_b and q.obyekt_id = p_obyekt_id
      union
      select q.id from public.t2_qator q join z on q.ota_id = z.id where q.obyekt_id = p_obyekt_id
    )
    select array_agg(z.id) into v_qatorlar from z;
    continue when v_qatorlar is null;
    -- Har tasdiqlangan akt ALOHIDA: yadro aktning o'z podvalini (bo'lsa), bo'lmasa obyekt ustamasini qo'llaydi.
    select public._t2_summa_paket_jam_v1(jsonb_agg(p.paket)) into v_paket
      from (select a.id, jsonb_agg(jsonb_build_object(
                     'qator_id', aq.qator_id,
                     'certified_quantity', coalesce(aq.certified_quantity, aq.hajm, 0),
                     'certified_unit_price', coalesce(aq.certified_unit_price, aq.narx),
                     'certified_amount', coalesce(aq.certified_amount, aq.summa),
                     'raw_snapshot', aq.raw_snapshot) order by aq.id) as qatorlar
              from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id
             where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and aq.qator_id = any(v_qatorlar)
             group by a.id) r
     cross join lateral public._t2_summa_paket_v1(array[p_obyekt_id], 'aktlar', array[r.id], null::date, null::date, r.qatorlar) p;
    if v_paket is not null then
      v_out := v_out || jsonb_build_object(v_b::text, (v_paket - 'obyekt_soni') || jsonb_build_object('olchov', 'f2'));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'bolimlar', v_out);
end $$;
revoke all on function public.t2_obyekt_f2_bolim_paket_v1(bigint, bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.t2_obyekt_f2_bolim_paket_v1(bigint, bigint, bigint[]) to service_role;
comment on function public.t2_obyekt_f2_bolim_paket_v1(bigint, bigint, bigint[]) is 'Bo''limlarning tasdiqlangan F2 summa paketlari (yagona yadro, har akt o''z podvali). Faqat o''qish. versiya: tarix — tasdiqlangan F2 qatorlari almashtirilgan smeta versiyasida ham bo''lishi mumkin; t2_qator faqat daraxt id lari uchun o''qiladi.';

commit;
