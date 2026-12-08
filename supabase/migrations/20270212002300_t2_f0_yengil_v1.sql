-- F0 YENGILLASHTIRISH (2026-12-09, OTKAZISH_XARITASI §5.4 №2, №7). Pul mantig'i YO'Q: hisob funksiyalari va paket tanasi o'zgarmaydi.
--
-- №2  t2_obyekt_paket_muhr_v1 (ETag) O(qator) edi: har chaqiruvda t2_qator (26 ming), t2_akt_qator, akt_podval ... bo'yicha count/sum/max.
--     Endi O(log n), YOZUVCHILARGA TO'SIQSIZ (trigger ham, hisoblagich qatori ham yo'q): mavjud t2_obyekt_jurnal (delta jurnali) o'qiladi.
--     Jurnalni 10 ta jadval (t2_qator, t2_akt, t2_akt_qator, t2_akt_podval, t2_nakrutka_podval, t2_nakrutka_koef, t2_svod_yaxlit,
--     t2_smeta_versiya, t2_shartnoma_bog, snapshot.qaytarish_jurnal) statement-level triggerlari yozadi - eski muhr qamragan HAR BIR manba.
--     ETag = obyekt qatorlari (soni, max id) + kompaniya darajasidagi qatorlar (obyekt_id NULL: nakrutka koef, qaytarish) (soni, max id)
--            + jurnal tozalash chegarasi (monoton: tozalash o'chirsa ETag orqaga qaytmaydi) + obyekt nomi/kompaniya + funksiya kodi/view xeshi.
--     Soni (count) ham kiradi: ketma-ket id lar commit tartibida emas - parallel tranzaksiya max(id) ni oshirmay commit bo'lishi mumkin.
--     ETag formati O'ZGARMAGAN (W/"t2-paket-1-<md5>"): qiymat bir marta almashadi.
-- №7  Cron t2_kesh_yengil har 5 daq to'liq tekshiruv skanerlardi (996 chaqiruv). Endi darvoza: iflos navbat bo'sh bo'lsa tez chiqadi;
--     "kesh yo'q / oy almashdi" tekshiruvi faqat soatning dastlabki 10 daqiqasida.
-- Qo'llashdan oldin: egasi ruxsati (cron o'zgarishi + indekslar). Qo'llangach ETag qiymatlari bir marta o'zgaradi.

create index if not exists t2_obyekt_jurnal_obyekt_id_ix on public.t2_obyekt_jurnal (obyekt_id, id desc) where obyekt_id is not null;
create index if not exists t2_obyekt_jurnal_komp_id_ix on public.t2_obyekt_jurnal (kompaniya_id, id desc) where obyekt_id is null;

create or replace function public.t2_obyekt_paket_muhr_v1(p_obyekt_id bigint, p_actor_id bigint)
 returns text
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_komp bigint; v_nom text; v_o jsonb; v_k jsonb; v_ch text; v_meta jsonb;
begin
  if p_obyekt_id is null or p_obyekt_id <= 0 then raise exception 'obyekt_id majburiy' using errcode='22023'; end if;
  select kompaniya_id, nom into v_komp, v_nom from public.t2_obyekt where id=p_obyekt_id;
  if v_komp is null then raise exception 'obyekt topilmadi' using errcode='P0002'; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);

  select jsonb_build_array(count(*), max(id)) into v_o from public.t2_obyekt_jurnal where obyekt_id = p_obyekt_id;
  select jsonb_build_array(count(*), max(id)) into v_k from public.t2_obyekt_jurnal where kompaniya_id = v_komp and obyekt_id is null;
  select pastki::text into v_ch from public.t2_obyekt_jurnal_chegara where id = 1;

  v_meta := jsonb_build_object(
    'obyekt_nom',v_nom,'kompaniya_id',v_komp,
    'jurnal',jsonb_build_array(v_o, v_k, v_ch),
    'code',(select jsonb_agg(jsonb_build_array(p.oid::regprocedure::text,md5(pg_get_functiondef(p.oid))) order by p.oid)
      from pg_proc p where p.oid in (
        'public.t2_obyekt_paket_v1(bigint,bigint)'::regprocedure,
        'public.t2_obyekt_nakrutka_v1(bigint,bigint,bigint)'::regprocedure,
        'public.t2_nakrutka_default_v1()'::regprocedure,
        'public.t2_nakrutka_koef_ol_v1(bigint,bigint,bigint)'::regprocedure,
        'public.t2_nakrutka_podval_smeta_nk_v1(jsonb)'::regprocedure,
        'public.t2_svod_yaxlit_obyekt_v1(bigint)'::regprocedure,
        'public.t2_almashtirilgan_hajm(bigint)'::regprocedure,
        'public.t2_almashtirilgan_oz_hajm(bigint)'::regprocedure,
        'public._t2_f2_narxda_v1(numeric,numeric,numeric)'::regprocedure)),
    'views',jsonb_build_array(md5(pg_get_viewdef('public.t2_qator_holat'::regclass)),md5(pg_get_viewdef('public.t2_zamena_qoplash'::regclass))));
  return 'W/"t2-paket-1-' || md5(jsonb_build_array('t2-paket/1;etag/2',v_meta)::text) || '"';
end $function$;

-- Cron darvozasi: ish bo'lmasa tez chiqadi (ish bo'lganda eski funksiya aynan shunday chaqiriladi).
create or replace function public.t2_kesh_yengil_vorota_v1()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if exists (select 1 from public.t2_obyekt_kesh_iflos)
     or extract(minute from now() at time zone 'UTC') < 10 then   -- soatiga bir: kesh yo'q / oy almashdi tekshiruvi
    return public.t2_kesh_yengil_yangila_v1(5, 20, 20);
  end if;
  return jsonb_build_object('ok', true, 'o_tkazildi', 'toza');
end $function$;
revoke all on function public.t2_kesh_yengil_vorota_v1() from public, anon, authenticated;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 't2_kesh_yengil') then
    perform cron.alter_job((select jobid from cron.job where jobname = 't2_kesh_yengil'),
      command := $c$set statement_timeout = '60s'; select public.t2_kesh_yengil_vorota_v1()$c$);
  end if;
end $cron$;
