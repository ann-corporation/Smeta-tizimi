-- Rollback 20270208000400_t2_tomon_bolim_v1. Saqlangan aloqa rollari o'zgarmagan edi - qaytarishga hech narsa yo'q.
-- t2_yonalish: yangi 2 kalit faqat hech qayerda ishlatilmasa o'chiriladi (aks holda faol=false); 'xaridor' taxallusi olinadi.
begin;
set local lock_timeout = '3s';

drop function if exists public.t2_tomon_bolim_royxat_v1(text);
drop table if exists public.t2_tomon_bolim;
drop trigger if exists t2_tomon_aloqa_rol_tekshir on public.t2_tomon_aloqa;
drop function if exists public._t2_tomon_aloqa_rol_tekshir_trg_v1();
drop function if exists public._t2_yonalish_munosabat_kalit_v1(text);

update public.t2_yonalish set eski_taxalluslar = array_remove(eski_taxalluslar, 'xaridor') where kalit = 'buyurtmachi';

do $$
declare k text;
begin
  foreach k in array array['buyurtmachi_davlat', 'direksiya'] loop
    if exists (select 1 from public.t2_tomon_aloqa where lower(taklif_rol) = k or lower(qabul_rol) = k) then
      update public.t2_yonalish set faol = false where kalit = k;
    else
      delete from public.t2_yonalish where kalit = k;
    end if;
  end loop;
end $$;

commit;
