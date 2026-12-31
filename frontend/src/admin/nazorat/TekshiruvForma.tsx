/**
 * TekshiruvForma.tsx - /admin/nazorat/tekshiruv. Sayt tekshiruvi: obyekt + ish turi -> tayyor checklist -> har band
 * "Mos / Mos emas / O'tkazish". Nomuvofiq band: nima noto'g'ri (izoh) + foto majburiy. Yakunlanganda tizim har nomuvofiq band uchun
 * muddati bilan PREDPISANIYA beradi (pudratchiga ko'rinadi). Qoralama istalgan vaqt saqlanadi.
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { useSaqlanmagan } from '../../umumiy/ui/useSaqlanmagan';
import { yangiOperationId } from '../../api/supabase';
import { zakazchikObyektlarOl, type Muhimlik, type ZakazchikObyekt } from '../../api/t2-tomon';
import { tekshiruvTafsilotOl, tekshiruvYoz, type BandNatija, type TekshiruvBand } from '../../api/t2-nazorat';
import { TekshiruvTaklif } from './TekshiruvTaklif';
import { OvozMatn } from '../../umumiy/ui/OvozHajm';
import { TEKSHIRUV_SHABLONLAR, bandlarniBoshlash, muddatKunTaklif, tekshiruvShabloni, tekshiruvXulosa } from '../../lib/nazorat/tekshiruv';
import { t } from '../../i18n/til';
import { Bolim } from '../zakazchik/tomon-ui';
import { inp } from '../zakazchik/tomon-yordam';
import { FotoYuklash } from './FotoYuklash';
import { PredpisaniyaBlank } from './PredpisaniyaBlank';
import { murojaatOzgardi } from '../zakazchik/murojaat-signal';
import { YuklashXatosi } from '../zakazchik/YuklashXatosi';

const NATIJA_TUGMA: Array<[BandNatija, string, string]> = [['mos', 'Mos', 'fz-btn--primary'], ['mos_emas', 'Mos emas', 'fz-btn--danger'], ['yoq', 'O‘tkazish', 'ring-2 ring-border']];
const MUHIMLIK: Array<[Muhimlik, string]> = [['past', 'Past'], ['oddiy', 'Oddiy'], ['yuqori', 'Yuqori'], ['kritik', 'Kritik']];
const bugun = () => bugunToshkent();
/* Saqlanmagan yangi tekshiruv: brauzer «orqaga» bossa ham yozilgan matn yo'qolmasin (faqat shu brauzerda, kompaniya bo'yicha). */
const qoralamaKaliti = (kid: number) => `fz-tekshiruv-qoralama:${kid}`;
type Qoralama = { tanlov: string; shablon: string; joy: string; sana: string; bandlar: TekshiruvBand[]; izoh: string; muddatKun: number | '' };
const qoralamaOl = (kid: number): Qoralama | null => {
  try { const x = JSON.parse(localStorage.getItem(qoralamaKaliti(kid)) ?? 'null') as Qoralama | null; return x && Array.isArray(x.bandlar) ? x : null; } catch { return null; }
};
const qoralamaOchir = (kid: number) => { try { localStorage.removeItem(qoralamaKaliti(kid)); } catch { /* ixtiyoriy */ } };

