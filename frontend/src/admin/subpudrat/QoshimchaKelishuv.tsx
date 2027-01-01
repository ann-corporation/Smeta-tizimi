/**
 * «Qo'shimcha kelishuv»: imzodan keyin narx/hajm/tarkib faqat shu yo'l bilan o'zgaradi. Ikki tomondan taklif → farq (qator
 * qo'shildi/olindi/o'zgardi) va pul ta'siri → qarshi tomon qabul qiladi yoki rad etadi. Marja faqat bosh pudratchida (BpMarja).
 */
import { useEffect, useRef, useState } from 'react';
import { Money, Quantity } from '../../umumiy/ui/tizim';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { toast } from '../../umumiy/ui/Toast';
import { ayirma2 } from '../../lib/hisob-yadro';
import { t } from '../../i18n/til';
import { qkJavob, qkYubor, yangiOperationId, type KirQator, type Param, type Tomon, type Usul, type Versiya } from './api';
import { ajratiladimi, daraxtQur, type Daraxt } from './daraxt';
import { smetaBirlikNarxi, type SmetaFarq } from './tavsiya';
import { ajratishDaraxtiOl } from './daraxtOl';
import { FaqatBoshqaruv, useSubBoshqaradi } from './FaqatBoshqaruv';
import { versiyaFarqi } from './farq';
import { versiyaQqsBilan } from './jarayonHisob';
import { sababMatni, xatoMatni } from './matn';
import type { Rad } from './api';

const son = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));
const korsat = (n: number | null) => (n == null ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: 6 }));
const radMatni = (r: Rad) => xatoMatni(r) + (r.qatorlar.length ? ` (${r.qatorlar.slice(0, 3).map((x) => sababMatni(x.sabab, x.qolgan_hajm)).join('; ')})` : '');

