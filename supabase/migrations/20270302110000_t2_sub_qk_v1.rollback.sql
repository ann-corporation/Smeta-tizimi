-- Rollback: 20270302110000. Qo'shimcha kelishuv qabul qilingan yoki xarajat bahosi kiritilgan bo'lsa rad (ma'lumot yo'qolmasin).
begin;
set local lock_timeout = '5s';
do $g$ begin
  if exists (select 1 from public.t2_sub_qamrov where bp_xarajat is not null)
     or exists (select 1 from public.t2_sub_qamrov_versiya v join public.t2_sub_qamrov m on m.id = v.qamrov_id
                 where m.holat = 'imzolangan' and v.raqam > (select min(x.raqam) from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.holat = 'qabul')) then
    raise exception 'SUB_QK_ROLLBACK_NONEMPTY';
  end if;
end $g$;
-- To'ldirilgan imzochilar qoladi (hujjat ma'lumoti, foydalanuvchi tahrirlagan bo'lishi mumkin).
drop trigger if exists t2_sub_oyna_tomon_trg on public.t2_sub_qamrov;
drop function if exists public._t2_sub_oyna_tomon_v1();
drop function if exists public._t2_obyekt_imzochi_oyna_yoz_v1(bigint, bigint, bigint);
do $y$
declare r record; d text;
begin
  for r in select * from (values
    ('public.t2_sub_qamrov_yubor_v1(bigint,bigint,bigint,uuid)', $a$'error', 'Faqat qoralama yuboriladi'); end if;
  if m.usul = 'foiz' then return jsonb_build_object('ok', false, 'code', 'FOIZ_SMETA_NARXI', 'error', 'Foiz usuli subpudratchiga smeta narxini ochadi - tayyor birlik narxlarda yuboring'); end if;$a$, $a$'error', 'Faqat qoralama yuboriladi'); end if;$a$),
    ('public.t2_sub_qamrov_javob_v1(bigint,bigint,bigint,integer,text,jsonb,jsonb,text,uuid)', $a$set versiya = m.versiya + 1, usul = m.usul, holat = v_holat,$a$, $a$set versiya = m.versiya + 1, holat = v_holat,$a$),
    ('public.t2_sub_qamrov_javob_v1(bigint,bigint,bigint,integer,text,jsonb,jsonb,text,uuid)', $a$if not v_bp and p_param is not null then return jsonb_build_object('ok', false, 'code', 'PARAM_NOTOGRI', 'error', 'Qarshi taklif narxlarda beriladi'); end if;
  if not v_bp and m.usul = 'koef' then
    /* SP koeffitsientni ko'rmaydi: qarshi taklif tayyor narxlarda. Kelishuv shu yerdan birlik narx usuliga o'tadi. */
    if jsonb_typeof(p_narxlar) is distinct from 'array' or not exists (select 1 from jsonb_array_elements(v.qatorlar) e
          join jsonb_array_elements(p_narxlar) n on n->>'qator_id' = e->>'qator_id' where (n->>'narx')::numeric is distinct from (e->>'ish_narx')::numeric) then
      return jsonb_build_object('ok', false, 'code', 'OZGARISH_YOQ', 'error', 'Qarshi taklifda o''zgarish yo''q - qabul qiling yoki narxni o''zgartiring');
    end if;
    m.usul := 'birlik'; v.param := '{}'::jsonb;
    select jsonb_agg(e || jsonb_build_object('birlik_narx', e->'ish_narx')) into v.qatorlar from jsonb_array_elements(v.qatorlar) e;
  end if;
  if p_narxlar is not null and (m.usul <> 'birlik' or jsonb_typeof(p_narxlar) <> 'array') then$a$, $a$if p_narxlar is not null and (m.usul <> 'birlik' or jsonb_typeof(p_narxlar) <> 'array') then$a$),
    ('public.t2_sub_qamrov_royxat_v1(bigint,bigint)', $a$'usul', case when m.kompaniya_id = p_kompaniya_id or m.usul <> 'koef' then m.usul else 'birlik' end, 'qqs_foiz', m.qqs_foiz,$a$, $a$'usul', m.usul, 'qqs_foiz', m.qqs_foiz,$a$),
    ('public.t2_sub_qamrov_tafsilot_v1(bigint,bigint,bigint)', $a$'usul', case when v_bp or m.usul <> 'koef' then m.usul else 'birlik' end, 'sozlama', case when v_bp then m.sozlama end, 'hajm_gina', (not v_bp and m.usul = 'koef'),$a$, $a$'usul', m.usul, 'sozlama', m.sozlama,$a$),
    ('public.t2_sub_qamrov_tafsilot_v1(bigint,bigint,bigint)', $a$'param', case when v_bp then x.param else x.param - 'k' end, 'qatorlar', x.qatorlar,$a$, $a$'param', x.param, 'qatorlar', x.qatorlar,$a$)
  ) as y(fn, eski, yangi) loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    if strpos(d, r.eski) = 0 then
      if strpos(d, r.yangi) > 0 then continue; end if;
      raise exception 'SUB_SIR_LANGAR: %', r.fn;
    end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $y$;
drop trigger if exists t2_sub_oyna_fakt_chegara_trg on public.t2_akt_qator;
drop function if exists public._t2_sub_oyna_fakt_chegara_v1();
drop function if exists public.t2_sub_qamrov_shartnoma_v1(bigint, bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_xarajat_v1(bigint, bigint, bigint, numeric);
drop function if exists public.t2_sub_qamrov_muddat_v1(bigint, bigint, bigint, date);
drop function if exists public.t2_sub_qamrov_rekvizit_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_hisob_kitob_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_qk_javob_v1(bigint, bigint, bigint, integer, text, text);
drop function if exists public.t2_sub_qamrov_qk_yubor_v1(bigint, bigint, bigint, integer, jsonb, jsonb, text, uuid);
drop function if exists public.t2_smeta_sub_oyna_ozgartir_v1(bigint, bigint, jsonb, jsonb, jsonb, jsonb);
drop function if exists public._t2_bux_tolov_muddat_manba_yoz_v1(bigint, text, bigint, date, bigint);
drop function if exists public._t2_sub_qk_xato_v1(jsonb);
drop function if exists public._t2_sub_qk_tekshir_v1(bigint, jsonb);
alter table public.t2_sub_qamrov drop column if exists bp_xarajat;
commit;
