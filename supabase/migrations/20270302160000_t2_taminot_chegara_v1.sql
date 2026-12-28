-- R6 P1 «Ombor va ta'minot» — «qimmat»/«ortiqcha» chegaralarini kompaniya kiritadi (sukut bo'sh).
-- Yangi jadval/funksiya YO'Q: mavjud t2_kompaniya_sozlama ro'yxatiga bitta kalit ('taminot.narx_chegara') qo'shiladi.
-- Qiymat: {"narx_foiz": N, "miqdor_foiz": N} (obyekt; NULL — o'chirish). Pul arifmetikasi va M-29 ga tegmaydi.
-- Anchor-patch fail-closed: funksiya tanasi yoki CHECK kutilganidan farq qilsa — hech narsa o'zgarmaydi.
begin;

do $mig$
declare
  v_def text; v_con text; v_soni int;
  v_eski constant text := $a$p_kalit not in ('hujjat.imzo_tomonlari', 'hujjat.dizayn', 'f2.tasdiq_rejimi')$a$;
  v_yangi constant text := $a$p_kalit not in ('hujjat.imzo_tomonlari', 'hujjat.dizayn', 'f2.tasdiq_rejimi', 'taminot.narx_chegara')$a$;
begin
  v_def := pg_get_functiondef('public.t2_kompaniya_sozlama_saqla_v1(bigint,bigint,text,jsonb,uuid)'::regprocedure);
  if position('taminot.narx_chegara' in v_def) = 0 then
    if (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski) <> 1 then
      raise exception 'R6_P1_ANCHOR: t2_kompaniya_sozlama_saqla_v1 kalit ro''yxati kutilganidek emas';
    end if;
    execute replace(v_def, v_eski, v_yangi);
  end if;

  select count(*), min(conname) into v_soni, v_con from pg_constraint
   where conrelid = 'public.t2_kompaniya_sozlama'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%hujjat.imzo_tomonlari%';
  if v_soni <> 1 then raise exception 'R6_P1_ANCHOR: t2_kompaniya_sozlama kalit CHECK topilmadi (%)', v_soni; end if;
  execute format('alter table public.t2_kompaniya_sozlama drop constraint %I', v_con);
  alter table public.t2_kompaniya_sozlama add constraint t2_kompaniya_sozlama_kalit_check
    check (kalit in ('hujjat.imzo_tomonlari', 'hujjat.dizayn', 'taminot.narx_chegara'));
end
$mig$;

commit;
