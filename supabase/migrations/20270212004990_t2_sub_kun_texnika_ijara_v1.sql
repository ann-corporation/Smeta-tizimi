-- 20270212004990_t2_sub_kun_texnika_ijara_v1  (Quruvchi tomoni: subpudratchi kunlik fakti PTO qarori + texnika ijarasi)
-- QO'LLANMAYDI (egasi tasdiqlaydi). Prodga yozuv YO'Q. Forward-only: BEGIN/COMMIT yo'q. Kompaniya 17 ga tegilmaydi.
--
-- A. SUBPUDRATCHI KUNLIK FAKTI (mavjud: t2_sub_topshiriq -> t2_sub_akt_qator.kunlik -> t2_sub_akt_qaror_v1 -> t2_fakt_yoz_v2).
--    Yangi PARALLEL fakt jadvali YO'Q: fakt faqat mavjud t2_sub_akt_qaror_v1 orqali (t2_fakt_yoz_v2) yoziladi, akt summasi o'zgarmaydi.
--    1) t2_sub_kun_hisobot_v1   - bitta chaqiruv: oy akti (qoralama) va qator o'zi hosil bo'ladi + kunlik yozuv (mavjud yozuvchilar chaqiriladi).
--    2) t2_sub_kun_qaror_v1     - bosh pudratchi PTO'si HAR BIR kunlik yozuvni qabul/rad qiladi (maker != checker). Qaror: t2_sub_kun_qaror.
--    3) t2_sub_kun_navbat_v1    - ikki tomon: yozuvlar + qaror holati (ro'yxat yoki bitta akt).
--    4) t2_sub_akt_qabulli_kunlikdan_v1 - akt qatori hajmi = FAQAT qabul qilingan kunlik yozuvlar yig'indisi.
--    5) trigger _t2_sub_akt_kun_qorovul - kunlik yozuvli qator aktda hajm qabul qilingan yig'indiga teng bo'lmasa akt yuborilmaydi
--       (kunliksiz, qo'lda kiritilgan qatorlar - eski oqim - o'zgarmaydi).
--    6) t2_sub_oy_xulosa_v1     - oylik sub-akt xulosasi (subpudratchi bo'yicha): yozuv holatlari + summa (QQS siz, yagona yaxlitlash).
-- B. TEXNIKA IJARASI (yangi: t2_texnika_ijara / _kun / _akt). Egasi - taklif qilingan tomon (t2_tomon_aloqa, egasi roli 'texnika_ijarachi'),
--    yoki o'z kompaniyasi. Kunlik soat jurnali -> prorab imzosi (maker != checker) -> oylik ijara akti (stavka x soat/smena/kun).
--    Pul: yagona yaxlitlash _t2_pul_yaxlit_v1; QQS siz; moliya/xarajat jadvallariga YOZILMAYDI.
-- Hamma RPC faqat service_role (shlyuz functions/api/tomon.ts). NULL = noma'lum (0 emas).

-- ============================ A. SUBPUDRATCHI ============================
create table if not exists public.t2_sub_kun_qaror (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  sub_akt_qator_id bigint not null references public.t2_sub_akt_qator(id) on delete cascade,
  kun_operation_id uuid not null,
  qaror text not null check (qaror in ('qabul', 'rad')),
  sabab text check (sabab is null or length(sabab) <= 500),
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  unique (sub_akt_qator_id, kun_operation_id)
);
comment on table public.t2_sub_kun_qaror is 'Bosh pudratchi PTO qarori: subpudratchi kunlik yozuvi (t2_sub_akt_qator.kunlik[].operation_id) qabul yoki rad. Qaror yo''q = kutilmoqda.';
create index if not exists t2_sub_kun_qaror_kompaniya_idx on public.t2_sub_kun_qaror (kompaniya_id);
alter table public.t2_sub_kun_qaror enable row level security;
revoke all on table public.t2_sub_kun_qaror from public, anon, authenticated;

-- 1. Subpudratchi: kunlik hisobot (oy akti va qator o'zi hosil bo'ladi). Xato bo'lsa HECH NARSA qolmaydi (ichki blok orqaga qaytariladi).
create or replace function public.t2_sub_kun_hisobot_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_topshiriq_id bigint, p_sana date, p_hajm numeric, p_izoh text, p_foto_idlar jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t public.t2_sub_topshiriq; a public.t2_sub_akt; v_oy date; v_q jsonb; v_r jsonb; v_qid bigint; v_akt bigint; v_yangi boolean;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'fakt');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK', 'error', 'Sana kerak'); end if;
  if p_hajm is null or p_hajm <= 0 then return jsonb_build_object('ok', false, 'code', 'HAJM', 'error', 'Hajm musbat son bo''lishi kerak'); end if;
  select * into t from public.t2_sub_topshiriq where id = p_topshiriq_id and sub_kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Topshiriq topilmadi'); end if;
  if t.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'TOPSHIRIQ_BEKOR', 'error', 'Topshiriq bekor qilingan'); end if;
  v_oy := date_trunc('month', p_sana)::date;
  select * into a from public.t2_sub_akt
   where sub_kompaniya_id = p_kompaniya_id and aloqa_id = t.aloqa_id and obyekt_id = t.obyekt_id and oy = v_oy and holat <> 'bekor'
   order by id desc limit 1;
  v_yangi := not found;
  if not v_yangi then
    if exists (select 1 from public.t2_sub_akt_qator l, jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
                where l.sub_akt_id = a.id and e->>'operation_id' = p_operation_id::text) then
      return jsonb_build_object('ok', true, 'sub_akt_id', a.id, 'qayta', true);
    end if;
    if a.holat not in ('qoralama', 'tuzatish') then
      return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu oyning akti yuborilgan yoki qabul qilingan - kunlik yozib bo''lmaydi');
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('topshiriq_id', l.topshiriq_id, 'hajm', l.hajm, 'izoh', l.izoh) order by l.id), '[]'::jsonb)
      into v_q from public.t2_sub_akt_qator l where l.sub_akt_id = a.id;
  else
    v_q := '[]'::jsonb;
  end if;
  if not exists (select 1 from jsonb_array_elements(v_q) e where (e->>'topshiriq_id')::bigint = p_topshiriq_id) then
    v_q := v_q || jsonb_build_array(jsonb_build_object('topshiriq_id', p_topshiriq_id, 'hajm', p_hajm));
  end if;
  begin
    v_r := public.t2_sub_akt_yoz_v1(p_actor_id, p_kompaniya_id, t.aloqa_id, t.obyekt_id, v_oy, v_q, case when v_yangi then null else a.id end,
                                    null, null, md5('sub_kun_akt:' || p_operation_id::text)::uuid);
    if not coalesce((v_r->>'ok')::boolean, false) then raise exception using errcode = 'SK001', message = v_r::text; end if;
    v_akt := (v_r->>'id')::bigint;
    select id into v_qid from public.t2_sub_akt_qator where sub_akt_id = v_akt and topshiriq_id = p_topshiriq_id;
    v_r := public.t2_sub_kunlik_yoz_v1(p_actor_id, p_kompaniya_id, v_qid, p_sana, p_hajm, p_izoh, p_foto_idlar, p_operation_id);
    if not coalesce((v_r->>'ok')::boolean, false) then raise exception using errcode = 'SK001', message = v_r::text; end if;
  exception when sqlstate 'SK001' then
    return sqlerrm::jsonb;
  end;
  return jsonb_build_object('ok', true, 'sub_akt_id', v_akt, 'qator_id', v_qid, 'yangi_akt', v_yangi, 'qayta', coalesce((v_r->>'qayta')::boolean, false));
