-- 20270303182100 - texnik nazorat qabul oynasi: ijro sxemasi va material sertifikati. QO'LLANMAGAN: egasi tasdig'i kerak.
-- t2_nazorat_qabul_v1 JONLI ta'rifiga (20270302210000, keyin 20270303181000 vakil yo'li) har qatorga ikki massiv qo'shiladi: `sxema`, `sertifikat`. Boshqa satr
-- o'zgarmaydi (precedent 20270227110000: aniq satr almashtiriladi, topilmasa to'xtaydi). Faqat shu nazoratchiga YUBORILGAN AOSR ga tegishlilari ko'rinadi:
-- 181000 qo'llangan bo'lsa buyurtmachi tayinlagan texnadzor ham (_t2_tomon_qabul_tomoni_v1). TARTIB: 20270303181000 bo'lsa undan KEYIN qo'llanadi.
-- Sahifalash, ruxsat va havola (grant) mantig'i o'zgarmaydi. Faqat o'qish; narx/summa yo'q.
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regprocedure('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)') is null then
    raise exception '20270303182100: avval 20270302210000 qo''llanishi kerak'; end if;
  if to_regclass('public.t2_aosr_ijro_sxema') is null or to_regclass('public.t2_sklad_kirish_nazorat') is null then
    raise exception '20270303182100: avval 20270212014200 qo''llanishi kerak'; end if;
end $$;

do $mig$
declare
  d text := pg_get_functiondef('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)'::regprocedure);
  v_langar constant text := $q$b.qator_id = (s.q->>'qator_id')::bigint), '[]'::jsonb)
    ) order by s.n), '[]'::jsonb) into v_q$q$;
  v_blok text := $q$b.qator_id = (s.q->>'qator_id')::bigint), '[]'::jsonb),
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
    ) order by s.n), '[]'::jsonb) into v_q$q$;
  v_bevosita constant text := $q$t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'$q$;
  n integer;
begin
  if position('t2_aosr_ijro_sxema' in d) = 0 then
    n := (length(d) - length(replace(d, v_langar, ''))) / length(v_langar);
    if n <> 1 then raise exception '20270303182100: t2_nazorat_qabul_v1 drift - langar 1 marta kutilgan, topildi %', n; end if;
    if position('_t2_tomon_qabul_tomoni_v1' in d) > 0 then
      v_blok := replace(v_blok, v_bevosita, $q$public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t) and t.holat <> 'qaytarilgan'$q$);
    end if;
    execute replace(d, v_langar, v_blok);
  end if;
end $mig$;

comment on function public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer) is
  'versiya: tarix - t2_qator faqat id va ota-bola bog''i bo''yicha (yuborilgan akt materiali); hajm/narx o''qilmaydi. Texnik nazorat qabul oynasi.';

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
commit;
