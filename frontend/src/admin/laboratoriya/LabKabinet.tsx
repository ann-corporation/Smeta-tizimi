/**
 * LabKabinet.tsx — /admin/laboratoriya. Laboratoriya kabineti («PlayStation pult»): BUGUN — kelgan sinov so'rovlari, bitta tugma bilan protokolni to'ldirish.
 * Pudratchi uchun ham shu yerda o'z yuborgan so'rovlari (natija, qayta sinov). Ruxsat serverda (faol aloqa + rol).
 */
import { useEffect, useState } from 'react';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { labObyektlarOl, sorovlarOl, type LabObyekt, type SorovQisqa } from '../../api/t2-lab-sorov';
import { t } from '../../i18n/til';
import { Bolim } from '../zakazchik/tomon-ui';
import { tugma } from '../zakazchik/tomon-yordam';
import { ProtokolForma } from './ProtokolForma';
import { SinovSorovYubor } from './SinovSorovYubor';
import { SorovlarRoyxati } from './SorovlarRoyxati';
import { LabStol } from './LabStol';
import { NamunaNavbat } from './NamunaNavbat';
import { NamunaEslatma } from './NamunaEslatma';
import { LabBugun } from './LabBugun';
import { useLabNavbat } from './useLabNavbat';
import { XatoQayta } from './holat';

type Rejim = 'bugun' | 'kelgan' | 'yuborilgan' | 'stol' | 'namuna';
const REJIM_KALIT = 'qurai-lab-rejim';
/** Sahifa qayta yuklansa tanlangan bo'lim qoladi. */
const eslanganRejim = (): Rejim | null => { try { const v = sessionStorage.getItem(REJIM_KALIT); return v === 'bugun' || v === 'kelgan' || v === 'yuborilgan' || v === 'stol' || v === 'namuna' ? v : null; } catch { return null; } };

export default function LabKabinet() {
  const { joriy, foydalanuvchi } = useKompaniya();
  return joriy?.id ? <Ichi key={joriy.id} joriy={joriy} uid={foydalanuvchi?.id ?? null} /> : <KompaniyaKerak nima="Laboratoriya" />;
}

/** Laborantning kuni «Bugun»dan boshlanadi; boshqalar (nazorat, sifat, pudratchi) uchun bu sahifa so'rovlar ro'yxati. */
const boshRejim = (rol?: string): Rejim => (rol === 'laborant' ? 'bugun' : 'kelgan');

