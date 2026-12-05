-- 20270204001400_t2_bux_qqs_esf_v1  (BUXGALTERIYA S7: QQS va ESF holatlari)
-- ADR: docs/architecture/ADR_BUXGALTERIYA_DAFTAR.md (BUXGALTERIYA-ADR-20261204), yo'l xaritasi S7.
-- 2026-01-01 dan har ESF xavf darajasi oladi; YUQORI xavfli ESF bo'yicha KIRUVCHI QQS faqat to'langandan keyin hisobga olinadi (T — buxgalter tasdiqlasin).
-- Bu bo'lak FAQAT ichki holat: xavf darajasi va to'lov sanasi qo'lda kiritiladi. Didox/Soliq bilan haqiqiy integratsiya YO'Q
-- (frontend/functions/api/didox-webhook.ts hozir halol 501): ulanish nuqtasi t2_bux_qqs_esf_yoz_v1 — kelajakda webhook shu RPC ni chaqiradi.
-- Provodka/jurnal/pul funksiyalari O'ZGARMAYDI: hisobga olinadigan QQS holati jurnalga ikkinchi marta yozilmaydi (2010 ga qo'shilmaydi), faqat hisobot.
-- Sotuv tomoni: ESF holati t2_forma3.esf_holat da allaqachon bor (20261215300000) — shu yerda qayta yaratilmaydi.
-- DB hajmi: 5 ta nullable ustun (NULL ≈ 0 bayt/qator), yangi jadval/indeks/trigger yo'q.
-- BEGIN/COMMIT yo'q (migratsiya yuritgichi o'zi o'raydi).

alter table public.t2_qarz_asos
  add column if not exists esf_raqam         text,
  add column if not exists esf_sana          date,
  add column if not exists esf_xavf          text,
  add column if not exists esf_holat         text,
  add column if not exists qqs_tolangan_sana date;

alter table public.t2_qarz_asos drop constraint if exists t2_qarz_asos_esf_xavf_chk;
alter table public.t2_qarz_asos add constraint t2_qarz_asos_esf_xavf_chk check (esf_xavf is null or esf_xavf in ('past', 'orta', 'yuqori'));
alter table public.t2_qarz_asos drop constraint if exists t2_qarz_asos_esf_holat_chk;
alter table public.t2_qarz_asos add constraint t2_qarz_asos_esf_holat_chk check (esf_holat is null or esf_holat in ('kutilmoqda', 'qabul', 'rad'));

comment on column public.t2_qarz_asos.esf_xavf is 'Kiruvchi ESF xavf darajasi (past/orta/yuqori); NULL = noma''lum (past emas). Qo''lda yoki kelajakdagi Didox webhook orqali.';
comment on column public.t2_qarz_asos.esf_holat is 'Kiruvchi ESF holati: kutilmoqda / qabul / rad; NULL = ESF kiritilmagan.';
comment on column public.t2_qarz_asos.qqs_tolangan_sana is 'Hujjat bo''yicha yetkazuvchiga to''langan sana (yuqori xavfli ESF QQS ini hisobga olish sharti). NULL = to''lanmagan/noma''lum.';

