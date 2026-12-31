/**
 * KECHIKISH SABABLARI — kechikayotgan har ish yonida maydonda yozilgan to'xtalishlar (faqat o'qish) va obyekt/davr bo'yicha xulosa.
 * Dangasa: bo'lim ochilmaguncha so'rov yo'q. To'xtalish yozish — mavjud shakl («Qurilish maydoni» → Bugun), shu yerda yangi shakl yo'q.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { kechikishManbaOl, type KechikishManba } from '../../api/t2-kechikish-sabab';
import { funksiyaYoqmi, kodMatni } from '../../api/t2-maydon';
import { davoMatni, davrXulosasi, kechikishBoshi, kechikishSabablari, kechikkanlar, type KechikkanIsh, type ToxtashJami } from '../../lib/grafik/kechikish-sabab';
import type { GrafikNatija } from '../../lib/grafik/reja';
import { JAVOBGAR_NOMI, PROSTOY_SABAB_NOMI } from '../../lib/quruvchi/maydon';
import { isoMi, kunQosh } from '../../lib/quruvchi/umumiy';
import { PretenziyaQoralama } from '../pretenziya/PretenziyaQoralama';

const KORINADI = 20;
const son = (x: number) => String(x).replace('.', ',');

function Guruhlar({ j }: { j: ToxtashJami }) {
  return (
    <ul className="m-0 list-none p-0">
      {j.guruhlar.map((g) => (
        <li key={`${g.sabab}|${g.javobgar}`} className="flex flex-wrap justify-between gap-x-3 border-t border-border/40 py-1" data-testid="sabab-guruh">
          <span>{t(PROSTOY_SABAB_NOMI[g.sabab])} · <span className="text-text-dim">{t(JAVOBGAR_NOMI[g.javobgar])}</span></span>
          <span className="tabular-nums">{t('{soat} soat · {kun} kun', { soat: son(g.soat), kun: g.kun })}</span>
        </li>))}
    </ul>
  );
}

function Ish({ i, havola }: { i: KechikkanIsh; havola: string }) {
  return (
    <li className="rounded-md border border-border p-2" data-testid="kechikkan-ish" data-holat={i.holat}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <b className="min-w-0 break-words">{i.nom}</b>
        <span className="text-[11.5px] text-text-mute">{i.dan ?? '—'} → {i.gacha}</span>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <div><span className="block text-[11.5px] text-text-mute">{t('Kechikish')}</span><b className="text-danger" data-testid="ish-kechikish">{t('{n} ish kuni', { n: i.kechikishKun })}</b></div>
        <div><span className="block text-[11.5px] text-text-mute">{t('Yozilgan to‘xtalish')}</span>
          {i.ozi.soni > 0 ? <b data-testid="ish-toxtash">{t('{soat} soat · {kun} kun', { soat: son(i.ozi.soat), kun: i.ozi.kun })}</b> : <span className="text-warn" data-testid="ish-toxtash">{t('sabab yozilmagan')}</span>}</div>
      </div>
      {i.ozi.soni > 0 && <div className="mt-1"><Guruhlar j={i.ozi} /></div>}
      {i.obyekt.soni > 0 && <p className="m-0 mt-1 text-[12px] text-text-dim" data-testid="ish-obyekt-toxtash">{t('Shu davrda obyekt bo‘yicha, ishga bog‘lanmagan: {soat} soat · {kun} kun. Bu ishga tegishli ekani yozilmagan.', { soat: son(i.obyekt.soat), kun: i.obyekt.kun })}</p>}
      {i.qisman && <p className="m-0 mt-1 text-[11.5px] text-warn">{t('Davrning eski qismi o‘qilmadi — u yerda yozuv bo‘lishi mumkin.')}</p>}
      <Link to={havola} className="fz-btn mt-2 inline-flex min-h-[44px] items-center" data-testid="toxtash-yozish">{t('To‘xtalish yozish')}</Link>
    </li>
  );
}

export function KechikishSabablari({ natija, bugun, kompaniyaId, obyektId, obyektNom }: { natija: GrafikNatija; bugun: string; kompaniyaId: number; obyektId: number; obyektNom: string }) {
  const [ochiq, setOchiq] = useState(false);
  const kechikkan = useMemo(() => kechikkanlar(natija.qatorlar), [natija.qatorlar]);
  const razdellar = useMemo(() => new Set(natija.qatorlar.map((q) => q.id)), [natija.qatorlar]);
  const bosh = kechikishBoshi(kechikkan) ?? kunQosh(bugun, -30);
  const [davr, setDavr] = useState<{ dan: string; gacha: string } | null>(null); // null — sukut: eng erta kechikkan ishdan bugungacha
  const dan = davr?.dan ?? bosh; const gacha = davr?.gacha ?? bugun;
  const oqiDan = dan < bosh ? dan : bosh;
  const [m, setM] = useState<KechikishManba | null>(null);
  const [yangila, setYangila] = useState(0);
  const [hammasi, setHammasi] = useState(false);
  const oxirgi = useRef(0);

  useEffect(() => {
    if (!ochiq) return undefined;
    let tirik = true;
    setM(null);
    const majburiy = yangila !== oxirgi.current; oxirgi.current = yangila;
    void kechikishManbaOl({ kompaniyaId, obyektId, dan: oqiDan, gacha: bugun, razdellar, majburiy }).then((r) => { if (tirik) setM(r); }, () => { if (tirik) setM({ ok: false, code: 'TARMOQ' }); });
    return () => { tirik = false; };
  }, [ochiq, kompaniyaId, obyektId, oqiDan, bugun, razdellar, yangila]);

  const ishlar = useMemo(() => (m?.ok ? kechikishSabablari({ kechikkan, toxtash: m.toxtash, razdel: m.razdel, bugun, oqilganDan: m.oqilganDan }) : []), [m, kechikkan, bugun]);
  const jami = useMemo(() => (m?.ok ? davrXulosasi(m.toxtash, dan, gacha) : null), [m, dan, gacha]);
  const davrToxtash = useMemo(() => (m?.ok ? m.toxtash.filter((q) => q.holat === 'faol' && q.sana >= dan && q.sana <= gacha) : []), [m, dan, gacha]);
  const havola = `/admin/maydon?obyekt=${obyektId}&tab=bugun`;
  const sababsiz = ishlar.filter((i) => i.ozi.soni === 0).length;

  const nusxa = async () => {
    if (!m?.ok || !jami) return;
    try {
      await navigator.clipboard.writeText(davoMatni({ obyekt: obyektNom, dan, gacha, bugun, jami, ishlar: m.bogOqilmadi ? [] : ishlar, oqilganDan: m.oqilganDan }));
      toast(t('Xulosa nusxalandi (rus tilida) — xatga qo‘ying'), 'ok');
    } catch { toast(t('Nusxa olib bo‘lmadi'), 'danger'); }
  };
  const sanaKirit = (kalit: 'dan' | 'gacha', v: string) => { if (isoMi(v)) setDavr({ dan, gacha, [kalit]: v > bugun ? bugun : v }); };

  return (
    <details className="rounded-md border border-border bg-surface p-3 text-[13px]" data-testid="kechikish-sabablari" open={ochiq} onToggle={(e) => setOchiq((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold">{t('Kechikish sabablari (yozilgan to‘xtalishlar)')} · {kechikkan.length}</summary>
      {ochiq && !m && <p className="m-0 text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>}
      {m && !m.ok && <p role="alert" className="m-0 text-text-dim">{funksiyaYoqmi(m) ? t('To‘xtalish yozuvlari bu bazada hali yoqilmagan.') : t(kodMatni(m.code))}</p>}
      {m?.ok && jami && (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[12px] text-text-mute">{t('Yozilgan soatlar kechikishni to‘liq tushuntirmasligi mumkin: kechikkan kun va yozilgan to‘xtalish yonma-yon ko‘rsatiladi.')}</p>

          <section aria-label={t('Davr bo‘yicha xulosa')} data-testid="toxtash-xulosa">
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[12px] text-text-dim">{t('Davr: dan')}<input type="date" className="fz-input mt-1 block min-h-[44px]" value={dan} max={gacha} onChange={(e) => sanaKirit('dan', e.target.value)} /></label>
              <label className="text-[12px] text-text-dim">{t('gacha')}<input type="date" className="fz-input mt-1 block min-h-[44px]" value={gacha} min={dan} max={bugun} onChange={(e) => sanaKirit('gacha', e.target.value)} /></label>
              <button type="button" className="fz-btn min-h-[44px]" onClick={() => setYangila((n) => n + 1)}>{t('Yangilash')}</button>
              <button type="button" className="fz-btn min-h-[44px]" onClick={() => void nusxa()}>{t('Da‘vo xati uchun nusxa')}</button>
            </div>
            {dan > gacha ? <p role="alert" className="m-0 mt-2 text-danger">{t('Davr noto‘g‘ri: boshlanish tugashdan keyin.')}</p> : jami.soni === 0
              ? <p className="m-0 mt-2 text-text-mute">{t('Bu davrda to‘xtalish yozilmagan.')}</p>
              : <div className="mt-2"><Guruhlar j={jami} />
                <div className="flex justify-between border-t border-border py-1 font-semibold" data-testid="toxtash-jami"><span>{t('Jami')} ({t('{n} ta yozuv', { n: jami.soni })})</span><span className="tabular-nums">{t('{soat} soat · {kun} kun', { soat: son(jami.soat), kun: jami.kun })}</span></div></div>}
            {dan <= gacha && jami.soni > 0 && <div className="mt-2"><PretenziyaQoralama key={`${obyektId}|${dan}|${gacha}`} kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyektNom} toxtash={davrToxtash} /></div>}
            {dan < m.oqilganDan && <p className="m-0 mt-1 text-[11.5px] text-warn">{t('{sana} dan oldingi yozuvlar o‘qilmadi va xulosaga kirmagan.', { sana: m.oqilganDan })}</p>}
          </section>

          {m.bogOqilmadi ? <p role="alert" className="m-0 text-warn">{t('To‘xtalishlar qaysi ishga bog‘langani o‘qilmadi — ishlar bo‘yicha ko‘rsatilmadi. «Yangilash» ni bosing.')}</p>
            : ishlar.length === 0 ? <p className="m-0 text-text-mute">{t('Grafik bo‘yicha kechikayotgan ish yo‘q.')}</p>
              : <section aria-label={t('Kechikayotgan ishlar')}>
                {sababsiz > 0 && <p className="m-0 mb-2 text-warn" data-testid="sababsiz-soni">{t('{n} ta kechikayotgan ishda sabab yozilmagan', { n: sababsiz })}</p>}
                <ul className="m-0 flex list-none flex-col gap-2 p-0">{(hammasi ? ishlar : ishlar.slice(0, KORINADI)).map((i) => <Ish key={i.id} i={i} havola={havola} />)}</ul>
                {!hammasi && ishlar.length > KORINADI && <button type="button" className="fz-btn mt-2 min-h-[44px]" onClick={() => setHammasi(true)}>{t('Hammasini ko‘rsatish')} ({ishlar.length})</button>}
              </section>}
        </div>)}
    </details>
  );
}
