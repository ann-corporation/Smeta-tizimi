import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { SABABLAR, SABAB_NOMI, TUR_NOMI } from '../../lib/korrektirovka/matn';
import { nomzodQatori, type QoshAmali } from '../../lib/korrektirovka/turlar';
import type { KorrektirovkaNomzod, Nomzodlar, SababTur } from '../../api/t2-korrektirovka';

const TURLAR = ['qoshimcha', 'oshgan', 'zamena', 'kamaygan'] as const;
const KORSAT = 100;

/** Smeta, fakt va F-2 dan o'zi yig'ilgan nomzodlar + hali hech qayerda yo'q ishni yozish. */
export function KorrektirovkaNomzodlar({ d, qoralamaRaqam, band, onQosh }: {
  d: Nomzodlar; /** Ochiq qoralama raqami: ishlar unga qo'shiladi; yo'q bo'lsa yangisi ochiladi. */
  qoralamaRaqam: string | null; band: boolean; onQosh: QoshAmali;
}) {
  const [tur, setTur] = useState<(typeof TURLAR)[number]>(() => TURLAR.find((x) => (d.soni[x] ?? 0) > 0) ?? 'qoshimcha');
  const [qidiruv, setQidiruv] = useState('');
  const [tanlangan, setTanlangan] = useState<ReadonlySet<number>>(new Set());
  const [yozma, setYozma] = useState(false);
  const koringan = useMemo(() => {
    const q = qidiruv.trim().toLowerCase();
    return d.nomzodlar.filter((x) => x.tur === tur && (!q || `${x.kod ?? ''} ${x.nom ?? ''} ${x.bolim ?? ''}`.toLowerCase().includes(q)));
  }, [d, tur, qidiruv]);
  const tanlanadi = (x: KorrektirovkaNomzod) => x.taklif_hajm != null && Number(x.taklif_hajm) !== 0;
  const belgila = (idlar: number[], on: boolean) => setTanlangan((s) => { const n = new Set(s); idlar.forEach((i) => (on ? n.add(i) : n.delete(i))); return n; });
  const hammasi = koringan.filter(tanlanadi).slice(0, 500);
  const hammasiTanlangan = hammasi.length > 0 && hammasi.every((x) => tanlangan.has(x.qator_id));
  async function qosh() {
    const qs = d.nomzodlar.filter((x) => tanlangan.has(x.qator_id) && tanlanadi(x)).slice(0, 500);
    if (qs.length && await onQosh(qs.map(nomzodQatori))) belgila(qs.map((x) => x.qator_id), false); // 500 tadan ortig'i tanlangan holda qoladi
  }
  const yonalish = qoralamaRaqam ? t('{r} ga qo‘shish', { r: qoralamaRaqam }) : t('Yangi korrektirovkaga qo‘shish');
  return (
    <div className="space-y-2" data-testid="korr-nomzodlar">
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t('Farq turi')}>
        {TURLAR.map((x) => <button key={x} type="button" role="tab" aria-selected={tur === x} className={`fz-btn fz-btn--sm ${tur === x ? 'fz-btn--primary' : ''}`} onClick={() => setTur(x)}>{TUR_NOMI(x)} ({d.soni[x] ?? 0})</button>)}
        <input type="search" className="input h-8 min-w-[160px] flex-1 px-2 text-[12.5px]" value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} placeholder={t('Nomi yoki shifri')} aria-label={t('Nomi yoki shifri')} />
      </div>
      {koringan.length === 0 ? <p className="text-[12px] text-text-mute">{t('Bu turda korrektirovkaga kirmagan ish yo‘q')}</p> : (
        <div className="fz-table-wrap" style={{ maxHeight: 420 }}>
          <table className="fz-table fz-table--karta">
            <thead><tr>
              <th style={{ width: 32 }}><input type="checkbox" aria-label={t('Hammasini tanlash')} checked={hammasiTanlangan} onChange={(e) => belgila(hammasi.map((x) => x.qator_id), e.target.checked)} /></th>
              <th>{t('Ish')}</th><th style={{ textAlign: 'right' }}>{t('Smeta')}</th><th style={{ textAlign: 'right' }}>{t('Fakt')}</th><th style={{ textAlign: 'right' }}>{t('F-2')}</th><th style={{ textAlign: 'right' }}>{t('Farq')}</th><th>{t('Asos')}</th>
            </tr></thead>
            <tbody>
              {koringan.slice(0, KORSAT).map((x) => (
                <tr key={`${x.tur}-${x.qator_id}`}>
                  <td><label className="inline-flex items-center gap-2"><input type="checkbox" aria-label={x.nom ?? String(x.qator_id)} disabled={!tanlanadi(x)} checked={tanlangan.has(x.qator_id)} onChange={(e) => belgila([x.qator_id], e.target.checked)} /></label></td>
                  <td data-label={t('Ish')}><div className="min-w-0 [overflow-wrap:anywhere]">{x.kod && <span className="fz-c-shifr">{x.kod} </span>}{x.nom ?? '—'}
                    {x.bolim && <small className="block text-text-mute">{x.bolim}</small>}{x.asl_nom && <small className="block text-text-mute">{t('o‘rniga')}: {x.asl_nom}</small>}</div></td>
                  <td data-label={t('Smeta')} className="fz-c-num"><FmtN val={x.smeta_hajm} kasr={3} /></td>
                  <td data-label={t('Fakt')} className="fz-c-num"><FmtN val={x.fakt_hajm} kasr={3} /></td>
                  <td data-label={t('F-2')} className="fz-c-num"><FmtN val={x.f2_hajm} kasr={3} /></td>
                  <td data-label={t('Farq')} className="fz-c-num"><b>{tanlanadi(x) ? <><FmtN val={x.taklif_hajm} kasr={3} /> {x.birlik ?? ''}</> : t('hajmi yo‘q')}</b></td>
                  <td data-label={t('Asos')}><div className="min-w-0 text-[11.5px]">{x.sabab || x.hujjat_nom || x.aosr_soni > 0
                    ? <>{x.sabab}{x.hujjat_nom && <small className="block">{x.hujjat_nom}</small>}{x.aosr_soni > 0 && <small className="block text-text-mute">{t('yashirin ish akti: {n}', { n: String(x.aosr_soni) })}</small>}</>
                    : <span className="fz-chip fz-chip--warn">{t('asos yo‘q')}</span>}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(koringan.length > KORSAT || d.cheklandi) && <p className="text-[11.5px] text-text-mute">{t('Birinchi {n} tasi ko‘rsatildi, qolganini qidiruvdan toping. «Hammasini tanlash» ko‘rinmaganlarini ham oladi (500 tagacha).', { n: String(KORSAT) })}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary" disabled={band || tanlangan.size === 0} onClick={() => void qosh()}><Plus aria-hidden="true" />{yonalish} ({tanlangan.size})</button>
        <button type="button" className="fz-btn" aria-expanded={yozma} onClick={() => setYozma((v) => !v)}>{t('Hech qayerda yo‘q ishni yozish')}</button>
      </div>
      {yozma && <YozmaIsh band={band} yorliq={yonalish} onQosh={async (q) => { const ha = await onQosh(q); if (ha) setYozma(false); return ha; }} />}
    </div>
  );
}

function YozmaIsh({ band, yorliq, onQosh }: { band: boolean; yorliq: string; onQosh: QoshAmali }) {
  const [f, setF] = useState({ nom: '', birlik: '', hajm: '', joy: '', sabab: 'loyihada_yoq' as SababTur, asos: '' });
  const hajm = Number(f.hajm.replace(/\s/g, '').replace(',', '.'));
  const tayyor = f.nom.trim() && f.birlik.trim() && Number.isFinite(hajm) && hajm > 0;
  const kir = 'input h-9 w-full px-2 text-[13px]';
  return (
    <form className="fz-panel grid gap-2 sm:grid-cols-2" data-testid="korr-yozma" onSubmit={(e) => { e.preventDefault(); if (tayyor) void onQosh([{ tur: 'yozma', nom: f.nom, birlik: f.birlik, farq_hajm: hajm, joy: f.joy, sabab_tur: f.sabab, asos_matn: f.asos }]); }}>
      <label className="text-[12px] sm:col-span-2">{t('Bajarilgan ish nomi')}<input className={kir} value={f.nom} maxLength={1000} onChange={(e) => setF({ ...f, nom: e.target.value })} /></label>
      <label className="text-[12px]">{t('Birligi')}<input className={kir} value={f.birlik} maxLength={60} onChange={(e) => setF({ ...f, birlik: e.target.value })} /></label>
      <label className="text-[12px]">{t('Hajmi')}<input className={kir} inputMode="decimal" value={f.hajm} onChange={(e) => setF({ ...f, hajm: e.target.value })} /></label>
      <label className="text-[12px]">{t('Joyi (o‘q, qavat, uchastka)')}<input className={kir} value={f.joy} maxLength={300} onChange={(e) => setF({ ...f, joy: e.target.value })} /></label>
      <label className="text-[12px]">{t('Sababi')}<select className={kir} value={f.sabab} onChange={(e) => setF({ ...f, sabab: e.target.value as SababTur })}>{SABABLAR.map((x) => <option key={x} value={x}>{SABAB_NOMI(x)}</option>)}</select></label>
      <label className="text-[12px] sm:col-span-2">{t('Asos: kim aytgan, qaysi hujjat')}<input className={kir} value={f.asos} maxLength={2000} onChange={(e) => setF({ ...f, asos: e.target.value })} /></label>
      <button type="submit" className="fz-btn fz-btn--primary sm:col-span-2" disabled={band || !tayyor}><Plus aria-hidden="true" />{yorliq}</button>
    </form>
  );
}
