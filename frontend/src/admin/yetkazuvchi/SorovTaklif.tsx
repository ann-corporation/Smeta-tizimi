/**
 * SorovTaklif.tsx — kelgan so'rov: nima, qancha, qayerga, qachon; taklif formasi O'Z oxirgi narxlaridan, tarix bo'lmasa O'Z prays-listidan to'ldirilgan (manbasi bilan),
 * amal muddati va shartlar; yuborishdan oldin tijorat taklifi ko'rinishi. Boshqa yetkazuvchi narxi bu yerga kelmaydi.
 */
import { useEffect, useState } from 'react';
import { tenderTafsilotOl, tenderTaklifBer, type TenderTafsilot } from '../../api/t2-tender';
import { praysOl, type PraysQator } from '../../api/t2-yetkazuvchi';
import { praysdanTop } from '../../lib/yetkazuvchi/prays';
import { amalKuni, ozNarx, ozTarixi, type OzNarx } from '../../lib/yetkazuvchi/taklif-tarix';
import { bugunToshkent } from '../../lib/aosr-sana';
import { kunQosh } from '../../lib/laboratoriya/kub-statistika';
import { SavdoHujjati } from '../../components/buyurtma/Jonatma';
import { DateText, ErrorState, LoadingState, Quantity } from '../../umumiy/ui/tizim';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { NarxUsuli, tenderXato } from '../tender/tender-ui';
import { narxniOgir, taklifNarxi } from '../../lib/tender/pul';

const son = (v: string): number | null => {
  const s = v.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
};

