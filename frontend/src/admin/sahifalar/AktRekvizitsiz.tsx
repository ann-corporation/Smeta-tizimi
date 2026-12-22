/**
 * «Rekvizitsiz aktlar» — kompaniyaning tasdiqlangan F2 aktlari orasida imzo sanasi yoki raqami yo'qlari, ommaviy to'ldirish bilan.
 * Yozish — MAVJUD akt_rekvizit_yoz_v1 (20270212012600): faqat metama'lumot, akt summasi/qatori/holati o'zgarmaydi; har akt o'z
 * operation_id va versiyasi bilan, audit serverda. Sana — TAKLIF (akt oyining oxirgi kuni): foydalanuvchi belgilab tasdiqlaydi.
 * O'qish ochilgandagina boshlanadi (mavjud akt-rekvizit o'qishi, 4 tadan).
 */
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { t, tilLocale } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { davrNomi } from '../../lib/f2-hujjat-korinish';
import { oyOxiriTaklif } from '../../lib/hujjat-toliqlik';
import { aktRekvizitOl, aktRekvizitYoz, rekvizitFunksiyaYoq, type RekvizitXato } from '../../api/t2-akt-rekvizit';
import { rekvizitXabari } from './AktRekvizit';

export type RekvizitsizAkt = { id: number; obyekt: string; oy: string | null; raqam: string | null };
type Qator = RekvizitsizAkt & {
  versiya: number; sanaBor: boolean; raqamBor: boolean; sana: string; taklif: string | null; yangiRaqam: string; belgi: boolean; xato?: string;
};

export function AktRekvizitsiz({ kompaniyaId, aktlar }: { kompaniyaId: number; aktlar: RekvizitsizAkt[] }) {
  const [ochiq, setOchiq] = useState(false);
  return (
    <section className="fz-card p-3 text-[13px]" data-testid="rekvizitsiz">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="fz-card__title">{t('Rekvizitsiz aktlar')}</h2>
        <span className="text-text-mute">{t('Imzo sanasi va raqamini bir yerda to‘ldiring; summalar o‘zgarmaydi.')}</span>
        <button type="button" className="fz-btn fz-btn--sm ml-auto" aria-expanded={ochiq} onClick={() => setOchiq(!ochiq)} data-testid="rekvizitsiz-och">
          {ochiq ? t('Yopish') : t('Tekshirish ({n} ta tasdiqlangan akt)', { n: aktlar.length })}</button>
      </div>
      {ochiq && <Tafsil key={kompaniyaId} kompaniyaId={kompaniyaId} aktlar={aktlar} />}
    </section>
  );
}

