/**
 * HseKengaytma.tsx — «Mehnat muhofazasi» bo'limining kengaytmasi: Bugun · Naryad-dopusk · СИЗ · Guvohnomalar · Hodisalar.
 * Ma'lumot `hse_kengaytma_v1` dan (HrMehnat yuklaydi va beradi). Bilingan qiymat o'zi to'ladi va manbasi ko'rinadi (ish turi → xavf va choralar,
 * katalog → СИЗ kiyish muddati, kompaniya nomi → tashkilot); foydalanuvchi faqat o'zgartiradi.
 * Migratsiya (20270212014300) qo'llanmaguncha: bo'limlar ko'rinadi, saqlash tugmalari o'chirilgan va sababi yozilgan (FUNKSIYA_YOQ).
 * Brigadaga qo'shib bo'lmaydigan odam — belgilab bo'lmaydi va sababi yonida (instruktaj / guvohnoma muddati naryad oxirigacha yetmaydi va h.k.).
 */
import { Yozadi } from '../../umumiy/ui/FaqatKorish';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { Tanlov } from '../../umumiy/ui/Tanlov';
import { hseOk, hseXato } from '../../api/t2-hse';
import { hseHodisaFoto, hseXabarlarOl, type HseXabarlar } from '../../api/t2-hse-xabar';
import { fotoManzili } from '../../api/t2-darvoza';
import { hujjatYukla, hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { fotoSiq } from '../../lib/usta/foto-siq';
import { soat as soatOl, toshkentKuni } from '../../lib/darvoza/mantiq';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { ismQisqa, muddatTartib, natija, sizSoniXato, type Ichki, type NaryadAmalQoshimcha, type NaryadAmalTuri, type NaryadKartaProps, type Props, type Yuklash } from '../../lib/hse/ekran';
import { bekorYoz, choraYoz, guvohnomaYoz, hodisaYoz, naryadAmal, naryadYoz, sizYoz, xabardanHodisa } from '../../lib/hse/bir-marta';
import {
  GUVOHNOMA, GUVOHNOMA_MANBA, HODISA_TURI_NOMI, HODISA_VID_MANBA, ISH_TURI, ISH_TURI_MANBA,
  OGIRLIK_NOMI, SABABLAR, SABAB_MANBA, SIZ, SIZ_MANBA, type HodisaTuri, type Ogirlik,
} from '../../lib/hse/katalog';
import {
  NARYAD_MAX_KUN, brigadaTekshir, bugunKorinish, hodisaYopishYetishmaydi, muddatHolati, naryadKorinish, naryadMuddatXato, oxirgiGuvohnomalar,
  oxirgiSiz, sababMatni, sizKeyingi, tavsiyaChoralar, uzaytirishMax, type BrigadaSabab, type HseHodisa, type HseKengaytma, type HseNaryad, type HseShaxs, type NaryadChora,
} from '../../lib/hse/kengaytma';
import { kengHujjatYoz, type KengHujjatKirish, type KengHujjatTuri } from '../../lib/hse/kengaytma-hujjat';
import { HSE_TOKEN_KODI } from '../../lib/hse/hujjat';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';

export type HseBolim = 'bugun' | 'naryad' | 'siz' | 'guvohnoma' | 'hodisa';
export const HSE_BOLIMLAR: ReadonlyArray<[HseBolim, string]> = [
  ['bugun', 'Bugun'], ['naryad', 'Naryad-dopusk'], ['siz', 'СИЗ (himoya vositalari)'], ['guvohnoma', 'Guvohnoma va tibbiy ko‘rik'], ['hodisa', 'Hodisalar'],
];

const sanaK = (iso: string | null | undefined) => (iso ? iso.split('-').reverse().join('.') : '—');
const HOLAT_RANG: Record<string, string> = { otgan: 'text-danger', yaqin: 'text-warn', amalda: 'text-text-mute', muddatsiz: 'text-text-mute' };
const MUDDAT_NOMI: Record<string, string> = { otgan: 'Muddati o‘tgan', yaqin: '30 kun ichida tugaydi', amalda: 'Amalda', muddatsiz: 'Muddatsiz' };
const NARYAD_NOMI: Record<string, string> = { amalda: 'Amalda', boshlanmagan: 'Hali boshlanmagan', muddati_otgan: 'Muddati o‘tgan — yoping yoki uzaytiring', yopilgan: 'Yopilgan', bekor: 'Bekor qilingan' };

export function HseKengaytma(p: Props) {
  const { data, qollanmagan, xato } = p;
  const yopiq = qollanmagan ? t('Mehnat muhofazasi kengaytmasi bazada hali yoqilmagan (migratsiya qo‘llanmagan): ko‘rish va saqlash hozircha o‘chirilgan.') : null;
  const yuklash = async (tur: KengHujjatTuri, k: Omit<KengHujjatKirish, 'tashkilot' | 'obyekt' | 'bugun' | 'odamlar'>, sabab: string) => {
    if (!data) return;
    const x = kengHujjatYoz(tur, { tashkilot: p.kompaniyaNom || null, obyekt: p.obyektNomi || null, bugun: data.bugun, odamlar: data.odamlar, ...k });
    const r = await hujjatTokenBilan({ kompaniyaId: p.kid, bytes: x.bytes, hujjat: HSE_TOKEN_KODI, obyekt: p.obyektId, sabab: `Охрана труда · ${sabab}` }, () => downloadBlob(x.bytes, x.faylNomi));
    if (!r.ok) { toast(r.xabar, 'danger'); return; }
    if (r.xabar) toast(r.xabar, 'ok');
  };
  return (
    <section className="flex flex-col gap-3" data-testid={`hse-${p.bolim}`} aria-label={t(HSE_BOLIMLAR.find((b) => b[0] === p.bolim)![1])}>
      {yopiq && <div role="status" className="rounded-md border border-warn bg-warn-soft p-3 text-[13px]" data-testid="keng-qollanmagan">{yopiq}</div>}
      {!yopiq && xato && <div role="alert" className="rounded-md border border-danger bg-danger-soft p-3 text-[13px] text-danger">{t(hseXato({ error: xato }))}</div>}
      {data && p.bolim === 'bugun' && <Bugun {...p} data={data} />}
      {data && p.bolim === 'naryad' && <Naryadlar {...p} data={data} yuklash={yuklash} />}
      {data && p.bolim === 'siz' && <Sizlar {...p} data={data} yuklash={yuklash} />}
      {data && p.bolim === 'guvohnoma' && <Guvohnomalar {...p} data={data} yuklash={yuklash} />}
      {data && p.bolim === 'hodisa' && <Hodisalar {...p} data={data} yuklash={yuklash} />}
    </section>
  );
}


function Karta({ sarlavha, soni, children, testid }: { sarlavha: string; soni?: number; children: React.ReactNode; testid: string }) {
  return (
    <div className="rounded-md border border-line p-3" data-testid={testid}>
      <h3 className="mb-2 text-[14px] font-semibold">{t(sarlavha)}{soni != null ? ` · ${soni}` : ''}</h3>
      {children}
    </div>
  );
}

/* ───────────── Bugun ───────────── */
function Bugun({ data, obyektId, kid, qayta, qollanmagan }: Ichki) {
  const b = useMemo(() => bugunKorinish(data, obyektId, t), [data, obyektId]);
  const [ch, setCh] = useState({ matn: '', masul: '', muddat: '' });
  const choraSabab = qollanmagan ? t('Baza yoqilmagan.') : obyektId == null ? t('Avval obyektni tanlang.') : ch.matn.trim().length < 3 ? t('Chora matnini yozing.')
    : ch.masul.trim().length < 2 ? t('Mas’ul shaxsni yozing.') : !ch.muddat ? t('Muddatni kiriting.') : null;
  const choraQosh = async () => {
    if (choraSabab || obyektId == null) return;
    const r = await choraYoz(kid, null, { manba: 'tekshiruv', obyekt_id: obyektId, matn: ch.matn.trim(), masul: ch.masul.trim(), muddat: ch.muddat });
    if (await natija(r, 'Chora qo‘shildi', qayta)) setCh({ matn: '', masul: '', muddat: '' });
  };
  const choraHolat = async (id: number, holat: 'bajarildi' | 'bekor') => {
    const izoh = holat === 'bekor' ? (await matnSora({ matn: t('Bekor qilish sababi'), tasdiqMatni: t('Bekor qilish'), xavfli: true, majburiy: true, minUzunlik: 3 }) ?? '').trim() : null;
    if (holat === 'bekor' && (!izoh || izoh.length < 3)) return;
    await natija(await choraYoz(kid, id, { holat, izoh }), holat === 'bajarildi' ? 'Chora bajarildi deb belgilandi' : 'Chora bekor qilindi', qayta);
  };
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Karta sarlavha="Bugun ochiq naryad-dopusklar" soni={b.naryadlar.length} testid="bugun-naryad">
        {b.naryadlar.length ? <ul className="flex flex-col gap-1 text-[13px]">{b.naryadlar.map((n) => (
          <li key={n.id}>{n.raqam} · {t(ISH_TURI(n.ishTuri)?.uz ?? 'Boshqa xavfli ish')} · {n.ishJoyi} · {t('gacha')} {sanaK(n.gacha)} · {t('brigada')}: {n.azolar.filter((a) => a.faol).length}</li>))}</ul>
          : <p className="text-[13px] text-text-mute">{t('Bugun amaldagi naryad yo‘q.')}</p>}
        {b.muddatiOtganNaryad.length > 0 && <p className="mt-2 text-[13px] text-danger" data-testid="naryad-otgan">
          {t('Muddati o‘tgan, yopilmagan naryadlar')}: {b.muddatiOtganNaryad.map((n) => n.raqam).join(', ')}</p>}
      </Karta>
      <Karta sarlavha="Bugun ishda, lekin ruxsati to‘liq emas" soni={b.muammoli.length} testid="bugun-odam">
        {!b.tabelBor && <p className="text-[13px] text-warn" data-testid="tabel-yoq">{t('Bugungi tabel hali belgilanmagan — kim ishga kelgani noma’lum. «Tabel» bo‘limida belgilang.')}</p>}
        {b.tabelBor && <p className="text-[12px] text-text-mute">{t('Bugun ishga kelgan (tabel «K»)')}: {b.keldiSoni} ← {t('HR tabeli')}</p>}
        {b.muammoli.length > 0 && <ul className="mt-1 flex flex-col gap-1 text-[13px]">{b.muammoli.map((m) => (
          <li key={m.kadrId}><span className="font-medium">{m.ism}</span>: <span className="text-danger">{m.sabablar.join('; ')}</span></li>))}</ul>}
        {b.tabelBor && !b.muammoli.length && <p className="text-[13px] text-text-mute">{t('Kelganlarning hammasida instruktaj, tibbiy ko‘rik va bilim tekshiruvi joyida.')}</p>}
      </Karta>
      <Karta sarlavha="СИЗ almashtirish muddati o‘tgan" soni={b.sizOtgan.length} testid="bugun-siz">
        {b.sizOtgan.length ? <ul className="flex flex-col gap-1 text-[13px]">{b.sizOtgan.slice(0, 50).map((s) => (
          <li key={s.id}>{s.ism} · {s.nom} · {t('almashtirish')} {sanaK(s.keyingi)}</li>))}</ul>
          : <p className="text-[13px] text-text-mute">{t('Muddati o‘tgan СИЗ yo‘q.')}</p>}
      </Karta>
      <Karta sarlavha="Guvohnoma va tibbiy ko‘rik muddati (30 kun ichida yoki o‘tgan)" soni={b.guvohnomaYaqin.length} testid="bugun-guvohnoma">
        {b.guvohnomaYaqin.length ? <ul className="flex flex-col gap-1 text-[13px]">{b.guvohnomaYaqin.slice(0, 50).map((g) => (
          <li key={g.id} className={HOLAT_RANG[muddatHolati(g.amalGacha, data.bugun)]}>{g.ism} · {t(GUVOHNOMA(g.tur)?.uz ?? g.tur)} · {sanaK(g.amalGacha)}</li>))}</ul>
          : <p className="text-[13px] text-text-mute">{t('Yaqin 30 kunda tugaydigan hujjat yo‘q.')}</p>}
      </Karta>
      <Karta sarlavha="Ochiq choralar" soni={b.ochiqChoralar.length} testid="bugun-chora">
        {b.ochiqChoralar.length ? <ul className="flex flex-col gap-1 text-[13px]">{b.ochiqChoralar.slice(0, 80).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2">
            <span className={c.muddat < data.bugun ? 'text-danger' : ''}>{c.matn} · {c.masul} · {sanaK(c.muddat)}{c.muddat < data.bugun ? ` · ${t('kechikkan')}` : ''}</span>
            <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--ghost" disabled={qollanmagan} onClick={() => void choraHolat(c.id, 'bajarildi')}>{t('Bajarildi')}</button></Yozadi>
            <Yozadi kod="document.write"><button data-sorovli="" type="button" className="fz-btn fz-btn--ghost" disabled={qollanmagan} onClick={() => void choraHolat(c.id, 'bekor')}>{t('Bekor qilish')}</button></Yozadi>
          </li>))}</ul> : <p className="text-[13px] text-text-mute">{t('Ochiq chora yo‘q.')}</p>}
        <p className="mt-1 text-[11px] text-text-mute">{t('Choralar umumiy «Kamchiliklar» ro‘yxatida ham ko‘rinadi.')}</p>
        <div className="mt-2 grid gap-2 md:grid-cols-3" data-testid="chora-forma">
          <label className="text-xs text-text-dim md:col-span-3">{t('Tekshiruvda aniqlangan chora')}<input className="input mt-1 block h-10 w-full" value={ch.matn} onChange={(e) => setCh({ ...ch, matn: e.target.value })} /></label>
          <label className="text-xs text-text-dim">{t('Mas’ul (F.I.Sh.)')}<input className="input mt-1 block h-10 w-full" value={ch.masul} onChange={(e) => setCh({ ...ch, masul: e.target.value })} /></label>
          <label className="text-xs text-text-dim">{t('Muddat')}<input type="date" className="input mt-1 block h-10 w-full" value={ch.muddat} onChange={(e) => setCh({ ...ch, muddat: e.target.value })} /></label>
          <div className="flex items-end"><Yozadi kod="document.write"><button type="button" className="fz-btn min-h-[44px]" disabled={!!choraSabab} onClick={() => void choraQosh()}>{t('Chora qo‘shish')}</button></Yozadi></div>
          {choraSabab && <span className="text-[12px] text-text-mute md:col-span-3">{choraSabab}</span>}
        </div>
      </Karta>
    </div>
  );
}

