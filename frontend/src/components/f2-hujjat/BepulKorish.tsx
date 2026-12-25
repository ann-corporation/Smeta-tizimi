/**
 * Rasmiy shaklni EKRANDA bepul ko'rish (egasi qarori 2026-12-25): ko'rish - bepul, yuklab olish (Excel/PDF) - avvalgidek token bilan.
 * Manba - yuklab olinadigan faylni yasaydigan aynan shu quruvchi baytlari, qulflangan aktda esa serverning shu quruvchidan
 * olingan ko'rinish modeli (`varaqlar`). Ikkinchi shablon va ikkinchi formula yo'q.
 * Faqat ekran: yuklab olish tugmasi yo'q, baytlar havolaga chiqarilmaydi, matn nusxalanmaydi, brauzer chop etishida ko'rinmaydi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { t } from '../../i18n/til';
import { hujjatKorinishi, type KorinishQator, type KorinishVaraq } from '../../lib/hujjat-yozuvchi/korinish';
import '../../umumiy/hujjat/hujjat-korinish.css';
import './bepul-korish.css';

const SAHIFA = 400;
/** hk-desk va hk-paper ning ikki yon bo'shlig'i (px, yuqoridan olingan zaxira bilan). */
const CHET = 34;

type Manba = { bytes: Uint8Array; varaqlar?: undefined } | { varaqlar: KorinishVaraq[]; bytes?: undefined };

export function BepulKorish({ bytes, varaqlar: tayyor, sarlavha, onClose }: Manba & { sarlavha: string; onClose: () => void }) {
  const varaqlar = useMemo<KorinishVaraq[]>(() => { try { return tayyor ?? hujjatKorinishi(bytes!); } catch { return []; } }, [bytes, tayyor]);
  const [vi, setVi] = useState(0);
  const [sahifa, setSahifa] = useState(0);
  const oyna = useRef<HTMLDivElement>(null);
  const yop = useRef(onClose);
  yop.current = onClose;
  useEffect(() => {
    const oldingi = document.activeElement as HTMLElement | null;
    oyna.current?.focus();
    const tugma = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); yop.current(); } };
    document.addEventListener('keydown', tugma, true);
    return () => { document.removeEventListener('keydown', tugma, true); oldingi?.focus?.(); };
  }, []);

  const v = varaqlar[vi];
  /* Jadval sarlavhasi boshlanishi: raqamlash qatoridan yuqoriga bo'sh qatorgacha. Raqamlash yo'q (AOSR blanki) - ramkasiz. */
  const jadvalBoshi = useMemo(() => {
    if (!v?.raqamQatori) return null;
    let k = v.qatorlar.findIndex((q) => q.r === v.raqamQatori);
    while (k > 0 && v.qatorlar[k - 1].turi !== 'bosh') k--;
    return v.qatorlar[k]?.r ?? null;
  }, [v]);
  /* Tor ekran (telefon): varaq o'z ramkasida yonga surilmasin - butun varaq kenglikka moslab kichraytiriladi. */
  const stol = useRef<HTMLDivElement>(null);
  const [stolEni, setStolEni] = useState(0);
  useEffect(() => {
    const el = stol.current;
    if (!el) return;
    const olch = () => setStolEni(el.clientWidth);
    olch();
    if (typeof ResizeObserver === 'undefined') return;
    const kuzat = new ResizeObserver(olch);
    kuzat.observe(el);
    return () => kuzat.disconnect();
  }, []);
  const jadvalEni = v ? v.ustunlar.reduce((s, u) => s + Math.round(u.kenglik * 7.2), 0) : 0;
  const masshtab = stolEni > 0 && jadvalEni > 0 ? Math.min(1, (stolEni - CHET) / (jadvalEni + CHET)) : 1;
  const sahifalar = v ? Math.max(1, Math.ceil(v.qatorlar.length / SAHIFA)) : 1;

  const qator = (q: KorinishQator) => {
    const ramka = jadvalBoshi != null && q.r >= jadvalBoshi ? 'hk-cell' : 'bk-cell';
    const joy = new Map(q.kataklar.map((k) => [k.c, k]));
    const kataklar: React.ReactNode[] = [];
    for (let i = 0; i < v.ustunlar.length;) {
      const c = v.ustunlar[i].c;
      const k = joy.get(c);
      if (!k) { kataklar.push(<td key={c} className={ramka} />); i++; continue; }
      kataklar.push(<td key={c} colSpan={k.span} className={`${ramka} align-top ${k.qalin ? 'font-semibold' : ''} ${k.tekis === 'right' ? 'text-right tabular-nums' : k.tekis === 'center' ? 'text-center' : 'text-left'}`}>{k.matn}</td>);
      i += k.span;
    }
    const fon = q.turi === 'bolim' ? 'hk-bolim' : q.turi === 'jami' ? 'hk-jami' : jadvalBoshi != null && q.r >= jadvalBoshi && q.turi === 'sarlavha' ? 'hk-sarlavha' : '';
    return <tr key={q.r} className={fon}>{kataklar}</tr>;
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Ko‘rish nusxasi — QURAI')} className="hk-overlay bk-overlay" data-testid="bepul-korish"
      onCopy={(e) => e.preventDefault()} onCut={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
      <div ref={oyna} tabIndex={-1} className="fz-card hk-dialog">
        <div className="hk-bar">
          <b className="hk-name">{sarlavha}</b>
          <span className="fz-chip" data-testid="bepul-korish-belgi">{t('Ko‘rish nusxasi — QURAI')}</span>
          {varaqlar.length > 1 && varaqlar.map((x, i) => (
            <button key={x.nom} type="button" onClick={() => { setVi(i); setSahifa(0); }} className={`fz-btn fz-btn--sm ${i === vi ? 'fz-btn--primary' : ''}`} aria-pressed={i === vi}>{x.nom}</button>
          ))}
          <button type="button" onClick={onClose} aria-label={t('Yopish')} className="fz-btn fz-btn--sm fz-btn--icon ml-auto"><X size={14} /></button>
        </div>
        <div ref={stol} className="hk-desk">
          {v ? (
            <div className="hk-paper bk-paper" style={masshtab < 1 ? { zoom: masshtab } : undefined}>
              <table className="border-collapse" style={{ tableLayout: 'fixed', width: jadvalEni }}>
                <colgroup>{v.ustunlar.map((u) => <col key={u.c} style={{ width: Math.round(u.kenglik * 7.2) }} />)}</colgroup>
                <tbody>{v.qatorlar.slice(sahifa * SAHIFA, (sahifa + 1) * SAHIFA).map(qator)}</tbody>
              </table>
              <div className="bk-belgi" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <span key={i} data-matn={t('Ko‘rish nusxasi — QURAI')} />)}</div>
            </div>
          ) : <p className="fz-note fz-note--warn">{t('Hujjatni ko‘rsatib bo‘lmadi.')}</p>}
        </div>
        {sahifalar > 1 && (
          <div className="hk-pager">
            <button type="button" disabled={sahifa === 0} onClick={() => setSahifa((p) => p - 1)} className="fz-btn fz-btn--sm">{t('Oldingi')}</button>
            <span>{sahifa + 1} / {sahifalar}</span>
            <button type="button" disabled={sahifa + 1 >= sahifalar} onClick={() => setSahifa((p) => p + 1)} className="fz-btn fz-btn--sm">{t('Keyingi')}</button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
