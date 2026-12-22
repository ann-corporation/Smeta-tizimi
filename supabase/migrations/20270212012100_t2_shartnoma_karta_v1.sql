-- WP-17 (M-07, M-13, N-21): shartnoma kartasi qo'shimcha maydonlari. Faqat FAYL: prodga QO'LLANMAYDI (egasi tasdig'idan keyin).
-- ADDITIV: 1 jadval + 2 funksiya. Mavjud t2_shartnoma / t2_shartnoma_ds / t2_shartnoma_hujjat jadvallariga va hisob funksiyalariga TEGILMAYDI.
--
--   M-07  Uch raqam ALOHIDA: tolik_qiymat (to'liq shartnoma qiymati), yillik_limit, ekspertiza_qiymat. Har biri o'z DARAJASI bilan
--         (ustamasiz | ustamali | qqs_bilan): qiymat bor bo'lsa daraja MAJBURIY — darajasiz raqam saqlanmaydi. Tizim hech narsani o'ylab topmaydi,
--         bir raqamni boshqasidan hisoblamaydi (NULL = noma'lum, 0 emas).
--   M-13  Shartnoma sanasining MANBASI: sana_manba (hujjat/izoh matni) + kim tasdiqlagani (server aktordan oladi, mijoz bermaydi) + qachon.
--         Shartnoma sanasi o'zi t2_shartnoma.sana da qoladi (bu migratsiya uni o'zgartirmaydi).
--   N-21  tender_koef — FAQAT KO'RSATISH (egasi qarori kutilmoqda: summaga qo'llanadimi). Hech bir summa shu maydondan hisoblanmaydi.
--
-- Funksiyalar (service_role; tenant = p_kompaniya_id + aktor a'zoligi + capability):
--   t2_shartnoma_karta_royxat_v1  — o'qish (stable, financial.read): qator yo'q = barcha maydon NULL, versiya 0 (backfill YO'Q)
--   t2_shartnoma_karta_saqla_v1   — yozish (financial.write, optimistik versiya, idempotent operation_id, audit)
-- SAQLASH BAHOSI: qator ~220 B + pk ~32 B + unique(shartnoma) ~32 B => ~290 B; shartnomalar soni o'nlab => < 0,05 MB. Backfill YO'Q.
-- Migratsiyada o'z begin/commit YO'Q (siblinglar kabi; ijrochi tranzaksiyada qo'llaydi).

create table if not exists public.t2_shartnoma_karta (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  shartnoma_id bigint not null references public.t2_shartnoma(id) on delete cascade,
  tolik_qiymat numeric,
  tolik_daraja text,
  yillik_limit numeric,
  yillik_limit_daraja text,
  ekspertiza_qiymat numeric,
  ekspertiza_daraja text,
  sana_manba text,
  sana_tasdiqlagan_actor_id bigint,
  sana_tasdiq_vaqt timestamptz,
  tender_koef numeric,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  versiya integer not null default 1,
  constraint t2_shartnoma_karta_uq unique (shartnoma_id),
  constraint t2_shartnoma_karta_qiymat_ck check (
    (tolik_qiymat is null or tolik_qiymat >= 0) and (yillik_limit is null or yillik_limit >= 0) and (ekspertiza_qiymat is null or ekspertiza_qiymat >= 0)),
  constraint t2_shartnoma_karta_daraja_ck check (
    (tolik_daraja is null or tolik_daraja in ('ustamasiz', 'ustamali', 'qqs_bilan'))
    and (yillik_limit_daraja is null or yillik_limit_daraja in ('ustamasiz', 'ustamali', 'qqs_bilan'))
    and (ekspertiza_daraja is null or ekspertiza_daraja in ('ustamasiz', 'ustamali', 'qqs_bilan'))),
  constraint t2_shartnoma_karta_daraja_juft_ck check (
    ((tolik_qiymat is null) = (tolik_daraja is null)) and ((yillik_limit is null) = (yillik_limit_daraja is null))
    and ((ekspertiza_qiymat is null) = (ekspertiza_daraja is null))),
  constraint t2_shartnoma_karta_manba_ck check (sana_manba is null or length(btrim(sana_manba)) between 3 and 500),
  constraint t2_shartnoma_karta_tender_ck check (tender_koef is null or (tender_koef > 0 and tender_koef <= 10))
);
create index if not exists t2_shartnoma_karta_k_idx on public.t2_shartnoma_karta (kompaniya_id);

alter table public.t2_shartnoma_karta enable row level security;
revoke all on public.t2_shartnoma_karta from public, anon, authenticated;
-- Yozish FAQAT nomli RPC (security definer) orqali; gateway faqat o'qiydi.
grant select on public.t2_shartnoma_karta to service_role;
comment on table public.t2_shartnoma_karta is
  'Shartnoma kartasi: to''liq qiymat / yillik limit / ekspertiza qiymati (har biri darajasi bilan), sana manbasi (kim tasdiqlagan), tender koeffitsienti (faqat ko''rsatish). Yozish: t2_shartnoma_karta_saqla_v1.';

create or replace function public.t2_shartnoma_karta_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare v_sh record; v_k public.t2_shartnoma_karta%rowtype;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  select s.id, s.raqam, s.holat into v_sh from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  select * into v_k from public.t2_shartnoma_karta where shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  return jsonb_build_object('ok', true, 'shartnoma', jsonb_build_object('id', v_sh.id, 'raqam', v_sh.raqam, 'holat', v_sh.holat),
    'karta', case when found then jsonb_build_object('saqlangan', true,
        'tolik_qiymat', v_k.tolik_qiymat, 'tolik_daraja', v_k.tolik_daraja,
        'yillik_limit', v_k.yillik_limit, 'yillik_limit_daraja', v_k.yillik_limit_daraja,
        'ekspertiza_qiymat', v_k.ekspertiza_qiymat, 'ekspertiza_daraja', v_k.ekspertiza_daraja,
        'sana_manba', v_k.sana_manba, 'sana_tasdiqlagan_actor_id', v_k.sana_tasdiqlagan_actor_id, 'sana_tasdiq_vaqt', v_k.sana_tasdiq_vaqt,
        'tender_koef', v_k.tender_koef, 'versiya', v_k.versiya, 'yangilandi', v_k.yangilandi)
      else jsonb_build_object('saqlangan', false, 'tolik_qiymat', null, 'tolik_daraja', null, 'yillik_limit', null, 'yillik_limit_daraja', null,
        'ekspertiza_qiymat', null, 'ekspertiza_daraja', null, 'sana_manba', null, 'sana_tasdiqlagan_actor_id', null, 'sana_tasdiq_vaqt', null,
        'tender_koef', null, 'versiya', 0) end);
end $function$;

create or replace function public.t2_shartnoma_karta_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_malumot jsonb, p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_prev jsonb; v_res jsonb; v_row public.t2_shartnoma_karta%rowtype; v_eski public.t2_shartnoma_karta%rowtype;
  v_tq numeric; v_td text; v_yl numeric; v_yd text; v_eq numeric; v_ed text; v_manba text; v_tk numeric; v_manba_ozgardi boolean;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_malumot is null or jsonb_typeof(p_malumot) <> 'object' then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND');
  end if;
  begin
    v_tq := nullif(btrim(coalesce(p_malumot->>'tolik_qiymat', '')), '')::numeric;
    v_yl := nullif(btrim(coalesce(p_malumot->>'yillik_limit', '')), '')::numeric;
    v_eq := nullif(btrim(coalesce(p_malumot->>'ekspertiza_qiymat', '')), '')::numeric;
    v_tk := nullif(btrim(coalesce(p_malumot->>'tender_koef', '')), '')::numeric;
  exception when others then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end;
  v_td := nullif(btrim(coalesce(p_malumot->>'tolik_daraja', '')), '');
  v_yd := nullif(btrim(coalesce(p_malumot->>'yillik_limit_daraja', '')), '');
  v_ed := nullif(btrim(coalesce(p_malumot->>'ekspertiza_daraja', '')), '');
  v_manba := nullif(btrim(coalesce(p_malumot->>'sana_manba', '')), '');
  if (v_tq is not null and v_tq < 0) or (v_yl is not null and v_yl < 0) or (v_eq is not null and v_eq < 0) then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end if;
  if coalesce(v_td not in ('ustamasiz', 'ustamali', 'qqs_bilan'), false) or coalesce(v_yd not in ('ustamasiz', 'ustamali', 'qqs_bilan'), false)
     or coalesce(v_ed not in ('ustamasiz', 'ustamali', 'qqs_bilan'), false) then
    return jsonb_build_object('ok', false, 'code', 'DARAJA_NOTOGRI');
  end if;
  if (v_tq is null) <> (v_td is null) or (v_yl is null) <> (v_yd is null) or (v_eq is null) <> (v_ed is null) then
    return jsonb_build_object('ok', false, 'code', 'DARAJA_REQUIRED');
  end if;
  if v_tk is not null and (v_tk <= 0 or v_tk > 10) then return jsonb_build_object('ok', false, 'code', 'TENDER_KOEF_NOTOGRI'); end if;
  if v_manba is not null and (length(v_manba) < 3 or length(v_manba) > 500) then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_shartnoma_karta:' || p_shartnoma_id, 0));
  select * into v_eski from public.t2_shartnoma_karta where shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then
    if coalesce(p_kutilgan_versiya, 0) <> 0 then return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'bordagi_versiya', 0); end if;
    insert into public.t2_shartnoma_karta (kompaniya_id, shartnoma_id, tolik_qiymat, tolik_daraja, yillik_limit, yillik_limit_daraja,
        ekspertiza_qiymat, ekspertiza_daraja, sana_manba, sana_tasdiqlagan_actor_id, sana_tasdiq_vaqt, tender_koef, actor_id)
    values (p_kompaniya_id, p_shartnoma_id, v_tq, v_td, v_yl, v_yd, v_eq, v_ed, v_manba,
        case when v_manba is null then null else p_actor_id end, case when v_manba is null then null else now() end, v_tk, p_actor_id)
    returning * into v_row;
  else
    if p_kutilgan_versiya is null or p_kutilgan_versiya <> v_eski.versiya then
      return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'bordagi_versiya', v_eski.versiya);
    end if;
    v_manba_ozgardi := v_manba is distinct from v_eski.sana_manba;
    update public.t2_shartnoma_karta
       set tolik_qiymat = v_tq, tolik_daraja = v_td, yillik_limit = v_yl, yillik_limit_daraja = v_yd,
           ekspertiza_qiymat = v_eq, ekspertiza_daraja = v_ed, sana_manba = v_manba,
           sana_tasdiqlagan_actor_id = case when v_manba is null then null when v_manba_ozgardi then p_actor_id else sana_tasdiqlagan_actor_id end,
           sana_tasdiq_vaqt = case when v_manba is null then null when v_manba_ozgardi then now() else sana_tasdiq_vaqt end,
           tender_koef = v_tk, actor_id = p_actor_id, yangilandi = now(), versiya = versiya + 1
     where id = v_eski.id returning * into v_row;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_karta_saqla', 'shartnoma', p_shartnoma_id,
    pg_catalog.format('versiya=%s', v_row.versiya), 'actor:' || p_actor_id::text, null);
  v_res := jsonb_build_object('ok', true, 'id', v_row.id, 'shartnoma_id', p_shartnoma_id, 'versiya', v_row.versiya);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
  values (p_operation_id, p_actor_id, 't2_shartnoma_karta_saqla_v1', v_res);
  return v_res;
end $function$;

revoke all on function public.t2_shartnoma_karta_royxat_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_shartnoma_karta_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid) from public, anon, authenticated;
grant execute on function public.t2_shartnoma_karta_royxat_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_shartnoma_karta_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid) to service_role;