end $$;
comment on function public.t2_sub_kun_hisobot_v1(bigint, bigint, bigint, date, numeric, text, jsonb, uuid) is
  'versiya: tarix - subpudratchi kunlik hisoboti: oy akti (qoralama) + qator + kunlik yozuv mavjud RPC lar orqali; xato bo''lsa orqaga qaytariladi. Pul hisoblanmaydi.';

-- 2. Bosh pudratchi PTO'si: har bir kunlik yozuvga qaror (qabul / rad). Faqat qoralama/tuzatishdagi aktda; yozuvchi o'zi qaror chiqarolmaydi.
create or replace function public.t2_sub_kun_qaror_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_qator_id bigint, p_kun_operation_id uuid, p_qaror text, p_sabab text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.t2_sub_akt_qator; a public.t2_sub_akt; e jsonb; v_old text; v_sabab text;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_qaror is null or p_qaror not in ('qabul', 'rad') then
    return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI', 'error', 'qaror: qabul | rad');
  end if;
  select * into l from public.t2_sub_akt_qator where id = p_qator_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt qatori topilmadi'); end if;
  select * into a from public.t2_sub_akt where id = l.sub_akt_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.holat not in ('qoralama', 'tuzatish') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat qoralama yoki tuzatishdagi aktning kunlik yozuvlariga qaror beriladi');
  end if;
  if not exists (select 1 from public.t2_tomon_aloqa where id = a.aloqa_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Aloqa faol emas');
  end if;
  select x into e from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) x where x->>'operation_id' = p_kun_operation_id::text;
  if e is null then return jsonb_build_object('ok', false, 'code', 'KUN_YOQ', 'error', 'Kunlik yozuv topilmadi'); end if;
  if jsonb_typeof(e->'hajm') is distinct from 'number' then
    return jsonb_build_object('ok', false, 'code', 'HAJMSIZ', 'error', 'Hajmsiz yozuv (faqat dalil) - qaror kerak emas');
  end if;
  if (e->>'actor_id')::bigint = p_actor_id then
    return jsonb_build_object('ok', false, 'code', 'MAKER_CHECKER', 'error', 'Yozuvni kiritgan odam unga qaror bera olmaydi');
  end if;
  v_sabab := nullif(btrim(coalesce(p_sabab, '')), '');
  if p_qaror = 'rad' and length(coalesce(v_sabab, '')) < 3 then
    return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Rad etish sababini yozing');
  end if;
  select qaror into v_old from public.t2_sub_kun_qaror where sub_akt_qator_id = l.id and kun_operation_id = p_kun_operation_id;
  if v_old = p_qaror then return jsonb_build_object('ok', true, 'qaror', p_qaror, 'qayta', true); end if;
  insert into public.t2_sub_kun_qaror (kompaniya_id, sub_akt_qator_id, kun_operation_id, qaror, sabab, actor_id)
  values (p_kompaniya_id, l.id, p_kun_operation_id, p_qaror, case when p_qaror = 'rad' then v_sabab end, p_actor_id)
  on conflict (sub_akt_qator_id, kun_operation_id) do update
    set qaror = excluded.qaror, sabab = excluded.sabab, actor_id = excluded.actor_id, yaratildi = now();
  perform public.t2_audit_yoz(p_kompaniya_id, 'sub_kun_qaror', 'sub_akt', a.obyekt_id,
    format('sub_akt_id=%s qator=%s sana=%s qaror=%s', a.id, l.id, e->>'sana', p_qaror), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'qaror', p_qaror, 'sub_akt_id', a.id);
end $$;

