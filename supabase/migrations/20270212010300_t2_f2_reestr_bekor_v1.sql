-- 20270212010300_t2_f2_reestr_bekor_v1 — «Raqamlar nazorati» topilmasi «Bekor qilingan akt reestrda hali faol» ni odam yopa oladi.
--
-- MUAMMO: reestrga yozuvchi yagona buyruq t2_f2_reestr_yoz_v1 (holatni o'zgartirmaydi), _t2_f2_reestr_bekor_v1 esa qo'lda kiritilgan
-- qatorni faqat aktdan AJRATADI (akt_id = null). Qo'lda kiritilgan reestr qatorini yopishning yo'li yo'q edi.
--
-- BU MIGRATSIYA (faqat 2 yangi funksiya; jadval/ustun/trigger/mavjud funksiya O'ZGARMAYDI; summalar tegilmaydi):
--   1) t2_f2_reestr_bekor_v1(p_actor_id, p_kompaniya_id, p_reestr_id, p_expected_version, p_sabab, p_operation_id) — YOZISH.
--      t2_f2_reestr_jami.holat = 'bekor', holat_matn = 'Аннулировано', versiya + 1. qqssiz/qqs/qqs_bilan, akt_id va asl kim O'ZGARMAYDI.
--      Namuna: t2_f2_reestr_yoz_v1 (20261112400000): a'zolik + financial.write + t2_onboarding_command_log idempotentligi.
--      Audit: t2_audit_log (oldin/keyin). Aniq rad kodlari (jsonb, ok=false):
--        OPERATION_ID_REQUIRED | PARAMS | SABAB_YOQ | REESTR_TOPILMADI | ALLAQACHON_BEKOR | VERSIYA_ZIDDIYAT | F3_BOGLANGAN | AKT_FAOL
--      FAQAT aktining holati 'bekor' bo'lsa yoki aktga bog'lanmagan bo'lsa ruxsat: tirik aktning reestr qatori bu yerda yopilmaydi.
--      F-3 ga bog'langan (forma3_id yoki bekor bo'lmagan F-3 ning t2_forma3_akt qatori) qator yopilmaydi: avval F-3 bog'i ajratiladi.
--   2) t2_f2_reestr_bekor_korish_v1(p_kompaniya_id, p_actor_id, p_akt_id) — FAQAT O'QISH. Nazorat topilmasi reestr id/versiya/raqamni
--      olib yurmaydi (kesh tafsilotni qirqadi), katta nazorat funksiyasi qayta yozilmaydi: UI tugma bosilganda shu kichik o'qishni chaqiradi.
--      Har qator uchun «mumkin» (yopsa bo'ladimi) shu yerdan keladi — qoida bir joyda (yozuvchi funksiya ham xuddi shu shartni tekshiradi).
-- Prodga faqat L0 qo'llaydi. Hech qanday real ma'lumot yozilmaydi.
begin;

-- Bitta qatorni yopish mumkinligi: (mumkin boolean, sabab_kod text). Ikkala funksiya BIR XIL qoidani ishlatadi.
create or replace function public._t2_f2_reestr_yopish_qoida_v1(p_reestr_id bigint)
returns table(mumkin boolean, sabab_kod text) language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare v_r public.t2_f2_reestr_jami%rowtype; v_akt_holat text;
begin
  select * into v_r from public.t2_f2_reestr_jami r where r.id = p_reestr_id;
  if not found then return query select false, 'REESTR_TOPILMADI'::text; return; end if;
  if v_r.holat = 'bekor' then return query select false, 'ALLAQACHON_BEKOR'::text; return; end if;
  if v_r.forma3_id is not null
     or (v_r.akt_id is not null and exists (select 1 from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                                              where fa.akt_id = v_r.akt_id and f.holat is distinct from 'bekor')) then
    return query select false, 'F3_BOGLANGAN'::text; return;
  end if;
  if v_r.akt_id is not null then
    select a.holat into v_akt_holat from public.t2_akt a where a.id = v_r.akt_id;
    if v_akt_holat is distinct from 'bekor' then return query select false, 'AKT_FAOL'::text; return; end if;
  end if;
  return query select true, null::text;
end $$;
comment on function public._t2_f2_reestr_yopish_qoida_v1(bigint) is 'Reestr qatorini qo''lda yopish mumkinmi: aktsiz yoki bekor aktli, F-3 ga bog''lanmagan, faol. versiya: texnik';
revoke all on function public._t2_f2_reestr_yopish_qoida_v1(bigint) from public, anon, authenticated;

create or replace function public.t2_f2_reestr_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_reestr_id bigint, p_expected_version integer,
                                                       p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_res jsonb; v_r public.t2_f2_reestr_jami%rowtype; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
  v_q record; v_obyekt bigint; v_kim text := 'actor:' || p_actor_id;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_reestr_id is null or p_expected_version is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  if v_sabab is null then return jsonb_build_object('ok', false, 'code', 'SABAB_YOQ'); end if;
  v_sabab := left(v_sabab, 500);

  -- boshqa kompaniya qatori «topilmadi» (mavjudligi oshkor bo'lmaydi); avtomatik reestr funksiyalari bilan bir xil shartnoma qulfi
  select r.* into v_r from public.t2_f2_reestr_jami r where r.id = p_reestr_id and r.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'REESTR_TOPILMADI'); end if;
  perform pg_advisory_xact_lock(hashtextextended('f2_reestr:' || v_r.shartnoma_id, 0));
  select r.* into v_r from public.t2_f2_reestr_jami r where r.id = p_reestr_id and r.kompaniya_id = p_kompaniya_id for update;

  if v_r.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_BEKOR', 'reestr_id', v_r.id, 'versiya', v_r.versiya); end if;
  if v_r.versiya is distinct from p_expected_version then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA_ZIDDIYAT', 'reestr_id', v_r.id, 'versiya', v_r.versiya, 'kutilgan', p_expected_version);
  end if;
  select * into v_q from public._t2_f2_reestr_yopish_qoida_v1(v_r.id);
  if not v_q.mumkin then return jsonb_build_object('ok', false, 'code', v_q.sabab_kod, 'reestr_id', v_r.id, 'versiya', v_r.versiya); end if;

  update public.t2_f2_reestr_jami
     set holat = 'bekor', holat_matn = 'Аннулировано', versiya = versiya + 1, yangilandi = now()
   where id = v_r.id;                                   -- summalar, akt_id va asl kim tegilmaydi

  if v_r.akt_id is not null then select a.obyekt_id into v_obyekt from public.t2_akt a where a.id = v_r.akt_id; end if;
  insert into public.t2_audit_log (kompaniya_id, obyekt_id, kim, amal_turi, modul, tafsilot, oldin, keyin)
  values (p_kompaniya_id, v_obyekt, v_kim, 'holat: faol → bekor', 'f2_reestr',
          left('F2 reestr #' || v_r.id || ' · ' || v_r.raqam || ' · sabab: ' || v_sabab, 400),
          jsonb_build_object('holat', v_r.holat, 'holat_matn', v_r.holat_matn, 'versiya', v_r.versiya, 'qqssiz', v_r.qqssiz, 'qqs_bilan', v_r.qqs_bilan,
                             'akt_id', v_r.akt_id, 'kim', v_r.kim),
          jsonb_build_object('holat', 'bekor', 'holat_matn', 'Аннулировано', 'versiya', v_r.versiya + 1, 'sabab', v_sabab, 'bekor_qildi', v_kim));

  v_res := jsonb_build_object('ok', true, 'reestr_id', v_r.id, 'raqam', v_r.raqam, 'holat', 'bekor', 'versiya', v_r.versiya + 1);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'f2_reestr_bekor_v1', v_res);
  return v_res;
