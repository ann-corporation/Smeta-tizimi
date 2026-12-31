-- 20270304120000 - SYOMKADAN HAJM v1 (qurai-davom: «geodezistga cho'kish kuzatuvi, s'yomkadan hajm yo'q»).
--
-- NEGA: qazilgan yoki to'kilgan tuproq va yo'l qatlami hajmi syomka otmetkasidan chiqadi, lekin tizimda uni hisoblaydigan joy yo'q edi: geodezist hajmni
--   boshqa dasturda yoki daftarda hisoblab, prorabga og'zaki aytardi; faktga qayerdan kelgani yozilmasdi.
-- NIMA:
--   * t2_aosr_ijro_hajm - bitta hajm hisobi: ikki sirt (oldingi va hozirgi otmetka), usuli, asbobi va qiyoslash muddati. Hajmni SERVER hisoblaydi:
--     setka (kvadratlar usuli), kesim (ko'ndalang kesimlar), qatlam (maydon x o'rtacha qalinlik); «dastur» - boshqa dastur natijasi, fayli majburiy;
--   * t2_aosr_ijro_hajm_bog - hajm qaysi smeta ishiga tegishli (bitta hajm bir nechta ishga: ekskavator, qo'lda, tashish) va faktga TAKLIFI.
-- FAKT YOZILMAYDI: taklif mavjud «Tasdiqlash kutilmoqda» navbatiga (t2_usta_fakt_qoralama) tushadi, faktga faqat fakt.write egasi tasdiqlaganda o'tadi.
--   Taklif = o'lchangan hajm - shu ORALIQDA faktga allaqachon yozilgani: prorab kunlik yozib borgan bo'lsa hajm ikki marta kirmaydi.
-- NOMA'LUM 0 EMAS: bitta otmetkasi yo'q nuqta bilan hisob saqlanmaydi. Yumshatish, siqilish koeffitsienti va zichlik TAXMIN QILINMAYDI: zichlikni odam
--   manbasi bilan yozadi. Loyiha sirtigacha hisoblangan hajm (reja) faktga taklif qilinmaydi. Smeta qatori o'zgarmaydi. PUL YO'Q.
-- TALAB: 20270303202000 (geodezist ish joyi), 20270303210800 (yozish sohasi). Prodga QO'LLANMAGAN.
begin;
set local lock_timeout = '3s';

do $$ begin
  if to_regprocedure('public._t2_aosr_ijro_yozish_rad_v1(bigint,bigint,bigint,bigint)') is null then
    raise exception '20270304120000: avval 20270303202000 qo''llanishi kerak';
  end if;
  if to_regprocedure('public._t2_yozuv_soha_v1(bigint,bigint,text)') is null then raise exception '20270304120000: avval 20270303210800 qo''llanishi kerak'; end if;
end $$;

create table if not exists public.t2_aosr_ijro_hajm (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  raqam text not null check (length(btrim(raqam)) between 1 and 100),
  sana date not null,
  oldingi_sana date,
  joy text not null check (length(btrim(joy)) between 2 and 500),
  usul text not null check (usul in ('setka', 'kesim', 'qatlam', 'dastur')),
  sirt_1 text not null default 'haqiqiy' check (sirt_1 in ('haqiqiy', 'loyiha')),
  sirt_2 text not null default 'haqiqiy' check (sirt_2 in ('haqiqiy', 'loyiha')),
  kiritma jsonb not null,
  hisob jsonb not null,
  kesish_m3 numeric check (kesish_m3 >= 0),
  tokish_m3 numeric check (tokish_m3 >= 0),
  maydon_m2 numeric check (maydon_m2 > 0),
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
  constraint t2_aosr_ijro_hajm_op_uq unique (kompaniya_id, operation_id),
  constraint t2_aosr_ijro_hajm_oraliq_chk check (oldingi_sana is null or oldingi_sana < sana),
  constraint t2_aosr_ijro_hajm_asbob_chk check (asbob_tekshiruv_sana <= asbob_amal_gacha)
);
create unique index if not exists t2_aosr_ijro_hajm_raqam_uq on public.t2_aosr_ijro_hajm (obyekt_id, raqam) where holat = 'faol';
create index if not exists t2_aosr_ijro_hajm_obyekt_ix on public.t2_aosr_ijro_hajm (obyekt_id, sana desc);
alter table public.t2_aosr_ijro_hajm enable row level security;
revoke all on table public.t2_aosr_ijro_hajm from public, anon, authenticated;

create table if not exists public.t2_aosr_ijro_hajm_bog (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  hajm_id bigint not null references public.t2_aosr_ijro_hajm(id),
  qator_id bigint not null references public.t2_qator(id),
  olchov text not null check (olchov in ('kesish', 'tokish', 'maydon')),
  qism numeric not null check (qism > 0),
  zichlik numeric check (zichlik is null or zichlik > 0),
  zichlik_manba text check (zichlik_manba is null or length(zichlik_manba) <= 300),
  birlik text not null,
  koef numeric not null check (koef > 0),
  olchov_hajm numeric not null check (olchov_hajm > 0),
  fakt_hajm numeric not null,
  taklif_hajm numeric check (taklif_hajm is null or taklif_hajm > 0),
  qoralama_id bigint references public.t2_usta_fakt_qoralama(id) on delete set null,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_aosr_ijro_hajm_bog_uq unique (hajm_id, qator_id, olchov),
  constraint t2_aosr_ijro_hajm_bog_zichlik_chk check ((zichlik is null) = (zichlik_manba is null))
);
create index if not exists t2_aosr_ijro_hajm_bog_qator_ix on public.t2_aosr_ijro_hajm_bog (qator_id);
alter table public.t2_aosr_ijro_hajm_bog enable row level security;
revoke all on table public.t2_aosr_ijro_hajm_bog from public, anon, authenticated;

-- Son: vergul ham nuqta; bo'sh - null. Chegaradan tashqari yoki son emas - xato (jim 0 bo'lmaydi).
create or replace function public._t2_aosr_ijro_son_v1(p text, p_kod text, p_chegara numeric default 100000) returns numeric
language plpgsql immutable set search_path = public, pg_temp as $$
declare s text := replace(btrim(coalesce(p, '')), ',', '.'); v numeric;
begin
  if s = '' then return null; end if;
  if s !~ '^[+-]?[0-9]{1,12}([.][0-9]{1,9})?$' then raise exception '%', p_kod using errcode = '22023'; end if;
  v := s::numeric;
  if abs(v) > p_chegara then raise exception '%', p_kod using errcode = '22023'; end if;
  return v;
end $$;

-- Smeta birligi: «100М3», «1000 М3 ГРУНТА», «М2», «Т». Ko'paytma faqat 10 ning darajasi (lib/birlik-kopaytma.ts bilan bir qoida). Tanilmasa - null.
create or replace function public._t2_aosr_ijro_birlik_v1(p text) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare s text := upper(regexp_replace(translate(btrim(coalesce(p, '')), '³²', '32'), '[[:space:] ]+', ' ', 'g')); m text[]; v_son text; v_koef numeric; v_asos text;
begin
  m := regexp_match(s, '^((?:[0-9]{1,3}(?: [0-9]{3})+)|[0-9]+)? ?(КУБ[.]? ?М|КВ[.]? ?М|М ?3|M ?3|М ?2|M ?2|ТОНН[АЫ]?|T|Т)(?![A-ZА-ЯЁ0-9·*/-])');
  if m is null then return null; end if;
  v_son := replace(coalesce(m[1], '1'), ' ', ''); v_koef := v_son::numeric;
  if v_koef not in (1, 10, 100, 1000, 10000, 100000, 1000000) then return null; end if;
  v_asos := case when m[2] ~ '3$|^КУБ' then 'm3' when m[2] ~ '2$|^КВ' then 'm2' else 't' end;
  return jsonb_build_object('asos', v_asos, 'koef', v_koef);
end $$;

-- HISOB. h = hozirgi otmetka - oldingi otmetka: manfiy - kesish (vyemka), musbat - to'kish (nasyp). Xato kiritma kod bilan rad etiladi:
--   OTMETKA (bitta otmetkasi yo'q nuqta), SHAKL (setka, kesim yoki maydon o'lchami), SON (son emas yoki chegaradan tashqari).
create or replace function public._t2_aosr_ijro_hajm_hisob_v1(p_usul text, p jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  a numeric; b numeric; nu integer; nq integer; i integer; j integer; k integer; n integer; e jsonb; z1 numeric; z2 numeric;
  h numeric[]; tash boolean[]; c numeric[]; sp numeric; sm numeric; sa numeric; v numeric; yolgiz numeric; b1 numeric; b2 numeric;
  kes numeric := 0; tok numeric := 0; may numeric := 0; toliq integer := 0; uch integer := 0;
  pk numeric; pk0 numeric; fk numeric; ft numeric; fk0 numeric; ft0 numeric; o1 numeric; o0 numeric; h1 numeric; h0 numeric; d numeric; x numeric;
  s numeric := 0; mn numeric; mx numeric; kesimlar jsonb := '[]'::jsonb;
begin
  if p_usul = 'setka' then
    a := public._t2_aosr_ijro_son_v1(p->>'a', 'SON', 1000); b := public._t2_aosr_ijro_son_v1(p->>'b', 'SON', 1000);
    if coalesce(p->>'ustun', '') !~ '^[0-9]{1,3}$' or coalesce(p->>'qator', '') !~ '^[0-9]{1,3}$' then raise exception 'SHAKL' using errcode = '22023'; end if;
    nu := (p->>'ustun')::int; nq := (p->>'qator')::int; n := nu * nq;
    if a is null or b is null or a <= 0 or b <= 0 or nu < 2 or nq < 2 or n > 2000 or jsonb_typeof(p->'tugunlar') is distinct from 'array' or jsonb_array_length(p->'tugunlar') <> n then
      raise exception 'SHAKL' using errcode = '22023'; end if;
    i := 0;
    for e in select t.x from jsonb_array_elements(p->'tugunlar') with ordinality t(x, tr) order by t.tr loop
      i := i + 1; tash[i] := coalesce(e->>'tashqi', '') = 'true'; h[i] := null;
      if not tash[i] then
        z1 := public._t2_aosr_ijro_son_v1(e->>'z1', 'SON', 9000); z2 := public._t2_aosr_ijro_son_v1(e->>'z2', 'SON', 9000);
        if z1 is null or z2 is null then raise exception 'OTMETKA' using errcode = '22023', detail = i::text; end if;
        h[i] := z2 - z1;
      end if;
    end loop;
    for j in 0 .. nq - 2 loop for i in 1 .. nu - 1 loop
      c := array[]::numeric[];
      foreach k in array array[j * nu + i, j * nu + i + 1, (j + 1) * nu + i, (j + 1) * nu + i + 1] loop if not tash[k] then c := c || h[k]; end if; end loop;
      n := cardinality(c);
      if n < 3 then continue; end if;                                  -- uchastkadan tashqarida
      select coalesce(sum(u) filter (where u > 0), 0), coalesce(sum(-u) filter (where u < 0), 0) into sp, sm from unnest(c) u;
      sa := sp + sm;
      if n = 4 then
        toliq := toliq + 1; may := may + a * b;
        if sa > 0 then tok := tok + a * b / 4 * sp * sp / sa; kes := kes + a * b / 4 * sm * sm / sa; end if;
      else                                                             -- chegaradagi uchburchak: prizma, nol chizig'i kessa - aniq bo'linadi
        uch := uch + 1; may := may + a * b / 2;
        if sp = 0 or sm = 0 then tok := tok + a * b / 2 * sp / 3; kes := kes + a * b / 2 * sm / 3;
        else
          select u into yolgiz from unnest(c) u where sign(u) <> 0 and (select count(*) from unnest(c) w where sign(w) = sign(u)) = 1 order by abs(u) desc limit 1;
          if exists (select 1 from unnest(c) u where u = 0) then       -- bir uchi nolda: har ishora o'z uchburchagida
            tok := tok + a * b / 2 / 3 * sp * sp / sa; kes := kes + a * b / 2 / 3 * sm * sm / sa;
          else
            select min(abs(u)), max(abs(u)) into b1, b2 from unnest(c) u where sign(u) <> sign(yolgiz);
            v := a * b / 2 / 3 * abs(yolgiz) ^ 3 / ((abs(yolgiz) + b1) * (abs(yolgiz) + b2));   -- yolg'iz uch tomoni
            x := a * b / 2 * (sp - sm) / 3;                                                       -- ayirma (to'kish - kesish)
            if yolgiz > 0 then tok := tok + v; kes := kes + v - x; else kes := kes + v; tok := tok + v + x; end if;
          end if;
        end if;
      end if;
    end loop; end loop;
    if toliq + uch = 0 then raise exception 'SHAKL' using errcode = '22023'; end if;
    return jsonb_build_object('kesish', round(kes, 3), 'tokish', round(tok, 3), 'maydon', round(may, 3), 'katak', toliq, 'uchburchak', uch);

  elsif p_usul = 'kesim' then
    if jsonb_typeof(p->'kesimlar') is distinct from 'array' or jsonb_array_length(p->'kesimlar') not between 2 and 300 then raise exception 'SHAKL' using errcode = '22023'; end if;
    i := 0; pk0 := null;
    for e in select t.x from jsonb_array_elements(p->'kesimlar') with ordinality t(x, tr) order by t.tr loop
      i := i + 1; pk := public._t2_aosr_ijro_son_v1(e->>'pk', 'SON', 10000000);
      if pk is null or (pk0 is not null and pk <= pk0) then raise exception 'SHAKL' using errcode = '22023', detail = i::text; end if;
      if jsonb_typeof(e->'nuqtalar') = 'array' and jsonb_array_length(e->'nuqtalar') > 0 then
        if jsonb_array_length(e->'nuqtalar') not between 2 and 100 then raise exception 'SHAKL' using errcode = '22023', detail = i::text; end if;
        fk := 0; ft := 0; o0 := null; h0 := null;
        for j in 0 .. jsonb_array_length(e->'nuqtalar') - 1 loop
          o1 := public._t2_aosr_ijro_son_v1(e->'nuqtalar'->j->>'o', 'SON'); z1 := public._t2_aosr_ijro_son_v1(e->'nuqtalar'->j->>'z1', 'SON', 9000);
          z2 := public._t2_aosr_ijro_son_v1(e->'nuqtalar'->j->>'z2', 'SON', 9000);
          if z1 is null or z2 is null then raise exception 'OTMETKA' using errcode = '22023', detail = i::text; end if;
          if o1 is null or (o0 is not null and o1 <= o0) then raise exception 'SHAKL' using errcode = '22023', detail = i::text; end if;
          h1 := z2 - z1;
          if o0 is not null then
            d := o1 - o0;
            if h0 * h1 >= 0 then
              if h0 + h1 >= 0 then ft := ft + (h0 + h1) / 2 * d; else fk := fk - (h0 + h1) / 2 * d; end if;
            else
              x := d * abs(h0) / (abs(h0) + abs(h1));
              if h0 > 0 then ft := ft + h0 * x / 2; fk := fk - h1 * (d - x) / 2; else fk := fk - h0 * x / 2; ft := ft + h1 * (d - x) / 2; end if;
            end if;
          end if;
          o0 := o1; h0 := h1;
        end loop;
      else
        fk := public._t2_aosr_ijro_son_v1(e->>'f_kesish', 'SON', 1000000); ft := public._t2_aosr_ijro_son_v1(e->>'f_tokish', 'SON', 1000000);
        if fk is null or ft is null then raise exception 'OTMETKA' using errcode = '22023', detail = i::text; end if;
        if fk < 0 or ft < 0 then raise exception 'SON' using errcode = '22023'; end if;
      end if;
      if pk0 is not null then kes := kes + (fk0 + fk) / 2 * (pk - pk0); tok := tok + (ft0 + ft) / 2 * (pk - pk0); may := may + (pk - pk0); end if;
      kesimlar := kesimlar || jsonb_build_array(jsonb_build_object('pk', pk, 'f_kesish', round(fk, 4), 'f_tokish', round(ft, 4)));
      pk0 := pk; fk0 := fk; ft0 := ft;
    end loop;
    return jsonb_build_object('kesish', round(kes, 3), 'tokish', round(tok, 3), 'uzunlik', may, 'kesim', i, 'kesimlar', kesimlar);

  elsif p_usul = 'qatlam' then
    a := public._t2_aosr_ijro_son_v1(p->>'uzunlik', 'SON', 1000000); b := public._t2_aosr_ijro_son_v1(p->>'eni', 'SON', 100000);
    may := coalesce(public._t2_aosr_ijro_son_v1(p->>'maydon', 'SON', 100000000), a * b);
    if may is null or may <= 0 or coalesce(a, 1) <= 0 or coalesce(b, 1) <= 0 or jsonb_typeof(p->'nuqtalar') is distinct from 'array' or jsonb_array_length(p->'nuqtalar') not between 1 and 500 then
      raise exception 'SHAKL' using errcode = '22023'; end if;
    i := 0;
    for e in select t.x from jsonb_array_elements(p->'nuqtalar') with ordinality t(x, tr) order by t.tr loop
      i := i + 1;
      v := public._t2_aosr_ijro_son_v1(e->>'h_mm', 'SON', 100000) / 1000;                          -- shurf yoki kern: qalinlik to'g'ridan-to'g'ri
      if v is null then
        z1 := public._t2_aosr_ijro_son_v1(e->>'z1', 'SON', 9000); z2 := public._t2_aosr_ijro_son_v1(e->>'z2', 'SON', 9000);
        if z1 is null or z2 is null then raise exception 'OTMETKA' using errcode = '22023', detail = i::text; end if;
        v := z2 - z1;
      end if;
      if v < 0 then raise exception 'QALINLIK' using errcode = '22023', detail = i::text; end if;   -- qatlam usti tagidan past
      s := s + v; mn := least(mn, v); mx := greatest(mx, v);
    end loop;
    if s = 0 then raise exception 'QALINLIK' using errcode = '22023'; end if;
    return jsonb_build_object('kesish', null, 'tokish', round(may * s / i, 3), 'maydon', round(may, 3), 'nuqta', i,
      'ortacha_mm', round(s / i * 1000, 1), 'min_mm', round(mn * 1000, 1), 'max_mm', round(mx * 1000, 1), 'loyiha_mm', public._t2_aosr_ijro_son_v1(p->>'loyiha_mm', 'SON', 100000));

  elsif p_usul = 'dastur' then
    fk := public._t2_aosr_ijro_son_v1(p->>'kesish', 'SON', 1000000000); ft := public._t2_aosr_ijro_son_v1(p->>'tokish', 'SON', 1000000000); may := public._t2_aosr_ijro_son_v1(p->>'maydon', 'SON', 100000000);
    if length(btrim(coalesce(p->>'dastur', ''))) < 2 or (fk is null and ft is null) then raise exception 'SHAKL' using errcode = '22023'; end if;
    if coalesce(fk, 0) < 0 or coalesce(ft, 0) < 0 or may <= 0 then raise exception 'SON' using errcode = '22023'; end if;
    return jsonb_build_object('kesish', round(fk, 3), 'tokish', round(ft, 3), 'maydon', round(may, 3), 'dastur', left(btrim(p->>'dastur'), 100));
  end if;
  raise exception 'USUL' using errcode = '22023';
end $$;

-- Shu ishning (dan, gacha] oralig'idagi fakti. Filtri _t2_qator_holat_v2 dagi direct_fakt_hajm bilan bir xil (tur = fakt, bekor emas); u sanani bilmagani uchun alohida.
create or replace function public._t2_aosr_ijro_fakt_oraliq_v1(p_qator_id bigint, p_dan date, p_gacha date) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  -- versiya: tarix (fakt yozuvlari aniq qator id si bo'yicha)
  select coalesce(sum(aq.hajm), 0) from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
   where aq.qator_id = p_qator_id and a.tur = 'fakt' and a.holat <> 'bekor' and (a.sana is null or ((p_dan is null or a.sana > p_dan) and a.sana <= p_gacha));
$$;

-- Eshik: ruxsat (document.write yoki survey.write), obyekt doirasi hamma uchun. null - mumkin.
create or replace function public._t2_aosr_ijro_olchov_rad_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_document_id bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v text;
begin
  v := public._t2_aosr_ijro_yozish_rad_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_document_id);
  if v is not null then return v; end if;
  v := public._t2_aosr_ijro_bog_tekshir(p_kompaniya_id, p_obyekt_id, null, null, p_document_id);
  if v is not null then return v; end if;
  if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then return 'OBYEKT_DOIRA'; end if;
  return null;
end $$;

-- Kim YOZADI: geodezist (survey.write) yoki akt, fakt, F-2 ishi bor lavozim (PTO, prorab, bosh muhandis, rahbariyat). document.write ning o'zi yetmaydi:
-- u laborant, yurist, ekspert, loyihachi, smetachi va mehnat muhofazasida ham bor. O'qish avvalgidek. Shlyuzdagi egizagi: write-command-policy.ts ('geodeziya').
create or replace function public._t2_aosr_ijro_olchov_yoza_v1(p_kompaniya_id bigint, p_actor_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'survey.write'), false) or public._t2_yozuv_soha_v1(p_kompaniya_id, p_actor_id, 'aosr');
$$;

-- Hajm hisobini yozish. Hajm har doim serverda qayta hisoblanadi; ekrandagi son faqat ko'rsatish uchun.
create or replace function public.t2_aosr_ijro_hajm_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_document_id bigint, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb := coalesce(p_malumot, '{}'::jsonb); v_old public.t2_aosr_ijro_hajm; v_err text; v_joy text; v_usul text := m->>'usul'; v_sana date; v_old_sana date; v_ts date; v_ag date;
  h jsonb; v_id bigint; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_aosr_ijro_olchov_yoza_v1(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED: geodeziya' using errcode = '42501'; end if;
  v_err := public._t2_aosr_ijro_olchov_rad_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_document_id);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_old from public.t2_aosr_ijro_hajm where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'hisob', v_old.hisob, 'qayta', true); end if;
  if length(btrim(coalesce(m->>'raqam', ''))) < 1 then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK'); end if;
  if length(btrim(coalesce(m->>'joy', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'JOY_KERAK'); end if;
  if length(btrim(coalesce(m->>'asbob_nom', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'ASBOB_KERAK'); end if;
  if length(btrim(coalesce(m->>'bajardi_fio', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'BAJARDI_KERAK'); end if;
  if coalesce(m->>'sirt_1', 'haqiqiy') not in ('haqiqiy', 'loyiha') or coalesce(m->>'sirt_2', 'haqiqiy') not in ('haqiqiy', 'loyiha') then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end if;
  if v_usul is null or v_usul not in ('setka', 'kesim', 'qatlam', 'dastur') then return jsonb_build_object('ok', false, 'code', 'USUL'); end if;
  if v_usul = 'dastur' and p_document_id is null then return jsonb_build_object('ok', false, 'code', 'FAYL_KERAK'); end if;
  begin
    v_sana := coalesce(nullif(m->>'sana', '')::date, v_bugun); v_old_sana := nullif(m->>'oldingi_sana', '')::date;
    v_ts := nullif(m->>'asbob_tekshiruv_sana', '')::date; v_ag := nullif(m->>'asbob_amal_gacha', '')::date;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end;
  if v_sana > v_bugun or v_old_sana >= v_sana then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if v_ts is null or v_ag is null then return jsonb_build_object('ok', false, 'code', 'QIYOSLASH_KERAK'); end if;
  if v_ts > v_sana or v_ag < v_sana then return jsonb_build_object('ok', false, 'code', 'ASBOB_MUDDATI_OTGAN'); end if;
  begin
    h := public._t2_aosr_ijro_hajm_hisob_v1(v_usul, m->'kiritma');
  exception when sqlstate '22023' then
    get stacked diagnostics v_err = message_text, v_joy = pg_exception_detail;
    return jsonb_build_object('ok', false, 'code', 'HISOB_' || v_err, 'joy', nullif(v_joy, ''));
  end;
  begin
    insert into public.t2_aosr_ijro_hajm (kompaniya_id, obyekt_id, raqam, sana, oldingi_sana, joy, usul, sirt_1, sirt_2, kiritma, hisob, kesish_m3, tokish_m3, maydon_m2,
      asbob_nom, asbob_raqam, asbob_tekshiruv_sana, asbob_amal_gacha, bajardi_fio, document_id, izoh, actor_id, operation_id)
    values (p_kompaniya_id, p_obyekt_id, left(btrim(m->>'raqam'), 100), v_sana, v_old_sana, left(btrim(m->>'joy'), 500), v_usul, coalesce(m->>'sirt_1', 'haqiqiy'), coalesce(m->>'sirt_2', 'haqiqiy'),
      m->'kiritma', h, (h->>'kesish')::numeric, (h->>'tokish')::numeric, (h->>'maydon')::numeric,
      left(btrim(m->>'asbob_nom'), 200), left(nullif(btrim(coalesce(m->>'asbob_raqam', '')), ''), 100), v_ts, v_ag, left(btrim(m->>'bajardi_fio'), 200), p_document_id,
      left(nullif(btrim(coalesce(m->>'izoh', '')), ''), 1000), p_actor_id, p_operation_id)
    returning id into v_id;
  exception when unique_violation then return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND'); end;
  perform public.t2_audit_yoz(p_kompaniya_id, 'syomka_hajmi_yozildi', 'aosr', p_obyekt_id,
    format('hajm_id=%s; usul=%s; kesish=%s; tokish=%s; actor_id=%s', v_id, v_usul, h->>'kesish', h->>'tokish', p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'hisob', h);
end $$;

-- Amal: 'bogla' (faqat ish bilan solishtirish), 'taklif' (prorab tasdig'iga yuborish), 'bekor' (sabab bilan).
create or replace function public.t2_aosr_ijro_hajm_holat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_hajm_id bigint, p_amal text, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb := coalesce(p_malumot, '{}'::jsonb); g public.t2_aosr_ijro_hajm; v_err text; v_huquq text; v_prev jsonb; v_sabab text := nullif(btrim(coalesce(m->>'sabab', '')), '');
  v_qator public.t2_qator; v_b jsonb; v_olchov text := m->>'olchov'; v_jami numeric; v_qism numeric; v_zich numeric; v_manba text; v_o numeric; v_f numeric; v_t numeric;
  v_bog public.t2_aosr_ijro_hajm_bog; v_qor bigint; v_code text; r jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_huquq := public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_kompaniya_command_log where operation_id = p_operation_id and actor_id = p_actor_id;
  if found then return v_prev || jsonb_build_object('qayta', true); end if;
  select * into g from public.t2_aosr_ijro_hajm where id = p_hajm_id and kompaniya_id = p_kompaniya_id and holat = 'faol' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not public._t2_aosr_ijro_olchov_yoza_v1(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED: geodeziya' using errcode = '42501'; end if;
  v_err := public._t2_aosr_ijro_olchov_rad_v1(p_kompaniya_id, p_actor_id, g.obyekt_id, null);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
  if v_huquq = 'geodezist' and g.actor_id <> p_actor_id then return jsonb_build_object('ok', false, 'code', 'BEGONA_YOZUV'); end if;

  if p_amal = 'bekor' then
    if v_sabab is null or length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    perform 1 from public.t2_usta_fakt_qoralama u where u.id in (select b.qoralama_id from public.t2_aosr_ijro_hajm_bog b where b.hajm_id = g.id) for update;
    if exists (select 1 from public.t2_aosr_ijro_hajm_bog b join public.t2_usta_fakt_qoralama u on u.id = b.qoralama_id where b.hajm_id = g.id and u.holat = 'tasdiqlangan') then
      return jsonb_build_object('ok', false, 'code', 'FAKTGA_OTGAN'); end if;
    update public.t2_usta_fakt_qoralama u set holat = 'rad', qaror_actor_id = p_actor_id, qaror_vaqt = now(), qaror_izoh = left('Syomka hajmi bekor qilindi: ' || v_sabab, 500)
     where u.holat = 'qoralama' and u.id in (select b.qoralama_id from public.t2_aosr_ijro_hajm_bog b where b.hajm_id = g.id);
    update public.t2_aosr_ijro_hajm set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = g.id;
    r := jsonb_build_object('ok', true, 'id', g.id, 'holat', 'bekor');

  elsif p_amal in ('bogla', 'taklif') then
    if coalesce(m->>'qator_id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA'); end if;
    select * into v_qator from public.t2_qator q where q.id = (m->>'qator_id')::bigint and q.obyekt_id = g.obyekt_id and q.tur = 'bl' and q.versiya_holat = 'faol';
    if not found then return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA'); end if;
    v_jami := case v_olchov when 'kesish' then g.kesish_m3 when 'tokish' then g.tokish_m3 when 'maydon' then g.maydon_m2 end;
    if v_jami is null or v_jami <= 0 then return jsonb_build_object('ok', false, 'code', 'OLCHOV_YOQ'); end if;
    begin
      v_qism := coalesce(public._t2_aosr_ijro_son_v1(m->>'qism', 'SON', 1000000000), v_jami); v_zich := public._t2_aosr_ijro_son_v1(m->>'zichlik', 'SON', 100);
    exception when sqlstate '22023' then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end;
    if v_qism <= 0 or v_qism > v_jami then return jsonb_build_object('ok', false, 'code', 'QISM_KOP', 'jami', v_jami); end if;
    v_b := public._t2_aosr_ijro_birlik_v1(v_qator.birlik); v_manba := nullif(btrim(coalesce(m->>'zichlik_manba', '')), '');
    if v_b is null or (v_b->>'asos' = 'm2') <> (v_olchov = 'maydon') then return jsonb_build_object('ok', false, 'code', 'BIRLIK_MOS_EMAS', 'birlik', v_qator.birlik); end if;
    if v_b->>'asos' = 't' then
      if v_zich is null or v_zich <= 0 or length(coalesce(v_manba, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'ZICHLIK_KERAK'); end if;
    else v_zich := null; v_manba := null; end if;
    v_o := round(v_qism * coalesce(v_zich, 1) / (v_b->>'koef')::numeric, 5);
    if v_o <= 0 then return jsonb_build_object('ok', false, 'code', 'OLCHOV_YOQ'); end if;
    -- Shu ishning faktiga bir vaqtda ikki taklif kirmasin.
    perform pg_advisory_xact_lock(hashtextextended('t2_aosr_ijro_hajm:' || v_qator.id, 0));
    v_f := public._t2_aosr_ijro_fakt_oraliq_v1(v_qator.id, g.oldingi_sana, g.sana);
    select * into v_bog from public.t2_aosr_ijro_hajm_bog b where b.hajm_id = g.id and b.qator_id = v_qator.id and b.olchov = v_olchov for update;
    if v_bog.qoralama_id is not null and exists (select 1 from public.t2_usta_fakt_qoralama u where u.id = v_bog.qoralama_id and u.holat in ('qoralama', 'tasdiqlangan')) then
      return jsonb_build_object('ok', false, 'code', 'TAKLIF_BOR'); end if;
    if p_amal = 'taklif' then
      if g.sirt_1 <> 'haqiqiy' or g.sirt_2 <> 'haqiqiy' then return jsonb_build_object('ok', false, 'code', 'LOYIHA_SIRTI'); end if;
      -- Shu oraliqda tasdiq kutayotgan boshqa hajm bo'lsa u faktga o'tgach ikki marta sanaladi: avval prorab uni hal qiladi.
      if exists (select 1 from public.t2_usta_fakt_qoralama u where u.qator_id = v_qator.id and u.holat = 'qoralama' and (g.oldingi_sana is null or u.sana > g.oldingi_sana) and u.sana <= g.sana) then
        return jsonb_build_object('ok', false, 'code', 'KUTAYOTGAN_BOR'); end if;
      v_t := v_o - v_f;
      if v_t > 0 then
        insert into public.t2_usta_fakt_qoralama (kompaniya_id, obyekt_id, qator_id, sana, hajm, izoh, foto_hujjat_id, operation_id, yozgan_actor_id)
        values (p_kompaniya_id, g.obyekt_id, v_qator.id, g.sana, v_t, left(format('Syomka № %s, %s: %s %s m%s%s%s', g.raqam, g.joy,
            case v_olchov when 'kesish' then 'qazilgan' when 'tokish' then 'to''kilgan' else 'maydon' end, trim_scale(v_qism), case v_olchov when 'maydon' then '2' else '3' end,
            case when v_zich is not null then format(', zichlik %s t/m3 (%s)', trim_scale(v_zich), v_manba) else '' end,
            case when v_f <> 0 then format('; jami %s, shu davrda faktda %s bor edi', trim_scale(v_o), trim_scale(v_f)) else '' end), 500), null, p_operation_id, p_actor_id)
        returning id into v_qor;
      else v_t := null; v_code := 'FAKT_KOP'; end if;                 -- faktda o'lchangandan kam emas: taklif yo'q, farq ko'rinadi
    end if;
    insert into public.t2_aosr_ijro_hajm_bog (kompaniya_id, obyekt_id, hajm_id, qator_id, olchov, qism, zichlik, zichlik_manba, birlik, koef, olchov_hajm, fakt_hajm, taklif_hajm, qoralama_id, actor_id)
    values (p_kompaniya_id, g.obyekt_id, g.id, v_qator.id, v_olchov, v_qism, v_zich, left(v_manba, 300), v_qator.birlik, (v_b->>'koef')::numeric, v_o, v_f, v_t, v_qor, p_actor_id)
    on conflict on constraint t2_aosr_ijro_hajm_bog_uq do update set qism = excluded.qism, zichlik = excluded.zichlik, zichlik_manba = excluded.zichlik_manba, birlik = excluded.birlik,
      koef = excluded.koef, olchov_hajm = excluded.olchov_hajm, fakt_hajm = excluded.fakt_hajm, taklif_hajm = excluded.taklif_hajm, qoralama_id = excluded.qoralama_id, yangilandi = now();
    r := jsonb_strip_nulls(jsonb_build_object('ok', true, 'id', g.id, 'qator_id', v_qator.id, 'olchov_hajm', v_o, 'fakt_hajm', v_f, 'taklif_hajm', v_t, 'code', v_code));
  else
    return jsonb_build_object('ok', false, 'code', 'AMAL');
  end if;
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_hajm_holat_v1', r);
  perform public.t2_audit_yoz(p_kompaniya_id, 'syomka_hajmi_' || p_amal, 'aosr', g.obyekt_id, format('hajm_id=%s; qator_id=%s; taklif=%s; actor_id=%s', g.id, v_qator.id, v_t, p_actor_id), 'actor:' || p_actor_id, null);
  return r;
end $$;

-- O'qish. p_yozuv_id null - ro'yxat va bog'lash mumkin bo'lgan ishlar; id berilsa - o'sha hisob to'liq kiritmasi bilan (hujjat va «davom ettirish» uchun).
create or replace function public.t2_aosr_ijro_geodezist_hajm_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_yozuv_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_err text; v_men boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_men := public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id) = 'geodezist';
  v_err := public._t2_aosr_ijro_olchov_rad_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, null);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
  if p_yozuv_id is not null then
    return coalesce((select jsonb_build_object('ok', true, 'id', h.id, 'kiritma', h.kiritma, 'hisob', h.hisob) from public.t2_aosr_ijro_hajm h
      where h.id = p_yozuv_id and h.kompaniya_id = p_kompaniya_id and h.obyekt_id = p_obyekt_id), jsonb_build_object('ok', false, 'code', 'TOPILMADI'));
  end if;
  return jsonb_build_object('ok', true, 'yozadi', public._t2_aosr_ijro_olchov_yoza_v1(p_kompaniya_id, p_actor_id),
    'yozuvlar', coalesce((select jsonb_agg(z.j order by z.sana desc, z.id desc) from (
      select h.id, h.sana, jsonb_build_object('id', h.id, 'raqam', h.raqam, 'sana', h.sana, 'oldingi_sana', h.oldingi_sana, 'joy', h.joy, 'usul', h.usul, 'sirt_1', h.sirt_1, 'sirt_2', h.sirt_2,
        'hisob', h.hisob - 'kesimlar', 'kesish', h.kesish_m3, 'tokish', h.tokish_m3, 'maydon', h.maydon_m2, 'asbob_nom', h.asbob_nom, 'asbob_raqam', h.asbob_raqam,
        'asbob_tekshiruv_sana', h.asbob_tekshiruv_sana, 'asbob_amal_gacha', h.asbob_amal_gacha, 'bajardi_fio', h.bajardi_fio, 'izoh', h.izoh, 'holat', h.holat, 'bekor_sabab', h.bekor_sabab,
        'meniki', h.actor_id = p_actor_id, 'document_id', h.document_id, 'fayl', (select d.original_filename from public.t2_document_registry d where d.id = h.document_id and d.kompaniya_id = h.kompaniya_id),
        'boglar', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'qator_id', b.qator_id, 'kod', q.kod, 'nom', q.nom, 'birlik', b.birlik, 'olchov', b.olchov, 'qism', b.qism, 'olchov_hajm', b.olchov_hajm,
            'fakt_hajm', b.fakt_hajm, 'taklif_hajm', b.taklif_hajm, 'zichlik', b.zichlik, 'holat', u.holat, 'qaror_izoh', u.qaror_izoh, 'qaror_vaqt', u.qaror_vaqt) order by b.id)
          from public.t2_aosr_ijro_hajm_bog b join public.t2_qator q on q.id = b.qator_id left join public.t2_usta_fakt_qoralama u on u.id = b.qoralama_id where b.hajm_id = h.id), '[]'::jsonb)) as j
      from public.t2_aosr_ijro_hajm h where h.obyekt_id = p_obyekt_id and h.kompaniya_id = p_kompaniya_id and (h.holat = 'faol' or (v_men and h.actor_id = p_actor_id))
      order by h.sana desc, h.id desc limit 200) z), '[]'::jsonb),
    -- Hajm, qatlam yoki tonna bilan o'lchanadigan smeta ishlari (faol versiya), narxsiz. Fakt - yagona manbadan.
    'ishlar', coalesce((select jsonb_agg(jsonb_build_object('qator_id', q.id, 'kod', q.kod, 'nom', q.nom, 'birlik', q.birlik, 'asos', q.b->>'asos', 'koef', (q.b->>'koef')::numeric, 'bolim', o.nom,
          'smeta_hajm', q.smeta_hajm, 'fakt_hajm', q.fakt_hajm) order by q.id)
        from (select x.id, x.kod, x.nom, x.birlik, x.ota_id, x.smeta_hajm, x.fakt_hajm, public._t2_aosr_ijro_birlik_v1(x.birlik) as b
                from public._t2_qator_holat_v2(array[p_obyekt_id]) x where x.tur = 'bl' and x.versiya_holat = 'faol') q
        left join public.t2_qator o on o.id = q.ota_id where q.b is not null), '[]'::jsonb));
end $$;

-- Taklif yuborilgandan keyin prorab shu davrga faktni o'zi yozib qo'ygan yoki usta hajmini birga tasdiqlayotgan bo'lsa, hajm ikki marta kirardi:
-- tasdiqlash (t2_usta_fakt_qaror_v1) shu holatda to'xtaydi. Amaldagi tanaga faqat shu tekshiruv qo'shiladi (/*GEO-1*/); syomka taklifi bo'lmasa xulq o'zgarmaydi.
create or replace function public._t2_aosr_ijro_hajm_eskirgan_v1(p_kompaniya_id bigint, p_idlar bigint[]) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_aosr_ijro_hajm_bog b join public.t2_aosr_ijro_hajm h on h.id = b.hajm_id join public.t2_usta_fakt_qoralama u on u.id = b.qoralama_id
    where u.id = any(p_idlar) and u.kompaniya_id = p_kompaniya_id and u.holat = 'qoralama'
      and (public._t2_aosr_ijro_fakt_oraliq_v1(b.qator_id, h.oldingi_sana, h.sana) <> b.fakt_hajm
        or exists (select 1 from public.t2_usta_fakt_qoralama x where x.id = any(p_idlar) and x.id <> u.id and x.qator_id = u.qator_id and x.holat = 'qoralama'
             and (h.oldingi_sana is null or x.sana > h.oldingi_sana) and x.sana <= h.sana)));
$$;
do $do$
declare d text; c constant text := $s$  if p_qaror = 'rad' then$s$;
begin
  d := pg_get_functiondef('public.t2_usta_fakt_qaror_v1(bigint,bigint,bigint[],text,text,uuid)'::regprocedure);
  if position('/*GEO-1*/' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, c, ''))) / length(c) <> 1 then raise exception 'KUTILMAGAN_TANA: t2_usta_fakt_qaror_v1'; end if;
  execute replace(d, c, $s$  /*GEO-1*/ if p_qaror = 'tasdiqlangan' and public._t2_aosr_ijro_hajm_eskirgan_v1(p_kompaniya_id, p_qoralama_ids) then
    return jsonb_build_object('ok', false, 'code', 'SYOMKA_ESKIRGAN');
  end if; /*/GEO-1*/
$s$ || c);
end $do$;

do $g$
declare f text;
begin
  foreach f in array array['_t2_aosr_ijro_son_v1(text,text,numeric)', '_t2_aosr_ijro_birlik_v1(text)', '_t2_aosr_ijro_hajm_hisob_v1(text,jsonb)', '_t2_aosr_ijro_fakt_oraliq_v1(bigint,date,date)',
    '_t2_aosr_ijro_olchov_rad_v1(bigint,bigint,bigint,bigint)', '_t2_aosr_ijro_olchov_yoza_v1(bigint,bigint)', '_t2_aosr_ijro_hajm_eskirgan_v1(bigint,bigint[])', 't2_aosr_ijro_hajm_yoz_v1(bigint,bigint,bigint,bigint,jsonb,uuid)',
    't2_aosr_ijro_hajm_holat_v1(bigint,bigint,bigint,text,jsonb,uuid)', 't2_aosr_ijro_geodezist_hajm_v1(bigint,bigint,bigint,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
comment on table public.t2_aosr_ijro_hajm is 'Syomkadan hajm hisobi (server hisoblaydi). Fakt emas, pul yo''q.';
comment on table public.t2_aosr_ijro_hajm_bog is 'Syomka hajmining smeta ishiga bog''i va faktga taklifi (tasdiq - t2_usta_fakt_qaror_v1 orqali odamniki).';

commit;
