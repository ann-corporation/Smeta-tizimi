-- 20270303150400_t2_f2_qator_farq_ogoh_v1: F-2 qatorida yozilgan summa hajm x narxga teng bo'lmasa tasdiqlovchi buni ikkala raqami bilan ko'radi; tasdiq to'xtamaydi.
--
-- Egasi qarori (2026-12-31): faqat ogohlantirish. Hujjatdagi summa o'zgartirilmaydi va qayta hisoblanmaydi (20260929120000 qoidasi o'z kuchida), hech bir F-2 yozuviga tegilmaydi.
-- Yaxlitlash aytilmaydi: chegara 1 so'm yoki narx tiyinga yaxlitlanganda chiqadigan farq (hajm x yarim tiyin), qaysi biri katta bo'lsa. Ekran xuddi shu qoidani tasdiqdan
-- OLDIN ko'rsatadi (frontend/src/lib/f2-summa-farq.ts). Storno qatori sanalmaydi: uning summasi manba qatoridan keladi va manba F-2 da ko'rsatilgan.
begin;
set local lock_timeout = '5s';

create or replace function public._t2_f2_qator_farq_v1(p_akt_id bigint) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  with f as (
    select x.*, 'hujjatda ' || btrim(to_char(x.summa, 'FM999 999 999 999 990.00')) || ', hajm x narx ' || btrim(to_char(x.hisob, 'FM999 999 999 999 990.00')) || ', farq ' || btrim(to_char(x.summa - x.hisob, 'FM999 999 999 999 990.00')) as matn
      from (select aq.id, aq.qator_id, coalesce(nullif(btrim(q.nom), ''), '?') as nom, coalesce(aq.certified_quantity, aq.hajm) as hajm, coalesce(aq.certified_unit_price, aq.narx) as narx,
                   coalesce(aq.certified_amount, aq.summa) as summa, coalesce(aq.certified_quantity, aq.hajm) * coalesce(aq.certified_unit_price, aq.narx) as hisob
              from public.t2_akt_qator aq left join public.t2_qator q on q.id = aq.qator_id
             where aq.akt_id = p_akt_id and coalesce(aq.raw_snapshot->>'stornoOf', '') = '') x
     where abs(x.summa - x.hisob) > greatest(1, abs(x.hajm) * 0.005))
  select case when count(*) > 0 then jsonb_build_array(jsonb_build_object('code', 'SUMMA_HAJM_NARX_FARQ', 'soni', count(*),
      'qatorlar', to_jsonb((array_agg(jsonb_build_object('qator_id', f.qator_id, 'nom', left(f.nom, 120), 'hajm', f.hajm, 'narx', f.narx, 'summa', f.summa, 'hisob', f.hisob, 'farq', f.summa - f.hisob) order by abs(f.summa - f.hisob) desc, f.id))[1:50]),
      'xabar', count(*) || ' ta qatorda summa hajm x narxga teng emas: ' || array_to_string((array_agg('«' || left(f.nom, 60) || '» (№' || coalesce(f.qator_id::text, '?') || '): ' || f.matn order by abs(f.summa - f.hisob) desc, f.id))[1:5], '; ')
               || case when count(*) > 5 then '; yana ' || (count(*) - 5) || ' ta' else '' end || '. Tasdiqlash to''xtatilmaydi.')) end from f;
$f$;
revoke all on function public._t2_f2_qator_farq_v1(bigint) from public, anon, authenticated;
comment on function public._t2_f2_qator_farq_v1(bigint) is 'versiya: tarix (F-2 qatorining nomi qaysi versiyada bo''lsa ham). F-2 qatorida summa hajm x narxdan farq qilsa ogohlantirish, aks holda null.';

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
  array[$eski$  -- SoD (audit 2026-10-21, egasi ADR-2): KORPORATIV rejimda$eski$, $yangi$  -- 20270303150400 (egasi 2026-12-31): qator summasi hajm x narxdan farq qilsa faqat ogohlantirish, tasdiq to'xtamaydi.
  if v_akt.tur = 'f2' and p_to_status in ('submitted', 'approved') and v_akt.lifecycle_status <> p_to_status then
    v_ogoh := v_ogoh || coalesce(public._t2_f2_qator_farq_v1(p_akt_id), '[]'::jsonb);
  end if;

  -- SoD (audit 2026-10-21, egasi ADR-2): KORPORATIV rejimda$yangi$]]);

-- Ikkinchi tasdiq yo'li (yordamchi) ham aytadi
select pg_temp.farq_yama('public._t2_akt_tasdiqlash_yadro_v1', array[
  array[$eski$    || case when v_ogoh is not null then jsonb_build_object('ogohlantirish', v_ogoh) else '{}'::jsonb end;$eski$, $yangi$    || case when v_ogoh is not null then jsonb_build_object('ogohlantirish', v_ogoh) else '{}'::jsonb end
    || case when v_akt.tur = 'f2' and public._t2_f2_qator_farq_v1(p_akt_id) is not null then jsonb_build_object('ogohlantirishlar', public._t2_f2_qator_farq_v1(p_akt_id)) else '{}'::jsonb end;$yangi$]]);

notify pgrst, 'reload schema';
commit;
