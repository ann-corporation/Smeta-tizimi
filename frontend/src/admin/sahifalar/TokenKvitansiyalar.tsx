import { useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { kvitansiyaQaytar, tokenXato, type TokenKvitansiya } from '../../api/t2-token';
import { qqsBilan, sonMatn } from '../../lib/kvitansiya/qqs';
import { t, tilLocale } from '../../i18n/til';

const kirit = 'rounded-md border border-border bg-surface px-2 py-1.5 text-[13px] text-text outline-none focus:border-accent';

/**
 * «Kvitansiyalar» (egasi qarori C, 04.12): har token yechimi uchun isbotli kvitansiya — mazmun xeshi, token, narx QQS bilan.
 * Narx QQS siz saqlanadi; QQS foizi serverdan (yagona qoida, rolga qarab istisno yo'q). Noma'lum narx/foiz — «—» (0 emas).
 * Qaytarish tugmasi FAQAT superadmin uchun; server ham tekshiradi. Foydalanuvchi bekor qilishi qaytarishga sabab emas.
 */
export function TokenKvitansiyalar({ royxat, qqsFoiz, superadmin, ko, onYangila }: {
  royxat: TokenKvitansiya[]; qqsFoiz: number | null; superadmin: boolean; ko?: { yana: () => void; bor: boolean }; onYangila: () => void;
}) {
  const til = tilLocale();
  const [qaytarish, setQaytarish] = useState<number | null>(null);
  const [sabab, setSabab] = useState('');
  const [dalil, setDalil] = useState('');
  const [band, setBand] = useState(false);

  async function qaytar(id: number) {
    setBand(true);
    const r = await kvitansiyaQaytar({ kvitansiyaId: id, sabab: sabab.trim(), dalilId: dalil.trim() });
    setBand(false);
    if (!r.ok) { toast(tokenXato(r), 'danger'); return; }
    toast('Kvitansiya qaytarildi', 'ok'); setQaytarish(null); setSabab(''); setDalil(''); onYangila();
  }

  return (
    <section className="fz-card" aria-label={t('Kvitansiyalar')}>
      <div className="fz-card__head"><h2 className="fz-card__title flex items-center gap-2"><ReceiptText size={15} className="text-accent" />{t('Kvitansiyalar')}</h2></div>
      <p className="px-4 pt-2 text-[12px] text-text-mute">{t('Har yechim uchun isbot: mazmun xeshi, token va narx. Oʻzgarmagan hujjatni qayta yuklash — bepul (mavjud kvitansiya).')}</p>
      {royxat.length === 0 ? <p className="p-4 text-[12px] text-text-mute">{t('Hali kvitansiya yoʻq.')}</p> : (
        <table className="fz-table"><thead><tr>
          <th>{t('Vaqt')}</th><th>{t('Hujjat')}</th><th>{t('Mazmun xeshi')}</th><th className="fz-c-num">{t('Token')}</th>
          <th className="fz-c-num">{t('Narx (QQS siz)')}</th><th className="fz-c-num">{t('QQS bilan')}</th><th>{t('Holat')}</th>{superadmin && <th aria-label={t('Amal')} />}
        </tr></thead><tbody>
          {royxat.map((k) => {
            const nx = qqsBilan(k.narx_som, k.qqs_foiz ?? qqsFoiz);
            return (
              <tr key={k.id}>
                <td className="whitespace-nowrap text-text-mute">{new Date(k.vaqt).toLocaleString(til)}</td>
                <td className="text-text">{k.hujjat ?? k.amal}{k.mening && <span className="ml-1 text-text-mute">· {t('oʻzim')}</span>}</td>
                <td className="font-mono text-[11.5px] text-text-dim" title={k.xesh ?? undefined}>{k.xesh ? k.xesh.slice(0, 12) : '—'}</td>
                <td className="fz-c-num">{k.token}</td>
                <td className="fz-c-num">{nx ? `${sonMatn(nx.netto, til)} ${t('soʻm')}` : '—'}</td>
                <td className="fz-c-num">{nx ? <span title={`${t('QQS')} ${sonMatn(nx.foiz, til)}% = ${sonMatn(nx.qqs, til)}`}>{sonMatn(nx.jami, til)} {t('soʻm')}</span> : '—'}</td>
                <td className={k.holat === 'qaytarilgan' ? 'text-ok' : 'text-text'}>{k.holat === 'qaytarilgan' ? t('Qaytarilgan') : t('Toʻlangan')}</td>
                {superadmin && <td>{k.holat === 'tolangan' && qaytarish !== k.id && (
                  <button type="button" className="text-[12px] text-accent hover:underline" onClick={() => setQaytarish(k.id)}>{t('Tizim xatosi: qaytarish')}</button>)}
                  {qaytarish === k.id && (
                    <div className="flex flex-col gap-1">
                      <input className={kirit} aria-label={t('Sabab (kamida 10 belgi)')} placeholder={t('Sabab (kamida 10 belgi)')} value={sabab} onChange={(e) => setSabab(e.target.value)} />
                      <input className={kirit} aria-label={t('Xato dalili (id)')} placeholder={t('Xato dalili (id)')} value={dalil} onChange={(e) => setDalil(e.target.value)} />
                      <button type="button" className="fz-btn" disabled={band || sabab.trim().length < 10 || dalil.trim().length < 6} onClick={() => void qaytar(k.id)}>{t('Qaytarishni tasdiqlash')}</button>
                    </div>)}
                </td>}
              </tr>
            );
          })}
        </tbody></table>
      )}
      {ko?.bor && <div className="p-3"><button type="button" className="text-[12px] text-accent hover:underline" onClick={ko.yana}>{t('Yana yuklash')}</button></div>}
    </section>
  );
}
