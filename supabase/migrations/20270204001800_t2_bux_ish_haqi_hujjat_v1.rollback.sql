-- Rollback: T2-BUXGALTERIYA-S11. Jurnal O'ZGARMAS: faol (storno qilinmagan) 'ish_haqi_hujjat' provodkalari bo'lsa rollback rad etiladi; storno qilinganlari jurnalda qoladi.
begin;
do $rb$
declare v_def text; v_marker text := E'\n    if exists (select 1 from public.t2_bux_ish_haqi_hujjat hh where hh.kompaniya_id = p_kompaniya_id and hh.oylik_id = y.id and hh.holat = ''faol'' and hh.tur in (''tolov'', ''zachet'', ''ushlanma'')) then return jsonb_build_object(''ok'', false, ''code'', ''OYLIK_HUJJATDA_TOLANGAN''); end if; /* BUX_ISH_HAQI_V1 */';
begin
  if exists (select 1 from public.t2_bux_provodka p where p.manba_tur = 'ish_haqi_hujjat' group by p.manba_id having sum(p.summa) <> 0) then
    raise exception 'ROLLBACK_RAD: ish_haqi_hujjat provodkalari bor (jurnal o''zgarmas) - avval hujjatlarni bekor qiling (storno)';
  end if;
  v_def := pg_get_functiondef('public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid)'::regprocedure);
  if v_def like '%BUX_ISH_HAQI_V1%' then execute replace(v_def, v_marker, ''); end if;
  -- bank_taklif: marker qo'shilgan qism aynan olib tashlanadi
  v_def := pg_get_functiondef('public.t2_bux_bank_taklif_v1(bigint, bigint, integer)'::regprocedure);
  if v_def like '%BUX_ISH_HAQI_TAKLIF_V1%' then
    execute replace(v_def, E'
       and not exists (select 1 from public.t2_bux_ish_haqi_hujjat hh where hh.kompaniya_id = p_kompaniya_id and hh.oylik_id = y.id and hh.holat = ''faol'' and hh.tur in (''tolov'', ''zachet'', ''ushlanma'')); /* BUX_ISH_HAQI_TAKLIF_V1 */', ';');
  end if;
  -- hisob rejasi seed'i: 4220 qatori olib tashlanadi
  v_def := pg_get_functiondef('public._t2_bux_hisob_seed(bigint)'::regprocedure);
  if v_def like '%BUX_ISH_HAQI_4220_V1%' then
    execute replace(v_def, E'(''4220'', ''Xodimlarga berilgan avanslar'', ''Авансы, выданные работникам'', ''aktiv'', false), /* BUX_ISH_HAQI_4220_V1 */
      ', '');
  end if;
end
$rb$;
update public.t2_bux_hisobot_qator set hisoblar = array_remove(hisoblar, '4220') where forma = 'balans' and kod = 'A5' and '4220' = any(hisoblar);
-- 4220 hisobi: faqat ishlatilmagan bo'lsa o'chiriladi (jurnal o'zgarmas; ishlatilgan bo'lsa qoladi)
delete from public.t2_bux_hisob h where h.kod = '4220' and h.standart and not exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = h.kompaniya_id and '4220' in (p.dt_kod, p.kt_kod));
drop function if exists public.t2_bux_ish_haqi_holat_v1(bigint, bigint, date);
drop function if exists public.t2_bux_ish_haqi_hujjat_bekor_v1(bigint, bigint, bigint, uuid);
drop function if exists public.t2_bux_ish_haqi_hujjat_yoz_v1(bigint, bigint, text, bigint, date, date, numeric, text, text, uuid);
drop function if exists public._t2_bux_ish_haqi_avans_qoldiq(bigint, bigint);
drop function if exists public._t2_bux_ish_haqi_qoldiq(bigint, bigint);
drop table if exists public.t2_bux_ish_haqi_hujjat;
delete from public.t2_bux_moslik where kalit in ('ish_haqi.avans', 'ish_haqi.zachet', 'ish_haqi.ushlanma');
delete from public.t2_bux_shablon where kalit in ('ish_haqi.avans', 'ish_haqi.zachet', 'ish_haqi.ushlanma');
commit;
