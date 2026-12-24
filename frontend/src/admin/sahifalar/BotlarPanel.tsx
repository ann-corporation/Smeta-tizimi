/**
 * BotlarPanel.tsx — F6 xizmat botlari (Kutilmoqda, F-2 tayyorlik, Ombor): yoqish/o'chirish, jadval (soat), Telegramga ham, natija ko'rinishi va qabul ulushi.
 * AI ishchilar sahifasining O'RNIGA (egasi 08.12). Botlar LLM chaqirmaydi va token yechmaydi: narx tugmada ko'rsatiladi («Bepul» yoki t2_bot.narx_token).
 * Hisob kuniga bir marta fon ishida; karta Suhbatlar ro'yxatiga bot suhbati bo'lib tushadi (yangi polling yo'q). Bu yerda faqat sozlama va natija.
 */
import { useCallback, useEffect, useState } from 'react';
import { botOl, botYoz, type BotNatija, type BotQatori } from '../../api/ai-ishchi';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';

type YozNatija = { ok: boolean; error?: string };
type YozFn = { (): Promise<YozNatija> };
type OnYoz = { (fn: YozFn, xabar: string): Promise<void> };
const TOSHKENT_FARQ = 5; // Toshkent = UTC+5; soat bazada UTC da saqlanadi
const soatMatni = (utc: number) => `${String((utc + TOSHKENT_FARQ) % 24).padStart(2, '0')}:00`;
const foiz = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const vaqt = (s: string) => new Date(s).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });

/** Tugmadagi narx: pullik harakatda narx ko'rinib turadi (egasi: kim qiymat olsa, o'sha to'laydi). Botlar hozir bepul. */
export const botNarxMatni = (narxToken: number) => (narxToken > 0 ? `${narxToken} ${t('token')}` : t('Bepul'));

