/** Qayta tekshiruv kutayotgan va muddati o'tgan predpisaniyalar - nazorat uyida; «Qayta tekshiruv» tekshiruvni oldindan to'ldirib ochadi. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { murojaatlarOl, type MurojaatQisqa } from '../../api/t2-tomon';
import { bugunToshkent } from '../../lib/aosr-sana';
import { kechikkanKun } from '../../lib/nazorat/predpisaniya';
import { t } from '../../i18n/til';
import { Bolim } from '../zakazchik/tomon-ui';
import { YuklashXatosi } from '../zakazchik/YuklashXatosi';

const KORINADI = 10;

export function KechikkanPredpisaniyalar({ kompaniyaId }: { kompaniyaId: number }) {
  const [royxat, setRoyxat] = useState<MurojaatQisqa[] | null>(null);
  const [xato, setXato] = useState('');
  const [qayta, setQayta] = useState<MurojaatQisqa[]>([]);
  const [kritik, setKritik] = useState<MurojaatQisqa[]>([]);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    let bekor = false;
    setXato('');
    void murojaatlarOl(kompaniyaId, {}).then((r) => {
      if (bekor) return;
      if (!r.ok) { setXato(r.error); return; }
      if (!Array.isArray(r.natija)) { setXato(t('Server javobi noto‘g‘ri')); return; }
      const bugun = bugunToshkent();
      setQayta(r.natija.filter((x) => x.turi === 'predpisaniya' && x.holat === 'bajarildi' && !x.menga).sort((a, b) => a.id - b.id));
      /* KRITIK birinchi, keyin eng ko'p kechikkani. Kritik remarklar alohida, eng tepada. */
      setKritik(r.natija.filter((x) => x.turi === 'remark' && x.muhimlik === 'kritik' && x.kechikkan).sort((a, b) => kechikkanKun(b, bugun) - kechikkanKun(a, bugun) || a.id - b.id));
      setRoyxat(r.natija.filter((x) => x.turi === 'predpisaniya' && x.kechikkan)
        .sort((a, b) => Number(b.muhimlik === 'kritik') - Number(a.muhimlik === 'kritik') || kechikkanKun(b, bugun) - kechikkanKun(a, bugun) || a.id - b.id));
    });
    return () => { bekor = true; };
  }, [kompaniyaId, urinish]);

  if (xato) return <YuklashXatosi xato={xato} qayta={() => setUrinish((n) => n + 1)} />;
  if (!royxat?.length && !qayta.length && !kritik.length) return null;
  const bugun = bugunToshkent();
  return (
    <>
    {kritik.length > 0 && (
      <ul className="fz-note fz-note--warn space-y-1" data-testid="kechikkan-kritik">
        {kritik.slice(0, KORINADI).map((x) => (
          <li key={x.id}>
            <Link to={`/admin/murojaatlar?id=${x.id}`} className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="fz-chip fz-chip--warn">{t('Kritik')}</span>
              <span className="min-w-0 flex-1 break-words font-semibold">{x.sarlavha}</span>
              <span>{kechikkanKun(x, bugun)} {t('kun')} · {x.obyekt_nom ?? '—'}</span>
            </Link>
          </li>
        ))}
      </ul>
    )}
    {qayta.length > 0 && (
      <Bolim sarlavha="Qayta tekshiruv kutmoqda">
        <ul className="divide-y divide-border" data-testid="qayta-tekshiruv">
          {qayta.slice(0, KORINADI).map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
              <Link to={`/admin/murojaatlar?yonalish=mendan&id=${x.id}`} className="min-w-0 flex-1 basis-full break-words font-semibold hover:text-accent sm:basis-0">{x.sarlavha}</Link>
              <span className="text-text-dim">{x.obyekt_nom ?? '—'} · {x.qarshi_nom}</span>
              <Link className="fz-btn fz-btn--sm fz-btn--primary ml-auto" to={`/admin/nazorat/tekshiruv?qayta=${x.id}`}>{t('Qayta tekshiruv')}</Link>
            </li>
          ))}
        </ul>
      </Bolim>
    )}
    {!!royxat?.length && <Bolim sarlavha="Muddati o‘tgan predpisaniyalar">
      <ul className="divide-y divide-border" data-testid="kechikkan-pred">
        {royxat.slice(0, KORINADI).map((x) => (
          <li key={x.id}>
            <Link to={`/admin/murojaatlar?id=${x.id}`} className="flex flex-wrap items-center gap-2 py-2 text-[13px] hover:text-accent">
              <span className="fz-chip fz-chip--warn">{kechikkanKun(x, bugun)} {t('kun')}</span>
              {x.muhimlik === 'kritik' && <span className="fz-chip fz-chip--warn">{t('Kritik')}</span>}
              <span className="min-w-0 flex-1 break-words font-semibold">{x.sarlavha}</span>
              <span className="text-text-dim">{x.obyekt_nom ?? '—'} · {x.qarshi_nom}</span>
            </Link>
          </li>
        ))}
      </ul>
      {royxat.length > KORINADI && <Link className="text-[12px] text-accent underline" to="/admin/murojaatlar?turi=predpisaniya">{t('Yana {n} ta', { n: royxat.length - KORINADI })}</Link>}
    </Bolim>}
    </>
  );
}
