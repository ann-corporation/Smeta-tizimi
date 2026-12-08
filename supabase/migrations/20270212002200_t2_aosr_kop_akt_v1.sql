-- 20270212002200 - AOSR: bitta qator (pozitsiya) bo'yicha KO'P ketma-ket akt + NATURAL hajm (302 nasosdan 222 tasi).
-- PTO talabi 2 va 1 (D:\BOG_MIYASI\90_HISOBOTLAR\2026-12-08_QURAI_MUAMMOLAR_PAKETI\AOSR_VA_SINOV_AKTLARI_TALABLAR_2026-12-08.md).
-- BLOKLAGAN joylar (prod funksiya matnidan):
--   t2_aosr_asos_qoralama_v1:  v_taklif := h.fakt_hajm - sum(mavjud bog.hajm);  if v_taklif <= 0.000001 -> sabab 'qoplangan'.
--     Birinchi akt HAMMA qoldiqni oladi (hajm = to'liq komplekt ulushi), shuning uchun 2-akt doim 'qoplangan' bilan o'tkazib yuboriladi.
--     Hajmni berish (natural yoki ulush) imkoni yo'q edi. Ketma-ketlik tekshiruvi yo'q.
--   t2_aosr_bog_hajm_v1:       hajm faqat ulush (numeric); natural birlik yo'q; qator hajmidan oshishni tekshirmaydi.
--   t2_aosr_bog_saqla / t2_aosr_bog_ommaviy_v1 / UNIQUE(aosr_id,qator_id) / t2_aosr_coverage / t2_aosr_qator_holat: BLOKLAMAYDI
--     (bir qatorga ko'p akt DB darajasida mumkin; qator_holat akt_soni ni allaqachon sanaydi).
-- Dizayn:
--   t2_aosr_pozitsiya (qator_id) = pozitsiyaning JAMI natural hajmi + birlik (302 dona). t2_qator ga TEGILMAYDI (pul/smeta o'zgarmaydi).
--   t2_aosr_bog.hajm_natural / birlik = shu akt yopgan natural hajm. hajm (ulush) saqlanadi: natural berilsa hajm = natural/jami * fakt_hajm (hisoblanadi).
--   Yig'indi nazorati: sum(hajm_natural, bekor bo'lmagan aktlar) <= jami_natural  - TRIGGER (hamma yozuv yo'llarida) + RPC da tushunarli kod;
--   ulush yig'indisi <= fakt_hajm (RPC da; fakt_hajm>0 bo'lsa).
--   Ketma-ketlik: qoralama_yarat qatorda 'yangi' (ochiq) akt bo'lsa yangisini OCHMAYDI (sabab 'avvalgi_akt_ochiq');
--   'tasdiqlangan' yoki 'qogoz' bo'lgach ruxsat. p_parallel=true - parallel ochish, natijada 'ogohlantirish'. Qo'lda bog'lash (bog_hajm) ketma-ketlikka
--   bog'liq emas (mavjud aktlarni ulash), faqat yig'indi cheklovi bor.
--   Qamrov: t2_aosr_natural_qamrov_v1 view («222/302 dona yopildi»).
-- PUL HISOBI YO'Q. Smeta qatorlari, F-2, akt №40 O'ZGARMAYDI (faqat AOSR jadvallari). Rollback: ...kop_akt_v1.rollback.sql.
set local statement_timeout = '300s';

-- 1. Jadval va ustunlar
create table if not exists public.t2_aosr_pozitsiya (
  qator_id bigint primary key references public.t2_qator(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  jami_natural numeric not null check (jami_natural > 0 and jami_natural <> 'NaN'::numeric),
  birlik text not null check (btrim(birlik) <> '' and length(birlik) <= 30),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
alter table public.t2_aosr_pozitsiya enable row level security;
revoke all on public.t2_aosr_pozitsiya from public, anon, authenticated;
grant select, insert, update, delete on public.t2_aosr_pozitsiya to service_role;

alter table public.t2_aosr_bog add column if not exists hajm_natural numeric;
alter table public.t2_aosr_bog add column if not exists birlik text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_aosr_bog_hajm_natural_check') then
    alter table public.t2_aosr_bog add constraint t2_aosr_bog_hajm_natural_check
      check (hajm_natural is null or (hajm_natural >= 0 and hajm_natural <> 'NaN'::numeric));
  end if;
end $$;

-- 2. Yordamchilar
create or replace function public._t2_aosr_natural_ishlatilgan_v1(p_qator_id bigint, p_istisno_aosr_id bigint default null)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(b.hajm_natural), 0)
    from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
   where b.qator_id = p_qator_id and b.hajm_natural is not null and (p_istisno_aosr_id is null or b.aosr_id <> p_istisno_aosr_id)
$$;

create or replace function public._t2_aosr_ulush_ishlatilgan_v1(p_qator_id bigint, p_istisno_aosr_id bigint default null)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(b.hajm), 0)
    from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
   where b.qator_id = p_qator_id and (p_istisno_aosr_id is null or b.aosr_id <> p_istisno_aosr_id)
$$;

-- Pozitsiya jami natural hajmini belgilash (aktor tekshiruvi chaqiruvchida). Xato bo'lsa jsonb {ok:false}, aks holda {ok:true,...}.
create or replace function public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id bigint, p_qator_id bigint, p_jami numeric, p_birlik text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare q record; poz public.t2_aosr_pozitsiya; v_used numeric; v_b text := btrim(coalesce(p_birlik, ''));
begin
  if p_jami is null or p_jami <= 0 then
    return jsonb_build_object('ok', false, 'code', 'JAMI_NOTOGRI', 'error', 'jami_natural > 0 bo''lishi shart: qator ' || p_qator_id);
  end if;
  select qq.id, qq.tur into q from public.t2_qator qq join public.t2_obyekt o on o.id = qq.obyekt_id and o.kompaniya_id = p_kompaniya_id
   where qq.id = p_qator_id and coalesce(qq.versiya_holat, 'faol') = 'faol';
  if not found or q.tur not in ('bl', 'mat', 'ob') then
    return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ', 'error', 'Qator (ish/material/uskuna) topilmadi: ' || p_qator_id);
  end if;
  select * into poz from public.t2_aosr_pozitsiya where qator_id = p_qator_id for update;
  if found then
    if v_b = '' then v_b := poz.birlik; end if;
    v_used := public._t2_aosr_natural_ishlatilgan_v1(p_qator_id);
    if lower(v_b) <> lower(poz.birlik) and v_used > 0 then
      return jsonb_build_object('ok', false, 'code', 'BIRLIK_NOMOS', 'error', 'Aktlar ' || poz.birlik || ' da yozilgan, birlikni o''zgartirib bo''lmaydi: qator ' || p_qator_id);
    end if;
    if p_jami < v_used then
      return jsonb_build_object('ok', false, 'code', 'JAMI_KICHIK', 'error', 'jami_natural aktlar yopgan hajmdan (' || v_used || ') kichik bo''lmasin: qator ' || p_qator_id);
    end if;
  elsif v_b = '' then
    return jsonb_build_object('ok', false, 'code', 'BIRLIK_KERAK', 'error', 'birlik majburiy (dona, kompl, m...): qator ' || p_qator_id);
  end if;
  insert into public.t2_aosr_pozitsiya (qator_id, kompaniya_id, jami_natural, birlik) values (p_qator_id, p_kompaniya_id, p_jami, v_b)
    on conflict (qator_id) do update set jami_natural = excluded.jami_natural, birlik = excluded.birlik, yangilandi = now();
  return jsonb_build_object('ok', true, 'qator_id', p_qator_id, 'jami_natural', p_jami, 'birlik', v_b);
end $$;

-- 3. Backstop trigger: natural yig'indi jamidan oshmasin (har qanday yozuv yo'lida).
create or replace function public._t2_aosr_bog_natural_tr_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare poz public.t2_aosr_pozitsiya; v_holat text; v_used numeric;
begin
  if new.hajm_natural is null then return new; end if;
  select holat into v_holat from public.t2_aosr where id = new.aosr_id;
  select * into poz from public.t2_aosr_pozitsiya where qator_id = new.qator_id for update;
  if not found then
    raise exception 'POZITSIYA_JAMI_YOQ: natural hajm uchun avval pozitsiya jami (jami_natural, birlik) belgilansin: qator %', new.qator_id;
  end if;
  if new.birlik is null then new.birlik := poz.birlik;
  elsif lower(btrim(new.birlik)) <> lower(poz.birlik) then
    raise exception 'BIRLIK_NOMOS: pozitsiya birligi %, akt birligi %: qator %', poz.birlik, new.birlik, new.qator_id;
  end if;
  if v_holat is not distinct from 'bekor' then return new; end if;
  select coalesce(sum(b.hajm_natural), 0) into v_used
    from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
   where b.qator_id = new.qator_id and b.hajm_natural is not null and b.aosr_id <> new.aosr_id;
  if v_used + new.hajm_natural > poz.jami_natural then
    raise exception 'NATURAL_ORTIQCHA: qator % jami % %, boshqa aktlar % yopgan, bu akt % - oshib ketadi', new.qator_id, poz.jami_natural, poz.birlik, v_used, new.hajm_natural;
  end if;
  return new;
end $$;
drop trigger if exists t2_aosr_bog_natural_tr on public.t2_aosr_bog;
create trigger t2_aosr_bog_natural_tr before insert or update of hajm_natural, birlik, aosr_id, qator_id on public.t2_aosr_bog
  for each row execute function public._t2_aosr_bog_natural_tr_v1();

-- 4. Pozitsiya jami RPC
create or replace function public.t2_aosr_pozitsiya_jami_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qator_id bigint, p_jami_natural numeric, p_birlik text default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb; v_o bigint; v_used numeric;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  r := public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id, p_qator_id, p_jami_natural, p_birlik);
  if (r->>'ok')::boolean is not true then return r; end if;
  select obyekt_id into v_o from public.t2_qator where id = p_qator_id and coalesce(versiya_holat, 'faol') = 'faol';
  perform public.t2_audit_yoz(p_kompaniya_id, 'aosr_pozitsiya_jami', 'smeta', v_o,
    format('qator=%s jami=%s %s operation_id=%s', p_qator_id, p_jami_natural, r->>'birlik', p_operation_id), 'actor:' || p_actor_id::text, null);
  v_used := public._t2_aosr_natural_ishlatilgan_v1(p_qator_id);
  return r || jsonb_build_object('qamralgan_natural', v_used, 'qoldiq_natural', p_jami_natural - v_used);
