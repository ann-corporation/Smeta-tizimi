/**
 * AI muhandis (egasi 05.12): tizimni o'zi kuzatadi — xatolar, sekin AI/SQL, baza hajmi, fon ishlari — va
 * «muammo → sabab → taklif → taxminiy foyda» ko'rinishida ko'rsatadi. PR1: faqat o'qish. Kod o'zgarishi faqat
 * issue taklifi matni (nusxa olinadi, egasi o'zi ochadi); push/deploy/prod yozuvi/sir o'qish yo'q.
 * Haftalik chuqur tahlil — mavjud «Tizim salomatligi» AI ishchisi (sekin so'rovlar pg_stat_statements'dan).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { issueMatni, topilmalar, type Topilma } from './muhandis-qoida';
import { useMuhandisManbalar } from './useMuhandisManbalar';

const RANG: Record<Topilma['daraja'], string> = { xavf: 'border-danger/50', ogoh: 'border-warn/50', info: 'border-border' };
const BELGI: Record<Topilma['daraja'], string> = { xavf: 'text-danger', ogoh: 'text-warn', info: 'text-text-dim' };
const DARAJA_NOMI: Record<Topilma['daraja'], string> = { xavf: 'Xavfli', ogoh: 'Diqqat', info: 'Taklif' };

function TopilmaKarta({ x }: { x: Topilma }) {
  const nusxa = async () => {
    try { await navigator.clipboard.writeText(issueMatni(x)); toast(t('Issue matni nusxalandi — GitHub’da o‘zingiz oching'), 'ok'); }
    catch { toast(t('Nusxalab bo‘lmadi'), 'danger'); }
  };
  return (
    <li className={`karta space-y-1 border p-3 text-[12.5px] ${RANG[x.daraja]}`} data-testid={`topilma-${x.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-[11px] font-semibold uppercase ${BELGI[x.daraja]}`}>{t(DARAJA_NOMI[x.daraja])}</span>
        <span className="font-semibold text-text">{x.muammo}</span>
      </div>
      <dl className="grid gap-x-3 gap-y-0.5 sm:grid-cols-[110px_1fr]">
        <dt className="text-text-mute">{t('Sabab')}</dt><dd className="text-text-dim">{x.sabab}</dd>
        <dt className="text-text-mute">{t('Taklif')}</dt><dd className="text-text">{x.taklif}</dd>
        <dt className="text-text-mute">{t('Taxminiy foyda')}</dt><dd className="text-ok">{x.foyda}</dd>
        <dt className="text-text-mute">{t('Dalil')}</dt><dd className="tabular-nums text-text-mute">{x.dalil}</dd>
      </dl>
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => void nusxa()}>{t('Issue taklifini nusxalash')}</button>
    </li>
  );
}

export function AiMuhandis() {
  const m = useMuhandisManbalar();
  const [hammasi, setHammasi] = useState(false);
  const top = topilmalar({ salomatlik: m.salomatlik.d, hodisalar: m.tizim.d?.hodisalar ?? null, ishlar: m.tizim.d?.ishlar ?? null, db: m.db.d, ishchilar: m.ishchilar.d });
  const korin = hammasi ? top : top.slice(0, 8);
  const manbalar: [string, string | null, boolean][] = [
    [t('AI telemetriya'), m.salomatlik.xato, !!m.salomatlik.d], [t('Tizim hodisalari'), m.tizim.xato, !!m.tizim.d],
    [t('Baza hajmi'), m.db.xato, !!m.db.d], [t('AI ishchilar'), m.ishchilar.xato, !!m.ishchilar.d],
  ];
  const s7 = m.salomatlik.d?.d7;

  return (
    <div className="space-y-4" data-testid="ai-muhandis">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-mute">
        <span>{t('Faqat kuzatadi va taklif beradi: kodga, bazaga va deploy’ga tegmaydi. Har amalni siz tasdiqlaysiz.')}</span>
        {m.vaqt && <span>· {t('yangilandi {v}', { v: m.vaqt.toLocaleTimeString('ru-RU') })}</span>}
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => void m.yukla()}>{t('Qayta tekshirish')}</button>
      </div>

      <ul className="flex flex-wrap gap-2 text-[11px]" aria-label={t('Kuzatuv manbalari')}>
        {manbalar.map(([nom, xato, bor]) => (
          <li key={nom} className={`rounded-full border px-2 py-0.5 ${bor ? 'border-ok/50 text-text-dim' : xato ? 'border-warn/50 text-warn' : 'border-border text-text-mute'}`} title={xato ?? undefined}>
            {nom}: {bor ? t('ulangan') : xato ? t('o‘qilmadi ({x})', { x: xato }) : t('yuklanmoqda')}
          </li>
        ))}
      </ul>

      {s7 && (
        <section className="grid gap-3 sm:grid-cols-3" aria-label={t('AI holati — 7 kun')}>
          <div className="fz-panel"><div className="fz-panel__h">{t('AI so‘rovlari (7 kun)')}</div><div className="text-2xl font-semibold tabular-nums text-text">{s7.jami.soni.toLocaleString('ru-RU')}</div></div>
          <div className="fz-panel"><div className="fz-panel__h">{t('Xato')}</div><div className={`text-2xl font-semibold tabular-nums ${s7.jami.xato ? 'text-warn' : 'text-text'}`}>{s7.jami.soni ? `${Math.round((s7.jami.xato / s7.jami.soni) * 1000) / 10}%` : '—'}</div></div>
          <div className="fz-panel"><div className="fz-panel__h">{t('p95 kutish')}</div><div className="text-2xl font-semibold tabular-nums text-text">{s7.jami.p95_ms != null ? `${(s7.jami.p95_ms / 1000).toFixed(1)} s` : '—'}</div></div>
        </section>
      )}

      <section className="space-y-2" aria-label={t('Topilmalar')}>
        <h2 className="text-[14px] font-semibold text-text">{t('Topilmalar')} <span className="text-text-mute">({top.length})</span></h2>
        {top.length === 0
          ? <p className="karta p-3 text-[12.5px] text-text-dim">{t('Hozircha muammo topilmadi. Manbalardan biri o‘qilmagan bo‘lsa — yuqorida ko‘rsatilgan.')}</p>
          : <ul className="space-y-2">{korin.map((x) => <TopilmaKarta key={x.id} x={x} />)}</ul>}
        {top.length > 8 && <button type="button" className="fz-btn fz-btn--sm" onClick={() => setHammasi((v) => !v)}>{hammasi ? t('Kamroq') : t('Hammasi ({n})', { n: top.length })}</button>}
      </section>

      <section className="space-y-2" aria-label={t('Haftalik chuqur tahlil')}>
        <h2 className="text-[14px] font-semibold text-text">{t('Haftalik chuqur tahlil — «Tizim salomatligi» ishchisi')}</h2>
        {m.natijalar.d && m.natijalar.d.length > 0 ? (
          <ul className="space-y-2">
            {m.natijalar.d.slice(0, 3).map((n) => (
              <li key={n.id} className="karta p-3 text-[12.5px]">
                <div className="flex justify-between gap-2"><span className="font-semibold text-text">{n.sarlavha}</span><span className="text-text-mute">{new Date(n.yaratildi).toLocaleDateString('ru-RU')}</span></div>
                {n.xulosa && <p className="mt-1 whitespace-pre-line text-text-dim">{n.xulosa}</p>}
                {n.bandlar.length > 0 && <ul className="mt-1 list-disc pl-5 text-text-dim">{n.bandlar.map((b, i) => <li key={i}>{b.matn}</li>)}</ul>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="karta p-3 text-[12.5px] text-text-dim">
            {m.natijalar.xato ? t('Natijalar o‘qilmadi ({x}).', { x: m.natijalar.xato }) : t('Hali natija yo‘q.')}{' '}
            <Link to="/admin/ai-agentlar" className="text-accent hover:underline">{t('AI ishchilar sahifasi')}</Link>
          </p>
        )}
      </section>
    </div>
  );
}
