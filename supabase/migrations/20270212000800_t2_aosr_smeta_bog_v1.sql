-- 20270212000800 - АОСР <-> smeta qatori OMMAVIY BOG'LASH, «akt yo'q» hisoboti (bog'lanmaganlar alohida), avto-qoralama, akt hajmi = F-2 hajmi nazorati.
-- PTO talabi A1 / A9 / A10 (D:\BOG_MIYASI\90_HISOBOTLAR\2026-12-08_QURAI_MUAMMOLAR_PAKETI\01_AOSR_TAHLIL.md).
-- Muammo: 1231 aktning 976 tasi t2_aosr_bog da yo'q -> t2_aosr_coverage «810/810 aktsiz» ko'rsatadi (akt bor, lekin bog'lanmagan).
-- Yangi JADVAL YO'Q: mavjud t2_aosr_bog (aosr_id, qator_id, hajm) ishlatiladi; yozuvchi yagona yo'l - shu migratsiyadagi t2_aosr_bog_ommaviy_v1
-- (yoki mavjud t2_aosr_bog_hajm_v1). Funksiyalar t2_aosr* prefiksi = ijro domeni (domen.ts da yangi prefiks KERAK EMAS).
--   _t2_aosr_tok_v1(text)                       - matn -> 5 belgili o'zak to'plami (taklif ballari uchun, immutable)
--   _t2_aosr_taklif_v1(obyekt, aosr_idlar, top) - har akt uchun top-N smeta ISH (bl) qatori: ball = 0.7*nom + 0.3*material (IDF og'irligi bilan)
--   t2_aosr_bog_taklif_v1   (o'qish)            - bog'lanmagan aktlar + top-3 taklif + qamrov sanog'i
--   t2_aosr_bog_ommaviy_v1  (yozish)            - tanlangan (akt, qator) juftlarini tasdiqlash: dry_run (standart) -> tasdiq; audit; takror xavfsiz
--   _t2_aosr_yetishmaydi_v1(obyekt)             - yashirin ish (bl) holati: akt_bor | boglanmagan_taklif | akt_yoq (fakt>0 yoki F-2 tasdiqlangan/qoralama)
--   t2_aosr_yetishmaydi_v1  (o'qish)            - «qaysi yashirin ishga akt yo'q» hisoboti (bog'lanmagan aktlar ALOHIDA satrda)
--   t2_aosr_avto_qoralama_v1(yozish)            - akt_yoq ishlar uchun QORALAMA akt (mavjud t2_aosr_asos_qoralama_v1 orqali; holat 'yangi', tasdiqlamaydi)
--   t2_aosr_hajm_farq_v1    (o'qish)            - akt hajmi (t2_aosr_bog.hajm) vs F-2 (tasdiqlangan) hajmi; F-2 yo'q bo'lsa fakt bilan; NULL = noma'lum, 0 emas
-- PUL HISOBI YO'Q (faqat hajm, holat, ball). Smeta qatorlari O'ZGARMAYDI (faqat o'qiladi). Tenant: kompaniya a'zoligi + obyekt shu kompaniyaniki.
-- Rollback: 20270212000800_t2_aosr_smeta_bog_v1.rollback.sql.
set local statement_timeout = '300s';

-- 1. Tokenizator: kichik harf, harf/raqam bo'lmaganlar bo'sh joyga, >=4 belgili so'zlar, umumiy so'zlar tashlanadi, 5 belgilik o'zak.
create or replace function public._t2_aosr_tok_v1(p text) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct left(w, 5)), '{}'::text[])
    from regexp_split_to_table(regexp_replace(lower(coalesce(p, '')), '[^а-яёa-z0-9]+', ' ', 'g'), ' ') w
   where length(w) >= 4
     and w <> all (array['выполнение', 'выполнен', 'выполнены', 'работы', 'работ', 'проектной', 'документацией', 'согласно'])
$$;

-- 2. Taklif hisobi: har akt uchun top-N smeta ISH qatori (faqat bl; resurslar otasi orqali - A7). ball in [0,1].
--    nom_ball = akt ish_nomi so'zlarining qator nomi bilan IDF-og'irlikli ulushi; mat_ball = akt materiallari ~ qator resurslari nomi.
--    taklif_hajm = fakt - allaqachon bog'langan hajm (fakt yo'q/<=0 -> NULL: noma'lum, 0 emas).
create or replace function public._t2_aosr_taklif_v1(p_obyekt_id bigint, p_aosr_ids bigint[], p_top integer default 3)
returns table (aosr_id bigint, qator_id bigint, tartib integer, ball numeric, nom_ball numeric, mat_ball numeric, fakt_hajm numeric, taklif_hajm numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with a as (
    select x.id, public._t2_aosr_tok_v1(x.ish_nomi) as tk, public._t2_aosr_tok_v1(x.materiallar) as mk
      from public.t2_aosr x
     where x.obyekt_id = p_obyekt_id and x.holat <> 'bekor' and (p_aosr_ids is null or x.id = any (p_aosr_ids))),
  q as (
    select h.qator_id, h.fakt_hajm, public._t2_aosr_tok_v1(h.nom) as tk,
           coalesce((select array_agg(distinct z) from public.t2_qator c, lateral unnest(public._t2_aosr_tok_v1(c.nom)) z
                      where c.ota_id = h.qator_id and c.tur in ('mat', 'rs', 'ob') and c.versiya_holat = 'faol'), '{}'::text[]) as ck
      from public.t2_qator_holat h
     where h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol' and h.tur = 'bl'),
  tot as (select greatest(count(*), 1) as n from q),
  df as (select w, count(*) as n from (select unnest(q.tk) as w from q) z group by w),
  wt as (select df.w, ln((select n from tot)::numeric / (1 + df.n)) + 1 as v from df),
  s as (
    select a.id as aid, q.qator_id as qid, q.fakt_hajm as fh,
           coalesce((select sum(wt.v) from unnest(a.tk) x join wt on wt.w = x where x = any (q.tk)), 0) as w_int,
           coalesce((select sum(coalesce(wt.v, ln((select n from tot)::numeric) + 1)) from unnest(a.tk) x left join wt on wt.w = x), 0) as w_a,
           coalesce((select sum(coalesce(wt.v, ln((select n from tot)::numeric) + 1)) from unnest(a.mk) x left join wt on wt.w = x where x = any (q.ck)), 0) as w_m,
           coalesce((select sum(coalesce(wt.v, ln((select n from tot)::numeric) + 1)) from unnest(a.mk) x left join wt on wt.w = x), 0) as w_mk
      from a join q on a.tk && q.tk),
  sc as (
    select aid, qid, fh,
           case when w_a > 0 then w_int / w_a else 0 end as nb,
           case when w_mk > 0 and w_m > 0 then w_m / w_mk else null end as mb
      from s),
  f as (
    select aid, qid, fh, nb, mb, round(0.7 * nb + 0.3 * coalesce(mb, nb), 4) as ball from sc),
  r as (
    select f.*, row_number() over (partition by aid order by ball desc, qid) as rn from f where ball >= 0.15)
  select r.aid, r.qid, r.rn::integer, r.ball, round(r.nb, 4), round(r.mb, 4), r.fh,
         case when coalesce(r.fh, 0) > 0
              then greatest(r.fh - coalesce((select sum(b.hajm) from public.t2_aosr_bog b join public.t2_aosr a2 on a2.id = b.aosr_id and a2.holat <> 'bekor' where b.qator_id = r.qid), 0), 0)
              end
    from r where r.rn <= greatest(coalesce(p_top, 3), 1)
$$;

-- 3. O'qish: bog'lanmagan aktlar va ularning top-3 taklifi; qamrov sanog'i (taklif bor / ishonchli).
--    Ishonch: yuqori >= 0.45, orta >= 0.30, past (>= 0.15). Avtomatik tasdiqlanmaydi - PTO tanlaydi.
create or replace function public.t2_aosr_bog_taklif_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout = '120s' as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 200), 1), 500); v_res jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  with ak as (
    select a.id, a.raqam, a.ish_nomi, a.holat,
           exists (select 1 from public.t2_aosr_bog b where b.aosr_id = a.id) as boglangan
      from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.holat <> 'bekor'),
  bm as (select id from ak where not boglangan),
  tk as (select * from public._t2_aosr_taklif_v1(p_obyekt_id, (select coalesce(array_agg(id), '{}'::bigint[]) from bm), 3)),
  top1 as (select aosr_id, max(ball) as ball from tk group by aosr_id),
  lst as (
    select ak.id, ak.raqam, ak.ish_nomi, ak.holat,
           coalesce((select jsonb_agg(jsonb_build_object('qator_id', t.qator_id, 'kod', qq.kod, 'nom', qq.nom, 'birlik', qq.birlik, 'ball', t.ball,
                       'ishonch', case when t.ball >= 0.45 then 'yuqori' when t.ball >= 0.30 then 'orta' else 'past' end,
                       'fakt_hajm', t.fakt_hajm, 'taklif_hajm', t.taklif_hajm) order by t.tartib)
                       from tk t join public.t2_qator qq on qq.id = t.qator_id and qq.versiya_holat = 'faol' where t.aosr_id = ak.id), '[]'::jsonb) as taklif,
           coalesce(top1.ball, 0) as eng_ball
      from ak left join top1 on top1.aosr_id = ak.id where not ak.boglangan)
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'jami_akt', (select count(*) from ak),
    'boglangan_akt', (select count(*) from ak where boglangan),
    'boglanmagan_akt', (select count(*) from bm),
    'taklif_bor', (select count(*) from top1),
    'ishonchli_yuqori', (select count(*) from top1 where ball >= 0.45),
    'ishonchli_orta', (select count(*) from top1 where ball >= 0.30 and ball < 0.45),
    'ishonchli_past', (select count(*) from top1 where ball < 0.30),
    'taklifsiz', (select count(*) from bm where id not in (select aosr_id from top1)),
    'aktlar', (select coalesce(jsonb_agg(jsonb_build_object('aosr_id', l.id, 'raqam', l.raqam, 'ish_nomi', l.ish_nomi, 'holat', l.holat, 'eng_ball', l.eng_ball, 'taklif', l.taklif)
                  order by l.eng_ball desc, l.id), '[]'::jsonb) from (select * from lst order by eng_ball desc, id limit v_lim) l))
    into v_res;
  return v_res;
end $$;

-- 4. Yozish: tasdiqlangan juftlar (akt, qator) -> t2_aosr_bog. dry_run (standart TRUE) hech narsa yozmaydi; tasdiqda audit yoziladi.
--    Hajm (p_hajm_yoz): faqat qator shu aktga YAGONA da'vogar bo'lsa va fakt>0 bo'lsa = fakt - boshqa aktlarda asoslangan; aks holda NULL (noma'lum).
--    Qoidalar t2_aosr_bog_hajm_v1 bilan bir xil: tasdiqlangan akt yoki qarshi tomonda qaror kutayotgan akt bog'i o'zgarmaydi.
--    Idempotentlik: tabiiy kalit (aosr_id, qator_id) - takror yuborish yangi yozuv yaratmaydi (mavjud bog'ning hajmiga tegilmaydi); operation_id auditga yoziladi.
create or replace function public.t2_aosr_bog_ommaviy_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_juftlar jsonb,
  p_hajm_yoz boolean default true, p_dry_run boolean default true, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e jsonb; v_a bigint; v_q bigint; a public.t2_aosr; h record; v_hajm numeric; v_dry boolean := coalesce(p_dry_run, true);
  v_yoz jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb; v_son integer := 0; v_qayta integer := 0; v_da integer;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if p_juftlar is null or jsonb_typeof(p_juftlar) <> 'array' or jsonb_array_length(p_juftlar) = 0 or jsonb_array_length(p_juftlar) > 500 then
    return jsonb_build_object('ok', false, 'code', 'JUFT_KERAK', 'error', '1 dan 500 tagacha (aosr_id, qator_id) juftini yuboring');
  end if;
  if not v_dry and p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'Tasdiqlash uchun operation_id majburiy');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_bog_ommaviy:' || p_obyekt_id::text, 0));
  for e in select x from jsonb_array_elements(p_juftlar) x loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'aosr_id', '') !~ '^\d{1,18}$' or coalesce(e->>'qator_id', '') !~ '^\d{1,18}$' then
      return jsonb_build_object('ok', false, 'code', 'JUFT_NOTOGRI', 'error', 'aosr_id va qator_id raqam bo''lishi shart');
    end if;
    v_a := (e->>'aosr_id')::bigint; v_q := (e->>'qator_id')::bigint;
    select * into a from public.t2_aosr where id = v_a and kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and holat <> 'bekor';
    if not found then v_otk := v_otk || jsonb_build_object('aosr_id', v_a, 'qator_id', v_q, 'sabab', 'akt_yoq'); continue; end if;
    if a.holat = 'tasdiqlangan' then v_otk := v_otk || jsonb_build_object('aosr_id', v_a, 'qator_id', v_q, 'sabab', 'tasdiqlangan'); continue; end if;
    if exists (select 1 from public.t2_tomon_taqdim t where t.manba_jadval = 't2_aosr' and t.manba_id = v_a and t.holat in ('yuborilgan', 'ko_rilmoqda')) then
      v_otk := v_otk || jsonb_build_object('aosr_id', v_a, 'qator_id', v_q, 'sabab', 'taqdimda'); continue;
    end if;
    select hh.qator_id, hh.fakt_hajm into h from public.t2_qator_holat hh
     where hh.qator_id = v_q and hh.obyekt_id = p_obyekt_id and hh.versiya_holat = 'faol' and hh.tur = 'bl';
    if not found then v_otk := v_otk || jsonb_build_object('aosr_id', v_a, 'qator_id', v_q, 'sabab', 'qator_yoq'); continue; end if;
    if exists (select 1 from public.t2_aosr_bog b where b.aosr_id = v_a and b.qator_id = v_q) then
      v_qayta := v_qayta + 1; v_otk := v_otk || jsonb_build_object('aosr_id', v_a, 'qator_id', v_q, 'sabab', 'allaqachon'); continue;
    end if;
    v_hajm := null;
    if coalesce(p_hajm_yoz, true) and coalesce(h.fakt_hajm, 0) > 0 then
      select count(distinct (j->>'aosr_id')) into v_da from jsonb_array_elements(p_juftlar) j where (j->>'qator_id') = v_q::text;
      if v_da = 1 then
        v_hajm := greatest(h.fakt_hajm - coalesce((select sum(b.hajm) from public.t2_aosr_bog b join public.t2_aosr a2 on a2.id = b.aosr_id and a2.holat <> 'bekor'
                                                    where b.qator_id = v_q and b.aosr_id <> v_a), 0), 0);
      end if;
    end if;
    if not v_dry then
      insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm) values (v_a, v_q, p_kompaniya_id, v_hajm)
        on conflict (aosr_id, qator_id) do nothing;
    end if;
    v_son := v_son + 1;
    v_yoz := v_yoz || jsonb_build_object('aosr_id', v_a, 'qator_id', v_q, 'hajm', v_hajm);
  end loop;
  if not v_dry and v_son > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'aosr_bog_ommaviy', 'smeta', p_obyekt_id,
      format('juft=%s otkazildi=%s hajm_yoz=%s operation_id=%s', v_son, jsonb_array_length(v_otk), coalesce(p_hajm_yoz, true), p_operation_id),
      'actor:' || p_actor_id::text, null);
  end if;
  return jsonb_build_object('ok', true, 'dry_run', v_dry, 'yozildi', v_son, 'qayta', v_qayta, 'juftlar', v_yoz, 'otkazildi', v_otk);
