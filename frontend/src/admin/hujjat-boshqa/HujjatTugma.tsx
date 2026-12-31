import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileText, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import '../../umumiy/hujjat/hujjat-korinish.css';
import { hujjatKorinishi, type KorinishVaraq } from '../../lib/hujjat-yozuvchi';
import { HUJJAT_TURLARI, type HujjatKalit } from '../../lib/hujjat-dvigatel';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import type { HujjatNatija, HujjatTayyorla } from '../../lib/hujjat-boshqa/umumiy';
import type { NashrManba } from '../../lib/imzo/nashr';

/**
 * «Hujjat» tugmasi — hodisaning o'z kartasida (≤2 bosish): 1) «Hujjat» 2) oynada ko'rish; yuklab olish — token orqali.
 * Hujjat shu yerda, bosilganda quriladi (mavjud o'quvchilardan; yangi server funksiya yo'q). Etishmagan qiymat — ro'yxat + to'ldiriladigan joyga havola
 * (qayta so'ralmaydi). Yuklab olish FAQAT hujjatTokenBilan: reestrda token kaliti yo'q tur uchun tugma yopiq va sabab ko'rsatiladi.
 */
export function HujjatTugma({ kalit, kid, obyektId, tayyorla, sabab, yorliq, manba }: {
  kalit: HujjatKalit; kid: number; obyektId?: number | null; sabab: string;
  tayyorla: HujjatTayyorla; yorliq?: string;
  /** QR qaysi yozuvga bog'lanadi (masalan smeta o'zgarishi). */
  manba?: NashrManba | null;
}) {
  const [ochiq, setOchiq] = useState(false);
  const [natija, setNatija] = useState<HujjatNatija | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yuk, setYuk] = useState(false);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const oyna = useRef<HTMLDivElement>(null);
  const tur = HUJJAT_TURLARI[kalit];
  const tokenKalit = tur.tokenKalit;

  useEffect(() => {
    if (!ochiq) return;
    let bekor = false;
    setYuk(true); setXato(null); setNatija(null);
    tayyorla().then((n) => { if (!bekor) setNatija(n); }).catch((e: unknown) => { if (!bekor) setXato(e instanceof Error ? e.message : String(e)); }).finally(() => { if (!bekor) setYuk(false); });
    return () => { bekor = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ochiq]);

  useEffect(() => {
    if (!ochiq) return;
    const oldingi = document.activeElement as HTMLElement | null;
    oyna.current?.focus();
    const tugma = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); setOchiq(false); return; }
      if (e.key !== 'Tab' || !oyna.current) return;
      const el = [...oyna.current.querySelectorAll<HTMLElement>('button,a[href],[tabindex]:not([tabindex="-1"])')].filter((x) => !(x as HTMLButtonElement).disabled);
      if (!el.length) return;
      if (e.shiftKey && (document.activeElement === el[0] || document.activeElement === oyna.current)) { e.preventDefault(); el[el.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === el[el.length - 1]) { e.preventDefault(); el[0].focus(); }
    };
    document.addEventListener('keydown', tugma, true);
    return () => { document.removeEventListener('keydown', tugma, true); oldingi?.focus?.(); };
  }, [ochiq]);

  /* Hamma varaq ko'rinadi (qo'shimcha kelishuv + ilova ro'yxati bitta faylda). */
  const varaqlar = useMemo<readonly KorinishVaraq[]>(() => { if (!natija) return []; try { return hujjatKorinishi(natija.bytes); } catch { return []; } }, [natija]);

  async function yuklab() {
    if (!natija || !tokenKalit) return;
    setYuklanmoqda(true);
    try {
      const { bytes, faylNomi } = natija;
      const r = await hujjatTokenBilan({ kompaniyaId: kid, bytes, hujjat: tokenKalit, sabab: sabab.slice(0, 200), obyekt: obyektId ?? null }, () => {
        downloadBlob(new Uint8Array(bytes), faylNomi, undefined, { turi: kalit, obyektId: obyektId ?? null, manba });
      });
      toast(r.xabar, r.ok ? 'ok' : 'danger');
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'danger'); }
    finally { setYuklanmoqda(false); }
  }

  const qatorRender = (q: KorinishVaraq['qatorlar'][number], v: KorinishVaraq) => {
    const joy = new Map(q.kataklar.map((k) => [k.c, k]));
    const cells: React.ReactNode[] = [];
    for (let i = 0; i < v.ustunlar.length;) {
      const col = v.ustunlar[i].c; const k = joy.get(col);
      if (!k) { cells.push(<td key={`${q.r}-${col}`} />); i++; continue; }
      cells.push(<td key={`${q.r}-${col}`} colSpan={k.span} className={`hk-cell align-top ${k.qalin ? 'font-semibold' : ''} ${k.tekis === 'right' ? 'text-right tabular-nums' : k.tekis === 'center' ? 'text-center' : 'text-left'} ${k.formula ? 'hk-formula' : ''}`}>{k.matn}</td>);
      i += k.span;
    }
    const fon = q.turi === 'bolim' ? 'hk-bolim' : q.turi === 'jami' ? 'hk-jami' : q.turi === 'sarlavha' ? 'hk-sarlavha' : '';
    return <tr key={q.r} className={fon}>{cells}</tr>;
  };

  return (
    <>
      <button type="button" onClick={() => setOchiq(true)} className="fz-btn fz-btn--sm" data-testid={`hujjat-tugma-${kalit}`} title={t('Rasmiy hujjatni ko‘rish')}>
        <FileText size={13} aria-hidden="true" /> {yorliq ?? t('Hujjat')}
      </button>
      {ochiq && (
        <div role="dialog" aria-modal="true" aria-label={t(tur.nom)} className="hk-overlay" data-testid="hujjat-oyna">
          <div ref={oyna} tabIndex={-1} className="fz-card hk-dialog">
            <div className="hk-bar">
              <b className="hk-name">{natija?.faylNomi ?? t(tur.nom)}</b>
              <span className="ml-auto" />
              <button type="button" onClick={yuklab} disabled={!natija || !tokenKalit || yuklanmoqda} className="fz-btn fz-btn--sm fz-btn--primary" data-testid="hujjat-yuklab">
                <Download size={13} aria-hidden="true" /> {t('Yuklab olish')}
              </button>
              <button type="button" onClick={() => setOchiq(false)} aria-label={t('Yopish')} className="fz-btn fz-btn--sm fz-btn--icon"><X size={14} /></button>
            </div>
            {!tokenKalit && <p className="fz-note fz-note--warn m-2 text-[12px]" data-testid="hujjat-yuklab-sabab">{t('Yuklab olish hali yoqilmagan: bu hujjat turi uchun token kaliti belgilanmagan. Ko‘rish ochiq.')}</p>}
            {yuk && <p className="m-3 text-[13px] text-text-dim">{t('Hujjat tayyorlanmoqda…')}</p>}
            {xato && <p role="alert" className="fz-note fz-note--warn m-2 text-[12px]">{xato}</p>}
            {natija && natija.yetishmaydi.length > 0 && (
              <div className="fz-note fz-note--warn m-2 text-[12px]" data-testid="hujjat-yetishmaydi">
                <b>{t('To‘ldirilmagan ma’lumotlar')}</b>
                <ul className="mt-1 list-disc pl-5">
                  {natija.yetishmaydi.map((y) => (
                    <li key={y.kalit}>{y.nom}{y.sabab ? `: ${y.sabab}` : ''}{y.joy && y.joy.yol ? <> — <Link to={y.joy.yol} className="underline">{t(y.joy.nom)}</Link></> : null}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="hk-desk">
              {varaqlar.map((varaq, vi) => (
                <div key={vi} className="hk-paper" data-testid="hujjat-varaq">
                  <table className="border-collapse" style={{ tableLayout: 'fixed' }}>
                    <colgroup>{varaq.ustunlar.map((u) => <col key={u.c} style={{ width: Math.round(u.kenglik * 7.2) }} />)}</colgroup>
                    <tbody>{varaq.qatorlar.filter((q) => q.turi !== 'bosh').map((q) => qatorRender(q, varaq))}</tbody>
                  </table>
                </div>
              ))}
              {natija && varaqlar.length === 0 && <p className="hk-empty">{t('Hujjatni ko‘rsatib bo‘lmadi.')}</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