end $$;

-- 5. Bog'lash: natural + ulush + yig'indi cheklovi (imzo o'zgarmagan; eski xatti-harakat saqlanadi)
create or replace function public.t2_aosr_bog_hajm_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint, p_bog jsonb, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.t2_aosr; e jsonb; v_q bigint; v_h numeric; v_hn numeric; v_b text; v_son integer := 0; v_chiq integer := 0;
  poz public.t2_aosr_pozitsiya; r jsonb; v_fakt numeric; v_used numeric; v_ush numeric; v_qam jsonb := '[]'::jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');   -- texnadzor ('inspektor') yoza olmaydi
  select * into a from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id and holat <> 'bekor' for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi');
  end if;
  if a.holat = 'tasdiqlangan' then
    return jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan aktning bog''i o''zgarmaydi');
  end if;
  if exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = p_aosr_id and q.holat in ('yuborilgan', 'ko_rilmoqda')) then
    return jsonb_build_object('ok', false, 'code', 'TAQDIMDA', 'error', 'Akt qarshi tomonga yuborilgan, qaror kutilmoqda - avval qaytarib oling');
  end if;
  if p_bog is null or jsonb_typeof(p_bog) <> 'array' or jsonb_array_length(p_bog) = 0 or jsonb_array_length(p_bog) > 500 then
    return jsonb_build_object('ok', false, 'code', 'BOG_KERAK', 'error', '1 dan 500 tagacha qator tanlang');
  end if;
  for e in select x from jsonb_array_elements(p_bog) x loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'qator_id', '') !~ '^\d{1,18}$' then
      return jsonb_build_object('ok', false, 'code', 'BOG_NOTOGRI', 'error', 'qator_id raqam bo''lishi shart');
    end if;
    v_q := (e->>'qator_id')::bigint;
    if not exists (select 1 from public.t2_qator q where q.id = v_q and q.obyekt_id = a.obyekt_id and coalesce(q.versiya_holat, 'faol') = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ', 'error', 'Qator bu obyektning joriy smetasida topilmadi: ' || v_q);
    end if;
    if coalesce((e->>'ochir')::boolean, false) then
      delete from public.t2_aosr_bog where aosr_id = p_aosr_id and qator_id = v_q;
      if found then v_chiq := v_chiq + 1; end if;
      continue;
    end if;
    v_h := null; v_hn := null; v_b := nullif(btrim(coalesce(e->>'birlik', '')), '');
    if jsonb_typeof(e->'hajm') = 'number' then
      v_h := (e->>'hajm')::numeric;
      if v_h < 0 then return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'Hajm manfiy bo''lmasin: qator ' || v_q); end if;
    elsif e ? 'hajm' and jsonb_typeof(e->'hajm') <> 'null' then
      return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'Hajm raqam bo''lishi shart: qator ' || v_q);
    end if;
    if e ? 'hajm_natural' and jsonb_typeof(e->'hajm_natural') <> 'null' then
      if jsonb_typeof(e->'hajm_natural') <> 'number' or (e->>'hajm_natural')::numeric < 0 then
        return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'hajm_natural manfiy bo''lmagan raqam bo''lishi shart: qator ' || v_q);
      end if;
      v_hn := (e->>'hajm_natural')::numeric;
    end if;
    if e ? 'jami_natural' and jsonb_typeof(e->'jami_natural') <> 'null' then
      if jsonb_typeof(e->'jami_natural') <> 'number' then
        return jsonb_build_object('ok', false, 'code', 'JAMI_NOTOGRI', 'error', 'jami_natural raqam bo''lishi shart: qator ' || v_q);
      end if;
      r := public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id, v_q, (e->>'jami_natural')::numeric, v_b);
      if (r->>'ok')::boolean is not true then return r; end if;
    end if;
    select fh.fakt_hajm into v_fakt from public.t2_qator_holat fh where fh.qator_id = v_q and fh.versiya_holat = 'faol';
    if v_hn is not null then
      select * into poz from public.t2_aosr_pozitsiya where qator_id = v_q;
      if not found then
        return jsonb_build_object('ok', false, 'code', 'POZITSIYA_JAMI_YOQ', 'error', 'Natural hajm uchun jami_natural (+birlik) bering yoki t2_aosr_pozitsiya_jami_v1 bilan belgilang: qator ' || v_q);
      end if;
      if v_b is not null and lower(v_b) <> lower(poz.birlik) then
        return jsonb_build_object('ok', false, 'code', 'BIRLIK_NOMOS', 'error', 'Pozitsiya birligi ' || poz.birlik || ': qator ' || v_q);
      end if;
      v_b := poz.birlik;
      v_used := public._t2_aosr_natural_ishlatilgan_v1(v_q, p_aosr_id);
      if v_used + v_hn > poz.jami_natural then
        return jsonb_build_object('ok', false, 'code', 'NATURAL_ORTIQCHA', 'qator_id', v_q, 'jami_natural', poz.jami_natural, 'birlik', poz.birlik,
          'boshqa_aktlar_yopgan', v_used, 'qoldiq_natural', poz.jami_natural - v_used,
          'error', format('Hajm oshib ketadi: qator %s jami %s %s, boshqa aktlar %s yopgan, qoldiq %s, so''ralgan %s', v_q, poz.jami_natural, poz.birlik, v_used, poz.jami_natural - v_used, v_hn));
      end if;
      if v_h is null and coalesce(v_fakt, 0) > 0 then v_h := round(v_hn / poz.jami_natural * v_fakt, 6); end if;
    else
      v_b := null;
    end if;
    if v_h is not null and coalesce(v_fakt, 0) > 0 then
      v_ush := public._t2_aosr_ulush_ishlatilgan_v1(v_q, p_aosr_id);
      if v_h > v_fakt - v_ush then
        if v_hn is not null and not (e ? 'hajm') and v_h - (v_fakt - v_ush) <= 0.000001 then
          v_h := greatest(v_fakt - v_ush, 0);   -- yaxlitlash
        else
          return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQCHA', 'qator_id', v_q, 'fakt_hajm', v_fakt, 'boshqa_aktlar_yopgan', v_ush,
            'error', format('Ulush oshib ketadi: qator %s hajmi %s, boshqa aktlar %s yopgan, so''ralgan %s', v_q, v_fakt, v_ush, v_h));
        end if;
      end if;
    end if;
    insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm, hajm_natural, birlik) values (p_aosr_id, v_q, p_kompaniya_id, v_h, v_hn, v_b)
      on conflict (aosr_id, qator_id) do update set hajm = excluded.hajm, hajm_natural = excluded.hajm_natural, birlik = excluded.birlik;
    v_son := v_son + 1;
    if v_hn is not null then
      v_qam := v_qam || jsonb_build_object('qator_id', v_q, 'jami_natural', poz.jami_natural, 'birlik', poz.birlik,
        'qamralgan_natural', public._t2_aosr_natural_ishlatilgan_v1(v_q),
        'matn', trim_scale(public._t2_aosr_natural_ishlatilgan_v1(v_q))::text || '/' || trim_scale(poz.jami_natural)::text || ' ' || poz.birlik || ' yopildi');
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'aosr_id', p_aosr_id, 'saqlandi', v_son, 'olib_tashlandi', v_chiq, 'qamrov', v_qam);
end $$;

