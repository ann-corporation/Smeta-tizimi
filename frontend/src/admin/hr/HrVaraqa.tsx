/**
 * Hisob varaqasi (raschetka): ko'rinadigan tasvir + to'lov turi variantlari + bepul rasmiy ko'rinish + xodimga platforma ichida yuborish.
 * Yuborish — mavjud topshiriq yozuvi: xabarda SUMMA YO'Q, faqat havola; xodim o'z qatorini «Mening oyligim» da ko'radi (server faqat o'zini beradi).
 */
import { useState } from 'react';
import { Eye, Send } from 'lucide-react';
import { t, tilLocale } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { toast } from '../../umumiy/ui/Toast';
import { HrKorish } from './HrKorish';
import { topshiriqBer, topshiriqXato } from '../../api/t2-topshiriq';
import { belgiQatori } from '../../lib/brend-belgi';
import { jamiDaromad, naryadUlushi, tolovVariantlari, type VaraqaQator } from '../../lib/hr/zanjir';

const VARIANT_NOMI = { vaqtbay: 'Vaqtbay (kun/oklad)', donabay: 'Donabay (naryad)', aralash: 'Aralash' } as const;

export function HrVaraqa({ kid, kompaniyaNom, oy, q, ulush, eskirgan = false, tasdiqlangan, xodimUserId }: {
  kid: number; kompaniyaNom: string | null; oy: string; q: VaraqaQator; ulush: number | null; tasdiqlangan: boolean;
  /** Naryad taqsimotdan keyin o'zgargan: ulush qayta saqlanguncha jamiga kirmaydi. */
  eskirgan?: boolean;
  /** Berilsa — «Xodimga yuborish» ko'rsatiladi; null — xodim hisobga ulanmagan. */
  xodimUserId?: number | null;
}) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [band, setBand] = useState(false);
  const [yuborildi, setYuborildi] = useState(false);
  const naryad = naryadUlushi(q, ulush, eskirgan);
  const jami = jamiDaromad(q, ulush, eskirgan);
  const ulushlar: Array<[string, number | null, string]> = [
    ['Qo‘lga (tabel)', q.sof, 'var(--ok)'], ['Ushlanma', q.ndfl == null || q.inps == null || q.hisoblangan == null || q.sof == null ? null : q.hisoblangan - q.sof, 'var(--warn)'], ['Naryad', naryad, 'var(--info)'],
  ];
  const eni = ulushlar.reduce((s, [, v]) => s + Math.max(v ?? 0, 0), 0);

  const korish = async () => {
    const { hisobVaraqaHujjat } = await import('../../lib/hr/zanjir-hujjat');
    setBytes(hisobVaraqaHujjat({ kompaniya: kompaniyaNom, oy, tasdiqlangan, q, ulush, eskirgan, til: tilLocale().startsWith('ru') ? 'ru' : 'uz' }));
  };
  const yubor = async () => {
    if (!xodimUserId) return;
    setBand(true);
    const r = await topshiriqBer({
      kompaniyaId: kid, tur: 'boshqa', sarlavha: t('Hisob varaqangiz tayyor: {oy}', { oy }), ijrochiKompaniyaId: kid, ijrochiFoydalanuvchiId: xodimUserId,
      matn: `${t('Oylik hisob varaqangizni ochib ko‘ring.')}\n${belgiQatori(t('QURAI — qurilishni boshqarish tizimi'))}\n/admin/hr?tab=men&oy=${oy}`,
    });
    setBand(false);
    if (r.ok) { setYuborildi(true); toast(t('Xodimga yuborildi'), 'ok'); } else toast(t(topshiriqXato(r)), 'danger');
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3" data-testid="hr-varaqa">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <b className="text-[14px] text-text">{q.ism}</b><span className="text-[12px] text-text-mute">{oy}</span>
        <span className="ml-auto text-[11.5px] text-text-mute">{t('Jami daromad')}</span><span className="text-[22px] font-semibold tabular-nums" data-testid="varaqa-jami"><FmtN val={jami} /></span>
      </div>
      <div className="flex h-3 overflow-hidden rounded-sm bg-surface-2" role="img" aria-label={t('Daromad tarkibi')}>
        {eni > 0 && ulushlar.map(([nom, v, rang]) => <div key={nom} style={{ width: `${Math.max(v ?? 0, 0) / eni * 100}%`, background: rang }} title={t(nom)} />)}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        {ulushlar.map(([nom, v, rang]) => <span key={nom} className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full" style={{ background: rang }} />{t(nom)}: <b className="tabular-nums"><FmtN val={v} /></b></span>)}
        <span className="text-text-mute">{t('Kunlar: {k} / {n}', { k: q.kun_ishlagan ?? '—', n: q.norma_kun })}</span>
      </div>
      {eskirgan && <p role="status" data-testid="varaqa-eskirgan" className="m-0 rounded-md bg-warn-soft px-2 py-1.5 text-[13px] text-text">{t('Naryad o‘zgargan: brigada ulushi qayta hisoblanmoqda va jami daromadga hozircha kirmagan.')}</p>}
      <div className="grid grid-cols-3 gap-2" data-testid="varaqa-variantlar">
        {tolovVariantlari(q, ulush, eskirgan).map((v) => (
          <div key={v.kod} className={`rounded-md border p-2 text-[12px] ${v.joriy ? 'border-accent' : 'border-border'}`}>
            <div className="text-text-mute">{t(VARIANT_NOMI[v.kod])}{v.joriy ? ` · ${t('hozirgi')}` : ''}</div>
            <div className="font-semibold tabular-nums"><FmtN val={v.summa} /></div>
          </div>
        ))}
      </div>
      <p className="m-0 text-[11.5px] text-text-mute">{t('Variantlar taqqoslash uchun. To‘lov turi xodim kartasida («Xodimlar») o‘zgartiriladi.')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-11" onClick={() => void korish()}><Eye size={14} /> {t('Varaqani ko‘rish')}</button>
        {xodimUserId !== undefined && (
          <button type="button" className="fz-btn min-h-11" disabled={band || yuborildi || !xodimUserId} onClick={() => void yubor()}><Send size={14} /> {yuborildi ? t('Yuborildi') : t('Xodimga yuborish')}</button>
        )}
        {xodimUserId === null && <span className="self-center text-[12px] text-text-mute">{t('Xodim hisobga ulanmagan: yuborish uchun xodim kartasida hisobini tanlang.')}</span>}
      </div>
      {bytes && <HrKorish bytes={bytes} sarlavha={`${t('Hisob varaqasi')} · ${q.ism} · ${oy}`} onClose={() => setBytes(null)} />}
    </div>
  );
}