-- 3. Ikki tomon: navbat. p_sub_akt_id NULL -> ochiq (qoralama/tuzatish) aktlar ro'yxati; berilsa - shu aktning yozuvlari va qarorlari.
create or replace function public.t2_sub_kun_navbat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sub_akt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_sub_akt; v jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_sub_akt_id is null then
    select coalesce(jsonb_agg(z.r order by z.oy desc, z.id desc), '[]'::jsonb) into v from (
      select s.id, s.oy, jsonb_build_object(
        'sub_akt_id', s.id, 'oy', s.oy, 'holat', s.holat, 'obyekt_id', s.obyekt_id, 'obyekt_nom', o.nom,
        'sub_nom', ks.nom, 'gc_nom', kg.nom, 'tomon', case when s.sub_kompaniya_id = p_kompaniya_id then 'sub' else 'bosh_pudratchi' end,
        'kutilmoqda', c.kut, 'qabul', c.qab, 'rad', c.rad) as r
        from public.t2_sub_akt s
        join public.t2_obyekt o on o.id = s.obyekt_id
        join public.t2_kompaniya ks on ks.id = s.sub_kompaniya_id
        join public.t2_kompaniya kg on kg.id = s.kompaniya_id
        cross join lateral (
          select count(*) filter (where q.id is null) as kut, count(*) filter (where q.qaror = 'qabul') as qab, count(*) filter (where q.qaror = 'rad') as rad
            from public.t2_sub_akt_qator l
            cross join lateral jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
            left join public.t2_sub_kun_qaror q on q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id'
           where l.sub_akt_id = s.id and jsonb_typeof(e->'hajm') = 'number') c
       where s.holat in ('qoralama', 'tuzatish')
         and (s.kompaniya_id = p_kompaniya_id
              or (s.sub_kompaniya_id = p_kompaniya_id and public.t2_tomon_ruxsat_bor(p_kompaniya_id, s.kompaniya_id, 'sub_ish', 'korish', s.obyekt_id)))
       order by s.oy desc, s.id desc limit 200) z;
    return jsonb_build_object('ok', true, 'aktlar', v);
  end if;
  select * into a from public.t2_sub_akt where id = p_sub_akt_id and (sub_kompaniya_id = p_kompaniya_id or kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.sub_kompaniya_id = p_kompaniya_id and not public.t2_tomon_ruxsat_bor(p_kompaniya_id, a.kompaniya_id, 'sub_ish', 'korish', a.obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Bu obyektdagi ishlar sizga ochilmagan');
  end if;
  select coalesce(jsonb_agg(r order by (r->>'tartib')::numeric nulls last, (r->>'id')::bigint), '[]'::jsonb) into v from (
    select jsonb_build_object('id', l.id, 'topshiriq_id', l.topshiriq_id, 'tartib', q0.tartib, 'kod', q0.kod, 'nom', q0.nom, 'birlik', q0.birlik,
      'akt_hajm', l.hajm,
      'kunlar', coalesce((
        select jsonb_agg(jsonb_build_object('operation_id', e->>'operation_id', 'sana', e->>'sana', 'hajm', e->'hajm', 'izoh', e->'izoh',
          'qaror', coalesce(q.qaror, case when jsonb_typeof(e->'hajm') = 'number' then 'kutilmoqda' else 'dalil' end), 'sabab', q.sabab) order by e->>'sana', e->>'yozildi')
          from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
          left join public.t2_sub_kun_qaror q on q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id'), '[]'::jsonb),
      'qabul_jami', (select sum((e->>'hajm')::numeric) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
                      join public.t2_sub_kun_qaror q on q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id' and q.qaror = 'qabul'
                     where jsonb_typeof(e->'hajm') = 'number')) as r
      from public.t2_sub_akt_qator l
      join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
      join public.t2_qator q0 on q0.id = t.qator_id
     where l.sub_akt_id = a.id) z;
  return jsonb_build_object('ok', true, 'sub_akt_id', a.id, 'holat', a.holat, 'oy', a.oy, 'obyekt_id', a.obyekt_id,
    'tomon', case when a.sub_kompaniya_id = p_kompaniya_id then 'sub' else 'bosh_pudratchi' end, 'qatorlar', v);
end $$;
comment on function public.t2_sub_kun_navbat_v1(bigint, bigint, bigint) is
  'versiya: tarix - topshirilgan qator nomi/birligi id bo''yicha; smeta narxi/summasi chiqmaydi. qaror: kutilmoqda | qabul | rad | dalil (hajmsiz).';

-- 4. Subpudratchi: akt qatori hajmi = FAQAT qabul qilingan kunlik yozuvlar yig'indisi. Kutilayotgan yozuv bo'lsa - rad.
--    Qabul qilingani yo'q qator: p_bosh_olib_tashla=true bo'lsa aktdan chiqariladi, aks holda QABUL_YOQ.
create or replace function public.t2_sub_akt_qabulli_kunlikdan_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sub_akt_id bigint, p_bosh_olib_tashla boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_sub_akt; v_gc bigint; v_kut jsonb; v_bosh jsonb; v_ortiq jsonb; v_n integer; v_olindi integer := 0;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'fakt');
  select * into a from public.t2_sub_akt where id = p_sub_akt_id and sub_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.holat not in ('qoralama', 'tuzatish') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat qoralama yoki tuzatishdagi aktni to''ldirish mumkin');
  end if;
  v_gc := public._t2_sub_qarshi_gc(a.aloqa_id, p_kompaniya_id);
  if v_gc is null or v_gc <> a.kompaniya_id then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Faol subpudrat aloqasi topilmadi'); end if;
  if not public.t2_tomon_ruxsat_bor(p_kompaniya_id, a.kompaniya_id, 'sub_ish', 'korish', a.obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Bu obyektdagi ishlar sizga ochilmagan');
  end if;

  drop table if exists _t2_sub_qk;
  create temp table _t2_sub_qk on commit drop as
  select l.id, l.hajm as eski, t.hajm as t_hajm, public._t2_sub_ishlatilgan(t.id, a.id) as ishlatilgan,
         (select count(*) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e where jsonb_typeof(e->'hajm') = 'number') as hajmli,
         (select count(*) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
           where jsonb_typeof(e->'hajm') = 'number'
             and not exists (select 1 from public.t2_sub_kun_qaror q where q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id')) as kutilmoqda,
         (select sum((e->>'hajm')::numeric) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
           join public.t2_sub_kun_qaror q on q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id' and q.qaror = 'qabul'
          where jsonb_typeof(e->'hajm') = 'number') as qabul
    from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
   where l.sub_akt_id = a.id;

  select jsonb_agg(h.id order by h.id) into v_kut from _t2_sub_qk h where h.kutilmoqda > 0;
  if v_kut is not null then
    return jsonb_build_object('ok', false, 'code', 'KUTILMOQDA', 'error', 'Ba''zi kunlik yozuvlarga PTO qarori hali yo''q', 'qatorlar', v_kut);
  end if;
  select jsonb_agg(h.id order by h.id) into v_bosh from _t2_sub_qk h where h.hajmli > 0 and h.qabul is null;
  if v_bosh is not null and not coalesce(p_bosh_olib_tashla, false) then
    return jsonb_build_object('ok', false, 'code', 'QABUL_YOQ', 'error', 'Ba''zi qatorlarda qabul qilingan kunlik yozuv yo''q', 'qatorlar', v_bosh);
  end if;
  select jsonb_agg(h.id order by h.id) into v_ortiq from _t2_sub_qk h where h.qabul is not null and h.qabul > h.t_hajm - h.ishlatilgan + 0.000001;
  if v_ortiq is not null then
    return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ', 'error', 'Qabul qilingan yig''indi topshirilgan hajmdan oshadi', 'qatorlar', v_ortiq);
  end if;

  if v_bosh is not null then
    delete from public.t2_sub_akt_qator l using _t2_sub_qk h where l.id = h.id and h.hajmli > 0 and h.qabul is null;
    get diagnostics v_olindi = row_count;
  end if;
  update public.t2_sub_akt_qator l set hajm = h.qabul from _t2_sub_qk h
   where l.id = h.id and h.qabul is not null and l.hajm is distinct from h.qabul;
  get diagnostics v_n = row_count;
  if v_n > 0 or v_olindi > 0 then
    update public.t2_sub_akt set versiya = versiya + 1, yangilandi = now() where id = a.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'sub_akt_qabulli_kunlikdan', 'sub_akt', a.obyekt_id,
      format('sub_akt_id=%s yangilandi=%s olindi=%s', a.id, v_n, v_olindi), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'id', a.id, 'yangilandi', v_n, 'olib_tashlandi', v_olindi,
    'qator_soni', (select count(*) from public.t2_sub_akt_qator where sub_akt_id = a.id));
end $$;

-- 5. Qorovul: kunlik yozuvli qator bo'yicha akt yuborilishi uchun hajm = qabul qilingan yig'indi va kutilayotgan yozuv yo'q.
create or replace function public._t2_sub_akt_kun_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_bad bigint;
begin
  if new.holat = 'yuborilgan' and old.holat is distinct from 'yuborilgan' then
    select l.id into v_bad
      from public.t2_sub_akt_qator l
     where l.sub_akt_id = new.id
       and exists (select 1 from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e where jsonb_typeof(e->'hajm') = 'number')
       and (exists (select 1 from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
                     where jsonb_typeof(e->'hajm') = 'number'
                       and not exists (select 1 from public.t2_sub_kun_qaror q where q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id'))
            or l.hajm is distinct from (select sum((e->>'hajm')::numeric) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
                                          join public.t2_sub_kun_qaror q on q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id' and q.qaror = 'qabul'
                                         where jsonb_typeof(e->'hajm') = 'number'))
     limit 1;
    if v_bad is not null then
      raise exception 'SUB_KUN_QABUL_KERAK: kunlik yozuvlar PTO tomonidan qabul qilinmagan yoki hajm qabul yig''indisiga teng emas (qator %)', v_bad using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function public._t2_sub_akt_kun_qorovul() from public, anon, authenticated;
drop trigger if exists t2_sub_akt_kun_qorovul on public.t2_sub_akt;
create trigger t2_sub_akt_kun_qorovul before update of holat on public.t2_sub_akt
  for each row execute function public._t2_sub_akt_kun_qorovul();

-- 6. Oylik sub-akt xulosasi (subpudratchi bo'yicha). Summa = sum(akt hajmi x narx), QQS siz, bitta yaxlitlash; narx noma'lum bo'lsa NULL (0 emas).
create or replace function public.t2_sub_oy_xulosa_v1(p_actor_id bigint, p_kompaniya_id bigint, p_oy date default null, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_oy date := date_trunc('month', coalesce(p_oy, current_date))::date; v_akt jsonb; v_sub jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(z.r order by z.sub_nom, z.id), '[]'::jsonb) into v_akt from (
    select s.id, ks.nom as sub_nom, jsonb_build_object(
      'sub_akt_id', s.id, 'sub_kompaniya_id', s.sub_kompaniya_id, 'sub_nom', ks.nom, 'gc_nom', kg.nom, 'obyekt_id', s.obyekt_id, 'obyekt_nom', o.nom,
      'oy', s.oy, 'holat', s.holat, 'qator_soni', c.qator_soni,
      'kunlik_soni', k.jami, 'kutilmoqda', k.kut, 'qabul', k.qab, 'rad', k.rad,
      'summa_qqs_siz', case when c.qator_soni > 0 and not c.narxsiz then public._t2_pul_yaxlit_v1(c.summa) end,
      'narxsiz_qator', c.narxsiz_soni) as r
      from public.t2_sub_akt s
      join public.t2_obyekt o on o.id = s.obyekt_id
      join public.t2_kompaniya ks on ks.id = s.sub_kompaniya_id
      join public.t2_kompaniya kg on kg.id = s.kompaniya_id
      cross join lateral (
        select count(*) as qator_soni, coalesce(bool_or(coalesce(l.narx, t.narx) is null), false) as narxsiz,
               count(*) filter (where coalesce(l.narx, t.narx) is null) as narxsiz_soni, sum(l.hajm * coalesce(l.narx, t.narx)) as summa
          from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id where l.sub_akt_id = s.id) c
      cross join lateral (
        select count(*) filter (where jsonb_typeof(e->'hajm') = 'number') as jami,
               count(*) filter (where jsonb_typeof(e->'hajm') = 'number' and q.id is null) as kut,
               count(*) filter (where q.qaror = 'qabul') as qab, count(*) filter (where q.qaror = 'rad') as rad
          from public.t2_sub_akt_qator l
          cross join lateral jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e
          left join public.t2_sub_kun_qaror q on q.sub_akt_qator_id = l.id and q.kun_operation_id::text = e->>'operation_id'
         where l.sub_akt_id = s.id) k
     where s.oy = v_oy and s.holat <> 'bekor' and (p_obyekt_id is null or s.obyekt_id = p_obyekt_id)
       and (s.kompaniya_id = p_kompaniya_id
            or (s.sub_kompaniya_id = p_kompaniya_id and public.t2_tomon_ruxsat_bor(p_kompaniya_id, s.kompaniya_id, 'sub_ish', 'korish', s.obyekt_id)))) z;
  select coalesce(jsonb_agg(jsonb_build_object(
      'sub_kompaniya_id', g.sk, 'sub_nom', g.sn, 'akt_soni', g.n, 'kutilmoqda', g.kut, 'qabul', g.qab, 'rad', g.rad,
      'summa_qqs_siz', case when g.narxsiz then null else public._t2_pul_yaxlit_v1(g.summa) end) order by g.sn), '[]'::jsonb) into v_sub
    from (
      select (r->>'sub_kompaniya_id')::bigint as sk, max(r->>'sub_nom') as sn, count(*) as n,
             sum((r->>'kutilmoqda')::int) as kut, sum((r->>'qabul')::int) as qab, sum((r->>'rad')::int) as rad,
             sum((r->>'summa_qqs_siz')::numeric) as summa, bool_or(r->>'summa_qqs_siz' is null) as narxsiz
        from jsonb_array_elements(v_akt) r group by (r->>'sub_kompaniya_id')::bigint) g;
  return jsonb_build_object('ok', true, 'oy', v_oy, 'aktlar', v_akt, 'subpudratchilar', v_sub);
end $$;
comment on function public.t2_sub_oy_xulosa_v1(bigint, bigint, date, bigint) is
  'versiya: texnik - oylik sub-akt xulosasi: yozuv holatlari + summa (QQS siz, kelishilgan narx, bitta yaxlitlash). Smeta narxi chiqmaydi; narxsiz = NULL.';

-- ============================ B. TEXNIKA IJARASI ============================
create table if not exists public.t2_texnika_ijara (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),            -- ijarachi (buyurtma beruvchi, obyekt egasi)
  egasi_kompaniya_id bigint not null references public.t2_kompaniya(id),      -- texnika egasi (taklif qilingan tomon yoki o'zi)
  aloqa_id bigint references public.t2_tomon_aloqa(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  mashina_id bigint references public.t2_tr_mashina(id),
  mashina_nom text not null check (length(btrim(mashina_nom)) between 2 and 120),
  davlat_raqami text check (davlat_raqami is null or length(davlat_raqami) <= 30),
  tarif_birlik text not null check (tarif_birlik in ('soat', 'smena', 'kun')),
  narx numeric not null check (narx >= 0),                                    -- QQS siz, tarif birligi uchun
  smena_soat numeric not null default 8 check (smena_soat > 0 and smena_soat <= 24),
  qqs_foiz numeric not null default 12 check (qqs_foiz >= 0 and qqs_foiz <= 100),
  boshlanish date not null,
  tugash date,
  holat text not null default 'faol' check (holat in ('faol', 'yopilgan', 'bekor')),
  versiya integer not null default 1,
  operation_id uuid,
  kim_actor bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  check (tugash is null or tugash >= boshlanish),
  check (egasi_kompaniya_id = kompaniya_id or aloqa_id is not null)
);
comment on table public.t2_texnika_ijara is 'Texnika ijarasi buyurtmasi: mashina + obyekt + stavka (soat/smena/kun, QQS siz). Egasi - t2_tomon_aloqa (rol texnika_ijarachi) bilan taklif qilingan tomon yoki o''z kompaniyasi.';
create unique index if not exists t2_texnika_ijara_operation_uq on public.t2_texnika_ijara (kompaniya_id, operation_id) where operation_id is not null;
create index if not exists t2_texnika_ijara_kompaniya_idx on public.t2_texnika_ijara (kompaniya_id, holat);
create index if not exists t2_texnika_ijara_egasi_idx on public.t2_texnika_ijara (egasi_kompaniya_id, holat);
create index if not exists t2_texnika_ijara_obyekt_idx on public.t2_texnika_ijara (obyekt_id);

create table if not exists public.t2_texnika_ijara_kun (
  id bigint generated always as identity primary key,
  ijara_id bigint not null references public.t2_texnika_ijara(id) on delete cascade,
  sana date not null,
  soat numeric(5, 2) not null check (soat > 0 and soat <= 24),
  izoh text check (izoh is null or length(izoh) <= 300),
  yozgan_actor bigint not null,
  yozgan_kompaniya_id bigint not null references public.t2_kompaniya(id),
  yozildi timestamptz not null default now(),
  imzolagan_actor bigint,
  imzolandi timestamptz,
  operation_id uuid not null,
  unique (ijara_id, sana),
  check ((imzolagan_actor is null) = (imzolandi is null))
);
comment on table public.t2_texnika_ijara_kun is 'Kunlik ish soati jurnali; ijarachi prorabi imzolaydi (imzolagan_actor). Imzolangan kun o''zgarmaydi.';
create index if not exists t2_texnika_ijara_kun_op_idx on public.t2_texnika_ijara_kun (ijara_id, operation_id);

create table if not exists public.t2_texnika_ijara_akt (
  id bigint generated always as identity primary key,
  ijara_id bigint not null references public.t2_texnika_ijara(id) on delete cascade,
  oy date not null check (extract(day from oy) = 1),
  soat_jami numeric(10, 2) not null,
  kunlar integer not null,
  miqdor numeric(14, 4) not null,                  -- tarif birligidagi miqdor (soat / smena / kun)
  tarif_birlik text not null,
  narx numeric not null,                           -- yuborish paytidagi stavka nusxasi (QQS siz)
  summa numeric not null,                          -- QQS siz, yaxlitlangan (stavka x miqdor)
  qqs_foiz numeric not null,
  holat text not null default 'qoralama' check (holat in ('qoralama', 'yuborilgan', 'qabul', 'tuzatish')),
  yuborgan_actor bigint,
  qaror_actor bigint,
  qaror_izoh text check (qaror_izoh is null or length(qaror_izoh) <= 1000),
  versiya integer not null default 1,
  kim_actor bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  unique (ijara_id, oy)
);
comment on table public.t2_texnika_ijara_akt is 'Oylik ijara akti: imzolangan kunlar bo''yicha jami soat va summa (stavka x miqdor, QQS siz). qoralama -> yuborilgan (egasi) -> qabul | tuzatish (ijarachi).';
alter table public.t2_texnika_ijara enable row level security;
alter table public.t2_texnika_ijara_kun enable row level security;
alter table public.t2_texnika_ijara_akt enable row level security;
revoke all on table public.t2_texnika_ijara, public.t2_texnika_ijara_kun, public.t2_texnika_ijara_akt from public, anon, authenticated;

create or replace function public._t2_texnika_ijara_rol_ok(p_rol text, p_amal text) returns boolean
language sql immutable as $$
  select case p_amal
    when 'boshqarish' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto')
    when 'imzo' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'prorab', 'master')
    when 'yozish' then p_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'prorab', 'master', 'brigadir', 'usta', 'haydovchi', 'operator')
    when 'korish' then p_rol is not null
    else false end
$$;

create or replace function public._t2_texnika_ijara_azo(p_actor_id bigint, p_kompaniya_id bigint, p_amal text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_texnika_ijara_rol_ok(v_rol, p_amal) then
    raise exception 'TOMON_ROL_YETARLI_EMAS: % roli "%" amalini bajara olmaydi', v_rol, p_amal using errcode = '42501';
  end if;
  return v_rol;
end $$;

-- Hisob: faqat IMZOLANGAN kunlar. Pul = stavka x miqdor, yagona yaxlitlash (_t2_pul_yaxlit_v1), QQS siz.
create or replace function public._t2_texnika_ijara_hisob(p_ijara_id bigint, p_oy date)
returns table (soat numeric, kunlar integer, miqdor numeric, summa numeric, imzosiz integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(k.soat) filter (where k.imzolandi is not null), 0),
         (count(*) filter (where k.imzolandi is not null))::integer,
         case i.tarif_birlik
           when 'soat' then coalesce(sum(k.soat) filter (where k.imzolandi is not null), 0)
           when 'smena' then coalesce(sum(k.soat) filter (where k.imzolandi is not null), 0) / i.smena_soat
           else (count(*) filter (where k.imzolandi is not null))::numeric end,
         public._t2_pul_yaxlit_v1(case i.tarif_birlik
           when 'soat' then i.narx * coalesce(sum(k.soat) filter (where k.imzolandi is not null), 0)
           when 'smena' then i.narx * coalesce(sum(k.soat) filter (where k.imzolandi is not null), 0) / i.smena_soat
           else i.narx * (count(*) filter (where k.imzolandi is not null))::numeric end),
         (count(*) filter (where k.imzolandi is null))::integer
    from public.t2_texnika_ijara i
    left join public.t2_texnika_ijara_kun k on k.ijara_id = i.id and k.sana >= p_oy and k.sana < (p_oy + interval '1 month')::date
   where i.id = p_ijara_id
   group by i.id
$$;

-- Tomon aloqasi: faol, ikki kompaniya orasida, egasi tomoni roli 'texnika_ijarachi'.
create or replace function public._t2_texnika_ijara_aloqa_ok(p_aloqa_id bigint, p_ijarachi bigint, p_egasi bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_tomon_aloqa a
                  where a.id = p_aloqa_id and a.holat = 'faol'
                    and ((a.taklif_kompaniya_id = p_ijarachi and a.qabul_kompaniya_id = p_egasi and lower(a.qabul_rol) = 'texnika_ijarachi')
                      or (a.qabul_kompaniya_id = p_ijarachi and a.taklif_kompaniya_id = p_egasi and lower(a.taklif_rol) = 'texnika_ijarachi')))
$$;

-- B1. Buyurtma yaratish (ijarachi kompaniya, PTO/boshqaruv). Idempotent: operation_id.
create or replace function public.t2_texnika_ijara_yarat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_egasi_kompaniya_id bigint, p_aloqa_id bigint, p_mashina_id bigint,
  p_mashina_nom text, p_davlat_raqami text, p_tarif_birlik text, p_narx numeric, p_smena_soat numeric, p_qqs_foiz numeric,
  p_boshlanish date, p_tugash date, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint; v_nom text; v_egasi bigint := coalesce(p_egasi_kompaniya_id, p_kompaniya_id);
begin
  perform public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select id into v_id from public.t2_texnika_ijara where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_id, 'qayta', true); end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'error', 'Obyekt topilmadi');
  end if;
  if v_egasi <> p_kompaniya_id and not public._t2_texnika_ijara_aloqa_ok(p_aloqa_id, p_kompaniya_id, v_egasi) then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Texnika egasi bilan faol aloqa topilmadi (egasi roli: texnika_ijarachi)');
  end if;
  if p_tarif_birlik is null or p_tarif_birlik not in ('soat', 'smena', 'kun') then
    return jsonb_build_object('ok', false, 'code', 'TARIF_NOTOGRI', 'error', 'tarif: soat | smena | kun');
  end if;
  if p_narx is null or p_narx < 0 then return jsonb_build_object('ok', false, 'code', 'NARX', 'error', 'Stavka kerak (0 yoki ortiq, QQS siz)'); end if;
  if p_boshlanish is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK', 'error', 'Boshlanish sanasi kerak'); end if;
  if p_tugash is not null and p_tugash < p_boshlanish then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Tugash sanasi boshlanishdan oldin'); end if;
  v_nom := nullif(btrim(coalesce(p_mashina_nom, '')), '');
  if p_mashina_id is not null then
    select coalesce(v_nom, nomi) into v_nom from public.t2_tr_mashina where id = p_mashina_id and kompaniya_id = v_egasi;
    if not found then return jsonb_build_object('ok', false, 'code', 'MASHINA_BEGONA', 'error', 'Mashina egasining parkida topilmadi'); end if;
  end if;
  if v_nom is null or length(v_nom) < 2 then return jsonb_build_object('ok', false, 'code', 'MASHINA_KERAK', 'error', 'Mashina nomi kerak'); end if;
  insert into public.t2_texnika_ijara (kompaniya_id, egasi_kompaniya_id, aloqa_id, obyekt_id, mashina_id, mashina_nom, davlat_raqami, tarif_birlik, narx,
                                       smena_soat, qqs_foiz, boshlanish, tugash, operation_id, kim_actor)
  values (p_kompaniya_id, v_egasi, case when v_egasi = p_kompaniya_id then null else p_aloqa_id end, p_obyekt_id, p_mashina_id, left(v_nom, 120),
          nullif(btrim(coalesce(p_davlat_raqami, '')), ''), p_tarif_birlik, p_narx, coalesce(p_smena_soat, 8), coalesce(p_qqs_foiz, 12),
          p_boshlanish, p_tugash, p_operation_id, p_actor_id)
  returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_ijara_yarat', 'texnika_ijara', p_obyekt_id,
    format('ijara_id=%s mashina=%s tarif=%s', v_id, left(v_nom, 60), p_tarif_birlik), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- B2. Ro'yxat (ikki tomon). p_ijara_id berilsa - shu buyurtmaning kunlari va aktlari.
create or replace function public.t2_texnika_ijara_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ijara_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i public.t2_texnika_ijara; v jsonb; v_kun jsonb; v_akt jsonb;
begin
  perform public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_ijara_id is null then
    select coalesce(jsonb_agg(z.r order by z.id desc), '[]'::jsonb) into v from (
      select x.id, jsonb_build_object(
        'id', x.id, 'obyekt_id', x.obyekt_id, 'obyekt_nom', o.nom, 'mashina_nom', x.mashina_nom, 'davlat_raqami', x.davlat_raqami,
        'tarif_birlik', x.tarif_birlik, 'narx', x.narx, 'smena_soat', x.smena_soat, 'qqs_foiz', x.qqs_foiz, 'boshlanish', x.boshlanish, 'tugash', x.tugash,
        'holat', x.holat, 'ijarachi_nom', kr.nom, 'egasi_nom', ke.nom,
        'tomon', case when x.kompaniya_id = p_kompaniya_id then 'ijarachi' else 'egasi' end,
        'kun_soni', (select count(*) from public.t2_texnika_ijara_kun k where k.ijara_id = x.id),
        'imzosiz_soni', (select count(*) from public.t2_texnika_ijara_kun k where k.ijara_id = x.id and k.imzolandi is null)) as r
        from public.t2_texnika_ijara x
        join public.t2_obyekt o on o.id = x.obyekt_id
        join public.t2_kompaniya kr on kr.id = x.kompaniya_id
        join public.t2_kompaniya ke on ke.id = x.egasi_kompaniya_id
       where (x.kompaniya_id = p_kompaniya_id or x.egasi_kompaniya_id = p_kompaniya_id) and x.holat <> 'bekor'
       order by x.id desc limit 200) z;
    return jsonb_build_object('ok', true, 'ijaralar', v);
  end if;
  select * into i from public.t2_texnika_ijara where id = p_ijara_id and (kompaniya_id = p_kompaniya_id or egasi_kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ijara topilmadi'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'sana', k.sana, 'soat', k.soat, 'izoh', k.izoh, 'yozgan_actor', k.yozgan_actor,
      'imzolandi', k.imzolandi, 'imzolagan_actor', k.imzolagan_actor) order by k.sana desc), '[]'::jsonb) into v_kun
    from (select * from public.t2_texnika_ijara_kun where ijara_id = i.id order by sana desc limit 93) k;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'oy', a.oy, 'soat_jami', a.soat_jami, 'kunlar', a.kunlar, 'miqdor', a.miqdor,
      'tarif_birlik', a.tarif_birlik, 'narx', a.narx, 'summa_qqs_siz', a.summa, 'qqs_foiz', a.qqs_foiz, 'holat', a.holat, 'qaror_izoh', a.qaror_izoh) order by a.oy desc), '[]'::jsonb) into v_akt
    from public.t2_texnika_ijara_akt a where a.ijara_id = i.id;
  return jsonb_build_object('ok', true, 'ijara', jsonb_build_object('id', i.id, 'obyekt_id', i.obyekt_id, 'mashina_nom', i.mashina_nom, 'tarif_birlik', i.tarif_birlik,
      'narx', i.narx, 'smena_soat', i.smena_soat, 'qqs_foiz', i.qqs_foiz, 'boshlanish', i.boshlanish, 'tugash', i.tugash, 'holat', i.holat,
      'tomon', case when i.kompaniya_id = p_kompaniya_id then 'ijarachi' else 'egasi' end),
    'kunlar', v_kun, 'aktlar', v_akt);
end $$;

-- B3. Kunlik soat yozish / o'chirish (ikki tomon: egasi operatori yoki ijarachi). Imzolangan yoki aktga kirgan oy o'zgarmaydi.
create or replace function public.t2_texnika_kun_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_ijara_id bigint, p_sana date, p_soat numeric, p_izoh text, p_operation_id uuid, p_ochir boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.t2_texnika_ijara; k public.t2_texnika_ijara_kun; v_oy date;
begin
  perform public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'yozish');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into i from public.t2_texnika_ijara where id = p_ijara_id and (kompaniya_id = p_kompaniya_id or egasi_kompaniya_id = p_kompaniya_id) for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ijara topilmadi'); end if;
  if exists (select 1 from public.t2_texnika_ijara_kun where ijara_id = i.id and operation_id = p_operation_id) then
    return jsonb_build_object('ok', true, 'qayta', true);
  end if;
  if i.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Ijara faol emas'); end if;
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK', 'error', 'Sana kerak'); end if;
  if p_sana < i.boshlanish or (i.tugash is not null and p_sana > i.tugash) or p_sana > current_date + 1 then
    return jsonb_build_object('ok', false, 'code', 'SANA_DOIRADA_EMAS', 'error', 'Sana ijara muddati ichida va kelajakda bo''lmasligi kerak');
  end if;
  v_oy := date_trunc('month', p_sana)::date;
  if exists (select 1 from public.t2_texnika_ijara_akt a where a.ijara_id = i.id and a.oy = v_oy and a.holat in ('yuborilgan', 'qabul')) then
    return jsonb_build_object('ok', false, 'code', 'AKT_QULF', 'error', 'Bu oy akti yuborilgan yoki qabul qilingan');
  end if;
  select * into k from public.t2_texnika_ijara_kun where ijara_id = i.id and sana = p_sana for update;
  if found and k.imzolandi is not null then
    return jsonb_build_object('ok', false, 'code', 'IMZOLANGAN', 'error', 'Imzolangan kunni o''zgartirib bo''lmaydi');
  end if;
  if coalesce(p_ochir, false) then
    if found then delete from public.t2_texnika_ijara_kun where id = k.id; end if;
    return jsonb_build_object('ok', true, 'ochirildi', found);
  end if;
  if p_soat is null or p_soat <= 0 or p_soat > 24 then return jsonb_build_object('ok', false, 'code', 'SOAT', 'error', 'Soat 0 dan katta va 24 dan oshmasligi kerak'); end if;
  insert into public.t2_texnika_ijara_kun (ijara_id, sana, soat, izoh, yozgan_actor, yozgan_kompaniya_id, operation_id)
  values (i.id, p_sana, p_soat, left(nullif(btrim(coalesce(p_izoh, '')), ''), 300), p_actor_id, p_kompaniya_id, p_operation_id)
  on conflict (ijara_id, sana) do update
    set soat = excluded.soat, izoh = excluded.izoh, yozgan_actor = excluded.yozgan_actor, yozgan_kompaniya_id = excluded.yozgan_kompaniya_id,
        yozildi = now(), operation_id = excluded.operation_id;
  return jsonb_build_object('ok', true, 'yangi', not found);
