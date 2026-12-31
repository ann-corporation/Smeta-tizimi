import { matnSora } from '../../umumiy/ui/Tasdiq';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { useEffect, useMemo, useState } from 'react';
import { Link2, PackageMinus, RotateCcw } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { spisaniyaTaklifi, spisaniyaYarat } from '../../api/t2-sklad-mjsh';
import { m29Bajar, m29Bekor, m29ChiqimTaklifi, m29ChiqimToza, m29HujjatOl, m29IziOl, type M29ChiqimTaklif, type M29Hujjat, type M29IziChiqim } from '../../api/t2-m29';
import type { M29Material } from '../../lib/m29';
import { M29KarantinOgoh } from '../quruvchi/sifat-korinish';
import { nusxaBandi, useKontekstMenyu, type Band } from '../../umumiy/ui/KontekstMenyu';

/**
 * M-29 bajarish — ombordan chiqim (egasi 2026-10-21, ADR-3). Fakt omborni kamaytirmaydi; davr uchun M-29 bajarilganda
 * materiallar (miqdor — davr norma sarfi, foydalanuvchi o'zgartiradi) ombordan chiqim qilinadi. Bitta davr — bitta faol hujjat;
 * bekor qilish mumkin (chiqim qaytadi). Eski avtomatik (Fakt-trigger) chiqimlar va yetmaydigan qoldiq — aniq tasdiq bilan.
 * Material izi (1-bosqich): har chiqim qatori norma bergan smeta resurs qatorlariga bog'lanadi (t2_m29_bajar_v2). Bitta
 * qatorga — butun miqdor; bir nechtasiga — taqsim noma'lum (NULL, 0 emas), uydirma taqsim yo'q. Izni server qaytaradi.
 */
const fmt = (x: number) => x.toLocaleString('ru-RU', { maximumFractionDigits: 3 });

