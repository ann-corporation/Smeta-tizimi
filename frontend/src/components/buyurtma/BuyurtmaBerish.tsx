import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { OpsMaydon, OpsOyna } from '../kompaniya-ops/OpsUi';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { buyurtmaXatosi, buyurtmaYarat } from '../../api/t2-buyurtma';
import { yangiOperationId } from '../../api/supabase';
import type { T2Zayavka } from '../../api/t2-zayavka';
import type { Yetkazuvchi } from './aloqalar';
import { FmtN } from '../../lib/format';
import { bugunToshkent } from '../../lib/aosr-sana';
import { pulJuft, qatorSumma } from '../../lib/tender/pul';
import { buyurtmaMiqdori, qqsStavkasi, type QqsTanlov } from './hisob';
import { QqsTanlash } from './QqsTanlash';

/**
 * «Buyurtma berish» - zayavka (ta'minotda) -> yetkazuvchiga buyurtma. Oddiy: yetkazuvchini tanlang, miqdor va (ixtiyoriy) narx, bitta tugma.
 * Yetkazuvchi - faqat tizimga ulangan (faol aloqali) kompaniya. Yo'q bo'lsa - tushunarli xabar va taklif yuborish havolasi.
 * Narx NDS siz; bo'sh qoldirilsa NOMA'LUM (0 emas) yoziladi. QQS stavkasi ham shunday: tanlanmasa noma'lum (12 deb olinmaydi).
 * Yetkazish sanasi so'rovdagi kerakli sanadan boshlanadi: o'tib ketsa xaridor va yetkazuvchi ro'yxatida ko'rinadi, «yetkazish kechikdi» xabari ham shundan.
 */