-- 1. Kiruvchi ESF holatini yozish (idempotent, audit). Faqat yetkazib berish / bajarilgan ish asoslari.
create or replace function public.t2_bux_qqs_esf_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_qarz_asos_id bigint,
  p_esf_raqam text, p_esf_sana date, p_esf_xavf text, p_esf_holat text, p_tolangan_sana date, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_a public.t2_qarz_asos%rowtype; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  if p_esf_xavf is not null and p_esf_xavf not in ('past', 'orta', 'yuqori') then return jsonb_build_object('ok', false, 'code', 'ESF_XAVF_INVALID'); end if;
  if p_esf_holat is not null and p_esf_holat not in ('kutilmoqda', 'qabul', 'rad') then return jsonb_build_object('ok', false, 'code', 'ESF_HOLAT_INVALID'); end if;
  if p_esf_holat is null and (p_esf_xavf is not null or p_esf_raqam is not null or p_esf_sana is not null) then
    return jsonb_build_object('ok', false, 'code', 'ESF_HOLAT_KERAK');
  end if;
  select * into v_a from public.t2_qarz_asos where id = p_qarz_asos_id and kompaniya_id = p_kompaniya_id and holat = 'faol' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ASOS_YOQ'); end if;
  if v_a.tur not in ('yetkazib_berish', 'bajarilgan_ish') then return jsonb_build_object('ok', false, 'code', 'ASOS_TURI_NOTOGRI'); end if;
  update public.t2_qarz_asos
     set esf_raqam = nullif(btrim(left(coalesce(p_esf_raqam, ''), 64)), ''), esf_sana = p_esf_sana, esf_xavf = p_esf_xavf, esf_holat = p_esf_holat,
         qqs_tolangan_sana = p_tolangan_sana, yangilandi = now()
   where id = v_a.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_qqs_esf_yoz', 'buxgalteriya', null,
    format('asos=%s esf_holat=%s xavf=%s tolangan=%s', v_a.id, coalesce(p_esf_holat, '-'), coalesce(p_esf_xavf, '-'), coalesce(p_tolangan_sana::text, '-')), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'qarz_asos_id', v_a.id);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_qqs_esf_yoz_v1', v_res);
  return v_res;
end $$;