end $$;

-- B4. Prorab imzosi (ijarachi kompaniya prorabi). Yozuvchi o'z yozuvini imzolay olmaydi (maker != checker).
create or replace function public.t2_texnika_kun_imzo_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ijara_id bigint, p_sanalar date[] default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.t2_texnika_ijara; v_ozi jsonb; v_n integer;
begin
  perform public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'imzo');
  select * into i from public.t2_texnika_ijara where id = p_ijara_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ijara topilmadi (imzo faqat ijarachi tomonda)'); end if;
  select jsonb_agg(k.sana order by k.sana) into v_ozi from public.t2_texnika_ijara_kun k
   where k.ijara_id = i.id and k.imzolandi is null and (p_sanalar is null or k.sana = any (p_sanalar)) and k.yozgan_actor = p_actor_id;
  if v_ozi is not null then
    return jsonb_build_object('ok', false, 'code', 'MAKER_CHECKER', 'error', 'O''zingiz yozgan kunni o''zingiz imzolay olmaysiz', 'sanalar', v_ozi);
  end if;
  if exists (select 1 from public.t2_texnika_ijara_kun k join public.t2_texnika_ijara_akt a on a.ijara_id = k.ijara_id and a.oy = date_trunc('month', k.sana)::date
              where k.ijara_id = i.id and k.imzolandi is null and (p_sanalar is null or k.sana = any (p_sanalar)) and a.holat in ('yuborilgan', 'qabul')) then
    return jsonb_build_object('ok', false, 'code', 'AKT_QULF', 'error', 'Akti yuborilgan oyni imzolab bo''lmaydi');
  end if;
  update public.t2_texnika_ijara_kun k set imzolagan_actor = p_actor_id, imzolandi = now()
   where k.ijara_id = i.id and k.imzolandi is null and (p_sanalar is null or k.sana = any (p_sanalar));
  get diagnostics v_n = row_count;
  if v_n > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_kun_imzo', 'texnika_ijara', i.obyekt_id, format('ijara_id=%s kun=%s', i.id, v_n), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'imzolandi', v_n);
