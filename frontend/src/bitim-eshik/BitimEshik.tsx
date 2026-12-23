/**
 * BitimEshik.tsx — /bitim-eshik/:token — ikkinchi tomon eshigi (F7, E10_BITIM_ESHIK.md). HISOBSIZ: taklif havolasi (yoki Telegram botdan kelgan
 * `#s=<sessiya>` havolasi) orqali odam FAQAT shu bitimning suhbatiga kiradi: nom, tomonlar, holat chizig'i, kartalar. Imzo, javob, ko'rish,
 * o'z ma'lumotini yuborish — bepul. Summa va boshqa bitimlar ko'rinmaydi (server). Keyin kompaniya hisobiga bog'lash mumkin (Bitimlar sahifasida).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { HolatChizigiKorinish } from '../admin/bitim/Bitimlar';
import { KartaLenta, type KartaYozuv } from '../admin/bitim/KartaLenta';
import { TopshirishPanel } from '../admin/bitim/TopshirishPanel';
import { mehmonTopshirishApi } from '../api/t2-uk-topshirish';
import { eshikKarta, eshikKartaAmal, eshikKir, eshikOl, sessiyaOl, sessiyaSaqla, sessiyaTozala } from '../api/t2-bitim-eshik';
import { ROL_NOMI, TUR_NOMI, fragmentSessiya, type EshikKorinish } from '../lib/bitim/bitim';
import { t } from '../i18n/til';
import { QuraiBelgisi } from '../components/brend/QuraiBelgisi';

const BREND = 'QURAI';

export default function BitimEshik() {
  const { token = '' } = useParams();
  const [sessiya, setSessiya] = useState<string | null>(null);
  const [korinish, setKorinish] = useState<EshikKorinish | null>(null);
  const [ism, setIsm] = useState('');
  const [xato, setXato] = useState('');
  const [yuklanmoqda, setYuklanmoqda] = useState(true);

  const yukla = useCallback(async (sir: string): Promise<boolean> => {
    const r = await eshikOl(sir);
    if (r.ok) { setKorinish(r.natija); setXato(''); sessiyaSaqla(token, sir, r.natija.bitim.nom); return true; }
    if (r.code === 'SESSIYA_YOQ') { sessiyaTozala(token); setSessiya(null); setKorinish(null); } else setXato(r.error);
    return false;
  }, [token]);

  useEffect(() => {
    let tirik = true;
    void (async () => {
      const f = fragmentSessiya(window.location.hash);
      if (f) { sessiyaSaqla(token, f); window.history.replaceState(null, '', window.location.pathname); }
      const sir = f ?? sessiyaOl(token);
      if (sir && (await yukla(sir)) && tirik) setSessiya(sir);
      if (tirik) setYuklanmoqda(false);
    })();
    return () => { tirik = false; };
  }, [token, yukla]);

  const topshirishApi = useMemo(() => (sessiya ? mehmonTopshirishApi(sessiya, token) : null), [sessiya, token]);
  const kir = async (e: React.FormEvent) => {
    e.preventDefault();
    setYuklanmoqda(true);
    const r = await eshikKir(token, ism.trim());
    if (!r.ok) { setXato(r.error); setYuklanmoqda(false); return; }
    setSessiya(r.natija.sessiya);
    await yukla(r.natija.sessiya);
    setYuklanmoqda(false);
  };

  const onAmal = async (id: number, a: 'imzola' | 'korildi'): Promise<string | null> => {
    if (!sessiya) return t('Sessiya tugagan. Havolani qayta oching.');
    const r = await eshikKartaAmal(sessiya, id, a);
    if (!r.ok) return r.error;
    await yukla(sessiya); return null;
  };
  const onYoz = async (k: KartaYozuv): Promise<string | null> => {
    if (!sessiya) return t('Sessiya tugagan. Havolani qayta oching.');
    const r = await eshikKarta(sessiya, { qadam: k.qadam, turi: k.turi, sarlavha: k.sarlavha, matn: k.matn, ota_karta_id: k.ota_karta_id ?? undefined });
    if (!r.ok) return r.error;
    await yukla(sessiya); return null;
  };

  const sarlavha = (
    <header style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--border, #ddd)' }}>
      <strong>{BREND}</strong> · {t('Bitim suhbati')}
    </header>
  );

  if (yuklanmoqda) return <div>{sarlavha}<p style={{ padding: 'var(--space-4)' }}>{t('Yuklanmoqda…')}</p></div>;

  if (!korinish || !sessiya) {
    return (
      <div data-testid="bitim-eshik-kirish">
        {sarlavha}
        <form onSubmit={(e) => void kir(e)} style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', maxWidth: 420 }}>
          <p>{t('Sizni bitim suhbatiga taklif qilishdi. Hisob ochish shart emas: ismingizni yozing va davom eting. Bu bepul.')}</p>
          <input aria-label={t('Ismingiz')} placeholder={t('Ismingiz')} value={ism} maxLength={80} onChange={(e) => setIsm(e.target.value)} />
          {xato && <div role="alert">{xato}</div>}
          <button type="submit" className="fz-btn fz-btn--primary" disabled={ism.trim().length < 2}>{t('Suhbatga kirish')}</button>
        </form>
        <QuraiBelgisi manba="taklif" />
      </div>
    );
  }

  const b = korinish.bitim;
  return (
    <div data-testid="bitim-eshik">
      {sarlavha}
      <main style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', maxWidth: 760, margin: '0 auto' }}>
        <section className="fz-card" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <h1 style={{ margin: 0, fontSize: 'var(--text-lg, 1.25rem)' }}>{b.nom}</h1>
          <div>{t(TUR_NOMI[b.turi] ?? b.turi_nom)} · {t('Siz: {rol}', { rol: t(ROL_NOMI[korinish.mehmon.rol]) })} ({korinish.mehmon.ism})</div>
          {b.obyektlar.length > 0 && <div>{t('Obyekt: {nom}', { nom: b.obyektlar.map((o) => o.nom).join(', ') })}</div>}
          <ul data-testid="bitim-tomonlar" style={{ margin: 0 }}>
            {b.tomonlar.map((x, i) => <li key={i}>{t(ROL_NOMI[x.rol])}: {x.nom ?? '—'}{x.ozimiz && <> · {t('siz')}</>}</li>)}
          </ul>
          <HolatChizigiKorinish h={b.holat_chizigi} />
        </section>
        {xato && <div role="alert">{xato}</div>}
        {b.turi === 'uk_topshirish' && topshirishApi && <TopshirishPanel api={topshirishApi} vakilYoq={!b.tomonlar.some((x) => x.rol === 'nazoratchi' && x.holat === 'faol')} />}
        <KartaLenta kartalar={korinish.kartalar} rol={korinish.mehmon.rol} mehmon onAmal={onAmal} onYoz={onYoz} />
        <footer>
          <small>
            {t('Kompaniya hisobingiz bormi yoki ochmoqchimisiz?')}{' '}
            <Link to="/">{t('Tizimga kiring')}</Link>{' '}{t('va «Bitimlar» sahifasida bu suhbatni kompaniyangizga bog‘lang.')}
          </small>
        </footer>
        <QuraiBelgisi manba="taklif" />
      </main>
    </div>
  );
}
