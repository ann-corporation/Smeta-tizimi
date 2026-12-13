-- Material izi, 1-bosqich (egasi 2026-12-13: «1 dona mix ham yo'qolmasin — qaysi rigel opalubkasiga qoqilganigacha iz bo'lsin»).
-- Hozir: M-29 chiqimi (t2_sklad_harakat, operatsiya='rasxod', manba='m29') faqat material nomi + birligi bilan yoziladi —
-- qaysi smeta ishiga ketgani yo'qoladi. Bu migratsiya chiqimni SMETA QATORIGA bog'laydi.
--
--   * t2_m29_chiqim_qator — chiqim (sklad_harakat_id) → smeta resurs qatori (qator_id) + uning ishi (ish_qator_id, server
--     t2_qator.ota_id dan oladi). miqdor NULL — «qaysi ishga qancha ketgani noma'lum» (NULL ≠ 0); hech narsa taxmin qilinmaydi.
--     usul: 'yagona_qator' — material davrda faqat bitta smeta qatorida ishlatilgan, butun chiqim shu qatorga (fakt, taxmin emas);
--           'qolda'        — foydalanuvchi har qator miqdorini kiritgan (yig'indi chiqimga AYNAN teng bo'lishi shart);
--           'taqsimlanmagan' — bir nechta qator, miqdor kiritilmagan: bog'lanish bor, miqdor NULL.
--     Proporsional (norma ulushi bo'yicha) taqsim YO'Q — bu o'ylab topilgan miqdor bo'lardi.
--   * t2_m29_bajar_v2 — t2_m29_bajar_v1 ni O'ZGARTIRMASDAN chaqiradi (bir tranzaksiya), so'ng bog'lanishlarni yozadi.
--     Bog'lanish xato bo'lsa — hech narsa yozilmaydi (v1 chaqirilishidan oldin tekshiriladi). Idempotent: operation_id.
--   * t2_m29_chiqim_izi_v1 — o'qish: obyekt (va davr) chiqimlari, har biri qaysi smeta qatori/ishiga ketgani, bog'lanmagan va
--     taqsimlanmagan chiqimlar soni.
-- v1 va t2_m29_bekor_v1 o'zgarmaydi. Bekor qilingan chiqim (holat='bekor') bog'lanishi o'chirilmaydi — o'qishda filtrlanadi.
-- Ruxsat: v1 bilan bir xil — fakt.write (yozish), fakt.read (o'qish).

create table if not exists public.t2_m29_chiqim_qator (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  m29_hujjat_id bigint not null references public.t2_m29_hujjat(id),
  sklad_harakat_id bigint not null references public.t2_sklad_harakat(id),
  qator_id bigint not null references public.t2_qator(id),
  ish_qator_id bigint references public.t2_qator(id),
  miqdor numeric check (miqdor is null or miqdor > 0),
  usul text not null check (usul in ('yagona_qator', 'qolda', 'taqsimlanmagan')),
  kim bigint not null,
  yaratildi timestamptz not null default now(),
  constraint t2_m29_chiqim_qator_uq unique (sklad_harakat_id, qator_id),
  constraint t2_m29_chiqim_qator_usul_miqdor check ((usul = 'taqsimlanmagan') = (miqdor is null))
);
create index if not exists t2_m29_chiqim_qator_hujjat_ix on public.t2_m29_chiqim_qator(m29_hujjat_id);
create index if not exists t2_m29_chiqim_qator_qator_ix on public.t2_m29_chiqim_qator(qator_id);
create index if not exists t2_m29_chiqim_qator_obyekt_ix on public.t2_m29_chiqim_qator(obyekt_id);
alter table public.t2_m29_chiqim_qator enable row level security;
revoke all on public.t2_m29_chiqim_qator from public, anon, authenticated;

comment on table public.t2_m29_chiqim_qator is
  'Material izi 1-bosqich: M-29 chiqimi -> smeta resurs qatori. miqdor NULL = noma''lum taqsim (NULL != 0). Faqat t2_m29_bajar_v2 yozadi.';

-- p_qatorlar: [{ nomi, birligi, miqdor, qatorlar?: [{ qator_id, miqdor? }] }] — qatorlar ixtiyoriy (berilmasa — v1 bilan bir xil).
create or replace function public.t2_m29_bajar_v2(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_davr text,
  p_qatorlar jsonb, p_operation_id uuid, p_manfiyga_ruxsat boolean default false, p_trigger_bekor boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v1 jsonb; v_hujjat bigint; v_xato jsonb; v_bog int := 0; v_taqsimsiz int := 0;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if jsonb_typeof(p_qatorlar) is distinct from 'array' then return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;

  -- Material kaliti v1 dagi bilan AYNAN bir xil: btrim(nomi), bo'sh birlik -> NULL; miqdor > 0 bo'lganlari.
  create temp table if not exists _m29v2_mat (nomi text, birligi text, miqdor numeric) on commit drop;
  create temp table if not exists _m29v2_bog (nomi text, birligi text, qator_id bigint, miqdor numeric, miqdor_bor boolean) on commit drop;
  truncate _m29v2_mat; truncate _m29v2_bog;
  insert into _m29v2_mat
    select btrim(x->>'nomi'), nullif(btrim(coalesce(x->>'birligi', '')), ''), sum((x->>'miqdor')::numeric)
      from jsonb_array_elements(p_qatorlar) x
     where nullif(btrim(coalesce(x->>'nomi', '')), '') is not null and (x->>'miqdor') ~ '^-?\d+(\.\d+)?$'
     group by 1, 2 having sum((x->>'miqdor')::numeric) > 0;

  begin
    insert into _m29v2_bog
      select btrim(x->>'nomi'), nullif(btrim(coalesce(x->>'birligi', '')), ''), (q->>'qator_id')::bigint,
             nullif(q->>'miqdor', '')::numeric, nullif(q->>'miqdor', '') is not null
        from jsonb_array_elements(p_qatorlar) x
        cross join lateral jsonb_array_elements(case when jsonb_typeof(x->'qatorlar') = 'array' then x->'qatorlar' else '[]'::jsonb end) q
       where nullif(btrim(coalesce(x->>'nomi', '')), '') is not null;
  exception when invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('ok', false, 'code', 'QATOR_BOG_NOTOGRI');
  end;

  -- Bir material ichida bir qator ikki marta kelsa — birlashtiriladi (miqdorlar yig'iladi; biri bo'sh bo'lsa — bo'sh).
  create temp table if not exists _m29v2_b (nomi text, birligi text, qator_id bigint, miqdor numeric, miqdor_bor boolean) on commit drop;
  truncate _m29v2_b;
  insert into _m29v2_b
    select nomi, birligi, qator_id, case when bool_and(miqdor_bor) then sum(miqdor) end, bool_and(miqdor_bor)
      from _m29v2_bog where qator_id is not null group by 1, 2, 3;

  -- Tekshiruv (v1 chaqirilishidan OLDIN — xato bo'lsa ombor ham o'zgarmaydi).
  select jsonb_agg(e) into v_xato from (
    -- smeta qatori shu obyektniki va resurs qatori (bo'lim/ish emas). versiya: tarix — F-2 tarixidagi almashtirilgan qator ham bo'lishi mumkin.
    select jsonb_build_object('code', 'QATOR_BEGONA', 'nomi', b.nomi, 'qator_id', b.qator_id) e
      from _m29v2_b b left join public.t2_qator t on t.id = b.qator_id
     where t.id is null or t.obyekt_id is distinct from p_obyekt_id or coalesce(t.tur, '') in ('rz', 'bl')
    union all
    select jsonb_build_object('code', 'MATERIAL_YOQ', 'nomi', b.nomi)
      from (select distinct nomi, birligi from _m29v2_b) b
     where not exists (select 1 from _m29v2_mat m where m.nomi = b.nomi and m.birligi is not distinct from b.birligi)
    union all
    select jsonb_build_object('code', 'MIQDOR_NOTOGRI', 'nomi', b.nomi, 'qator_id', b.qator_id)
      from _m29v2_b b where b.miqdor_bor and b.miqdor <= 0
    union all
    -- qisman miqdor: bir qatorda bor, boshqasida yo'q — noaniq, rad.
    select jsonb_build_object('code', 'TAQSIM_QISMAN', 'nomi', g.nomi)
      from (select nomi, birligi from _m29v2_b group by 1, 2 having bool_or(miqdor_bor) and not bool_and(miqdor_bor)) g
    union all
    -- qo'lda taqsim yig'indisi chiqimga aynan teng (1e-6 aniqlik).
    select jsonb_build_object('code', 'TAQSIM_MOS_EMAS', 'nomi', m.nomi, 'chiqim', m.miqdor, 'taqsim', g.s)
      from (select nomi, birligi, sum(miqdor) s from _m29v2_b group by 1, 2 having bool_and(miqdor_bor)) g
      join _m29v2_mat m on m.nomi = g.nomi and m.birligi is not distinct from g.birligi
     where abs(g.s - m.miqdor) > 0.000001
  ) z;
  if v_xato is not null then return jsonb_build_object('ok', false, 'code', 'QATOR_BOG_XATO', 'xatolar', v_xato); end if;

  v1 := public.t2_m29_bajar_v1(p_actor_id, p_kompaniya_id, p_obyekt_id, p_davr, p_qatorlar, p_operation_id,
    p_manfiyga_ruxsat, p_trigger_bekor);
  if coalesce((v1->>'ok')::boolean, false) is not true then return v1; end if;
  v_hujjat := (v1->>'hujjat_id')::bigint;

  -- Bog'lanish: hujjat chiqimi (nomi + birlik) -> smeta qatori. Takror chaqiriqda (takror=true) mavjudlari qoladi.
  insert into public.t2_m29_chiqim_qator (kompaniya_id, obyekt_id, m29_hujjat_id, sklad_harakat_id, qator_id, ish_qator_id, miqdor, usul, kim)
    select p_kompaniya_id, p_obyekt_id, v_hujjat, h.id, b.qator_id, t.ota_id,
           case when g.n = 1 then h.obyomi when g.hammasi then b.miqdor end,
           case when g.n = 1 and not g.hammasi then 'yagona_qator' when g.hammasi then 'qolda' else 'taqsimlanmagan' end,
           p_actor_id
      from _m29v2_b b
      join (select nomi, birligi, count(*) n, bool_and(miqdor_bor) hammasi from _m29v2_b group by 1, 2) g
        on g.nomi = b.nomi and g.birligi is not distinct from b.birligi
      join public.t2_sklad_harakat h
        on h.m29_hujjat_id = v_hujjat and h.operatsiya = 'rasxod' and h.nomi = b.nomi and h.birligi is not distinct from b.birligi
      join public.t2_qator t on t.id = b.qator_id
    on conflict (sklad_harakat_id, qator_id) do nothing;
  get diagnostics v_bog = row_count;

  select count(*) into v_taqsimsiz from public.t2_m29_chiqim_qator where m29_hujjat_id = v_hujjat and usul = 'taqsimlanmagan';
  if v_bog > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'm29_chiqim_qator_bog', 'sklad', p_obyekt_id,
      format('hujjat_id=%s; bog=%s; taqsimlanmagan=%s; actor_id=%s', v_hujjat, v_bog, v_taqsimsiz, p_actor_id), 'actor:' || p_actor_id, null);
  end if;
  return v1 || jsonb_build_object('bog_soni', (select count(*) from public.t2_m29_chiqim_qator where m29_hujjat_id = v_hujjat),
    'taqsimlanmagan_soni', v_taqsimsiz);
end $function$;

comment on function public.t2_m29_bajar_v2(bigint, bigint, bigint, text, jsonb, uuid, boolean, boolean) is
  $c$M-29 bajarish + chiqimni smeta qatoriga bog'lash (material izi 1-bosqich). t2_m29_bajar_v1 o'zgarmagan holda ichida chaqiriladi. versiya: tarix — qator id bo'yicha tekshiriladi; M-29 normasi tasdiqlangan F-2 tarixidan keladi, unda almashtirilgan smeta versiyasi qatori ham bo'lishi mumkin.$c$;

create or replace function public.t2_m29_chiqim_izi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_davr text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_davr is not null and p_davr !~ '^\d{4}-\d{2}$' then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;

  with ch as (
    select h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.manba, h.m29_hujjat_id
      from public.t2_sklad_harakat h
     where h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id and h.operatsiya = 'rasxod'
       and coalesce(h.holat, 'faol') = 'faol' and (p_davr is null or to_char(h.sana, 'YYYY-MM') = p_davr)
  ), b as (
    select c.sklad_harakat_id, jsonb_agg(jsonb_build_object(
             'qator_id', c.qator_id, 'kod', t.kod, 'nom', t.nom, 'birlik', t.birlik,
             'ish_qator_id', c.ish_qator_id, 'ish_kod', i.kod, 'ish_nom', i.nom,
             'miqdor', c.miqdor, 'usul', c.usul) order by c.qator_id) qatorlar,
           bool_or(c.usul = 'taqsimlanmagan') taqsimsiz
      from public.t2_m29_chiqim_qator c
      join ch on ch.id = c.sklad_harakat_id
      join public.t2_qator t on t.id = c.qator_id
      left join public.t2_qator i on i.id = c.ish_qator_id
     group by c.sklad_harakat_id
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'davr', p_davr,
    'jami', jsonb_build_object(
      'chiqim_soni', count(*),
      'boglangan', count(*) filter (where b.qatorlar is not null),
      'boglanmagan', count(*) filter (where b.qatorlar is null),
      'taqsimlanmagan', count(*) filter (where b.taqsimsiz)),
    'chiqimlar', coalesce(jsonb_agg(jsonb_build_object(
      'sklad_harakat_id', ch.id, 'sana', ch.sana, 'nomi', ch.nomi, 'birligi', ch.birligi, 'miqdor', ch.obyomi,
      'manba', ch.manba, 'm29_hujjat_id', ch.m29_hujjat_id, 'qatorlar', coalesce(b.qatorlar, '[]'::jsonb)) order by ch.sana, ch.nomi), '[]'::jsonb))
    into v
    from ch left join b on b.sklad_harakat_id = ch.id;
  return v;
end $function$;

comment on function public.t2_m29_chiqim_izi_v1(bigint, bigint, bigint, text) is
  $c$Material izi (o'qish): obyekt chiqimlari va har biri qaysi smeta qatori/ishiga ketgani; bog'lanmagan va taqsimlanmagan chiqimlar soni. versiya: tarix — bog'langan qatorlar id bo'yicha ko'rsatiladi (eski versiya qatori ham tarix sifatida). stable: /api/sb GET orqali chaqiriladi (yozmaydi).$c$;

revoke all on function public.t2_m29_bajar_v2(bigint, bigint, bigint, text, jsonb, uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.t2_m29_bajar_v2(bigint, bigint, bigint, text, jsonb, uuid, boolean, boolean) to service_role;
revoke all on function public.t2_m29_chiqim_izi_v1(bigint, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.t2_m29_chiqim_izi_v1(bigint, bigint, bigint, text) to service_role;
