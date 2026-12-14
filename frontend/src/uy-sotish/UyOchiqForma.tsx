/**
 * Xonadon varag'i (bottom sheet) va so'rov formasi — ochiq sahifa. Xaridor: telefon yoki Telegram bilan so'rov qoldiradi
 * (POST /api/uy-ochiq-lid), yoki bevosita qo'ng'iroq / Telegram havolasi. Rozilik majburiy; honeypot `sayt`; Turnstile — sozlangan bo'lsa.
 */
import { useCallback, useRef, useState } from 'react';
import { t } from '../i18n/til';
import { TurnstileVidjet, useTurnstile } from '../components/Turnstile';
import type { Birlik } from '../api/t2-sotuv';
import { telegramHavola, telHavola, type OchiqSnapshot } from '../lib/sotuv/ochiq-korinish';
import { pulMatn, m2Matn } from './korinish';

const kirit = 'h-12 w-full rounded-lg border border-border bg-surface px-3 text-[16px]';
const katta = 'flex min-h-[48px] items-center justify-center rounded-xl px-4 text-[16px] font-semibold';

type Holat = 'tayyor' | 'yuborilmoqda' | 'yuborildi' | 'xato';

export function SorovForma({ slug, birlik, yop }: { slug: string; birlik: Birlik | null; yop?: () => void }) {
  const [ism, setIsm] = useState('');
  const [tel, setTel] = useState('');
  const [usul, setUsul] = useState<'qongiroq' | 'telegram'>('qongiroq');
  const [tg, setTg] = useState('');
  const [rozi, setRozi] = useState(false);
  const [sayt, setSayt] = useState('');
  const [holat, setHolat] = useState<Holat>('tayyor');
  const [xabar, setXabar] = useState('');
  const [band, setBand] = useState(false);
  const op = useRef(crypto.randomUUID());
  const ts = useTurnstile();

  const yubor = useCallback(async () => {
    if (holat === 'yuborilmoqda') return;
    if (ism.trim().length < 2) { setHolat('xato'); setXabar(t('Ismingizni kiriting.')); return; }
    if (tel.replace(/\D/g, '').length < 9) { setHolat('xato'); setXabar(t('Telefon raqamini kiriting.')); return; }
    if (usul === 'telegram' && tg.replace(/^@/, '').trim().length < 4) { setHolat('xato'); setXabar(t('Telegram nomingizni kiriting.')); return; }
    if (!rozi) { setHolat('xato'); setXabar(t('Ma‘lumotlarni qayta ishlashga rozilik bering.')); return; }
    if (ts.yoqilgan && !ts.token) { setHolat('xato'); setXabar(t('Bot tekshiruvidan o‘ting.')); return; }
    setHolat('yuborilmoqda'); setXabar('');
    try {
      const r = await fetch('/api/uy-ochiq-lid', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, ism: ism.trim(), telefon: tel.trim(), usul, telegram: usul === 'telegram' ? tg.trim() : undefined,
          birlik_id: birlik?.id, rozilik: true, sayt, operation_id: op.current, turnstile_token: ts.token ?? undefined }),
      });
      const j = await r.json().catch(() => null) as { ok?: boolean; birlik_band?: boolean; error?: string } | null;
      if (r.ok && j?.ok) { setBand(j.birlik_band === true); setHolat('yuborildi'); return; }
      setHolat('xato'); setXabar(j?.error || t('So‘rov yuborilmadi. Birozdan keyin urinib ko‘ring.'));
      ts.reset();
    } catch { setHolat('xato'); setXabar(t('Aloqa yo‘q. Birozdan keyin urinib ko‘ring.')); }
  }, [holat, ism, tel, usul, tg, rozi, sayt, slug, birlik, ts]);

  if (holat === 'yuborildi') {
    return (
      <div role="status" className="space-y-3 rounded-xl border border-ok/50 bg-ok/10 p-4 text-[15px]">
        <p className="font-semibold">{t('So‘rovingiz qabul qilindi')}</p>
        <p className="text-text-dim">{band ? t('Bu xonadon hozir band. Menejer boshqa variantlarni taklif qiladi.') : t('Menejer tez orada siz bilan bog‘lanadi.')}</p>
        {yop ? <button type="button" onClick={yop} className={`${katta} w-full border border-border`}>{t('Yopish')}</button> : null}
      </div>
    );
  }
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void yubor(); }} noValidate>
      <label className="block text-[13px] text-text-dim">{t('Ismingiz')}
        <input className={kirit} value={ism} onChange={(e) => setIsm(e.target.value)} autoComplete="name" maxLength={100} />
      </label>
      <label className="block text-[13px] text-text-dim">{t('Telefon')}
        <input className={kirit} value={tel} onChange={(e) => setTel(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" maxLength={30} />
      </label>
      <fieldset className="flex gap-2" aria-label={t('Qanday bog‘lanamiz')}>
        {([['qongiroq', t('Qo‘ng‘iroq qiling')], ['telegram', t('Telegramda yozing')]] as const).map(([k, nom]) => (
          <button key={k} type="button" aria-pressed={usul === k} onClick={() => setUsul(k)}
            className={`min-h-[44px] flex-1 rounded-lg border px-2 text-[14px] ${usul === k ? 'border-accent bg-accent/10 font-semibold text-accent' : 'border-border text-text-dim'}`}>{nom}</button>
        ))}
      </fieldset>
      {usul === 'telegram' ? (
        <label className="block text-[13px] text-text-dim">{t('Telegram nomingiz')}
          <input className={kirit} value={tg} onChange={(e) => setTg(e.target.value)} placeholder={t('@username')} autoCapitalize="none" maxLength={40} />
        </label>
      ) : null}
      {/* honeypot: odam ko'rmaydi; bot to'ldirsa so'rov tashlanadi */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', height: 0, overflow: 'hidden' }}>
        <label>{t('Veb-sayt')}<input tabIndex={-1} autoComplete="off" value={sayt} onChange={(e) => setSayt(e.target.value)} /></label>
      </div>
      <label className="flex items-start gap-2 text-[13px] text-text-dim">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={rozi} onChange={(e) => setRozi(e.target.checked)} />
        <span>{t('Ismim va telefonimni sotuvchiga uzatishga va men bilan bog‘lanishga roziman.')}</span>
      </label>
      {ts.yoqilgan ? <TurnstileVidjet onToken={ts.setToken} idRef={ts.idRef} /> : null}
      {holat === 'xato' && xabar ? <p role="alert" className="text-[14px] text-danger">{xabar}</p> : null}
      <button type="submit" disabled={holat === 'yuborilmoqda'} className={`${katta} w-full bg-accent text-white disabled:opacity-60`}>
        {holat === 'yuborilmoqda' ? t('Yuborilmoqda…') : t('So‘rov qoldirish')}
      </button>
    </form>
  );
}

/** Xonadon varag'i: ma'lumot + tezkor aloqa + forma. */
export function BirlikVaraq({ snap, birlik, bino, yop }: { snap: OchiqSnapshot; birlik: Birlik; bino: string; yop: () => void }) {
  const tel = telHavola(snap.loyiha.tel);
  const tg = telegramHavola(snap.loyiha.telegram, t('Salom! {loyiha}, {bino}, {raqam}-xonadon haqida so‘ramoqchiman.', { loyiha: snap.loyiha.nom, bino, raqam: birlik.raqam }));
  const sotilgan = birlik.holat === 'sotilgan'; const bron = birlik.holat === 'bron';
  const [forma, setForma] = useState(false);
  return (
    <div role="dialog" aria-modal="true" aria-label={t('{raqam}-xonadon', { raqam: birlik.raqam })} className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={yop}>
      <div className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-surface p-4 shadow-xl sm:max-w-md sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[20px] font-bold">{t('{raqam}-xonadon', { raqam: birlik.raqam })}</h2>
            <p className="text-[13px] text-text-mute">{bino} · {t('{q}-qavat', { q: birlik.qavat ?? 0 })}{birlik.podyezd ? ` · ${t('{p}-podyezd', { p: birlik.podyezd })}` : ''}</p>
          </div>
          <button type="button" onClick={yop} aria-label={t('Yopish')} className="min-h-[44px] min-w-[44px] rounded-lg border border-border text-[18px]">×</button>
        </div>
        <dl className="mb-3 grid grid-cols-2 gap-2 text-[14px]">
          {birlik.xona_soni != null ? <div><dt className="text-text-mute">{t('Xonalar')}</dt><dd className="font-semibold">{birlik.xona_soni}</dd></div> : null}
          <div><dt className="text-text-mute">{t('Umumiy maydon')}</dt><dd className="font-semibold">{m2Matn(birlik.maydon)}</dd></div>
          {birlik.maydon_yashash != null ? <div><dt className="text-text-mute">{t('Yashash')}</dt><dd>{m2Matn(birlik.maydon_yashash)}</dd></div> : null}
          {birlik.maydon_oshxona != null ? <div><dt className="text-text-mute">{t('Oshxona')}</dt><dd>{m2Matn(birlik.maydon_oshxona)}</dd></div> : null}
          {birlik.maydon_balkon != null ? <div><dt className="text-text-mute">{t('Balkon')}</dt><dd>{m2Matn(birlik.maydon_balkon)}</dd></div> : null}
          {birlik.pardoz ? <div><dt className="text-text-mute">{t('Pardoz')}</dt><dd>{pardozNomi(birlik.pardoz)}</dd></div> : null}
        </dl>
        {sotilgan ? <p className="mb-3 rounded-lg bg-surface-2 p-3 text-[14px] text-text-dim">{t('Sotilgan')}</p> : (
          <div className="mb-3 rounded-xl bg-surface-2 p-3">
            <p className="text-[13px] text-text-mute">{t('1 m² narxi')}</p>
            <p className="text-[20px] font-bold tabular-nums">{birlik.narx_m2 != null ? pulMatn(birlik.narx_m2, birlik.valyuta) : t('Narxni so‘rang')}</p>
            {birlik.narx_jami != null ? (<><p className="mt-1 text-[13px] text-text-mute">{t('Jami')}</p><p className="text-[18px] font-semibold tabular-nums">{pulMatn(birlik.narx_jami, birlik.valyuta)}</p></>) : null}
            {bron ? <p className="mt-2 text-[13px] text-warn">{t('Vaqtincha bron qilingan. Bo‘shashi mumkin — so‘rov qoldiring.')}</p> : null}
          </div>
        )}
        {forma ? <SorovForma slug={snap.loyiha.slug} birlik={birlik} yop={yop} /> : (
          <div className="space-y-2">
            <button type="button" onClick={() => setForma(true)} className={`${katta} w-full bg-accent text-white`}>{sotilgan ? t('Shunga o‘xshash variant so‘rash') : t('So‘rov qoldirish')}</button>
            <div className="flex gap-2">
              {tel ? <a href={tel} className={`${katta} flex-1 border border-border`}>{t('Qo‘ng‘iroq qilish')}</a> : null}
              {tg ? <a href={tg} target="_blank" rel="noopener noreferrer" className={`${katta} flex-1 border border-border`}>{t('Telegram')}</a> : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const pardozNomi = (k: string) => ({ karobka: t('Karobka'), qora: t('Qora suvoq'), oq: t('Oq suvoq'), tamirli: t('Ta‘mirli') } as Record<string, string>)[k] ?? k;
