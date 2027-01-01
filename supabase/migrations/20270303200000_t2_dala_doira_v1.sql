-- 20270303200000 - DALA DOIRASI (docs/OBYEKT_TOMONI_YOLI.md §1): usta va brigadir faqat O'ZIGA BIRIKTIRILGAN obyektda ishlaydi. Yangi jadval
-- va yangi API yo'q; mavjud funksiyalar DD belgili kichik yamoq oladi (qolgan qismi belgima-belgi o'zgarmaydi). Pul hisobiga tegilmaydi.
-- 1) t2_usta_fakt_qoralama_v1, t2_usta_zayavka_v1: hajm va material so'rovi KOMPANIYANING ISTALGAN obyektiga yozilardi (faqat a'zolik va
--    self.work.write tekshirilardi). Endi obyekt doirasi (_t2_obyekt_doira_ok) - surat yuklash va naryad bilan bir xil. Surat raqami ham
--    shu kompaniya va obyektniki bo'lishi shart (avval istalgan hujjat raqami qabul qilinardi).
-- 2) O'QISH doirasi (DD-3): t2_hr_oy_v1 brigadirga (hr.read yo'q) butun kompaniyaning tabeli va hamma bonus/jarima SUMMALARINI, obyektga
--    biriktirilgan prorabga (hr.read bor) ham HAMMA obyekt odamlarini qaytarardi; t2_hr_xodimlar_v1 prorabga ham shunday. Endi doirasi
--    toraytirilgan odam (_t2_hr_toraygan_v1) faqat o'z obyektlari (yoki obyekti belgilanmagan) odamlarini ko'radi. Summa: prorab - faqat o'z
--    obyektiga YOZILGAN odamlarniki (avval ham summani ko'rardi) va o'zi yozgani; brigadir - faqat o'zi yozgani.
--    Kadrlar (hr.write), ish haqi (payroll.*), rahbariyat va biriktirilmagan ofis roli avvalgidek HAMMASINI ko'radi.
-- 3) YOZISH doirasi (DD-4): t2_hr_tabel_saqla_v1 va t2_hr_tuzatma_saqla_v1 - toraytirilgan odam boshqa obyekt odamiga tabel ham, jarima ham yozmaydi.
-- 4) t2_hr_tabel_saqla_v1, qatorda `kun_asos` bo'lsa (telefon navbati; {"30": ["", "K"]} - belgilayotganda ko'ringan qiymatlar), DD-5..DD-9:
--    faqat shu kunlar yoziladi (oyning boshqa kunlariga tegilmaydi); kun orada o'zgargan, xodim topilmagan, boshqa obyektda yoki tabeli
--    tasdiqlangan bo'lsa - SHU odam yozilmaydi va `otkazildi` da sababi bilan qaytadi, qolganlari saqlanadi. `kun_asos`siz chaqiruv avvalgidek
--    (birinchi xatoda hammasi rad). Asosda bor, lekin `kunlar` da yo'q kun - belgi olib tashlanadi (kadrlar ekrani ham shu yo'l bilan yozadi). Tekshiruv oy qulfi ostida, shuning uchun o'qish bilan yozish orasida o'zgargan belgi ham bosilmaydi.
do $p$
declare d text; n text; f text; r record;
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

  -- Tabel, oy va xodimlar: (funksiya, belgi, langar, yangi matn). Langar har ta'rifda AYNAN BITTA bo'lishi shart.
  for r in select * from (values
    ('public.t2_hr_oy_v1(bigint,bigint,text)', 'DD-3', E'  return v_res;\nend', $q$  /*DD-3*/ if public._t2_hr_toraygan_v1(p_actor_id, p_kompaniya_id) then
    v_res := v_res || jsonb_build_object(
      'tabel', coalesce((select jsonb_agg(x) from jsonb_array_elements(v_res->'tabel') x where public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, (x->>'kadr_id')::bigint)), '[]'::jsonb),
      'tatillar', coalesce((select jsonb_agg(x) from jsonb_array_elements(v_res->'tatillar') x where public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, (x->>'kadr_id')::bigint)), '[]'::jsonb),
      'tuzatmalar', coalesce((select jsonb_agg(x) from jsonb_array_elements(v_res->'tuzatmalar') x
        where public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, (x->>'kadr_id')::bigint)
          and ((x->>'yaratgan')::bigint = p_actor_id
            or (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.read') and exists (select 1 from public.t2_kadr_bog b where b.kadr_id = (x->>'kadr_id')::bigint and b.holat = 'faol')))), '[]'::jsonb));
  end if; /*/DD-3*/
  return v_res;
end$q$),
    ('public.t2_hr_xodimlar_v1(bigint,bigint)', 'DD-3', E'  return v_res;\nend', $q$  /*DD-3*/ if public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.read') and public._t2_hr_toraygan_v1(p_actor_id, p_kompaniya_id) then
    v_res := v_res || jsonb_build_object(
      'xodimlar', coalesce((select jsonb_agg(x) from jsonb_array_elements(v_res->'xodimlar') x where public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, (x->>'kadr_id')::bigint)), '[]'::jsonb),
      'obyektlar', coalesce((select jsonb_agg(o) from jsonb_array_elements(v_res->'obyektlar') o where public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, (o->>'id')::bigint)), '[]'::jsonb));
  end if; /*/DD-3*/
  return v_res;
end$q$),
    ('public.t2_hr_tuzatma_saqla_v1(bigint,bigint,jsonb,integer,uuid)', 'DD-4', E'return jsonb_build_object(''ok'', false, ''code'', ''KADR_NOT_FOUND''); end if;\n', $q$return jsonb_build_object('ok', false, 'code', 'KADR_NOT_FOUND'); end if;
  /*DD-4*/ if public._t2_hr_toraygan_v1(p_actor_id, p_kompaniya_id) and not public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, v_kadr) then
    return jsonb_build_object('ok', false, 'code', 'KADR_DOIRADA_EMAS');
  end if; /*/DD-4*/
$q$),
    ('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)', 'DD-5', E'v_yopiq bigint[] := array[]::bigint[];\n', $q$v_yopiq bigint[] := array[]::bigint[];
  /*DD-5*/ v_toraygan boolean; v_asos jsonb; v_otk jsonb := '[]'::jsonb; /*/DD-5*/
$q$),
    ('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)', 'DD-6', E'''hr.write'');\n  v_oy :=', $q$'hr.write');
  /*DD-6*/ v_toraygan := public._t2_hr_toraygan_v1(p_actor_id, p_kompaniya_id); /*/DD-6*/
  v_oy :=$q$),
    ('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)', 'DD-7', E'coalesce(v_e->''kunlar'', ''{}''::jsonb);\n', $q$coalesce(v_e->'kunlar', '{}'::jsonb);
    /*DD-7*/ v_asos := v_e->'kun_asos';
    if v_asos is not null and jsonb_typeof(v_asos) <> 'object' then raise exception 'KUNLAR_INVALID'; end if;
    if v_asos is not null and not exists (select 1 from public.t2_kadr_mustaqil k where k.id = v_kadr and k.kompaniya_id = p_kompaniya_id) then
      v_otk := v_otk || jsonb_build_object('kadr_id', v_kadr, 'sabab', 'topilmadi'); continue;
    end if; /*/DD-7*/
$q$),
    ('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)', 'DD-4', E'raise exception ''KADR_NOT_FOUND: %'', v_kadr; end if;\n', $q$raise exception 'KADR_NOT_FOUND: %', v_kadr; end if;
    /*DD-4*/ if v_toraygan and not public._t2_hr_kadr_doira_v1(p_actor_id, p_kompaniya_id, v_kadr) then
      if v_asos is not null then v_otk := v_otk || jsonb_build_object('kadr_id', v_kadr, 'sabab', 'obyekt_emas'); continue; end if;
      raise exception 'PERMISSION_DENIED: xodim sizning obyektingizda emas' using errcode = '42501';
    end if; /*/DD-4*/
$q$),
    -- v_old o'qilgach; FOUND ni o'zgartiradigan buyruq (perform, for, select into) bu yerga YOZILMAYDI - keyingi qator uni ishlatadi.
    ('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)', 'DD-8', E'where kadr_id = v_kadr and oy = v_oy for update;\n', $q$where kadr_id = v_kadr and oy = v_oy for update;
    /*DD-8*/ if v_asos is not null then
      if v_old.holat = 'tasdiqlangan' and not v_can_hr then
        v_otk := v_otk || jsonb_build_object('kadr_id', v_kadr, 'sabab', 'tabel_tasdiqlangan'); continue;
      end if;
      if exists (select 1 from jsonb_object_keys(v_asos) k where coalesce(v_old.kunlar->>k, '') <> coalesce(v_kunlar->>k, '')
                   and not coalesce((v_asos->k) ? coalesce(v_old.kunlar->>k, ''), false)) then
        v_otk := v_otk || jsonb_build_object('kadr_id', v_kadr, 'sabab', 'ozgargan',
          'hozir', (select jsonb_object_agg(k, coalesce(v_old.kunlar->>k, '')) from jsonb_object_keys(v_asos) k)); continue;
      end if;
      if nullif(v_e->>'holat', '') is null then v_holat := coalesce(v_old.holat, 'qoralama'); end if; -- holat aytilmagan: borini saqlaydi
      v_kunlar := (coalesce(v_old.kunlar, '{}'::jsonb) - array(select jsonb_object_keys(v_asos))) || coalesce((select jsonb_object_agg(k, v_kunlar->k) from jsonb_object_keys(v_asos) k where v_kunlar->k is not null), '{}'::jsonb);
    end if; /*/DD-8*/
$q$),
    ('public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)', 'DD-9', '''yopiq_kadrlar'', to_jsonb(v_yopiq)', $q$'yopiq_kadrlar', to_jsonb(v_yopiq)/*DD-9*/, 'otkazildi', v_otk/*/DD-9*/
$q$)) v(f, belgi, langar, yangi) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if position('/*' || r.belgi || '*/' in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.langar, ''))) / length(r.langar) <> 1 then raise exception '% %: langar bitta emas', r.f, r.belgi; end if;
    execute replace(d, r.langar, r.yangi);
  end loop;