/* ───────────── Naryad-dopusk ───────────── */
type NaryadForma = { ishTuri: string; ishNomi: string; ishJoyi: string; xavf: string; xavfManba: boolean; dan: string; gacha: string; beruvchi: string; rahbar: string; ishlabChiqaruvchi: string; raqam: string; choralar: NaryadChora[]; yangiChora: string };
const BOSH_NARYAD = (bugun: string): NaryadForma => ({ ishTuri: '', ishNomi: '', ishJoyi: '', xavf: '', xavfManba: false, dan: bugun, gacha: bugun, beruvchi: '', rahbar: '', ishlabChiqaruvchi: '', raqam: '', choralar: [], yangiChora: '' });

/** Shu obyektdagi eng so'nggi naryadning mas'ullari: har safar uchta F.I.Sh. qayta terilmaydi (manbasi ko'rinadi, o'zgartirsa bo'ladi). */
export function oxirgiMasullar(d: HseKengaytma, obyektId: number | null): Pick<HseNaryad, 'beruvchi' | 'rahbar' | 'ishlabChiqaruvchi' | 'raqam'> | null {
  return obyektId == null ? null : d.naryadlar.filter((n) => n.obyektId === obyektId && n.holat !== 'bekor').sort((a, b) => b.id - a.id)[0] ?? null;
}