end $$;

-- 5. Ichki: yashirin ish (bl) holati. Manba: fakt > 0, F-2 tasdiqlangan, F-2 qoralama. Material/resurs qatorlari alohida sanalmaydi (A7).
--    boglanmagan_taklif: qatorga akt BOG'LANMAGAN, lekin bog'lanmagan aktlardan birining top-3 taklifida (ball >= 0.25) bor.
create or replace function public._t2_aosr_yetishmaydi_v1(p_obyekt_id bigint)
returns table (qator_id bigint, kod text, nom text, birlik text, fakt_hajm numeric, manba text, holat text, taklif_aosr bigint, taklif_ball numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with b as (
    select h.qator_id as qid, h.kod as k, h.nom as n, h.birlik as bk, h.fakt_hajm as fh
      from public.t2_qator_holat h
     where h.obyekt_id = p_obyekt_id and h.versiya_holat = 'faol' and h.tur = 'bl' and public.t2_yashirin_mi(h.nom)),
  f2 as (
    select aq.qator_id as qid, bool_or(a.holat = 'tasdiqlangan') as tasdiq, bool_or(a.holat = 'qoralama') as qoralama
      from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and a.holat in ('tasdiqlangan', 'qoralama')
     where aq.obyekt_id = p_obyekt_id group by aq.qator_id),
  u as (
    select b.*, f2.tasdiq, f2.qoralama,
           exists (select 1 from public.t2_aosr_bog g join public.t2_aosr a on a.id = g.aosr_id and a.holat <> 'bekor' where g.qator_id = b.qid) as akt_bor
      from b left join f2 on f2.qid = b.qid
     where coalesce(b.fh, 0) > 0 or coalesce(f2.tasdiq, false) or coalesce(f2.qoralama, false)),
  bm as (select a.id from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.holat <> 'bekor' and not exists (select 1 from public.t2_aosr_bog g where g.aosr_id = a.id)),
  tk as (select t.qator_id as qid, (array_agg(t.aosr_id order by t.ball desc))[1] as aid, max(t.ball) as ball
           from public._t2_aosr_taklif_v1(p_obyekt_id, (select coalesce(array_agg(id), '{}'::bigint[]) from bm), 3) t where t.ball >= 0.25 group by t.qator_id)
  select u.qid, u.k, u.n, u.bk, u.fh,
         concat_ws('+', case when coalesce(u.fh, 0) > 0 then 'fakt' end, case when u.tasdiq then 'f2_tasdiq' end, case when u.qoralama then 'f2_qoralama' end),
         case when u.akt_bor then 'akt_bor' when tk.qid is not null then 'boglanmagan_taklif' else 'akt_yoq' end,
         tk.aid, tk.ball
    from u left join tk on tk.qid = u.qid and not u.akt_bor
$$;

-- 6. O'qish: «akt yo'q» hisoboti. Bog'lanmagan aktlar ALOHIDA ko'rsatiladi (akt bor, lekin qatorga ulanmagan - «yo'q» emas).
create or replace function public.t2_aosr_yetishmaydi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_limit integer default 300)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout = '120s' as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 300), 1), 1000); v_res jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  with r as (select * from public._t2_aosr_yetishmaydi_v1(p_obyekt_id))
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'yashirin_ish_jami', (select count(*) from r),
    'akt_bor', (select count(*) from r where holat = 'akt_bor'),
    'boglanmagan', (select count(*) from r where holat = 'boglanmagan_taklif'),
    'akt_yoq', (select count(*) from r where holat = 'akt_yoq'),
    'boglanmagan_akt_soni', (select count(*) from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.holat <> 'bekor'
                               and not exists (select 1 from public.t2_aosr_bog g where g.aosr_id = a.id)),
    'qoralama_mumkin', (select count(*) from r where holat = 'akt_yoq' and coalesce(fakt_hajm, 0) > 0),
    'akt_yoq_royxat', (select coalesce(jsonb_agg(jsonb_build_object('qator_id', x.qator_id, 'kod', x.kod, 'nom', x.nom, 'birlik', x.birlik, 'fakt_hajm', x.fakt_hajm, 'manba', x.manba) order by x.qator_id), '[]'::jsonb)
                         from (select * from r where holat = 'akt_yoq' order by qator_id limit v_lim) x),
    'boglanmagan_royxat', (select coalesce(jsonb_agg(jsonb_build_object('qator_id', x.qator_id, 'kod', x.kod, 'nom', x.nom, 'birlik', x.birlik, 'fakt_hajm', x.fakt_hajm, 'manba', x.manba,
                              'taklif_aosr_id', x.taklif_aosr, 'ball', x.taklif_ball) order by x.qator_id), '[]'::jsonb)
                         from (select * from r where holat = 'boglanmagan_taklif' order by qator_id limit v_lim) x))
    into v_res;
  return v_res;
