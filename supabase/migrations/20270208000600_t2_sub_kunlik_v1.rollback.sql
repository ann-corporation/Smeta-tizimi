-- ROLLBACK: 20270208000600_t2_sub_kunlik_v1
-- DIQQAT: t2_sub_akt_qator.kunlik ustuni o'chiriladi — undagi kunlik yozuvlar YO'QOLADI (akt qatori hajmi saqlanadi).
-- Kerak bo'lsa avval: select id, kunlik from public.t2_sub_akt_qator where kunlik is not null;  (eksport)
-- _t2_foto_manba_tekshir 20261215100000 dagi ta'rifiga qaytariladi ('sub_kunlik' yana umumiy «boshqa» shoxiga tushadi).

drop function if exists public.t2_sub_akt_kunlikdan_v1(bigint, bigint, bigint, bigint[]);
drop function if exists public.t2_sub_kunlik_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_kunlik_yoz_v1(bigint, bigint, bigint, date, numeric, text, jsonb, uuid, uuid);
alter table public.t2_sub_akt_qator drop constraint if exists t2_sub_akt_qator_kunlik_shakl;
alter table public.t2_sub_akt_qator drop column if exists kunlik;
drop function if exists public._t2_sub_kunlik_shakl_ok(jsonb);

create or replace function public._t2_foto_manba_tekshir(p_kompaniya_id bigint, p_obyekt_id bigint, p_turi text, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_qator bigint; v_nom text; v_rid bigint; v_rnom text;
begin
  if p_turi = 'umumiy' then
    return jsonb_build_object('ok', true);
  end if;
  if p_id is null then return jsonb_build_object('ok', false, 'code', 'MANBA_ID_KERAK'); end if;
  if p_turi = 'qator' then
    select q.id, coalesce(nullif(btrim(coalesce(q.kod,'') || ' ' || coalesce(q.nom,'')), ''), '#' || q.id) into v_qator, v_nom
      from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id
     where q.id = p_id and q.obyekt_id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
  elsif p_turi = 'fakt' then
    select aq.qator_id, '#' || aq.id into v_qator, v_nom
      from public.t2_akt_qator aq
     where aq.id = p_id and aq.obyekt_id = p_obyekt_id and aq.kompaniya_id = p_kompaniya_id;
    if found then
      select coalesce(nullif(btrim(coalesce(q.kod,'') || ' ' || coalesce(q.nom,'')), ''), v_nom) into v_nom from public.t2_qator q where q.id = v_qator;
    end if;
  elsif p_turi = 'aosr' then
    select coalesce(nullif(btrim(coalesce(a.raqam,'') || ' ' || coalesce(a.ish_nomi,'')), ''), '#' || a.id) into v_nom
      from public.t2_aosr a where a.id = p_id and a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id;
  elsif p_turi in ('predpisaniya', 'murojaat') then
    select m.sarlavha into v_nom from public.t2_tomon_murojaat m
     where m.id = p_id and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)
       and (m.obyekt_id is null or m.obyekt_id = p_obyekt_id);
  else
    -- boshqa tomon agentlari (texnadzor, usta, loyihachi, sinov...) o'z ob'ektiga ko'rsatgich: obyekt/kompaniya doirasi yetarli.
    return jsonb_build_object('ok', true, 'manba_nom', null);
  end if;
  if not found then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
  if v_qator is not null then
    with recursive yol as (
      select q.id, q.ota_id, q.tur, q.nom, 0 as d from public.t2_qator q where q.id = v_qator
      union all
      select p.id, p.ota_id, p.tur, p.nom, y.d + 1 from public.t2_qator p join yol y on p.id = y.ota_id where y.d < 30
    )
    select y.id, y.nom into v_rid, v_rnom from yol y where y.tur = 'rz' order by y.d desc limit 1;
  end if;
  return jsonb_build_object('ok', true, 'manba_nom', v_nom, 'razdel_id', v_rid, 'razdel_nom', v_rnom);
end $$;
revoke all on function public._t2_foto_manba_tekshir(bigint, bigint, text, bigint) from public, anon, authenticated;
comment on function public._t2_foto_manba_tekshir(bigint, bigint, text, bigint) is 'versiya: texnik - foto manbasi ko''rsatgichi (qator id bo''yicha tekshiruv va razdel nomi); smeta summasi/hajmi hisoblanmaydi, eski (faol bo''lmagan) qatorga ham foto bog''lanishi mumkin.';
