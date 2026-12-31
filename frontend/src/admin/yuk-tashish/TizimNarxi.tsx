/**
 * Yukning tizim narxi (server 20270220150000): bitta raqam, bir qatorli izoh («190 km × 10 t × … = …») va yuk turi. Narxni server hisoblaydi, bu yerda hisob yo'q.
 * Server funksiyasi yo'q yoki xato bo'lsa `faol` = false: buyurtma shakli avvalgidek ishlaydi. Tarif yo'q bo'lsa narx taxmin qilinmaydi — sababi aytiladi.
 */
import { useEffect, useRef, useState } from 'react';
import { FmtN } from '../../lib/format';
import { YOL_KOEF } from '../../lib/transport/geo';
import { t } from '../../i18n/til';
import { narxBelgilari, narxHisobla, type NarxKirish, type NarxTanlov } from '../../api/t2-yuk-narx';
import { TarifKirit } from './TarifKirit';
import { narxFarqi, QOSHIMCHA_NOM, SABAB_MATN, YUK_SINFLARI, type NarxBelgi, type TizimNarx, type YukSinfi } from '../../lib/yuk-tashish/tizim-narx';

export type TizimNarxHolati = { /** Narxni server beradi (hisoblanmoqda yoki tayyor). */ faol: boolean; natija: TizimNarx | null; tanlov: NarxTanlov; setTanlov: (x: NarxTanlov) => void; /** Oxirgi so‘rov xatosi kodi (SERVER_YANGILANMAGAN ham). */ xato: string | null; qayta: () => void; /** Tarif shu kompaniyaga kiritiladi. */ kompaniyaId?: number };

/** Odam shaklda o‘zi tanlagan yuk turidan narx turi (faqat bir ma‘noli turlar). Nomdan tur aniqlansa nom ustun; aniqlanmasa shu tur olinadi va qayta so‘ralmaydi. */
export const turdanSinf = (yukTuri: string): YukSinfi | undefined => (yukTuri === 'sochma' || yukTuri === 'qoplangan' ? yukTuri : undefined);

/** Kirish null — hali masofa yo'q, so'ralmaydi. Kirish o'zgarsa eski raqam darhol olinadi (eskirgan narx tasdiqlanmasin). */
export function useTizimNarxi(kompaniyaId: number, kirish: Omit<NarxKirish, keyof NarxTanlov> | null, { tanlanganSinf, boshTanlov }: { tanlanganSinf?: YukSinfi; boshTanlov?: NarxTanlov } = {}): TizimNarxHolati {
  const [tanlov, setTanlov] = useState<NarxTanlov>(boshTanlov ?? {});
  const [javob, setJavob] = useState<{ kalit: string; natija: TizimNarx | null; xato: string | null } | null>(null);
  const [urinish, setUrinish] = useState(0);
  const [serverYoq, setServerYoq] = useState(false);
  const nom = kirish?.nom ?? '', turi = kirish?.yuk_turi ?? '';
  /* Yuk nomi yoki turi o'zgarsa qo'lda tanlangan tur bekor: yangi material — yangi tur. */
  const material = useRef(JSON.stringify([nom, turi]));
  useEffect(() => { const k = JSON.stringify([nom, turi]); if (material.current === k) return; material.current = k; setTanlov((x) => (x.sinf ? { ...x, sinf: undefined } : x)); }, [nom, turi]);
  const kalit = kirish && kompaniyaId ? JSON.stringify([kompaniyaId, { ...kirish, ...tanlov }]) : '';
  useEffect(() => {
    if (!kalit || serverYoq) return;
    let tirik = true;
    const id = setTimeout(() => {
      const [k, d] = JSON.parse(kalit) as [number, NarxKirish];
      void narxHisobla(k, d).then((r) => {
        if (!tirik) return;
        if (!r.ok && r.code === 'SERVER_YANGILANMAGAN') setServerYoq(true);
        setJavob({ kalit, natija: r.ok ? r.natija : null, xato: r.ok ? null : r.code });
      });
    }, 250);
    return () => { tirik = false; clearTimeout(id); };
  }, [kalit, serverYoq, urinish]);
  const oz = javob?.kalit === kalit ? javob : null;
  const aniqlanmadi = !!oz?.natija?.sinfAniqlanmadi;
  useEffect(() => { if (aniqlanmadi && tanlanganSinf) setTanlov((x) => (x.sinf ? x : { ...x, sinf: tanlanganSinf })); }, [aniqlanmadi, tanlanganSinf, kalit]);
  /* Oxirgi so'rov xato bo'lgan bo'lsa — javob kelguncha ham eski shakl (tugma bekorga to'xtab qolmasin). */
  return { faol: !!kalit && !serverYoq && (oz ?? javob)?.natija !== null, natija: oz?.natija ?? null, tanlov, setTanlov, xato: serverYoq ? 'SERVER_YANGILANMAGAN' : oz?.xato ?? null, qayta: () => { setJavob(null); setUrinish((x) => x + 1); }, kompaniyaId };
}

