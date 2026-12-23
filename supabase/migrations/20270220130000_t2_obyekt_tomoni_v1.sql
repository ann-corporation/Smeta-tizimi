-- OBYEKT TOMONI (docs/OBYEKT_TOMONI_YOLI.md): ikki mavjud O'QISH funksiyasi amaldagi ta'rifidan matn yamog'i bilan to'g'rilanadi.
-- Yangi jadval, yozuv yo'li va ruxsat kodi YO'Q; pul hisobi o'zgarmaydi. Yamoq belgilar (OBT-1..3) orasida - rollback shularni olib tashlaydi.
--
-- 1) t2_hr_xodimlar_v1: brigadir davomat yozadi (hr.tabel.write; t2_hr_oy_v1 va t2_hr_tabel_saqla_v1 ochiq), lekin odamlar ro'yxati
--    hr.read/payroll.read so'rardi - «Davomat» unga HECH QACHON ochilmasdi. Endi hr.tabel.write ham kiradi, faqat davomatga kerakli qismi:
--    o'z obyektlari (yoki obyekti belgilanmagan) odamlari, maoshsiz, bonus sxemasi va soliq foizlarisiz.
-- 2) t2_kutilmoqda_v1: obyektdagi kundalik navbatlar «Sizdan kutilmoqda» ga kirmasdi - prorab usta hajmi va naryadini, ta'minotchi talabnomani,
--    omborchi/prorab yo'ldagi materialni faqat kerakli sahifani o'zi ochsa bilardi. Ruxsat - har navbatning o'z qaror funksiyasidagi kod.

do $p$
declare d text; n text;
begin
  -- ───────── 1. Davomat ro'yxati ─────────
  d := pg_get_functiondef('public.t2_hr_xodimlar_v1(bigint,bigint)'::regprocedure);
  if position('OBT-1' in d) = 0 then
    n := replace(d, 'array[''hr.read'', ''payroll.read'']', 'array[''hr.read'', ''payroll.read''/*OBT-1*/, ''hr.tabel.write''/*/OBT-1*/]');
    if n = d then raise exception 'hr_xodimlar: ruxsat langari topilmadi'; end if;
    d := n;
    n := regexp_replace(d, '  return v_res;\s+end', $q$  /*OBT-2*/ if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'payroll.read')) then
    v_res := v_res || jsonb_build_object('sxemalar', '[]'::jsonb, 'sozlama', null,
      'obyektlar', coalesce((select jsonb_agg(o) from jsonb_array_elements(v_res->'obyektlar') o
                              where public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, (o->>'id')::bigint)), '[]'::jsonb),
      'xodimlar', coalesce((select jsonb_agg((x - 'sxema_id' - 'baza_turi' - 'pii')
          || jsonb_build_object('obyektlar', coalesce((select jsonb_agg(b - 'ulush_foiz') from jsonb_array_elements(x->'obyektlar') b), '[]'::jsonb)))
        from jsonb_array_elements(v_res->'xodimlar') x
       where jsonb_array_length(x->'obyektlar') = 0
          or exists (select 1 from jsonb_array_elements(x->'obyektlar') b
                      where public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, (b->>'obyekt_id')::bigint))), '[]'::jsonb));
  end if; /*/OBT-2*/
  return v_res;
end$q$);
    if n = d then raise exception 'hr_xodimlar: natija langari topilmadi'; end if;
    execute n;
  end if;

  -- ───────── 2. Obyekt navbatlari ─────────
  d := pg_get_functiondef('public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'::regprocedure);
  if position('OBT-3' in d) = 0 then
    n := regexp_replace(d, '\n  \),\n  j as \(', $q$
    /*OBT-3*/
    -- Usta/brigadir yuborgan hajmlar: obyekt bo'yicha BITTA karta (manba_id = obyekt), muddat yo'q.
    union all
    (select 'tasdiq', 't2_usta_fakt_qoralama', f.obyekt_id, f.obyekt_id, left(o.nom, 200),
            case when count(distinct f.yozgan_actor_id) = 1 then max(coalesce(nullif(btrim(m.ism), ''), m.login)) end, null::date, 'yuborildi',
            '["ochish"]'::jsonb, null::numeric, max(f.created_at), jsonb_build_object('ish', 'usta_hajm', 'soni', count(*))
       from public.t2_usta_fakt_qoralama f
       join public.t2_obyekt o on o.id = f.obyekt_id
       left join public.t2_foydalanuvchi m on m.id = f.yozgan_actor_id
      where f.kompaniya_id = p_kompaniya_id and f.holat = 'qoralama'
        and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write')
        and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, f.obyekt_id)
      group by f.obyekt_id, o.nom order by max(f.created_at) desc limit 100)
    union all
    (select 'tasdiq', 't2_naryad', y.id, y.obyekt_id, left(y.raqam, 200), y.usta_nom, null::date, 'yuborildi',
            '["ochish"]'::jsonb, null::numeric, y.yaratildi, jsonb_build_object('ish', 'naryad')
       from public.t2_naryad y
      where y.kompaniya_id = p_kompaniya_id and y.holat = 'bajarildi'
        and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'smeta.write')
        and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, y.obyekt_id)
      order by y.id desc limit 100)
    -- Xarid zanjiri (t2_zayavka_navbatim_v1 bilan bir xil shart): tasdiqlash va sotib olish - ta'minotda, qabul - obyekt/omborda.
    union all
    (select 'tasdiq', 't2_erp_taminot', z.id, z.obyekt_id, left(z.item_text, 200), null::text, z.required_date, 'yuborildi',
            '["ochish"]'::jsonb, null::numeric, z.created_at, jsonb_build_object('ish', case z.status when 'submitted' then 'material_tasdiq' else 'material_xarid' end)
       from public.t2_erp_taminot z
      where z.kompaniya_id = p_kompaniya_id and z.status in ('submitted', 'approved')
        and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.approve')
        and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id)
      order by z.id desc limit 100)
    union all
    (select 'tasdiq', 't2_zayavka_xarid', x.id, x.obyekt_id, left(x.nomi, 200), x.yetkazuvchi, null::date, 'yuborildi',
            '["ochish"]'::jsonb, null::numeric, x.olindi, jsonb_build_object('ish', 'material_qabul')
       from public.t2_zayavka_xarid x
      where x.kompaniya_id = p_kompaniya_id and x.holat = 'olindi'
        and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.receive')
        and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, x.obyekt_id)
      order by x.id desc limit 100)
    /*/OBT-3*/
  ),
  j as ($q$);
    if n = d then raise exception 'kutilmoqda: ro''yxat langari topilmadi'; end if;
    execute n;
  end if;
end $p$;

comment on function public.t2_hr_xodimlar_v1(bigint, bigint) is
  'Xodimlar ro''yxati (faqat o''qish). hr.tabel.write (brigadir): o''z obyektlari odamlari, maosh, sxema va soliq foizlarisiz.';
