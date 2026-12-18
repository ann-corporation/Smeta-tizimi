/**
 * Tokenlar sahifasi: «Obuna» bo'limi (egasi 18.12.2026, Claude uslubi). Shaxsiy / Kompaniya, Oylik / Yillik, reja kartalari
 * (narx QQS bilan), «Tanlash» → so'rov (SINOV: superadmin qo'lda tasdiqlaydi), joriy reja va limitlar FOIZDA.
 * Formula, tannarx, token limit soni ko'rsatilmaydi. RPC yo'q/xato (migratsiya hali qo'llanmagan) — bo'lim jimgina yashirinadi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { yangiOperationId } from '../../api/supabase';
import { obunaHolatOl, obunaOzgardi, obunaRejalarOl, obunaSorovYubor, obunaXato, obunaYukOl, sanaQisqa, tiklanishMatni, type LimitOyna, type ObunaDaraja, type ObunaDavr, type ObunaHolat, type ObunaReja, type ObunaRejalar, type ObunaYuk } from '../../api/t2-obuna';
import { qqsBilan, sonMatn } from '../../lib/kvitansiya/qqs';
import { toast } from '../../umumiy/ui/Toast';
import { t, tilLocale } from '../../i18n/til';

/** Narx (QQS siz) → «112 000» (QQS bilan); noma'lum — null. QQS foizi noma'lum bo'lsa narxning o'zi. */
export function narxQqsBilan(som: number | null | undefined, qqsFoiz: number | null | undefined): string | null {
  if (som == null) return null;
  const n = qqsBilan(som, qqsFoiz);
  return sonMatn(n ? n.jami : String(som), tilLocale());
}

function Limit({ nom, o }: { nom: 'soat5' | 'hafta'; o: LimitOyna | null }) {
  if (!o) return null;
  const f = Math.round(o.foiz);
  const v = nom === 'soat5' ? tiklanishMatni(o.tiklanadi) : (sanaQisqa(o.tiklanadi) || tiklanishMatni(o.tiklanadi));
  const matn = nom === 'soat5'
    ? (v ? t('5 soatlik limit — {f}% · {v} da tiklanadi', { f, v }) : t('5 soatlik limit — {f}%', { f }))
    : (v ? t('Haftalik limit — {f}% · {v} da tiklanadi', { f, v }) : t('Haftalik limit — {f}%', { f }));
  return (
    <div className="flex flex-col gap-1" data-testid={`obuna-limit-${nom}`}>
      <span className="text-[13px] text-text">{matn}</span>
      <span className="fz-meter"><span className="fz-meter__t"><i className="fz-meter__shu" style={{ width: `${f}%` }} /></span></span>
    </div>
  );
}

const QOSH_NOM: Record<string, () => string> = {
  azo: () => t('Qo‘shimcha a’zo'), obyekt: () => t('Qo‘shimcha obyekt'), disk_mb: () => t('Qo‘shimcha disk'), sarf: () => t('Qo‘shimcha AI/hujjat sarfi'),
};

function YukKalkulyator({ kid, qqs }: { kid: number; qqs: number | null }) {
  const [y, setY] = useState<ObunaYuk | null>(null);
  useEffect(() => { let tirik = true; void obunaYukOl(kid).then((r) => { if (tirik && r.ok) setY(r.natija); }); return () => { tirik = false; }; }, [kid]);
  if (!y) return null;   // boss/admin emas yoki RPC yo'q — jimgina yashirin
  const somQ = (v: number) => `${narxQqsBilan(v, qqs) ?? ''} ${t('soʻm')}`.trim();
  const qator = (nom: string, k: 'azo' | 'obyekt' | 'disk_mb' | 'oylik_sarf') => (
    <li key={k} className="flex justify-between gap-2" data-testid={`obuna-yuk-${k}`}>
      <span>{nom}</span>
      <span className="tabular-nums">{sonMatn(String(y.yuk[k]), tilLocale())}{y.kvota[k] != null ? ` / ${sonMatn(String(y.kvota[k]), tilLocale())}` : ''}</span>
    </li>
  );
    return (
    <div className="mb-3 flex flex-col gap-2 rounded-lg border border-border p-3" data-testid="obuna-yuk">
      <div className="text-[13px] font-semibold text-text">{t('Sizning yukingiz')}</div>
      <ul className="flex flex-col gap-1 text-[12px] text-text-dim">
        {qator(t('A’zolar'), 'azo')}{qator(t('Obyektlar'), 'obyekt')}{qator(t('Disk, MB'), 'disk_mb')}{qator(t('Oylik sarf, token'), 'oylik_sarf')}
      </ul>
      <div className="flex justify-between text-[12px] text-text-dim"><span>{y.nom} · {t('baza')}</span><span className="tabular-nums">{somQ(y.baza_som)}</span></div>
      {y.qoshimcha.map((q) => (
        <div key={q.ulchov} className="flex justify-between text-[12px] text-text-dim" data-testid={`obuna-yuk-qosh-${q.ulchov}`}>
          <span>{t('{nom}: {n} × {narx}', { nom: QOSH_NOM[q.ulchov]?.() ?? q.nom, n: q.birlik_soni, narx: somQ(q.qadam_som) })}</span><span className="tabular-nums">{somQ(q.som)}</span>
        </div>
      ))}
      <div className="flex items-baseline justify-between text-text" data-testid="obuna-yuk-jami">
        <span className="text-[13px] font-semibold">{t('Oylik narx')}</span>
        <span className="text-lg font-bold tabular-nums">{somQ(y.jami_som)}<span className="ml-1 text-[11px] font-normal text-text-dim">{t('/ oy')}{qqs != null ? ` · ${t('QQS bilan')}` : ''}</span></span>
      </div>
    </div>
  );
}