export function M29Chiqim({ kompaniyaId, obyektId, davr, materiallar, onYangilandi, zanjir }: {
  kompaniyaId: number; obyektId: number; davr: string; materiallar: readonly M29Material[]; onYangilandi: () => void;
  /** Material izi 2-bosqich: zanjir yoqilgan bo'lsa chiqim to'g'ridan emas — spisaniya tasdiqqa yuboriladi (prorab -> PTO -> MJSh -> bugalter).
   *  ochiq — shu davr uchun yakunlanmagan spisaniya bor (yangi yuborilmaydi). yoqilmagan — migratsiya yo'q: eski to'g'ridan bajarish. */
  zanjir?: { ochiq: boolean; yoqilmagan: boolean; onYuborildi: () => void };
}) {
  const [hujjat, setHujjat] = useState<M29Hujjat | null | undefined>(undefined);
  const [ochiq, setOchiq] = useState(false);
  const [band, setBand] = useState(false);
  const [izi, setIzi] = useState<M29IziChiqim[] | null | undefined>(undefined);
  const [iziOchiq, setIziOchiq] = useState(false);
  const taklif = useMemo(() => m29ChiqimTaklifi(materiallar), [materiallar]);
  const [qatorlar, setQatorlar] = useState<M29ChiqimTaklif[]>(taklif);
  useEffect(() => { setQatorlar(taklif); setOchiq(false); }, [taklif]);

  useEffect(() => {
    let faol = true;
    setHujjat(undefined);
    void m29HujjatOl(obyektId, davr).then((h) => { if (faol) setHujjat(h); }, () => { if (faol) setHujjat(undefined); });
    return () => { faol = false; };
  }, [obyektId, davr]);
  useEffect(() => { setIzi(undefined); setIziOchiq(false); }, [obyektId, davr, hujjat?.id]);

  const iziniKor = async () => {
    if (iziOchiq) { setIziOchiq(false); return; }
    setIziOchiq(true);
    if (izi !== undefined || !hujjat) return;
    const r = await m29IziOl({ kompaniyaId, obyektId });
    if (!r.ok) { setIzi(null); toast(t(r.error), 'warn'); return; }
    setIzi(r.natija.chiqimlar.filter((c) => c.m29_hujjat_id === hujjat.id));
  };

  const bajar = async () => {
    const yuboriladi = qatorlar.filter((q) => q.miqdor > 0).map(m29ChiqimToza);
    if (!yuboriladi.length) { toast(t('Chiqim qilinadigan material yo‘q (miqdor 0 dan katta bo‘lsin).'), 'warn'); return; }
    setBand(true);
    const operationId = yangiOperationId();
    try {
      let triggerBekor = false, manfiy = false;
      for (let urinish = 0; urinish < 3; urinish++) {
        const r = await m29Bajar({ kompaniyaId, obyektId, davr, qatorlar: yuboriladi, operationId, triggerBekor, manfiygaRuxsat: manfiy });
        if (r.ok) {
          toast(t('M-29 bajarildi: {n} ta material ombordan chiqim qilindi.', { n: r.qator_soni })
            + (r.trigger_bekor_soni ? ' ' + t('{n} ta eski avtomatik yozuv bekor qilindi (o‘chirilmadi).', { n: r.trigger_bekor_soni }) : '')
            + (r.izi_yoqilmagan ? ' ' + t('Material izi hali yoqilmagan — chiqim smeta qatorlariga bog‘lanmadi.')
              : r.bog_soni != null ? ' ' + t('Izi: {n} ta smeta qatoriga bog‘landi.', { n: r.bog_soni })
                + (r.taqsimlanmagan_soni ? ' ' + t('{n} ta bog‘lanishda taqsim noma’lum (bir nechta ish).', { n: r.taqsimlanmagan_soni }) : '') : ''), 'ok');
          setOchiq(false); onYangilandi();
          setHujjat(await m29HujjatOl(obyektId, davr).catch(() => null));
          return;
        }
        if (r.code === 'TRIGGER_CHIQIM_BOR' && !triggerBekor) {
          const n = r.trigger?.length ?? 0;
          if (!await tasdiqSora(t('Bu davrda Fakt kiritilganda {n} ta material omborda avtomatik chiqim qilingan (eski tartib). M-29 ular o‘rniga yoziladi: eski yozuvlar o‘chirilmaydi, «bekor» deb belgilanadi va qoldiqqa qaytariladi — ikki marta yechilmaydi. Davom etilsinmi?', { n }))) return;
          triggerBekor = true; continue;
        }
        if (r.code === 'QOLDIQ_YETMAYDI' && !manfiy) {
          const ro = (r.yetmaydi ?? []).slice(0, 8).map((y) => `• ${y.nomi}: ${t('kerak')} ${fmt(y.kerak)}, ${t('omborda')} ${fmt(y.bor)} ${y.birligi ?? ''}`).join('\n');
          if (!await tasdiqSora(t('Omborda yetarli qoldiq yo‘q ({n} ta material) — kirim kiritilmagan bo‘lishi mumkin:', { n: r.yetmaydi?.length ?? 0 })
            + '\n' + ro + '\n\n' + t('Baribir chiqim qilinsinmi? Qoldiq minusga tushadi (keyin kirim kiritsangiz tenglashadi).'))) return;
          manfiy = true; continue;
        }
        toast(t(r.xato), 'danger');
        if (r.code === 'DAVR_BAJARILGAN') setHujjat(await m29HujjatOl(obyektId, davr).catch(() => null));
        return;
      }
    } finally { setBand(false); }
  };

  /** Spisaniyani tasdiqqa yuborish: miqdor — foydalanuvchi kiritgani, norma — davr norma sarfi (PTO oshganini ko'radi). */
  const yubor = async () => {
    const yuboriladi = qatorlar.filter((q) => q.miqdor > 0).map(m29ChiqimToza);
    if (!yuboriladi.length) { toast(t('Chiqim qilinadigan material yo‘q (miqdor 0 dan katta bo‘lsin).'), 'warn'); return; }
    // Normasi to'liq emas material: norma yuborilmaydi (server «noma'lum» deb oladi va PTO dan sabab so'raydi), qisman son norma bo'lib qolmasin.
    const normalar = new Map(taklif.filter((q) => !q.normaChala).map((q) => [q.nomi + '|' + (q.birligi ?? ''), q.miqdor]));
    setBand(true);
    try {
      const r = await spisaniyaYarat({ kompaniyaId, obyektId, davr, qatorlar: spisaniyaTaklifi(yuboriladi, normalar) });
      if (!r.ok) { toast(t(r.xato), 'warn'); return; }
      const ortiq = Array.isArray(r.javob.norma_ortiq) ? r.javob.norma_ortiq.length : 0;
      toast(t('Spisaniya PTO ga yuborildi.') + (ortiq ? ' ' + t('{n} ta material normadan oshgan — PTO sababini so‘raydi.', { n: ortiq }) : ''), 'ok');
      setOchiq(false); zanjir?.onYuborildi();
    } finally { setBand(false); }
  };

  const bekor = async () => {
    if (!hujjat) return;
    const sabab = await matnSora({ matn: 'M-29 bekor qilinadi: ombordan chiqimlar qaytariladi. Sababini yozing:', majburiy: true, tasdiqMatni: 'Bekor qilish', xavfli: true });
    if (!sabab?.trim()) return;
    setBand(true);
    try {
      const r = await m29Bekor({ kompaniyaId, hujjatId: hujjat.id, sabab: sabab.trim() });
      if (!r.ok) { toast(t(r.xato ?? 'Bekor qilinmadi.'), 'danger'); return; }
      toast(t('M-29 bekor qilindi — chiqimlar omborga qaytarildi.'), 'ok');
      setHujjat(null); onYangilandi();
    } finally { setBand(false); }
  };

  const { bog, menyu } = useKontekstMenyu();
  if (hujjat === undefined) return null;
  const chiqimOchMumkin = !hujjat && !zanjir?.ochiq && !band && taklif.length > 0;
  const bandlar = (): Band[] => [
    ...(chiqimOchMumkin ? [{ nom: ochiq ? t('Yopish') : zanjir && !zanjir.yoqilmagan ? t('Spisaniya tuzish') : t('Ombordan chiqim qilish'), belgi: <PackageMinus size={16} />, bos: () => setOchiq((x) => !x) }] : []),
    ...(hujjat ? [{ nom: iziOchiq ? t('Izni yopish') : t('Material izi'), belgi: <Link2 size={16} />, bos: () => void iziniKor() }] : []),
    ...(hujjat && !band ? [{ nom: t('M-29 ni bekor qilish'), belgi: <RotateCcw size={16} />, xavfli: true, bos: () => void bekor() }] : []),
  ];
  return (
    <section className={`fz-card space-y-2 p-3 text-[12px] ${hujjat ? '' : 'border-l-2'}`} style={hujjat ? undefined : { borderLeftColor: 'var(--accent)' }} aria-label={t('Ombordan chiqim (M-29)')}>
      {menyu}
      <div className="flex flex-wrap items-center gap-2" {...bog(bandlar, { nom: t('Ombordan chiqim (M-29)') })}>
        <PackageMinus size={16} style={{ color: 'var(--accent-text)' }} />
        <span className="font-semibold text-text">{t('Ombordan chiqim (M-29)')}</span>
        {hujjat
          ? <span className="fz-stamp fz-stamp--ok">{t('Bajarilgan: {n} ta material · {sana}', { n: hujjat.qator_soni, sana: String(hujjat.bajarildi).slice(0, 10) })}{hujjat.manfiy_qoldiq ? ' · ' + t('qoldiq minusga tushgan') : ''}</span>
          : <span className="text-text-dim">{t('Bu davr uchun hali bajarilmagan — ombor Fakt bilan emas, M-29 bilan kamayadi.')}</span>}
        <span className="ml-auto flex gap-1.5">
          {hujjat
            ? <button type="button" disabled={band} onClick={() => void bekor()} className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 fz-btn--danger"><RotateCcw />{t('Bekor qilish')}</button>
            : null}
          {hujjat && <button type="button" onClick={() => void iziniKor()} className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0"><Link2 />{iziOchiq ? t('Izni yopish') : t('Material izi')}</button>}
          {!hujjat && !zanjir?.ochiq && <button type="button" disabled={band || !taklif.length} onClick={() => setOchiq((x) => !x)} className={`fz-btn fz-btn--sm min-h-[44px] sm:min-h-0 ${ochiq ? '' : 'fz-btn--primary'}`}><PackageMinus />{ochiq ? t('Yopish') : zanjir && !zanjir.yoqilmagan ? t('Spisaniya tuzish') : t('Ombordan chiqim qilish')}</button>}
        </span>
      </div>
      {!hujjat && <M29KarantinOgoh kompaniyaId={kompaniyaId} obyektId={obyektId} />}
      {hujjat && iziOchiq && <M29IziJadval izi={izi} />}
      {!hujjat && !taklif.length && <p className="text-text-mute">{t('Bu davrda norma bo‘yicha sarflangan material yo‘q (tasdiqlangan F2 yo‘q).')}</p>}
      {!hujjat && ochiq && (
        <div className="space-y-2">
          <p className="text-text-mute">{t('Miqdor — davrning norma bo‘yicha sarfi; haqiqatda boshqacha bo‘lsa o‘zgartiring. 0 — chiqim qilinmaydi.')}</p>
          <div className="fz-table-wrap sm:max-h-[50vh]">
            <table className="fz-table fz-table--karta">
              <thead>
                <tr><th>{t('Material')}</th><th>{t('Birlik')}</th><th className="fz-c-num">{t('Smeta qatori')}</th><th className="fz-c-num">{t('Chiqim miqdori')}</th></tr>
              </thead>
              <tbody>
                {qatorlar.map((q, i) => (
                  <tr key={q.nomi + '|' + q.birligi + '|' + i} {...bog(() => [nusxaBandi(t('Nomni nusxalash'), q.nomi)], { nom: q.nomi })}>
                    <td><div>{q.nomi}
                      {q.smetaNomi && <span className="block text-[11px] text-text-mute">{t('smetada: {nom}', { nom: `${q.smetaNomi} (${q.smetaBirligi ?? '—'})` })}</span>}
                      {q.normaChala && <span className="block text-[11px] text-warn">{t('ayrim ishlarning smeta normasi noma’lum — miqdor faqat ma’lum qismi, tekshirib kiriting')}</span>}
                      {q.oyChiqimi != null && <span className="block text-[11px] text-warn">{t('shu oyda allaqachon {n} {b} chiqim yozilgan — ikki marta yozilmasin', { n: fmt(q.oyChiqimi), b: q.smetaBirligi ?? '' })}</span>}
                    </div></td>
                    <td className="fz-c-unit" data-label={t('Birlik')}>{q.birligi ?? '—'}</td>
                    <td className="fz-c-num" data-label={t('Smeta qatori')} title={(q.qatorlar?.length ?? 0) > 1 ? t('Bir nechta smeta qatori — taqsim noma’lum qoladi, uydirilmaydi.') : undefined}>
                      {q.qatorlar?.length ? t('{n} ta', { n: q.qatorlar.length }) : <span className="text-text-mute">{t('bog‘lanmaydi')}</span>}
                    </td>
                    <td className="fz-c-num" data-label={t('Chiqim miqdori')}>
                      <input type="number" min={0} step="any" aria-label={t('Chiqim miqdori')} value={Number.isFinite(q.miqdor) ? q.miqdor : 0}
                        onChange={(e) => { const v = Number(e.target.value); setQatorlar((s) => s.map((x, j) => (j === i ? { ...x, miqdor: Number.isFinite(v) && v > 0 ? v : 0 } : x))); }}
                        className="h-11 w-32 sm:h-7 px-2 text-right tabular-nums" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            {zanjir && !zanjir.yoqilmagan
              ? <button type="button" disabled={band} onClick={() => void yubor()} className="fz-btn fz-btn--primary min-h-[44px] sm:min-h-0">
                  {band ? '…' : t('Tasdiqqa yuborish (PTO → MJSh → bugalter)')}
                </button>
              : <button type="button" disabled={band} onClick={() => void bajar()} className="fz-btn fz-btn--primary min-h-[44px] sm:min-h-0">
                  {band ? '…' : t('M-29 ni bajarish — ombordan chiqim')}
                </button>}
          </div>
        </div>
      )}
    </section>
  );
}

/** Material izi jadvali: chiqim → smeta ishi. Taqsim noma'lum bo'lsa ochiq aytiladi (NULL ≠ 0). */
function M29IziJadval({ izi }: { izi: M29IziChiqim[] | null | undefined }) {
  const { bog, menyu } = useKontekstMenyu();
  if (izi === undefined) return <p className="text-text-mute">…</p>;
  if (izi === null) return <p className="text-text-mute">{t('Material izi o‘qilmadi.')}</p>;
  if (!izi.length) return <p className="text-text-mute">{t('Bu hujjat chiqimlari smeta qatorlariga bog‘lanmagan (izi yoqilishidan oldin bajarilgan).')}</p>;
  const qatorlar = izi.flatMap((c) => (c.qatorlar.length ? c.qatorlar : [null]).map((q, j) => ({ c, q, birinchi: j === 0 })));
  return (
    <div className="fz-table-wrap max-h-[50vh]">
      {menyu}
      <table className="fz-table">
        <thead>
          <tr><th>{t('Material')}</th><th className="fz-c-num">{t('Chiqim')}</th><th>{t('Smeta ishi')}</th><th className="fz-c-num">{t('Shu ishga')}</th></tr>
        </thead>
        <tbody>
          {qatorlar.map(({ c, q, birinchi }) => (
            <tr key={c.sklad_harakat_id + '|' + (q?.qator_id ?? 0)} {...bog(() => [
              nusxaBandi(t('Nomni nusxalash'), c.nomi),
              ...(q?.ish_kod ? [nusxaBandi(t('Shifrni nusxalash'), q.ish_kod)] : []),
            ], { nom: c.nomi })}>
              <td>{birinchi ? c.nomi : ''}</td>
              <td className="fz-c-num">{birinchi ? `${fmt(c.miqdor)} ${c.birligi ?? ''}` : ''}</td>
              <td>{q ? [q.ish_kod, q.ish_nom].filter(Boolean).join(' · ') || q.nom || '—' : <span className="text-text-mute">{t('bog‘lanmagan')}</span>}</td>
              <td className="fz-c-num">{q?.miqdor != null ? fmt(q.miqdor) : q ? <span className="text-text-mute" title={t('Bir nechta smeta qatori — taqsim noma’lum qoladi, uydirilmaydi.')}>{t('taqsim noma’lum')}</span> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