export function SorovTaklif({ kompaniyaId, kompaniyaNom, egasiNom, rfqId, tarixIdlar, yuborildi }: {
  kompaniyaId: number; kompaniyaNom: string; egasiNom: string | null; rfqId: number; tarixIdlar: number[]; yuborildi: () => void;
}) {
  const [d, setD] = useState<TenderTafsilot | null>(null);
  const [xato, setXato] = useState('');
  const [narx, setNarx] = useState<Record<number, string>>({});
  const [qqsli, setQqsli] = useState(false);
  const [manba, setManba] = useState<Record<number, OzNarx>>({});
  const [praysdan, setPraysdan] = useState<Record<number, PraysQator>>({});
  const [kun, setKun] = useState<Record<number, string>>({});
  const [amal, setAmal] = useState('');
  const [yetkazish, setYetkazish] = useState('');
  const [qqs, setQqs] = useState('');
  const [tolov, setTolov] = useState('');
  const [band, setBand] = useState(false);
  const [korish, setKorish] = useState(false);
  const [tick, setTick] = useState(0);
  const tarixKaliti = tarixIdlar.join(',');

  useEffect(() => {
    let tirik = true;
    setD(null); setXato(''); setQqsli(false);
    void (async () => {
      const r = await tenderTafsilotOl(kompaniyaId, rfqId);
      if (!tirik) return;
      if (!r.ok) { setXato(r.error); return; }
      const x = r.natija;
      if (!x.rfq || !Array.isArray(x.qatorlar)) { setXato(t('Server noto‘g‘ri javob qaytardi')); return; }
      // Tarix xatosi formani to'xtatmaydi: narx shunchaki to'ldirilmaydi.
      const [eski, prays] = await Promise.all([Promise.all(tarixKaliti.split(',').filter(Boolean).slice(0, 20).map((id) => tenderTafsilotOl(kompaniyaId, Number(id)))), praysOl(kompaniyaId)]);
      if (!tirik) return;
      const { narxlar, shart } = ozTarixi(eski.flatMap((e) => (e.ok ? [e.natija] : [])), kompaniyaId, rfqId);
      const n: Record<number, string> = {}, m: Record<number, OzNarx> = {}, k: Record<number, string> = {}, p: Record<number, PraysQator> = {};
      for (const q of x.qatorlar) {
        const o = ozNarx(narxlar, q.nom, q.birlik, x.rfq.valyuta);
        if (o) { n[q.id] = String(o.narx); m[q.id] = o; if (o.muddatKun != null) k[q.id] = String(o.muddatKun); continue; }
        /* Prays-list so'mda va QQS siz: boshqa valyutadagi so'rovga qo'yilmaydi. */
        const pr = prays.ok && x.rfq.valyuta === 'UZS' ? praysdanTop(prays.qatorlar, q.nom, q.birlik) : null;
        if (pr) { n[q.id] = String(pr.narx); p[q.id] = pr; }
      }
      setNarx(n); setManba(m); setPraysdan(p); setKun(k);
      setQqs(x.rfq.qqs_foiz == null ? '' : String(x.rfq.qqs_foiz));
      setTolov(x.rfq.tolov_sharti ?? shart?.tolovSharti ?? '');
      setYetkazish(shart?.yetkazishNarx == null ? '' : String(shart.yetkazishNarx));
      setAmal(shart?.amalKun ? kunQosh(bugunToshkent(), shart.amalKun) : '');
      setD(x);
    })();
    return () => { tirik = false; };
  }, [kompaniyaId, rfqId, tarixKaliti, tick]);

  if (xato) return <ErrorState reason={xato} onRetry={() => setTick((x) => x + 1)} />;
  if (!d) return <LoadingState variant="form" rows={4} />;

  const yozilgan = d.qatorlar.filter((q) => (narx[q.id] ?? '').trim());
  const notogri = yozilgan.some((q) => !((son(narx[q.id]) ?? 0) > 0));
  const foiz = son(qqs);
  const hujjatNarxi = (n: number | null) => { if (n == null) return { narx: null }; const x = taklifNarxi(n, qqsli, foiz); return { narx: x.narx, narxQqsBilan: x.narx_qqs_bilan }; };
  const hujjatQatorlari = d.qatorlar.map((q) => ({ nom: q.nom, birlik: q.birlik, miqdor: Number(q.miqdor), ...hujjatNarxi(son(narx[q.id] ?? '')) }));
  const usul = (v: boolean) => {
    if (v === qqsli || foiz == null) return;
    setNarx((x) => Object.fromEntries(Object.entries(x).map(([k, m]) => { const n = son(m); return [k, n == null ? m : String(narxniOgir(n, v, foiz))]; })));
    setQqsli(v);
  };

  const yubor = async () => {
    if (!yozilgan.length || notogri) { toast(t('Narxlarni musbat son bilan yozing'), 'danger'); return; }
    if (qqsli && foiz == null) { toast(t('«QQS bilan» uchun avval QQS stavkasini yozing'), 'danger'); return; }
    if (amal && amalKuni(amal, bugunToshkent()) == null) { toast(t('Amal qilish sanasi ertadan boshlab bo‘lsin'), 'danger'); return; }
    setBand(true);
    const r = await tenderTaklifBer(kompaniyaId, {
      rfqId,
      qatorlar: yozilgan.map((q) => ({ rfq_qator_id: q.id, ...taklifNarxi(son(narx[q.id])!, qqsli, foiz), muddat_kun: son(kun[q.id] ?? ''), mavjud_miqdor: null })),
      shart: { yetkazish_narx: son(yetkazish), qqs_foiz: son(qqs), tolov_sharti: tolov.trim(), amal_kun: amal ? amalKuni(amal, bugunToshkent()) : null },
    });
    setBand(false);
    if (!r.ok) { toast(t(tenderXato(r)), 'danger'); return; }
    toast(t('Taklif yuborildi'), 'ok');
    yuborildi();
  };

  return (
    <div className="space-y-2 text-[12.5px]" data-testid="sorov-taklif">
      {d.rfq.izoh && <p className="m-0 whitespace-pre-wrap">{d.rfq.izoh}</p>}
      {d.rfq.muddat && <p className="m-0 text-text-mute">{t('Taklif qabul qilish muddati')}: <DateText value={d.rfq.muddat} /></p>}
      {d.rfq.qqs_bilan_narx && <NarxUsuli qqsli={qqsli} foiz={foiz} ozgardi={usul} />}
      <ul className="divide-y divide-border rounded-md border border-border">
        {d.qatorlar.map((q) => (
          <li key={q.id} className="grid gap-2 p-2 sm:grid-cols-[minmax(0,1fr)_150px_110px]">
            <div className="min-w-0">
              <p className="m-0 font-medium break-words">{q.nom}</p>
              <p className="m-0 text-text-mute"><Quantity value={Number(q.miqdor)} /> {q.birlik} · {t('qayerga')}: {q.yetkazish_joyi || '—'} · {t('qachon')}: <DateText value={q.talab_sana} /></p>
              {q.spets && <p className="m-0 text-text-mute break-words">{q.spets}</p>}
              {manba[q.id] && narx[q.id] === String(manba[q.id].narx) && <p className="m-0 text-[11.5px] text-ok" data-testid={`narx-manba-${q.id}`}>{t('O‘zingizning oxirgi narxingiz')}: «{manba[q.id].tender}», <DateText value={manba[q.id].yaratildi} /></p>}
              {praysdan[q.id] && narx[q.id] === String(praysdan[q.id].narx) && <p className="m-0 text-[11.5px] text-ok" data-testid={`narx-manba-${q.id}`}>{t('Prays-listingizdan')}: «{praysdan[q.id].nom}» — {t('tekshirib yuboring')}</p>}
              {!(narx[q.id] ?? '').trim() && <p className="m-0 text-[11.5px] text-text-mute">{t('Narx topilmadi: qo‘lda yozing. Prays-listga kiritsangiz keyingi safar o‘zi chiqadi. Bo‘sh qator taklifga kirmaydi.')}</p>}
            </div>
            <label className="flex flex-col gap-1">{qqsli ? t('Narx (QQS bilan)') : t('Narx (QQS siz)')}<MoneyInput aria-label={`${qqsli ? t('Narx (QQS bilan)') : t('Narx (QQS siz)')}: ${q.nom}`} value={narx[q.id] ?? ''} onValueChange={(v) => setNarx((x) => ({ ...x, [q.id]: v }))} /></label>
            <label className="flex flex-col gap-1">{t('Yetkazish, kun')}<input inputMode="numeric" aria-label={`${t('Yetkazish, kun')}: ${q.nom}`} value={kun[q.id] ?? ''} onChange={(e) => setKun((x) => ({ ...x, [q.id]: e.target.value }))} /></label>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1">{t('Taklif amal qiladi (sana)')}<input type="date" min={kunQosh(bugunToshkent(), 1)} value={amal} onChange={(e) => setAmal(e.target.value)} /></label>
        <label className="flex flex-col gap-1">{t('Yetkazib berish narxi')}<MoneyInput value={yetkazish} onValueChange={setYetkazish} /></label>
        <label className="flex flex-col gap-1">{t('QQS, %')}<input inputMode="decimal" value={qqs} onChange={(e) => setQqs(e.target.value)} /></label>
        <label className="flex flex-col gap-1">{t('To‘lov sharti')}<input value={tolov} maxLength={500} onChange={(e) => setTolov(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary" disabled={band || d.ruxsat?.taklif === false} onClick={() => void yubor()}>{band ? t('Yuborilmoqda…') : t('Taklif yuborish')}</button>
        <button type="button" className="fz-btn" onClick={() => setKorish(true)}>{t('Tijorat taklifi ko‘rinishi')}</button>
        {d.ruxsat?.taklif === false && <span className="self-center text-text-mute">{t('Taklif berishga ruxsatingiz yo‘q')}</span>}
      </div>
      {korish && <SavdoHujjati sarlavha={t('Tijorat taklifi')} raqam={d.rfq.raqam ?? String(d.rfq.id)} sana={bugunToshkent()} beruvchi={kompaniyaNom} oluvchi={egasiNom ?? '—'}
        qatorlar={hujjatQatorlari} qqsFoiz={son(qqs)} yetkazishNarx={son(yetkazish)} valyuta={d.rfq.valyuta}
        shartlar={[[t('So‘rov'), d.rfq.nom], [t('Taklif amal qiladi (sana)'), amal ? amal.split('-').reverse().join('.') : null], [t('To‘lov sharti'), tolov]]} yop={() => setKorish(false)} />}
    </div>
  );
}
