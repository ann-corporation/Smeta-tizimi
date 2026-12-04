-- ROLLBACK: 20270204002100_t2_bux_ustama_tannarx_v1. Funksiyalar S2 holatiga qaytadi; S3 qoidalari o'chiriladi; t2_xarajat.kat CHECK dan NAK olinadi.
-- DIQQAT: jurnalga yozilgan manba_tur='ustama' provodkalar O'ZGARMAS jurnalda QOLADI (kerak bo'lsa avval taqsimotni 0 ga keltiring: ustama.taqsimot oyligi nolga tushgach qayta yurgizing).
-- t2_xarajat da kat='NAK' qator bo'lsa rollback RAD etiladi (avval ularni bekor qiling yoki kategoriyasini o'zgartiring).
begin;

do $$ begin
  if exists (select 1 from public.t2_xarajat where kat = 'NAK') then
    raise exception 'ROLLBACK_RAD: t2_xarajat da kat=NAK qatorlar bor';
  end if;
end $$;

drop function if exists public.t2_bux_ustama_holat_v1(bigint, bigint);
drop function if exists public.t2_bux_tannarx_ulushli_v1(bigint, bigint, date, date, boolean, uuid);
drop function if exists public.t2_bux_ustama_taqsimot_v1(bigint, bigint, date, date, boolean, uuid, integer);

create or replace function public._t2_bux_hujjat_nomi(p_kompaniya_id bigint, p_tur text, p_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_id is null then null
    when p_tur = 'forma3' then (select coalesce(nullif(btrim(coalesce(f.raqam, '')), ''), '#' || f.id) from public.t2_forma3 f where f.id = p_id and f.kompaniya_id = p_kompaniya_id)
    when p_tur = 'tolov' then (select coalesce(nullif(btrim(coalesce(t.hujjat_raqam, '')), ''), '#' || t.id) from public.t2_tolov t where t.id = p_id and t.kompaniya_id = p_kompaniya_id)
    when p_tur in ('ombor_kirim', 'qarz_yetkazish', 'qarz_ish', 'qarz_tolov', 'qarz_boshlangich') then
      (select coalesce(nullif(btrim(coalesce(a.hujjat_raqam, '')), ''), nullif(btrim(coalesce(a.nomi, '')), ''), '#' || a.id) from public.t2_qarz_asos a where a.id = p_id and a.kompaniya_id = p_kompaniya_id)
    when p_tur = 'xarajat' then (select coalesce(nullif(btrim(coalesce(x.hujjat_ref, '')), ''), '#' || x.id) from public.t2_xarajat x where x.id = p_id and x.kompaniya_id = p_kompaniya_id)
    when p_tur = 'taqdim' then (select coalesce(nullif(btrim(coalesce(q.nom, '')), ''), '#' || q.id) from public.t2_tomon_taqdim q where q.id = p_id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)
    when p_tur = 'm29' then (select 'M-29 ' || j.davr || ' (' || h.nomi || ')' from public.t2_sklad_harakat h join public.t2_m29_hujjat j on j.id = h.m29_hujjat_id where h.id = p_id and h.kompaniya_id = p_kompaniya_id)
    else '#' || p_id end;
$$;

drop function if exists public._t2_bux_ustama_qoida(bigint);
drop function if exists public._t2_bux_kerak_v3(bigint);
alter function public._t2_bux_kerak_v3_s3asos(bigint) rename to _t2_bux_kerak_v3;

delete from public.t2_bux_moslik where kalit in ('xarajat.nak', 'ustama.taqsimot', 'ustama.qoldiq', 'param.ustama_baza', 'param.ustama_ulush');
delete from public.t2_bux_shablon where kalit in ('xarajat.nak', 'ustama.taqsimot', 'ustama.qoldiq', 'param.ustama_baza', 'param.ustama_ulush');

alter table public.t2_xarajat drop constraint if exists t2_xarajat_kat_chk;
alter table public.t2_xarajat add constraint t2_xarajat_kat_chk check (kat is null or kat in ('ЧЕЛ','МАШ','МАТ','ОБ','SUB','OTK'));

commit;
