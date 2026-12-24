-- 20270220233000 qaytarish: faqat yangi funksiyalar. Yozilgan biriktirishlar qoladi (rahbar oynasidan olib tashlanadi).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_obyekt_usta_biriktir_v1(bigint, bigint, bigint, bigint, boolean, uuid);
drop function if exists public.t2_obyekt_ustalar_v1(bigint, bigint, bigint);
drop function if exists public._t2_obyekt_usta_huquq_v1(bigint, bigint, bigint);
commit;