function Naryadlar({ data, obyektId, kid, qayta, qollanmagan, yuklash, obyektNomi, havola }: Ichki & { yuklash: Yuklash }) {
  const [f, setF] = useState<NaryadForma>(() => BOSH_NARYAD(data.bugun));
  const oxirgi = oxirgiMasullar(data, obyektId);
  const [brigada, setBrigada] = useState<ReadonlySet<number>>(new Set());
  const [rad, setRad] = useState<Map<number, BrigadaSabab[]>>(new Map());
  const [ochiq, setOchiq] = useState(!!havola?.yangi);
  const oxirgiKalit = oxirgi ? `${oxirgi.beruvchi}|${oxirgi.rahbar}|${oxirgi.ishlabChiqaruvchi}` : '';
  useEffect(() => { if (ochiq && oxirgi) setF((o) => (ismQisqa(o.beruvchi) && ismQisqa(o.rahbar) && ismQisqa(o.ishlabChiqaruvchi) ? { ...o, beruvchi: oxirgi.beruvchi, rahbar: oxirgi.rahbar, ishlabChiqaruvchi: oxirgi.ishlabChiqaruvchi } : o)); }, [ochiq, oxirgiKalit]); // eslint-disable-line react-hooks/exhaustive-deps
  const odamlar = obyektId == null ? [] : data.odamlar.filter((o) => o.obyektlar.includes(obyektId));
  const tekshir = (kadrId: number) => (obyektId == null || !f.ishTuri ? [] : rad.get(kadrId) ?? brigadaTekshir(data, obyektId, kadrId, f.ishTuri, f.gacha || f.dan));
  const naryadlar = data.naryadlar.filter((n) => obyektId == null || n.obyektId === obyektId);
  const turTanla = (kod: string) => {
    const x = ISH_TURI(kod);
    setRad(new Map());
    setF((o) => ({ ...o, ishTuri: kod, xavf: o.xavf && !o.xavfManba ? o.xavf : x?.xavf ?? '', xavfManba: !(o.xavf && !o.xavfManba) && !!x?.xavf,
      choralar: [...tavsiyaChoralar(kod), ...o.choralar.filter((c) => !c.kod)] }));
  };
  const muddatXato = f.dan && f.gacha ? naryadMuddatXato(f.dan, f.gacha, data.bugun) : 'MUDDAT_NOTOGRI';
  const sabab = (): string | null => {
    if (qollanmagan) return t('Baza yoqilmagan.');
    if (obyektId == null) return t('Avval obyektni tanlang.');
    if (!ISH_TURI(f.ishTuri)) return t('Ish turini tanlang.');
    if (f.ishNomi.trim().length < 3) return t('Ish nomini yozing.');
    if (f.ishJoyi.trim().length < 2) return t('Ish joyini yozing.');
    if (muddatXato) return t(hseXato({ code: muddatXato }));
    if (ismQisqa(f.beruvchi, f.rahbar, f.ishlabChiqaruvchi)) return t('Naryadni beruvchi, mas’ul rahbar va ish ishlab chiqaruvchining ismini yozing.');
    if (!f.choralar.length) return t('Xavfsizlik choralari ro‘yxati to‘liq emas.');
    if (!brigada.size) return t('Brigadaga kamida bitta xodim tanlang.');
    return null;
  };
  const saqla = async () => {
    if (sabab() || obyektId == null) return;
    const r = await naryadYoz(kid, { obyektId, ishTuri: f.ishTuri, ishNomi: f.ishNomi.trim(), ishJoyi: f.ishJoyi.trim(), xavf: f.xavf.trim() || null,
      dan: f.dan, gacha: f.gacha, beruvchi: f.beruvchi.trim(), rahbar: f.rahbar.trim(), ishlabChiqaruvchi: f.ishlabChiqaruvchi.trim(), choralar: f.choralar, kadrIds: [...brigada], raqam: f.raqam.trim() || null });
    if (r.code === 'BRIGADA_TEKSHIRUV' && Array.isArray(r.rad)) {
      setRad(new Map(r.rad.map((x) => [Number(x.kadr_id), x.sabablar])));
      setBrigada((s) => new Set([...s].filter((id) => !r.rad!.some((x) => Number(x.kadr_id) === id))));
    }
    if (await natija(r, 'Naryad-dopusk ochildi', qayta)) { setF(BOSH_NARYAD(data.bugun)); setBrigada(new Set()); setOchiq(false); }
  };
  const maydon = (k: keyof NaryadForma, nom: string, tur = 'text') => (
    <label className="text-xs text-text-dim">{t(nom)}
      <input type={tur} className="input mt-1 block h-10 w-full" value={String(f[k])} onChange={(e) => setF((o) => ({ ...o, [k]: e.target.value, ...(k === 'xavf' ? { xavfManba: false } : {}) }))} /></label>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" aria-expanded={ochiq} onClick={() => setOchiq((x) => !x)}>{t('Yangi naryad-dopusk')}</button></Yozadi>
        {obyektId == null && <span className="self-center text-[12px] text-text-mute">{t('Obyekt tanlansa — faqat shu obyekt naryadlari ko‘rinadi.')}</span>}
      </div>
      {ochiq && <Karta sarlavha="Yangi naryad-dopusk" testid="naryad-forma">
        <div className="grid gap-2 md:grid-cols-3">
          <div className="text-xs text-text-dim">{t('Ish turi')}
            <Tanlov manba={ISH_TURI_MANBA} qiymat={f.ishTuri} onTanla={(k) => turTanla(k)} xotira="hse-ish-turi" yorliq={t('Ish turi')} className="mt-1" /></div>
          {maydon('ishNomi', 'Ish nomi')}{maydon('ishJoyi', 'Ish joyi')}
          <label className="text-xs text-text-dim md:col-span-3">{t('Xavfli omillar')}
            <input className="input mt-1 block h-10 w-full" value={f.xavf} onChange={(e) => setF((o) => ({ ...o, xavf: e.target.value, xavfManba: false }))} />
            {f.xavfManba && <span className="block text-[11px] text-text-mute" data-testid="manba-xavf">← {t('ish turi bo‘yicha tavsiya (o‘zgartirish mumkin)')}</span>}</label>
          {maydon('dan', 'Amal qilish: dan', 'date')}{maydon('gacha', 'Amal qilish: gacha', 'date')}{maydon('raqam', 'Raqam (bo‘sh — tizim beradi)')}
          <p className="text-[11px] text-text-mute md:col-span-3">{t('Naryad ko‘pi bilan {n} kalendar kunga beriladi va bir marta uzaytiriladi.', { n: NARYAD_MAX_KUN })} {obyektNomi && `${t('Obyekt')}: ${obyektNomi} ← ${t('tanlangan obyekt')}`}</p>
          {maydon('beruvchi', 'Naryadni bergan (F.I.Sh.)')}{maydon('rahbar', 'Mas’ul rahbar (F.I.Sh.)')}{maydon('ishlabChiqaruvchi', 'Ish ishlab chiqaruvchi (F.I.Sh.)')}
          {oxirgi && f.beruvchi === oxirgi.beruvchi && f.rahbar === oxirgi.rahbar && f.ishlabChiqaruvchi === oxirgi.ishlabChiqaruvchi && <p className="m-0 text-[11px] text-text-mute md:col-span-3" data-testid="manba-masul">← {t('shu obyektdagi oxirgi naryaddan ({n}), o‘zgartirish mumkin', { n: oxirgi.raqam })}</p>}
        </div>
        <fieldset className="mt-3"><legend className="text-[13px] font-medium">{t('Xavfsizlik choralari')}</legend>
          {f.ishTuri && <p className="text-[11px] text-text-mute">← {t('ish turi bo‘yicha tavsiya ro‘yxati; bajarilganini belgilang, keraksizini olib tashlang')}</p>}
          <ul className="mt-1 flex flex-col gap-1">{f.choralar.map((c, i) => (
            <li key={`${c.kod ?? 'q'}-${i}`} className="flex items-start gap-2 text-[13px]">
              <label className="flex min-h-[36px] flex-1 items-start gap-2"><input type="checkbox" className="mt-1" checked={c.bajarildi} onChange={(e) => setF((o) => ({ ...o, choralar: o.choralar.map((x, j) => (j === i ? { ...x, bajarildi: e.target.checked } : x)) }))} />{c.matn}</label>
              <button type="button" className="fz-btn fz-btn--ghost" aria-label={t('Olib tashlash')} onClick={() => setF((o) => ({ ...o, choralar: o.choralar.filter((_, j) => j !== i) }))}>×</button>
            </li>))}</ul>
          <div className="mt-1 flex gap-2"><input className="input h-10 flex-1" aria-label={t('Qo‘shimcha chora')} placeholder={t('Qo‘shimcha chora')} value={f.yangiChora} onChange={(e) => setF((o) => ({ ...o, yangiChora: e.target.value }))} />
            <button type="button" className="fz-btn" disabled={f.yangiChora.trim().length < 2} onClick={() => setF((o) => ({ ...o, choralar: [...o.choralar, { kod: null, matn: o.yangiChora.trim(), bajarildi: false }], yangiChora: '' }))}>{t('Qo‘shish')}</button></div>
        </fieldset>
        <fieldset className="mt-3"><legend className="text-[13px] font-medium">{t('Brigada')} ({brigada.size})</legend>
          {!f.ishTuri && <p className="text-[12px] text-text-mute">{t('Avval ish turini tanlang: kerakli guvohnomalar shunga qarab tekshiriladi.')}</p>}
          {f.ishTuri && !odamlar.length && <p className="text-[12px] text-text-mute">{t('Bu obyektga biriktirilgan xodim topilmadi.')}</p>}
          <ul className="flex flex-col gap-1">{f.ishTuri && odamlar.map((o) => {
            const s = tekshir(o.kadrId);
            return (
              <li key={o.kadrId} className="rounded-md border border-line p-2" data-testid="brigada-qator" data-mumkin={s.length ? 'yoq' : 'ha'}>
                <label className="flex min-h-[40px] items-start gap-2 text-[13px]">
                  <input type="checkbox" className="mt-1" disabled={s.length > 0} checked={brigada.has(o.kadrId)}
                    onChange={(e) => setBrigada((x) => { const n = new Set(x); if (e.target.checked) n.add(o.kadrId); else n.delete(o.kadrId); return n; })} />
                  <span className="flex flex-col"><span className="font-medium">{o.ism}</span>
                    {s.length > 0 && <span className="text-danger" data-testid="brigada-sabab">{t('Qo‘shib bo‘lmaydi')}: {s.map((x) => sababMatni(x, t)).join('; ')}</span>}</span>
                </label>
              </li>);
          })}</ul>
        </fieldset>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={!!sabab()} onClick={() => void saqla()}>{t('Naryadni ochish')}</button></Yozadi>
          {sabab() && <span className="text-[12px] text-text-mute" data-testid="naryad-sabab">{sabab()}</span>}
        </div>
      </Karta>}
      {naryadlar.length ? naryadlar.map((n) => <NaryadKarta key={n.id} n={n} data={data} kid={kid} qayta={qayta} qollanmagan={qollanmagan} yuklash={yuklash} />)
        : <p className="text-[13px] text-text-mute">{t('Naryad-dopusk hali yo‘q.')}</p>}
    </div>
  );
}

