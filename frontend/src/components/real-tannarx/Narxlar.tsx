/** Narx tarixi (bitta resurs, hamma manba) va yetkazib beruvchi 12 oyda. Qoidalar Ta'minot nazorati bilan bitta. */
import { useDeferredValue, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { narxTarixi, yetkazuvchilar, yetkazuvchiTartibi, type NarxAsos, type Resurs } from '../../lib/real-tannarx/narx';
import { som } from '../../lib/real-tannarx/xulosa';
import { QOIDA, type Taminotchi } from '../../lib/taminot-nazorat/hisob';
import { foizFarq } from '../../lib/taminot-nazorat/statistika';
import { NarxChizma } from '../taminot-nazorat/NarxChizma';
import { DARAJA, foiz, oyNomi, sana, taminotchiMatni } from '../taminot-nazorat/matn';
import { Xulosa } from '../nazorat-2/Umumiy';
import { Blok, Pul, Qator, Royxat } from './Qismlar';

const MANBA = (m: string) => ({ prixod: t('Ombor kirimi'), faktura: t('Faktura (1C)'), kp: t('Tijorat taklifi'), katalog_nashr: t('Katalog'), protokol: t('Kelishilgan narx'), qol: t('Qo‘lda yozilgan') } as Record<string, string>)[m] ?? m;

function ResursKorinishi({ r }: { r: Resurs }) {
  const birinchi = r.oylar[0], oxirgi = r.oylar[r.oylar.length - 1], farq = birinchi && oxirgi && birinchi !== oxirgi ? foizFarq(oxirgi.mediana, birinchi.mediana) : null;
  return <div className="mb-3 rounded border border-border p-3" data-testid="resurs-tarixi">
    <p className="m-0 mb-2 text-[14px]">{farq == null ? t('Hozircha bitta oy narxi bor.') : farq > 0 ? t('{a} dan {b} gacha {f} qimmatladi.', { a: oyNomi(birinchi.oy), b: oyNomi(oxirgi.oy), f: foiz(farq) }) : farq < 0 ? t('{a} dan {b} gacha {f} arzonladi.', { a: oyNomi(birinchi.oy), b: oyNomi(oxirgi.oy), f: foiz(-farq) }) : t('Narx o‘zgarmagan.')}
      {r.smeta != null && r.farqFoiz != null && ` ${r.farqFoiz > 0 ? t('Hozir smeta narxidan {f} yuqori.', { f: foiz(r.farqFoiz) }) : r.farqFoiz < 0 ? t('Hozir smeta narxidan {f} past.', { f: foiz(-r.farqFoiz) }) : t('Hozir smeta narxida.')}`}</p>
    <NarxChizma sarlavha={t('Oylar bo‘yicha narx, QQS siz')} davrlar={r.oylar.map((o) => o.oy)} yorliq={(o) => `${o.slice(5)}/${o.slice(2, 4)}`} smeta={r.smeta} chiziqlar={[{ nom: t('Mediana'), rang: 'var(--accent)', qiymatlar: r.oylar.map((o) => o.mediana) }, { nom: t('Eng arzon'), rang: 'var(--ok)', uzuq: true, qiymatlar: r.oylar.map((o) => o.min) }, { nom: t('Oxirgi'), rang: 'var(--warn)', uzuq: true, qiymatlar: r.oylar.map((o) => o.oxirgi) }]} />
    {r.smetaHarXil && <p className="m-0 mt-1 text-[12px] text-text-mute">{t('Smeta narxi obyektlarda har xil, o‘rtadagisi chizilgan.')}</p>}
    {r.chetda > 0 && <p className="m-0 mt-1 text-[12px] text-warn">{t('{n} ta narxning QQS holati boshqa, oy hisobiga kirmadi.', { n: r.chetda })}</p>}
    <h4 className="mt-3 text-[13px] font-semibold">{t('Dalillar')}</h4>
    <Royxat>{[...r.nuqtalar].reverse().slice(0, 60).map((x) => <li key={x.id}><Qator nom={MANBA(x.manba)} izoh={[sana(x.sana), x.taminotchi, x.hujjat, x.ndsNomalum ? t('QQS holati noma’lum') : null, x.chetda ? t('oy hisobiga kirmagan') : null].filter(Boolean).join(' · ')} asosiy={<Pul v={x.narx} />} /></li>)}</Royxat>
    {r.nuqtalar.length > 60 && <p className="m-0 text-[12px] text-text-mute">{t('Oxirgi {n} tasi ko‘rsatildi', { n: 60 })}</p>}
  </div>;
}

export function TarixTanasi({ a }: { a: NarxAsos }) {
  const hammasi = useMemo(() => narxTarixi(a), [a]);
  const [matn, setMatn] = useState(''), [ochiq, setOchiq] = useState<string | null>(null), [soni, setSoni] = useState(40), qidir = useDeferredValue(matn.trim().toLowerCase());
  const xs = qidir ? hammasi.filter((r) => r.nomi.toLowerCase().includes(qidir)) : hammasi, smetali = hammasi.filter((r) => r.farqFoiz != null), qimmat = smetali.filter((r) => r.farqFoiz! > 0).length;
  return <>
    <Xulosa testId="tannarx-xulosa" birinchi={null} bosh={!hammasi.length ? t('Hali bitta ham haqiqiy narx yozilmagan.') : smetali.length ? t('Smetada bor {n} ta resursdan {q} tasi hozir smeta narxidan qimmat.', { n: smetali.length, q: qimmat }) : t('{n} ta resurs narxi bor, lekin smetadagi nomlarga mos kelmadi.', { n: hammasi.length })} ikkinchi={null}
      izohlar={a.xom.kuzatuv_jami > a.xom.kuzatuvlar.length ? [t('Eng yangi {n} ta narx olindi, jami {j} ta', { n: a.xom.kuzatuvlar.length, j: a.xom.kuzatuv_jami })] : []} />
    {hammasi.length > 0 && <Blok nom={t('Resurslar')} izoh={t('Bosilsa: oyma-oy narx va har bir narx qayerdan olingani. QQS siz.')}>
      <input type="search" className="min-h-[44px] w-full rounded border border-border bg-surface px-3 text-[14px]" placeholder={t('Resurs nomi')} aria-label={t('Resurs nomi')} value={matn} onChange={(e) => setMatn(e.target.value)} />
      <Royxat testId="resurslar">{xs.slice(0, soni).map((r) => <li key={r.kalit}>
        <Qator nom={r.nomi} izoh={[`${r.birligi}`, t('{n} ta narx', { n: r.soni }), r.smeta == null ? t('smetada yo‘q') : `${t('smeta narxi')} ${som(r.smeta)}`].join(' · ')} asosiy={<Pul v={r.oxirgi.narx} />} ost={r.farqFoiz == null ? null : <span className={r.farqFoiz > 0 ? 'text-danger' : r.farqFoiz < 0 ? 'text-ok' : ''}>{foiz(r.farqFoiz, true)}</span>} onBos={() => setOchiq(ochiq === r.kalit ? null : r.kalit)} />
        {ochiq === r.kalit && <ResursKorinishi r={r} />}</li>)}</Royxat>
      {!xs.length && <p className="m-0 text-[13px] text-text-mute">{t('Bunday resurs topilmadi')}</p>}
      {xs.length > soni && <button type="button" className="fz-btn self-start" onClick={() => setSoni(soni + 60)}>{t('Yana {n} ta', { n: xs.length - soni })}</button>}
    </Blok>}
  </>;
}

export function YetkazuvchiTanasi({ a, bugun }: { a: NarxAsos; bugun: string }) {
  const n = useMemo(() => yetkazuvchilar(a, bugun), [a, bugun]), xs = yetkazuvchiTartibi(n.nazorat.taminotchilar);
  const [ochiq, setOchiq] = useState<string | null>(null), shubhali = xs.filter((x) => x.xulosa.daraja === 'shubhali'), solishtirildi = xs.filter((x) => x.xulosa.daraja !== 'kam').length;
  const gap = (x: Taminotchi) => taminotchiMatni(x.xulosa, x.ortachaFarq, x.qimmatSoni, x.solishtirilgan);
  return <>
    <Xulosa testId="tannarx-xulosa" birinchi={null} bosh={!xs.length ? t('Oxirgi 12 oyda yetkazib beruvchisi yozilgan kirim yo‘q.') : shubhali.length ? t('Muntazam qimmat berayotgan yetkazib beruvchi: {nom}.', { nom: shubhali.map((x) => x.nom).slice(0, 3).join(', ') }) : solishtirildi ? t('Oxirgi 12 oyda muntazam qimmat berayotgan yetkazib beruvchi topilmadi.') : t('Yetkazib beruvchilarni solishtirib bo‘lmaydi: bitta oyda bitta materialni ikki kishi bergan kirimlar kam.')}
      ikkinchi={xs.length ? t('Har kirim shu oyda xuddi shu materialni bergan boshqalar narxi bilan solishtirilgan.') : null} izohlar={[
        ...(n.nazorat.kirimSoni > n.nazorat.narxliSoni + n.chetda ? [t('{n} ta kirimning narxi noma’lum, solishtirilmadi', { n: n.nazorat.kirimSoni - n.nazorat.narxliSoni - n.chetda })] : []), ...(n.chetda ? [t('{n} ta narxning QQS holati boshqa, solishtirilmadi', { n: n.chetda })] : [])]} />
    {xs.length > 0 && <Blok nom={t('Yetkazib beruvchilar')} izoh={t('{s} dan beri', { s: sana(n.dan) })}><Royxat testId="yetkazuvchilar">{xs.map((x) => { const dalil = ochiq === x.kalit ? n.dalil(x.kalit) : []; return <li key={x.kalit}>
      <Qator onBos={() => setOchiq(ochiq === x.kalit ? null : x.kalit)} nom={x.nom} izoh={gap(x)} asosiy={<span className={DARAJA[x.xulosa.daraja].cl}>{x.xulosa.daraja === 'kam' ? t('xulosa yo‘q') : foiz(x.ortachaFarq, true)}</span>} ost={x.ortiqcha && x.xulosa.daraja !== 'kam' ? t('ortiqcha {p}', { p: som(x.ortiqcha) }) : null} />
      {ochiq === x.kalit && <div className="mb-3 rounded border border-border p-3" data-testid="yetkazuvchi-dalil"><p className="m-0 text-[12.5px] text-text-dim">{t('Kirim: {k}, solishtirilgani: {s}. Xulosa uchun kamida {m} ta kerak.', { k: x.kirimSoni, s: x.solishtirilgan, m: QOIDA.minTaminotchi })}</p>
        {dalil.length ? <Royxat>{dalil.slice(0, 40).map((d) => <li key={d.id}><Qator nom={d.nomi} izoh={`${sana(d.sana)} · ${t('u {a}, boshqalar {b}', { a: som(d.narx), b: som(d.boshqalar) })}${d.hujjat ? ` · ${d.hujjat}` : ''}`} asosiy={<span className={d.foiz > 0 ? 'text-danger' : d.foiz < 0 ? 'text-ok' : ''}>{foiz(d.foiz, true)}</span>} ost={d.ortiqcha ? <Pul v={d.ortiqcha} /> : null} /></li>)}</Royxat> : <p className="m-0 mt-1 text-[13px]">{t('Solishtirilgan kirim yo‘q.')}</p>}
        <p className="m-0 mt-2 text-[12px] text-text-mute">{t('Bu isbot emas: sifat, yetkazib berish va to‘lov sharti farq qilishi mumkin.')}</p></div>}
    </li>; })}</Royxat></Blok>}
  </>;
}