end $$;

-- B5. Oylik akt (egasi tomoni): imzolangan kunlardan hisoblanadi. Imzosiz kun bo'lsa - rad (jami soat noto'g'ri bo'lmasin).
create or replace function public.t2_texnika_akt_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ijara_id bigint, p_oy date)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.t2_texnika_ijara; a public.t2_texnika_ijara_akt; h record; v_oy date; v_bor boolean;
begin
  perform public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  select * into i from public.t2_texnika_ijara where id = p_ijara_id and egasi_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ijara topilmadi (akt egasi tomonida tuziladi)'); end if;
  if p_oy is null then return jsonb_build_object('ok', false, 'code', 'OY_KERAK', 'error', 'Oy kerak'); end if;
  v_oy := date_trunc('month', p_oy)::date;
  select * into a from public.t2_texnika_ijara_akt where ijara_id = i.id and oy = v_oy for update;
  v_bor := found;
  if v_bor and a.holat in ('yuborilgan', 'qabul') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Yuborilgan yoki qabul qilingan aktni qayta hisoblab bo''lmaydi');
  end if;
  select * into h from public._t2_texnika_ijara_hisob(i.id, v_oy);
  if h.imzosiz > 0 then
    return jsonb_build_object('ok', false, 'code', 'IMZOSIZ_KUNLAR', 'error', 'Imzolanmagan kunlar bor - avval prorab imzosi kerak', 'imzosiz', h.imzosiz);
  end if;
  if h.kunlar = 0 then return jsonb_build_object('ok', false, 'code', 'SOAT_YOQ', 'error', 'Bu oyda imzolangan kun yo''q'); end if;
  if v_bor then
    update public.t2_texnika_ijara_akt
       set soat_jami = h.soat, kunlar = h.kunlar, miqdor = h.miqdor, tarif_birlik = i.tarif_birlik, narx = i.narx, summa = h.summa, qqs_foiz = i.qqs_foiz,
           holat = case when holat = 'tuzatish' then 'qoralama' else holat end, versiya = versiya + 1, yangilandi = now()
     where id = a.id returning * into a;
  else
    insert into public.t2_texnika_ijara_akt (ijara_id, oy, soat_jami, kunlar, miqdor, tarif_birlik, narx, summa, qqs_foiz, kim_actor)
    values (i.id, v_oy, h.soat, h.kunlar, h.miqdor, i.tarif_birlik, i.narx, h.summa, i.qqs_foiz, p_actor_id) returning * into a;
  end if;
  return jsonb_build_object('ok', true, 'id', a.id, 'soat_jami', a.soat_jami, 'miqdor', a.miqdor, 'summa_qqs_siz', a.summa, 'holat', a.holat);
