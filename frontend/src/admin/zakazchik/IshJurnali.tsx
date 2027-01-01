/**
 * IshJurnali.tsx — obyektdagi yagona «Jurnallar» joyi: umumiy ish jurnali, maxsus jurnallar va kirish nazorati.
 * Kun tizimdagi ma'lumotdan o'zi to'ladi (fakt, tabel, naryad, reyslar, ombor kirimi, АОСР, laboratoriya, remark, foto);
 * prorab faqat tizim bilmaydigan narsani qo'shadi: ob-havo, sharoit, to'xtab qolish va sababi, izoh. Telefon: 390 px, katta tugmalar.
 * Manbalar davr uchun bir marta o'qiladi; o'qib bo'lmagani «ma'lumot yo'q» deb ko'rinadi (0 emas). Qo'shimchalar serverda (brauzer — zaxira).
 * Hujjat tomonlari/mas'ullar obyekt reestridan (manba ko'rsatiladi, «O‘zgartirish» — Hujjat imzolari paneli).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { sbObyektManzilOl } from '../../api/t2-aosr';
import { shartnomaLiniyaOl } from '../../api/t2-shartnoma-liniya';
import { ishJurnaliManbalari } from '../../api/t2-ish-jurnali';
import { sbLabProtokollarOl } from '../../api/t2-ijro';
import { labVaraqlari } from '../../lib/laboratoriya/varaqlar';
import { HujjatTomonlariPanel, useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useFaqatOqish } from '../../umumiy/kontekst/FaqatOqish';
import { jurnalYigish, kunBoshmi, BOLIM_NOMI, davrYaroqlimi, type JurnalModeli, type ManbaToplam } from '../../lib/ish-jurnali/yigish';
import { PROSTOY_SABAB_NOMI, type ProstoySabab } from '../../lib/quruvchi/maydon';
import { bushQoshimcha, type KunQoshimcha } from '../../lib/ish-jurnali/qoshimcha';
import { JURNAL_TURLARI, TARIFLAR, type JurnalTuri } from '../../lib/jurnallar/turlar';
import { takliflar } from '../../lib/jurnallar/taklif';
import { oyChegarasi, oyKunlari, oySur } from '../../lib/jurnallar/oy';
import type { TitulKirish } from '../../lib/jurnallar/hujjat';
import { t } from '../../i18n/til';
import { Bolim } from './tomon-ui';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { OyTasmasi } from './jurnal/OyTasmasi';
import { MaxsusJurnal } from './jurnal/MaxsusJurnal';
import { KirishJurnali, useKirishNazorati } from './jurnal/KirishJurnali';
import { HujjatTugmalari } from './jurnal/HujjatTugmalari';
import { useKunSinx } from './jurnal/useKunSinx';

const kattaInp = `${inp} mt-1 block min-h-[44px] w-full text-base`;
const kattaTugma = `${tugmaAsosiy} min-h-[48px] w-full text-base`;
const chip = 'min-h-[40px] rounded-full border border-border px-3 text-sm aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-white';
const nomOl = (nomlar: object, rol: string): string => { const v = Object.entries(nomlar).find(([k]) => k === rol)?.[1]; return typeof v === 'string' ? v : ''; };
/** Tez tanlov: hujjatga yoziladigan ruscha qiymat + ekrandagi nom. */
const OB_HAVO: Array<[string, string]> = [['Ясно', 'Ochiq'], ['Облачно', 'Bulutli'], ['Дождь', 'Yomg‘ir'], ['Снег', 'Qor'], ['Сильный ветер', 'Shamol'], ['Туман', 'Tuman']];
const TOXTASH_SABAB: Array<[string, string]> = [['Ожидание материала', 'Material yo‘q'], ['Ожидание техники', 'Texnika'], ['Отсутствие фронта работ', 'Ish fronti yo‘q'], ['Погодные условия', 'Ob-havo'], ['Отсутствие электроэнергии', 'Tok yo‘q']];
const MASUL_ROL: Array<[string, string]> = [['zakazchik', 'Buyurtmachi'], ['pudratchi', 'Pudratchi'], ['texnadzor', 'Texnik nazorat'], ['loyihachi', 'Loyihachi']];
const RU_ROL: Record<string, string> = { zakazchik: 'Заказчик', pudratchi: 'Подрядчик', texnadzor: 'Технический надзор', loyihachi: 'Проектная организация' };
type Tab = 'umumiy' | JurnalTuri | 'kirish';