function Ichi({ joriy, uid }: { joriy: { id: number; nom: string; rol?: string }; uid: number | null }) {
  const kompaniyaId = joriy.id;
  const [rejim, setRejim] = useState<Rejim>(() => eslanganRejim() ?? boshRejim(joriy.rol));
  useEffect(() => { try { sessionStorage.setItem(REJIM_KALIT, rejim); } catch { /* ixtiyoriy */ } }, [rejim]);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [yangilash, setYangilash] = useState(0);
  const [obyektlar, setObyektlar] = useState<LabObyekt[]>([]);
  const [obyektFiltr, setObyektFiltr] = useState<number | ''>('');
  const [qayta, setQayta] = useState<SorovQisqa | null>(null);
  const [soni, setSoni] = useState<{ kelgan: number; kechikkan: number; yuborilgan: number } | null>(null);

  const [sanoqXato, setSanoqXato] = useState('');
  useEffect(() => {
    setObyektlar([]); setObyektFiltr('');
    if (!kompaniyaId) return;
    let tirik = true;
    void labObyektlarOl(kompaniyaId).then((r) => { if (tirik && r.ok && Array.isArray(r.natija)) setObyektlar(Array.from(new Map(r.natija.map((o) => [o.obyekt_id, o])).values())); });
    return () => { tirik = false; };
  }, [kompaniyaId]);
  useEffect(() => {
    setSoni(null); // kompaniya almashganda eski sonlar «—» bo'lib turadi (0 emas)
    if (!kompaniyaId) return;
    let tirik = true;
    void Promise.all([sorovlarOl(kompaniyaId, { yonalish: 'kelgan', holat: 'ochiq' }), sorovlarOl(kompaniyaId, { yonalish: 'yuborilgan', holat: 'ochiq' })]).then(([k, y]) => {
      if (!tirik) return;
      if (!k.ok) { setSanoqXato(k.error); return; }   // xato — sonlar «—», 0 emas
      if (!y.ok) { setSanoqXato(y.error); return; }
      setSanoqXato('');
      const kl = k.natija;
      setSoni({ kelgan: kl.length, kechikkan: kl.filter((x) => x.kechikkan).length, yuborilgan: y.natija.length });
      // Faqat bitta yo'nalishda so'rov bo'lsa — shuni ko'rsatamiz (laboratoriya kompaniyasi kelganlarni, pudratchi yuborganlarini).
      if (!kl.length && y.natija.length && joriy.rol !== 'laborant' && (eslanganRejim() ?? 'kelgan') === 'kelgan') setRejim('yuborilgan');
    });
    return () => { tirik = false; };
  }, [kompaniyaId, yangilash, joriy.rol]);

  const tayyor = () => { setYangilash((x) => x + 1); };
  const navbat = useLabNavbat(kompaniyaId, uid, tayyor);
  const sorovda = rejim === 'kelgan' || rejim === 'yuborilgan';
  return (
    <Sahifa sarlavha="Laboratoriya" tavsif="Sinov so‘rovlari: pudratchi so‘raydi → laboratoriya protokolni to‘ldiradi → protokol АОСР va ish qatoriga o‘zi ilova bo‘ladi">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t('Laboratoriya bo‘limlari')}>
          <button type="button" role="tab" aria-selected={rejim === 'bugun'} className={`fz-btn min-h-[44px] ${rejim === 'bugun' ? 'fz-btn--primary' : ''}`} onClick={() => { setRejim('bugun'); setTanlangan(null); setQayta(null); }}>{t('Bugun')}</button>
          <button type="button" role="tab" aria-selected={sorovda} className={`fz-btn min-h-[44px] ${sorovda ? 'fz-btn--primary' : ''}`} onClick={() => setRejim('kelgan')}>{t('So‘rovlar')}</button>
          <button type="button" role="tab" aria-selected={rejim === 'stol'} className={`fz-btn min-h-[44px] ${rejim === 'stol' ? 'fz-btn--primary' : ''}`} onClick={() => { setRejim('stol'); setTanlangan(null); setQayta(null); }}>{t('Laboratoriya stoli')}</button>
          <button type="button" role="tab" aria-selected={rejim === 'namuna'} className={`fz-btn min-h-[44px] ${rejim === 'namuna' ? 'fz-btn--primary' : ''}`} onClick={() => { setRejim('namuna'); setTanlangan(null); setQayta(null); }}>{t('Sinov navbati')}</button>
        </div>
        {rejim !== 'namuna' && rejim !== 'bugun' && <NamunaEslatma kompaniyaId={kompaniyaId} onOchish={() => { setRejim('namuna'); setTanlangan(null); setQayta(null); }} />}
        {rejim === 'bugun' ? <LabBugun kompaniyaId={kompaniyaId} labNom={joriy.nom} uid={uid} navbat={navbat} yangilash={yangilash} onNamuna={() => setRejim('namuna')} onOzgardi={tayyor} />
          : rejim === 'namuna' ? <NamunaNavbat kompaniyaId={kompaniyaId} labNom={joriy.nom} uid={uid} laborant={joriy.rol === 'laborant'} saqla={navbat.saqla} /> : rejim === 'stol' ? <LabStol kompaniyaId={kompaniyaId} uid={uid} labNom={joriy.nom} yangilash={yangilash} /> : (<>
        {sanoqXato && <XatoQayta matn={sanoqXato} qayta={() => { setSanoqXato(''); tayyor(); }} />}
        <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label={t('Bugun')}>
          <button type="button" onClick={() => { setRejim('kelgan'); setTanlangan(null); setQayta(null); }} className={`fz-card p-4 text-left ${rejim === 'kelgan' ? 'ring-2 ring-accent' : ''}`}>
            <div className="text-xs text-text-dim">{t('Bugun: kelgan so‘rovlar')}</div><div className="text-2xl font-semibold tabular-nums">{soni?.kelgan ?? '—'}</div></button>
          <button type="button" onClick={() => { setRejim('kelgan'); setTanlangan(null); }} className="fz-card p-4 text-left">
            <div className="text-xs text-text-dim">{t('Muddati o‘tgan')}</div><div className={`text-2xl font-semibold tabular-nums ${soni?.kechikkan ? 'text-danger' : ''}`}>{soni?.kechikkan ?? '—'}</div></button>
          <button type="button" onClick={() => { setRejim('yuborilgan'); setTanlangan(null); setQayta(null); }} className={`fz-card p-4 text-left ${rejim === 'yuborilgan' ? 'ring-2 ring-accent' : ''}`}>
            <div className="text-xs text-text-dim">{t('Men yuborgan (ochiq)')}</div><div className="text-2xl font-semibold tabular-nums">{soni?.yuborilgan ?? '—'}</div></button>
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
          <Bolim sarlavha={rejim === 'kelgan' ? 'Kelgan so‘rovlar' : 'Yuborgan so‘rovlarim'}>
            {rejim === 'kelgan' && obyektlar.length > 0 && (
              <label className="mb-2 block text-xs text-text-dim">{t('Obyekt bo‘yicha')}
                <select className="fz-input mt-1 block w-full" value={obyektFiltr} onChange={(e) => { setObyektFiltr(e.target.value ? Number(e.target.value) : ''); setTanlangan(null); }} data-testid="lab-obyekt-filtr">
                  <option value="">{t('Barcha obyektlar')}</option>
                  {obyektlar.map((o) => <option key={o.obyekt_id} value={o.obyekt_id}>{o.obyekt_nom}</option>)}
                </select></label>)}
            <SorovlarRoyxati kompaniyaId={kompaniyaId} yonalish={rejim} obyektId={rejim === 'kelgan' && obyektFiltr !== '' ? obyektFiltr : undefined} tanlangan={tanlangan} onTanla={(id) => { setTanlangan(id); setQayta(null); }} yangilash={yangilash}
              onQayta={rejim === 'yuborilgan' ? (s) => { setQayta(s); setTanlangan(null); } : undefined} />
          </Bolim>
          <Bolim sarlavha={qayta ? 'Qayta sinov' : rejim === 'kelgan' ? 'Protokol' : 'So‘rov'}>
            {qayta ? (
              <SinovSorovYubor kompaniyaId={kompaniyaId} kontekst={{ obyektId: qayta.obyekt_id, aosrId: qayta.aosr_id, aosrNom: qayta.aosr_raqam, qatorId: qayta.qator_id, aslSorovId: qayta.id }}
                onYuborildi={() => { setQayta(null); tayyor(); }} onYopish={() => setQayta(null)} />
            ) : tanlangan == null ? <p className="text-sm text-text-dim">{t('Ro‘yxatdan so‘rovni tanlang')}</p> : (
              <>
                <ProtokolForma kompaniyaId={kompaniyaId} uid={uid} id={tanlangan} onTayyor={tayyor} />
                <div className="mt-3"><button type="button" className={tugma} onClick={() => setTanlangan(null)}>{t('Yopish')}</button></div>
              </>
            )}
          </Bolim>
        </div>
        </>)}
      </div>
    </Sahifa>
  );
}