export function ObunaBolim({ kid }: { kid: number | null }) {
  const [h, setH] = useState<ObunaHolat | null>(null);
  const [rj, setRj] = useState<ObunaRejalar | null>(null);
  const [tugadi, setTugadi] = useState(false);
  const [daraja, setDaraja] = useState<ObunaDaraja>('shaxsiy');
  const [davr, setDavr] = useState<ObunaDavr>('oylik');
  const [orinlar, setOrinlar] = useState('1');
  const [band, setBand] = useState<string | null>(null);
  const opId = useRef(new Map<string, string>());
  const joy = useRef<HTMLElement>(null);

  const yukla = useCallback(async () => {
    if (!kid) return;
    const [a, b] = await Promise.all([obunaHolatOl(kid), obunaRejalarOl(kid)]);
    if (!a.ok || !b.ok) { setH(null); setRj(null); setTugadi(true); return; }
    setH(a.natija); setRj(b.natija); setTugadi(true);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla]);
  useEffect(() => {
    if (rj && typeof window !== 'undefined' && window.location.hash === '#obuna') joy.current?.scrollIntoView?.({ block: 'start' });
  }, [rj]);

  if (!kid || !tugadi || !h || !rj) return null;   // RPC yo'q yoki xato — jimgina yashirin

  const orin = Math.max(1, Math.floor(Number(orinlar) || 1));
  const rejalar = rj.rejalar.filter((r) => r.daraja === daraja);

  async function tanla(r: ObunaReja) {
    if (band) return;
    const son = daraja === 'kompaniya' ? orin : 1;
    const kalit = `${r.kod}:${davr}:${son}`;
    const op = opId.current.get(kalit) ?? yangiOperationId(); opId.current.set(kalit, op);
    setBand(r.kod);
    const natija = await obunaSorovYubor({ kompaniyaId: kid as number, rejaKod: r.kod, davr, orinlar: son, operationId: op });
    setBand(null);
    if (!natija.ok) { toast(obunaXato(natija), 'danger'); return; }
    opId.current.delete(kalit);
    toast(t('So‘rov yuborildi — administrator tasdiqlagach obuna faollashadi.'), 'ok');
    obunaOzgardi();
    await yukla();
  }

  const tab = (a: boolean) => `rounded-lg border px-3 py-1 text-[13px] ${a ? 'border-accent bg-accent/10 text-text' : 'border-border text-text-dim'}`;
  const kutilmoqda = h.sorov && h.sorov.holat === 'kutilmoqda' ? h.sorov : null;

  return (
    <section id="obuna" ref={joy} className="fz-card p-4" aria-label={t('Obuna')} data-testid="obuna-bolim">
      <h2 className="mb-3 text-[14px] font-semibold text-text">{t('Obuna')}</h2>

      {h.obuna && (
        <div className="mb-3 flex flex-col gap-2 rounded-lg border border-border p-3" data-testid="obuna-joriy">
          <div className="text-[13px] text-text"><b>{h.obuna.nom}</b>{sanaQisqa(h.obuna.tugaydi) ? ` · ${t('{v} gacha', { v: sanaQisqa(h.obuna.tugaydi) })}` : ''}</div>
          <Limit nom="soat5" o={h.oyna_5soat} />
          <Limit nom="hafta" o={h.hafta} />
        </div>
      )}
      {kutilmoqda && (
        <p className="fz-note fz-note--info mb-3" data-testid="obuna-sorov-holat">{t('Obuna so‘rovi ko‘rib chiqilmoqda: {reja}', { reja: rj.rejalar.find((r) => r.kod === kutilmoqda.reja_kod)?.nom ?? kutilmoqda.reja_kod })}</p>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t('Daraja')} className="flex gap-1">
          <button type="button" role="tab" aria-selected={daraja === 'shaxsiy'} className={tab(daraja === 'shaxsiy')} onClick={() => setDaraja('shaxsiy')}>{t('Shaxsiy')}</button>
          <button type="button" role="tab" aria-selected={daraja === 'kompaniya'} className={tab(daraja === 'kompaniya')} onClick={() => setDaraja('kompaniya')}>{t('Kompaniya')}</button>
        </div>
        <div role="group" aria-label={t('Davr')} className="ml-auto flex gap-1">
          <button type="button" aria-pressed={davr === 'oylik'} className={tab(davr === 'oylik')} onClick={() => setDavr('oylik')}>{t('Oylik')}</button>
          <button type="button" aria-pressed={davr === 'yillik'} className={tab(davr === 'yillik')} onClick={() => setDavr('yillik')}>{t('Yillik')}</button>
        </div>
      </div>

      {daraja === 'kompaniya' && (
        <label className="mb-3 flex items-center gap-2 text-[12px] text-text-dim">{t('O‘rinlar soni (a’zolar)')}
          <input type="number" min={1} step={1} value={orinlar} onChange={(e) => setOrinlar(e.target.value)} aria-label={t('O‘rinlar soni')}
            className="w-20 rounded-md border border-border bg-surface px-2 py-1.5 text-[13px] text-text outline-none focus:border-accent" />
        </label>
      )}

      {daraja === 'kompaniya' && <YukKalkulyator kid={kid} qqs={rj.qqs_foiz} />}

      {rejalar.length === 0 ? <p className="text-[12px] text-text-mute">{t('Bu daraja uchun reja hozircha yo‘q.')}</p> : (
        <div className="grid gap-2 md:grid-cols-3">
          {rejalar.map((r) => {
            const som = davr === 'yillik' ? r.yillik_som : r.oylik_som;
            const narx = r.narx_belgilandi ? narxQqsBilan(som, rj.qqs_foiz) : null;
            const bepul = r.narx_belgilandi && som === 0;
            const sotiladi = r.narx_belgilandi && !bepul && som != null;
            const joriyMi = h.obuna?.reja_kod === r.kod;
            return (
              <div key={r.kod} className={`flex flex-col gap-2 rounded-lg border p-3 ${joriyMi ? 'border-accent' : 'border-border'}`} data-testid={`obuna-reja-${r.kod}`}>
                <div className="text-[13px] font-semibold text-text">{r.nom}</div>
                {bepul
                  ? <div className="text-lg font-bold text-text" data-testid="obuna-bepul">{t('Bepul')}</div>
                  : narx != null
                      ? <div className="text-lg font-bold tabular-nums text-text">{narx} {t('soʻm')}<span className="ml-1 text-[11px] font-normal text-text-dim">{davr === 'yillik' ? t('/ yil') : t('/ oy')}{rj.qqs_foiz != null ? ` · ${t('QQS bilan')}` : ''}</span></div>
                      : <div className="text-[13px] text-text-dim" data-testid="obuna-narx-yoq">{t('narx tez orada')}</div>}
                {r.tavsif && <div className="text-[12px] text-text-dim">{r.tavsif}</div>}
                {r.imkoniyatlar.length > 0 && <ul className="list-disc pl-4 text-[12px] text-text-dim">{r.imkoniyatlar.map((x) => <li key={x}>{x}</li>)}</ul>}
                {sotiladi && !joriyMi && (
                  <button type="button" className="fz-btn fz-btn--primary mt-auto" disabled={!!band || !!kutilmoqda} onClick={() => void tanla(r)}>
                    {band === r.kod ? t('Yuborilmoqda…') : t('Tanlash')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default ObunaBolim;