end $$;

create or replace function public.t2_f2_reestr_bekor_korish_v1(p_kompaniya_id bigint, p_actor_id bigint, p_akt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_kompaniya_id is null or p_actor_id is null or p_akt_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  return jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'qatorlar', coalesce((
    select jsonb_agg(jsonb_build_object('reestr_id', r.id, 'versiya', r.versiya, 'raqam', r.raqam, 'qqssiz', r.qqssiz, 'qqs_bilan', r.qqs_bilan,
             'obyekt_ish', r.obyekt_ish, 'obyekt_nom', o.nom, 'holat', r.holat, 'kim', r.kim, 'mumkin', q.mumkin, 'sabab_kod', q.sabab_kod) order by r.id)
      from public.t2_f2_reestr_jami r
      left join public.t2_akt a on a.id = r.akt_id
      left join public.t2_obyekt o on o.id = a.obyekt_id
      cross join lateral public._t2_f2_reestr_yopish_qoida_v1(r.id) q
     where r.kompaniya_id = p_kompaniya_id and r.akt_id = p_akt_id and r.holat = 'faol'), '[]'::jsonb));
end $$;

comment on function public.t2_f2_reestr_bekor_v1(bigint, bigint, bigint, integer, text, uuid) is
  'Reestr qatorini qo''lda yopish (holat=bekor, versiya+1, summalar o''zgarmaydi). a''zolik + financial.write; idempotent operation_id; audit oldin/keyin. versiya: texnik';
comment on function public.t2_f2_reestr_bekor_korish_v1(bigint, bigint, bigint) is
  'Aktning faol reestr qatorlari + yopish mumkinligi (faqat o''qish; a''zolik + f2.read). versiya: texnik';

revoke all on function public.t2_f2_reestr_bekor_v1(bigint, bigint, bigint, integer, text, uuid),
  public.t2_f2_reestr_bekor_korish_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_f2_reestr_bekor_v1(bigint, bigint, bigint, integer, text, uuid),
  public.t2_f2_reestr_bekor_korish_v1(bigint, bigint, bigint) to service_role;

commit;