/** Kutayotgan taklif: farq + pul «hozir → keyin» + javob. */
export function QkKutayotgan({ kid, qamrovId, joriy, taklif, usul, qqs, tomon, yangila }: {
  kid: number; qamrovId: number; joriy: Versiya; taklif: Versiya; usul: Usul; qqs: number; tomon: Tomon; yangila: () => void;
}) {
  const [izoh, setIzoh] = useState('');
  const [band, setBand] = useState(false);
  const meniki = taklif.kim_tomon === tomon;
  const boshqaradi = useSubBoshqaradi();
  const f = versiyaFarqi(joriy, taklif);
  const eski = versiyaQqsBilan(joriy, usul, qqs);
  const yangi = versiyaQqsBilan(taklif, usul, qqs);

  async function javob(j: 'qabul' | 'rad' | 'bekor') {
    if (band) return;
    setBand(true);
    const r = await qkJavob(kid, { id: qamrovId, raqam: taklif.raqam, javob: j, izoh: izoh.trim() || undefined });
    setBand(false);
    if (!r.ok) { toast(radMatni(r), 'danger'); yangila(); return; }
    toast(j === 'qabul' ? t('Qo‘shimcha kelishuv kuchga kirdi.') : j === 'rad' ? t('Rad etildi.') : t('Taklif qaytarib olindi.'), 'ok');
    yangila();
  }

  return (
    <section className="fz-panel flex flex-col gap-2" aria-label={t('Qo‘shimcha kelishuv')} data-testid="qk-kutayotgan">
      <h3 className="m-0 text-[15px] font-semibold">{meniki ? t('Qo‘shimcha kelishuv: qarshi tomon javobi kutilmoqda') : t('Qo‘shimcha kelishuv taklifi keldi')}</h3>
      <div className="flex flex-wrap items-end gap-6">
        <div><div className="text-[12px] text-text-mute">{t('Hozir (QQS bilan)')}</div><Money value={eski} className="font-semibold" /></div>
        <div><div className="text-[12px] text-text-mute">{t('Keyin (QQS bilan)')}</div><Money value={yangi} className="text-[20px] font-semibold" /></div>
        <div><div className="text-[12px] text-text-mute">{tomon === 'bp' ? t('Subpudratchiga to‘lovingiz farqi') : t('Sizga to‘lanadigan summa farqi')}</div><Money value={ayirma2(yangi, eski)} signed className="font-semibold" /></div>
      </div>
      {f.kEdi != null && <p className="sp-ozgardi m-0 text-[13px]">{t('Koeffitsient: {a} → {b}', { a: korsat(f.kEdi), b: korsat(taklif.param.k ?? null) })}</p>}
      {f.foizlar.length > 0 && <p className="sp-ozgardi m-0 text-[13px]">{t('Foizlar o‘zgargan: {a}', { a: f.foizlar.map((x) => `${x.edi} → ${x.boldi}`).join('; ') })}</p>}
      <ul className="m-0 flex max-h-[40vh] list-none flex-col gap-1 overflow-auto p-0 text-[13px]">
        {f.qatorlar.map((x) => (
          <li key={x.qator.qator_id} className="sp-ozgardi flex flex-wrap items-baseline gap-2" data-tur={x.tur}>
            <span>{x.qator.nom}</span>
            {x.tur === 'yangi' ? <span><b>{t('qo‘shildi')}</b>: <Quantity value={x.qator.hajm} /> {x.qator.birlik} × <Money value={x.qator.ish_narx} /></span>
              : x.tur === 'olindi' ? <b>{t('olib tashlandi')}</b> : (
                <span className="tabular-nums">
                  {x.narxEdi !== x.qator.ish_narx && <>{t('narx')}: <s>{korsat(x.narxEdi)}</s> → <b>{korsat(x.qator.ish_narx)}</b> </>}
                  {x.hajmEdi !== x.qator.hajm && <>{t('hajm')}: <s>{korsat(x.hajmEdi)}</s> → <b>{korsat(x.qator.hajm)}</b></>}
                </span>
              )}
          </li>
        ))}
      </ul>
      {taklif.izoh && <p className="m-0 text-[13px]">«{taklif.izoh}»</p>}
      {!meniki && boshqaradi && <input className="px-2 py-1 text-[13px]" maxLength={1000} placeholder={t('Izoh (ixtiyoriy)')} aria-label={t('Izoh')} value={izoh} onChange={(e) => setIzoh(e.target.value)} />}
      <div className="flex flex-wrap justify-end gap-2"><FaqatBoshqaruv>
        {meniki ? <button type="button" className="fz-btn" disabled={band} onClick={() => void javob('bekor')}>{t('Taklifni qaytarib olish')}</button> : (
          <>
            <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void javob('rad')}>{t('Rad etaman')}</button>
            <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void javob('qabul')}>{t('Qabul qilaman')}</button>
          </>
        )}
      </FaqatBoshqaruv></div>
    </section>
  );
}

type Satr = { qator_id: number; nom: string | null; birlik: string | null; hajm: string; narx: string; asl: { hajm: number | null; narx: number | null } | null; olindi: boolean };