-- 6. Qoralama yaratish: ketma-ket ko'p akt (eski 6-argumentli chaqiruvlar o'zgarmay ishlaydi)
drop function if exists public.t2_aosr_asos_qoralama_v1(bigint, bigint, bigint, bigint[], uuid, text);
create or replace function public.t2_aosr_asos_qoralama_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_ids bigint[], p_operation_id uuid, p_kim text default null,
  p_hajm jsonb default null, p_parallel boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_q bigint; h record; v_op uuid; v_id bigint; r jsonb; v_taklif numeric; v_n integer; v_raqam text; v_nom text; en jsonb;
  poz public.t2_aosr_pozitsiya; v_hn numeric; v_rem numeric; v_rs numeric; v_ochiq record; v_b text; v_used numeric;
  v_yar jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb; v_ogoh jsonb := '[]'::jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy');
  end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if coalesce(array_length(p_qator_ids, 1), 0) = 0 or array_length(p_qator_ids, 1) > 200 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_KERAK', 'error', '1 dan 200 tagacha qator tanlang');
  end if;
  if p_hajm is not null and jsonb_typeof(p_hajm) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'p_hajm {"<qator_id>": {hajm_natural, birlik, jami_natural, hajm}} ko''rinishida bo''lsin');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_raqam:' || p_obyekt_id::text, 0));
  for v_q in select distinct x from unnest(p_qator_ids) x order by x loop
    v_op := md5(p_operation_id::text || ':' || v_q::text)::uuid;
    if exists (select 1 from public.t2_aosr where operation_id = v_op) then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'allaqachon');
      continue;
    end if;
    select hh.qator_id, hh.tur, hh.kod, hh.nom, hh.fakt_hajm, p.tur as ota_tur into h
      from public.t2_qator_holat hh
      left join public.t2_qator p on p.id = hh.ota_id
     where hh.qator_id = v_q and hh.obyekt_id = p_obyekt_id and hh.versiya_holat = 'faol';
    if not found or h.tur = 'rz' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qator_yoq'); continue;
    end if;
    if h.tur in ('rs', 'mat', 'ob') and h.ota_tur = 'bl' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'resurs_qatori'); continue;   -- АОСР ishga bog'lanadi, resursga emas
    end if;
    if coalesce(h.fakt_hajm, 0) <= 0 then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'fakt_yoq'); continue;
    end if;
    en := coalesce(p_hajm -> v_q::text, '{}'::jsonb);
    if jsonb_typeof(en) <> 'object' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue;
    end if;
    v_b := nullif(btrim(coalesce(en->>'birlik', '')), '');
    if en ? 'jami_natural' and jsonb_typeof(en->'jami_natural') = 'number' then
      r := public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id, v_q, (en->>'jami_natural')::numeric, v_b);
      if (r->>'ok')::boolean is not true then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'jami_notogri', 'tafsilot', r->>'error'); continue;
      end if;
    end if;
    -- ketma-ketlik: qatorda ochiq ('yangi') akt bo'lsa, yangisi faqat avvalgisi yopilgach (yoki p_parallel)
    select a.id, a.raqam into v_ochiq from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat = 'yangi'
     where b.qator_id = v_q order by a.id limit 1;
    if found then
      if not coalesce(p_parallel, false) then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'avvalgi_akt_ochiq', 'aosr_id', v_ochiq.id, 'raqam', v_ochiq.raqam); continue;
      end if;
      v_ogoh := v_ogoh || jsonb_build_object('qator_id', v_q, 'ogohlantirish', 'parallel: avvalgi akt hali yopilmagan', 'aosr_id', v_ochiq.id, 'raqam', v_ochiq.raqam);
    end if;
    v_hn := null; v_b := null;
    select * into poz from public.t2_aosr_pozitsiya where qator_id = v_q;
    if found then
      if nullif(btrim(coalesce(en->>'birlik', '')), '') is not null and lower(btrim(en->>'birlik')) <> lower(poz.birlik) then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'birlik_nomos', 'birlik', poz.birlik); continue;
      end if;
      v_used := public._t2_aosr_natural_ishlatilgan_v1(v_q);
      v_rem := poz.jami_natural - v_used;
      if v_rem <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue; end if;
      if jsonb_typeof(en->'hajm_natural') = 'number' then v_hn := (en->>'hajm_natural')::numeric; else v_hn := v_rem; end if;
      if v_hn <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue; end if;
      if v_hn > v_rem then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'natural_ortiqcha', 'qoldiq_natural', v_rem, 'birlik', poz.birlik, 'sorandi', v_hn); continue;
      end if;
      v_rs := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      v_taklif := least(round(v_hn / poz.jami_natural * h.fakt_hajm, 6), greatest(v_rs, 0));
      v_b := poz.birlik;
    else
      if jsonb_typeof(en->'hajm_natural') = 'number' then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'pozitsiya_jami_yoq', 'tafsilot', 'jami_natural (+birlik) bering'); continue;
      end if;
      v_taklif := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      if v_taklif <= 0.000001 then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue;
      end if;
      if jsonb_typeof(en->'hajm') = 'number' then
        if (en->>'hajm')::numeric <= 0 or (en->>'hajm')::numeric > v_taklif then
          v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_ortiqcha', 'qoldiq', v_taklif); continue;
        end if;
        v_taklif := (en->>'hajm')::numeric;
      end if;
    end if;
    select coalesce(max((substring(a.raqam from '^A-(\d+)$'))::integer), 0) + 1 into v_n from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.tur = 'aosr';
    v_raqam := 'A-' || lpad(v_n::text, 4, '0');
    v_nom := left(coalesce(nullif(btrim(h.nom), ''), nullif(btrim(h.kod), ''), 'qator ' || v_q::text), 300);
    r := public.t2_aosr_yoz_v2(p_kompaniya_id, p_obyekt_id,
           jsonb_build_object('tur', 'aosr', 'raqam', v_raqam, 'ish_nomi', v_nom, 'sana', current_date,
                              'izoh', 'avto: slichitelniy asosi (hajm fakt jurnalidan taklif qilingan)'),
           null, null, v_op, coalesce(p_kim, 'slichitelniy'));
    if r is null or coalesce((r->>'ok')::boolean, false) is not true then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'yozilmadi', 'tafsilot', left(coalesce(r::text, ''), 300)); continue;
    end if;
    v_id := (r->>'id')::bigint;
    insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm, hajm_natural, birlik) values (v_id, v_q, p_kompaniya_id, v_taklif, v_hn, v_b)
      on conflict (aosr_id, qator_id) do update set hajm = excluded.hajm, hajm_natural = excluded.hajm_natural, birlik = excluded.birlik;
    v_yar := v_yar || jsonb_strip_nulls(jsonb_build_object('qator_id', v_q, 'aosr_id', v_id, 'raqam', v_raqam, 'hajm', v_taklif,
                'hajm_natural', v_hn, 'birlik', v_b, 'qoldiq_natural', case when v_hn is null then null else v_rem - v_hn end));
  end loop;
  return jsonb_build_object('ok', true, 'yaratildi', v_yar, 'otkazildi', v_otk, 'ogohlantirish', v_ogoh);