end $$;

-- 7. Yozish: akt_yoq (fakt > 0) yashirin ishlar uchun QORALAMA akt. dry_run (standart TRUE) faqat ro'yxat. Yozuvchi - mavjud t2_aosr_asos_qoralama_v1
--    (t2_aosr_yoz_v2; holat 'yangi', tasdiqlamaydi, sana/komissiya/PDF tegilmaydi). Bog'lanmagan-taklif ishlar O'TKAZILADI (avval bog'lang).
create or replace function public.t2_aosr_avto_qoralama_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint,
  p_dry_run boolean default true, p_operation_id uuid default null, p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 200); v_ids bigint[]; v_dry boolean := coalesce(p_dry_run, true); r jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  select coalesce(array_agg(x.qator_id order by x.qator_id), '{}'::bigint[]) into v_ids
    from (select y.qator_id from public._t2_aosr_yetishmaydi_v1(p_obyekt_id) y where y.holat = 'akt_yoq' and coalesce(y.fakt_hajm, 0) > 0 order by y.qator_id limit v_lim) x;
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    return jsonb_build_object('ok', true, 'dry_run', v_dry, 'soni', 0, 'qator_ids', '[]'::jsonb);
  end if;
  if v_dry then
    return jsonb_build_object('ok', true, 'dry_run', true, 'soni', array_length(v_ids, 1), 'qator_ids', to_jsonb(v_ids));
  end if;
  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'Yaratish uchun operation_id majburiy');
  end if;
  r := public.t2_aosr_asos_qoralama_v1(p_actor_id, p_kompaniya_id, p_obyekt_id, v_ids, p_operation_id, 'avto:yetishmaydi');
  if coalesce((r->>'ok')::boolean, false) is true then
    perform public.t2_audit_yoz(p_kompaniya_id, 'aosr_avto_qoralama', 'smeta', p_obyekt_id,
      format('yaratildi=%s otkazildi=%s operation_id=%s', jsonb_array_length(coalesce(r->'yaratildi', '[]'::jsonb)), jsonb_array_length(coalesce(r->'otkazildi', '[]'::jsonb)), p_operation_id),
      'actor:' || p_actor_id::text, null);
  end if;
  return r || jsonb_build_object('dry_run', false);
