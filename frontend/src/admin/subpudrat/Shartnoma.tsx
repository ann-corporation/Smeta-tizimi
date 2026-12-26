/**
 * Shartnoma + ilova (ishlar, hajm, narx) + kalendar reja ko'rinishi. Ekranda bepul, QURAI belgisi bilan.
 * Faqat kelishuv versiyasidagi (SP narxidagi) qatorlardan tuziladi — smeta narxi bu yerga kirmaydi.
 */
import { useState } from 'react';
import { DataTable, Money, sanaMatn, type Column } from '../../umumiy/ui/tizim';
import { QuraiBelgisi } from '../../components/brend/QuraiBelgisi';
import { t } from '../../i18n/til';
import { versiyaKesimi, versiyaDirekt, spUstamali, razdellarga } from './hisob';
import type { Qator, Qamrov, Versiya } from './api';
import { usulNomi } from './matn';
import { Chiziq, Pul } from './qismlar';

const KUN = 86_400_000;

export default function Shartnoma({ qamrov, versiya, bpNom, spNom }: {
  qamrov: Pick<Qamrov, 'usul' | 'qqs_foiz' | 'holat' | 'obyekt_nom' | 'id'>; versiya: Versiya; bpNom: string; spNom: string;
}) {
  const [bosh, setBosh] = useState('');
  const [tugash, setTugash] = useState('');
  const qatorlar = versiya.qatorlar;
  const u = spUstamali(versiyaKesimi(qatorlar), qamrov.usul, versiya.param, qamrov.qqs_foiz);
  const direkt = versiyaDirekt(qatorlar);
  const jami = { direkt, ustamali: direkt == null ? null : u.ustamali, qqsBilan: direkt == null ? null : u.ndsBilan };

  const ustunlar: Column<Qator>[] = [
    { key: 'bolim', header: t('Razdel'), truncate: 200, value: (q) => q.bolim },
    { key: 'nom', header: t('Ish'), primary: true, truncate: 340, value: (q) => q.nom },
    { key: 'birlik', header: t('Birlik'), value: (q) => q.birlik },
    { key: 'hajm', header: t('Hajm'), type: 'number', value: (q) => q.hajm },
    { key: 'narx', header: t('Birlik narx'), type: 'money', value: (q) => q.ish_narx },
    { key: 'summa', header: t('Summa (ustamasiz, QQS siz)'), type: 'money', value: (q) => q.summa },
  ];

  const boshMs = bosh ? Date.parse(bosh) : NaN;
  const tugMs = tugash ? Date.parse(tugash) : NaN;
  const kunlar = Number.isFinite(boshMs) && Number.isFinite(tugMs) && tugMs > boshMs ? (tugMs - boshMs) / KUN : null;
  const razdellar = razdellarga(qatorlar).map((g) => ({ bolim: g.bolim, summa: versiyaDirekt(g.qismlar) ?? 0 }));
  const butun = razdellar.reduce((s, r) => s + r.summa, 0); // faqat ulush (rasm) uchun, pul sifatida ko'rsatilmaydi
  let oldin = 0;

  return (
    <article className="flex flex-col gap-3" data-testid="shartnoma">
      <section className="fz-panel flex flex-col gap-2">
        <h3 className="m-0 text-center text-[16px] font-semibold">{t('Subpudrat shartnomasi (loyiha) № {n}', { n: qamrov.id })}</h3>
        <p className="m-0 text-[13px]">{t('Bosh pudratchi: {bp}. Subpudratchi: {sp}. Obyekt: {ob}.', { bp: bpNom, sp: spNom, ob: qamrov.obyekt_nom ?? '—' })}</p>
        <div className="flex flex-wrap items-end gap-6">
          <div><div className="text-[12px] text-text-mute">{t('Shartnoma summasi (QQS siz)')}</div><Pul j={jami} katta /></div>
          <div><div className="text-[12px] text-text-mute">{t('QQS bilan ({n}%)', { n: qamrov.qqs_foiz })}</div><Money value={jami.qqsBilan} className="font-semibold" /></div>
          <div><div className="text-[12px] text-text-mute">{t('Narx usuli')}</div><b>{usulNomi(qamrov.usul)}</b></div>
        </div>
        <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-[13px]">
          <li>{t('Ishlar ro‘yxati, hajmi va narxi 1-ilovada.')}</li>
          <li>{t('Akt summasi subpudratchining F-2 jamiga teng.')}</li>
          <li>{t('Imzodan keyin narx va hajm faqat qo‘shimcha kelishuv bilan o‘zgaradi.')}</li>
          <li>{t('To‘lov buyurtmachi to‘loviga bog‘liq emas.')}</li>
          <li>{t('Genpodryad foizi va material qiymati avtomatik ushlanmaydi.')}</li>
        </ol>
      </section>

      <section className="fz-panel flex flex-col gap-2">
        <h4 className="m-0 text-[14px] font-semibold">{t('1-ilova. Ishlar, hajm, narx')}</h4>
        <DataTable label={t('1-ilova. Ishlar, hajm, narx')} columns={ustunlar} rows={qatorlar} rowKey={(q) => q.qator_id} maxHeight="60vh" />
      </section>

      <section className="fz-panel flex flex-col gap-2">
        <h4 className="m-0 text-[14px] font-semibold">{t('Kalendar reja (ko‘rib chiqish)')}</h4>
        <div className="flex flex-wrap gap-3 text-[13px]">
          <label className="flex items-center gap-2">{t('Boshlanish')}<input type="date" className="px-2 py-1" value={bosh} onChange={(e) => setBosh(e.target.value)} /></label>
          <label className="flex items-center gap-2">{t('Tugash')}<input type="date" className="px-2 py-1" value={tugash} onChange={(e) => setTugash(e.target.value)} /></label>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
          {razdellar.map((r) => {
            const ulush = butun > 0 ? r.summa / butun : 0;
            const boshUlush = oldin; oldin += ulush;
            return (
              <li key={r.bolim ?? '—'} className="flex flex-col gap-1">
                <span>{r.bolim ?? t('Razdelsiz')}{kunlar != null && <span className="ml-2 text-text-mute">{sanaMatn(new Date(boshMs + boshUlush * kunlar * KUN))} — {sanaMatn(new Date(boshMs + oldin * kunlar * KUN))}</span>}</span>
                <Chiziq ulush={ulush} matn={t('Ishlar ulushi: {n}%', { n: Math.round(ulush * 100) })} />
              </li>
            );
          })}
        </ul>
        <p className="m-0 text-[11.5px] text-text-mute">{t('Muddatlar ishlar summasiga mutanosib taxmin qilinadi va saqlanmaydi — tomonlar o‘zaro kelishadi.')}</p>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn" disabled title={t('Bu hujjat uchun yuklab olish hali yoqilmagan — ekranda ko‘rish bepul.')}>{t('Yuklab olish')}</button>
        <span className="text-[12px] text-text-mute">{t('Bu hujjat uchun yuklab olish hali yoqilmagan — ekranda ko‘rish bepul.')}</span>
      </div>
      <QuraiBelgisi manba="hujjat" />
    </article>
  );
}
