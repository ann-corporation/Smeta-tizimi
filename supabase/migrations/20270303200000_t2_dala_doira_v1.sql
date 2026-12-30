-- 20270303200000 - DALA DOIRASI (docs/OBYEKT_TOMONI_YOLI.md §1): usta va brigadir faqat O'ZIGA BIRIKTIRILGAN obyektda ishlaydi. Yangi jadval
-- va yangi API yo'q; mavjud funksiyalar DD belgili kichik yamoq oladi (qolgan qismi belgima-belgi o'zgarmaydi). Pul hisobiga tegilmaydi.
-- 1) t2_usta_fakt_qoralama_v1, t2_usta_zayavka_v1: hajm va material so'rovi KOMPANIYANING ISTALGAN obyektiga yozilardi (faqat a'zolik va
--    self.work.write tekshirilardi). Endi obyekt doirasi (_t2_obyekt_doira_ok) - surat yuklash va naryad bilan bir xil. Surat raqami ham
--    shu kompaniya va obyektniki bo'lishi shart (avval istalgan hujjat raqami qabul qilinardi).
-- 2) t2_hr_oy_v1: hr.read yo'q odamga (brigadir) butun kompaniyaning tabeli va hamma bonus/jarima SUMMALARI qaytardi. Endi - o'z obyektlari
--    (yoki obyekti belgilanmagan) odamlari va faqat O'ZI yozgan bonus/jarima.
-- 3) t2_hr_tabel_saqla_v1: brigadir boshqa obyekt odamini belgilay olmaydi.
do $p$
declare d text; n text; f text;
begin
  foreach f in array array['public.t2_usta_fakt_qoralama_v1(bigint,bigint,bigint,date,jsonb,text,bigint,uuid)', 'public.t2_usta_zayavka_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('DD-1' in d) = 0 then
      n := replace(d, $q$    return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND');
  end if;
$q$, $q$    return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND');
  end if;
  /*DD-1*/ if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BIRIKTIRILMAGAN');
  end if; /*/DD-1*/
$q$ || case when f like '%qoralama%' then $q$  /*DD-2*/ if p_foto_hujjat_id is not null and not exists (select 1 from public.t2_document_registry h
      where h.id = p_foto_hujjat_id and h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'FOTO_BEGONA');
  end if; /*/DD-2*/
$q$ else '' end);
      if n = d then raise exception '%: obyekt langari topilmadi', f; end if;
      execute n;
    end if;
  end loop;

  d := pg_get_functiondef('public.t2_hr_oy_v1(bigint,bigint,text)'::regprocedure);
  if position('DD-3' in d) = 0 then
    n := regexp_replace(d, '  return v_res;\s+end', $q$  /*DD-3*/ if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.read')) then
    v_res := v_res || jsonb_build_object(
      'tabel', coalesce((select jsonb_agg(x) from jsonb_array_elements(v_res->'tabel') x where public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, (x->>'kadr_id')::bigint)), '[]'::jsonb),
      'tatillar', coalesce((select jsonb_agg(x) from jsonb_array_elements(v_res->'tatillar') x where public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, (x->>'kadr_id')::bigint)), '[]'::jsonb),
      'tuzatmalar', coalesce((select jsonb_agg(x) from jsonb_array_elements(v_res->'tuzatmalar') x where (x->>'yaratgan')::bigint = p_actor_id), '[]'::jsonb));
  end if; /*/DD-3*/
  return v_res;
end$q$);
    if n = d then raise exception 'hr_oy: natija langari topilmadi'; end if;
    execute n;
  end if;

  d := pg_get_functiondef('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)'::regprocedure);
  if position('DD-4' in d) = 0 then
    n := regexp_replace(d, '(raise exception ''KADR_NOT_FOUND: %'', v_kadr; end if;\n)', $q$\1    /*DD-4*/ if not v_can_hr and not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.read')
       and not public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, v_kadr) then
      raise exception 'PERMISSION_DENIED: xodim sizning obyektingizda emas' using errcode = '42501';
    end if; /*/DD-4*/
$q$);
    if n = d then raise exception 'hr_tabel_saqla: xodim langari topilmadi'; end if;
    execute n;
  end if;
end $p$;

-- Xodim shu odamning obyektlarida (yoki hali hech qaysi obyektga yozilmagan) - t2_hr_xodimlar_v1 dagi davomat ro'yxati bilan bir xil qoida.
create or replace function public._t2_hr_kadr_doira_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kadr_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from public.t2_kadr_bog b where b.kadr_id = p_kadr_id and b.holat = 'faol')
      or exists (select 1 from public.t2_kadr_bog b where b.kadr_id = p_kadr_id and b.holat = 'faol' and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, b.obyekt_id));
$$;
revoke all on function public._t2_hr_kadr_doira_v1(bigint, bigint, bigint) from public, anon, authenticated;
comment on function public._t2_hr_kadr_doira_v1(bigint, bigint, bigint) is 'Ichki: xodim brigadirning obyektlarida yoki obyekti belgilanmagan.';
