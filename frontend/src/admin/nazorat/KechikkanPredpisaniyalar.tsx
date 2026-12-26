/** Muddati o'tgan predpisaniyalar ro'yxati (eng ko'p kechikkani birinchi) - nazorat uyida. */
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
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    let bekor = false;
    setXato('');
    void murojaatlarOl(kompaniyaId, { yonalish: 'mendan' }).then((r) => {
      if (bekor) return;
      if (!r.ok) { setXato(r.error); return; }
      if (!Array.isArray(r.natija)) { setXato(t('Server javobi noto‘g‘ri')); return; }
      const bugun = bugunToshkent();
      setRoyxat(r.natija.filter((x) => x.turi === 'predpisaniya' && x.kechikkan).sort((a, b) => kechikkanKun(b, bugun) - kechikkanKun(a, bugun) || a.id - b.id));
    });
    return () => { bekor = true; };
  }, [kompaniyaId, urinish]);

  if (xato) return <YuklashXatosi xato={xato} qayta={() => setUrinish((n) => n + 1)} />;
  if (!royxat?.length) return null;
  const bugun = bugunToshkent();
  return (
    <Bolim sarlavha="Muddati o‘tgan predpisaniyalar">
      <ul className="divide-y divide-border" data-testid="kechikkan-pred">
        {royxat.slice(0, KORINADI).map((x) => (
          <li key={x.id}>
            <Link to={`/admin/murojaatlar?yonalish=mendan&id=${x.id}`} className="flex flex-wrap items-center gap-2 py-2 text-[13px] hover:text-accent">
              <span className="fz-chip fz-chip--warn">{kechikkanKun(x, bugun)} {t('kun')}</span>
              <span className="min-w-0 flex-1 break-words font-semibold">{x.sarlavha}</span>
              <span className="text-text-dim">{x.obyekt_nom ?? '—'} · {x.qarshi_nom}</span>
            </Link>
          </li>
        ))}
      </ul>
      {royxat.length > KORINADI && <Link className="text-[12px] text-accent underline" to="/admin/murojaatlar?yonalish=mendan&turi=predpisaniya">{t('Yana {n} ta', { n: royxat.length - KORINADI })}</Link>}
    </Bolim>
  );
}
