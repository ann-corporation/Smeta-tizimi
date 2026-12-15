/**
 * TopshirishPanel.tsx — UK (boshqaruv kompaniyasi) ga topshirish dalolatnomasi, chek-list va kafolat davridagi nuqsonlar.
 * Bitta panel ikki kanalda: hisobli kompaniya (/api/bitim) va taklif havolasi mehmoni (/api/bitim-eshik) — `api` orqali. Ko'rinish/ruxsat serverda;
 * tugmalar faqat qulaylik uchun (lib/bitim/uk-topshirish.ts qoidalari bazadagi bilan bir xil). Pul yo'q.
 */
import { useCallback, useEffect, useState } from 'react';
import type { Amalga, TopshirishApi } from '../../api/t2-uk-topshirish';
import {
  BAND_HOLAT_NOMI, GURUH_NOMI, NUQSON_HOLAT_NOMI, TARAF_NOMI, TOPSHIRISH_NOMI, bandGuruhlari, chekListTayyor, nuqsonOtishlari, qolganKun, topshirishAmallari,
  type BandHolat, type Nuqson, type NuqsonHolat, type Taraf, type TopshirishKorinish,
} from '../../lib/bitim/uk-topshirish';
import { t } from '../../i18n/til';

const TARAFLAR: Taraf[] = ['buyurtmachi', 'ijrochi', 'nazoratchi'];

