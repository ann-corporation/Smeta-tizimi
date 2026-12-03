-- T2_TRANSPORT_TASDIQ_ASOS_V1 (#742/#744 «Qolgan»): F-2 TASDIQLANGANDA transport usuli va asosi audit jurnaliga yoziladi.
-- Yangi jadval YO'Q: mavjud public.t2_audit_yoz (t2_audit_log) ishlatiladi (F-2 tuzatish bilan bir xil yo'l).
-- Yozuv: amal_turi 'f2_transport_asos', modul 'f2'; tafsilot (JSON matn): akt, usullar soni (foiz / tkm / narx_ichida), xato_soni,
-- usuli foiz bo'lmagan yoki t·km qatori bor materiallar (id, kod, usul, t·km qator idlari) va t·km qatorlari asosi (manba material, zichlik, km, narx, summa).
-- Pul hisobiga TA'SIR YO'Q: faqat o'qiydi va audit yozadi; F-2 summalari/podval o'zgarmaydi. Audit xatosi tasdiqni to'xtatmaydi (WARNING).
-- Mavjud himoya (20270120230000 _t2_akt_transport_guard_v1, xato bo'lsa tasdiq rad) o'zgarmaydi — bu AFTER trigger, himoyadan keyin ishlaydi.

create or replace function public._t2_akt_transport_asos_v1() returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $fn$
declare v jsonb; v_tkm jsonb; v_mat jsonb; v_aktor text; v_taf jsonb;
begin
  if new.tur = 'f2' and new.holat = 'tasdiqlangan' and old.holat is distinct from 'tasdiqlangan' then
    begin
      if to_regprocedure('public.t2_audit_yoz(bigint,text,text,bigint,text,text,text)') is null then
        raise warning 'TRANSPORT_ASOS: t2_audit_yoz yo''q - audit yozilmadi (akt %)', new.id;
        return null;
      end if;
      v := public._t2_qator_transport_xato_v1(new.obyekt_id);
      select coalesce(jsonb_agg(e), '[]'::jsonb) into v_mat
        from (select e from jsonb_array_elements(coalesce(v->'materiallar', '[]'::jsonb)) e limit 200) s;
      select coalesce(jsonb_agg(jsonb_build_object('qator_id', q.id, 'manba_qator_id', q.transport_manba_qator_id,
                 'zichlik', q.transport_zichlik, 'km', q.transport_km, 'narx', q.narx, 'summa', q.summa) order by q.id), '[]'::jsonb) into v_tkm
        from (select * from public.t2_qator q0
               where q0.obyekt_id = new.obyekt_id and q0.versiya_holat = 'faol' and q0.transport_manba_qator_id is not null
               order by q0.id limit 200) q;
      v_aktor := nullif(current_setting('t2.akt.actor_id', true), '');
      v_taf := jsonb_build_object('akt_id', new.id, 'raqam', new.raqam, 'oy', new.oy,
        'asos', 'tasdiq vaqtidagi t2_qator.transport_usul + t·km qatorlari (norma = material x zichlik x km); transport ikki marta olinmaydi',
        'xulosa', v->'xulosa', 'materiallar', v_mat, 'tkm_qatorlar', v_tkm);
      perform public.t2_audit_yoz(new.kompaniya_id, 'f2_transport_asos', 'f2', new.obyekt_id, v_taf::text,
        case when v_aktor is not null then 'actor:' || v_aktor else 'trigger:t2_akt' end, null);
    exception when others then
      raise warning 'TRANSPORT_ASOS: audit yozilmadi (akt %): %', new.id, sqlerrm;
    end;
  end if;
  return null;
end $fn$;
revoke all on function public._t2_akt_transport_asos_v1() from public, anon, authenticated;

drop trigger if exists t2_akt_transport_asos_trg on public.t2_akt;
create trigger t2_akt_transport_asos_trg
  after update of holat on public.t2_akt
  for each row when (new.holat = 'tasdiqlangan' and old.holat is distinct from new.holat)
  execute function public._t2_akt_transport_asos_v1();