end $$;

-- B6. Akt holati: yubor (egasi) | qabul | tuzatish (ijarachi). Yuboruvchi o'z aktiga o'zi qaror chiqarolmaydi.
create or replace function public.t2_texnika_akt_amal_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_amal text, p_izoh text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_texnika_ijara_akt; i public.t2_texnika_ijara; h record; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  perform public._t2_texnika_ijara_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_amal is null or p_amal not in ('yubor', 'qabul', 'tuzatish') then
    return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI', 'error', 'amal: yubor | qabul | tuzatish');
  end if;
  select * into a from public.t2_texnika_ijara_akt where id = p_akt_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  select * into i from public.t2_texnika_ijara where id = a.ijara_id;
  if p_amal = 'yubor' then
    if i.egasi_kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
    if a.holat = 'yuborilgan' then return jsonb_build_object('ok', true, 'holat', 'yuborilgan', 'qayta', true); end if;
    if a.holat not in ('qoralama', 'tuzatish') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Akt allaqachon qabul qilingan'); end if;
    select * into h from public._t2_texnika_ijara_hisob(i.id, a.oy);
    if h.imzosiz > 0 then return jsonb_build_object('ok', false, 'code', 'IMZOSIZ_KUNLAR', 'error', 'Imzolanmagan kunlar bor', 'imzosiz', h.imzosiz); end if;
    if h.kunlar = 0 then return jsonb_build_object('ok', false, 'code', 'SOAT_YOQ', 'error', 'Bu oyda imzolangan kun yo''q'); end if;
    update public.t2_texnika_ijara_akt
       set soat_jami = h.soat, kunlar = h.kunlar, miqdor = h.miqdor, tarif_birlik = i.tarif_birlik, narx = i.narx, summa = h.summa, qqs_foiz = i.qqs_foiz,
           holat = 'yuborilgan', yuborgan_actor = p_actor_id, qaror_actor = null, qaror_izoh = null, versiya = versiya + 1, yangilandi = now()
     where id = a.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_akt_yubor', 'texnika_ijara', i.obyekt_id, format('akt_id=%s summa=%s', a.id, h.summa), 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'holat', 'yuborilgan', 'summa_qqs_siz', h.summa);
  end if;
  if i.kompaniya_id <> p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if p_amal = 'qabul' and a.holat = 'qabul' then return jsonb_build_object('ok', true, 'holat', 'qabul', 'qayta', true); end if;
  if a.holat <> 'yuborilgan' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Akt yuborilmagan yoki qaror allaqachon chiqarilgan'); end if;
  if a.yuborgan_actor = p_actor_id then
    return jsonb_build_object('ok', false, 'code', 'MAKER_CHECKER', 'error', 'Aktni yuborgan odam unga qaror chiqara olmaydi');
  end if;
  if p_amal = 'tuzatish' and length(coalesce(v_izoh, '')) < 3 then
    return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Tuzatish sababini yozing');
  end if;
  update public.t2_texnika_ijara_akt
     set holat = case p_amal when 'qabul' then 'qabul' else 'tuzatish' end, qaror_actor = p_actor_id, qaror_izoh = v_izoh, versiya = versiya + 1, yangilandi = now()
   where id = a.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'texnika_akt_' || p_amal, 'texnika_ijara', i.obyekt_id, format('akt_id=%s', a.id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'holat', case p_amal when 'qabul' then 'qabul' else 'tuzatish' end);
