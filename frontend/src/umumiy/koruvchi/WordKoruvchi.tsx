/** DOCX — sahifaga o'xshash o'qish ko'rinishi (oq varaq). Tor ekranda matn ekranga qayta joylashadi. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { t } from '../../i18n/til';
import { Holat, Masshtab } from './Asboblar';
import { useIshora } from './ishora';
import { ishchida } from './ishchi';
import { natijaOl } from './kesh';
import type { RendererProps } from './renderer';
import { chegarala } from './virtual';
import type { WordBlok, WordBolak, WordHujjat } from './word-model';

function Bolak({ b, urllar }: { b: WordBolak; urllar: Array<string | null> }) {
  if (b.tur === 'uzilish') return <br />;
  if (b.tur === 'rasm') {
    const u = urllar[b.i];
    return u ? <img src={u} alt={t('Hujjatdagi rasm')} style={{ width: b.w || undefined, aspectRatio: b.w && b.h ? `${b.w} / ${b.h}` : undefined, maxWidth: '100%' }} />
      : <span className="kv-word__yoq">[{t('rasm ko‘rsatilmadi')}]</span>;
  }
  const s: CSSProperties = {
    fontWeight: b.q ? 700 : undefined, fontStyle: b.k ? 'italic' : undefined, fontSize: b.olcham ? `${b.olcham}pt` : undefined, color: b.rang,
    textDecoration: [b.c && 'underline', b.ch && 'line-through'].filter(Boolean).join(' ') || undefined,
    verticalAlign: b.ust, background: b.fon ? '#fff3a0' : undefined,
  };
  return <span style={s}>{b.m}</span>;
}

function Blok({ b, urllar }: { b: WordBlok; urllar: Array<string | null> }) {
  if (b.tur === 'sahifa') return <hr className="kv-word__sahifa" />;
  if (b.tur === 'jadval') {
    const jami = b.kengliklar.reduce((a, x) => a + x, 0);
    return (
      <div className="kv-word__jadval">
        <table style={{ width: jami ? Math.min(jami, 4000) : '100%' }}>
          {jami > 0 && <colgroup>{b.kengliklar.map((w, i) => <col key={i} style={{ width: `${(w / jami) * 100}%` }} />)}</colgroup>}
          <tbody>{b.qatorlar.map((q, i) => (
            <tr key={i}>{q.map((k, j) => <td key={j} colSpan={k.cs} rowSpan={k.rs} style={{ background: k.fon }}>{k.bloklar.map((x, n) => <Blok key={n} b={x} urllar={urllar} />)}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
    );
  }
  const Teg = (b.sarlavha ? `h${b.sarlavha}` : 'p') as 'p' | 'h1';
  return (
    <Teg style={{ textAlign: b.tekis, marginLeft: b.chap, textIndent: b.birinchi, marginTop: b.oldin, marginBottom: b.keyin }}>
      {b.belgi !== undefined && b.belgi !== '' && <span className="kv-word__belgi">{b.belgi}</span>}
      {b.bolaklar.length ? b.bolaklar.map((x, i) => <Bolak key={i} b={x} urllar={urllar} />) : <br />}
    </Teg>
  );
}

export default function WordKoruvchi({ yozuv, onXato }: RendererProps) {
  const [h, setH] = useState<WordHujjat | null>(null);
  const [koef, setKoef] = useState(1);
  const oyna = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let bekor = false;
    void natijaOl(yozuv, () => ishchida(
      () => new Worker(new URL('./word.worker.ts', import.meta.url), { type: 'module' }),
      { bayt: yozuv.bayt },
      async () => (await import('./word-model')).wordModel(yozuv.bayt),
    )).then((x) => { if (!bekor) setH(x); }, () => { if (!bekor) onXato(t('Word faylni o‘qib bo‘lmadi: fayl shikastlangan yoki parollangan.')); });
    return () => { bekor = true; };
  }, [yozuv, onXato]);

  const urllar = useMemo(() => (h?.rasmlar ?? []).map((r) => (r.bayt ? URL.createObjectURL(new Blob([r.bayt as BlobPart], { type: r.mime })) : null)), [h]);
  useEffect(() => () => { for (const u of urllar) if (u) URL.revokeObjectURL(u); }, [urllar]);
  const kattalashtir = (n: number) => setKoef((k) => chegarala(k * n, 0.5, 3));
  useIshora(oyna, { onKatta: kattalashtir, ctrlKerak: true }, !!h);

  if (!h) return <Holat>{t('Hujjat o‘qilmoqda…')}</Holat>;
  return (
    <>
      <div className="kv-asbob" role="toolbar" aria-label={t('Hujjat asboblari')}>
        <Masshtab qiymat={koef} onKatta={kattalashtir} onAsl={() => setKoef(1)} aslNom={t('Asl o‘lcham')} />
      </div>
      <div ref={oyna} className="kv-maydon kv-maydon--word" tabIndex={0} aria-label={t('Hujjat matni')}>
        <article className="kv-word" data-matn="" style={{ maxWidth: h.sahifa.w, zoom: koef, '--kv-chap': `${h.sahifa.chap}px`, '--kv-ong': `${h.sahifa.ong}px`, '--kv-ust': `${h.sahifa.ust}px` } as CSSProperties}>
          {h.bloklar.map((b, i) => <Blok key={i} b={b} urllar={urllar} />)}
        </article>
        {h.kesilgan && <p className="kv-ogoh">{t('Juda katta hujjat: hammasi ko‘rsatilmadi. To‘liq ko‘rish uchun faylni yuklab oling.')}</p>}
      </div>
    </>
  );
}