end $$;

-- 8. O'qish: akt hajmi = F-2 hajmi nazorati. Akt hajmi = bog'langan (bekor emas) aktlar t2_aosr_bog.hajm yig'indisi; biror bog'da hajm NULL -> noma'lum.
--    Taqqos manbasi: tasdiqlangan F-2 (certified_quantity, bo'lmasa hajm); F-2 yo'q bo'lsa fakt. Farq chegarasi 0.0005 (hajm yaxlitlash shovqini).
create or replace function public.t2_aosr_hajm_farq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_limit integer default 300)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp set statement_timeout = '120s' as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 300), 1), 1000); v_res jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  with ab as (
    select g.qator_id as qid, count(*) as akt_soni, count(*) filter (where g.hajm is null) as hajmsiz, sum(g.hajm) as akt_hajm
      from public.t2_aosr_bog g join public.t2_aosr a on a.id = g.aosr_id and a.holat <> 'bekor' and a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id
     group by g.qator_id),
  f2 as (
    select aq.qator_id as qid, sum(coalesce(aq.certified_quantity, aq.hajm)) as f2_hajm
      from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.obyekt_id = p_obyekt_id
     where aq.obyekt_id = p_obyekt_id group by aq.qator_id),
  r as (
    select ab.qid, qq.kod, qq.nom, qq.birlik, ab.akt_soni, ab.akt_hajm, f2.f2_hajm, h.fakt_hajm,
           case when f2.f2_hajm is not null then 'f2' when coalesce(h.fakt_hajm, 0) > 0 then 'fakt' else null end as taqqos_manba,
           coalesce(f2.f2_hajm, case when coalesce(h.fakt_hajm, 0) > 0 then h.fakt_hajm end) as taqqos_hajm,
           case when ab.hajmsiz > 0 then 'hajm_nomalum'
                when f2.f2_hajm is null and coalesce(h.fakt_hajm, 0) <= 0 then 'taqqos_yoq'
                when abs(ab.akt_hajm - coalesce(f2.f2_hajm, h.fakt_hajm)) > 0.0005 then 'farq'
                else 'mos' end as holat
      from ab join public.t2_qator qq on qq.id = ab.qid and qq.versiya_holat = 'faol' and qq.tur = 'bl'
      left join f2 on f2.qid = ab.qid
      left join public.t2_qator_holat h on h.qator_id = ab.qid)
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'jami', (select count(*) from r), 'mos', (select count(*) from r where holat = 'mos'), 'farq', (select count(*) from r where holat = 'farq'),
    'hajm_nomalum', (select count(*) from r where holat = 'hajm_nomalum'), 'taqqos_yoq', (select count(*) from r where holat = 'taqqos_yoq'),
    'qatorlar', (select coalesce(jsonb_agg(jsonb_build_object('qator_id', x.qid, 'kod', x.kod, 'nom', x.nom, 'birlik', x.birlik, 'akt_soni', x.akt_soni, 'akt_hajm', x.akt_hajm,
                    'f2_hajm', x.f2_hajm, 'fakt_hajm', x.fakt_hajm, 'taqqos_manba', x.taqqos_manba, 'farq_hajm', case when x.taqqos_hajm is not null and x.akt_hajm is not null then x.akt_hajm - x.taqqos_hajm end,
                    'holat', x.holat) order by x.qid), '[]'::jsonb)
                   from (select * from r where holat in ('farq', 'hajm_nomalum') order by qid limit v_lim) x))
    into v_res;
  return v_res;
