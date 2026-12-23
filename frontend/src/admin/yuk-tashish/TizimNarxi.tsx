/**
 * Yukning tizim narxi (server 20270220150000): bitta raqam, bir qatorli izoh («190 km × 10 t × … = …») va yuk turi. Narxni server hisoblaydi, bu yerda hisob yo'q.
 * Server funksiyasi yo'q yoki xato bo'lsa `faol` = false: buyurtma shakli avvalgidek ishlaydi. Tarif yo'q bo'lsa narx taxmin qilinmaydi — sababi aytiladi.
 */
import { useEffect, useState } from 'react';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { narxBelgilari, narxHisobla, type NarxKirish, type NarxTanlov } from '../../api/t2-yuk-narx';
import { narxFarqi, QOSHIMCHA_NOM, SABAB_MATN, YUK_SINFLARI, type NarxBelgi, type TizimNarx, type YukSinfi } from '../../lib/yuk-tashish/tizim-narx';

export type TizimNarxHolati = { /** Narxni server beradi (hisoblanmoqda yoki tayyor). */ faol: boolean; natija: TizimNarx | null; tanlov: NarxTanlov; setTanlov: (x: NarxTanlov) => void };

/** Kirish null — hali masofa yo'q, so'ralmaydi. Kirish o'zgarsa eski raqam darhol olinadi (eskirgan narx tasdiqlanmasin). */
export function useTizimNarxi(kompaniyaId: number, kirish: Omit<NarxKirish, keyof NarxTanlov> | null): TizimNarxHolati {
  const [tanlov, setTanlov] = useState<NarxTanlov>({});
  const [javob, setJavob] = useState<{ kalit: string; natija: TizimNarx | null } | null>(null);
  const [serverYoq, setServerYoq] = useState(false);
  const nom = kirish?.nom ?? '', turi = kirish?.yuk_turi ?? '';
  /* Yuk nomi yoki turi o'zgarsa qo'lda tanlangan tur bekor: yangi material — yangi tur. */
  useEffect(() => { setTanlov((x) => (x.sinf ? { ...x, sinf: undefined } : x)); }, [nom, turi]);
  const kalit = kirish && kompaniyaId ? JSON.stringify([kompaniyaId, { ...kirish, ...tanlov }]) : '';
  useEffect(() => {
    if (!kalit || serverYoq) return;
    let tirik = true;
    const id = setTimeout(() => {
      const [k, d] = JSON.parse(kalit) as [number, NarxKirish];
      void narxHisobla(k, d).then((r) => {
        if (!tirik) return;
        if (!r.ok && r.code === 'SERVER_YANGILANMAGAN') setServerYoq(true);
        setJavob({ kalit, natija: r.ok ? r.natija : null });
      });
    }, 250);
    return () => { tirik = false; clearTimeout(id); };
  }, [kalit, serverYoq]);
  const oz = javob?.kalit === kalit ? javob : null;
  /* Oxirgi so'rov xato bo'lgan bo'lsa — javob kelguncha ham eski shakl (tugma bekorga to'xtab qolmasin). */
  return { faol: !!kalit && !serverYoq && (oz ?? javob)?.natija !== null, natija: oz?.natija ?? null, tanlov, setTanlov };
}

const son = (n: number) => String(Number(n.toFixed(2))).replace('.', ',');

/** «190 km × 10 t × 500 so'm = 950 000 so'm» va nega boshqacha chiqqani (eng kam narx, yengil yuk, qo'shimcha). */
function Izoh({ n }: { n: TizimNarx }) {
  const sm = t('so‘m');
  return (
    <div className="text-[13px] text-text-mute" data-testid="tizim-narx-izoh">
      <p className="m-0">{son(n.km ?? 0)} {t('km')} × {son(n.tolanadigan_t ?? 0)} {t('t')} × <FmtN val={n.stavka} kasr={0} /> {sm} = <FmtN val={n.hisob} kasr={0} /> {sm}</p>
      {n.tonna_sabab === 'hajm' && <p className="m-0">{t('Yuk yengil, lekin ko‘p joy oladi: og‘irlik hajmi bo‘yicha olindi.')}</p>}
      {n.tonna_sabab === 'mashina' && <p className="m-0">{t('Mashina to‘lmaydi: eng kam yuklanish bo‘yicha olindi.')}</p>}
      {n.qoida === 'minimum' && <p className="m-0">{t('Qisqa yo‘l: eng kam reys narxi')} — <FmtN val={n.yolNarxi} kasr={0} /> {sm}</p>}
      {n.qoida === 'pogona' && <p className="m-0">{t('Yaqinroq reysdan arzon bo‘lmasligi uchun')} — <FmtN val={n.yolNarxi} kasr={0} /> {sm}</p>}
      {n.qoshimcha.map((q) => <p key={q.tur} className="m-0">+ {t(QOSHIMCHA_NOM[q.tur])}: <FmtN val={q.summa} kasr={0} /> {sm}</p>)}
    </div>
  );
}