const son = (n: number) => String(Number(n.toFixed(2))).replace('.', ',');

/** «190 km × 10 t × 500 so'm = 950 000 so'm» va nega boshqacha chiqqani (eng kam narx, yengil yuk, qo'shimcha). */
function Izoh({ n }: { n: TizimNarx }) {
  const sm = t('so‘m');
  return (
    <div className="dz-izoh flex flex-col gap-1" data-testid="tizim-narx-izoh">
      <p className="m-0">{son(n.km ?? 0)} {t('km')} × {son(n.tolanadigan_t ?? 0)} {t('t')} × <FmtN val={n.stavka} kasr={0} /> {sm} = <FmtN val={n.hisob} kasr={0} /> {sm}</p>
      {n.tonna_sabab === 'hajm' && <p className="m-0">{t('Yuk yengil, lekin ko‘p joy oladi: og‘irlik hajmi bo‘yicha olindi.')}</p>}
      {n.tonna_sabab === 'mashina' && <p className="m-0">{t('Mashina to‘lmaydi: eng kam yuklanish bo‘yicha olindi.')}</p>}
      {n.qoida === 'minimum' && <p className="m-0">{t('Qisqa yo‘l: eng kam reys narxi')} — <FmtN val={n.yolNarxi} kasr={0} /> {sm}</p>}
      {n.qoida === 'pogona' && <p className="m-0">{t('Yaqinroq reysdan arzon bo‘lmasligi uchun')} — <FmtN val={n.yolNarxi} kasr={0} /> {sm}</p>}
      {n.qoshimcha.map((q) => <p key={q.tur} className="m-0">+ {t(QOSHIMCHA_NOM[q.tur])}: <FmtN val={q.summa} kasr={0} /> {sm}</p>)}
    </div>
  );
}