end $$;

-- 9. Ruxsatlar: faqat service_role (shlyuz); anon/authenticated yo'q.
do $$
declare f text;
begin
  foreach f in array array[
    '_t2_aosr_tok_v1(text)', '_t2_aosr_taklif_v1(bigint,bigint[],integer)', 't2_aosr_bog_taklif_v1(bigint,bigint,bigint,integer)',
    't2_aosr_bog_ommaviy_v1(bigint,bigint,bigint,jsonb,boolean,boolean,uuid)', '_t2_aosr_yetishmaydi_v1(bigint)', 't2_aosr_yetishmaydi_v1(bigint,bigint,bigint,integer)',
    't2_aosr_avto_qoralama_v1(bigint,bigint,bigint,boolean,uuid,integer)', 't2_aosr_hajm_farq_v1(bigint,bigint,bigint,integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

comment on function public._t2_aosr_taklif_v1(bigint, bigint[], integer) is 'versiya: faol smeta qatorlari (versiya_holat = ''faol''); akt -> ish (bl) qatori taklif ballari (nom + material, IDF). Pul yo''q.';
comment on function public.t2_aosr_bog_taklif_v1(bigint, bigint, bigint, integer) is 'versiya: faol smeta qatorlari (versiya_holat = ''faol''); bog''lanmagan aktlar uchun top-3 qator taklifi va qamrov sanog''i.';
comment on function public.t2_aosr_bog_ommaviy_v1(bigint, bigint, bigint, jsonb, boolean, boolean, uuid) is 'versiya: faol smeta qatorlari (versiya_holat = ''faol'') bilan bog''lanadi; ommaviy tasdiq (dry_run standart), auditli.';
comment on function public._t2_aosr_yetishmaydi_v1(bigint) is 'versiya: faol smeta qatorlari (versiya_holat = ''faol''); yashirin ish (bl) holati: akt_bor | boglanmagan_taklif | akt_yoq.';
comment on function public.t2_aosr_yetishmaydi_v1(bigint, bigint, bigint, integer) is 'versiya: faol smeta qatorlari (versiya_holat = ''faol''); «akt yo''q» hisoboti, bog''lanmagan aktlar alohida.';
comment on function public.t2_aosr_avto_qoralama_v1(bigint, bigint, bigint, boolean, uuid, integer) is 'versiya: faol smeta qatorlari (versiya_holat = ''faol''); akt_yoq ishlar uchun faqat QORALAMA akt.';
comment on function public.t2_aosr_hajm_farq_v1(bigint, bigint, bigint, integer) is 'versiya: faol smeta qatorlari (versiya_holat = ''faol''); akt hajmi vs F-2 (tarix: t2_akt_qator) hajmi.';