export function TopshirishPanel({ api, vakilYoq = true }: { api: TopshirishApi; vakilYoq?: boolean }) {
  const [k, setK] = useState<TopshirishKorinish | null>(null);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const [rad, setRad] = useState('');
  const [yangiBand, setYangiBand] = useState('');
  const [oy, setOy] = useState('24');
  const [nSarlavha, setNSarlavha] = useState('');
  const [nTavsif, setNTavsif] = useState('');
  const [nMuddat, setNMuddat] = useState('');
  const [nMasul, setNMasul] = useState<Taraf>('buyurtmachi');

  const yukla = useCallback(async () => {
    const r = await api.ol();
    if (r.ok) { setK(r.natija); setXato(''); } else setXato(r.error);
  }, [api]);
  useEffect(() => { void yukla(); }, [yukla]);

  /** Bitta yozuvchi amal: band bo'lganda takror bosilmaydi, natijadan keyin qayta yuklanadi. */
  const amal = async (f: Amalga) => {
    if (band) return false;
    setBand(true);
    const r = await f();
    setBand(false);
    if (!r.ok) { setXato((r as { error: string }).error); return false; }
    setXato(''); await yukla(); return true;
  };

  if (!k) return <section className="fz-card" data-testid="topshirish-panel" style={{ padding: 'var(--space-4)' }}>{xato ? <div role="alert">{xato}</div> : t('Yuklanmoqda…')}</section>;
  const taraf = k.mening_tomonim;
  const d = k.topshirish;
  const ochiqHolatda = (h: string) => t(TOPSHIRISH_NOMI[h as keyof typeof TOPSHIRISH_NOMI] ?? h);

  return (
    <section className="fz-card" data-testid="topshirish-panel" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <h3 className="fz-card__title">{t('UK ga topshirish')}</h3>
      {xato && <div role="alert">{xato}</div>}

      {!d && (
        <div data-testid="topshirish-yoq">
          <p>{t('Topshirish dalolatnomasi hali yaratilmagan.')}</p>
          {api.yarat && taraf === 'buyurtmachi' && (
            <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
              <label>{t('Kafolat muddati (oy)')}{' '}<input type="number" min={0} max={120} value={oy} onChange={(e) => setOy(e.target.value)} style={{ width: 80 }} /></label>
              <button type="button" className="fz-btn fz-btn--primary" disabled={band} data-testid="topshirish-yarat"
                onClick={() => void amal(() => api.yarat!({ kafolat_oy: Number(oy) }))}>{t('Dalolatnoma yaratish')}</button>
            </div>
          )}
        </div>
      )}

      {d && (() => {
        const a = topshirishAmallari(d, taraf);
        const sana = (x: string | null) => (x ? x.slice(0, 10) : '—');
        const tayyor = chekListTayyor(d.bandlar);
        return (
          <>
            <div data-testid="topshirish-holat">
              <strong>{ochiqHolatda(d.holat)}</strong> · {t('Siz: {rol}', { rol: t(TARAF_NOMI[taraf]) })}
              {d.kafolat_tugash && <> · {t('Kafolat tugaydi: {sana}', { sana: sana(d.kafolat_tugash) })}</>}
              {d.qaror_nom && <> · {d.qaror_nom}{d.qaror_usul === 'havola' ? ` (${t('havola orqali')})` : ''}</>}
            </div>
            {d.holat === 'rad' && d.qaror_izoh && <div role="status">{t('Rad etish sababi')}: {d.qaror_izoh}</div>}

            <div>
              <h4>{t('Chek-list')} ({tayyor.jami - tayyor.ochiq}/{tayyor.jami})</h4>
              {bandGuruhlari(d.bandlar).map((g) => (
                <fieldset key={g.guruh} style={{ border: 0, padding: 0 }}>
                  <legend>{t(GURUH_NOMI[g.guruh])}</legend>
                  {g.bandlar.map((b) => (
                    <div key={b.id} data-testid="topshirish-band" style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                      <span style={{ flex: 1 }}>{b.nom}{b.qiymat ? `: ${b.qiymat}` : ''}</span>
                      {a.bandTahrir ? (
                        <select aria-label={b.nom} value={b.holat} disabled={band}
                          onChange={(e) => void amal(() => api.band({ band_id: b.id, holat: e.target.value as BandHolat }))}>
                          {(['kutilmoqda', 'topshirildi', 'yoq'] as BandHolat[]).map((h) => <option key={h} value={h}>{t(BAND_HOLAT_NOMI[h])}</option>)}
                        </select>
                      ) : <span>{t(BAND_HOLAT_NOMI[b.holat])}</span>}
                    </div>
                  ))}
                </fieldset>
              ))}
              {a.bandQosh && (
                <form style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}
                  onSubmit={(e) => { e.preventDefault(); const nom = yangiBand.trim(); if (nom) void amal(() => api.band({ guruh: 'hujjat', nom })).then((ok) => { if (ok) setYangiBand(''); }); }}>
                  <input aria-label={t('Band nomi')} placeholder={t('Band nomi')} value={yangiBand} maxLength={120} onChange={(e) => setYangiBand(e.target.value)} />
                  <button type="submit" className="fz-btn" disabled={band || !yangiBand.trim()}>{t('Qoʻshish')}</button>
                </form>
              )}
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
              {a.yuborish && <button type="button" className="fz-btn fz-btn--primary" disabled={band} data-testid="topshirish-yubor"
                onClick={() => void amal(() => api.otish('yuborildi', null, d.versiya))}>{t('UK ga yuborish')}</button>}
              {a.qabul && <button type="button" className="fz-btn fz-btn--primary" disabled={band} data-testid="topshirish-qabul"
                onClick={() => void amal(() => api.otish('qabul', null, d.versiya))}>{t('Qabul qilish')}</button>}
              {a.rad && (
                <>
                  <input aria-label={t('Rad etish sababi')} placeholder={t('Rad etish sababi')} value={rad} maxLength={500} onChange={(e) => setRad(e.target.value)} />
                  <button type="button" className="fz-btn" disabled={band || rad.trim().length < 3} data-testid="topshirish-rad"
                    onClick={() => void amal(() => api.otish('rad', rad.trim(), d.versiya)).then((ok) => { if (ok) setRad(''); })}>{t('Rad etish')}</button>
                </>
              )}
            </div>

            <div>
              <h4>{t('Nuqsonlar')} ({d.nuqsonlar.length})</h4>
              {d.nuqsonlar.length === 0 && <div data-testid="nuqson-bosh">{t('Nuqson yoʻq')}</div>}
              {d.nuqsonlar.map((n: Nuqson) => {
                const kun = qolganKun(n.muddat);
                const otish = nuqsonOtishlari(n, taraf, vakilYoq);
                return (
                  <div key={n.id} data-testid="nuqson-qator" style={{ borderTop: '1px solid var(--border, #ddd)', padding: 'var(--space-2) 0' }}>
                    <strong>{n.sarlavha}</strong> · {t(NUQSON_HOLAT_NOMI[n.holat])}
                    <div>
                      {t('Muddat: {sana}', { sana: sana(n.muddat) })}
                      {n.kechikkan && n.holat !== 'tasdiqlandi' && n.holat !== 'bekor' && <> · <span role="status">{t('Muddati {n} kun oʻtgan', { n: String(Math.abs(kun)) })}</span></>}
                      {' · '}{t('Mas’ul: {nom}', { nom: n.masul_nom || t(TARAF_NOMI[n.masul_tomon]) })}
                      {' · '}{t('Bildirdi: {nom}', { nom: n.bildirgan_nom })}
                    </div>
                    {n.tavsif && <div>{n.tavsif}</div>}
                    <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                      {otish.map((h: NuqsonHolat) => (
                        <button key={h} type="button" className="fz-btn" disabled={band} data-testid={`nuqson-${h}`}
                          onClick={() => void amal(() => api.nuqsonOtish(n.id, h, null, n.versiya))}>{t(NUQSON_HOLAT_NOMI[h])}</button>
                      ))}
                    </div>
                  </div>
                );
              })}
              {d.holat === 'qabul' && d.kafolat_davomida && (
                <form data-testid="nuqson-forma" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!nSarlavha.trim() || !nMuddat) return;
                    void amal(() => api.nuqsonYoz({ sarlavha: nSarlavha.trim(), tavsif: nTavsif.trim() || undefined, muddat: nMuddat, masul_tomon: nMasul }))
                      .then((ok) => { if (ok) { setNSarlavha(''); setNTavsif(''); setNMuddat(''); } });
                  }}>
                  <h4>{t('Nuqson yozish')}</h4>
                  <input aria-label={t('Sarlavha')} placeholder={t('Sarlavha')} value={nSarlavha} maxLength={200} onChange={(e) => setNSarlavha(e.target.value)} />
                  <textarea aria-label={t('Tavsif')} placeholder={t('Tavsif')} value={nTavsif} maxLength={2000} onChange={(e) => setNTavsif(e.target.value)} />
                  <label>{t('Bartaraf etish muddati')}{' '}<input type="date" value={nMuddat} onChange={(e) => setNMuddat(e.target.value)} /></label>
                  <label>{t('Mas’ul tomon')}{' '}
                    <select value={nMasul} onChange={(e) => setNMasul(e.target.value as Taraf)}>
                      {TARAFLAR.map((x) => <option key={x} value={x}>{t(TARAF_NOMI[x])}</option>)}
                    </select>
                  </label>
                  <div><button type="submit" className="fz-btn fz-btn--primary" disabled={band || !nSarlavha.trim() || !nMuddat}>{t('Nuqson yozish')}</button></div>
                </form>
              )}
              {d.holat === 'qabul' && !d.kafolat_davomida && <div>{t('Kafolat davri tugagan — yangi nuqson yozib boʻlmaydi.')}</div>}
            </div>
          </>
        );
      })()}
    </section>
  );
}
