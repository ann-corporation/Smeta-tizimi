-- F3-DASTLABKI-20261208: Forma 3 uchun ikki jami (egasi 2026-12-08: tasdiqlangandan OLDIN dastlabki F-3 ko'rinishi kerak).
--   rasmiy    = faqat TASDIQLANGAN F-2 (t2_forma3.bajarilgan_f2_summa shu; 20270212000300 bilan bir xil yagona yo'l)
--   dastlabki = tasdiqlangan + QORALAMA F-2 (hech qachon saqlanmaydi, hech qayerga yozilmaydi)
-- Ikkala jami ham BIR XIL yadrodan (_t2_summa_paket_v1 / _t2_summa_paket_jam_v1): bu yerda yangi pul arifmetikasi, ayirma yoki yaxlitlash YO'Q.
-- (Farq kerak bo'lsa UI ikki qiymatni yonma-yon ko'rsatadi.) Faqat o'qiydi. Orqaga qaytarish: .rollback.sql.
begin;

create or replace function public.t2_forma3_dastlabki_v1(p_forma3_id bigint, p_actor_id bigint)
returns jsonb
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  f public.t2_forma3%rowtype;
  h jsonb;
  v_tasdiq bigint[];
  v_qoralama bigint[];
  v_hammasi bigint[];
  v_obyektlar bigint[];
  v_core jsonb;
  v_toliq boolean := true;
  v_royxat jsonb;
begin
  select * into f from public.t2_forma3 where id = p_forma3_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'FORMA3_TOPILMADI'); end if;
  if public.t2_actor_kompaniya_azo_tekshir(f.kompaniya_id, p_actor_id) not in ('boss','superadmin','rahbar','bugalter') then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_DENIED');
  end if;
  perform public.t2_require_permission_v2(f.kompaniya_id, p_actor_id, 'f2.read');

  -- rasmiy: 20270212000300 yordamchisi (faqat tasdiqlangan)
  h := public._t2_forma3_f2_tasdiq_hisob_v1(f.id, f.kompaniya_id);
  if (h->>'yaroqsiz_soni')::int > 0 then return jsonb_build_object('ok', false, 'code', 'FORMA3_AKT_INVALID'); end if;
  select coalesce(array_agg(x::bigint order by x::bigint), '{}') into v_tasdiq from jsonb_array_elements_text(h->'akt_ids') x;

  -- qoralama (bekor/almashtirilgan emas) bog'langan F-2 lar
  select coalesce(array_agg(a.id order by a.id), '{}') into v_qoralama
    from public.t2_forma3_akt b
    join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = f.kompaniya_id
   where b.forma3_id = f.id and a.tur = 'f2' and a.holat = 'qoralama'
     and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded');
  v_hammasi := v_tasdiq || v_qoralama;

  if cardinality(v_qoralama) = 0 then
    v_core := h->'yadro';
    v_toliq := (h->>'toliq')::boolean;
  elsif cardinality(v_hammasi) > 0 then
    select array_agg(distinct a.obyekt_id) into v_obyektlar from public.t2_akt a where a.id = any(v_hammasi);
    select public._t2_summa_paket_jam_v1(jsonb_agg(s.paket)) into v_core
      from public._t2_summa_paket_v1(v_obyektlar, 'aktlar', v_hammasi) s
    having count(*) = cardinality(v_obyektlar) and bool_and(s.paket->>'ustamasiz' is not null);
    v_toliq := v_core is not null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('akt_id', a.id, 'raqam', a.raqam, 'obyekt_id', a.obyekt_id, 'oy', a.oy, 'holat', a.holat) order by a.obyekt_id, a.id), '[]'::jsonb)
    into v_royxat from public.t2_akt a where a.id = any(v_hammasi);

  return jsonb_build_object(
    'ok', true, 'forma3_id', f.id, 'holat', f.holat, 'saqlangan_ustamasiz', f.bajarilgan_f2_summa, 'saqlanmaydi', true,
    'rasmiy', jsonb_build_object('akt_ids', to_jsonb(v_tasdiq), 'soni', cardinality(v_tasdiq),
      'toliq', (h->>'toliq')::boolean, 'yadro', h->'yadro',
      'ustamasiz', case when (h->>'toliq')::boolean then h->'ustamasiz' end),
    'dastlabki', jsonb_build_object('akt_ids', to_jsonb(v_hammasi), 'qoralama_akt_ids', to_jsonb(v_qoralama),
      'soni', cardinality(v_hammasi), 'qoralama_soni', cardinality(v_qoralama),
      'toliq', v_toliq, 'yadro', v_core,
      'ustamasiz', case when v_toliq then coalesce(v_core->'ustamasiz', to_jsonb(0)) end),
    'aktlar', v_royxat);
end $fn$;

comment on function public.t2_forma3_dastlabki_v1(bigint, bigint) is
  $c$F-3: rasmiy (tasdiqlangan F-2) va dastlabki (tasdiqlangan + qoralama F-2) jamilar, faqat o'qiydi, yadro orqali. versiya: tarix — F-2 aktlar (tarixiy hujjat) yadro orqali o'qiladi.$c$;

revoke all on function public.t2_forma3_dastlabki_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_forma3_dastlabki_v1(bigint, bigint) to service_role;

commit;
