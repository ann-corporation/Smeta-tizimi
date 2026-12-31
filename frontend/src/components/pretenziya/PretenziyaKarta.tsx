/**
 * Bitta pretenziya: qayd, holat (topshirildi → javob → yopildi), summa, dalillar, tarix. Topshirildi — odam o'zi topshirganini qayd qiladi: tizim xat yubormaydi.
 * Topshirilgandan keyingi har o'zgarish sabab bilan; eski qiymat tarixda qoladi.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { pretenziyaDalil, pretenziyaHolat, pretenziyaManbaOl, pretenziyaOl, pretenziyaSumma, pretenziyaTuzat, type HolatAmal, type PretenziyaIsh, type PretenziyaNatija } from '../../api/t2-pretenziya';
import { MAVZU_NOMI, NATIJALAR, NATIJA_NOMI, TARIX_NOMI, YONALISH_NOMI, holatNomi, shaklQur, shaklYuk, type Natija, type Pretenziya, type PretenziyaManba, type PretenziyaTafsil } from '../../lib/pretenziya/model';
import { xatMaydonlari, type PretenziyaXat } from '../../lib/pretenziya/xat';
import { useAmalId } from '../shartnoma-liniya/useAmalId';
import { PretenziyaDalillar } from './PretenziyaDalillar';
import { PretenziyaForma } from './PretenziyaForma';
import { PretenziyaSumma } from './PretenziyaSumma';
import { Maydon, kirish, matnKirish, tugma, xatoMatni } from './umumiy';

type AmalShakl = { amal: HolatAmal; sana: string; muddat: string; raqam: string; natija: Natija | ''; matn: string; hujjat: number | null; sabab: string };
const AMAL_NOMI: Record<HolatAmal, () => string> = { topshir: () => t('Topshirildi deb belgilash'), javob: () => t('Javobni yozish'), yop: () => t('Yopish: ish tugadi'), qayta_och: () => t('Qayta ochish'), bekor: () => t('Bekor qilish') };
const amallari = (p: Pretenziya): HolatAmal[] => (p.holat === 'qoralama' ? ['topshir', 'bekor'] : p.holat === 'ochiq' ? ['javob', 'yop', 'bekor'] : p.holat === 'javob_berildi' ? ['yop', 'javob', 'bekor'] : p.holat === 'yopildi' ? ['qayta_och'] : []);

function Qator({ nom, children }: { nom: string; children: ReactNode }) {
  return <div className="flex flex-wrap justify-between gap-x-3 border-t border-border/40 py-1"><span className="text-text-mute">{nom}</span><span className="min-w-0 break-words text-right">{children}</span></div>;
}
const Yoq = () => <span className="text-text-mute">{t('yozilmagan')}</span>;

export function PretenziyaKarta({ kompaniyaId, id, bugun, onOzgardi, onYop, onXat }: {
  kompaniyaId: number; id: number; bugun: string; onOzgardi: () => void; onYop: () => void; onXat?: (x: PretenziyaXat) => void;
}) {
  const [r, setR] = useState<PretenziyaNatija<PretenziyaTafsil> | null>(null);
  const [manba, setManba] = useState<PretenziyaManba | null>(null);
  const [tahrir, setTahrir] = useState(false);
  const [a, setA] = useState<AmalShakl | null>(null);
  const [band, setBand] = useState(false);
  const navbat = useRef(0);
  const op = useAmalId();

  const yukla = useCallback(async () => {
    const men = ++navbat.current;
    const x = await pretenziyaOl(kompaniyaId, id);
    if (navbat.current === men) setR(x);
  }, [kompaniyaId, id]);
  useEffect(() => { setR(null); setManba(null); setTahrir(false); setA(null); void yukla(); return () => { navbat.current += 1; }; }, [yukla]);

  const yubor = async (ish: PretenziyaIsh, matn: string) => {
    if (band) return false;
    setBand(true); const x = await ish(); setBand(false);
    if (!x.ok) { toast(xatoMatni(x), 'danger'); if (x.code === 'STALE_VERSION') void yukla(); return false; }
    op.tozala(); toast(matn, 'ok'); setTahrir(false); setA(null); setManba(null); void yukla(); onOzgardi();
    return true;
  };
  /** Tahrir va javob shakli uchun manba (a'zolar, hujjatlar) faqat kerak bo'lganda o'qiladi; har saqlashdan keyin yangilanadi (yuklangan fayl tanlovda chiqsin). */
  const manbaOl = async (shartnomaId: number): Promise<PretenziyaManba | null> => {
    if (manba) return manba;
    const x = await pretenziyaManbaOl(kompaniyaId, { shartnomaId });
    if (!x.ok) { toast(xatoMatni(x), 'danger'); return null; }
    setManba(x.data); return x.data;
  };

  if (!r) return <div className="skel h-40 rounded-md" aria-busy="true" />;
  if (!r.ok) return <div role="alert" className="rounded-md border border-border p-3"><p className="m-0 text-danger">{xatoMatni(r)}</p><button type="button" className={`${tugma} mt-2`} onClick={onYop}>{t('Yopish')}</button></div>;
  const { p } = r.data;
  const yopiq = p.holat === 'yopildi' || p.holat === 'bekor';
  const shartnoma = manba?.shartnomalar.find((s) => s.id === p.shartnomaId) ?? null;
  const tahrirda = tahrir && shartnoma != null && manba != null; // shakl chizib bo'lmasa — karta va tugmalari joyida qoladi
  const javobTuzat = a?.amal === 'javob' && p.holat === 'javob_berildi';
  const sababKerak = a != null && (a.amal === 'yop' || a.amal === 'qayta_och' || a.amal === 'bekor' || javobTuzat);

  const amalOch = async (amal: HolatAmal) => {
    if (amal === 'javob' && !await manbaOl(p.shartnomaId)) return;
    setTahrir(false);
    setA({ amal, sana: amal === 'javob' ? p.javobSana ?? '' : '', muddat: p.javobMuddati ?? '', raqam: p.raqam ?? '', natija: amal === 'javob' ? p.natija ?? '' : '', matn: p.javobMatn ?? '', hujjat: p.javobDocumentId, sabab: '' });
  };
  const tuzatOch = async () => {
    const x = await manbaOl(p.shartnomaId);
    if (!x) return;
    if (!x.shartnomalar.some((s) => s.id === p.shartnomaId)) { toast(xatoMatni({ code: 'SHARTNOMA_NOT_FOUND' }), 'danger'); return; }
    setTahrir(true);
  };
  const amalYubor = async () => {
    if (!a) return;
    const xato = (code: string) => toast(xatoMatni({ code }), 'danger');
    if (a.amal === 'javob' && !a.natija) return xato('NATIJA_KERAK');
    if (a.amal === 'topshir' || a.amal === 'javob') {
      if (!a.sana) return xato('SANA_KERAK');
      if (a.sana > bugun) return xato('SANA_KELAJAKDA');
      if (a.amal === 'topshir' && a.muddat && a.muddat < a.sana) return xato('MUDDAT_SANADAN_OLDIN');
      if (a.amal === 'javob' && p.sana && a.sana < p.sana) return xato('JAVOB_SANADAN_OLDIN');
    }
    if (sababKerak && a.sabab.trim().length < 3) return xato('SABAB_KERAK');
    const malumot = a.amal === 'topshir' ? { sana: a.sana, javob_muddati: a.muddat || null, raqam: a.raqam.trim() } : a.amal === 'javob' ? { natija: a.natija, sana: a.sana, matn: a.matn.trim(), document_id: a.hujjat } : undefined;
    const yuk = { id: p.id, versiya: p.versiya, amal: a.amal, malumot, sabab: sababKerak ? a.sabab.trim() : null };
    await yubor(() => pretenziyaHolat({ kompaniyaId, ...yuk, operationId: op(yuk) }), t('Saqlandi'));
    return undefined;
  };

  return (
    <article className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3 text-[12.5px]" data-testid="pretenziya-karta" data-holat={p.holat}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0"><b className="break-words text-[13.5px]">{t(MAVZU_NOMI[p.mavzu])} · {p.tomonNom}</b>
          <div className="text-text-mute">{t(YONALISH_NOMI[p.yonalish])} · <span data-testid="pretenziya-holat">{t(holatNomi(p.holat, p.yonalish))}</span></div></div>
        <button type="button" className={`${tugma} fz-btn--ghost shrink-0`} onClick={onYop}>{t('Yopish')}</button>
      </header>

      {tahrirda ? (
        <PretenziyaForma key={p.versiya} shartnoma={shartnoma} manba={manba} bosh={shaklQur(p)} obyektNom={p.obyekt} joriy={p.holat} bugun={bugun} band={band} onYop={() => setTahrir(false)}
          onSaqla={(f, rol) => { const yuk = { id: p.id, versiya: p.versiya, malumot: shaklYuk(f, rol ?? p.tomonRol, p.holat), sabab: f.sabab.trim() || null }; void yubor(() => pretenziyaTuzat({ kompaniyaId, ...yuk, operationId: op(yuk) }), t('Pretenziya saqlandi')); }} />
      ) : (
        <section aria-label={t('Pretenziya qaydi')}>
          <p className="m-0 mb-1 whitespace-pre-wrap break-words" lang="ru">{p.matn}</p>
          {p.talab && <p className="m-0 mb-1 whitespace-pre-wrap break-words"><span className="text-text-mute">{t('Talab')}: </span><span lang="ru">{p.talab}</span></p>}
          <Qator nom={t('Xat raqami')}>{p.raqam ?? <Yoq />}</Qator>
          <Qator nom={p.yonalish === 'bizga' ? t('Kelgan sana') : t('Topshirilgan sana')}>{p.sana ? sanaKorinish(p.sana) : p.holat === 'qoralama' ? t('hali topshirilmagan') : <Yoq />}</Qator>
          <Qator nom={t('Javob muddati')}>{p.javobMuddati ? <span className={p.holat === 'ochiq' && p.javobMuddati < bugun ? 'font-semibold text-danger' : ''}>{sanaKorinish(p.javobMuddati)}</span> : t('belgilanmagan')}</Qator>
          <Qator nom={t('Obyekt')}>{p.obyekt ?? t('butun shartnoma')}</Qator>
          <Qator nom={t('Mas’ul')}>{p.masul ?? t('belgilanmagan')}</Qator>
          {p.xatDocumentId != null && <Qator nom={t('Xat fayli')}><a className="text-accent hover:underline" href={hujjatYuklabOlishUrl(p.xatDocumentId)} download>{p.xatFayl ?? `#${p.xatDocumentId}`}</a></Qator>}
          {p.natija && <Qator nom={t('Javob')}><b>{t(NATIJA_NOMI[p.natija])}</b>, {p.javobSana ? sanaKorinish(p.javobSana) : '—'}{p.javobMatn && <span className="block whitespace-pre-wrap text-left">{p.javobMatn}</span>}
            {p.javobDocumentId != null && <a className="block text-accent hover:underline" href={hujjatYuklabOlishUrl(p.javobDocumentId)} download>{p.javobFayl ?? `#${p.javobDocumentId}`}</a>}</Qator>}
        </section>)}

      {!tahrirda && !a && (
        <div className="flex flex-wrap gap-2">
          {r.data.yozish && amallari(p).map((x, i) => <button key={x} type="button" className={`${tugma} ${i === 0 ? 'fz-btn--primary' : ''}`} disabled={band} onClick={() => void amalOch(x)}>{x === 'javob' && p.holat === 'javob_berildi' ? t('Javobni tuzatish') : AMAL_NOMI[x]()}</button>)}
          {r.data.yozish && !yopiq && <button type="button" className={tugma} disabled={band} onClick={() => void tuzatOch()}>{t('Tuzatish')}</button>}
          {onXat && p.yonalish === 'bizdan' && p.holat !== 'bekor' && <button type="button" className={tugma} onClick={() => onXat(xatMaydonlari(r.data))}>{t('Xat loyihasi')}</button>}
        </div>)}

      {a && (
        <div className="grid grid-cols-1 gap-2 rounded-md border border-border p-2 sm:grid-cols-2" data-testid="amal-forma">
          <b className="sm:col-span-2">{javobTuzat ? t('Javobni tuzatish') : AMAL_NOMI[a.amal]()}</b>
          {a.amal === 'topshir' && <p className="m-0 text-text-mute sm:col-span-2">{t('Tizim xatni yubormaydi: imzolangan xatni o‘zingiz topshirgan bo‘lsangiz, shu yerda qayd qiling.')}</p>}
          {a.amal === 'javob' && <Maydon nom={t('Javob natijasi')}><select className={kirish} value={a.natija} onChange={(e) => setA({ ...a, natija: e.target.value as Natija | '' })}><option value="">{t('— tanlang —')}</option>{NATIJALAR.map((n) => <option key={n} value={n}>{t(NATIJA_NOMI[n])}</option>)}</select></Maydon>}
          {(a.amal === 'topshir' || a.amal === 'javob') && <Maydon nom={a.amal === 'topshir' ? t('Topshirilgan sana') : t('Javob sanasi')}><input type="date" className={kirish} max={bugun} value={a.sana} onChange={(e) => setA({ ...a, sana: e.target.value })} /></Maydon>}
          {a.amal === 'topshir' && <><Maydon nom={t('Javob muddati')}><input type="date" className={kirish} value={a.muddat} onChange={(e) => setA({ ...a, muddat: e.target.value })} /></Maydon>
            <Maydon nom={t('Xat raqami')}><input className={kirish} maxLength={60} value={a.raqam} onChange={(e) => setA({ ...a, raqam: e.target.value })} /></Maydon></>}
          {a.amal === 'javob' && <><Maydon nom={t('Javob fayli (shartnoma hujjatlaridan)')}><select className={kirish} value={a.hujjat ?? ''} onChange={(e) => setA({ ...a, hujjat: e.target.value ? Number(e.target.value) : null })}>
            <option value="">{t('Biriktirilmagan')}</option>{(manba?.dalillar.hujjat ?? []).map((h) => <option key={h.id} value={h.id}>{h.malumot?.fayl ?? `#${h.id}`}</option>)}</select></Maydon>
            <Maydon keng nom={t('Javob matni')}><textarea className={matnKirish} rows={3} maxLength={4000} value={a.matn} onChange={(e) => setA({ ...a, matn: e.target.value })} /></Maydon></>}
          {sababKerak && <Maydon keng nom={a.amal === 'yop' ? t('Nima bilan tugadi') : t('Sababi')}><input className={kirish} maxLength={500} value={a.sabab} onChange={(e) => setA({ ...a, sabab: e.target.value })} /></Maydon>}
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button type="button" className={`${tugma} fz-btn--primary`} disabled={band} onClick={() => void amalYubor()}>{t('Saqlash')}</button><button type="button" className={tugma} disabled={band} onClick={() => setA(null)}>{t('Orqaga')}</button></div>
        </div>)}

      <PretenziyaSumma tafsil={r.data} band={band} onSaqla={(y) => { const yuk = { id: p.id, versiya: p.versiya, ...y }; return yubor(() => pretenziyaSumma({ kompaniyaId, ...yuk, operationId: op(yuk) }), t('Summa saqlandi')); }} />
      <PretenziyaDalillar kompaniyaId={kompaniyaId} tafsil={r.data} ochiqTahrir={r.data.yozish && !yopiq} band={band}
        onOzgar={(y) => { const yuk = { id: p.id, ...y }; return yubor(() => pretenziyaDalil({ kompaniyaId, ...yuk, operationId: op(yuk) }), t('Dalillar saqlandi')); }} />

      <details><summary className="min-h-[44px] cursor-pointer py-3 text-[12px]">{t('Tarix')} ({r.data.tarix.length})</summary>
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12px]">{r.data.tarix.map((x) => <li key={x.id} data-testid="pretenziya-tarix">{x.yaratildi ? sanaKorinish(x.yaratildi) : '—'} · {t(TARIX_NOMI[x.amal])}{x.sabab && `: ${x.sabab}`}{x.kim && ` · ${x.kim}`}</li>)}</ul></details>
    </article>
  );
}