end $$;

-- Ruxsatlar: faqat service_role (shlyuz). Yordamchilar hech kimga.
revoke all on function public._t2_texnika_ijara_rol_ok(text, text) from public, anon, authenticated;
revoke all on function public._t2_texnika_ijara_azo(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public._t2_texnika_ijara_hisob(bigint, date) from public, anon, authenticated;
revoke all on function public._t2_texnika_ijara_aloqa_ok(bigint, bigint, bigint) from public, anon, authenticated;
do $$ declare fn text; begin
  foreach fn in array array[
    'public.t2_sub_kun_hisobot_v1(bigint,bigint,bigint,date,numeric,text,jsonb,uuid)',
    'public.t2_sub_kun_qaror_v1(bigint,bigint,bigint,uuid,text,text)',
    'public.t2_sub_kun_navbat_v1(bigint,bigint,bigint)',
    'public.t2_sub_akt_qabulli_kunlikdan_v1(bigint,bigint,bigint,boolean)',
    'public.t2_sub_oy_xulosa_v1(bigint,bigint,date,bigint)',
    'public.t2_texnika_ijara_yarat_v1(bigint,bigint,bigint,bigint,bigint,bigint,text,text,text,numeric,numeric,numeric,date,date,uuid)',
    'public.t2_texnika_ijara_royxat_v1(bigint,bigint,bigint)',
    'public.t2_texnika_kun_yoz_v1(bigint,bigint,bigint,date,numeric,text,uuid,boolean)',
    'public.t2_texnika_kun_imzo_v1(bigint,bigint,bigint,date[])',
    'public.t2_texnika_akt_yoz_v1(bigint,bigint,bigint,date)',
    'public.t2_texnika_akt_amal_v1(bigint,bigint,bigint,text,text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end $$;