export function BuyurtmaBerish({ kompaniyaId, zayavka, qolgan, yetkazuvchilar, onYop, onBerildi }: {
  kompaniyaId: number; zayavka: T2Zayavka; /** Hali buyurtma qilinmagan qismi; berilmasa so'rovdan hisoblanadi. */ qolgan?: number; yetkazuvchilar: Yetkazuvchi[] | null; onYop: () => void; onBerildi: (buyurtmaId: number | undefined) => void;
}) {
  const [tanlangan, setTanlangan] = useState('');
  const [miqdor, setMiqdor] = useState(String(qolgan && qolgan > 0 ? qolgan : buyurtmaMiqdori(zayavka)));
  const [narx, setNarx] = useState('');
  const [qqsTanlov, setQqsTanlov] = useState<QqsTanlov>('');
  const [qqsBoshqa, setQqsBoshqa] = useState('');
  const bugun = bugunToshkent();
  const [muddat, setMuddat] = useState(() => { const s = zayavka.requiredDate?.slice(0, 10) ?? ''; return s >= bugun ? s : ''; });
  const [band, setBand] = useState(false);
  const [operationId] = useState(() => yangiOperationId());
  const stavka = qqsStavkasi(qqsTanlov, qqsBoshqa);
  const jami = narx.trim() === '' ? null : pulJuft(qatorSumma(Number(miqdor), Number(narx)), stavka === 'XATO' ? null : stavka);
  const yoq = yetkazuvchilar !== null && yetkazuvchilar.length === 0;

  const yubor = async () => {
    const y = yetkazuvchilar?.find((x) => String(x.kompaniyaId) === tanlangan);
    const m = Number(miqdor);
    if (!y) { toast(t('Yetkazuvchini tanlang'), 'warn'); return; }
    if (!Number.isFinite(m) || m <= 0) { toast(t('Miqdor musbat son bo‘lishi kerak.'), 'warn'); return; }
    const n = narx.trim() === '' ? null : Number(narx);
    if (n != null && (!Number.isFinite(n) || n < 0)) { toast(t('Narx noto‘g‘ri'), 'warn'); return; }
    if (stavka === 'XATO') { toast(t('QQS stavkasi 0 dan 99,99 gacha bo‘lishi kerak'), 'warn'); return; }
    if (muddat && muddat < bugun) { toast(t('Yetkazish sanasi o‘tib ketgan'), 'warn'); return; }
    setBand(true);
    try {
      const r = await buyurtmaYarat(kompaniyaId, {
        ijrochiKompaniyaId: y.kompaniyaId, aloqaId: y.aloqaId, obyektId: zayavka.obyektId,
        qatorlar: [{ nom: zayavka.itemText, birlik: zayavka.unit || 'dona', miqdor: m, narx: n, zayavka_id: zayavka.id }],
        ...(muddat || stavka != null ? { shart: { ...(muddat ? { oyna_gacha: muddat } : {}), ...(stavka == null ? {} : { qqs_foiz: stavka }) } } : {}),
      }, operationId);
      if (!r.ok) { toast(t(buyurtmaXatosi(r)), 'danger'); return; }
      toast(t('Buyurtma yuborildi'), 'ok');
      onBerildi(r.id);
    } finally { setBand(false); }
  };

  return (
    <OpsOyna ochiq onYop={onYop} band={band} ikon={<Truck />} sarlavha={t('Buyurtma berish')}
      amallar={<>
        <button type="button" onClick={onYop} disabled={band} className="fz-btn fz-btn--ghost">{t('Bekor qilish')}</button>
        <button type="button" onClick={() => void yubor()} disabled={band || yoq || yetkazuvchilar === null} className="fz-btn fz-btn--primary">
          {band ? t('Yuborilmoqda…') : t('Buyurtma berish')}
        </button>
      </>}>
      <p className="text-[13px] text-text-dim"><b>{zayavka.itemText}</b></p>
      {yoq ? (
        <section className="fz-note" role="alert">
          <span>{t('Yetkazuvchi tizimga ulanmagan — taklif yuboring')}. <Link to="/admin/kontragentlar?tab=aloqa" className="underline">{t('Taklif yuborish')}</Link></span>
        </section>
      ) : (<>
        <OpsMaydon nom={t('Yetkazuvchi')} majburiy>
          <select value={tanlangan} onChange={(e) => setTanlangan(e.target.value)} disabled={yetkazuvchilar === null} aria-label={t('Yetkazuvchi')}>
            <option value="">{yetkazuvchilar === null ? t('Yuklanmoqda…') : t('— tanlang —')}</option>
            {(yetkazuvchilar ?? []).map((y) => <option key={y.kompaniyaId} value={y.kompaniyaId}>{y.nom || '#' + y.kompaniyaId}</option>)}
          </select>
        </OpsMaydon>
        <div className="grid grid-cols-[1fr_1fr] gap-3">
          <OpsMaydon nom={t('Miqdor') + (zayavka.unit ? ' (' + zayavka.unit + ')' : '')} majburiy>
            <input type="number" min="0" step="any" value={miqdor} onChange={(e) => setMiqdor(e.target.value)} className="text-right tabular-nums" aria-label={t('Miqdor')} />
          </OpsMaydon>
          <OpsMaydon nom={t('Narx (so‘m, QQS siz)')} izoh={t('Bo‘sh qoldirsangiz — narx noma’lum')}>
            <MoneyInput value={narx} onValueChange={setNarx} className="text-right tabular-nums" aria-label={t('Narx (so‘m, QQS siz)')} />
          </OpsMaydon>
          <QqsTanlash tanlov={qqsTanlov} boshqa={qqsBoshqa} onTanlov={setQqsTanlov} onBoshqa={setQqsBoshqa} izoh={qqsTanlov === '' ? t('Stavka yozilmasa qarz summasi noma’lum turadi') : undefined} />
          <OpsMaydon nom={t('Yetkazish sanasi')} izoh={muddat ? undefined : t('Sana yozilsa kechikkanda xabar beriladi')}>
            <input type="date" min={bugun} value={muddat} onChange={(e) => setMuddat(e.target.value)} aria-label={t('Yetkazish sanasi')} />
          </OpsMaydon>
        </div>
        {jami?.qqsSiz != null && (
          <p className="m-0 text-[12.5px] tabular-nums" data-testid="buyurtma-jami">
            {t('QQS siz jami')}: <FmtN val={jami.qqsSiz} />{jami.qqsBilan != null
              ? <> · {t('QQS')}: <FmtN val={jami.qqs} /> · <b>{t('QQS bilan')}: <FmtN val={jami.qqsBilan} /></b></>
              : <> · <span className="text-text-mute">{t('QQS noma’lum')}</span></>}
          </p>
        )}
      </>)}
    </OpsOyna>
  );
}
