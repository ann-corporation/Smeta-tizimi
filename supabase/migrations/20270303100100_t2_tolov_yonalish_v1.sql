-- TO'LOV YO'NALISHI: subpudratchiga TO'LAGAN pulimiz buyurtmachidan KELGAN pul bo'lib hisoblanmaydi.
-- Sabab: t2_tolov da ikkala yo'nalish bir jadvalda, yo'nalishni shartnoma beradi (t2_shartnoma.asosiy: true - buyurtmachi bilan, false - biz to'laymiz).
--   Rahbar paneli, moliya tahlili, AI faktlari, grafik pul oqimi va hisobot ko'rinishlari kompaniya (obyekt) bo'yicha yig'ib, yo'nalishga qaramasdi:
--   buyurtmachi 100 bergan, biz subga 15 to'lagan bo'lsak «kelgan pul» 115 chiqib, buyurtmachi qarzi 15 ga kam ko'rinardi.
-- Yechim: shu yig'indilardan kreditor (asosiy = false) shartnoma to'lovi chiqariladi, hisobot ko'rinishlarida u chiqim bo'ladi. qarz_svod, tolov_zanjir va qarzdorlik ro'yxati allaqachon shu qoidada.
--   Subga to'lov bo'lmagan bazada hamma natija AYNAN avvalgidek.
--
-- FAQAT O'QISH yig'indilari: yozuvlar, yozish yo'li, provodka va bank importi TEGILMAYDI. Ta'rif amaldagisidan olinadi (matn yamog'i),
-- langar soni kutilganidan boshqa bo'lsa to'xtaydi, qayta qo'llash zararsiz. Hisob keshi versiyasi ta'rif xeshini o'z ichiga oladi.

do $p$
declare
  r record; d text; n text; v_opt text; v_soni int;
  belgi constant text := '/* tolov_yonalish_v1 */';
  shart constant text := ' and not exists (select 1 from public.t2_shartnoma yn where yn.id = %s.shartnoma_id and not yn.asosiy) ' || '/* tolov_yonalish_v1 */';
begin
  -- 1. O'qish funksiyalari: nom, langar (regexp), to'lov jadvalining taxallusi, langar soni
  for r in select x.*, p.oid from (values
      ('t2_rahbar_panel_v1', '(from public\.t2_tolov t\s+where t\.kompaniya_id = p_kompaniya_id and t\.holat <> ''bekor'')', 't', 4),
      ('t2_moliya_tahlil_v1', '(from public\.t2_tolov t\s+where t\.kompaniya_id = p_kompaniya_id and t\.holat <> ''bekor'')', 't', 1),
      ('t2_agent_fakt_v1', '(from t2_tolov where kompaniya_id = p_kompaniya_id and coalesce\(holat, ''faol''\) <> ''bekor'')', 't2_tolov', 2),
      ('_t2_grafik_json_v1', '(from public\.t2_tolov t\s+where t\.holat = ''faol'')', 't', 1)
    ) x(nom, langar, tx, soni) left join pg_proc p on p.proname = x.nom and p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    if r.oid is null then raise exception 'TOLOV_YONALISH: % topilmadi', r.nom; end if;
    d := pg_get_functiondef(r.oid);
    continue when position(belgi in d) > 0;
    v_soni := (select count(*) from regexp_matches(d, r.langar, 'g'));
    if v_soni <> r.soni then raise exception 'TOLOV_YONALISH: % langari % marta (kutilgan %)', r.nom, v_soni, r.soni; end if;
    execute regexp_replace(d, r.langar, '\1' || format(shart, r.tx), 'g');
  end loop;

  -- 2. Hisobot sahifasi ko'rinishlari (daromad/kirim, chiqim, kassa): subga to'lov kirim emas, CHIQIM; subdan qaytgan pul - kirim.
  --    Ko'rinishning o'zi o'zgarmaydi, faqat manba: summa ishorasi yo'nalishga qarab olinadi. Repo migratsiyalarida bu ko'rinishlar yo'q
  --    (asos sxemadan), shuning uchun toza bazada bo'lmasa o'tkaziladi.
  for r in select * from (values ('v_boss_init', 'FROM', 't2_tolov', '\mFROM t2_tolov\M(?!\.)'), ('v_boss_data', 'JOIN', 'tl', '\mJOIN t2_tolov tl\M')) x(nom, soz, tx, langar) loop
    continue when to_regclass('public.' || r.nom) is null;
    d := pg_get_viewdef(('public.' || r.nom)::regclass);
    continue when d ~ 't2_shartnoma yn';
    v_soni := (select count(*) from regexp_matches(d, r.langar, 'g'));
    if v_soni <> 1 then raise exception 'TOLOV_YONALISH: % langari % marta (kutilgan 1)', r.nom, v_soni; end if;
    n := regexp_replace(d, r.langar, r.soz || ' (select yt.kompaniya_id, yt.obyekt_id, yt.holat, '
      || 'case when yn.asosiy is not false then yt.summa when yt.tur = ''qaytarim'' then abs(yt.summa) else -yt.summa end as summa '
      || 'from public.t2_tolov yt left join public.t2_shartnoma yn on yn.id = yt.shartnoma_id) ' || r.tx);
    v_opt := (select ' with (' || array_to_string(c.reloptions, ', ') || ')' from pg_class c where c.oid = ('public.' || r.nom)::regclass and c.reloptions is not null);
    execute format('create or replace view public.%I%s as %s', r.nom, coalesce(v_opt, ''), n);
  end loop;
end $p$;

notify pgrst, 'reload schema';
