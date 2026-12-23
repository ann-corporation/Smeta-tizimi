-- 20270219100000 — Kompaniya daraxti: LOYIHA › SHARTNOMA › OBYEKT › RAZDEL bitta o'qishda (docs/IYERARXIYA.md).
-- FAQAT O'QISH + kesh. Yangi jadval, trigger, indeks YO'Q; pul YO'Q. Mavjud bog'lanishlar o'qiladi:
--   t2_obyekt.loyiha_id, t2_shartnoma.loyiha_id, t2_shartnoma_bog (asosiy, obyektga bitta), t2_shartnoma_qoshimcha_bog (qo'shimcha, ko'p-ko'p),
--   razdel = smetaning faol versiyasidagi tur='rz' qatori.
-- Bog'lanish yo'q bo'lsa null qaytadi (ekran «Loyihasiz» / «Shartnomasiz» deb ko'rsatadi) — obyekt hech qachon yashirilmaydi.
-- Kesh: razdel ro'yxati HAR OBYEKT uchun alohida, versiyasi — t2_obyekt_jurnal dagi oxirgi smeta yozuvi. Bitta smeta o'zgarsa faqat o'sha obyekt
--   qayta o'qiladi; fakt/F-2 yozuvi (tur 'h'/'meta') keshni buzmaydi. Loyiha/shartnoma/bog' kichik jadvallar — har safar jonli.
-- Orqaga: .rollback.sql. Tekshiruv: .acceptance.sql, supabase/tests/iyerarxiya-pglite.mjs.
begin;

create or replace function public.t2_kesh_iyerarxiya_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_loyiha_ok boolean; v_shartnoma_ok boolean; v_razdel_ok boolean;
  v_ob bigint[]; v_loyihalar jsonb := '[]'; v_shartnomalar jsonb := '[]'; v_qoshimcha jsonb := '[]'; v_obyektlar jsonb; v_razdellar jsonb := '{}';
  r record; v_r jsonb; v_t0 timestamptz; v_xmin xid8;
begin
  -- Ruxsat keshdan OLDIN.
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  v_loyiha_ok := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.read'), false);
  v_shartnoma_ok := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read'), false);
  v_razdel_ok := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'smeta.read'), false);

  select coalesce(array_agg(o.id order by o.id), '{}') into v_ob from public.t2_obyekt o
   where o.kompaniya_id = p_kompaniya_id and coalesce(o.holat, '') <> 'bekor'
     and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id);

  if v_loyiha_ok then
    select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nom', l.nom, 'holat', l.holat) order by l.nom, l.id), '[]') into v_loyihalar
      from public.t2_loyiha l where l.kompaniya_id = p_kompaniya_id and coalesce(l.holat, '') <> 'bekor';
  end if;

  if v_shartnoma_ok then
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'raqam', s.raqam, 'nom', s.nom, 'loyiha_id', s.loyiha_id, 'asosiy', s.asosiy, 'turi', s.turi) order by s.id), '[]')
      into v_shartnomalar from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.holat = 'faol';
    select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', b.obyekt_id, 'shartnoma_id', b.shartnoma_id) order by b.obyekt_id, b.shartnoma_id), '[]')
      into v_qoshimcha from public.t2_shartnoma_qoshimcha_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id and s.kompaniya_id = p_kompaniya_id and s.holat = 'faol'
     where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.obyekt_id = any (v_ob);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom,
           'loyiha_id', case when v_loyiha_ok then coalesce(o.loyiha_id, s.loyiha_id) end,
           'shartnoma_id', case when v_shartnoma_ok then s.id end) order by o.nom, o.id), '[]') into v_obyektlar
    from public.t2_obyekt o
    left join public.t2_shartnoma_bog b on b.obyekt_id = o.id and b.holat = 'faol'
    left join public.t2_shartnoma s on s.id = b.shartnoma_id and s.kompaniya_id = p_kompaniya_id and s.holat = 'faol'
   where o.id = any (v_ob);

  if v_razdel_ok then
    v_xmin := pg_snapshot_xmin(pg_current_snapshot());
    for r in
      -- Versiya: oxirgi smeta yozuvi. Jurnal tozalangan bo'lsa — tozalash chegarasi (eski kesh yangi deb o'tib ketmasin).
      select x.id as obyekt_id, j.txid, coalesce('q' || j.id, 'c' || (select c.pastki::text from public.t2_obyekt_jurnal_chegara c where c.id = 1), 'c') as ver
        from unnest(v_ob) x(id)
        left join lateral (select t.id, t.txid from public.t2_obyekt_jurnal t
                            where t.obyekt_id = x.id and t.tur in ('q', 'toliq') order by t.txid desc, t.id desc limit 1) j on true
    loop
      v_r := public._t2_kesh_ol('ier_razdel', r.obyekt_id, 'k=' || p_kompaniya_id, r.ver);
      if v_r is null then
        v_t0 := clock_timestamp();
        select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'nom', q.nom, 'ota_id', q.ota_id) order by q.tartib nulls last, q.id), '[]') into v_r
          from public.t2_qator q where q.obyekt_id = r.obyekt_id and q.tur = 'rz' and q.versiya_holat = 'faol';
        -- Undan oldin boshlangan yozuv hali tugamagan bo'lsa saqlanmaydi: u kech tugab, versiyani o'zgartirmasligi mumkin.
        if r.txid is null or r.txid < v_xmin then
          perform public._t2_kesh_yoz('ier_razdel', p_kompaniya_id, r.obyekt_id, 'k=' || p_kompaniya_id, r.ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
        end if;
      end if;
      if jsonb_array_length(v_r) > 0 then v_razdellar := v_razdellar || jsonb_build_object(r.obyekt_id::text, v_r); end if;
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'loyihalar', v_loyihalar, 'shartnomalar', v_shartnomalar, 'obyektlar', v_obyektlar,
    'qoshimcha', v_qoshimcha, 'razdellar', v_razdellar,
    'korinadi', jsonb_build_object('loyiha', v_loyiha_ok, 'shartnoma', v_shartnoma_ok, 'razdel', v_razdel_ok));
end $$;

revoke all on function public.t2_kesh_iyerarxiya_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_kesh_iyerarxiya_v1(bigint, bigint) to service_role;
comment on function public.t2_kesh_iyerarxiya_v1(bigint, bigint) is
  'Kompaniya daraxti: loyiha, shartnoma, obyekt, razdel. Bog''lanish yo''q = null. `korinadi` = false: qavat ruxsat bo''yicha berilmagan (yo''q degani emas).';

commit;