/** Taklif tuzish: joriy ro'yxat oldindan to'ldirilgan, faqat o'zgartirishni yozadi. Yangi ishni faqat bosh pudratchi qo'shadi. */
export function QkTuzish({ kid, qamrovId, joriy, usul, tomon, hajmGina, obyektId, boshlangich, boshIzoh, yopish, yangila }: {
  kid: number; qamrovId: number; joriy: Versiya; usul: Usul; tomon: Tomon; obyektId: number | null;
  /** Subpudratchi: koeffitsientli kelishuvda narxni bosh pudratchi taklif qiladi — bu yerda faqat hajm, narx ko'rsatiladi. */
  hajmGina?: boolean; yopish: () => void; yangila: () => void;
  /** Tizim tayyorlab bergan farq (smeta o'zgargani): hajm yangilanadi yoki qator olinadi. */
  boshlangich?: SmetaFarq[];
  boshIzoh?: string;
}) {
  const [satrlar, setSatrlar] = useState<Satr[]>(() => joriy.qatorlar.map((q) => {
    const f = boshlangich?.find((x) => x.qator_id === q.qator_id);
    const hajm = f?.smeta ?? q.hajm;
    return {
      qator_id: q.qator_id, nom: q.nom, birlik: q.birlik, hajm: hajm == null ? '' : String(hajm), narx: q.birlik_narx == null ? '' : String(q.birlik_narx),
      asl: { hajm: q.hajm, narx: q.birlik_narx }, olindi: f != null && f.smeta == null,
    };
  }));
  const [k, setK] = useState(joriy.param.k == null ? '' : String(joriy.param.k));
  const [foizlar, setFoizlar] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(joriy.param.foizlar ?? {}).map(([a, b]) => [a, String(b)])));
  const [izoh, setIzoh] = useState(boshIzoh ?? (boshlangich?.length ? t('Smeta hajmi o‘zgargani sababli.') : ''));
  const [band, setBand] = useState(false);
  const [d, setD] = useState<Daraxt | null>(null);
  const op = useRef<{ iz: string; id: string } | null>(null);

  useEffect(() => {
    if (tomon !== 'bp' || obyektId == null) return;
    let bekor = false;
    void ajratishDaraxtiOl(obyektId).then((r) => {
      if (!bekor && r.ok) setD(daraxtQur(r.qatorlar));
    });
    return () => { bekor = true; };
  }, [obyektId, tomon]);

  const yoz = (id: number, p: Partial<Satr>) => setSatrlar((s) => s.map((x) => (x.qator_id === id ? { ...x, ...p } : x)));

  /* Saqlashdan OLDINGI tekshiruv (faqat bosh pudratchi smetani ko'radi): hajm smetadan ko'p — to'xtatiladi; qimmat narx — ogohlantiriladi. */
  const hajmOrtiq = (s: Satr): boolean => { const q = d?.id.get(s.qator_id); return !s.olindi && q?.hajm != null && son(s.hajm) > q.hajm + 0.000001; };
  const qimmat = (s: Satr): number | null => {
    if (!d || usul !== 'birlik' || s.olindi || s.narx.trim() === '') return null;
    const n = smetaBirlikNarxi(d, s.qator_id);
    return n != null && son(s.narx) > n ? n : null;
  };

  async function yubor() {
    if (band) return;
    if (satrlar.some(hajmOrtiq)) { toast(t('Smeta hajmidan ko‘p qator bor — hajmni tuzating.'), 'warn'); return; }
    const qatorlar: KirQator[] = [];
    for (const s of satrlar) {
      if (s.olindi) continue;
      const hajm = s.hajm.trim() === '' ? null : son(s.hajm);
      const narx = s.narx.trim() === '' ? null : son(s.narx);
      if ((hajm != null && !(hajm > 0)) || (s.asl == null && hajm == null)) { toast(t('Hajm 0 dan katta bo‘lsin.'), 'warn'); return; }
      if (usul === 'birlik' && !hajmGina && ((narx != null && !(narx >= 0)) || (s.asl == null && narx == null))) { toast(t('Har bir ish qatoriga narx kiriting.'), 'warn'); return; }
      qatorlar.push({ qator_id: s.qator_id, ...(hajm != null && hajm !== s.asl?.hajm ? { hajm } : {}), ...(usul === 'birlik' && !hajmGina && narx != null && narx !== s.asl?.narx ? { narx } : {}) });
    }
    if (!qatorlar.length) { toast(t('Kamida bitta ish qolishi kerak.'), 'warn'); return; }
    let param: Param | undefined;
    if (usul === 'koef' && son(k) !== joriy.param.k) {
      if (!(son(k) > 0 && son(k) <= 10)) { toast(t('Koeffitsient 0 dan katta, 10 gacha bo‘lsin.'), 'warn'); return; }
      param = { k: son(k) };
    }
    if (usul === 'foiz') param = { foizlar: Object.fromEntries(Object.entries(foizlar).filter(([, v]) => v.trim() !== '').map(([a, v]) => [a, son(v)])) };
    const iz = JSON.stringify([qatorlar, param, izoh]);
    if (op.current?.iz !== iz) op.current = { iz, id: yangiOperationId() };
    setBand(true);
    const r = await qkYubor(kid, { id: qamrovId, versiya: joriy.raqam, qatorlar, param, izoh: izoh.trim() || undefined, operationId: op.current.id });
    setBand(false);
    if (!r.ok) { toast(radMatni(r), 'danger'); return; }
    toast(t('Qo‘shimcha kelishuv taklifi yuborildi.'), 'ok');
    yopish(); yangila();
  }

  const bosh = d ? d.qatorlar.filter((q) => ajratiladimi(d, q) && (q.hajm ?? 0) > 0 && !satrlar.some((s) => s.qator_id === q.id)) : [];
  return (
    <section className="fz-panel flex flex-col gap-2" aria-label={t('Qo‘shimcha kelishuv taklifi')} data-testid="qk-tuzish">
      <h3 className="m-0 text-[14px] font-semibold">{t('Qo‘shimcha kelishuv: nimani o‘zgartiramiz?')}</h3>
      {usul === 'koef' && <label className="flex items-center gap-2 text-[13px]">{t('Koeffitsient')}<input className="w-[90px] px-2 py-1 text-right" inputMode="decimal" value={k} onChange={(e) => setK(e.target.value)} /></label>}
      {usul === 'foiz' && (
        <div className="flex flex-wrap gap-3 text-[13px]">
          {Object.keys(joriy.param.foizlar ?? { 'ПРОЧИЕ_ПОДРЯДЧИК': 0 }).map((kod) => (
            <label key={kod} className="flex items-center gap-2">{t('Foiz, %')}<input className="w-[72px] px-2 py-1 text-right" inputMode="decimal" value={foizlar[kod] ?? ''} onChange={(e) => setFoizlar({ ...foizlar, [kod]: e.target.value })} /></label>
          ))}
        </div>
      )}
      <ul className="m-0 flex max-h-[45vh] list-none flex-col gap-2 overflow-auto p-0 text-[13px]">
        {satrlar.map((s) => (
          <li key={s.qator_id} className="flex flex-wrap items-center justify-between gap-2">
            <span className={`min-w-0 flex-1 basis-[200px] ${s.olindi ? 'line-through text-text-mute' : ''}`}>{s.nom}</span>
            <label className="flex items-center gap-1">{t('Hajm')}<input className="w-[100px] px-2 py-1 text-right" inputMode="decimal" disabled={s.olindi} aria-label={t('Hajm: {nom}', { nom: s.nom ?? '' })} value={s.hajm} onChange={(e) => yoz(s.qator_id, { hajm: e.target.value })} />{s.birlik}</label>
            {hajmGina && <span className="tabular-nums text-text-dim">{t('narx')}: {korsat(s.asl?.narx ?? null)}</span>}
            {usul === 'birlik' && !hajmGina && <MoneyInput className="w-[130px] px-2 py-1 text-right" disabled={s.olindi} aria-label={t('Narx: {nom}', { nom: s.nom ?? '' })} value={s.narx} onValueChange={(v) => yoz(s.qator_id, { narx: v })} />}
            <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => (s.asl ? yoz(s.qator_id, { olindi: !s.olindi }) : setSatrlar((x) => x.filter((y) => y.qator_id !== s.qator_id)))}>{s.olindi ? t('Qaytarish') : t('Olib tashlash')}</button>
            {hajmOrtiq(s) && <span className="w-full text-[12px] text-danger" role="alert">{t('Smeta hajmidan ko‘p.')}</span>}
            {qimmat(s) != null && <span className="w-full text-[12px] text-warn">{t('Narx smetadagidan qimmat (smetada {n}).', { n: korsat(qimmat(s)) })}</span>}
          </li>
        ))}
      </ul>
      {tomon === 'bp' && bosh.length > 0 && (
        <select className="max-w-full px-2 py-1 text-[13px]" aria-label={t('Smetadan ish qo‘shish')} value="" onChange={(e) => {
          const q = bosh.find((x) => x.id === Number(e.target.value));
          if (q) setSatrlar((s) => [...s, { qator_id: q.id, nom: q.nom, birlik: q.birlik, hajm: '', narx: '', asl: null, olindi: false }]);
        }}>
          <option value="">{t('+ Smetadan ish qo‘shish')}</option>
          {bosh.map((q) => <option key={q.id} value={q.id}>{q.nom}</option>)}
        </select>
      )}
      <input className="px-2 py-1 text-[13px]" maxLength={1000} placeholder={t('Nima uchun o‘zgaryapti? (ixtiyoriy)')} aria-label={t('Izoh')} value={izoh} onChange={(e) => setIzoh(e.target.value)} />
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="fz-btn fz-btn--ghost" onClick={yopish}>{t('Ortga')}</button>
        <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void yubor()}>{t('Taklifni yuborish')}</button>
      </div>
    </section>
  );
}
