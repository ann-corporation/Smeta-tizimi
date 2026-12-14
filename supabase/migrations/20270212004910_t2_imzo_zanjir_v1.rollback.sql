-- ROLLBACK: T2-IMZO-ZANJIR-V1. Eski t2_akt_tasdiqlash / t2_akt_bekor ASL tanasi (prod, 2026-12-14) qaytariladi; imzo ustunlari olib tashlanadi
-- (imzolangan/imzolashda/qoralama qatorlar avval 'faol' ga qaytariladi, chunki eski holat cheklovi ularni bilmaydi).
begin;
set local lock_timeout = '3s';

drop trigger if exists t2_akt_bildirish_trg on public.t2_akt;
drop trigger if exists t2_shartnoma_imzo_guard_trg on public.t2_shartnoma;
drop trigger if exists t2_bitim_imzo_guard_trg on public.t2_bitim;

create or replace function public.t2_akt_tasdiqlash(p_akt_id bigint, p_kutilgan_versiya integer default null::integer, p_kim text default null::text, p_operation_id uuid default null::uuid)
 returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare
  v_akt t2_akt%rowtype; v_buzilish jsonb; v_narxsiz int;
begin
  select * into v_akt from t2_akt where id = p_akt_id for update;
  if not found then
    return jsonb_build_object('ok',false,'sabab','yoq','xabar','Hujjat topilmadi: '||p_akt_id);
  end if;
  if v_akt.holat = 'tasdiqlangan' then
    return jsonb_build_object('ok',true,'takror',true,'akt_id',p_akt_id,
      'holat','tasdiqlangan','izoh','Hujjat allaqachon tasdiqlangan.');
  end if;
  if v_akt.holat = 'bekor' then
    return jsonb_build_object('ok',false,'sabab','bekor',
      'xabar','Bekor qilingan hujjatni tasdiqlab bo''lmaydi.');
  end if;
  if p_kutilgan_versiya is not null and v_akt.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok',false,'sabab','ziddiyat',
      'xabar','Hujjat oradan o''zgargan. Yangilang va qayta urinib ko''ring.',
      'sizning_versiya',p_kutilgan_versiya,'bazadagi_versiya',v_akt.versiya);
  end if;
  select jsonb_agg(jsonb_build_object(
           'qator_id',t.qator_id,'nom',t.nom,'jami',t.bor,'chegara',t.chegara))
    into v_buzilish
  from (
    select aq.qator_id, h.nom,
           case when v_akt.tur='fakt' then h.fakt_hajm else h.f2_hajm end bor,
           case when v_akt.tur='fakt' then h.smeta_hajm else h.fakt_hajm end chegara
    from t2_akt_qator aq join t2_qator_holat h on h.id = aq.qator_id and h.obyekt_id = v_akt.obyekt_id
    where aq.akt_id = p_akt_id
  ) t
  where t.chegara is not null
    and (abs(t.bor) > abs(t.chegara)+0.000001 or t.bor*t.chegara < 0);
  if v_buzilish is not null then
    return jsonb_build_object('ok',false,'sabab','invariant',
      'xabar','Qoralama yaratilgandan keyin qoldiq o''zgargan — endi chegaradan oshadi.',
      'buzilish',v_buzilish,
      'maslahat','Hajmlarni kamaytiring yoki hujjatni bekor qiling.');
  end if;
  select count(*) filter (where summa is null) into v_narxsiz
  from t2_akt_qator where akt_id = p_akt_id;
  update t2_akt
     set holat='tasdiqlangan',
         kim = coalesce(p_kim, kim),
         operation_id = coalesce(operation_id, p_operation_id)
   where id = p_akt_id;
  return jsonb_build_object('ok',true,'takror',false,'akt_id',p_akt_id,
    'holat','tasdiqlangan','jami',v_akt.hujjat_jami,'narxsiz',v_narxsiz,
    'toliq',(v_narxsiz=0),
    'izoh', case when v_narxsiz>0
                 then v_narxsiz||' qatorda narx yo''q — JAMI TO''LIQ EMAS, lekin hujjat tasdiqlandi.'
                 else 'Tasdiqlandi.' end);
end $function$;

create or replace function public.t2_akt_bekor(p_akt_id bigint, p_sabab text default null::text, p_kutilgan_versiya integer default null::integer, p_kim text default null::text)
 returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare v_akt t2_akt%rowtype;
begin
  select * into v_akt from t2_akt where id = p_akt_id for update;
  if not found then
    return jsonb_build_object('ok',false,'sabab','yoq','xabar','Hujjat topilmadi: '||p_akt_id);
  end if;
  if v_akt.holat = 'bekor' then
    return jsonb_build_object('ok',true,'takror',true,'akt_id',p_akt_id,
      'holat','bekor','izoh','Hujjat allaqachon bekor qilingan.');
  end if;
  if p_kutilgan_versiya is not null and v_akt.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok',false,'sabab','ziddiyat',
      'xabar','Hujjat oradan o''zgargan. Yangilang va qayta urinib ko''ring.',
      'sizning_versiya',p_kutilgan_versiya,'bazadagi_versiya',v_akt.versiya);
  end if;
  update t2_akt
     set holat='bekor',
         izoh = trim(both ' | ' from coalesce(izoh,'') || ' | BEKOR: ' ||
                     coalesce(nullif(btrim(p_sabab),''),'sabab ko''rsatilmagan')),
         kim = coalesce(p_kim, kim)
   where id = p_akt_id;
  return jsonb_build_object('ok',true,'takror',false,'akt_id',p_akt_id,
    'holat','bekor','izoh','Bekor qilindi. Hujjat saqlanib qoladi, lekin hisobga kirmaydi.');
end $function$;

drop function if exists public._t2_akt_bildirish_trg_v1();
drop function if exists public.t2_akt_tasdiqlash_v1(bigint, bigint, integer, uuid);
drop function if exists public.t2_akt_bekor_v1(bigint, bigint, text, integer, uuid);
drop function if exists public._t2_akt_tasdiqlash_yadro_v1(bigint, integer, text, uuid);
drop function if exists public._t2_akt_bekor_yadro_v1(bigint, text, integer, text);
drop function if exists public._t2_f2_tasdiqlovchilar_soni_v1(bigint);
drop function if exists public._t2_akt_yaratuvchi_v1(bigint);
drop function if exists public.t2_shartnoma_imzo_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_bitim_imzo_v1(bigint, bigint, text, text, uuid);
drop function if exists public.t2_imzo_hujjat_guard_v1();

alter table public.t2_shartnoma drop constraint if exists t2_shartnoma_imzo_chk;
alter table public.t2_bitim drop constraint if exists t2_bitim_imzo_chk;
update public.t2_shartnoma set holat = 'faol' where holat in ('qoralama','imzolashda','imzolangan');
update public.t2_bitim set holat = 'faol' where holat in ('qoralama','imzolashda','imzolangan');
alter table public.t2_shartnoma drop constraint if exists t2_shartnoma_holat_check;
alter table public.t2_shartnoma add constraint t2_shartnoma_holat_check check (holat in ('faol','yopilgan','bekor'));
alter table public.t2_bitim drop constraint if exists t2_bitim_holat_check;
alter table public.t2_bitim add constraint t2_bitim_holat_check check (holat in ('faol','yopilgan','bekor'));
alter table public.t2_shartnoma drop column if exists imzo_vaqti, drop column if exists imzoladi_actor, drop column if exists imzo_usul;
alter table public.t2_bitim drop column if exists imzo_vaqti, drop column if exists imzoladi_actor, drop column if exists imzo_usul;

commit;