function Tafsil({ kompaniyaId, aktlar }: { kompaniyaId: number; aktlar: RekvizitsizAkt[] }) {
  const qc = useQueryClient();
  const [qatorlar, setQatorlar] = useState<Qator[] | null>(null);
  const [holat, setHolat] = useState<'bosh' | 'oqiyapti' | 'yoq' | 'tayyor'>('bosh');
  const [oqilmadi, setOqilmadi] = useState(0);
  const [band, setBand] = useState(false);
  const [natija, setNatija] = useState('');
  /* Qayta urinishda bir xil yozuv — bir xil operation_id (ikki marta yozilmaydi). */
  const operatsiyalar = useRef(new Map<string, string>());

  const oqi = async () => {
    setHolat('oqiyapti'); setOqilmadi(0);
    const bugun = bugunToshkent();
    const out: Qator[] = []; let xato = 0;
    for (let i = 0; i < aktlar.length; i += 4) {
      const qism = aktlar.slice(i, i + 4);
      const javoblar = await Promise.all(qism.map((a) => aktRekvizitOl(kompaniyaId, a.id).then((d) => ({ a, d }), (e: RekvizitXato) => ({ a, e }))));
      for (const j of javoblar) {
        if ('e' in j) { if (rekvizitFunksiyaYoq(j.e.code)) { setHolat('yoq'); return; } xato++; continue; }
        const r = j.d.rekvizit;
        const sanaBor = !!r?.imzo_sana; const raqamBor = !!(r?.raqam || j.a.raqam);
        if (sanaBor && raqamBor) continue;
        const taklif = sanaBor ? null : oyOxiriTaklif(j.a.oy, bugun);
        out.push({ ...j.a, versiya: j.d.versiya, sanaBor, raqamBor, sana: taklif ?? '', taklif, yangiRaqam: '', belgi: false });
      }
    }
    setOqilmadi(xato); setQatorlar(out); setHolat('tayyor');
  };
  /* Ochilishi bilan bir marta o'qiydi. */
  const boshlandi = useRef(false);
  useEffect(() => {
    if (boshlandi.current) return;
    boshlandi.current = true; void oqi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ozgar = (id: number, p: Partial<Qator>) => setQatorlar((q) => q?.map((x) => (x.id === id ? { ...x, ...p } : x)) ?? q);
  /** Yuboriladigan maydonlar: faqat BO'SH turganlari (mavjud rekvizit bu yerdan almashtirilmaydi). */
  const maydonlar = (x: Qator): Record<string, string> => ({
    ...(!x.sanaBor && x.sana ? { imzo_sana: x.sana, sana_manba: x.sana === x.taklif ? 'Taklif: akt oyining oxirgi kuni (foydalanuvchi tasdiqladi)' : 'Qo‘lda kiritildi' } : {}),
    ...(!x.raqamBor && x.yangiRaqam.trim() ? { raqam: x.yangiRaqam.trim(), raqam_manba: 'Qo‘lda kiritildi' } : {}),
  });
  const tayyor = (qatorlar ?? []).filter((x) => x.belgi && Object.keys(maydonlar(x)).length > 0);

  const saqla = async () => {
    if (band || !tayyor.length) return;
    setBand(true); setNatija('');
    let ok = 0; const xatolar = new Map<number, string>(); const saqlandi = new Map<number, Partial<Qator>>();
    for (const x of tayyor) {
      const m = maydonlar(x);
      const kalit = `${x.id}:${x.versiya}:${JSON.stringify(m)}`;
      if (!operatsiyalar.current.has(kalit)) operatsiyalar.current.set(kalit, crypto.randomUUID());
      const r = await aktRekvizitYoz({ kompaniyaId, aktId: x.id, kutilganVersiya: x.versiya, maydonlar: m, operationId: operatsiyalar.current.get(kalit) });
      if (r.ok) { ok++; saqlandi.set(x.id, { sanaBor: x.sanaBor || !!m.imzo_sana, raqamBor: x.raqamBor || !!m.raqam, versiya: r.versiya ?? x.versiya + 1 }); void qc.invalidateQueries({ queryKey: ['aktRekvizit', kompaniyaId, x.id] }); }
      else xatolar.set(x.id, rekvizitXabari(r.code));
    }
    setQatorlar((q) => (q ?? []).map((x) => ({ ...x, ...saqlandi.get(x.id), xato: xatolar.get(x.id), belgi: xatolar.has(x.id) })).filter((x) => !(x.sanaBor && x.raqamBor)));
    setNatija(t('Saqlandi: {n} ta akt', { n: ok }) + (xatolar.size ? ' · ' + t('saqlanmadi: {n}', { n: xatolar.size }) : ''));
    setBand(false);
  };

  if (holat === 'bosh' || holat === 'oqiyapti') return <p className="mt-2 text-text-mute" role="status">{t('Yuklanmoqda…')}</p>;
  if (holat === 'yoq') return <p className="fz-note mt-2" role="status" data-testid="rekvizitsiz-yoq">{t('Imzolangan rekvizitlar serverda hali yoqilmagan: o‘zgartirib bo‘lmaydi.')}</p>;
  const q = qatorlar ?? [];
  return (
    <div className="mt-2 flex flex-col gap-2">
      {oqilmadi > 0 && <p className="fz-note fz-note--warn" role="alert">{t('{n} ta aktni o‘qib bo‘lmadi — ro‘yxat to‘liq emas.', { n: oqilmadi })}
        <button type="button" className="fz-btn fz-btn--sm ml-2" onClick={() => void oqi()}>{t('Qayta urinish')}</button></p>}
      {natija && <p role="status" data-testid="rekvizitsiz-natija">{natija}</p>}
      {q.length === 0 ? (oqilmadi === 0 && <p className="text-text-mute" data-testid="rekvizitsiz-bosh">{t('Hamma tasdiqlangan aktda sana va raqam bor.')}</p>) : <>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-8 items-center gap-1.5"><input type="checkbox" className="h-4 w-4" data-testid="rekvizitsiz-hammasi" checked={q.every((x) => x.belgi)}
            onChange={(e) => setQatorlar(q.map((x) => ({ ...x, belgi: e.target.checked })))} />{t('Hammasini belgilash ({n})', { n: q.length })}</label>
          <button type="button" className="fz-btn fz-btn--sm fz-btn--primary ml-auto" disabled={band || !tayyor.length} onClick={() => void saqla()} data-testid="rekvizitsiz-saqla">
            {band ? t('Bajarilmoqda…') : t('Tasdiqlab saqlash ({n})', { n: tayyor.length })}</button>
        </div>
        <p className="text-[11px] text-text-mute">{t('Sana — taklif (akt oyining oxirgi kuni). Imzolangan qog‘ozdagi sana boshqa bo‘lsa, tuzating.')}</p>
        <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
          {q.map((x) => (
            <li key={x.id} className="grid grid-cols-1 gap-1 py-2 sm:grid-cols-[minmax(0,1fr)_11rem_9rem] sm:items-center sm:gap-3" data-testid={'rekvizitsiz-' + x.id}>
              <label className="flex min-w-0 items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={x.belgi} onChange={(e) => ozgar(x.id, { belgi: e.target.checked })} />
                <span className="min-w-0 break-words">{x.obyekt} · {x.oy ? davrNomi(x.oy, tilLocale()) || x.oy.slice(0, 7) : '—'} · № {x.raqam ?? '—'}</span></label>
              {x.sanaBor ? <span className="text-text-mute">{t('sana bor')}</span>
                : <input type="date" className="fz-input" aria-label={t('Imzo sanasi')} max={bugunToshkent()} value={x.sana} onChange={(e) => ozgar(x.id, { sana: e.target.value })} />}
              {x.raqamBor ? <span className="text-text-mute">{t('raqam bor')}</span>
                : <input className="fz-input" aria-label={t('Imzolangan akt raqami')} placeholder={t('Raqam')} maxLength={60} value={x.yangiRaqam} onChange={(e) => ozgar(x.id, { yangiRaqam: e.target.value })} />}
              {x.xato && <p role="alert" className="text-danger sm:col-span-3">{x.xato}</p>}
            </li>
          ))}
        </ul>
      </>}
    </div>
  );
}
