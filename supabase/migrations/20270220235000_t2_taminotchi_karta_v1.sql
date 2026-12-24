-- RUXSAT KENGAYISHI (egasi qarori kutiladi, alohida qaytariladi): TA'MINOTCHI (procurement.write) ta'minotchi kartasini qo'shadi.
-- Mavjud t2_kontragent_saqla (document.write) tegilmagan: u STIR bo'yicha BOR yozuvni, jumladan bank rekvizitini almashtiradi - bu huquq berilmaydi.
-- Bu yerda faqat YANGI 'taminotchi' qatori: nom va ixtiyoriy STIR. Bor yozuv o'zgarmaydi - uning o'zi qaytadi (mavjud=true).

create or replace function public._t2_taminotchi_huquq_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns void language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.write'), false)
       or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write'), false)) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
end $$;

-- O'qish: faqat id, nom, STIR. Bank, manzil, rahbar va boshqa tomonlar (buyurtmachi, pudratchi) berilmaydi.
create or replace function public.t2_taminotchilar_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
begin
  perform public._t2_taminotchi_huquq_v1(p_kompaniya_id, p_actor_id);
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nom', x.nom, 'inn', x.inn) order by lower(x.nom), x.id)
      from (select k.id, k.nom, k.inn from public.t2_kontragent k
             where k.kompaniya_id = p_kompaniya_id and k.holat = 'faol' and k.mavqe = 'taminotchi' order by lower(k.nom), k.id limit 1000) x), '[]'::jsonb));
end $$;

create or replace function public.t2_taminotchi_qosh_v1(p_actor_id bigint, p_kompaniya_id bigint, p_nom text, p_inn text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_nom text := left(regexp_replace(btrim(coalesce(p_nom, '')), '\s+', ' ', 'g'), 300); v_inn text := nullif(btrim(coalesce(p_inn, '')), ''); v record; v_id bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_taminotchi_huquq_v1(p_kompaniya_id, p_actor_id);
  if length(v_nom) < 2 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK'); end if;
  if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'STIR_NOTOGRI'); end if;
  -- Bir nom ikki marta tushmasin: kompaniya bo'yicha navbat. Qayta yuborilgan so'rov shu tekshiruvda bor qatorni topadi.
  perform pg_advisory_xact_lock(hashtextextended('t2_taminotchi:' || p_kompaniya_id, 0));
  select k.id, k.nom, k.inn, k.mavqe into v from public.t2_kontragent k
   where k.kompaniya_id = p_kompaniya_id and k.holat = 'faol'
     and ((v_inn is not null and k.inn = v_inn) or (lower(btrim(k.nom)) = lower(v_nom) and k.mavqe = 'taminotchi' and (v_inn is null or k.inn is null)))
   order by (k.inn is not distinct from v_inn) desc, k.id limit 1;
  if found then return jsonb_build_object('ok', true, 'id', v.id, 'nom', v.nom, 'mavjud', true, 'taminotchi', v.mavqe is not distinct from 'taminotchi'); end if;
  insert into public.t2_kontragent(kompaniya_id, inn, nom, mavqe) values (p_kompaniya_id, v_inn, v_nom, 'taminotchi') on conflict do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', false, 'code', 'STIR_BAND'); end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'taminotchi_qoshildi', 'kontragent', v_id, format('operation_id=%s', p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'nom', v_nom, 'mavjud', false, 'taminotchi', true);
end $$;

revoke all on function public._t2_taminotchi_huquq_v1(bigint, bigint) from public, anon, authenticated, service_role;
revoke all on function public.t2_taminotchilar_v1(bigint, bigint), public.t2_taminotchi_qosh_v1(bigint, bigint, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_taminotchilar_v1(bigint, bigint), public.t2_taminotchi_qosh_v1(bigint, bigint, text, text, uuid) to service_role;
notify pgrst, 'reload schema';
