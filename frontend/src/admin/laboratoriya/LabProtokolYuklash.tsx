/**
 * LabProtokolYuklash.tsx — laboratoriya kompaniyasi protokolni O'ZI yuklaydi: taklif etilgan obyekt → (АОСР) → tur, namuna, natija
 * (mos / mos emas / noma'lum), sana, PDF (R2, hujjatYukla) → pudratchiga taqdim. Pul maydonlari yo'q. Noma'lum natija hech qachon «mos» hisoblanmaydi.
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { useEffect, useMemo, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { labObyektlarOl, protokolYukla, sinovTurlariOl, type LabObyekt, type SinovTuri } from '../../api/t2-lab-sorov';
import { maydonXatosi, maydonYuki } from '../../lib/laboratoriya/sinov-maslahat';
import { t } from '../../i18n/til';
import { inp, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';

type Natija = 'mos' | 'mos_emas' | 'nomalum';
const NATIJA_NOMI: Record<Natija, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum' };

export function LabProtokolYuklash({ kompaniyaId, aslSorov, onTayyor, onYopish }: { kompaniyaId: number; aslSorov?: { id: number; obyektId: number; aosrId: number | null } | null; onTayyor: () => void; onYopish: () => void }) {
  const [obyektlar, setObyektlar] = useState<LabObyekt[] | null>(null);
  const [turlar, setTurlar] = useState<SinovTuri[]>([]);
  const [tanlov, setTanlov] = useState('');           // "aloqa:obyekt"
  const [aosrId, setAosrId] = useState('');
  const [turi, setTuri] = useState('');
  const [namuna, setNamuna] = useState('');
  const [namunaSoni, setNamunaSoni] = useState('');
  const [natija, setNatija] = useState<Natija | ''>('');
  const [raqam, setRaqam] = useState('');
  const [sana, setSana] = useState(bugunToshkent());
  const [xulosa, setXulosa] = useState('');
  const [qiymat, setQiymat] = useState<Record<string, string>>({});
  const [fayllar, setFayllar] = useState<File[]>([]);
  const [band, setBand] = useState(false);

  useEffect(() => {
    let tirik = true;
    void Promise.all([labObyektlarOl(kompaniyaId), sinovTurlariOl(kompaniyaId)]).then(([o, tr]) => {
      if (!tirik) return;
      const list = o.ok ? o.natija : [];
      setObyektlar(list); setTurlar(tr.ok ? tr.natija : []);
      const ushbu = aslSorov ? list.find((x) => x.obyekt_id === aslSorov.obyektId) : list.length === 1 ? list[0] : undefined;
      if (ushbu) setTanlov(`${ushbu.aloqa_id}:${ushbu.obyekt_id}`);
      if (aslSorov?.aosrId) setAosrId(String(aslSorov.aosrId));
    });
    return () => { tirik = false; };
  }, [kompaniyaId, aslSorov]);

  const joriy = useMemo(() => obyektlar?.find((x) => `${x.aloqa_id}:${x.obyekt_id}` === tanlov) ?? null, [obyektlar, tanlov]);
  const tur = turlar.find((x) => x.kalit === turi) ?? null;
  const qayta = aslSorov != null;

  const yubor = async () => {
    if (!joriy) { toast(t('Obyektni tanlang'), 'danger'); return; }
    if (!qayta && !tur) { toast(t('Sinov turini tanlang'), 'danger'); return; }
    if (!natija) { toast(t('Natijani tanlang'), 'danger'); return; }
    if (!raqam.trim()) { toast(t('Protokol raqamini kiriting'), 'danger'); return; }
    if (!fayllar.length) { toast(t('Protokol faylini (PDF / skan) biriktiring'), 'danger'); return; }
    if (natija !== 'nomalum' && tur) { const x = maydonXatosi(tur.maydonlar, qiymat); if (x) { toast(x, 'danger'); return; } }
    if (natija !== 'mos' && xulosa.trim().length < 3) { toast(t('«Mos emas» yoki «noma‘lum» uchun xulosa yozing'), 'danger'); return; }
    setBand(true);
    const lr = await sbLoyihaUmumiy(kompaniyaId);
    if (!lr.ok || !lr.id) { setBand(false); toast(lr.error || t('Fayl uchun loyiha topilmadi'), 'danger'); return; }
    const idlar: number[] = [];
    for (const file of fayllar) {
      const u = await hujjatYukla({ file, kompaniyaId, loyihaId: lr.id, documentType: 'lab_protokol' });
      if (!u.ok) { setBand(false); toast(u.xato || t('Fayl yuklanmadi'), 'danger'); return; }
      idlar.push(u.data.document_id);
    }
    const r = await protokolYukla(kompaniyaId, { aloqaId: joriy.aloqa_id, obyektId: joriy.obyekt_id, sinovTuri: qayta ? undefined : turi, aosrId: aosrId ? Number(aosrId) : null, namuna, natija,
      protokolRaqam: raqam, protokolSana: sana, xulosa, maydon: natija !== 'nomalum' && tur ? maydonYuki(tur.maydonlar, qiymat) : {}, namunaSoni: namunaSoni ? Number(namunaSoni) : null,
      documentIds: idlar, aslSorovId: aslSorov?.id ?? null });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(natija === 'mos' ? t('Protokol yuborildi — pudratchiga taqdim qilindi') : t('Protokol yuborildi — pudratchiga predpisaniya ochildi, akt tasdiqlanmaydi'), natija === 'mos' ? 'ok' : 'warn');
    onTayyor();
  };

  if (!obyektlar) return <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (!obyektlar.length) return <p className="fz-note fz-note--warn" role="status">{t('Sizni hech bir obyektga taklif qilishmagan. Pudratchi «Tomonlar» sahifasida sizga «Laboratoriya protokolini yuklash» ruxsatini berishi kerak.')}</p>;
  return (
    <div className="space-y-3" data-testid="lab-yuklash">
      <div className="grid gap-2 md:grid-cols-2">
        <label className="text-xs text-text-dim">{t('Obyekt')} *
          <select className={`${inp} mt-1 block w-full`} value={tanlov} onChange={(e) => { setTanlov(e.target.value); setAosrId(''); }} disabled={qayta}>
            <option value="">—</option>{obyektlar.map((o) => <option key={`${o.aloqa_id}:${o.obyekt_id}`} value={`${o.aloqa_id}:${o.obyekt_id}`}>{o.obyekt_nom} · {o.pudratchi_nom}</option>)}</select></label>
        <label className="text-xs text-text-dim">{t('АОСР (ixtiyoriy)')}
          <select className={`${inp} mt-1 block w-full`} value={aosrId} onChange={(e) => setAosrId(e.target.value)}>
            <option value="">—</option>{joriy?.aosrlar.map((a) => <option key={a.id} value={a.id}>{`№ ${a.raqam ?? a.id}${a.ish_nomi ? ` — ${a.ish_nomi}` : ''}`}</option>)}</select></label>
        {!qayta && <label className="text-xs text-text-dim">{t('Sinov turi')} *
          <select className={`${inp} mt-1 block w-full`} value={turi} onChange={(e) => { setTuri(e.target.value); setQiymat({}); }}>
            <option value="">—</option>{turlar.map((x) => <option key={x.kalit} value={x.kalit}>{x.nom}</option>)}</select></label>}
        <label className="text-xs text-text-dim">{t('Namuna (belgisi)')}<input className={`${inp} mt-1 block w-full`} value={namuna} maxLength={300} onChange={(e) => setNamuna(e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Namuna soni')}<input inputMode="numeric" className={`${inp} mt-1 block w-full`} value={namunaSoni} onChange={(e) => setNamunaSoni(e.target.value)} /></label>
      </div>
      {tur && natija !== 'nomalum' && (
        <div className="grid gap-2 md:grid-cols-2">{tur.maydonlar.map((m) => (
          <label key={m.kalit} className="text-xs text-text-dim">{m.nom}{m.birlik ? ` (${m.birlik})` : ''}{m.majburiy ? ' *' : ''}
            <input type={m.tur === 'sana' ? 'date' : 'text'} inputMode={m.tur === 'son' ? 'decimal' : undefined} className={`${inp} mt-1 block w-full`} value={qiymat[m.kalit] ?? ''}
              onChange={(e) => setQiymat((x) => ({ ...x, [m.kalit]: e.target.value }))} /></label>))}</div>)}
      <div className="space-y-1">
        <div className="text-xs font-semibold">{t('Natija')} *</div>
        <div className="flex flex-wrap items-center gap-3">{(['mos', 'mos_emas', 'nomalum'] as const).map((n) => (
          <label key={n} className="inline-flex items-center gap-1.5 text-sm"><input type="radio" name="lab-yuk-natija" checked={natija === n} onChange={() => setNatija(n)} />{t(NATIJA_NOMI[n])}</label>))}</div>
        {natija === 'nomalum' && <p className="text-[11px] text-warn" data-testid="nomalum-ogoh">{t('Noma‘lum natija «mos» hisoblanmaydi: akt tasdiqlanmaydi, qayta sinov kerak bo‘ladi.')}</p>}
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        <label className="text-xs text-text-dim">{t('Protokol №')} *<input className={`${inp} mt-1 block w-full`} value={raqam} onChange={(e) => setRaqam(e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Protokol sanasi')}<input type="date" className={`${inp} mt-1 block w-full`} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
        <label className="text-xs text-text-dim md:col-span-3">{t('Xulosa')}{natija && natija !== 'mos' ? ' *' : ''}<textarea className={`${inp} mt-1 block h-14 w-full`} value={xulosa} onChange={(e) => setXulosa(e.target.value)} /></label>
      </div>
      <div className="space-y-1">
        <div className="text-xs font-semibold">{t('Protokol fayli (PDF / skan)')} *</div>
        <input type="file" multiple accept=".pdf,image/*" className="block text-xs" aria-label={t('Protokol fayli')} onChange={(e) => setFayllar(Array.from(e.target.files ?? []))} />
      </div>
      <div className="flex gap-2"><button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void yubor()}>{t('Yuklash va taqdim qilish')}</button><button type="button" className={tugma} onClick={onYopish}>{t('Yopish')}</button></div>
    </div>
  );
}
