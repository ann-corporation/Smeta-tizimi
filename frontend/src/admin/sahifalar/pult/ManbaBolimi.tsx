/**
 * «Yangi foydalanuvchilar — manba» (superadmin pulti): oxirgi 30 kun kanal va kampaniya bo'yicha + so'nggi ro'yxatlar
 * (qayerdan kelgan va nima qilgan: obyektlar, token sarfi, oxirgi faollik). Manba: t2_boshqaruv_manba_v1 (first-touch, 20270212004940).
 * Manbasiz (eski) ro'yxatlar «noma'lum» kanalida. Yangi hisob/o'lchov yo'q: obyekt, token va faollik mavjud jadvallardan.
 */
import { t } from '../../../i18n/til';
import type { BManba, BManbaKanal } from '../../../api/t2-boshqaruv';
import { kampaniyalar, ulush } from './manba-hisob';

function kanalNomi(k: BManbaKanal | string): string {
  switch (k) {
    case 'google_ads': return t('Google reklama');
    case 'facebook': return t('Facebook');
    case 'instagram': return t('Instagram');
    case 'telegram': return t('Telegram');
    case 'organic_search': return t('Qidiruv (organik)');
    case 'direct': return t('To‘g‘ridan-to‘g‘ri');
    case 'referral': return t('Boshqa sayt');
    case 'ilova': return t('Ilova (Android/Windows)');
    case 'boshqa': return t('Boshqa');
    default: return t('noma’lum');
  }
}
const vaqtMatni = (v: string | null) => (v ? new Date(v).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : null);

/** Server javobi kutilgan shaklda emasmi - blok «noma'lum» (render yiqilmaydi). */
const shaklYaroqli = (d: BManba | null): d is BManba => !!d && Array.isArray(d.kanal) && Array.isArray(d.jadval) && Array.isArray(d.oxirgi);

export function ManbaBolimi({ d, xato }: { d: BManba | null; xato: string | null }) {
  if (!shaklYaroqli(d)) {
    return (
      <p className="karta p-3 text-[12px] text-text-dim" data-testid="pult-manba">
        <span className="text-text-mute">{t('noma’lum')}</span> — {t('yangi foydalanuvchilar manbasi o‘qilmadi ({x}).', { x: xato ?? '—' })}
      </p>
    );
  }
  const kamp = kampaniyalar(d.jadval);
  const nomalum = d.kanal.find((x) => x.kanal === 'nomalum')?.soni ?? 0;
  return (
    <div className="space-y-3" data-testid="pult-manba">
      <p className="text-[12px] text-text-dim">
        {t('Oxirgi {k} kun: {n} ta yangi ro‘yxat', { k: d.kun, n: d.jami })}
        {nomalum > 0 && <> · {t('manbasi noma’lum: {n} (manba kuzatuvi yoqilishidan oldingilar yoki taklif orqali)', { n: nomalum })}</>}
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="fz-table-wrap">
          <table className="fz-table" aria-label={t('Kanal bo‘yicha')}>
            <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Kanal')}</th><th className="p-2 text-right">{t('Ro‘yxat')}</th><th className="p-2 text-right">%</th></tr></thead>
            <tbody>{d.kanal.map((x) => (
              <tr key={x.kanal} className="border-t border-border/60">
                <td className="p-2 text-text">{kanalNomi(x.kanal)}</td>
                <td className="p-2 text-right tabular-nums">{x.soni}</td>
                <td className="p-2 text-right tabular-nums text-text-dim">{ulush(x.soni, d.jami) ?? '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="fz-table-wrap">
          <table className="fz-table" aria-label={t('Kampaniya bo‘yicha')}>
            <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Kanal')}</th><th className="p-2">{t('Kampaniya (utm_campaign)')}</th><th className="p-2 text-right">{t('Ro‘yxat')}</th></tr></thead>
            <tbody>{kamp.slice(0, 20).map((x) => (
              <tr key={`${x.kanal}|${x.utm_campaign ?? ''}`} className="border-t border-border/60">
                <td className="p-2 text-text">{kanalNomi(x.kanal)}</td>
                <td className="p-2 text-text-dim">{x.utm_campaign ?? <span className="text-text-mute">{t('kampaniyasiz')}</span>}</td>
                <td className="p-2 text-right tabular-nums">{x.soni}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>

      <details className="karta p-3 text-[12px]">
        <summary className="cursor-pointer text-text-dim">{t('Kun × kanal × kampaniya')}</summary>
        <table className="fz-table mt-2" aria-label={t('Kun, kanal va kampaniya bo‘yicha')}>
          <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Kun')}</th><th className="p-2">{t('Kanal')}</th><th className="p-2">{t('Kampaniya (utm_campaign)')}</th><th className="p-2 text-right">{t('Ro‘yxat')}</th></tr></thead>
          <tbody>{d.jadval.slice(0, 100).map((x, i) => (
            <tr key={i} className="border-t border-border/60">
              <td className="p-2 tabular-nums">{x.kun}</td><td className="p-2">{kanalNomi(x.kanal)}</td>
              <td className="p-2 text-text-dim">{x.utm_campaign ?? '—'}</td><td className="p-2 text-right tabular-nums">{x.soni}</td>
            </tr>
          ))}</tbody>
        </table>
      </details>

      <div className="fz-table-wrap">
        <table className="fz-table" aria-label={t('So‘nggi ro‘yxatdan o‘tganlar va ularning manbasi')} data-testid="pult-manba-oxirgi">
          <thead><tr className="text-left text-[11px] uppercase text-text-mute">
            <th className="p-2">{t('Vaqt')}</th><th className="p-2">{t('Foydalanuvchi')}</th><th className="p-2">{t('Manba')}</th><th className="p-2">{t('Qayerdan / sahifa')}</th>
            <th className="p-2 text-right">{t('Obyekt')}</th><th className="p-2 text-right">{t('Token sarfi')}</th><th className="p-2">{t('Oxirgi faollik')}</th>
          </tr></thead>
          <tbody>{d.oxirgi.map((x) => (
            <tr key={x.foydalanuvchi_id} className="border-t border-border/60">
              <td className="p-2 tabular-nums text-text-dim">{vaqtMatni(x.vaqt)}</td>
              <td className="p-2 text-text">{x.ism || x.login || `#${x.foydalanuvchi_id}`}</td>
              <td className="p-2">{kanalNomi(x.kanal)}{x.utm_campaign && <span className="text-text-mute"> · {x.utm_campaign}</span>}</td>
              <td className="p-2 text-[12px] text-text-dim">{[x.referrer, x.landing].filter(Boolean).join(' → ') || '—'}</td>
              <td className="p-2 text-right tabular-nums">{x.obyekt_soni}</td>
              <td className="p-2 text-right tabular-nums">{Number(x.token_sarf).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}</td>
              <td className="p-2 tabular-nums text-text-dim">{vaqtMatni(x.oxirgi_faollik) ?? <span className="text-text-mute">{t('noma’lum')}</span>}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="p-2 text-[11px] text-text-mute">{t('Obyekt — a’zo kompaniyalarida ro‘yxatdan keyin yaratilgan obyektlar; token sarfi — sarf minus qaytarish. Manba birinchi tashrifda bir marta yoziladi (first-touch).')}</p>
      </div>
    </div>
  );
}
