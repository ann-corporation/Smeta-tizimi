-- 20270304120100 - CHO'KISH KUZATUVI v1: bino va inshoot markalari, o'lchov sikllari, birinchi o'lchovdan farq.
--
-- NEGA: poydevor cho'kishi muntazam nivelirlash bilan kuzatiladi (vedomost osadok). Tizimda markalar ham, sikllar ham yo'q edi: geodezist daftarda yuritardi,
--   chegaradan oshganini prorab va PTO kech bilardi.
-- NIMA:
--   * t2_aosr_ijro_marka - kuzatuv markasi; chegara (mm) FAQAT loyihadan va manbasi bilan yoziladi. Chegara yozilmagan marka - «noma'lum», «joyida» emas;
--   * t2_aosr_ijro_chokish - o'lchov sikli: sana, reper, bajarilgan yuklama, asbob va qiyoslash muddati, har marka otmetkasi;
--   * hisob o'qishda: cho'kish = birinchi otmetka - oxirgi otmetka (musbat - cho'kdi, manfiy - ko'tarildi), oxirgi sikldagi farq, notekislik.
--   Loyihadagi chegaradan oshsa rahbar panelida ogohlantirish (t2_signal_emit) ochiladi, o'lchov bekor bo'lsa yopiladi.
-- O'LCHANMAGAN marka siklda «o'lchanmagan» bo'lib qoladi, eski qiymati takrorlanmaydi. Yo'qolgan marka tarixi qoladi, yangisi yangi markadan boshlanadi.
-- PUL YO'Q. TALAB: 20270304120000. Prodga QO'LLANMAGAN.
begin;
set local lock_timeout = '3s';

do $$ begin
  if to_regprocedure('public._t2_aosr_ijro_olchov_yoza_v1(bigint,bigint)') is null then
    raise exception '20270304120100: avval 20270304120000 qo''llanishi kerak';
  end if;
end $$;

create table if not exists public.t2_aosr_ijro_marka (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  nom text not null check (length(btrim(nom)) between 1 and 50),
  joy text check (joy is null or length(joy) <= 300),
  chegara_mm numeric check (chegara_mm is null or chegara_mm > 0),
  chegara_manba text check (chegara_manba is null or length(chegara_manba) between 3 and 300),
  holat text not null default 'faol' check (holat in ('faol', 'yoqolgan', 'bekor')),
  holat_sana date,
  holat_sabab text check (holat_sabab is null or length(holat_sabab) <= 500),
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_aosr_ijro_marka_chegara_chk check ((chegara_mm is null) = (chegara_manba is null)),
  constraint t2_aosr_ijro_marka_holat_chk check ((holat = 'faol') = (holat_sana is null))
);
create unique index if not exists t2_aosr_ijro_marka_nom_uq on public.t2_aosr_ijro_marka (obyekt_id, lower(btrim(nom))) where holat = 'faol';
alter table public.t2_aosr_ijro_marka enable row level security;
revoke all on table public.t2_aosr_ijro_marka from public, anon, authenticated;

create table if not exists public.t2_aosr_ijro_chokish (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  sana date not null,
  reper text not null check (length(btrim(reper)) between 1 and 200),
  yuklama text check (yuklama is null or length(yuklama) <= 300),
  olchovlar jsonb not null check (jsonb_typeof(olchovlar) = 'array'),
  asbob_nom text not null check (length(btrim(asbob_nom)) between 2 and 200),
  asbob_raqam text check (asbob_raqam is null or length(asbob_raqam) <= 100),
  asbob_tekshiruv_sana date not null,
  asbob_amal_gacha date not null,
  bajardi_fio text not null check (length(btrim(bajardi_fio)) between 2 and 200),
  document_id bigint,
  izoh text check (izoh is null or length(izoh) <= 1000),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 1000),
  actor_id bigint not null,
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  constraint t2_aosr_ijro_chokish_op_uq unique (kompaniya_id, operation_id),
  constraint t2_aosr_ijro_chokish_asbob_chk check (asbob_tekshiruv_sana <= asbob_amal_gacha)
);
create unique index if not exists t2_aosr_ijro_chokish_sana_uq on public.t2_aosr_ijro_chokish (obyekt_id, sana) where holat = 'faol';
alter table public.t2_aosr_ijro_chokish enable row level security;
revoke all on table public.t2_aosr_ijro_chokish from public, anon, authenticated;

