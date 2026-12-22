/**
 * Bitimlar.tsx — /admin/bitimlar[?obyekt_id=31][&bitim=12]: obyektdagi O'Z bitimlarim (3-bosqich, E9_BITIM_REESTR.md). FAQAT O'QISH.
 * Egasi 08.12 #1: har kim faqat o'zi tomon bo'lgan bitimni ko'radi — ro'yxat serverdan shunday keladi (bu sahifa filtrlamaydi).
 * Bitim ochilsa: tomonlar, holat chizig'i (kelishuv → ijro → topshirish-qabul → to'lov) va MAVJUD asboblarga havolalar.
 * Summa bu sahifada ko'rsatilmaydi (pul — «Pul» asbobida). Yangi qobiq (frontend/src/qobiq) bu sahifani obyekt tabi sifatida ochishi mumkin.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { bitimlarOl, bitimOl } from '../../api/t2-bitim';
import { IMZO_HOLAT_NOMI, imzoYorligi, tasdiqlanmaganMi } from '../../lib/imzo/imzo-belgi';
import { asbobHavolalari, qadamHolati, QADAM_NOMI, ROL_NOMI, TUR_NOMI, type BitimQator, type BitimTafsilot, type HolatChizigi } from '../../lib/bitim/bitim';
import { t } from '../../i18n/til';
import { BitimSuhbatPanel } from './BitimSuhbatPanel';
import { MehmonDavo } from './MehmonDavo';
import { YangiBitim } from './YangiBitim';
import { KafolatPanel } from './KafolatPanel';
import { TopshirishPanel } from './TopshirishPanel';
import { ZanjirPanel } from './ZanjirPanel';
import { NuqsonSoni } from '../nuqson/NuqsonSoni';
import { hisobliTopshirishApi } from '../../api/t2-uk-topshirish';

const musbat = (v: string | null) => (v && /^[1-9][0-9]{0,15}$/.test(v) ? Number(v) : null);
const BELGI = { bajarildi: '●', joriy: '◐', kutilmoqda: '○' } as const;
const HOLAT_NOMI = { bajarildi: 'bajarildi', joriy: 'hozir shu yerda', kutilmoqda: 'kutilmoqda' } as const;

/** Imzo holati: qoralama / imzolashda / imzolangan; havola orqali imzo — «tasdiqlanmagan» (hisob tasdiqlamagan). */
export function ImzoBelgisiKorinish({ b }: { b: Pick<BitimQator, 'holat' | 'imzo_vaqti' | 'imzo_usul'> }) {
  const yorliq = imzoYorligi(b) ?? (b.holat === 'qoralama' || b.holat === 'imzolashda' ? IMZO_HOLAT_NOMI[b.holat] : null);
  if (!yorliq) return null;
  return <span data-testid="bitim-imzo" data-tasdiqlanmagan={tasdiqlanmaganMi(b) ? '1' : '0'} style={{ fontSize: 12, color: tasdiqlanmaganMi(b) ? 'var(--warn)' : 'var(--text-mute)' }}>{t(yorliq)}</span>;
}

export function HolatChizigiKorinish({ h }: { h: HolatChizigi | null | undefined }) {
  return (
    <ol data-testid="holat-chizigi" style={{ display: 'flex', gap: 'var(--space-3)', listStyle: 'none', padding: 0, margin: 0, flexWrap: 'wrap' }}>
      {qadamHolati(h).map((q) => (
        <li key={q.kalit} data-holat={q.holat} title={t(HOLAT_NOMI[q.holat])} style={{ fontWeight: q.holat === 'joriy' ? 700 : 400 }}>
          {BELGI[q.holat]} {t(QADAM_NOMI[q.kalit])}
        </li>
      ))}
    </ol>
  );
}