-- 2. QQS holati: kiruvchi QQS (xarid) ESF holati/xavfi/to'lovi bo'yicha tasnif + sotuv ESF holati. Faqat o'qiydi.
-- Kiruvchi QQS tasnifi (T — buxgalter tasdiqlasin):
--   tan_olingan      : ESF qabul va (xavf past/orta YOKI xavf yuqori va to'lov sanasi <= gacha)
--   tolov_kutilmoqda : ESF qabul, xavf yuqori, to'lov yo'q (yoki gacha dan keyin) -> hisobga OLINMAYDI
--   xavf_nomalum     : ESF qabul, xavf kiritilmagan (NULL past emas) -> hisobga olinmaydi, aniqlashtiriladi
--   esf_kutilmoqda   : ESF kutilmoqda;  esf_rad: ESF rad;  esf_yoq: ESF kiritilmagan;  qqs_yoq: QQS summasi 0 (QQS to'lamaydigan kontragent)
create or replace function public.t2_bux_qqs_holat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date default null, p_gacha date default null,
  p_kontragent_id bigint default null, p_shartnoma_id bigint default null, p_hisob text default null, p_limit integer default 500)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_dan date := coalesce(p_dan, date_trunc('month', current_date)::date); v_gacha date := coalesce(p_gacha, current_date);
        v_lim integer := least(greatest(coalesce(p_limit, 500), 1), 2000); v_res jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  with doc as (
    select p.manba_tur, p.manba_id, min(p.sana) as sana, max(p.kontragent_id) as kontragent_id, max(p.shartnoma_id) as shartnoma_id,
           coalesce(sum(p.summa) filter (where p.qism = 'asosiy'), 0) as asos, coalesce(sum(p.summa) filter (where p.qism in ('nds_sotuv', 'nds_xarid')), 0) as nds,
           case when p.manba_tur = 'forma3' then 'sotuv' else 'xarid' end as yon
      from public.t2_bux_provodka p
     where p.kompaniya_id = p_kompaniya_id and p.manba_tur in ('forma3', 'ombor_kirim', 'qarz_yetkazish', 'qarz_ish')
       and p.sana >= v_dan and p.sana <= v_gacha and (p_kontragent_id is null or p.kontragent_id = p_kontragent_id)
       and (p_shartnoma_id is null or p.shartnoma_id = p_shartnoma_id)
     group by p.manba_tur, p.manba_id
  ), x as (
    select d.yon, d.manba_tur, d.manba_id, d.sana, d.asos, d.nds, d.kontragent_id, d.shartnoma_id,
           a.esf_raqam, a.esf_sana, a.esf_xavf, a.esf_holat as esf_holat, a.qqs_tolangan_sana as tolangan_sana,
           f.esf_holat as f3_esf_holat,
           case
             when d.yon = 'sotuv' then case when f.esf_holat is null then 'esf_yoq' else f.esf_holat end
             when d.nds = 0 then 'qqs_yoq'
             when a.esf_holat is null then 'esf_yoq'
             when a.esf_holat = 'rad' then 'esf_rad'
             when a.esf_holat = 'kutilmoqda' then 'esf_kutilmoqda'
             when a.esf_xavf is null then 'xavf_nomalum'
             when a.esf_xavf in ('past', 'orta') then 'tan_olingan'
             when a.qqs_tolangan_sana is not null and a.qqs_tolangan_sana <= v_gacha then 'tan_olingan'
             else 'tolov_kutilmoqda'
           end as qqs_holat
      from doc d
      left join public.t2_qarz_asos a on d.yon = 'xarid' and a.id = d.manba_id and a.kompaniya_id = p_kompaniya_id
      left join public.t2_forma3 f on d.yon = 'sotuv' and f.id = d.manba_id and f.kompaniya_id = p_kompaniya_id
     where d.asos <> 0 or d.nds <> 0
  ), jami as (
    select x.yon, x.qqs_holat, count(*) as soni, sum(x.nds) as nds from x group by x.yon, x.qqs_holat
  ), lst as (
    select * from x order by x.sana, x.manba_id limit v_lim
  )
  select jsonb_build_object('ok', true, 'dan', v_dan, 'gacha', v_gacha,
    'xarid_jami', coalesce((select jsonb_object_agg(j.qqs_holat, jsonb_build_object('soni', j.soni, 'nds', j.nds)) from jami j where j.yon = 'xarid'), '{}'::jsonb),
    'sotuv_jami', coalesce((select jsonb_object_agg(j.qqs_holat, jsonb_build_object('soni', j.soni, 'nds', j.nds)) from jami j where j.yon = 'sotuv'), '{}'::jsonb),
    'xarid_nds_reyestr', (select coalesce(sum(x.nds), 0) from x where x.yon = 'xarid'),
    'sotuv_nds_reyestr', (select coalesce(sum(x.nds), 0) from x where x.yon = 'sotuv'),
    'summasiz_asos', (select count(*) from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.tur in ('yetkazib_berish', 'bajarilgan_ish')
                        and a.summa is null and coalesce(a.sana, a.yaratildi::date) between v_dan and v_gacha),
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('yon', l.yon, 'sana', l.sana, 'hujjat', public._t2_bux_hujjat_nomi(p_kompaniya_id, l.manba_tur, l.manba_id),
        'manba_tur', l.manba_tur, 'manba_id', l.manba_id, 'kontragent', k.nom, 'inn', k.inn, 'asos', l.asos, 'nds', l.nds, 'qqs_holat', l.qqs_holat,
        'esf_raqam', l.esf_raqam, 'esf_sana', l.esf_sana, 'esf_xavf', l.esf_xavf, 'esf_holat', coalesce(l.esf_holat, l.f3_esf_holat), 'tolangan_sana', l.tolangan_sana)
        order by l.sana, l.manba_id) from lst l left join public.t2_kontragent k on k.id = l.kontragent_id), '[]'::jsonb))
    into v_res;
  return v_res;
end $$;

revoke all on function public.t2_bux_qqs_esf_yoz_v1(bigint, bigint, bigint, text, date, text, text, date, uuid) from public, anon, authenticated;
revoke all on function public.t2_bux_qqs_holat_v1(bigint, bigint, date, date, bigint, bigint, text, integer) from public, anon, authenticated;
grant execute on function public.t2_bux_qqs_esf_yoz_v1(bigint, bigint, bigint, text, date, text, text, date, uuid) to service_role;
grant execute on function public.t2_bux_qqs_holat_v1(bigint, bigint, date, date, bigint, bigint, text, integer) to service_role;
