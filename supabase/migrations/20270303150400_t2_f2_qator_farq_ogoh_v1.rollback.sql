-- ROLLBACK 20270303150400_t2_f2_qator_farq_ogoh_v1: ogohlantirish olib tashlanadi, F-2 yozuvlariga tegilmaydi.
begin;
set local lock_timeout = '5s';

create or replace function pg_temp.farq_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'F2_FARQ_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and (position(p_juft[i][1] in p_juft[i][2]) > 0 or position(p_juft[i][1] in d) = 0) then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'F2_FARQ_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Yuborish va tasdiqda ogohlantirish
select pg_temp.farq_yama('public.t2_akt_lifecycle_transition_v1', array[
  array[$eski$  -- 20270303150400 (egasi 2026-12-31): qator summasi hajm x narxdan farq qilsa faqat ogohlantirish, tasdiq to'xtamaydi.
  if v_akt.tur = 'f2' and p_to_status in ('submitted', 'approved') and v_akt.lifecycle_status <> p_to_status then
    v_ogoh := v_ogoh || coalesce(public._t2_f2_qator_farq_v1(p_akt_id), '[]'::jsonb);
  end if;

  -- SoD (audit 2026-10-21, egasi ADR-2): KORPORATIV rejimda$eski$, $yangi$  -- SoD (audit 2026-10-21, egasi ADR-2): KORPORATIV rejimda$yangi$]]);

-- Ikkinchi tasdiq yo'li (yordamchi) ham aytadi
select pg_temp.farq_yama('public._t2_akt_tasdiqlash_yadro_v1', array[
  array[$eski$    || case when v_ogoh is not null then jsonb_build_object('ogohlantirish', v_ogoh) else '{}'::jsonb end
    || case when v_akt.tur = 'f2' and public._t2_f2_qator_farq_v1(p_akt_id) is not null then jsonb_build_object('ogohlantirishlar', public._t2_f2_qator_farq_v1(p_akt_id)) else '{}'::jsonb end;$eski$, $yangi$    || case when v_ogoh is not null then jsonb_build_object('ogohlantirish', v_ogoh) else '{}'::jsonb end;$yangi$]]);

drop function if exists public._t2_f2_qator_farq_v1(bigint);

notify pgrst, 'reload schema';
commit;