function BitimKarta({ b, onOch }: { b: BitimQator; onOch: (id: number) => void }) {
  return (
    <article className="fz-card" data-testid="bitim-karta">
      <div className="fz-card__head">
        <h3 className="fz-card__title">{b.nom}</h3>
        <span>{t(TUR_NOMI[b.turi] ?? b.turi_nom)} · {t(ROL_NOMI[b.mening_rolim])}</span>
      </div>
      <div style={{ padding: 'var(--space-3) var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {b.qarshi_tomon && <div>{t('Qarshi tomon: {nom}', { nom: b.qarshi_tomon })}</div>}
        {b.obyektlar.length > 0 && <div>{t('Obyekt: {nom}', { nom: b.obyektlar.map((o) => o.nom).join(', ') })}</div>}
        <ImzoBelgisiKorinish b={b} />
        <HolatChizigiKorinish h={b.holat_chizigi} />
        <div><button type="button" className="fz-btn fz-btn--primary" onClick={() => onOch(b.id)}>{t('Ochish')}</button></div>
      </div>
    </article>
  );
}

export function BitimTafsilotKorinish({ b }: { b: BitimTafsilot }) {
  const asboblar = asbobHavolalari(b.asboblar ?? []);
  return (
    <section className="fz-card" data-testid="bitim-tafsilot">
      <div className="fz-card__head">
        <h3 className="fz-card__title">{b.nom}</h3>
        <span>{t(TUR_NOMI[b.turi] ?? b.turi_nom)}</span>
      </div>
      <div style={{ padding: 'var(--space-3) var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        <div>
          <strong>{t('Tomonlar')}</strong>
          <ul data-testid="bitim-tomonlar">
            {b.tomonlar.map((x, i) => (
              <li key={i}>
                {t(ROL_NOMI[x.rol])}: {x.nom ?? '—'}
                {x.vakil_qilgan && <> ({x.vakil_qilgan})</>}
                {x.ozimiz && <> · {t('siz')}</>}
                {x.holat === 'kutilmoqda' && <> · {t('hali tizimga kirmagan (havola bilan chaqiriladi)')}</>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <strong>{t('Holat')}</strong>
          <ImzoBelgisiKorinish b={b} />
          <HolatChizigiKorinish h={b.holat_chizigi} />
        </div>
        {asboblar.length > 0 && (
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }} data-testid="bitim-asboblar">
            {asboblar.map((a) => <Link key={a.kalit} className="fz-btn" to={a.yol}>{t(a.nom)}</Link>)}
          </div>
        )}
      </div>
    </section>
  );
}

export default function Bitimlar() {
  const { joriy, superadmin } = useKompaniya();
  const [yangi, setYangi] = useState(false);
  const kompaniyaId = joriy?.id ?? null;
  const [params, setParams] = useSearchParams();
  const obyektId = musbat(params.get('obyekt_id'));
  const tanlangan = musbat(params.get('bitim'));
  const [royxat, setRoyxat] = useState<BitimQator[] | null>(null);
  const [tafsilot, setTafsilot] = useState<BitimTafsilot | null>(null);
  const [xato, setXato] = useState('');
  const [yuklanmoqda, setYuklanmoqda] = useState(false);

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    setYuklanmoqda(true);
    const r = await bitimlarOl(kompaniyaId, obyektId);
    setYuklanmoqda(false);
    if (!r.ok) { setXato(r.error); return; }
    setXato(''); setRoyxat(r.natija);
  }, [kompaniyaId, obyektId]);
  useEffect(() => { void yukla(); }, [yukla]);

  useEffect(() => {
    if (!kompaniyaId || !tanlangan) { setTafsilot(null); return; }
    let tirik = true;
    void bitimOl(kompaniyaId, tanlangan).then((r) => { if (!tirik) return; if (r.ok) setTafsilot(r.natija); else { setTafsilot(null); setXato(r.error); } });
    return () => { tirik = false; };
  }, [kompaniyaId, tanlangan]);

  const topshirishApi = useMemo(() => (kompaniyaId && tanlangan ? hisobliTopshirishApi(kompaniyaId, tanlangan) : null), [kompaniyaId, tanlangan]);
  const och = (id: number) => { const p = new URLSearchParams(params); p.set('bitim', String(id)); setParams(p); };

  if (!kompaniyaId) return <KompaniyaKerak nima="Bitimlar" />;
  return (
    <Sahifa sarlavha={t('Bitimlar')} tavsif={t('Faqat siz tomon bo‘lgan bitimlar: kelishuv → ijro → topshirish-qabul → to‘lov')} onYangila={() => void yukla()} yangilanmoqda={yuklanmoqda}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {xato && (
          <div role="alert">
            {t('Bitimlarni yuklab bo‘lmadi')}: {xato}{' '}
            <button type="button" className="fz-btn" onClick={() => void yukla()}>{t('Qayta urinish')}</button>
          </div>
        )}
        {superadmin && !yangi && <div><button type="button" className="fz-btn fz-btn--primary" data-testid="yangi-bitim-tugma" onClick={() => setYangi(true)}>{t('Yangi bitim')}</button></div>}
        {superadmin && yangi && <YangiBitim kompaniyaId={kompaniyaId} onYopish={() => setYangi(false)} onYaratildi={(id) => { setYangi(false); void yukla(); och(id); }} />}
        {obyektId && <NuqsonSoni kompaniyaId={kompaniyaId} obyektId={obyektId} />}
        {obyektId && <KafolatPanel kompaniyaId={kompaniyaId} obyektId={obyektId} />}
        <MehmonDavo kompaniyaId={kompaniyaId} onBog={(id) => { void yukla(); och(id); }} />
        {tafsilot && <BitimTafsilotKorinish b={tafsilot} />}
        {tafsilot && tafsilot.turi === 'subpudrat' && tafsilot.manba_jadval === 't2_tomon_aloqa' && tafsilot.manba_id > 0 && <ZanjirPanel kompaniyaId={kompaniyaId} aloqaId={tafsilot.manba_id} />}
        {tafsilot && tafsilot.turi === 'uk_topshirish' && topshirishApi && <TopshirishPanel api={topshirishApi} vakilYoq={!tafsilot.tomonlar.some((x) => x.rol === 'nazoratchi' && x.holat === 'faol')} />}
        {tafsilot && tanlangan && <BitimSuhbatPanel kompaniyaId={kompaniyaId} bitimId={tanlangan} tomonlar={tafsilot.tomonlar} superadmin={superadmin} />}
        {royxat && royxat.length === 0 && !xato && <div data-testid="bitim-bosh">{t('Bu yerda siz tomon bo‘lgan bitim hali yo‘q')}</div>}
        {!royxat && !xato && <div>{t('Yuklanmoqda…')}</div>}
        {(royxat ?? []).map((b) => <BitimKarta key={b.id} b={b} onOch={och} />)}
      </div>
    </Sahifa>
  );
}