function BotKarta({ b, kid, telegramUlangan, band, onYoz }: { b: BotQatori; kid: number | null; telegramUlangan: boolean; band: boolean; onYoz: OnYoz }) {
  // Qoralama server qiymati O‘ZGARGANDA render paytida yangilanadi. useEffect bilan nusxalash poyga berardi:
  // karta ko‘ringan zahoti qilingan tanlovni kechikkan effekt ustidan yozardi.
  const asos = `${b.soat}:${b.telegram}`;
  const [qoralama, setQoralama] = useState({ asos, soat: b.soat, tg: b.telegram });
  if (qoralama.asos !== asos) setQoralama({ asos, soat: b.soat, tg: b.telegram });
  const { soat, tg } = qoralama;
  const setSoat = (v: number) => setQoralama((q) => ({ ...q, soat: v }));
  const setTg = (v: boolean) => setQoralama((q) => ({ ...q, tg: v }));
  const saqla = (yoqilgan: boolean) => onYoz(() => botYoz(kid, { amal: 'bot_sozlama', bot: b.kod, yoqilgan, soat, telegram: tg && telegramUlangan }), yoqilgan ? 'Bot yoqildi' : 'Bot saqlandi');
  return (
    <div className="fz-panel space-y-2" data-testid={`bot-${b.kod}`}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[13px]">{t(b.nom)}</b>
        <span className={`fz-stamp ${b.yoqilgan ? 'fz-stamp--ok' : 'fz-stamp--info'}`}>{b.yoqilgan ? t('Yoqilgan') : t('O‘chiq')}</span>
        {b.yangi > 0 && <span className="fz-stamp fz-stamp--info">{b.yangi} {t('yangi karta')}</span>}
        <button type="button" disabled={band} className={`fz-btn fz-btn--sm ml-auto ${b.yoqilgan ? '' : 'fz-btn--primary'}`} data-testid={`bot-tugma-${b.kod}`} onClick={() => void saqla(!b.yoqilgan)}>
          {b.yoqilgan ? t('O‘chirish') : t('Yoqish')} · {botNarxMatni(b.narx_token)}
        </button>
      </div>
      <p className="text-[12px] text-text-mute">{t(b.tavsif)}</p>
      <div className="flex flex-wrap items-center gap-3 text-[12px]">
        <label className="flex items-center gap-1">{t('Har kuni yuborish vaqti')}
          <select className="h-7 px-1" value={soat} onChange={(e) => setSoat(Number(e.target.value))} data-testid={`bot-soat-${b.kod}`}>
            {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{soatMatni(i)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1" title={telegramUlangan ? '' : t('Avval Telegramni ulang: Men → Kirish')}>
          <input type="checkbox" checked={tg && telegramUlangan} disabled={!telegramUlangan} onChange={(e) => setTg(e.target.checked)} data-testid={`bot-tg-${b.kod}`} />{t('Telegram xabari ham kelsin')}
        </label>
        {(soat !== b.soat || (tg && telegramUlangan) !== b.telegram) && b.yoqilgan && (
          <button type="button" disabled={band} className="fz-btn fz-btn--sm" onClick={() => void saqla(true)}>{t('Saqlash')}</button>
        )}
      </div>
      <p className="text-[12px] text-text-dim" data-testid={`bot-ulush-${b.kod}`}>
        {b.yuborildi_30k === 0
          ? t('So‘nggi 30 kunda karta bo‘lmadi.')
          : `${t('So‘nggi 30 kunda')}: ${b.yuborildi_30k} ${t('karta')} · ${t('foydali')} ${foiz(b.qabul_ulushi)} (${b.qabul_30k}) · ${t('keraksiz')} ${b.rad_30k}`}
      </p>
    </div>
  );
}

function NatijaKarta({ n, band, onHolat }: { n: BotNatija; band: boolean; onHolat: (id: number, holat: 'ochildi' | 'bajarildi' | 'rad') => void }) {
  const rang = n.holat === 'rad' ? 'fz-stamp--danger' : n.holat === 'yangi' ? 'fz-stamp--info' : 'fz-stamp--ok';
  const matnHolat = n.holat === 'yangi' ? t('Yangi') : n.holat === 'rad' ? t('Keraksiz') : n.holat === 'bajarildi' ? t('Foydali') : t('Ko‘rildi');
  return (
    <div className="fz-panel space-y-1" data-testid={`bot-natija-${n.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[13px]">{n.sarlavha}</b>
        <span className="text-[11px] text-text-dim">{t(n.bot_nom)} · {vaqt(n.yaratildi)}{n.suhbatga ? ` · ${t('Suhbatlarda')}` : ''}{n.telegramga ? ' · Telegram' : ''}</span>
        <span className={`fz-stamp ml-auto ${rang}`}>{matnHolat}</span>
      </div>
      <p className="whitespace-pre-wrap text-[12px]">{n.matn}</p>
      <div className="flex flex-wrap gap-2">
        {n.holat === 'yangi' && <button type="button" disabled={band} className="fz-btn fz-btn--sm" onClick={() => onHolat(n.id, 'ochildi')}>{t('Ko‘rdim')}</button>}
        {(n.holat === 'yangi' || n.holat === 'ochildi') && <button type="button" disabled={band} className="fz-btn fz-btn--primary fz-btn--sm" onClick={() => onHolat(n.id, 'bajarildi')}>{t('Foydali bo‘ldi')}</button>}
        {(n.holat === 'yangi' || n.holat === 'ochildi') && <button type="button" disabled={band} className="fz-btn fz-btn--sm" onClick={() => onHolat(n.id, 'rad')}>{t('Keraksiz')}</button>}
      </div>
    </div>
  );
}

export function BotlarPanel({ kid, tanlangan = null }: { kid: number | null; tanlangan?: string | null }) {
  const [botlar, setBotlar] = useState<BotQatori[] | null>(null);
  const [telegramUlangan, setTelegramUlangan] = useState(false);
  const [natijalar, setNatijalar] = useState<BotNatija[]>([]);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const kopIshJoyi = (useKompaniya().kompaniyalar?.length ?? 0) > 1;

  const yukla = useCallback(async () => {
    const [a, b] = await Promise.all([botOl('botlar', kid), botOl('bot_natija', kid)]);
    if (!a.ok) { setXato(a.error); return; }
    setXato(null); setBotlar(a.data.royxat); setTelegramUlangan(a.data.telegram_ulangan === true);
    setNatijalar(b.ok ? b.data.royxat : []);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla]);
  const bor = !!botlar?.length;
  useEffect(() => { if (bor && tanlangan) document.querySelector(`[data-testid="bot-${CSS.escape(tanlangan)}"]`)?.scrollIntoView?.({ block: 'start' }); }, [bor, tanlangan]);

  const yoz: OnYoz = async (fn, xabar) => {
    setBand(true);
    try {
      const r = await fn();
      if (!r.ok) toast(r.error ?? t('Xato'), 'danger'); else { toast(t(xabar), 'ok'); await yukla(); }
    } finally { setBand(false); }
  };

  return (
    <section className="space-y-2" data-testid="botlar-panel">
      <div>
        <h2 className="fz-pagehead__title">{t('Botlar')}</h2>
        <p className="fz-pagehead__desc">{t('Tizim signallari botlarga aylandi: har kuni bir marta hisoblanadi, natija Suhbatlar ro‘yxatiga karta bo‘lib tushadi (Telegram ulangan bo‘lsa — Telegramga ham). AI chaqirilmaydi, token yechilmaydi. 30 kunda 5 ta karta chiqib birortasi foydali deb belgilanmasa, bot o‘zi o‘chadi.')}</p>
      </div>
      {xato && <p className="text-[12px] text-danger" data-testid="botlar-xato">{xato}</p>}
      {botlar && botlar.length === 0 && <p className="text-[12px] text-text-dim" data-testid="botlar-bosh">{t('Sizning rolingiz uchun bot yo‘q.')}</p>}
      {botlar?.map((b) => <div key={b.kod} className={b.kod === tanlangan ? 'rounded-xl ring-2 ring-accent' : undefined}><BotKarta b={b} kid={kid} telegramUlangan={telegramUlangan} band={band} onYoz={yoz} /></div>)}
      {botlar && botlar.length > 0 && (
        <div className="space-y-2" data-testid="bot-natijalar">
          <h3 className="fz-panel__h">{t('Bot natijalari')}</h3>
          {kopIshJoyi && <p className="text-[12px] text-text-dim" data-testid="bot-barcha-ish-joyi">{t('Bot kartalari barcha ish joylaringiz bo‘yicha yig‘iladi — faqat shu ish joyi emas.')}</p>}
          {natijalar.length === 0
            ? <p className="text-[12px] text-text-dim" data-testid="bot-natija-bosh">{t('Hali karta yo‘q. Bot yoqilgach, birinchi karta tanlangan soatda keladi (faqat sizga kerakli narsa bo‘lsa).')}</p>
            : natijalar.map((n) => <NatijaKarta key={n.id} n={n} band={band} onHolat={(id, holat) => void yoz(() => botYoz(kid, { amal: 'bot_holat', xabar_id: id, holat }), 'Belgilandi')} />)}
        </div>
      )}
    </section>
  );
}
