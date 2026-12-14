/**
 * KartaLenta.tsx — bitim suhbati: kartalar lentasi + yozish formasi (F7, E10_BITIM_ESHIK.md). A'zo (/admin/bitimlar) ham, hisobsiz mehmon
 * (/bitim-eshik/:token) ham shu komponentni ishlatadi — farqi faqat ruxsat etilgan karta turlarida. Summa yo'q: matn-only kartalar.
 * Ko'rinish/ruxsatni server hal qiladi (RPC); bu yerda tugma faqat qulaylik uchun (menBajaraman).
 */
import { useState } from 'react';
import { KARTA_NOMI, QADAM_NOMI, QADAMLAR, ROL_NOMI, kartaDaraxti, menBajaraman, type Karta, type KartaTuri, type KutilganRol, type QadamKalit, type TomonRol } from '../../lib/bitim/bitim';
import { t } from '../../i18n/til';

export type KartaYozuv = { qadam: QadamKalit; turi: KartaTuri; sarlavha: string; matn: string; kutilgan_rol?: KutilganRol | null; ota_karta_id?: number | null };
type Xatosi = Promise<string | null>;
type Props = {
  kartalar: Karta[]; rol: TomonRol; mehmon?: boolean;
  onAmal: (kartaId: number, amal: 'imzola' | 'korildi') => Xatosi;
  onYoz: (k: KartaYozuv) => Xatosi;
};

function KartaQator({ k, rol, javoblar, band, onAmal, onJavob }: { k: Karta; rol: TomonRol; javoblar: Karta[]; band: boolean; onAmal: Props['onAmal']; onJavob: (id: number) => void }) {
  const kerak = menBajaraman(k, rol);
  return (
    <li data-testid="bitim-karta-qator" data-turi={k.turi} data-holat={k.holat} style={{ border: '1px solid var(--border, #ddd)', borderRadius: 8, padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'baseline' }}>
        <strong>{k.sarlavha}</strong>
        <small>{t(KARTA_NOMI[k.turi])} · {t(QADAM_NOMI[k.qadam])}</small>
        {k.holat === 'bajarildi' && <small data-testid="karta-bajarildi">{k.bajardi_usul === 'havola' ? '◔' : '✓'} {k.bajardi_nom ?? ''}</small>}
        {k.holat === 'bajarildi' && k.bajardi_usul === 'havola' && <small data-testid="karta-tasdiqlanmagan">{t('havola orqali, tasdiqlanmagan')}</small>}
        {k.holat === 'ochiq' && k.kutilgan_rol && <small>{t('Kutilmoqda: {rol}', { rol: t(ROL_NOMI[k.kutilgan_rol]) })}</small>}
      </div>
      {k.matn && <div style={{ whiteSpace: 'pre-wrap' }}>{k.matn}</div>}
      <small>{k.muallif_nom} · {new Date(k.yaratildi).toLocaleString()}</small>
      {javoblar.map((j) => <div key={j.id} style={{ marginLeft: 'var(--space-4)', borderLeft: '2px solid var(--border, #ddd)', paddingLeft: 8 }}><small>{j.muallif_nom}:</small> {j.matn || j.sarlavha}</div>)}
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        {kerak && k.turi === 'imzo' && <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void onAmal(k.id, 'imzola')}>{t('Imzolash')}</button>}
        {kerak && k.turi !== 'imzo' && <button type="button" className="fz-btn" disabled={band} onClick={() => void onAmal(k.id, 'korildi')}>{t('Ko‘rdim')}</button>}
        {k.turi !== 'javob' && <button type="button" className="fz-btn" disabled={band} onClick={() => onJavob(k.id)}>{t('Javob yozish')}</button>}
      </div>
    </li>
  );
}

export function KartaLenta({ kartalar, rol, mehmon, onAmal, onYoz }: Props) {
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const [qadam, setQadam] = useState<QadamKalit>('kelishuv');
  const [turi, setTuri] = useState<KartaTuri>('xabar');
  const [sarlavha, setSarlavha] = useState('');
  const [matn, setMatn] = useState('');
  const [kutilgan, setKutilgan] = useState<KutilganRol | ''>('');
  const [ota, setOta] = useState<number | null>(null);
  const turlar: KartaTuri[] = mehmon ? ['xabar', 'yuklama'] : ['xabar', 'hujjat', 'imzo', 'yuklama'];

  const amal: Props['onAmal'] = async (id, a) => { setBand(true); const e = await onAmal(id, a); setBand(false); setXato(e ?? ''); return e; };
  const yubor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sarlavha.trim() && !ota) return;
    setBand(true);
    const err = await onYoz(ota
      ? { qadam, turi: 'javob', sarlavha: sarlavha.trim() || t('Javob'), matn, ota_karta_id: ota }
      : { qadam, turi, sarlavha: sarlavha.trim(), matn, kutilgan_rol: mehmon ? null : (kutilgan || null) });
    setBand(false); setXato(err ?? '');
    if (!err) { setSarlavha(''); setMatn(''); setOta(null); setKutilgan(''); }
  };
  const daraxt = kartaDaraxti(kartalar);
  return (
    <section data-testid="bitim-suhbat" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      {xato && <div role="alert">{xato}</div>}
      {daraxt.length === 0 && <div data-testid="bitim-suhbat-bosh">{t('Bu bitimda hali karta yo‘q. Birinchi xabar yoki hujjatni yuboring.')}</div>}
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {daraxt.map(({ karta, javoblar }) => <KartaQator key={karta.id} k={karta} rol={rol} javoblar={javoblar} band={band} onAmal={amal} onJavob={(id) => { setOta(id); setTuri('javob'); }} />)}
      </ul>
      <form onSubmit={(e) => void yubor(e)} data-testid="bitim-karta-forma" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {ota && <div>{t('Javob yozilmoqda')} <button type="button" className="fz-btn" onClick={() => setOta(null)}>{t('Bekor')}</button></div>}
        {!ota && (
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <select aria-label={t('Qadam')} value={qadam} onChange={(e) => setQadam(e.target.value as QadamKalit)}>{QADAMLAR.map((q) => <option key={q} value={q}>{t(QADAM_NOMI[q])}</option>)}</select>
            <select aria-label={t('Karta turi')} value={turi} onChange={(e) => setTuri(e.target.value as KartaTuri)}>{turlar.map((x) => <option key={x} value={x}>{t(KARTA_NOMI[x])}</option>)}</select>
            {!mehmon && (
              <select aria-label={t('Kimdan javob kerak')} value={kutilgan} onChange={(e) => setKutilgan(e.target.value as KutilganRol | '')}>
                <option value="">{t('Javob shart emas')}</option>
                {(['buyurtmachi', 'ijrochi', 'nazoratchi'] as KutilganRol[]).map((r) => <option key={r} value={r}>{t(ROL_NOMI[r])}</option>)}
              </select>
            )}
          </div>
        )}
        {!ota && <input aria-label={t('Sarlavha')} placeholder={t('Sarlavha')} value={sarlavha} maxLength={200} onChange={(e) => setSarlavha(e.target.value)} />}
        <textarea aria-label={t('Matn')} placeholder={t('Matn')} value={matn} maxLength={4000} rows={3} onChange={(e) => setMatn(e.target.value)} />
        <div><button type="submit" className="fz-btn fz-btn--primary" disabled={band || (!ota && !sarlavha.trim()) || (turi === 'imzo' && !kutilgan && !ota)}>{t('Yuborish')}</button></div>
      </form>
    </section>
  );
}