export function TizimNarxi({ h, qolda, onTizimga, onOzgardi }: { h: TizimNarxHolati; /** Odam o'z narxini yozgan. */ qolda: boolean; onTizimga: () => void; onOzgardi: () => void }) {
  const n = h.natija, tanla = (x: NarxTanlov) => { h.setTanlov({ ...h.tanlov, ...x }); onOzgardi(); };
  if (!n) return <p className="m-0 text-[13px] text-text-mute" role="status">{t('Narx hisoblanmoqda…')}</p>;
  return (
    <div className="mt-1 flex flex-col gap-2">
      {n.narx == null
        ? <p className="m-0 text-[14px] font-semibold text-warn" role="status">{t(SABAB_MATN[n.sabab ?? 'TARIF_YOQ'])}</p>
        : <>
          {qolda && <button type="button" className="fz-btn min-h-[44px] self-start" onClick={onTizimga}>{t('Tizim narxiga qaytish')}: <FmtN val={n.narx} kasr={0} /></button>}
          <Izoh n={n} />
          {n.taxminiy && <p className="m-0 text-[13px] text-warn">{t('Narx taxminiy: masofa yo‘l bo‘yicha emas, to‘g‘ri chiziqdan olingan.')}</p>}
        </>}
      {n.sinf && (
        <label className="flex flex-wrap items-center gap-x-2 text-[13px]"><span>{n.sinfAniqlanmadi ? t('Yuk turini tanlang') : t('Narx uchun yuk turi')}</span>
          <select className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 text-[14px]" value={n.sinf} onChange={(e) => tanla({ sinf: e.target.value as YukSinfi })}>
            {YUK_SINFLARI.map((x) => <option key={x.kod} value={x.kod}>{t(x.nom)}</option>)}
          </select></label>
      )}
      {n.mumkin.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4" role="group" aria-label={t('Qo‘shimcha xizmatlar')}>
          {n.mumkin.includes('qaytish') && <Belgi yoqilgan={!!h.tanlov.qaytish} onBos={(v) => tanla({ qaytish: v || undefined })}>{t(QOSHIMCHA_NOM.qaytish)}</Belgi>}
          {n.mumkin.includes('yuklash') && <Belgi yoqilgan={!!h.tanlov.yuklash} onBos={(v) => tanla({ yuklash: v || undefined })}>{t(QOSHIMCHA_NOM.yuklash)}</Belgi>}
          {n.mumkin.includes('kutish') && <label className="flex min-h-[44px] items-center gap-2 text-[13px]">{t('Kutish, soat')}<input type="number" min={0} max={240} inputMode="decimal" className="h-11 w-20 rounded-lg border border-border bg-surface px-2 text-[14px]" value={h.tanlov.kutish_soat ?? ''} onChange={(e) => { const s = Number(e.target.value); tanla({ kutish_soat: s > 0 && s <= 240 ? s : undefined }); }} /></label>}
        </div>
      )}
    </div>
  );
}
function Belgi({ yoqilgan, onBos, children }: { yoqilgan: boolean; onBos: (v: boolean) => void; children: React.ReactNode }) {
  return <label className="flex min-h-[44px] items-center gap-2 text-[13px]"><input type="checkbox" className="h-5 w-5" checked={yoqilgan} onChange={(e) => onBos(e.target.checked)} />{children}</label>;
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
    <span className="block text-[13px]" data-testid="narx-belgi">
      {matn && <b className={f?.holat === 'past' ? 'text-warn' : 'text-ok'}>{matn}</b>}
      <span className="text-text-mute">{matn ? ' · ' : ''}{t('Tizim narxi')}: <FmtN val={b.tizimNarx} kasr={0} />{b.taxminiy ? ` (${t('taxminiy')})` : ''}</span>
    </span>
  );
}
