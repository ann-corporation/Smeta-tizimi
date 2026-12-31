import { useCallback, useEffect, useMemo, useState } from 'react';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { t, tilLocale } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { davrNomi } from '../../lib/f2-hujjat-korinish';
import { meyorHajmdan } from '../../lib/maydon-bugun/model';
import { m29HajmKirishOl, m29Oylari } from '../../lib/oylik-hujjat/m29';
import type { M29Kirish } from '../../lib/m29';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { ErrorState, LoadingState } from '../../umumiy/ui/tizim';
import { MaterialNavbat, ObyektMaterial } from './M29Zanjir';

/**
 * M-29 sahifasi smeta va F-2 ochiq bo'lmagan odam uchun (omborchi, ko'pincha moddiy javobgar shaxs). Avval sahifa smetani so'rab «Smeta o'qilmadi» bilan to'xtardi
 * va kirim tasdig'i, spisaniya imzosi ham ko'rinmasdi. Bu yerda pul yo'q: me'yor (bajarilgan ish × norma), obyektga kelgani va sarflangani, keyin o'z qadamlari.
 */
/* M-29 sahifasining boshqa bo'laklari bilan bir xil ko'rinish: brauzerda «uz» kasr belgisi yo'q bo'lsa 9.18 chiqib qolmasin. */
const son = (x: number | null) => (x == null ? '—' : x.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));

export function M29Ombor({ kompaniyaId }: { kompaniyaId: number }) {
  const workspace = usePTOWorkspace();
  const { obyektlar } = useT2ObyektlarRoyxati(kompaniyaId);
  const joriyOy = bugunToshkent().slice(0, 7);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [davr, setDavr] = useState(joriyOy);
  const [kirish, setKirish] = useState<M29Kirish | null>(null);
  const [xato, setXato] = useState('');
  const [ogoh, setOgoh] = useState('');
  const [kalit, setKalit] = useState(0);
  const nomzod = tanlangan ?? workspace.scope.objectId;
  const obyekt = obyektlar.find((o) => o.id === nomzod) ?? null;
  const obyektId = obyekt?.id ?? null;
  const tanla = (id: number | null, oy?: string) => { setTanlangan(id); workspace.setObjectId(id); if (oy) setDavr(oy); };

  useEffect(() => {
    setKirish(null); setXato(''); setOgoh('');
    if (obyektId == null) return;
    let faol = true;
    m29HajmKirishOl(obyektId, joriyOy).then((r) => { if (faol) { setKirish(r.kirish); setOgoh(r.ogoh); } },
      (e: unknown) => { if (faol) setXato(e instanceof Error ? e.message : t('Yuklanmadi.')); });
    return () => { faol = false; };
  }, [obyektId, joriyOy, kalit]);

  const qatorlar = useMemo(() => (kirish ? meyorHajmdan(kirish, joriyOy) : null), [kirish, joriyOy]);
  const oylar = useMemo(() => [...new Set([joriyOy, davr, ...(kirish ? m29Oylari(kirish) : [])])].sort().reverse(), [kirish, davr, joriyOy]);
  const yangila = useCallback(() => setKalit((k) => k + 1), []);
  const holatKerakEmas = useCallback(() => undefined, []);

  return (
    <Sahifa sarlavha="М-29 · Materiallar: norma ↔ fakt" tavsif="Norma — bajarilgan ish bo‘yicha; kelgan va sarflangan — obyekt skladi yozuvidan, «—» yozuv yo‘qligini bildiradi">
      <div className="flex flex-col gap-3">
        <section className="fz-card grid gap-3 p-3 sm:grid-cols-2">
          <label className="text-[12px] font-medium text-text-dim">{t('Obyekt')}
            <select aria-label={t('Obyekt')} value={obyektId ?? ''} onChange={(e) => tanla(e.target.value ? Number(e.target.value) : null)} className="mt-1 block min-h-[44px] w-full px-2 text-[14px]">
              <option value="">{t('Tanlang')}</option><ObyektOptionlari obyektlar={obyektlar} />
            </select>
          </label>
          <label className="text-[12px] font-medium text-text-dim">{t('Oy')}
            <select aria-label={t('Oy')} value={davr} onChange={(e) => setDavr(e.target.value)} className="mt-1 block min-h-[44px] w-full px-2 text-[14px]">
              {oylar.map((o) => <option key={o} value={o}>{davrNomi(o, tilLocale()) || o}</option>)}
            </select>
          </label>
        </section>

        <MaterialNavbat kompaniyaId={kompaniyaId} kalit={kalit} onTanla={tanla} />
        {obyektId != null && <ObyektMaterial kompaniyaId={kompaniyaId} obyektId={obyektId} obyektNom={obyekt?.nom ?? undefined} davr={davr} kalit={kalit} onHolat={holatKerakEmas} onYangilandi={yangila} />}

        {xato && <ErrorState reason={xato} onRetry={yangila} />}
        {ogoh && <p className="m-0 text-[12px] text-warn">{ogoh}</p>}
        {obyektId != null && !qatorlar && !xato && <LoadingState rows={5} columns={3} />}
        {qatorlar && !qatorlar.length && <p className="m-0 text-[13px] text-text-mute">{t('Bajarilgan ish yoki material yozuvi yo‘q.')}</p>}
        {qatorlar && qatorlar.length > 0 && (
          <ul className="flex flex-col gap-1.5" data-testid="m29-ombor">
            {qatorlar.map((q) => (
              <li key={q.kalit} className={`rounded-md border p-2 text-[13px] ${q.ortiqcha ? 'border-danger' : 'border-border'}`}>
                <div className="font-medium">{q.nom}</div>
                <div className="tabular-nums text-text-mute">{t('norma')}: {son(q.norma)} · {t('obyektga kelgan')}: {son(q.kirim ?? null)} · {t('sarflangan')}: {son(q.chiqim)} {q.birlik ?? ''}</div>
                {q.ortiqcha && <div className="tabular-nums text-danger">{t('ortiqcha')}: +{son(q.farq)} {q.birlik ?? ''}</div>}
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 text-[12px] text-text-mute">{t('Rasmiy M-29 hujjati tasdiqlangan F-2 asosida tuziladi, uni PTO yoki prorab chiqaradi.')}</p>
      </div>
    </Sahifa>
  );
}
