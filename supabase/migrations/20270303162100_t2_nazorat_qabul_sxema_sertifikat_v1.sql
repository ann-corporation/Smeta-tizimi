-- 20270303162100 - texnik nazorat qabul oynasi: ijro sxemasi va material sertifikati. QO'LLANMAGAN: egasi tasdig'i kerak.
-- t2_nazorat_qabul_v1 OXIRGI ta'rifidan (20270302210000) olinadi, har qatorga ikki massiv qo'shiladi: `sxema`, `sertifikat`. Faqat shu nazoratchiga
-- YUBORILGAN AOSR ga tegishlilari ko'rinadi. Sahifalash, ruxsat va havola (grant) mantig'i o'zgarmaydi. Faqat o'qish; narx/summa yo'q.
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regprocedure('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)') is null then
    raise exception '20270303162100: avval 20270302210000 qo''llanishi kerak'; end if;
  if to_regclass('public.t2_aosr_ijro_sxema') is null or to_regclass('public.t2_sklad_kirish_nazorat') is null then
    raise exception '20270303162100: avval 20270212014200 qo''llanishi kerak'; end if;
end $$;

-- Fayl id si faqat t2_tomon_hujjat_ol_v1 (20261214100000) uni HAQIQATAN ochadigan holatda beriladi: taqdim yuborilgan / ko'rilmoqda / qabul va aloqa faol.
-- Rad etilgan, tuzatishga qaytgan yoki aloqasi uzilgan taqdimda havola o'lik bo'lardi.
create or replace function public._t2_nazorat_hujjat_yuborilgan_v1(p_egasi bigint, p_oluvchi bigint, p_document_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_document_id is not null and exists (select 1 from public.t2_tomon_taqdim t join public.t2_tomon_aloqa a on a.id = t.aloqa_id and a.holat = 'faol'
   where t.manba_jadval = 't2_document_registry' and t.manba_id = p_document_id
    and t.taqdim_etuvchi_kompaniya_id = p_egasi and t.qabul_qiluvchi_kompaniya_id = p_oluvchi and t.holat in ('yuborilgan', 'ko_rilmoqda', 'qabul'))
$$;
revoke all on function public._t2_nazorat_hujjat_yuborilgan_v1(bigint,bigint,bigint) from public, anon, authenticated;
grant execute on function public._t2_nazorat_hujjat_yuborilgan_v1(bigint,bigint,bigint) to service_role;

create or replace function public.t2_nazorat_qabul_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint,
  p_limit integer default 200, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_eg bigint; v_lab boolean; v_smeta boolean; v_f2 boolean; v_akt_soni integer; v_q jsonb; v_m jsonb;
begin
  v := public.t2_zakazchik_hajm_v1(p_actor_id, p_kompaniya_id, p_aloqa_id, p_obyekt_id, p_limit, p_offset);
  if (v->>'ok') is distinct from 'true' then return v; end if;
  v_eg := public._t2_zakazchik_egasi_v1(p_kompaniya_id, p_aloqa_id, p_obyekt_id);
  v_lab := public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_eg, 'lab_natija', 'korish', p_obyekt_id);
  v_smeta := coalesce((v->'ruxsat'->>'smeta')::boolean, false);
  v_f2 := coalesce((v->'ruxsat'->>'f2')::boolean, false);
  v_akt_soni := coalesce((v->>'akt_soni')::integer, 0);

  -- Ikki tomon o'rtasidagi remark/predpisaniya (begonaning qoralamasi ko'rinmaydi). Raqam: beruvchi + obyekt + yil bo'yicha tartib.
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'turi', m.turi, 'sarlavha', m.sarlavha, 'muhimlik', m.muhimlik,
      'muddat', m.muddat, 'holat', m.holat, 'joy', m.joy, 'qator_id', m.qator_id, 'meniki', m.beruvchi_kompaniya_id = p_kompaniya_id,
      'raqam', case when m.turi = 'predpisaniya' then (
          select count(*) from public.t2_tomon_murojaat n
           where n.turi = 'predpisaniya' and n.beruvchi_kompaniya_id = m.beruvchi_kompaniya_id and n.obyekt_id = m.obyekt_id and n.id <= m.id
             and date_trunc('year', n.yaratildi at time zone 'Asia/Tashkent') = date_trunc('year', m.yaratildi at time zone 'Asia/Tashkent'))
        || '/' || to_char(m.yaratildi at time zone 'Asia/Tashkent', 'YYYY') end
    ) order by m.id), '[]'::jsonb) into v_m
    from public.t2_tomon_murojaat m
   where m.obyekt_id = p_obyekt_id and m.holat <> 'bekor' and m.turi in ('remark', 'predpisaniya')
     and ((m.beruvchi_kompaniya_id = p_kompaniya_id and m.ijrochi_kompaniya_id = v_eg)
       or (m.beruvchi_kompaniya_id = v_eg and m.ijrochi_kompaniya_id = p_kompaniya_id and m.holat <> 'qoralama'));

  select coalesce(jsonb_agg(s.q || jsonb_build_object(
      -- Aktlar yuborilmagan bo'lsa «oldin qabul qilingan» = 0 (sizga yuborilganlari bo'yicha). Noma'lum — NULL.
      'oldingi_hajm', case when v_f2 and v_akt_soni = 0 then to_jsonb(0) else s.q->'oldingi_hajm' end,
      'qoldiq_hajm', case when v_smeta and v_f2 then
          (s.q->>'smeta_hajm')::numeric
          - case when v_akt_soni = 0 then 0 else (s.q->>'oldingi_hajm')::numeric end
          - case when v_akt_soni = 0 then 0 else (s.q->>'joriy_hajm')::numeric end end,
      'aosr_hujjat', coalesce((select jsonb_agg(jsonb_build_object('taqdim_id', t.id, 'nom', t.nom, 'holat', t.holat) order by t.id)
          from public.t2_tomon_taqdim t
         where t.id in (select x::bigint from jsonb_array_elements_text(s.q->'aosr') x)), '[]'::jsonb),
      'lab', coalesce((select jsonb_agg(jsonb_build_object('protokol_id', p.id, 'raqam', p.raqam, 'sana', p.sana, 'natija', p.natija,
              'document_id', case when y.yuborilgan and p.fayl_document_id ~ '^[0-9]+$' then p.fayl_document_id::bigint end) order by p.sana, p.id)
          from public.t2_lab_protokol p
          cross join lateral (select exists (select 1 from public.t2_lab_protokol_bog b
               join public.t2_tomon_taqdim t on t.manba_jadval = 't2_aosr' and t.manba_id = b.aosr_id and t.taqdim_etuvchi_kompaniya_id = v_eg
                and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'
              where b.protokol_id = p.id) as yuborilgan) y
         where p.kompaniya_id = v_eg and p.obyekt_id = p_obyekt_id and p.holat = 'faol' and (v_lab or y.yuborilgan)
           and exists (select 1 from public.t2_lab_protokol_bog b where b.protokol_id = p.id and (b.qator_id = (s.q->>'qator_id')::bigint
                 or b.aosr_id in (select ab.aosr_id from public.t2_aosr_bog ab where ab.qator_id = (s.q->>'qator_id')::bigint)))), '[]'::jsonb),
      'foto', coalesce((select jsonb_agg(distinct d.id) from (
            select f.document_id as id from public.t2_aosr_bog ab
              join public.t2_tomon_taqdim t on t.manba_jadval = 't2_aosr' and t.manba_id = ab.aosr_id and t.taqdim_etuvchi_kompaniya_id = v_eg
               and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'
              join public.t2_aosr_foto f on f.aosr_id = ab.aosr_id and f.kompaniya_id = v_eg
             where ab.qator_id = (s.q->>'qator_id')::bigint
            union all
            select h.document_id from public.t2_tomon_murojaat_hujjat h
             where h.murojaat_id in (select (e->>'id')::bigint from jsonb_array_elements(v_m) e where (e->>'qator_id')::bigint = (s.q->>'qator_id')::bigint)
          ) d), '[]'::jsonb),
      'chizma', coalesce((select jsonb_agg(distinct jsonb_build_object('taqdim_id', t.id, 'marka', c.marka, 'varaq', c.varaq, 'revizya', r.revizya))
          from public.t2_chizma_boglanish b
          join public.t2_chizma_toplam c on c.id = b.toplam_id
          join public.t2_chizma_revizya r on r.toplam_id = c.id and r.revizya = b.revizya
          join public.t2_tomon_taqdim t on t.resurs = 'chizma' and t.manba_jadval = 't2_chizma_revizya' and t.manba_id = r.id
           and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'
         where b.kompaniya_id = v_eg and b.obyekt_id = p_obyekt_id and b.qator_id = (s.q->>'qator_id')::bigint), '[]'::jsonb),
      -- Ijro sxemasi va material sifat hujjati: FAQAT shu nazoratchiga yuborilgan AOSR ga tegishlilari. Fayl id si faqat hujjatning o'zi ham
      -- yuborilgan bo'lsa beriladi (aks holda fayl_bor=true, document_id=null: t2_tomon_hujjat_ol_v1 uni baribir ochmaydi).
      'sxema', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'raqam', x.raqam, 'varaq', x.varaq, 'sana', x.sana,
              'olchov_soni', x.olchov_soni, 'chetda_soni', x.chetda_soni, 'fayl_bor', x.document_id is not null,
              'document_id', case when public._t2_nazorat_hujjat_yuborilgan_v1(v_eg, p_kompaniya_id, x.document_id) then x.document_id end) order by x.sana, x.id)
          from public.t2_aosr_ijro_sxema x
         where x.kompaniya_id = v_eg and x.obyekt_id = p_obyekt_id and x.holat = 'faol'
           and x.aosr_id in (select ab.aosr_id from public.t2_aosr_bog ab join public.t2_tomon_taqdim t on t.manba_id = ab.aosr_id
               and t.manba_jadval = 't2_aosr' and t.taqdim_etuvchi_kompaniya_id = v_eg
               and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'
              where ab.qator_id = (s.q->>'qator_id')::bigint)
           and (x.qator_id is null or x.qator_id = (s.q->>'qator_id')::bigint)), '[]'::jsonb),
      'sertifikat', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'material', sh.nomi, 'turi', n.sertifikat_turi, 'raqam', n.sertifikat_raqam,
              'sana', n.sertifikat_sana, 'bergan', n.sertifikat_bergan, 'amal_gacha', n.sertifikat_amal_gacha, 'natija', n.natija, 'fayl_bor', n.document_id is not null,
              'document_id', case when public._t2_nazorat_hujjat_yuborilgan_v1(v_eg, p_kompaniya_id, n.document_id) then n.document_id end) order by n.id)
          from public.t2_sklad_kirish_nazorat n join public.t2_sklad_harakat sh on sh.id = n.sklad_harakat_id
         where n.kompaniya_id = v_eg and n.obyekt_id = p_obyekt_id and n.holat = 'faol' and n.natija <> 'rad' and n.qator_id is not null
           and (n.qator_id = (s.q->>'qator_id')::bigint
             or exists (select 1 from public.t2_qator mq where mq.id = n.qator_id and mq.obyekt_id = p_obyekt_id and mq.ota_id = (s.q->>'qator_id')::bigint and mq.tur in ('mat', 'ob')))
           and exists (select 1 from public.t2_aosr_bog ab join public.t2_tomon_taqdim t on t.manba_id = ab.aosr_id
               and t.manba_jadval = 't2_aosr' and t.taqdim_etuvchi_kompaniya_id = v_eg
               and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'
              where ab.qator_id = (s.q->>'qator_id')::bigint)), '[]'::jsonb)
    ) order by s.n), '[]'::jsonb) into v_q
    from jsonb_array_elements(v->'qatorlar') with ordinality as s(q, n);

  return v || jsonb_build_object('qatorlar', v_q, 'murojaatlar', v_m, 'ruxsat', (v->'ruxsat') || jsonb_build_object('lab', v_lab));
end $$;

revoke all on function public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer) from public, anon, authenticated;
grant execute on function public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer) to service_role;
comment on function public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer) is
  'versiya: tarix - t2_qator faqat id va ota-bola bog''i bo''yicha (yuborilgan akt materiali); hajm/narx o''qilmaydi. Texnik nazorat qabul oynasi.';
commit;