-- Markalar bo'yicha hisob (bitta joy): qator = marka. chokish_mm null - ikkinchi o'lchov hali yo'q. chegara_oshdi null - chegara yozilmagan yoki o'lchov yetarli emas.
create or replace function public._t2_aosr_ijro_chokish_hisob_v1(p_obyekt_id bigint)
returns table (marka_id bigint, soni integer, birinchi_sana date, birinchi_h numeric, oldingi_sana date, oxirgi_sana date, oxirgi_h numeric,
  chokish_mm numeric, oxirgi_farq_mm numeric, eng_kop_mm numeric, chegara_oshdi boolean, qatorlar jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  with o as (
    select (e->>'marka_id')::bigint as marka_id, c.sana, (e->>'h')::numeric as h from public.t2_aosr_ijro_chokish c, jsonb_array_elements(c.olchovlar) e
     where c.obyekt_id = p_obyekt_id and c.holat = 'faol' and e->>'h' is not null
  ), t as (
    select o.marka_id, o.sana, o.h, first_value(o.h) over w as h0, lag(o.h) over w as h_, lag(o.sana) over w as s_, row_number() over w as n, count(*) over (partition by o.marka_id) as jami
      from o window w as (partition by o.marka_id order by o.sana)
  ), j as (
    select t.marka_id, max(t.jami)::int as soni, min(t.sana) as birinchi_sana, max(t.h0) as birinchi_h, max(t.s_) filter (where t.n = t.jami) as oldingi_sana, max(t.sana) as oxirgi_sana,
      max(t.h) filter (where t.n = t.jami) as oxirgi_h, max(round((t.h0 - t.h) * 1000, 1)) filter (where t.n = t.jami and t.n > 1) as chokish_mm,
      max(round((t.h_ - t.h) * 1000, 1)) filter (where t.n = t.jami and t.n > 1) as oxirgi_farq_mm, max(round((t.h0 - t.h) * 1000, 1)) filter (where t.n > 1) as eng_kop_mm,
      jsonb_agg(jsonb_build_object('sana', t.sana, 'h', t.h, 'mm', round((t.h0 - t.h) * 1000, 1)) order by t.sana) as qatorlar
    from t group by t.marka_id
  )
  select m.id, coalesce(j.soni, 0), j.birinchi_sana, j.birinchi_h, j.oldingi_sana, j.oxirgi_sana, j.oxirgi_h, j.chokish_mm, j.oxirgi_farq_mm, j.eng_kop_mm,
    case when m.chegara_mm is null or j.eng_kop_mm is null then null else j.eng_kop_mm > m.chegara_mm end, coalesce(j.qatorlar, '[]'::jsonb)
    from public.t2_aosr_ijro_marka m left join j on j.marka_id = m.id where m.obyekt_id = p_obyekt_id and m.holat <> 'bekor';
$$;

-- Chegaradan oshgan marka uchun bitta ochiq ogohlantirish; o'lchov yoki chegara o'zgarib sabab yo'qolsa yopiladi.
create or replace function public._t2_aosr_ijro_chokish_signal_v1(p_kompaniya_id bigint, p_obyekt_id bigint) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_op uuid; v_ochiq boolean; v_n integer := 0;
begin
  for r in select m.id, m.nom, m.chegara_mm, m.chegara_manba, m.holat, h.eng_kop_mm, h.oxirgi_sana, coalesce(h.chegara_oshdi, false) as oshdi
      from public.t2_aosr_ijro_marka m left join public._t2_aosr_ijro_chokish_hisob_v1(p_obyekt_id) h on h.marka_id = m.id where m.obyekt_id = p_obyekt_id and m.kompaniya_id = p_kompaniya_id loop
    v_op := md5('t2_aosr_ijro_chokish|' || r.id)::uuid;
    select g.state = 'open' into v_ochiq from public.t2_signal g where g.kompaniya_id = p_kompaniya_id and g.operation_id = v_op;
    if r.oshdi then
      v_n := v_n + 1;
      perform public.t2_signal_emit(p_kompaniya_id, 'obyekt', p_obyekt_id::text, 'chokish_chegara', 'critical',
        format('Cho''kish loyihadagi chegaradan oshdi: marka %s, %s mm (chegara %s mm)', r.nom, trim_scale(r.eng_kop_mm), trim_scale(r.chegara_mm)), 'geodeziya', v_op, r.id::text,
        jsonb_build_object('marka_id', r.id, 'marka', r.nom, 'chokish_mm', r.eng_kop_mm, 'chegara_mm', r.chegara_mm, 'manba', r.chegara_manba, 'sana', r.oxirgi_sana), null);
    elsif v_ochiq then perform public.t2_signal_resolve(p_kompaniya_id, v_op);
    end if;
  end loop;
  return v_n;
end $$;

-- Amal: 'markalar' (qo'shish yoki tuzatish), 'marka_holat' (yo'qolgan yoki xato marka), 'olchov' (yangi sikl), 'bekor' (sikl, sabab bilan).
create or replace function public.t2_aosr_ijro_chokish_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_document_id bigint, p_amal text, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb := coalesce(p_malumot, '{}'::jsonb); v_err text; v_prev jsonb; r jsonb; e jsonb; v_huquq text; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_sana date; v_ts date; v_ag date; v_id bigint; v_ch numeric; v_manba text; v_sabab text := nullif(btrim(coalesce(m->>'sabab', '')), ''); v_n integer := 0; v_o jsonb := '[]'::jsonb;
  k public.t2_aosr_ijro_marka; c public.t2_aosr_ijro_chokish; v_h numeric; v_korilgan bigint[] := array[]::bigint[]; v_oshgan integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_aosr_ijro_olchov_yoza_v1(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED: geodeziya' using errcode = '42501'; end if;
  v_err := public._t2_aosr_ijro_olchov_rad_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_document_id);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
  v_huquq := public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_kompaniya_command_log where operation_id = p_operation_id and actor_id = p_actor_id;
  if found then return v_prev || jsonb_build_object('qayta', true); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_ijro_chokish:' || p_obyekt_id, 0));
  begin
    v_sana := coalesce(nullif(m->>'sana', '')::date, v_bugun); v_ts := nullif(m->>'asbob_tekshiruv_sana', '')::date; v_ag := nullif(m->>'asbob_amal_gacha', '')::date;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end;
  if v_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;

  if p_amal = 'markalar' then
    if jsonb_typeof(m->'markalar') is distinct from 'array' or jsonb_array_length(m->'markalar') not between 1 and 200 then return jsonb_build_object('ok', false, 'code', 'MARKA_KERAK'); end if;
    begin
      for e in select x from jsonb_array_elements(m->'markalar') x loop
        if length(btrim(coalesce(e->>'nom', ''))) not between 1 and 50 then raise exception 'MARKA_KERAK' using errcode = '22023'; end if;
        v_ch := public._t2_aosr_ijro_son_v1(e->>'chegara_mm', 'SON', 10000); v_manba := nullif(left(btrim(coalesce(e->>'chegara_manba', '')), 300), '');
        if v_ch is not null and (v_ch <= 0 or length(coalesce(v_manba, '')) < 3) then raise exception 'CHEGARA_MANBA' using errcode = '22023'; end if;
        if v_ch is null then v_manba := null; end if;
        if coalesce(e->>'id', '') ~ '^[1-9][0-9]{0,17}$' then
          update public.t2_aosr_ijro_marka x set nom = btrim(e->>'nom'), joy = left(nullif(btrim(coalesce(e->>'joy', '')), ''), 300), chegara_mm = v_ch, chegara_manba = v_manba, yangilandi = now()
           where x.id = (e->>'id')::bigint and x.obyekt_id = p_obyekt_id and x.kompaniya_id = p_kompaniya_id and x.holat = 'faol'
             and (x.nom, x.joy, x.chegara_mm, x.chegara_manba) is distinct from (btrim(e->>'nom'), left(nullif(btrim(coalesce(e->>'joy', '')), ''), 300), v_ch, v_manba);
          if not found and not exists (select 1 from public.t2_aosr_ijro_marka x where x.id = (e->>'id')::bigint and x.obyekt_id = p_obyekt_id and x.holat = 'faol') then raise exception 'MARKA_BEGONA' using errcode = '22023'; end if;
        else
          insert into public.t2_aosr_ijro_marka (kompaniya_id, obyekt_id, nom, joy, chegara_mm, chegara_manba, actor_id)
          values (p_kompaniya_id, p_obyekt_id, btrim(e->>'nom'), left(nullif(btrim(coalesce(e->>'joy', '')), ''), 300), v_ch, v_manba, p_actor_id);
        end if;
        v_n := v_n + 1;
      end loop;
    exception when sqlstate '22023' then get stacked diagnostics v_err = message_text; return jsonb_build_object('ok', false, 'code', v_err);
      when unique_violation then return jsonb_build_object('ok', false, 'code', 'MARKA_BAND'); end;
    r := jsonb_build_object('ok', true, 'soni', v_n);

  elsif p_amal = 'marka_holat' then
    if coalesce(m->>'marka_id', '') !~ '^[1-9][0-9]{0,17}$' or coalesce(m->>'holat', '') not in ('yoqolgan', 'bekor') then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end if;
    if v_sabab is null or length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    select * into k from public.t2_aosr_ijro_marka x where x.id = (m->>'marka_id')::bigint and x.obyekt_id = p_obyekt_id and x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    select max(y.sana) into v_ts from public.t2_aosr_ijro_chokish y, jsonb_array_elements(y.olchovlar) o where y.obyekt_id = p_obyekt_id and y.holat = 'faol' and (o->>'marka_id')::bigint = k.id and o->>'h' is not null;
    if m->>'holat' = 'bekor' and v_ts is not null then return jsonb_build_object('ok', false, 'code', 'MARKA_OLCHANGAN'); end if;
    if v_ts > v_sana then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
    update public.t2_aosr_ijro_marka set holat = m->>'holat', holat_sana = v_sana, holat_sabab = left(v_sabab, 500), yangilandi = now() where id = k.id;
    r := jsonb_build_object('ok', true, 'id', k.id, 'holat', m->>'holat');

  elsif p_amal = 'olchov' then
    if length(btrim(coalesce(m->>'reper', ''))) < 1 then return jsonb_build_object('ok', false, 'code', 'REPER_KERAK'); end if;
    if length(btrim(coalesce(m->>'asbob_nom', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'ASBOB_KERAK'); end if;
    if length(btrim(coalesce(m->>'bajardi_fio', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'BAJARDI_KERAK'); end if;
    if v_ts is null or v_ag is null then return jsonb_build_object('ok', false, 'code', 'QIYOSLASH_KERAK'); end if;
    if v_ts > v_sana or v_ag < v_sana then return jsonb_build_object('ok', false, 'code', 'ASBOB_MUDDATI_OTGAN'); end if;
    if jsonb_typeof(m->'olchovlar') is distinct from 'array' or jsonb_array_length(m->'olchovlar') not between 1 and 200 then return jsonb_build_object('ok', false, 'code', 'OLCHOV_KERAK'); end if;
    begin
      for e in select x from jsonb_array_elements(m->'olchovlar') x loop
        if coalesce(e->>'marka_id', '') !~ '^[1-9][0-9]{0,17}$' then raise exception 'MARKA_BEGONA' using errcode = '22023'; end if;
        v_id := (e->>'marka_id')::bigint;
        select * into k from public.t2_aosr_ijro_marka x where x.id = v_id and x.obyekt_id = p_obyekt_id and x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor';
        if not found or v_id = any(v_korilgan) then raise exception 'MARKA_BEGONA' using errcode = '22023'; end if;
        v_korilgan := v_korilgan || v_id; v_h := public._t2_aosr_ijro_son_v1(e->>'h', 'SON', 9000);
        if v_h is not null and k.holat = 'yoqolgan' and v_sana > k.holat_sana then raise exception 'MARKA_YOQOLGAN' using errcode = '22023'; end if;
        if v_h is not null then v_n := v_n + 1; end if;
        v_o := v_o || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('marka_id', v_id, 'izoh', left(nullif(btrim(coalesce(e->>'izoh', '')), ''), 200))) || jsonb_build_object('h', v_h));
      end loop;
    exception when sqlstate '22023' then get stacked diagnostics v_err = message_text; return jsonb_build_object('ok', false, 'code', v_err, 'marka_id', v_id); end;
    if v_n = 0 then return jsonb_build_object('ok', false, 'code', 'OLCHOV_KERAK'); end if;
    begin
      insert into public.t2_aosr_ijro_chokish (kompaniya_id, obyekt_id, sana, reper, yuklama, olchovlar, asbob_nom, asbob_raqam, asbob_tekshiruv_sana, asbob_amal_gacha, bajardi_fio, document_id, izoh, actor_id, operation_id)
      values (p_kompaniya_id, p_obyekt_id, v_sana, left(btrim(m->>'reper'), 200), left(nullif(btrim(coalesce(m->>'yuklama', '')), ''), 300), v_o, left(btrim(m->>'asbob_nom'), 200),
        left(nullif(btrim(coalesce(m->>'asbob_raqam', '')), ''), 100), v_ts, v_ag, left(btrim(m->>'bajardi_fio'), 200), p_document_id, left(nullif(btrim(coalesce(m->>'izoh', '')), ''), 1000), p_actor_id, p_operation_id)
      returning id into v_id;
    exception when unique_violation then return jsonb_build_object('ok', false, 'code', 'SANA_BAND'); end;
    r := jsonb_build_object('ok', true, 'id', v_id, 'soni', v_n);

  elsif p_amal = 'bekor' then
    if v_sabab is null or length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    if coalesce(m->>'yozuv_id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end if;
    select * into c from public.t2_aosr_ijro_chokish x where x.id = (m->>'yozuv_id')::bigint and x.obyekt_id = p_obyekt_id and x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if v_huquq = 'geodezist' and c.actor_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'BEGONA_YOZUV'); end if;
    update public.t2_aosr_ijro_chokish set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = c.id;
    r := jsonb_build_object('ok', true, 'id', c.id, 'holat', 'bekor');
  else
    return jsonb_build_object('ok', false, 'code', 'AMAL');
  end if;
  v_oshgan := public._t2_aosr_ijro_chokish_signal_v1(p_kompaniya_id, p_obyekt_id);
  r := r || jsonb_build_object('oshgan', v_oshgan);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_chokish_yoz_v1', r);
  perform public.t2_audit_yoz(p_kompaniya_id, 'chokish_' || p_amal, 'aosr', p_obyekt_id, left(format('id=%s; soni=%s; sabab=%s; m=%s; actor_id=%s', coalesce(r->>'id', '-'), v_n, coalesce(v_sabab, '-'),
    case when p_amal = 'markalar' then (m->'markalar')::text else '-' end, p_actor_id), 1000), 'actor:' || p_actor_id, null);
  return r;
end $$;

create or replace function public.t2_aosr_ijro_geodezist_chokish_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_err text; v_men boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_men := public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id) = 'geodezist';
  v_err := public._t2_aosr_ijro_olchov_rad_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, null);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
  return jsonb_build_object('ok', true, 'yozadi', public._t2_aosr_ijro_olchov_yoza_v1(p_kompaniya_id, p_actor_id),
    'markalar', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nom', m.nom, 'joy', m.joy, 'chegara_mm', m.chegara_mm, 'chegara_manba', m.chegara_manba, 'holat', m.holat, 'holat_sana', m.holat_sana,
        'holat_sabab', m.holat_sabab, 'soni', h.soni, 'birinchi_sana', h.birinchi_sana, 'birinchi_h', h.birinchi_h, 'oldingi_sana', h.oldingi_sana, 'oxirgi_sana', h.oxirgi_sana, 'oxirgi_h', h.oxirgi_h,
        'chokish_mm', h.chokish_mm, 'oxirgi_farq_mm', h.oxirgi_farq_mm, 'eng_kop_mm', h.eng_kop_mm, 'chegara_oshdi', h.chegara_oshdi, 'qatorlar', h.qatorlar) order by m.id)
      from public.t2_aosr_ijro_marka m join public._t2_aosr_ijro_chokish_hisob_v1(p_obyekt_id) h on h.marka_id = m.id where m.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
    'sikllar', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'sana', c.sana, 'reper', c.reper, 'yuklama', c.yuklama, 'olchovlar', c.olchovlar, 'asbob_nom', c.asbob_nom, 'asbob_raqam', c.asbob_raqam,
        'asbob_tekshiruv_sana', c.asbob_tekshiruv_sana, 'asbob_amal_gacha', c.asbob_amal_gacha, 'bajardi_fio', c.bajardi_fio, 'izoh', c.izoh, 'holat', c.holat, 'bekor_sabab', c.bekor_sabab, 'meniki', c.actor_id = p_actor_id,
        'document_id', c.document_id, 'fayl', (select d.original_filename from public.t2_document_registry d where d.id = c.document_id and d.kompaniya_id = c.kompaniya_id)) order by c.sana, c.id)
      from public.t2_aosr_ijro_chokish c where c.obyekt_id = p_obyekt_id and c.kompaniya_id = p_kompaniya_id and (c.holat = 'faol' or (v_men and c.actor_id = p_actor_id))), '[]'::jsonb));
end $$;

do $g$
declare f text;
begin
  foreach f in array array['_t2_aosr_ijro_chokish_hisob_v1(bigint)', '_t2_aosr_ijro_chokish_signal_v1(bigint,bigint)', 't2_aosr_ijro_chokish_yoz_v1(bigint,bigint,bigint,bigint,text,jsonb,uuid)',
    't2_aosr_ijro_geodezist_chokish_v1(bigint,bigint,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
comment on table public.t2_aosr_ijro_marka is 'Cho''kish kuzatuvi markasi. Chegara faqat loyihadan (manbasi bilan), taxmin qilinmaydi.';
comment on table public.t2_aosr_ijro_chokish is 'Cho''kish o''lchov sikli: marka otmetkalari. Farqlar o''qishda hisoblanadi (_t2_aosr_ijro_chokish_hisob_v1).';

commit;