export default function TekshiruvForma() {
  const { joriy } = useKompaniya();
  const kompaniyaId = joriy?.id ?? null;
  const [qs] = useSearchParams();
  const [obyektlar, setObyektlar] = useState<ZakazchikObyekt[]>([]);
  const [tanlov, setTanlov] = useState(() => (qs.get('aloqa') && qs.get('obyekt') ? `${qs.get('aloqa')}:${qs.get('obyekt')}` : ''));
  const [shablon, setShablon] = useState('beton');
  const [joy, setJoy] = useState('');
  const [sana, setSana] = useState(bugun());
  const [bandlar, setBandlar] = useState<TekshiruvBand[]>(() => bandlarniBoshlash(tekshiruvShabloni('beton')!));
  const [izoh, setIzoh] = useState('');
  const [muddatKun, setMuddatKun] = useState<number | ''>('');
  const [id, setId] = useState<number | null>(() => { const v = Number(qs.get('id')); return Number.isFinite(v) && v > 0 ? v : null; });
  const [qoshimcha, setQoshimcha] = useState('');
  const [band, setBand] = useState(false);
  const [natija, setNatija] = useState<{ natija: 'mos' | 'mos_emas'; predpisaniyalar: number; birinchiId: number | null; yaratilmadi: boolean } | null>(null);
  const [obyektXato, setObyektXato] = useState('');
  const [obyektYuklandi, setObyektYuklandi] = useState(false);
  const [urinish, setUrinish] = useState(0);
  const operationId = useRef(yangiOperationId());
  const [ozgargan, setOzgargan] = useState(false);
  const [tiklandi, setTiklandi] = useState(false);
  /* Predpisaniya: qoralama -> ko'rib tasdiqlash -> yuborish. */
  const [tasdiqBosqich, setTasdiqBosqich] = useState(false);
  const muddatXato = muddatKun !== '' && !(Number.isInteger(muddatKun) && muddatKun >= 1 && muddatKun <= 60);

  /* Obyekt o'zi tanlanadi: bitta bo'lsa o'sha, aks holda oxirgi tekshirilgani. */
  useEffect(() => {
    if (!kompaniyaId || tanlov || qs.get('id') || qs.get('qayta') || !obyektlar.length) return;
    let oxirgi: string | null = null;
    try { oxirgi = localStorage.getItem(`fz-tekshiruv-obyekt:${kompaniyaId}`); } catch { /* ixtiyoriy */ }
    const kalitlar = obyektlar.map((o) => `${o.aloqa_id}:${o.obyekt_id}`);
    if (kalitlar.length === 1) setTanlov(kalitlar[0]);
    else if (oxirgi && kalitlar.includes(oxirgi)) setTanlov(oxirgi);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId, obyektlar]);

  /* Yangi forma (id yo'q): boshqa obyekt uchun ochilgan bo'lsa eski qoralama qo'yilmaydi. */
  useEffect(() => {
    if (!kompaniyaId || qs.get('id')) return;
    const x = qoralamaOl(kompaniyaId);
    if (!x || (tanlov && x.tanlov && x.tanlov !== tanlov)) return;
    setTanlov(x.tanlov || tanlov); setShablon(x.shablon); setJoy(x.joy); setSana(x.sana); setBandlar(x.bandlar); setIzoh(x.izoh); setMuddatKun(x.muddatKun);
    setOzgargan(true); setTiklandi(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId]);

  useEffect(() => {
    if (!kompaniyaId || !ozgargan || id != null) return;
    try { localStorage.setItem(qoralamaKaliti(kompaniyaId), JSON.stringify({ tanlov, shablon, joy, sana, bandlar, izoh, muddatKun } satisfies Qoralama)); } catch { /* ixtiyoriy */ }
  }, [kompaniyaId, ozgargan, id, tanlov, shablon, joy, sana, bandlar, izoh, muddatKun]);
  useSaqlanmagan({ kalit: 'tekshiruv-forma', soni: ozgargan ? 1 : 0, saqla: () => saqla(false), qoralama: true });
  const tozala = () => {
    if (!kompaniyaId) return;
    qoralamaOchir(kompaniyaId); setOzgargan(false); setTiklandi(false); setJoy(''); setIzoh(''); setMuddatKun(''); setSana(bugun());
    setBandlar(bandlarniBoshlash(tekshiruvShabloni(shablon) ?? tekshiruvShabloni('beton')!));
  };

  useEffect(() => {
    if (!kompaniyaId) return;
    let bekor = false;
    setObyektXato(''); setObyektYuklandi(false);
    void zakazchikObyektlarOl(kompaniyaId).then((r) => { if (bekor) return; if (r.ok) { setObyektlar(r.natija); setObyektYuklandi(true); } else setObyektXato(r.error); });
    return () => { bekor = true; };
  }, [kompaniyaId, urinish]);

  useEffect(() => {
    if (!kompaniyaId || id == null) return;
    let bekor = false;
    void tekshiruvTafsilotOl(kompaniyaId, id).then((r) => {
      if (bekor || !r.ok) return;
      const x = r.natija.tekshiruv;
      setTanlov(`${x.aloqa_id ?? ''}:${x.obyekt_id}`); setJoy(x.joy ?? ''); setSana(x.sana); setIzoh(x.izoh ?? ''); setBandlar(x.bandlar);
      setShablon(TEKSHIRUV_SHABLONLAR.find((s) => s.nom === x.ish_turi)?.kalit ?? 'boshqa');
    });
    return () => { bekor = true; };
    // faqat ochilganda qoralamani yuklaymiz
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId]);

  const obyekt = useMemo(() => obyektlar.find((o) => `${o.aloqa_id}:${o.obyekt_id}` === tanlov) ?? null, [obyektlar, tanlov]);
  const xulosa = useMemo(() => tekshiruvXulosa(bandlar), [bandlar]);
  const shablonNomi = tekshiruvShabloni(shablon)?.nom ?? 'Boshqa ish';
  const ozgartir = (i: number, p: Partial<TekshiruvBand>) => { setBandlar((b) => b.map((x, k) => (k === i ? { ...x, ...p } : x))); setNatija(null); setOzgargan(true); setTasdiqBosqich(false); };

  async function shablonTanla(k: string) {
    const s = tekshiruvShabloni(k); if (!s) return;
    if (bandlar.some((x) => x.natija !== 'yoq') && !(await tasdiqSora({ matn: 'Joriy belgilar o‘chadi. Davom etamizmi?', xavfli: true }))) return;
    setShablon(k); setBandlar(bandlarniBoshlash(s)); setNatija(null); setOzgargan(true);
  }
  function bandQosh() {
    const nom = qoshimcha.trim(); if (nom.length < 2) return;
    setBandlar((b) => [...b, { kod: `x${b.length + 1}`, nom, natija: 'yoq', izoh: '', muhimlik: 'yuqori', document_ids: [] }]); setQoshimcha(''); setOzgargan(true);
  }

  /* Belgilanmagan bandlar bilan yakunlash — ochiq tasdiq bilan. */
  async function yakunlashBos() {
    if (xulosa.mosEmas === 0 && xulosa.yoq > 0 && !(await tasdiqSora({ matn: t('{n} ta band tekshirilmadi. Rostdan yakunlaysizmi?', { n: xulosa.yoq }) }))) return;
    if (xulosa.mosEmas > 0) setTasdiqBosqich(true); else void saqla(true);
  }
  async function saqla(yakunla: boolean) {
    if (!kompaniyaId || !obyekt) { toast(t('Avval obyektni tanlang'), 'danger'); return; }
    if (sana > bugun()) { toast(t('Tekshiruv sanasi kelajakda bo‘lishi mumkin emas'), 'danger'); return; }
    if (muddatXato) { toast(t('Bartaraf etish muddati 1 dan 60 kungacha butun son bo‘lishi kerak'), 'danger'); return; }
    setBand(true);
    const r = await tekshiruvYoz(kompaniyaId, { id, aloqaId: obyekt.aloqa_id, obyektId: obyekt.obyekt_id, sana, ishTuri: shablonNomi, joy, bandlar, izoh, yakunla, muddatKun: muddatKun === '' ? null : muddatKun, operationId: operationId.current });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    setId(r.natija.id);
    try { localStorage.setItem(`fz-tekshiruv-obyekt:${kompaniyaId}`, tanlov); } catch { /* ixtiyoriy */ }
    qoralamaOchir(kompaniyaId); setOzgargan(false); setTiklandi(false);
    if (yakunla && r.natija.holat === 'yakunlandi') {
      setNatija({ natija: r.natija.natija ?? 'mos', predpisaniyalar: r.natija.predpisaniyalar?.length ?? 0, birinchiId: r.natija.predpisaniyalar?.[0] ?? null, yaratilmadi: r.natija.predpisaniya_yaratilmadi === true });
      murojaatOzgardi();
      toast(t('Tekshiruv yakunlandi'), 'ok');
    } else toast(t('Qoralama saqlandi'), 'ok');
  }

  if (!kompaniyaId) return <KompaniyaKerak nima="Tekshiruv" />;
  if (natija) {
    return (
      <Sahifa sarlavha="Tekshiruv yakunlandi" tavsif={obyekt?.obyekt_nom ?? ''}>
        <div className="space-y-3" data-testid="tekshiruv-natija">
          <p className={`fz-note ${natija.natija === 'mos' ? '' : 'fz-note--warn'}`}>
            {natija.natija === 'mos' ? t('Hammasi mos. Kamchilik yo‘q.') : `${t('Kamchiliklar topildi. Pudratchiga predpisaniya berildi')}: ${natija.predpisaniyalar}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link className="fz-btn fz-btn--primary" to="/admin/nazorat/tekshiruv" reloadDocument>{t('Yangi tekshiruv')}</Link>
            {natija.predpisaniyalar > 0 && <Link className="fz-btn" to={`/admin/murojaatlar?yonalish=mendan${natija.birinchiId != null ? `&id=${natija.birinchiId}` : ''}`}>{t('Predpisaniyalarni ko‘rish')}</Link>}
            <Link className="fz-btn" to="/admin/nazorat">{t('Bosh sahifa')}</Link>
          </div>
        </div>
      </Sahifa>
    );
  }
  return (
    <Sahifa sarlavha="Yangi tekshiruv" tavsif="Obyektni tanlang, ish turini belgilang, har bandni tekshiring">
      <div className="space-y-4">
        {tiklandi && (
          <p className="fz-note" data-testid="tekshiruv-tiklandi">{t('Saqlanmagan yozganingiz tiklandi.')}{' '}
            <button type="button" className="underline" onClick={tozala}>{t('Tozalash')}</button></p>
        )}
        {obyektXato && <YuklashXatosi xato={obyektXato} qayta={() => setUrinish((n) => n + 1)} />}
        <Bolim sarlavha="Qayerda va nima">
          <div className="grid gap-3 md:grid-cols-4">
            <label className="text-xs text-text-dim md:col-span-2">{t('Obyekt')}
              <select className={`${inp} mt-1 block w-full`} value={tanlov} onChange={(e) => { setTanlov(e.target.value); setOzgargan(true); }}>
                <option value="">{t('Tanlang…')}</option>
                {obyektlar.map((o) => <option key={`${o.aloqa_id}:${o.obyekt_id}`} value={`${o.aloqa_id}:${o.obyekt_id}`}>{o.obyekt_nom} — {o.qarshi_nom}{o.vakil && o.nomidan_nom ? ` (${t('{nom} nomidan', { nom: o.nomidan_nom })})` : ''}</option>)}
              </select></label>
            <label className="text-xs text-text-dim">{t('Ish turi')}
              <select className={`${inp} mt-1 block w-full`} value={shablon} onChange={(e) => shablonTanla(e.target.value)}>
                {TEKSHIRUV_SHABLONLAR.map((s) => <option key={s.kalit} value={s.kalit}>{t(s.nom)}</option>)}
              </select></label>
            <label className="text-xs text-text-dim">{t('Sana')}<input type="date" className={`${inp} mt-1 block w-full`} value={sana} onChange={(e) => { setSana(e.target.value); setOzgargan(true); }} /></label>
            <label className="text-xs text-text-dim md:col-span-4">{t('Joy (qavat, o‘q, uchastka)')}<input className={`${inp} mt-1 block w-full`} value={joy} onChange={(e) => { setJoy(e.target.value); setOzgargan(true); }} /></label>
          </div>
          {obyektYuklandi && obyektlar.length === 0 && <p className="mt-2 text-sm text-text-dim" data-testid="tekshiruv-obyekt-yoq">{t('Hali sizga obyekt ochilmagan. Obyekt ikki yo‘l bilan ochiladi: pudratchi «Tomonlar aloqasi» sahifasidan ruxsat beradi yoki buyurtmachi sizni shu obyektga texnik nazoratchi qilib tayinlaydi.')}</p>}
          {obyekt?.vakil && obyekt.nomidan_nom && <p className="mt-2 text-xs text-text-dim" data-testid="tekshiruv-nomidan">{t('{nom} nomidan tekshirasiz. Predpisaniya pudratchiga boradi: {pudratchi}.', { nom: obyekt.nomidan_nom, pudratchi: obyekt.qarshi_nom })}</p>}
        </Bolim>

        <TekshiruvTaklif kompaniyaId={kompaniyaId} obyekt={obyekt} obyektlar={obyektlar} sana={sana} ishTuri={shablonNomi} joy={joy} yangi={id == null}
          qaytaId={Number(qs.get('qayta')) || null}
          onJoy={(j) => { setJoy(j); setOzgargan(true); }}
          onIsh={(nom, kalit) => {
            if (kalit && kalit !== shablon && !bandlar.some((x) => x.natija !== 'yoq')) void shablonTanla(kalit);
            if (!izoh.trim()) { setIzoh(nom); setOzgargan(true); }
          }}
          onQayta={(q) => {
            setTanlov(q.tanlov); if (q.joy) setJoy(q.joy); setOzgargan(true);
            setBandlar((b) => (b.some((x) => x.kod === 'qayta') ? b : [{ kod: 'qayta', nom: q.nom, natija: 'yoq', izoh: '', muhimlik: 'yuqori', document_ids: [] }, ...b]));
          }} />

        <Bolim sarlavha="Tekshiruv ro‘yxati">
          <ul className="space-y-3">
            {bandlar.map((x, i) => (
              <li key={x.kod} className={`rounded-lg border p-3 ${x.natija === 'mos_emas' ? 'border-danger/50' : 'border-border'}`}>
                <div className="text-sm font-medium">{x.nom}</div>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={x.nom}>
                  {NATIJA_TUGMA.map(([k, nom, sinf]) => (
                    <button key={k} type="button" aria-pressed={x.natija === k} className={`fz-btn min-h-[44px] flex-1 ${x.natija === k ? sinf : ''}`} onClick={() => ozgartir(i, { natija: k })}>{t(nom)}</button>))}
                </div>
                {x.natija === 'mos_emas' && (
                  <div className="mt-3 space-y-2">
                    <textarea className={`${inp} block w-full`} rows={2} placeholder={t('Nima noto‘g‘ri? (masalan: himoya qatlami 15 mm, kerak 25 mm)')} value={x.izoh ?? ''} onChange={(e) => ozgartir(i, { izoh: e.target.value })} />
                    <OvozMatn yorliq={t('Sababni gapirib yozish')} onMatn={(m) => ozgartir(i, { izoh: x.izoh ? `${x.izoh} ${m}` : m })} />
                    <FotoYuklash kompaniyaId={kompaniyaId} idlar={x.document_ids ?? []} onOzgardi={(ids) => ozgartir(i, { document_ids: ids })} />
                    <label className="block text-xs text-text-dim">{t('Muhimlik')}
                      <select className={`${inp} ml-2`} value={x.muhimlik ?? 'yuqori'} onChange={(e) => { ozgartir(i, { muhimlik: e.target.value as Muhimlik }); }}>
                        {MUHIMLIK.map(([k, nom]) => <option key={k} value={k}>{t(nom)}</option>)}</select></label>
                  </div>
                )}
              </li>))}
          </ul>
          <div className="mt-3 flex gap-2">
            <input className={`${inp} flex-1`} placeholder={t('Qo‘shimcha band (ixtiyoriy)')} value={qoshimcha} onChange={(e) => setQoshimcha(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') bandQosh(); }} />
            <button type="button" className="fz-btn fz-btn--sm" onClick={bandQosh}>{t('Qo‘shish')}</button>
          </div>
        </Bolim>

        <Bolim sarlavha="Yakun">
          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-xs text-text-dim md:col-span-2">{t('Umumiy izoh')}<textarea className={`${inp} mt-1 block w-full`} rows={2} value={izoh} onChange={(e) => { setIzoh(e.target.value); setOzgargan(true); }} /></label>
            <label className="text-xs text-text-dim">{t('Kamchilikni bartaraf etish muddati (kun)')}
              <input type="number" min={1} max={60} className={`${inp} mt-1 block w-full`} placeholder={String(muddatKunTaklif('yuqori'))} value={muddatKun} aria-invalid={muddatXato} onChange={(e) => { setMuddatKun(e.target.value === '' ? '' : Number(e.target.value)); setOzgargan(true); }} />
              {muddatXato && <span role="alert" className="block text-danger">{t('Bartaraf etish muddati 1 dan 60 kungacha butun son bo‘lishi kerak')}</span>}</label>
          </div>
          <div className="mt-2"><OvozMatn yorliq={t('Izohni gapirib yozish')} onMatn={(m) => { setIzoh((x) => (x ? `${x} ${m}` : m)); setOzgargan(true); }} /></div>
          <p className="mt-2 text-xs text-text-dim" data-testid="tekshiruv-xulosa">{t('Mos')}: {xulosa.mos} · {t('Mos emas')}: {xulosa.mosEmas} · {t('Tekshirilmadi')}: {xulosa.yoq}</p>
          {xulosa.muammolar.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs text-warn">{xulosa.muammolar.map((m) => <li key={m}>{m}</li>)}</ul>}
          {tasdiqBosqich && xulosa.mosEmas > 0 && (
            <div className="mt-3 space-y-2 rounded-lg border border-warn/50 p-3" data-testid="pred-tasdiq">
              <p className="text-[13px] font-semibold">{t('Yuborishdan oldin tekshiring: {n} ta predpisaniya', { n: xulosa.mosEmas })}</p>
              {xulosa.yoq > 0 && <p className="fz-note fz-note--warn" data-testid="tekshirilmagan-ogoh">{t('{n} ta band tekshirilmadi. Rostdan yakunlaysizmi?', { n: xulosa.yoq })}</p>}
              <ul className="space-y-2">
                {bandlar.filter((x) => x.natija === 'mos_emas').map((x) => {
                  const kun = muddatKun === '' ? muddatKunTaklif(x.muhimlik ?? 'yuqori') : muddatKun;
                  return (
                    <li key={x.kod} className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="min-w-0 flex-1 basis-full sm:basis-0">{x.nom}{x.izoh ? ` — ${x.izoh}` : ''} <span className="fz-chip">{t('muddat: {n} kun', { n: kun })}</span> <span className="fz-chip">{t('foto: {n}', { n: x.document_ids?.length ?? 0 })}</span></span>
                      <PredpisaniyaBlank malumot={{ raqam: null, sana, obyekt: obyekt?.obyekt_nom ?? null, joy: joy || null, beruvchi: joriy?.nom ?? null, ijrochi: obyekt?.qarshi_nom ?? null, mazmun: x.izoh || x.nom, punkt: x.izoh ? x.nom : null, muddat: null, muddatKun: kun, qoralama: true }} />
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="fz-btn fz-btn--primary" disabled={band || !obyekt || !xulosa.tayyor} onClick={() => void saqla(true)}>{t('Tasdiqlab yuborish')}</button>
                <button type="button" className="fz-btn" disabled={band} onClick={() => setTasdiqBosqich(false)}>{t('Orqaga')}</button>
              </div>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="fz-btn" disabled={band || !obyekt} onClick={() => void saqla(false)}>{t('Qoralamani saqlash')}</button>
            {!(tasdiqBosqich && xulosa.mosEmas > 0) && <button type="button" className="fz-btn fz-btn--primary" disabled={band || !obyekt || !xulosa.tayyor} onClick={() => void yakunlashBos()}>{xulosa.mosEmas > 0 ? t('Yakunlash va predpisaniya berish') : t('Yakunlash')}</button>}
          </div>
        </Bolim>
      </div>
    </Sahifa>
  );
}
