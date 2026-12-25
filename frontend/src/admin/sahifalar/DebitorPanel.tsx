import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { qarzSvodOl } from '../../api/t2-qarzdorlik';
import { debitorJami, debitorOgoh, debitorQatorlar, type DebitorOgoh, type DebitorQator } from '../../lib/qarzdorlik/debitor';
import { avansQismi, qarz, qarzQismi, shartnomaBelgisiz, shartnomaQarzi } from '../../lib/raqam-manba';
import { QabulBelgisiz } from '../../lib/raqam-manba/QabulBelgisiz';
import { useRaqamPanel } from '../../lib/raqam-manba/useRaqamPanel';

const yorliq = 'mb-1 block text-[11px] font-medium uppercase tracking-wide text-text-mute';
const OGOH_MATN: Record<DebitorOgoh, () => string> = {
  f3_yoq: () => t('F2 tasdiqlangan, lekin hisob-faktura (F3) chiqarilmagan'),
  avans: () => t('Ortiqcha to‘lov / avans: biz buyurtmachidan qarzmiz'),
  tolov_yoq: () => t('F3 chiqarilgan, to‘lov hali yo‘q'),
};

function Son({ v }: { v: number | null }) {
  return v == null ? <span className="text-text-mute" title={t('Noma‘lum')}>—</span> : <span className="tabular-nums"><FmtN val={v} /></span>;
}

/** Qarz katagi: F-3 sotuvi yo'q bo'lsa «noma'lum (F-3 sotuvi yo'q)» — 0 ham, manfiy son ham ko'rsatilmaydi (Q-Z1). */
function QarzKatak({ x }: { x: Pick<DebitorQator, 'qarz' | 'qarz_sabab'> }) {
  if (x.qarz == null && x.qarz_sabab === 'F3_YOQ') {
    return <span data-testid="qarz-nomalum" className="text-text-mute">{t('noma‘lum')}<span className="ml-1 text-[10.5px] font-normal">({t('F-3 sotuvi yo‘q')})</span></span>;
  }
  return <Son v={x.qarz} />;
}

/** Rahbar paneli bilan bir xil qarz (ishorali); manfiy — avans. */
function PanelQarz({ q }: { q: number | null }) {
  if (q != null && q < 0) return <span className="text-warn">{t('avans / ortiqcha to‘lov')} <Son v={avansQismi(q)} /></span>;
  return <Son v={qarzQismi(q)} />;
}

/** Buyurtmachi bizga qarzi (debitor) — mavjud Qarzdorlik sahifasi ichida; yangi menyu yo‘q. Hisob bazada (qarz_svod_v1). */
export function DebitorPanel({ kid }: { kid: number }) {
  const [q, setQ] = useState<DebitorQator[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  useEffect(() => {
    let bekor = false;
    void qarzSvodOl(kid).then((r) => { if (bekor) return; if (r.ok) { setQ(debitorQatorlar(r.qatorlar)); setXato(null); } else setXato(r.error); });
    return () => { bekor = true; };
  }, [kid]);
  const jami = useMemo(() => debitorJami(q ?? []), [q]);
  const panel = useRaqamPanel(kid).p;
  if (xato) return <p role="status" className="text-[12px] text-text-mute">{t('Buyurtmachi qarzi: {xato}', { xato })}</p>;
  if (!q || q.length === 0) return null;
  return (
    <details open className="fz-panel text-[12.5px]" aria-label={t('Buyurtmachi qarzi')}>
      <summary className="cursor-pointer text-[13px] font-semibold">{panel ? t('Buyurtmachi bizga qarzi (qabul qilingan F2 − to‘lov)') : t('Buyurtmachi bizga qarzi (F3 − to‘lov)')}</summary>
      <p className="mt-1 text-[11px] text-text-mute">{t('Summalar QQS bilan (F3, to‘lov). F2 — tasdiqlangan, ustamasiz, QQS siz; qarzdan ayirilmaydi.')}</p>
      {panel && <p className="text-[11px] text-text-mute">{t('«Qarz» — Rahbar paneli bilan bir xil: qabul qilingan F2 − to‘lovlar.')}</p>}
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div><span className={yorliq}>{t('Shartnoma summasi')}</span><Son v={jami.shartnoma} /></div>
        <div><span className={yorliq}>{t('F2 (ustamasiz)')}</span><Son v={jami.f2} /></div>
        <div><span className={yorliq}>{t('F3 (hisob-faktura)')}</span><Son v={jami.f3} /></div>
        <div><span className={yorliq}>{t('To‘langan')}</span><Son v={jami.tolangan} /></div>
        <div><span className={yorliq}>{t('Qarz')}</span><b>{panel ? <PanelQarz q={qarz(panel).qiymat} /> : <Son v={jami.qarz} />}</b>{panel && qarz(panel).asos === 'belgisiz' && <QabulBelgisiz />}</div>
      </div>
      {!panel && jami.qarzNomalum > 0 && <p className="mt-1 text-[11px] text-text-mute">{t('{n} ta shartnomada qarz noma‘lum — jamiga kirmagan.', { n: jami.qarzNomalum })}</p>}
      {!panel && jami.qarzF3Yoq > 0 && <p className="mt-1 text-[11px] text-text-mute">{t('{n} tasida F-3 sotuvi yo‘q: to‘lov ko‘rinadi, qarz esa F-3 chiqarilgach hisoblanadi.', { n: jami.qarzF3Yoq })}</p>}
      <div className="mt-2 max-h-[70vh] overflow-auto">
        <table className="w-full min-w-[820px] text-[12px]" aria-label={t('Buyurtmachi qarzi ro‘yxati')}>
          <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
            <th className="px-2 py-1">{t('Buyurtmachi')}</th><th className="px-2 py-1">{t('Shartnoma')}</th>
            <th className="px-2 py-1 text-right">{t('F2 (ustamasiz)')}</th><th className="px-2 py-1 text-right">{t('F3 (hisob-faktura)')}</th>
            <th className="px-2 py-1 text-right">{t('To‘langan')}</th><th className="px-2 py-1 text-right">{t('Qarz')}</th><th className="px-2 py-1" />
          </tr></thead>
          <tbody>
            {q.map((x) => (
              <tr key={x.shartnoma_id} className="border-t border-border/60">
                <td className="px-2 py-1 font-medium">{x.kontragent ?? '—'}</td><td className="px-2 py-1">{x.raqam ?? '—'}</td>
                <td className="px-2 py-1 text-right"><Son v={x.f2_nakrutkasiz} /></td><td className="px-2 py-1 text-right"><Son v={x.f3_sotuv} /></td>
                <td className="px-2 py-1 text-right"><Son v={x.tolangan} /></td><td className="px-2 py-1 text-right"><b>{panel ? <PanelQarz q={shartnomaQarzi(panel, x.shartnoma_id)} /> : <QarzKatak x={x} />}</b>{panel && shartnomaBelgisiz(panel, x.shartnoma_id) && <QabulBelgisiz amal={false} />}</td>
                <td className="px-2 py-1"><span className="flex flex-wrap gap-1">{debitorOgoh(x).map((o) => (
                  <span key={o} className="inline-flex items-center gap-0.5 rounded bg-warn/15 px-1 text-[10.5px] text-warn"><AlertTriangle size={11} />{OGOH_MATN[o]()}</span>))}</span></td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </details>
  );
}