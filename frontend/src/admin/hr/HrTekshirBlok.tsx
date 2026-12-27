/**
 * Kadr tekshiruvi (o'qish): tabel bo'shliqlari, qabul qilingan naryad tabelsiz, muddati o'tgan guvohnomalar. Hech narsa yozmaydi.
 * O'qilmagan manba «tekshirilmadi» deb ko'rsatiladi (toza deb emas).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hrOyOl, type HrXodim } from '../../api/t2-hr';
import { naryadlarOl } from '../../api/t2-naryad';
import { davomatOl } from '../../api/t2-maydon';
import { hseKengaytmaOl } from '../../api/t2-hse';
import { davomatsizmi, muddatiOtganlar, tabelBoshliqlari, tabelTekshirNaryadlari, type TabelBoshliq } from '../../lib/hr/tekshir';
import type { NaryadQisqa } from '../../lib/naryad';

type Guv = { kadrId: number; tur: string; amalGacha: string | null; bekor: boolean; otgan: boolean };
type Holat = { bosh: TabelBoshliq[] | null; naryad: NaryadQisqa[] | null; guv: Guv[] | null };

export function HrTekshirBlok({ kid, oy, xodimlar, onTabel }: { kid: number; oy: string; xodimlar: readonly HrXodim[]; onTabel?: () => void }) {
  const [h, setH] = useState<Holat | null>(null);
  useEffect(() => {
    let bekor = false;
    setH(null);
    const bugun = bugunToshkent();
    const bosh = hrOyOl(kid, oy).then((r) => ('kunlar' in r && Array.isArray(r.kunlar) && Array.isArray(r.tabel) && Array.isArray(r.tatillar)
      ? tabelBoshliqlari(xodimlar, r.kunlar, r.tabel, r.tatillar, bugun) : null)).catch(() => null);
    const naryad = naryadlarOl(kid, { limit: 60 }).then(async (r) => {
      if (!r) return null;
      const out: NaryadQisqa[] = [];
      for (const n of tabelTekshirNaryadlari(r, oy.slice(0, 7)).slice(0, 12)) {
        const d = await davomatOl(kid, n.obyekt_id, n.davr_dan as string, n.davr_gacha as string);
        if (!d.ok) return null;
        if (davomatsizmi(d.qatorlar)) out.push(n);
      }
      return out;
    }).catch(() => null);
    const guv = hseKengaytmaOl(kid, null).then((r) => (r.ok ? muddatiOtganlar(r.guvohnomalar, bugun) : null)).catch(() => null);
    void Promise.all([bosh, naryad, guv]).then(([a, b, c]) => { if (!bekor) setH({ bosh: a, naryad: b, guv: c }); });
    return () => { bekor = true; };
  }, [kid, oy, xodimlar]);

  if (!h) return null;
  const ism = (id: number) => xodimlar.find((x) => x.kadr_id === id)?.ism ?? `#${id}`;
  const yoq = [h.bosh == null && t('tabel'), h.naryad == null && t('naryad'), h.guv == null && t('guvohnoma')].filter(Boolean) as string[];
  const toza = !h.bosh?.length && !h.naryad?.length && !h.guv?.length;
  return (
    <section className="fz-card space-y-1.5 p-3 text-[12.5px]" data-testid="hr-tekshir" aria-label={t('Kadr tekshiruvi')}>
      <h3 className="m-0 text-[13px] font-semibold">{t('Kadr tekshiruvi')}</h3>
      {toza && !yoq.length && <p className="m-0 text-text-mute">{t('Tabel bo‘shlig‘i, tabelsiz naryad va muddati o‘tgan guvohnoma topilmadi.')}</p>}
      {!!h.bosh?.length && (
        <details>
          <summary className="cursor-pointer text-warn">{t('Tabelda belgisiz ish kunlari: {n} xodim', { n: h.bosh.length })}</summary>
          <ul className="m-0 pl-4">{h.bosh.slice(0, 30).map((x) => <li key={x.kadr_id}>{x.ism}: {x.kunlar.join(', ')}</li>)}</ul>
          {onTabel && <button type="button" className="fz-btn fz-btn--sm" onClick={onTabel}>{t('Tabelni ochish')}</button>}
        </details>
      )}
      {!!h.naryad?.length && (
        <details>
          <summary className="cursor-pointer text-warn">{t('Qabul qilingan naryad, davomati yo‘q: {n}', { n: h.naryad.length })}</summary>
          <ul className="m-0 pl-4">{h.naryad.map((n) => <li key={n.id}><Link className="underline" to={`/admin/naryad?id=${n.id}`}>{n.raqam}</Link> · {n.usta_nom} · {n.davr_dan} — {n.davr_gacha}</li>)}</ul>
        </details>
      )}
      {!!h.guv?.length && (
        <details>
          <summary className="cursor-pointer text-warn">{t('Guvohnoma muddati o‘tgan yoki tugayapti: {n}', { n: h.guv.length })}</summary>
          <ul className="m-0 pl-4">{h.guv.slice(0, 30).map((g, i) => <li key={i} className={g.otgan ? 'text-danger' : ''}>{ism(g.kadrId)} · {g.tur} · {g.amalGacha}</li>)}</ul>
          <Link className="underline" to="/admin/hr?tab=mehnat&bolim=guvohnoma">{t('Guvohnomalarni ochish')}</Link>
        </details>
      )}
      {!!yoq.length && <p className="m-0 text-text-mute">{t('Tekshirilmadi (ma’lumot o‘qilmadi): {x}', { x: yoq.join(', ') })}</p>}
    </section>
  );
}
