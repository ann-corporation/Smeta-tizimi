-- Qaytarish: 20270212013700_t2_variant_kengaytma_v1. Eski cheklovlar va funksiya tanalari TIKLANADI.
-- XAVFSIZLIK: kengaytirilgan qiymat yoki yangi ustunda MA'LUMOT bo'lsa qaytarish to'xtatiladi (ma'lumot yo'qolmasin / cheklov buzilmasin):
--   avval o'sha qatorlarni egasi qarori bilan tuzating, so'ng qayta ishga tushiring.
begin;
set local lock_timeout = '10s';
set local statement_timeout = '120s';

do $kont$
declare n bigint;
begin
  select count(*) into n from public.t2_tr_mashina where tur_kod is not null;
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_tr_mashina.tur_kod da % qator ma''lumot bor', n; end if;
  select count(*) into n from public.t2_yb_yuk where mashina_sinf is not null and mashina_sinf not in ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref');
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_yb_yuk.mashina_sinf da % ta yangi qiymat bor', n; end if;
  select count(*) into n from public.t2_yb_mashina where turi not in ('yuk', 'samosval', 'tent', 'ref', 'boshqa');
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_yb_mashina.turi da % ta yangi qiymat bor', n; end if;
  select count(*) into n from public.t2_ish_kartasi where birlik not in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг');
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_ish_kartasi.birlik da % ta yangi birlik bor', n; end if;
  select count(*) into n from public.t2_bz_elon where material_kategoriya is not null;
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_bz_elon.material_kategoriya da % qator ma''lumot bor', n; end if;
  select count(*) into n from public.t2_sklad_harakat where kategoriya is not null;
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_sklad_harakat.kategoriya da % qator ma''lumot bor', n; end if;
  select count(*) into n from public.t2_erp_taminot where kategoriya is not null;
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_erp_taminot.kategoriya da % qator ma''lumot bor', n; end if;
  select count(*) into n from public.t2_hm_fayl where turi is not null;
  if n > 0 then raise exception 'ROLLBACK_TO_XTATILDI: t2_hm_fayl.turi da % qator ma''lumot bor', n; end if;
end $kont$;

-- funksiyalar (kengaytirilgan ro'yxat -> eski ro'yxat)
do $patch$
declare d text; yangi text := $y$v_sinf not in ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref', 'bortli', 'fura', 'treyler', 'tsisterna', 'konteyner', 'platforma', 'manipulyator', 'beton_mikser', 'boshqa')$y$;
  eski text := $e$v_sinf not in ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref')$e$;
begin
  d := pg_get_functiondef('public.t2_yb_p1_yuk_qosh_v1(bigint,bigint,uuid,jsonb)'::regprocedure);
  if position(yangi in d) > 0 then execute replace(d, yangi, eski); end if;
end $patch$;
do $patch$
declare d text; yangi text := $y$v_birlik not in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг', 'мм', 'см', 'дм', 'км', 'п.м.', 'см²', 'дм²', 'сот.', 'га', 'км²', 'см³', 'мл', 'л', 'г', 'ц', 'пара', 'компл.', 'узел', 'сист.', 'точка', 'усл. ед.', 'тыс. шт', '100 шт', 'кв.', 'объект', 'меш.', 'кор.', 'пач.', 'рулон', 'лист', 'бочка', 'кан.', 'банка', 'балл.', 'карт.', 'под.', 'биг-бэг', 'конт.', 'бар.', 'связка', 'мин', 'ч', 'смена', 'сут.', 'нед.', 'мес.', 'год', 'чел-ч', 'чел-дн', 'маш-ч', 'маш-смена', 'маш-дн', 'мото-ч', 'рейс', 'т·км', 'авто-дн', 'Вт', 'кВт', 'МВт', 'кВт·ч', 'Гкал', 'л.с.')$y$;
  eski text := $e$v_birlik not in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг')$e$;
begin
  d := pg_get_functiondef('public.t2_ish_kartasi_saqla_v1(bigint,bigint,uuid,bigint,integer,jsonb,jsonb)'::regprocedure);
  if position(yangi in d) > 0 then execute replace(d, yangi, eski); end if;
end $patch$;

-- cheklovlar
alter table public.t2_yb_yuk drop constraint if exists t2_yb_yuk_mashina_sinf_chk;
alter table public.t2_yb_yuk add constraint t2_yb_yuk_mashina_sinf_chk check (mashina_sinf is null or mashina_sinf in ('yengil', 'kichik', 'orta', 'katta', 'samosval', 'tent', 'ref'));
alter table public.t2_yb_mashina drop constraint if exists t2_yb_mashina_turi_kengaytma_chk;
alter table public.t2_yb_mashina add constraint t2_yb_mashina_turi_check check (turi in ('yuk', 'samosval', 'tent', 'ref', 'boshqa'));
alter table public.t2_ish_kartasi drop constraint if exists t2_ish_kartasi_birlik_kengaytma_chk;
alter table public.t2_ish_kartasi add constraint t2_ish_kartasi_birlik_check check (birlik in ('м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг'));

drop function if exists public.t2_amaliy_birlik_kod_v1(text);
drop index if exists public.t2_bz_elon_material_kategoriya_idx;
alter table public.t2_tr_mashina drop constraint if exists t2_tr_mashina_tur_kod_chk, drop column if exists tur_kod;
alter table public.t2_bz_elon drop constraint if exists t2_bz_elon_material_kategoriya_chk, drop column if exists material_kategoriya;
alter table public.t2_sklad_harakat drop constraint if exists t2_sklad_harakat_kategoriya_chk, drop column if exists kategoriya;
alter table public.t2_erp_taminot drop constraint if exists t2_erp_taminot_kategoriya_chk, drop column if exists kategoriya;
alter table public.t2_hm_fayl drop constraint if exists t2_hm_fayl_turi_chk, drop column if exists turi;

commit;