end $$;

-- 7. Qamrov ko'rinishi: «222/302 dona yopildi»
create or replace view public.t2_aosr_natural_qamrov_v1 with (security_invoker = true) as
select p.qator_id, h.obyekt_id, p.kompaniya_id, h.kod, h.nom, p.birlik, p.jami_natural,
       coalesce(sum(b.hajm_natural) filter (where a.id is not null), 0) as qamralgan_natural,
       coalesce(sum(b.hajm_natural) filter (where a.holat in ('tasdiqlangan', 'qogoz')), 0) as tasdiqlangan_natural,
       p.jami_natural - coalesce(sum(b.hajm_natural) filter (where a.id is not null), 0) as qoldiq_natural,
       (count(a.id))::integer as akt_soni,
       (count(a.id) filter (where a.holat = 'yangi'))::integer as ochiq_akt_soni,
       trim_scale(coalesce(sum(b.hajm_natural) filter (where a.id is not null), 0))::text || '/' || trim_scale(p.jami_natural)::text || ' ' || p.birlik || ' yopildi' as matn
  from public.t2_aosr_pozitsiya p
  left join public.t2_qator_holat h on h.qator_id = p.qator_id
  left join public.t2_aosr_bog b on b.qator_id = p.qator_id and b.hajm_natural is not null
  left join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
 group by p.qator_id, h.obyekt_id, p.kompaniya_id, h.kod, h.nom, p.birlik, p.jami_natural;
revoke all on public.t2_aosr_natural_qamrov_v1 from public, anon, authenticated;
grant select on public.t2_aosr_natural_qamrov_v1 to service_role;

-- 8. Ruxsatlar: faqat service_role (shlyuz)
do $$
declare f text;
begin
  foreach f in array array[
    '_t2_aosr_natural_ishlatilgan_v1(bigint,bigint)', '_t2_aosr_ulush_ishlatilgan_v1(bigint,bigint)', '_t2_aosr_pozitsiya_belgila_v1(bigint,bigint,numeric,text)',
    '_t2_aosr_bog_natural_tr_v1()', 't2_aosr_pozitsiya_jami_v1(bigint,bigint,bigint,numeric,text,uuid)',
    't2_aosr_bog_hajm_v1(bigint,bigint,bigint,jsonb,uuid)', 't2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