function NaryadKarta({ n, data, kid, qayta, qollanmagan, yuklash }: NaryadKartaProps) {
  const [uz, setUz] = useState({ gacha: '', sabab: '' });
  const [qosh, setQosh] = useState('');
  const k = naryadKorinish(n, data.bugun);
  const ochiq = n.holat === 'ochiq';
  const ism = (id: number) => data.odamlar.find((o) => o.kadrId === id)?.ism ?? `#${id}`;
  const faol = n.azolar.filter((a) => a.faol);
  const yangilar = data.odamlar.filter((o) => o.obyektlar.includes(n.obyektId) && !faol.some((a) => a.kadrId === o.kadrId));
  const qoshSabab = qosh ? brigadaTekshir(data, n.obyektId, Number(qosh), n.ishTuri, n.gacha) : [];
  const amal = async (a: NaryadAmalTuri, q: NaryadAmalQoshimcha, ok: string) => natija(await naryadAmal(n.versiya)(kid, n.id, a, q), ok, qayta);
  /* «Bekor» bosilsa naryad yopilmaydi: null — odam fikridan qaytdi (avval oynani yopish ham naryadni yopib yuborardi). */
  const yop = async () => { const s = await matnSora({ matn: t('Yopish izohi (ixtiyoriy):'), tasdiqMatni: t('Ish tugadi — yopish') }); if (s != null) await amal('yop', { izoh: s.trim() || null }, 'Naryad yopildi'); };
  const bekorQil = async () => { const s = (await matnSora({ matn: t('Bekor qilish sababi'), tasdiqMatni: t('Bekor qilish'), xavfli: true, majburiy: true, minUzunlik: 3 }) ?? '').trim(); if (s.length >= 3) await amal('bekor', { izoh: s }, 'Naryad bekor qilindi'); };
  const max = uzaytirishMax(n.gacha);
  return (
    <div className="rounded-md border border-line p-3 text-[13px]" data-testid="naryad-karta" data-holat={k}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{n.raqam} · {t(ISH_TURI(n.ishTuri)?.uz ?? 'Boshqa xavfli ish')}</span>
        <span className={k === 'muddati_otgan' ? 'text-danger' : 'text-text-mute'}>{t(NARYAD_NOMI[k])}</span>
      </div>
      <div className="text-text-mute">{n.ishNomi} · {n.ishJoyi} · {sanaK(n.dan)} — {sanaK(n.gacha)}{n.uzaytirish.length ? ` (${t('uzaytirilgan')})` : ''}</div>
      <div className="text-text-mute">{t('Bergan')}: {n.beruvchi} · {t('Rahbar')}: {n.rahbar} · {t('Ishlab chiqaruvchi')}: {n.ishlabChiqaruvchi}</div>
      <div className="mt-1">{t('Brigada')}: {faol.map((a) => (
        <span key={a.kadrId} className="mr-2 inline-flex items-center gap-1">{ism(a.kadrId)}
          {ochiq && faol.length > 1 && <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--ghost" disabled={qollanmagan} aria-label={t('Brigadadan chiqarish')}
            onClick={() => void amal('azo_chiqar', { kadrIds: [a.kadrId] }, 'Brigada yangilandi')}>×</button></Yozadi>}</span>))}</div>
      <ul className="mt-1 flex flex-col gap-0.5">{n.choralar.map((c, i) => (
        <li key={i}><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={c.bajarildi} disabled={!ochiq || qollanmagan}
          onChange={(e) => void amal('chora', { bajarildi: n.choralar.map((x, j) => (j === i ? e.target.checked : x.bajarildi)) }, 'Choralar yangilandi')} />{c.matn}</label></li>))}</ul>
      {ochiq && <div className="mt-2 flex flex-col gap-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-text-dim">{t('Brigadaga qo‘shish')}
            <select className="input mt-1 block h-10" value={qosh} onChange={(e) => setQosh(e.target.value)}>
              <option value="">{t('Xodimni tanlang')}</option>{yangilar.map((o) => <option key={o.kadrId} value={o.kadrId}>{o.ism}</option>)}</select></label>
          <Yozadi kod="document.write"><button type="button" className="fz-btn" disabled={qollanmagan || !qosh || qoshSabab.length > 0} onClick={() => void amal('azo_qosh', { kadrIds: [Number(qosh)] }, 'Brigada yangilandi').then((x) => { if (x) setQosh(''); })}>{t('Qo‘shish')}</button></Yozadi>
          {qoshSabab.length > 0 && <span className="text-[12px] text-danger">{qoshSabab.map((x) => sababMatni(x, t)).join('; ')}</span>}
        </div>
        {!n.uzaytirish.length && <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-text-dim">{t('Uzaytirish: yangi tugash sanasi')}<input type="date" className="input mt-1 block h-10" min={n.gacha} max={max ?? undefined} value={uz.gacha} onChange={(e) => setUz({ ...uz, gacha: e.target.value })} /></label>
          <label className="text-xs text-text-dim">{t('Sabab')}<input className="input mt-1 block h-10" value={uz.sabab} onChange={(e) => setUz({ ...uz, sabab: e.target.value })} /></label>
          <Yozadi kod="document.write"><button type="button" className="fz-btn" disabled={qollanmagan || !uz.gacha || uz.sabab.trim().length < 3 || (max != null && uz.gacha > max) || uz.gacha <= n.gacha}
            onClick={() => void amal('uzaytir', { gacha: uz.gacha, izoh: uz.sabab.trim() }, 'Naryad uzaytirildi')}>{t('Uzaytirish')}</button></Yozadi>
        </div>}
        <div className="flex flex-wrap gap-2">
          <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary" disabled={qollanmagan} onClick={() => void yop()}>{t('Ish tugadi — yopish')}</button></Yozadi>
          <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--ghost" disabled={qollanmagan} onClick={() => void bekorQil()}>{t('Bekor qilish')}</button></Yozadi>
        </div>
      </div>}
      <button type="button" className="fz-btn fz-btn--ghost mt-2" onClick={() => void yuklash('naryad', { naryad: n }, `Наряд-допуск ${n.raqam}`)}>{t('Rasmiy shakl (Excel)')}</button>
    </div>
  );
}

/* ───────────── СИЗ ───────────── */
type SizQator = { kod: string; nom: string; olcham: string; soni: string; muddat: string; muddatManba: boolean };
const BOSH_SIZ: SizQator = { kod: '', nom: '', olcham: '', soni: '1', muddat: '', muddatManba: false };