function Qator({ nom, children, yoq }: { nom: string; children?: React.ReactNode; yoq?: string }) {
  return (
    <li className="rounded border border-border p-2 text-sm" data-testid="jurnal-bolim">
      <div className="text-xs font-semibold text-text-dim">{t(nom)}</div>
      {yoq ? <div className="text-text-dim" data-testid="malumot-yoq">{t('ma’lumot yo‘q')} <span className="text-[11px]">({yoq})</span></div> : children}
    </li>
  );
}

/** `obyekt` berilsa (obyekt ichidan ochilganda) jurnal shu obyektda ochiladi va obyekt qayta so'ralmaydi. */
/** Ruscha rasmiy hujjatdagi «Источник» ustuni (ekranda t() bilan o'zbekcha). */
const MANBA_RU: Record<string, string> = {
  'imzochilar reestri (o‘zi tayinlagan)': 'реестр подписантов (назначено самим участником)',
  'imzochilar reestri (kiritilgan)': 'реестр подписантов (введено вручную)',
  'shartnoma yoki kompaniya profili': 'договор или профиль компании',
};

export function IshJurnali({ kompaniyaId, kompaniyaNom, obyekt }: { kompaniyaId: number; kompaniyaNom: string | null; obyekt?: number }) {
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [obyektId, setObyektId] = useState<number | null>(obyekt ?? null);
  const [globalId] = useGlobalObyektId();
  const bugun = bugunToshkent();
  const faqatOqish = useFaqatOqish();
  const yozadi = useRuxsat('fakt.write') && !faqatOqish;
  const [dan, setDan] = useState(`${bugun.slice(0, 7)}-01`);
  const [gacha, setGacha] = useState(bugun);
  const [kun, setKun] = useState(bugun);
  const [tab, setTab] = useState<Tab>('umumiy');
  const [razdelId, setRazdelId] = useState<number | null>(null);
  const [manba, setManba] = useState<ManbaToplam | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [labFayl, setLabFayl] = useState<ReadonlyMap<number, readonly number[]>>(new Map());
  const [manzil, setManzil] = useState<string | null>(null);
  const [shartnoma, setShartnoma] = useState<string | null>(null);
  const [raqam, setRaqam] = useState('');
  const [nomlar, saqlaNomlar, tafsilot] = useHujjatTomonlari(kompaniyaId, obyektId);
  const obyektNom = obyektlar.find((o) => o.id === obyektId)?.nom ?? null;
  const joriyKalit = useRef('');

  useEffect(() => { let b = false; void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => { if (!b && r.ok && Array.isArray(r.qatorlar)) setObyektlar(r.qatorlar.map((o) => ({ id: o.id, nom: o.nom }))); }); return () => { b = true; }; }, [kompaniyaId]);
  useEffect(() => { if (obyektId == null && globalId != null && obyektlar.some((o) => o.id === globalId)) setObyektId(globalId); }, [globalId, obyektlar, obyektId]);
  useEffect(() => { if (obyekt != null) setObyektId(obyekt); }, [obyekt]);
  useEffect(() => { setRazdelId(null); }, [kompaniyaId, obyektId]);
  useEffect(() => {
    if (obyektId == null) return; let b = false;
    void Promise.all([sbObyektManzilOl(obyektId).catch(() => null), shartnomaLiniyaOl(kompaniyaId).catch(() => null)]).then(([m, l]) => {
      if (b) return; setManzil(m);
      const lin = l && l.ok ? l.natija : null; const ob = lin?.obyektlar.find((o) => o.id === obyektId); const sh = lin?.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
      setShartnoma(sh ? `№ ${sh.raqam}${sh.nom ? `, ${sh.nom}` : ''}` : null);
    });
    return () => { b = true; };
  }, [kompaniyaId, obyektId]);

  const maxsusTab = tab !== 'umumiy' && tab !== 'kirish';
  useEffect(() => {
    setLabFayl(new Map());
    if (obyektId == null || !maxsusTab) return; let b = false;
    void Promise.resolve().then(() => sbLabProtokollarOl(kompaniyaId, obyektId)).then((r) => {
      if (!b && r.ok && Array.isArray(r.qatorlar)) setLabFayl(new Map(r.qatorlar.map((p) => [p.id, labVaraqlari(p)])));
    }).catch(() => {});
    return () => { b = true; };
  }, [kompaniyaId, obyektId, maxsusTab]);

  const yukla = useCallback(async () => {
    if (obyektId == null || obyektNom == null) return;
    const kalit = `${obyektId}:${dan}:${gacha}`; joriyKalit.current = kalit;
    setYuklanmoqda(true);
    const m = await ishJurnaliManbalari({ kompaniyaId, obyektId, obyektNom, dan, gacha });
    if (joriyKalit.current === kalit) { setManba(m); setYuklanmoqda(false); }
  }, [kompaniyaId, obyektId, obyektNom, dan, gacha]);
  useEffect(() => { setManba(null); void yukla(); }, [yukla]);

  const davrYaroqli = davrYaroqlimi(dan, gacha);
  const qatorIds = useMemo(() => (manba ? (manba.fakt.ok ? [...new Set(manba.fakt.qatorlar.map((f) => f.qatorId))] : []) : null), [manba]);
  const sinx = useKunSinx(kompaniyaId, obyektId, dan, gacha, davrYaroqli ? qatorIds : null);
  const { xarita } = sinx;
  const qatorlar = useMemo(() => sinx.malumot?.qatorlar ?? {}, [sinx.malumot]);
  const razdellar = useMemo(() => [...new Map(Object.values(qatorlar).filter((x) => x.razdelId != null).map((x) => [x.razdelId!, x.razdel ?? `#${x.razdelId}`])).entries()], [qatorlar]);
  const razdelNom = razdellar.find(([id]) => id === razdelId)?.[1] ?? null;
  const razdelda = useCallback((qatorId: number | null) => razdelId == null || (qatorId != null && qatorlar[qatorId]?.razdelId === razdelId), [razdelId, qatorlar]);
  const saralangan = useMemo(() => (manba && razdelId != null && manba.fakt.ok ? { ...manba, fakt: { ok: true as const, qatorlar: manba.fakt.qatorlar.filter((f) => razdelda(f.qatorId)) } } : manba), [manba, razdelId, razdelda]);
  const model: JurnalModeli | null = useMemo(() => (saralangan && davrYaroqli ? jurnalYigish(saralangan, dan, gacha) : null), [saralangan, dan, gacha, davrYaroqli]);
  const k = model?.kunlar.find((x) => x.sana === kun);
  const q = xarita[kun] ?? bushQoshimcha();
  // tahrir kunni qayta tasdiqlashni talab qiladi
  const ozgar = (n: Partial<KunQoshimcha>) => { if (obyektId != null) sinx.yoz(kun, { ...q, ...n, tasdiq: n.tasdiq ?? false }); };
  const tasdiqla = () => { if (obyektId == null) return; sinx.yoz(kun, { ...q, tasdiq: true }, true); toast(t('Kun tasdiqlandi'), 'ok'); };
  const yoq = (kalit: keyof ManbaToplam) => { const x = manba?.[kalit]; return x && !x.ok ? x.sabab : undefined; };
  const prostoySoat = k?.prostoylar?.reduce((s, x) => s + x.soat, 0) ?? 0;

  const labQ = manba?.lab.ok ? manba.lab.qatorlar : [];
  const faktQ = saralangan?.fakt.ok ? saralangan.fakt.qatorlar : [];
  const materialQ = manba?.material.ok ? manba.material.qatorlar : [];
  const yozuvlar = (sinx.malumot?.yozuvlar ?? []).filter((y) => razdelda(y.qator_id));
  const taklifRoyxati = tab === 'umumiy' || tab === 'kirish' || sinx.holat.server !== 'ishlaydi' ? []
    : takliflar(tab, { fakt: faktQ, lab: labQ, material: materialQ, yozuvlar: sinx.malumot?.yozuvlar ?? [] }).filter((x) => razdelda(x.boglam.qator_id ?? null));
  const kirish = useKirishNazorati(kompaniyaId, obyektId, tab === 'kirish');

  const oy = kun.slice(0, 7);
  const toldirilgan = new Set<string>(tab === 'umumiy' ? Object.entries(xarita).filter(([, v]) => v.tasdiq).map(([s]) => s)
    : tab === 'kirish' ? (kirish && 'yozuvlar' in kirish ? kirish.yozuvlar.map((y) => y.kirimSana.slice(0, 10)) : [])
      : yozuvlar.filter((y) => y.tur === tab).map((y) => y.sana));
  const faoliyat = new Set<string>(tab === 'umumiy' ? (model?.kunlar.filter((x) => !kunBoshmi(x)).map((x) => x.sana) ?? [])
    : tab === 'kirish' ? materialQ.map((x) => x.sana) : taklifRoyxati.map((x) => x.sana));
  const tasma = oyKunlari(oy, { bugun, dan, gacha, toldirilgan, faoliyat });
  const oyAlmashtir = (n: number) => {
    const c = oyChegarasi(oySur(oy, n));
    if (c.dan > bugun) return;
    const oxiri = c.gacha > bugun ? bugun : c.gacha;
    setDan(c.dan); setGacha(oxiri); setKun(oxiri);
  };
  const kunTanla = (sana: string) => {
    if (sana < dan || sana > gacha) { const c = oyChegarasi(sana.slice(0, 7)); setDan(c.dan); setGacha(c.gacha > bugun ? bugun : c.gacha); }
    setKun(sana);
  };

  const masullar = useMemo(() => MASUL_ROL.map(([rol, nom]) => {
    const e = tafsilot?.imzochilar.find((x) => x.rol === rol)?.effektiv;
    const qiymat = e ? [e.tashkilot, e.lavozim, e.fio].map((x) => (x ?? '').trim()).filter(Boolean).join(', ') : nomOl(nomlar, rol);
    const man = e ? (e.manba === 'ozi' ? 'imzochilar reestri (o‘zi tayinlagan)' : 'imzochilar reestri (kiritilgan)') : qiymat ? 'shartnoma yoki kompaniya profili' : '';
    return { rol, nom, qiymat, man };
  }), [tafsilot, nomlar]);

  const tomonlar = { zakazchik: nomlar.zakazchik, pudratchi: nomlar.pudratchi || kompaniyaNom || undefined, texnadzor: nomlar.texnadzor, loyihachi: nomlar.loyihachi };
  const titul: TitulKirish = { obyekt: obyektNom, manzil, shartnoma, raqam: raqam.trim() || null, razdel: razdelNom, tomonlar, masullar: masullar.map((x) => ({ rol: RU_ROL[x.rol] ?? x.rol, nom: x.qiymat || null })) };
  const umumiyYasa = async () => {
    const { jurnalYoz } = await import('../../lib/ish-jurnali/hujjat');
    return jurnalYoz({ model: model!, qoshimcha: xarita, obyekt: obyektNom, manzil, shartnoma, raqam: raqam.trim() || null, razdel: razdelNom, tomonlar,
      masullar: masullar.map((x) => ({ rol: RU_ROL[x.rol] ?? x.rol, nom: x.qiymat || null, manba: x.man ? MANBA_RU[x.man] ?? null : null })) });
  };
  const maxsusYasa = async () => {
    const { maxsusJurnalYoz } = await import('../../lib/jurnallar/hujjat');
    return maxsusJurnalYoz(tab as JurnalTuri, yozuvlar.filter((y) => y.sana >= dan && y.sana <= gacha), titul);
  };
  const tabNomi = (x: Tab) => (x === 'umumiy' ? t('Umumiy') : x === 'kirish' ? t('Kirish nazorati') : t(TARIFLAR[x].uz));

  return (
    <Bolim sarlavha={t('Jurnallar')}>
      <p className="mb-2 text-xs text-text-dim">{t('Kun tizimdagi ma’lumotdan o‘zi to‘ladi. Siz faqat tizim bilmaydigan narsani qo‘shasiz va kunni tasdiqlaysiz.')}</p>
      <div className="grid gap-2 md:grid-cols-4">
        {obyekt == null && <label className="text-xs text-text-dim md:col-span-2">{t('Obyekt')}
          <select className={kattaInp} value={obyektId ?? ''} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— obyektni tanlang —')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} /></select></label>}
        {razdellar.length > 0 && (
          <label className="text-xs text-text-dim">{t('Razdel')}
            <select className={kattaInp} value={razdelId ?? ''} onChange={(e) => setRazdelId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t('Hamma razdel')}</option>{razdellar.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
            </select></label>
        )}
        <label className="text-xs text-text-dim">{t('Kun')}
          <input type="date" className={kattaInp} value={kun} max={bugun} onChange={(e) => e.target.value && kunTanla(e.target.value)} /></label>
      </div>
      {obyektId == null && <p className="mt-2 text-sm text-text-dim">{t('Avval obyektni tanlang.')}</p>}
      {obyektId != null && (
        <>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={t('Jurnal turi')}>
            {(['umumiy', ...JURNAL_TURLARI, 'kirish'] as Tab[]).map((x) => (
              <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
                className={`min-h-[44px] shrink-0 rounded-full border px-4 text-sm ${tab === x ? 'border-accent bg-accent text-white' : 'border-border'}`}>{tabNomi(x)}</button>
            ))}
          </div>
          <OyTasmasi oy={oy} kunlar={tasma} tanlangan={kun} onKun={kunTanla} onOy={oyAlmashtir} keyingiYoq={oy >= bugun.slice(0, 7)} />
          {yuklanmoqda && <p className="mt-2 text-xs text-text-dim" role="status">{t('Yuklanmoqda…')}</p>}

          {tab === 'umumiy' && (<>
          <section className="mt-3 space-y-2" aria-label={t('Kun ma’lumoti')}>
            <div className="text-sm font-semibold">{t('Tizimdan to‘lgan')} · {kun.split('-').reverse().join('.')}{k == null && manba && !yuklanmoqda && <span className="ml-2 text-xs font-normal text-text-dim">{t('Bu kunda tizimda yozuv yo‘q')}</span>}</div>
            <ul className="grid gap-2 md:grid-cols-2">
              <Qator nom="Bajarilgan ishlar" yoq={yoq('fakt')}>{k?.ishlar.length ? <ul>{k.ishlar.map((i) => <li key={`${i.kod}${i.nom}`}>{i.tuzatish && <span className="fz-chip fz-chip--warn mr-1" data-testid="jurnal-tuzatish">{t('tuzatish')}</span>}{i.kod ? `${i.kod} ` : ''}{i.nom}: <b>{i.hajm}</b> {i.birlik ?? ''}{i.tuzatish && <span className="block text-xs text-text-mute">{i.tuzatish === 'smeta_minus' ? t('Smetaning minus qatori (normaga keltirish) — bajarilgan ish emas.') : t('Avval yozilgan hajm kamaytirilgan — bajarilgan ish emas.')}{i.sabab ? ` ${i.sabab}` : ''}</span>}</li>)}</ul> : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Odamlar (tabel)" yoq={yoq('odam')}>{k?.odamlar.length ? <span><b>{k.odamlar.length}</b> {t('kishi')}: {k.odamlar.join(', ')}</span> : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Brigadalar (naryad)" yoq={yoq('naryad')}>{k?.brigadalar.length ? k.brigadalar.map((b) => [b.usta, b.brigada].filter(Boolean).join(' / ')).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Texnika (reyslar)" yoq={yoq('texnika')}>{k?.texnika.length ? k.texnika.map((x) => [x.nom, x.raqam, x.haydovchi].filter(Boolean).join(', ')).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Kelgan materiallar" yoq={yoq('material')}>{k?.materiallar.length ? k.materiallar.map((x) => `${x.nomi} — ${x.hajm} ${x.birlik}`).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Yashirin ishlar dalolatnomalari" yoq={yoq('aosr')}>{k?.aosr.length ? k.aosr.map((x) => [x.raqam ? `№ ${x.raqam}` : null, x.nom].filter(Boolean).join(' ')).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Laboratoriya natijalari" yoq={yoq('lab')}>{k?.lab.length ? k.lab.map((x) => `${x.raqam}: ${x.natija}`).join('; ') : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Remark va predpisaniyalar" yoq={yoq('murojaat')}>{k?.berilgan.length || k?.yopilgan.length ? <span>{t('berilgan')}: <b>{k?.berilgan.length ?? 0}</b> · {t('yopilgan')}: <b>{k?.yopilgan.length ?? 0}</b></span> : <span className="text-text-dim">—</span>}</Qator>
              <Qator nom="Foto-dalil" yoq={yoq('foto')}>{k?.fotoSoni ? <b>{k.fotoSoni}</b> : <span className="text-text-dim">—</span>}</Qator>
              {manba?.prostoy && <Qator nom="To‘xtalishlar" yoq={yoq('prostoy')}>{k?.prostoylar?.length ? k.prostoylar.map((x) => `${t(PROSTOY_SABAB_NOMI[x.sabab as ProstoySabab] ?? x.sabab)}: ${x.soat} ${t('soat')}${x.ish ? ` (${x.ish})` : ''}`).join('; ') : <span className="text-text-dim">—</span>}</Qator>}
            </ul>
          </section>

          <section aria-label={t('Siz qo‘shasiz')}>
            <fieldset disabled={!yozadi} className="m-0 mt-3 min-w-0 space-y-2 border-0 p-0">
            <div className="text-sm font-semibold">{t('Siz qo‘shasiz')} <span className="text-xs font-normal text-text-dim" data-testid="sinx-holat">({sinx.holat.server === 'ishlaydi' ? t('serverda saqlanadi') : t('brauzerda saqlanadi')})</span></div>
            {sinx.holat.server === 'yoq' && <p className="text-xs text-text-dim" role="status">{t(sinx.holat.sabab)}</p>}
            {sinx.ogoh && <p className="text-xs text-danger" role="alert">{t(sinx.ogoh)}</p>}
            <div className="flex flex-wrap gap-1" role="group" aria-label={t('Ob-havo tanlovi')}>
              {OB_HAVO.map(([ru, uz]) => <button key={ru} type="button" className={chip} aria-pressed={q.obHavo === ru} onClick={() => ozgar({ obHavo: q.obHavo === ru ? '' : ru })}>{t(uz)}</button>)}
            </div>
            <div className="grid gap-2 md:grid-cols-4">
              <label className="text-xs text-text-dim">{t('Ob-havo')}<input className={kattaInp} value={q.obHavo} onChange={(e) => ozgar({ obHavo: e.target.value })} /></label>
              <label className="text-xs text-text-dim">{t('Harorat')}<input className={kattaInp} value={q.harorat} inputMode="text" onChange={(e) => ozgar({ harorat: e.target.value })} /></label>
              <label className="text-xs text-text-dim md:col-span-2">{t('Ish sharoiti')}<input className={kattaInp} value={q.sharoit} onChange={(e) => ozgar({ sharoit: e.target.value })} /></label>
            </div>
            {prostoySoat > 0 && !q.toxtash && q.toxtashSoat == null && <p className="text-xs text-text-dim" data-testid="prostoy-tizimdan">{t('Tizimdagi to‘xtalish ({soat} soat) hujjatga o‘zi tushadi. Boshqacha bo‘lsa, quyiga yozing.', { soat: prostoySoat })}</p>}
            <div className="flex flex-wrap gap-1" role="group" aria-label={t('To‘xtab qolish tanlovi')}>
              {TOXTASH_SABAB.map(([ru, uz]) => <button key={ru} type="button" className={chip} aria-pressed={q.toxtash === ru} onClick={() => ozgar({ toxtash: q.toxtash === ru ? '' : ru })}>{t(uz)}</button>)}
            </div>
            <div className="grid gap-2 md:grid-cols-4">
              <label className="text-xs text-text-dim">{t('To‘xtab qolish, soat')}
                <input className={kattaInp} inputMode="decimal" key={`${kun}:${q.toxtashSoat}`} defaultValue={q.toxtashSoat ?? ''}
                  onBlur={(e) => { const x = e.target.value.replace(',', '.').trim(); const n = x ? Number(x) : null; const v = n != null && Number.isFinite(n) && n >= 0 && n <= 24 ? n : null; if (v !== q.toxtashSoat) ozgar({ toxtashSoat: v }); }} /></label>
              <label className="text-xs text-text-dim md:col-span-3">{t('To‘xtab qolish sababi')}<input className={kattaInp} value={q.toxtash} onChange={(e) => ozgar({ toxtash: e.target.value })} /></label>
              <label className="text-xs text-text-dim md:col-span-4">{t('Izoh')}<textarea className={`${kattaInp} h-20`} value={q.izoh} onChange={(e) => ozgar({ izoh: e.target.value })} /></label>
            </div>
            {yozadi && <button type="button" className={kattaTugma} onClick={tasdiqla} disabled={q.tasdiq}>{q.tasdiq ? t('Kun tasdiqlangan') : kunBoshmi(k) ? t('Kunni tasdiqlash (tizimda yozuv yo‘q)') : t('Kunni tasdiqlash')}</button>}
            </fieldset>
          </section>
          </>)}

          {tab !== 'umumiy' && tab !== 'kirish' && (
            <MaxsusJurnal key={`${tab}:${obyektId}`} tur={tab} kompaniyaId={kompaniyaId} obyektId={obyektId} kun={kun} bugun={bugun}
              yozuvlar={yozuvlar.filter((y) => y.tur === tab)} takliflar={taklifRoyxati} qatorlar={qatorlar} fakt={faktQ} lab={labQ} material={materialQ} labFayl={labFayl}
              serverXato={sinx.holat.server === 'yoq' ? t(sinx.holat.sabab) : null} onOzgardi={sinx.qayta} />
          )}
          {tab === 'kirish' && obyektNom && <KirishJurnali holat={kirish} dan={dan} gacha={gacha} kompaniyaId={kompaniyaId} obyektId={obyektId} obyekt={obyektNom} titul={titul} />}

          <section className="mt-4 space-y-2 border-t border-border pt-3" aria-label={t('Hujjat')}>
            <div className="text-sm font-semibold">{t('Hujjat (Excel va PDF)')}</div>
            <div className="grid gap-2 md:grid-cols-4">
              <label className="text-xs text-text-dim">{t('Davr: dan')}<input type="date" className={kattaInp} value={dan} max={gacha} onChange={(e) => e.target.value && setDan(e.target.value)} /></label>
              <label className="text-xs text-text-dim">{t('Davr: gacha')}<input type="date" className={kattaInp} value={gacha} min={dan} onChange={(e) => e.target.value && setGacha(e.target.value)} /></label>
              <label className="text-xs text-text-dim">{t('Jurnal raqami')}<input className={kattaInp} value={raqam} onChange={(e) => setRaqam(e.target.value)} /></label>
            </div>
            {!davrYaroqli && <p className="text-xs text-danger" role="alert">{t('Davr noto‘g‘ri yoki 62 kundan uzun.')}</p>}
            <ul className="space-y-1 text-xs" aria-label={t('Mas’ul shaxslar')}>
              {masullar.map((x) => <li key={x.rol} data-testid={`masul-${x.rol}`}><b>{t(x.nom)}:</b> {x.qiymat || <span className="text-text-dim">{t('kiritilmagan')}</span>}{x.man && <span className="text-text-dim"> · {t(x.man)}</span>}</li>)}
            </ul>
            <fieldset disabled={faqatOqish} className="m-0 min-w-0 border-0 p-0"><HujjatTomonlariPanel qiymat={nomlar} onChange={saqlaNomlar} tafsilot={tafsilot} /></fieldset>
            {tab === 'umumiy' && model && <p className="text-xs text-text-dim" data-testid="jurnal-jami">{t('Jami')}: {model.jami.length ? model.jami.map((j) => `${j.hajm} ${j.birlik}`.trim()).join(' · ') : '—'} · {t('kun')}: {model.kunlar.length}</p>}
            {tab === 'umumiy' && model && model.yoq.length > 0 && <p className="text-xs text-text-dim">{t('Ma’lumot yo‘q bo‘limlar')}: {model.yoq.map((y) => t(BOLIM_NOMI[y.bolim])).join(', ')}</p>}
            {tab === 'umumiy' && <HujjatTugmalari kalit="ish_jurnali" yasa={umumiyYasa} kompaniyaId={kompaniyaId} obyektId={obyektId} disabled={!model || yuklanmoqda} sabab={`Общий журнал работ · ${obyektNom ?? ''} · ${dan} - ${gacha}`} />}
            {tab !== 'umumiy' && tab !== 'kirish' && <HujjatTugmalari kalit={TARIFLAR[tab].dvigatel} yasa={maxsusYasa} kompaniyaId={kompaniyaId} obyektId={obyektId} disabled={yuklanmoqda || sinx.holat.server !== 'ishlaydi'} sabab={`${TARIFLAR[tab].ru} · ${obyektNom ?? ''} · ${dan} - ${gacha}`} />}
            <button type="button" className={`${tugma} min-h-[44px]`} onClick={() => { void yukla(); sinx.qayta(); }}>{t('Yangilash')}</button>
          </section>
        </>
      )}
    </Bolim>
  );
}