export function TizimNarxi({ h, qolda, onTizimga, onOzgardi, kmQolda = false }: { h: TizimNarxHolati; /** Odam o'z narxini yozgan. */ qolda: boolean; onTizimga: () => void; onOzgardi: () => void; /** Masofa qo'lda yozilgan (yo'l xizmatidan emas). */ kmQolda?: boolean }) {
  const n = h.natija, tanla = (x: NarxTanlov) => { h.setTanlov({ ...h.tanlov, ...x }); onOzgardi(); };
  if (!n) return <p className="dz-izoh" role="status">{t('Narx hisoblanmoqda…')}</p>;
  return (
    <div className="flex flex-col gap-3">
      {n.narx == null
        ? <><p className="dz-matn m-0 font-semibold text-warn" role="status">{t(SABAB_MATN[n.sabab ?? 'TARIF_YOQ'])}</p>
          {n.sabab === 'TARIF_YOQ' && n.sinf && !!h.kompaniyaId && <TarifKirit kompaniyaId={h.kompaniyaId} sinf={n.sinf} onSaqlandi={h.qayta} />}</>
        : <>
          {qolda && <button type="button" className="dz-btn dz-btn--kichik dz-btn--yumshoq self-start" onClick={onTizimga}>{t('Tizim narxiga qaytish')}: <FmtN val={n.narx} kasr={0} /></button>}
          <Izoh n={n} />
          {n.taxminiy && <p className="dz-izoh !text-warn">{kmQolda ? t('Narx taxminiy: masofa yo‘l xizmatida tekshirilmagan.') : t('Narx taxminiy: masofa to‘g‘ri chiziqdan olingan (yo‘l emas): to‘g‘ri chiziq × {k}.', { k: String(YOL_KOEF).replace('.', ',') })}</p>}
        </>}
      {/* Yuk turi bir marta so‘raladi: material nomidan aniqlangan bo‘lsa faqat ko‘rsatiladi, o‘zgartirish — ichida. Aniqlanmasa — tanlanadi. */}
      {n.sinf && (n.sinfAniqlanmadi ? (
        <label className="dz-yorliq"><span>{t('Yuk turini tanlang')}</span><span className="dz-izoh">{t('Material nomidan narx turi aniqlanmadi.')}</span>
          <SinfTanlov sinf={n.sinf} onTanla={(sinf) => tanla({ sinf })} /></label>
      ) : (
        <details className="dz-ochiladi" data-testid="narx-turi"><summary>{t('Narx turi')}: <b>{t(YUK_SINFLARI.find((x) => x.kod === n.sinf)?.nom ?? '—')}</b> · {t('O‘zgartirish')}</summary>
          <label className="dz-yorliq pb-2"><span className="sr-only">{t('Narx uchun yuk turi')}</span><SinfTanlov sinf={n.sinf} onTanla={(sinf) => tanla({ sinf })} /></label></details>
      ))}
      {n.mumkin.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4" role="group" aria-label={t('Qo‘shimcha xizmatlar')}>
          {n.mumkin.includes('qaytish') && <Belgi yoqilgan={!!h.tanlov.qaytish} onBos={(v) => tanla({ qaytish: v || undefined })}>{t(QOSHIMCHA_NOM.qaytish)}</Belgi>}
          {n.mumkin.includes('yuklash') && <Belgi yoqilgan={!!h.tanlov.yuklash} onBos={(v) => tanla({ yuklash: v || undefined })}>{t(QOSHIMCHA_NOM.yuklash)}</Belgi>}
          {n.mumkin.includes('kutish') && <label className="flex min-h-[44px] items-center gap-2 text-[13px]">{t('Kutish, soat')}<input type="number" min={0} max={240} inputMode="decimal" className="dz-maydon !h-11 !w-20" value={h.tanlov.kutish_soat ?? ''} onChange={(e) => { const s = Number(e.target.value); tanla({ kutish_soat: s > 0 && s <= 240 ? s : undefined }); }} /></label>}
        </div>
      )}
    </div>
  );
}
function SinfTanlov({ sinf, onTanla }: { sinf: string; onTanla: (s: YukSinfi) => void }) {
  return <select className="dz-maydon" value={sinf} onChange={(e) => onTanla(e.target.value as YukSinfi)}>{YUK_SINFLARI.map((x) => <option key={x.kod} value={x.kod}>{t(x.nom)}</option>)}</select>;
}
function Belgi({ yoqilgan, onBos, children }: { yoqilgan: boolean; onBos: (v: boolean) => void; children: React.ReactNode }) {
  return <label className="flex min-h-[44px] items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={yoqilgan} onChange={(e) => onBos(e.target.checked)} />{children}</label>;
}

/* ── Haydovchi: taklif narxi tizim narxiga nisbatan ── */
/** Ko'rinib turgan yuklar uchun belgi; server yo'q yoki xato — bo'sh (belgi chiqmaydi). `kalit` — «1,2,3». */
export function useNarxBelgi(kalit: string): Map<number, NarxBelgi> {
  const [m, setM] = useState<Map<number, NarxBelgi>>(new Map());
  useEffect(() => {
    if (!kalit) return;
    let tirik = true;
    void narxBelgilari(kalit.split(',').map(Number)).then((r) => { if (tirik && r.ok) setM(r.natija); });
    return () => { tirik = false; };
  }, [kalit]);
  return m;
}
export function NarxBelgisi({ b, narx }: { b: NarxBelgi | undefined; /** Taklif qilingan narx; null — narxni haydovchi aytadi. */ narx: number | null }) {
  if (!b) return null;
  const f = narxFarqi(narx, b.tizimNarx);
  const matn = !f ? null : f.holat === 'teng' ? t('Tizim narxida') : f.holat === 'past' ? t('Tizim narxidan {n}% past', { n: f.foiz }) : t('Tizim narxidan {n}% baland', { n: f.foiz });
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="narx-belgi">
      {matn && <span className={`dz-belgi ${f?.holat === 'past' ? 'dz-belgi--warn' : 'dz-belgi--ok'}`}>{matn}</span>}
      <span className="dz-izoh">{b.egaTarifi ? t('Tizim narxi (yuk egasi tarifi)') : t('Tizim narxi')}: <FmtN val={b.tizimNarx} kasr={0} />{b.taxminiy ? ` (${t('taxminiy')})` : ''}</span>
    </span>
  );
}