end $p$;

-- Xodim shu odamning obyektlarida (yoki hali hech qaysi obyektga yozilmagan) - t2_hr_xodimlar_v1 dagi davomat ro'yxati bilan bir xil qoida.
create or replace function public._t2_hr_kadr_doira_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kadr_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from public.t2_kadr_bog b where b.kadr_id = p_kadr_id and b.holat = 'faol')
      or exists (select 1 from public.t2_kadr_bog b where b.kadr_id = p_kadr_id and b.holat = 'faol' and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, b.obyekt_id));
$$;
revoke all on function public._t2_hr_kadr_doira_v1(bigint, bigint, bigint) from public, anon, authenticated;
comment on function public._t2_hr_kadr_doira_v1(bigint, bigint, bigint) is 'Ichki: xodim shu odamning obyektlarida yoki obyekti belgilanmagan.';

-- Doirasi toraytirilgan odam: hr.read yo'q (brigadir), yoki kompaniyaning kamida bitta obyekti unga yopiq (biriktirilgan prorab, PTO).
-- Kadrlar (hr.write) va ish haqi (payroll.*) ishi butun kompaniya bo'yicha - ular hech qachon toraymaydi; boss/admin da bu ruxsatlar bor.
create or replace function public._t2_hr_toraygan_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.read')
           or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.write'))
     and (not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.read')
       or exists (select 1 from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id), false)));
$$;
revoke all on function public._t2_hr_toraygan_v1(bigint, bigint) from public, anon, authenticated;
comment on function public._t2_hr_toraygan_v1(bigint, bigint) is 'Ichki: tabel va xodimlar bo''yicha doirasi toraytirilganmi (false - hammasi ochiq).';
