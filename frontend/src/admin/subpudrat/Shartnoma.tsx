/**
 * Shartnoma + ilova (ishlar, hajm, narx) + kalendar reja ko'rinishi. Ekranda bepul, QURAI belgisi bilan.
 * Faqat kelishuv versiyasidagi (SP narxidagi) qatorlardan tuziladi — smeta narxi bu yerga kirmaydi.
 */
import { useEffect, useState } from 'react';
import { DataTable, Money, sanaMatn, type Column } from '../../umumiy/ui/tizim';
import { QuraiBelgisi } from '../../components/brend/QuraiBelgisi';
import { t } from '../../i18n/til';
import { versiyaKesimi, versiyaDirekt, spUstamali, razdellarga } from './hisob';
import { rekvizitOl, type HisobKitob, type Qator, type Qamrov, type Rekvizit, type Rekvizitlar, type Versiya } from './api';
import { jarayonHisobi, versiyaQqsBilan } from './jarayonHisob';
import { jarayonJumlasi } from './JarayonChizigi';
import { usulNomi } from './matn';
import { Chiziq, Pul } from './qismlar';

const KUN = 86_400_000;

/** Noma'lum rekvizit bo'sh qoladi va belgilanadi — hech qachon o'ylab to'ldirilmaydi. */
function Tomon({ sarlavha, nom, r }: { sarlavha: string; nom: string; r: Rekvizit | null }) {
  const maydonlar: Array<[string, string | null]> = [
    [t('STIR'), r?.inn ?? null], [t('Manzil'), r?.manzil ?? null], [t('Rahbar'), r?.rahbar ?? null], [t('Telefon'), r?.telefon ?? null],
    [t('Bank'), r?.bank ?? null], [t('Hisob raqami'), r?.hisob_raqam ?? null], [t('MFO'), r?.mfo ?? null],
  ];
  return (
    <div className="text-[13px]">
      <div className="text-[12px] text-text-mute">{sarlavha}</div>
      <b>{r?.nom ?? nom}</b>
      <dl className="m-0 mt-1">
        {maydonlar.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-text-mute">{k}:</dt><dd className="m-0">{v ?? <span className="sp-nomalum">{t('kiritilmagan')}</span>}</dd></div>)}
      </dl>
      <span className="sp-imzo__chiziq" />
      <span className="text-[11.5px] text-text-mute">{t('Imzo, sana, M.O‘.')}</span>
    </div>
  );
}

export default function Shartnoma({ qamrov, versiya, bpNom, spNom, kid, qkSoni = 0, hk = null, kelishuvlar = [] }: {
  kid?: number | null; qkSoni?: number;
  /** To'plamning qolgan hujjatlari: hisob-kitob va kuchdagi qo'shimcha kelishuvlar. */
  hk?: HisobKitob | null; kelishuvlar?: Versiya[];
  qamrov: Pick<Qamrov, 'usul' | 'qqs_foiz' | 'holat' | 'obyekt_nom' | 'id'>; versiya: Versiya; bpNom: string; spNom: string;
}) {
  const [bosh, setBosh] = useState('');
  const [tugash, setTugash] = useState('');
  const [rekv, setRekv] = useState<Rekvizitlar | null>(null);
  useEffect(() => {
    if (kid == null) return;
    let bekor = false;
    void rekvizitOl(kid, qamrov.id).then((r) => { if (!bekor) setRekv(r.ok ? r.natija : null); });
    return () => { bekor = true; };
  }, [kid, qamrov.id]);
  const qatorlar = versiya.qatorlar;
  const u = spUstamali(versiyaKesimi(qatorlar), qamrov.usul, versiya.param, qamrov.qqs_foiz);
  const direkt = versiyaDirekt(qatorlar);
  const jami = { direkt, ustamali: direkt == null ? null : u.ustamali, qqsBilan: direkt == null ? null : u.ndsBilan };

  const ustunlar: Column<Qator>[] = [
    { key: 'bolim', header: t('Razdel'), truncate: 200, value: (q) => q.bolim },
    { key: 'nom', header: t('Ish'), primary: true, truncate: 340, value: (q) => q.nom },
    { key: 'birlik', header: t('Birlik'), value: (q) => q.birlik },
    { key: 'hajm', header: t('Hajm'), type: 'number', value: (q) => q.hajm, render: (q) => (q.hajm == null ? '—' : q.hajm.toLocaleString('ru-RU', { maximumFractionDigits: 10 })) },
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
    <article className="sp-chop flex flex-col gap-3" data-testid="shartnoma">
      <section className="fz-panel flex flex-col gap-2">
        <h3 className="m-0 text-center text-[16px] font-semibold">{t('Subpudrat shartnomasi (loyiha) № {n}', { n: rekv?.shartnoma?.raqam ?? qamrov.id })}</h3>
        {qkSoni > 0 && <p className="m-0 text-center text-[12.5px] text-text-mute">{t('Kuchdagi qo‘shimcha kelishuvlar: {n}. Ilovada oxirgi kelishilgan ro‘yxat.', { n: qkSoni })}</p>}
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

      <section className="fz-panel sp-imzo" aria-label={t('Tomonlar rekvizitlari va imzolar')}>
        <Tomon sarlavha={t('Bosh pudratchi')} nom={bpNom} r={rekv?.bp ?? null} />
        <Tomon sarlavha={t('Subpudratchi')} nom={spNom} r={rekv?.sp ?? null} />
      </section>

      {kelishuvlar.length > 0 && (
        <section className="fz-panel flex flex-col gap-1 text-[13px]" data-testid="toplam-qk">
          <h4 className="m-0 text-[14px] font-semibold">{t('2-ilova. Qo‘shimcha kelishuvlar')}</h4>
          {kelishuvlar.map((v, i) => (
            <div key={v.raqam} className="flex flex-wrap gap-2">
              <span>{t('{n}-qo‘shimcha kelishuv', { n: i + 1 })}{v.vaqt ? ` · ${sanaMatn(v.vaqt)}` : ''}</span>
              <Money value={versiyaQqsBilan(v, qamrov.usul, qamrov.qqs_foiz)} className="font-semibold" />
              {v.izoh && <span className="text-text-mute">«{v.izoh}»</span>}
            </div>
          ))}
        </section>
      )}
      {hk && (
        <section className="fz-panel flex flex-col gap-1 text-[13px]" data-testid="toplam-hisob">
          <h4 className="m-0 text-[14px] font-semibold">{t('Hisob-kitob ma’lumotnomasi (QQS bilan)')}</h4>
          {hk.aktlar.filter((a) => a.holat === 'qabul').map((a) => (
            <div key={a.id} className="flex flex-wrap justify-between gap-2"><span>{t('Akt {oy}', { oy: (a.oy ?? '').slice(0, 7) })}</span><Money value={a.jami_qqs_bilan} /></div>
          ))}
          <p className="m-0 font-semibold">{jarayonJumlasi(jarayonHisobi(versiyaQqsBilan(versiya, qamrov.usul, qamrov.qqs_foiz), hk.aktlar, hk.tolangan), hk.tomon)}</p>
        </section>
      )}

      <section className="fz-panel sp-chop-emas flex flex-col gap-2">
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

      <div className="sp-chop-emas flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn fz-btn--primary" onClick={() => window.print()}>{t('Hujjatlar to‘plamini chop etish')}</button>
        <button type="button" className="fz-btn" disabled title={t('Bu hujjat uchun yuklab olish hali yoqilmagan — ekranda ko‘rish bepul.')}>{t('Yuklab olish')}</button>
        <span className="text-[12px] text-text-mute">{t('Bu hujjat uchun yuklab olish hali yoqilmagan — ekranda ko‘rish bepul.')}</span>
      </div>
      <QuraiBelgisi manba="hujjat" />
    </article>
  );
}