function Sizlar({ data, obyektId, kid, qayta, qollanmagan, yuklash, havola }: Ichki & { yuklash: Yuklash }) {
  const odamlar = obyektId == null ? data.odamlar : data.odamlar.filter((o) => o.obyektlar.includes(obyektId));
  const [kadr, setKadr] = useState<number | null>(havola?.kadr ?? null);
  const [berildi, setBerildi] = useState(data.bugun);
  const [imzo, setImzo] = useState(false); // rasmiy kartochkada «подписано» deb chiqadi — faqat odam o'zi tasdiqlasa
  const [q, setQ] = useState<SizQator[]>([{ ...BOSH_SIZ }]);
  const oxirgi = useMemo(() => oxirgiSiz(data.siz), [data.siz]);
  const kadrSiz = oxirgi.filter((s) => s.kadrId === kadr);
  const otgan = oxirgi.filter((s) => s.keyingi != null && s.keyingi < data.bugun && odamlar.some((o) => o.kadrId === s.kadrId));
  const ism = (id: number) => data.odamlar.find((o) => o.kadrId === id)?.ism ?? `#${id}`;
  const qatorOl = (i: number, v: Partial<SizQator>) => setQ((a) => a.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const tanla = (i: number, kod: string) => { const s = SIZ(kod); qatorOl(i, { kod, nom: kod === 'boshqa' ? '' : s?.ru ?? '', muddat: s?.muddatOy != null ? String(s.muddatOy) : '', muddatManba: !!s }); };
  const toliq = q.filter((x) => x.kod);
  const sabab = (): string | null => {
    if (qollanmagan) return t('Baza yoqilmagan.');
    if (kadr == null) return t('Xodimni tanlang.');
    if (!berildi || berildi > data.bugun) return t('Berilgan sana bugundan keyin bo‘lishi mumkin emas.');
    if (!toliq.length) return t('Kamida bitta СИЗ tanlang.');
    if (toliq.some((x) => x.kod === 'boshqa' && x.nom.trim().length < 2)) return t('«Boshqa» СИЗ uchun nomini yozing.');
    if (sizSoniXato(toliq)) return t('Soni 1..100 bo‘lishi kerak.');
    if (toliq.some((x) => x.muddat !== '' && (!/^\d+$/.test(x.muddat) || Number(x.muddat) < 1 || Number(x.muddat) > 120))) return t('Kiyish muddati 1..120 oy yoki bo‘sh («до износа»).');
    return null;
  };
  const saqla = async () => {
    if (sabab() || kadr == null) return;
    const r = await sizYoz(kid, { kadrId: kadr, berildi, imzo, qatorlar: toliq.map((x) => ({ kod: x.kod, nom: x.kod === 'boshqa' ? x.nom.trim() : null, olcham: x.olcham.trim() || null, soni: Number(x.soni), muddat_oy: x.muddat === '' ? null : Number(x.muddat) })) });
    if (await natija(r, 'СИЗ berildi deb yozildi', qayta)) { setQ([{ ...BOSH_SIZ }]); setImzo(false); }
  };
  const bekor = async (id: number) => {
    const s = (await matnSora({ matn: t('Bekor qilish sababi'), tasdiqMatni: t('Bekor qilish'), xavfli: true, majburiy: true, minUzunlik: 3 }) ?? '').trim();
    if (s.length >= 3) await natija(await bekorYoz(kid, 'siz', id, s), 'Yozuv bekor qilindi', qayta);
  };
  return (
    <div className="flex flex-col gap-3">
      <Karta sarlavha="СИЗ almashtirish muddati o‘tgan" soni={otgan.length} testid="siz-otgan">
        {otgan.length ? <ul className="flex flex-col gap-1 text-[13px]">{otgan.map((s) => <li key={s.id} className="text-danger">{ism(s.kadrId)} · {s.nom} · {sanaK(s.keyingi)}</li>)}</ul>
          : <p className="text-[13px] text-text-mute">{t('Muddati o‘tgan СИЗ yo‘q.')}</p>}
      </Karta>
      <Karta sarlavha="СИЗ berish (shaxsiy kartochka)" testid="siz-forma">
        <div className="grid gap-2 md:grid-cols-3">
          <label className="text-xs text-text-dim">{t('Xodim')}
            <select className="input mt-1 block h-10 w-full" value={kadr ?? ''} onChange={(e) => { setKadr(e.target.value ? Number(e.target.value) : null); setImzo(false); }}>
              <option value="">{t('Xodimni tanlang')}</option>{odamlar.map((o) => <option key={o.kadrId} value={o.kadrId}>{o.ism}</option>)}</select></label>
          <label className="text-xs text-text-dim">{t('Berilgan sana')}<input type="date" className="input mt-1 block h-10 w-full" max={data.bugun} value={berildi} onChange={(e) => setBerildi(e.target.value)} /></label>
          <label className="flex min-h-[44px] items-end gap-2 text-[13px]"><input type="checkbox" checked={imzo} onChange={(e) => setImzo(e.target.checked)} />{t('Xodim kartochkaga imzo qo‘ydi')}</label>
        </div>
        <ul className="mt-2 flex flex-col gap-2">{q.map((x, i) => {
          const keyingi = /^\d+$/.test(x.muddat) && berildi ? sizKeyingi(berildi, Number(x.muddat)) : null;
          return (
            <li key={i} className="grid gap-2 rounded-md border border-line p-2 md:grid-cols-5">
              <div className="text-xs text-text-dim md:col-span-2">{t('СИЗ')}
                <Tanlov manba={SIZ_MANBA} qiymat={x.kod} onTanla={(k) => tanla(i, k)} xotira="hse-siz" yorliq={t('СИЗ')} className="mt-1" />
                {x.kod === 'boshqa' && <input className="input mt-1 block h-10 w-full" aria-label={t('СИЗ nomi')} placeholder={t('СИЗ nomi')} value={x.nom} onChange={(e) => qatorOl(i, { nom: e.target.value })} />}</div>
              <label className="text-xs text-text-dim">{t('O‘lcham')}<input className="input mt-1 block h-10 w-full" value={x.olcham} onChange={(e) => qatorOl(i, { olcham: e.target.value })} /></label>
              <label className="text-xs text-text-dim">{t('Soni')}<input inputMode="numeric" className="input mt-1 block h-10 w-full" value={x.soni} onChange={(e) => qatorOl(i, { soni: e.target.value })} /></label>
              <label className="text-xs text-text-dim">{t('Kiyish muddati (oy)')}<input inputMode="numeric" className="input mt-1 block h-10 w-full" placeholder={t('до износа')} value={x.muddat} onChange={(e) => qatorOl(i, { muddat: e.target.value, muddatManba: false })} />
                {x.muddatManba && <span className="block text-[11px] text-text-mute">← {t('katalogdagi namunaviy me’yor')}</span>}
                <span className="block text-[11px] text-text-mute">{keyingi ? `${t('Keyingi almashtirish')}: ${sanaK(keyingi)}` : t('Almashtirish sanasi yo‘q (до износа)')}</span></label>
            </li>);
        })}</ul>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className="fz-btn" disabled={q.length >= 30} onClick={() => setQ((a) => [...a, { ...BOSH_SIZ }])}>{t('Yana qator')}</button>
          <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={!!sabab()} onClick={() => void saqla()}>{t('Berildi deb yozish')}</button></Yozadi>
          {sabab() && <span className="text-[12px] text-text-mute">{sabab()}</span>}
        </div>
        <p className="mt-1 text-[11px] text-text-mute">{t('Kiyish muddatlari — namunaviy; korxonangiz me’yori boshqacha bo‘lsa, shu yerda o‘zgartiring.')}</p>
      </Karta>
      {kadr != null && <Karta sarlavha="Xodimdagi СИЗ" soni={kadrSiz.length} testid="siz-kadr">
        {kadrSiz.length ? <ul className="flex flex-col gap-1 text-[13px]">{kadrSiz.map((s) => { const h = muddatHolati(s.keyingi, data.bugun); return (
          <li key={s.id} className="flex flex-wrap items-center gap-2"><span className={HOLAT_RANG[h]}>{s.nom}{s.olcham ? ` (${s.olcham})` : ''} × {s.soni} · {sanaK(s.berildi)} → {s.keyingi ? sanaK(s.keyingi) : t('до износа')} · {t(MUDDAT_NOMI[h])}{s.imzo ? '' : ` · ${t('imzosiz')}`}</span>
            <Yozadi kod="document.write"><button data-sorovli="" type="button" className="fz-btn fz-btn--ghost" disabled={qollanmagan} onClick={() => void bekor(s.id)}>{t('Bekor qilish')}</button></Yozadi></li>); })}</ul>
          : <p className="text-[13px] text-text-mute">{t('Bu xodimga СИЗ berilgani yozilmagan.')}</p>}
        <button type="button" className="fz-btn fz-btn--ghost mt-2" onClick={() => void yuklash('siz_kartochka', { kadrId: kadr, siz: data.siz }, `Карточка СИЗ · ${ism(kadr)}`)}>{t('Shaxsiy kartochka (Excel)')}</button>
      </Karta>}
    </div>
  );
}

/* ───────────── Guvohnomalar ───────────── */
function Guvohnomalar({ data, obyektId, kid, qayta, qollanmagan, yuklash, havola }: Ichki & { yuklash: Yuklash }) {
  const odamlar = obyektId == null ? data.odamlar : data.odamlar.filter((o) => o.obyektlar.includes(obyektId));
  const [f, setF] = useState({ kadr: havola?.kadr != null ? String(havola.kadr) : '', tur: '', raqam: '', berilgan: '', amalGacha: '', guruh: '', tashkilot: '' });
  const [hammasi, setHammasi] = useState(false);
  const ism = (id: number) => data.odamlar.find((o) => o.kadrId === id)?.ism ?? `#${id}`;
  const korinadi = odamlar.map((o) => o.kadrId);
  const royxat = (hammasi ? data.guvohnomalar.filter((g) => !g.bekor) : oxirgiGuvohnomalar(data.guvohnomalar)).filter((g) => korinadi.includes(g.kadrId))
    .sort(muddatTartib);
  const tv = GUVOHNOMA(f.tur);
  const sabab = (): string | null => {
    if (qollanmagan) return t('Baza yoqilmagan.');
    if (!f.kadr) return t('Xodimni tanlang.');
    if (!tv) return t('Hujjat turini tanlang.');
    if (tv.guruhli && !/^[1-5]$/.test(f.guruh)) return t('Elektr xavfsizligi guruhini (1..5) tanlang.');
    if (tv.muddatMajburiy && !f.amalGacha) return t('Amal qilish muddatini kiriting (bu tur uchun majburiy).');
    if (f.berilgan && f.berilgan > data.bugun) return t('Berilgan sana bugundan keyin bo‘lishi mumkin emas.');
    if (f.berilgan && f.amalGacha && f.amalGacha < f.berilgan) return t('Muddat noto‘g‘ri.');
    return null;
  };
  const saqla = async () => {
    if (sabab() || !tv) return;
    const r = await guvohnomaYoz(kid, { kadrId: Number(f.kadr), tur: tv.kod, raqam: f.raqam.trim() || null, berilgan: f.berilgan || null, amalGacha: f.amalGacha || null,
      guruh: tv.guruhli ? Number(f.guruh) : null, tashkilot: f.tashkilot.trim() || null });
    if (await natija(r, 'Guvohnoma yozildi', qayta)) setF({ ...f, raqam: '', berilgan: '', amalGacha: '', guruh: '' });
  };
  const bekor = async (id: number) => {
    const s = (await matnSora({ matn: t('Bekor qilish sababi'), tasdiqMatni: t('Bekor qilish'), xavfli: true, majburiy: true, minUzunlik: 3 }) ?? '').trim();
    if (s.length >= 3) await natija(await bekorYoz(kid, 'guvohnoma', id, s), 'Yozuv bekor qilindi', qayta);
  };
  return (
    <div className="flex flex-col gap-3">
      <Karta sarlavha="Guvohnoma, attestatsiya yoki tibbiy ko‘rik qo‘shish" testid="guvohnoma-forma">
        <div className="grid gap-2 md:grid-cols-3">
          <label className="text-xs text-text-dim">{t('Xodim')}<select className="input mt-1 block h-10 w-full" value={f.kadr} onChange={(e) => setF({ ...f, kadr: e.target.value })}>
            <option value="">{t('Xodimni tanlang')}</option>{odamlar.map((o) => <option key={o.kadrId} value={o.kadrId}>{o.ism}</option>)}</select></label>
          <div className="text-xs text-text-dim md:col-span-2">{t('Hujjat turi')}
            <Tanlov manba={GUVOHNOMA_MANBA} qiymat={f.tur} onTanla={(k) => setF({ ...f, tur: k })} xotira="hse-guvohnoma" yorliq={t('Hujjat turi')} className="mt-1" /></div>
          {tv?.guruhli && <label className="text-xs text-text-dim">{t('Guruh')}<select className="input mt-1 block h-10 w-full" value={f.guruh} onChange={(e) => setF({ ...f, guruh: e.target.value })}>
            <option value="">—</option>{[1, 2, 3, 4, 5].map((g) => <option key={g} value={g}>{g}</option>)}</select></label>}
          <label className="text-xs text-text-dim">{t('Hujjat raqami')}<input className="input mt-1 block h-10 w-full" value={f.raqam} onChange={(e) => setF({ ...f, raqam: e.target.value })} /></label>
          <label className="text-xs text-text-dim">{t('Berilgan sana')}<input type="date" className="input mt-1 block h-10 w-full" max={data.bugun} value={f.berilgan} onChange={(e) => setF({ ...f, berilgan: e.target.value })} /></label>
          <label className="text-xs text-text-dim">{t('Amal qiladi: gacha')}{tv?.muddatMajburiy ? ' *' : ''}<input type="date" className="input mt-1 block h-10 w-full" value={f.amalGacha} onChange={(e) => setF({ ...f, amalGacha: e.target.value })} />
            {tv && !tv.muddatMajburiy && <span className="block text-[11px] text-text-mute">{t('Muddatsiz bo‘lsa bo‘sh qoldiring.')}</span>}</label>
          <label className="text-xs text-text-dim md:col-span-2">{t('Bergan tashkilot / komissiya')}<input className="input mt-1 block h-10 w-full" value={f.tashkilot} onChange={(e) => setF({ ...f, tashkilot: e.target.value })} /></label>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={!!sabab()} onClick={() => void saqla()}>{t('Saqlash')}</button></Yozadi>
          {sabab() && <span className="text-[12px] text-text-mute">{sabab()}</span>}
        </div>
        <p className="mt-1 text-[11px] text-text-mute">{t('Muddat tugashidan 30, 14 kun oldin va tugagan kuni rahbar va mas’ullarga bildirishnoma keladi.')}</p>
      </Karta>
      <Karta sarlavha="Reestr" soni={royxat.length} testid="guvohnoma-reestr">
        <label className="mb-2 flex items-center gap-2 text-[12px]"><input type="checkbox" checked={hammasi} onChange={(e) => setHammasi(e.target.checked)} />{t('Eski (almashtirilgan) yozuvlarni ham ko‘rsatish')}</label>
        {royxat.length ? <ul className="flex flex-col gap-1 text-[13px]">{royxat.map((g) => { const h = muddatHolati(g.amalGacha, data.bugun); return (
          <li key={g.id} className="flex flex-wrap items-center gap-2" data-testid="guvohnoma-qator" data-holat={h}>
            <span className={HOLAT_RANG[h]}>{ism(g.kadrId)} · {t(GUVOHNOMA(g.tur)?.uz ?? g.tur)}{g.guruh ? ` (${g.guruh})` : ''}{g.raqam ? ` № ${g.raqam}` : ''} · {g.amalGacha ? sanaK(g.amalGacha) : t('muddatsiz')} · {t(MUDDAT_NOMI[h])}</span>
            <Yozadi kod="document.write"><button data-sorovli="" type="button" className="fz-btn fz-btn--ghost" disabled={qollanmagan} onClick={() => void bekor(g.id)}>{t('Bekor qilish')}</button></Yozadi></li>); })}</ul>
          : <p className="text-[13px] text-text-mute">{t('Hali yozuv yo‘q.')}</p>}
        <button type="button" className="fz-btn fz-btn--ghost mt-2" onClick={() => void yuklash('guvohnoma_reestr', { guvohnomalar: data.guvohnomalar.filter((g) => korinadi.includes(g.kadrId)) }, 'Реестр удостоверений')}>{t('Reestr (Excel)')}</button>
      </Karta>
    </div>
  );
}

/* ───────────── Hodisalar (N-1) ───────────── */
type HodisaForma = {
  id: number | null; versiya: number | null; turi: HodisaTuri; sana: string; soat: string; joy: string; hodisaTuri: string; ogirlik: string; tavsif: string;
  jabrlanuvchilar: string; guvohlar: string; sabablar: string[]; sababIzoh: string; buzilganTalab: string; mast: string; uskuna: string; komissiya: string; javobgarlar: string;
};
const BOSH_HODISA = (bugun: string): HodisaForma => ({ id: null, versiya: null, turi: 'yaqin_xavf', sana: bugun, soat: '', joy: '', hodisaTuri: '', ogirlik: '', tavsif: '', jabrlanuvchilar: '',
  guvohlar: '', sabablar: [], sababIzoh: '', buzilganTalab: '', mast: '', uskuna: '', komissiya: '', javobgarlar: '' });
/** Har qator: «F.I.Sh., lavozim, qo'shimcha» (qo'shimcha — jabrlanuvchida tashxis, talabni buzganda nima buzilgani). */
const qatorlar = (s: string): Array<{ ism: string; lavozim: string; qoshimcha: string }> => s.split('\n').map((x) => x.trim()).filter((x) => x.length >= 2).slice(0, 20)
  .map((x) => { const [ism, lavozim = '', ...q] = x.split(',').map((y) => y.trim()); return { ism, lavozim, qoshimcha: q.join(', ') }; });
const qatorMatn = (a: HseShaxs[], k?: 'tashxis' | 'buzilish') => a.map((s) => { const q = k ? s[k] : null; return q ? `${s.ism}, ${s.lavozim ?? ''}, ${q}` : [s.ism, s.lavozim].filter(Boolean).join(', '); }).join('\n');
const formadan = (h: HseHodisa): HodisaForma => ({ id: h.id, versiya: h.versiya, turi: h.turi, sana: h.sana, soat: h.soat ?? '', joy: h.joy, hodisaTuri: h.hodisaTuri, ogirlik: h.ogirlik ?? '', tavsif: h.tavsif ?? '',
  jabrlanuvchilar: qatorMatn(h.jabrlanuvchilar, 'tashxis'), guvohlar: qatorMatn(h.guvohlar), sabablar: h.sabablar, sababIzoh: h.sababIzoh ?? '',
  buzilganTalab: h.buzilganTalab ?? '', mast: h.mast == null ? '' : h.mast ? 'ha' : 'yoq', uskuna: h.uskuna ?? '', komissiya: qatorMatn(h.komissiya), javobgarlar: qatorMatn(h.javobgarlar, 'buzilish') });

/** Xavf xabaridan boshlang'ich shakl: sana va vaqt xabarniki, joy va nima bo'lgani — aytilgani, xabar bergan odam — guvoh. Turi va sabablarni muhandis belgilaydi. */
export const xabardanForma = (x: { vaqt: string; matn: string; obyekt: string; kim: string | null }, bugun: string): HodisaForma =>
  ({ ...BOSH_HODISA(bugun), sana: toshkentKuni(Date.parse(x.vaqt)), soat: soatOl(x.vaqt), joy: x.obyekt.slice(0, 300), tavsif: x.matn, guvohlar: x.kim ?? '' });

function Hodisalar({ data, obyektId, kid, qayta, qollanmagan, yuklash, havola }: Ichki & { yuklash: Yuklash }) {
  const [f, setF] = useState<HodisaForma | null>(() => (havola?.yangi && havola.xabar == null ? BOSH_HODISA(data.bugun) : null));
  /** Shakl shu xavf xabaridan ochilgan: saqlanganda hodisa va bog' birga yoziladi. */
  const [xabarId, setXabarId] = useState<number | null>(null);
  const [xabarlar, setXabarlar] = useState<HseXabarlar | null>(null);
  const [xabarXato, setXabarXato] = useState('');
  const [fotoBand, setFotoBand] = useState(false);
  const xabarOl = async () => { const r = await hseXabarlarOl(kid, null).catch(() => null); if (r?.ok) { setXabarlar(r); return r; } setXabarXato(r?.qollanmagan ? '' : 'Xavf xabarlari va hodisa rasmlari o‘qilmadi. Aloqani tekshirib, sahifani yangilang.'); return null; };
  const xabarHal = useRef(false);
  useEffect(() => {
    if (xabarHal.current || qollanmagan) return;
    xabarHal.current = true;
    void xabarOl().then((r) => {
      if (havola?.xabar == null) return;
      const x = r?.xabarlar.find((y) => y.yozuvId === havola.xabar);
      if (!x) { setXabarXato('Xavf xabari topilmadi. Ro‘yxatni «Bugungi xavfsizlik» ekranidan qayta oching.'); return; }
      const bor = x.hodisaId != null ? data.hodisalar.find((h) => h.id === x.hodisaId) : null;
      if (bor) { if (!bor.yopiq) setF(formadan(bor)); } else if (x.hodisaId == null) { setF(xabardanForma(x, data.bugun)); setXabarId(x.yozuvId); }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [ch, setCh] = useState({ matn: '', masul: '', muddat: '' });
  const hodisalar = data.hodisalar.filter((h) => obyektId == null || h.obyektId === obyektId);
  const tanlangan = f?.id != null ? data.hodisalar.find((h) => h.id === f.id) ?? null : null;
  const choralar = tanlangan ? data.choralar.filter((c) => c.hodisaId === tanlangan.id) : [];
  /* Ism ro'yxatdagi bitta xodimga aynan mos kelsa — kadr bilan bog'lanadi; bir xil ismlilar bo'lsa taxmin qilinmaydi. */
  const shaxslar = (s: string, k?: 'tashxis' | 'buzilish') => qatorlar(s).map((q) => {
    const mos = data.odamlar.filter((o) => o.ism === q.ism);
    return { ism: q.ism, ...(mos.length === 1 ? { kadr_id: mos[0].kadrId } : {}), ...(q.lavozim ? { lavozim: q.lavozim } : {}), ...(k && q.qoshimcha ? { [k]: q.qoshimcha } : {}) };
  });
  const yuk = (x: HodisaForma, holat: 'tergov' | 'yopildi') => ({
    obyekt_id: tanlangan?.obyektId ?? obyektId, turi: x.turi, sana: x.sana, soat: x.soat || null, joy: x.joy.trim(), hodisa_turi: x.hodisaTuri, ogirlik: x.turi === 'baxtsiz' ? x.ogirlik || null : null,
    tavsif: x.tavsif.trim() || null, jabrlanuvchilar: shaxslar(x.jabrlanuvchilar, 'tashxis'),
    guvohlar: shaxslar(x.guvohlar), sabablar: x.sabablar, sabab_izoh: x.sababIzoh.trim() || null,
    buzilgan_talab: x.buzilganTalab.trim() || null, mast: x.mast === '' ? null : x.mast === 'ha', uskuna: x.uskuna.trim() || null,
    komissiya: shaxslar(x.komissiya), javobgarlar: shaxslar(x.javobgarlar, 'buzilish'), holat,
  });
  const sabab = (x: HodisaForma): string | null => {
    if (qollanmagan) return t('Baza yoqilmagan.');
    if ((tanlangan?.obyektId ?? obyektId) == null && xabarId == null) return t('Avval obyektni tanlang.');
    if (!x.sana || x.sana > data.bugun) return t('Hodisa sanasi bugundan keyin bo‘lishi mumkin emas.');
    if (x.soat && !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.soat)) return t('Vaqt SS:DD ko‘rinishida bo‘lsin.');
    if (x.joy.trim().length < 2) return t('Hodisa joyini yozing.');
    if (!x.hodisaTuri) return t('Hodisa turini tanlang.');
    if (x.turi === 'baxtsiz' && !qatorlar(x.jabrlanuvchilar).length) return t('Baxtsiz hodisada jabrlanuvchini kiriting.');
    return null;
  };
  const saqla = async (holat: 'tergov' | 'yopildi') => {
    if (!f || sabab(f)) return;
    const r = f.id == null && xabarId != null ? await xabardanHodisa(kid, xabarId, yuk(f, 'tergov')) : await hodisaYoz(kid, f.id, f.versiya, yuk(f, holat));
    if (hseOk(r) && xabarId != null) { setXabarId(null); void xabarOl(); }
    if (await natija(r, holat === 'yopildi' ? 'Tergov yopildi' : 'Hodisa saqlandi', qayta)) {
      if (holat === 'yopildi') setF(null); else if (f.id == null && typeof r.id === 'number') setF({ ...f, id: r.id, versiya: 1 }); else setF({ ...f, versiya: (f.versiya ?? 1) + 1 });
    }
  };
  const yopYetishmaydi = f ? hodisaYopishYetishmaydi({ turi: f.turi, tavsif: f.tavsif, sabablar: f.sabablar, ogirlik: f.ogirlik || null, komissiyaSoni: qatorlar(f.komissiya).length }, choralar.filter((c) => c.holat !== 'bekor').length) : [];
  const choraQosh = async () => {
    if (!tanlangan) return;
    const r = await choraYoz(kid, null, { manba: 'hodisa', hodisa_id: tanlangan.id, matn: ch.matn.trim(), masul: ch.masul.trim(), muddat: ch.muddat });
    if (await natija(r, 'Chora qo‘shildi', qayta)) setCh({ matn: '', masul: '', muddat: '' });
  };
  /** Rasm mavjud hujjat omboriga tushadi, hodisaga raqami bilan bog'lanadi. Aloqa bo'lmasa — ochiq xabar (jim yo'qolmaydi). */
  const fotoQosh = async (fayl: File | undefined) => {
    if (!fayl || !tanlangan) return;
    setFotoBand(true);
    try {
      const b = await fotoSiq(fayl);
      const u = await hujjatYukla({ file: new File([b], `hodisa-${tanlangan.id}-${Date.now()}.jpg`, { type: b.type || 'image/jpeg' }), kompaniyaId: kid, obyektId: tanlangan.obyektId, documentType: 'hse_hodisa_surat' });
      if (!u.ok) { toast(`${t('Rasm saqlanmadi')}: ${u.xato || u.code}`, 'danger', undefined, 8000); return; }
      const r = await hseHodisaFoto(kid, tanlangan.id, u.data.document_id);
      if (hseOk(r)) { toast(t('Rasm hodisaga qo‘shildi'), 'ok'); await xabarOl(); } else toast(t(hseXato(r)), 'danger', undefined, 8000);
    } finally { setFotoBand(false); }
  };
  const manbaXabar = xabarlar?.xabarlar.find((x) => (tanlangan ? x.hodisaId === tanlangan.id : x.yozuvId === xabarId)) ?? null;
  const rasmlar = tanlangan ? (xabarlar?.fotolar ?? []).filter((x) => x.hodisaId === tanlangan.id) : [];
  const ol = <K extends keyof HodisaForma>(k: K, v: HodisaForma[K]) => setF((o) => (o ? { ...o, [k]: v } : o));
  const tergovda = !tanlangan || tanlangan.holat === 'tergov';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={() => { setF(BOSH_HODISA(data.bugun)); setXabarId(null); }}>{t('Hodisani qayd etish')}</button></Yozadi>
      </div>
      {xabarXato && <div role="alert" className="rounded-md border border-warn bg-warn-soft p-3 text-[13px]">{t(xabarXato)}</div>}
      {f && <Karta sarlavha={f.id ? 'Hodisa va tergov' : 'Yangi hodisa'} testid="hodisa-forma">
        {manbaXabar && <div className="mb-3 flex items-start gap-3 rounded-md bg-surface-2 p-2 text-[13px]" data-testid="hodisa-xabar">
          {manbaXabar.foto && <KorishHavola url={fotoManzili(kid, manbaXabar.yozuvId)} nom="xavf.jpg"><img src={fotoManzili(kid, manbaXabar.yozuvId)} alt={t('Xavf rasmi')} className="h-16 w-16 rounded-md object-cover" /></KorishHavola>}
          <span><b>{t('Xavf xabaridan ochilmoqda')}</b>: {manbaXabar.matn}<span className="block text-text-mute">{[manbaXabar.obyekt, sanaK(toshkentKuni(Date.parse(manbaXabar.vaqt))), soatOl(manbaXabar.vaqt), manbaXabar.kim].filter(Boolean).join(' · ')}</span></span></div>}
        {tanlangan && <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="hodisa-rasmlar">
          {rasmlar.map((x) => <KorishHavola key={x.hujjatId} url={hujjatYuklabOlishUrl(x.hujjatId) + '&korish=1'} kalit={`doc:${x.hujjatId}`}><img src={hujjatYuklabOlishUrl(x.hujjatId) + '&korish=1'} alt={t('Hodisa rasmi')} loading="lazy" className="h-20 w-20 rounded-md border border-border object-cover" /></KorishHavola>)}
          {xabarlar && tanlangan.holat === 'tergov' && <Yozadi kod="document.write"><label className={`fz-btn min-h-[48px] cursor-pointer ${fotoBand ? 'opacity-50' : ''}`}><Camera size={18} aria-hidden="true" />{fotoBand ? t('Saqlanmoqda…') : t('Rasm qo‘shish')}
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={fotoBand} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; void fotoQosh(x); }} /></label></Yozadi>}
        </div>}
        <fieldset className="flex flex-wrap gap-3 text-[13px]" disabled={!tergovda || f.id != null}><legend className="sr-only">{t('Hodisa turi')}</legend>
          {(Object.keys(HODISA_TURI_NOMI) as HodisaTuri[]).map((k) => (
            <label key={k} className="flex min-h-[36px] items-center gap-1"><input type="radio" name="hodisa-turi" checked={f.turi === k} onChange={() => ol('turi', k)} />{t(HODISA_TURI_NOMI[k].uz)}</label>))}</fieldset>
        <fieldset disabled={!tergovda} className="mt-2 grid gap-2 md:grid-cols-3">
          <label className="text-xs text-text-dim">{t('Sana')}<input type="date" className="input mt-1 block h-10 w-full" max={data.bugun} value={f.sana} onChange={(e) => ol('sana', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Vaqt')}<input type="time" className="input mt-1 block h-10 w-full" value={f.soat} onChange={(e) => ol('soat', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Joy')}<input className="input mt-1 block h-10 w-full" value={f.joy} onChange={(e) => ol('joy', e.target.value)} /></label>
          <div className="text-xs text-text-dim">{t('Hodisa turi')}
            <Tanlov manba={HODISA_VID_MANBA} qiymat={f.hodisaTuri} onTanla={(k) => ol('hodisaTuri', k)} xotira="hse-hodisa-vid" yorliq={t('Hodisa turi')} className="mt-1" /></div>
          {f.turi === 'baxtsiz' && <label className="text-xs text-text-dim">{t('Og‘irlik darajasi')}<select className="input mt-1 block h-10 w-full" value={f.ogirlik} onChange={(e) => ol('ogirlik', e.target.value)}>
            <option value="">—</option>{(Object.keys(OGIRLIK_NOMI) as Ogirlik[]).map((k) => <option key={k} value={k}>{t(OGIRLIK_NOMI[k].uz)}</option>)}</select></label>}
          <label className="text-xs text-text-dim">{t('Uskuna, mashina, asbob')}<input className="input mt-1 block h-10 w-full" value={f.uskuna} onChange={(e) => ol('uskuna', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Mastlik holati')}<select className="input mt-1 block h-10 w-full" value={f.mast} onChange={(e) => ol('mast', e.target.value)}>
            <option value="">{t('aniqlanmagan')}</option><option value="yoq">{t('yo‘q (tekshirilgan)')}</option><option value="ha">{t('aniqlangan')}</option></select></label>
          <div className="text-xs text-text-dim md:col-span-3">
            <label>{t('Jabrlanuvchilar (har qatorda: F.I.Sh., lavozim, tashxis)')}<textarea className="input mt-1 block min-h-[64px] w-full" value={f.jabrlanuvchilar} onChange={(e) => ol('jabrlanuvchilar', e.target.value)} /></label>
            <select className="input mt-1 block h-10 w-full" aria-label={t('Jabrlanuvchini xodimlardan qo‘shish')} value="" onChange={(e) => { const o = data.odamlar.find((x) => x.kadrId === Number(e.target.value)); if (o) ol('jabrlanuvchilar', [f.jabrlanuvchilar.trim(), [o.ism, o.lavozim].filter(Boolean).join(', ')].filter(Boolean).join('\n')); }}>
              <option value="">{t('Jabrlanuvchini xodimlardan qo‘shish')}</option>{data.odamlar.map((o) => <option key={o.kadrId} value={o.kadrId}>{o.ism}</option>)}</select></div>
          <label className="text-xs text-text-dim md:col-span-3">{t('Hodisa holatlari (nima, qanday bo‘ldi)')}<textarea className="input mt-1 block min-h-[72px] w-full" value={f.tavsif} onChange={(e) => ol('tavsif', e.target.value)} /></label>
          <div className="text-xs text-text-dim md:col-span-3">{t('Sabablar')}
            <Tanlov manba={SABAB_MANBA} qiymat="" onTanla={(k) => { if (k && !f.sabablar.includes(k)) ol('sabablar', [...f.sabablar, k]); }} xotira="hse-sabab" yorliq={t('Sabab qo‘shish')} className="mt-1" />
            <ul className="mt-1 flex flex-wrap gap-1">{f.sabablar.map((s) => (
              <li key={s}><button type="button" className="fz-btn fz-btn--ghost" aria-label={t('Sababni olib tashlash')} onClick={() => ol('sabablar', f.sabablar.filter((x) => x !== s))}>{t(SABABLAR.find((x) => x.kod === s)?.uz ?? s)} ×</button></li>))}</ul></div>
          <label className="text-xs text-text-dim md:col-span-3">{t('Sabab izohi')}<input className="input mt-1 block h-10 w-full" value={f.sababIzoh} onChange={(e) => ol('sababIzoh', e.target.value)} /></label>
          <label className="text-xs text-text-dim md:col-span-3">{t('Buzilgan talablar (hujjat, band)')}<input className="input mt-1 block h-10 w-full" value={f.buzilganTalab} onChange={(e) => ol('buzilganTalab', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Guvohlar (har qatorda: F.I.Sh., lavozim)')}<textarea className="input mt-1 block min-h-[64px] w-full" value={f.guvohlar} onChange={(e) => ol('guvohlar', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Tergov komissiyasi (har qatorda: F.I.Sh., lavozim)')}<textarea className="input mt-1 block min-h-[64px] w-full" value={f.komissiya} onChange={(e) => ol('komissiya', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Talabni buzgan shaxslar (har qatorda: F.I.Sh., lavozim, nimani buzgan)')}<textarea className="input mt-1 block min-h-[64px] w-full" value={f.javobgarlar} onChange={(e) => ol('javobgarlar', e.target.value)} /></label>
        </fieldset>
        {tergovda && <div className="mt-3 flex flex-wrap items-center gap-2">
          <Yozadi kod="document.write"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={!!sabab(f)} onClick={() => void saqla('tergov')}>{t('Saqlash')}</button></Yozadi>
          <Yozadi kod="document.write"><button type="button" className="fz-btn min-h-[44px]" disabled={!!sabab(f) || f.id == null || yopYetishmaydi.length > 0} onClick={() => void saqla('yopildi')}>{t('Tergovni yopish')}</button></Yozadi>
          <button type="button" className="fz-btn fz-btn--ghost" onClick={() => setF(null)}>{t('Yopish')}</button>
          {sabab(f) && <span className="text-[12px] text-text-mute">{sabab(f)}</span>}
        </div>}
        {tergovda && f.id != null && yopYetishmaydi.length > 0 && <ul className="mt-1 list-disc pl-5 text-[12px] text-text-mute" data-testid="yopish-yetishmaydi">{yopYetishmaydi.map((k) => <li key={k}>{t(hseXato({ code: k }))}</li>)}</ul>}
        {f.id == null && <p className="mt-1 text-[11px] text-text-mute">{t('Avval saqlang: keyin rasm va choralar qo‘shiladi, tergov yopiladi.')}</p>}
        {tanlangan && <div className="mt-3 rounded-md border border-line p-2" data-testid="hodisa-chora">
          <h4 className="text-[13px] font-medium">{t('Choralar (mas’ul va muddat bilan)')}</h4>
          <ul className="flex flex-col gap-1 text-[13px]">{choralar.map((c) => <li key={c.id} className={c.holat === 'bekor' ? 'line-through text-text-mute' : ''}>{c.matn} · {c.masul} · {sanaK(c.muddat)} · {t(c.holat === 'ochiq' ? 'ochiq' : c.holat === 'bajarildi' ? 'bajarildi' : 'bekor')}</li>)}</ul>
          {tergovda && <div className="mt-1 grid gap-2 md:grid-cols-4">
            <input className="input h-10 md:col-span-2" aria-label={t('Chora')} placeholder={t('Chora')} value={ch.matn} onChange={(e) => setCh({ ...ch, matn: e.target.value })} />
            <input className="input h-10" aria-label={t('Mas’ul (F.I.Sh.)')} placeholder={t('Mas’ul (F.I.Sh.)')} value={ch.masul} onChange={(e) => setCh({ ...ch, masul: e.target.value })} />
            <input type="date" className="input h-10" aria-label={t('Muddat')} value={ch.muddat} onChange={(e) => setCh({ ...ch, muddat: e.target.value })} />
            <Yozadi kod="document.write"><button type="button" className="fz-btn" disabled={qollanmagan || ch.matn.trim().length < 3 || ch.masul.trim().length < 2 || !ch.muddat} onClick={() => void choraQosh()}>{t('Chora qo‘shish')}</button></Yozadi>
          </div>}
        </div>}
        {tanlangan && <button type="button" className="fz-btn fz-btn--ghost mt-2" onClick={() => void yuklash('akt_n1', { hodisa: tanlangan, choralar: data.choralar }, `Акт ${tanlangan.raqam}`)}>
          {t(tanlangan.turi === 'baxtsiz' ? 'N-1 dalolatnomasi (Excel)' : 'Hodisa dalolatnomasi (Excel)')}</button>}
      </Karta>}
      {hodisalar.length ? <ul className="flex flex-col gap-2">{hodisalar.map((h) => (
        <li key={h.id} className="rounded-md border border-line p-2 text-[13px]" data-testid="hodisa-qator">
          {/* Shaxsiy qismi yopiq hodisa: shakl ochilsa bo'sh maydonlar «kiritilmagan»ga o'xshardi. */}
          <button type="button" className="w-full text-left" disabled={h.yopiq} onClick={() => { setF(formadan(h)); setXabarId(null); }}>
            <span className="font-medium">{h.raqam}</span> · {t(HODISA_TURI_NOMI[h.turi].uz)} · {sanaK(h.sana)} · {h.joy} · <span className={h.holat === 'tergov' ? 'text-warn' : 'text-text-mute'}>{t(h.holat === 'tergov' ? 'tergovda' : h.holat === 'yopildi' ? 'yopilgan' : 'bekor')}</span>
          </button>
          {h.yopiq && <p className="m-0 text-[12px] text-text-mute" data-testid="hodisa-yopiq">{t('Jabrlanuvchi va tafsilotlarni faqat mehnat muhofazasi muhandisi, rahbariyat, kadrlar va obyekt prorabi ko‘radi.')}</p>}</li>))}</ul> : <p className="text-[13px] text-text-mute">{t('Hodisa qayd etilmagan.')}</p>}
    </div>
  );
}

