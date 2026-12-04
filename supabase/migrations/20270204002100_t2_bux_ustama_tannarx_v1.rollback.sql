-- ROLLBACK: 20270204002100_t2_bux_ustama_tannarx_v1. Funksiyalar S2 holatiga qaytadi; S3 qoidalari o'chiriladi; t2_xarajat.kat CHECK dan NAK olinadi.
-- DIQQAT: jurnalga yozilgan manba_tur='ustama' provodkalar O'ZGARMAS jurnalda QOLADI (kerak bo'lsa avval taqsimotni 0 ga keltiring: ustama.taqsimot oyligi nolga tushgach qayta yurgizing).
-- t2_xarajat da kat='NAK' qator bo'lsa rollback RAD etiladi (avval ularni bekor qiling yoki kategoriyasini o'zgartiring).
begin;

do $$ begin
  if exists (select 1 from public.t2_xarajat where kat = 'NAK') then
    raise exception 'ROLLBACK_RAD: t2_xarajat da kat=NAK qatorlar bor';
  end if;
end $$;

drop function if exists public.t2_bux_tannarx_ulushli_v1(bigint, bigint, date, date, boolean, uuid);
drop function if exists public.t2_bux_ustama_taqsimot_v1(bigint, bigint, date, date, boolean, uuid);
drop function if exists public._t2_bux_ustama_qoida(bigint);
drop function if exists public._t2_bux_kerak_v3(bigint);
alter function public._t2_bux_kerak_v3_s3asos(bigint) rename to _t2_bux_kerak_v3;

delete from public.t2_bux_moslik where kalit in ('xarajat.nak', 'ustama.taqsimot', 'ustama.qoldiq', 'param.ustama_baza', 'param.ustama_ulush');
delete from public.t2_bux_shablon where kalit in ('xarajat.nak', 'ustama.taqsimot', 'ustama.qoldiq', 'param.ustama_baza', 'param.ustama_ulush');

alter table public.t2_xarajat drop constraint if exists t2_xarajat_kat_chk;
alter table public.t2_xarajat add constraint t2_xarajat_kat_chk check (kat is null or kat in ('ЧЕЛ','МАШ','МАТ','ОБ','SUB','OTK'));

commit;
