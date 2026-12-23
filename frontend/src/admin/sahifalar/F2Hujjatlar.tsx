/**
 * F-2 akt kartasidagi «Hujjatlar» bloki (hujjat izi, egasi 22.12.2026): shu aktga bog'liq rasmiy hujjatlar —
 * bor / bir bosishda yasaladi / havola / yo'q (sabab bilan). Yasash: sahifadagi bilan bir xil quruvchi
 * (lib/oylik-hujjat), yuklab berish faqat `hujjatTokenBilan` orqali. Pul hisobi yo'q.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileText } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { davrManbasi } from '../../lib/imzo/nashr';
import { NDS_SUKUT_FOIZ } from '../../lib/hisob-yadro';
import { aktOyi, f2HujjatSanoq, f2Hujjatlari, type F2HujjatKalit, type F2HujjatKirish } from '../../lib/hujjat-izi/f2-hujjatlar';
import { nakopitelniyPaketFayli } from '../../lib/oylik-hujjat/nakopitelniy';
import { m29PaketFayli } from '../../lib/oylik-hujjat/m29';
import type { ImzoNomlar } from '../../lib/hujjat-yozuvchi';

type Props = F2HujjatKirish & { kompaniyaId: number; obyektNom: string; imzo?: ImzoNomlar };

const TOKEN_KALIT: Partial<Record<F2HujjatKalit, string>> = { nakopitelniy: 'NAKOPITELNIY', m29: 'M-29' };

export function F2Hujjatlar(p: Props) {
  const qatorlar = useMemo(() => f2Hujjatlari({ obyektId: p.obyektId, akt: p.akt }), [p.obyektId, p.akt]);
  const sanoq = f2HujjatSanoq(qatorlar);
  const [band, setBand] = useState<F2HujjatKalit | null>(null);
  const [xato, setXato] = useState<Partial<Record<F2HujjatKalit, string>>>({});

  async function yasa(kalit: F2HujjatKalit) {
    const oy = aktOyi(p.akt.oy);
    const hujjat = TOKEN_KALIT[kalit];
    if (!oy || !hujjat) return;
    setBand(kalit);
    try {
      const r = kalit === 'nakopitelniy'
        ? await nakopitelniyPaketFayli({ kompaniyaId: p.kompaniyaId, obyektId: p.obyektId, obyektNom: p.obyektNom, oy, imzo: p.imzo, ndsFoiz: NDS_SUKUT_FOIZ })
        : await m29PaketFayli({ kompaniyaId: p.kompaniyaId, obyektId: p.obyektId, obyektNom: p.obyektNom, oy, imzo: p.imzo });
      if (!r.ok) { setXato((x) => ({ ...x, [kalit]: r.xato })); toast(r.xato, 'danger'); return; }
      const bytes = r.bytes; const nom = r.nom;
      const tk = await hujjatTokenBilan({ kompaniyaId: p.kompaniyaId, bytes, hujjat, obyekt: p.obyektId,
        sabab: `${kalit === 'nakopitelniy' ? 'Накопительная ведомость' : 'М-29'} · ${p.obyektNom} · ${oy}`.slice(0, 120) }, () => downloadBlob(bytes, nom, undefined, {
          turi: kalit, obyektId: p.obyektId, manba: davrManbasi(kalit === 'nakopitelniy' ? 'hisobot_nakopitelniy' : 'hisobot_m29', p.obyektId, oy) }));
      setXato((x) => { const n = { ...x }; delete n[kalit]; return n; });
      toast(tk.ok ? (tk.xabar || t('Hujjat yuklandi')) : tk.xabar, tk.ok ? 'ok' : 'danger');
    } catch {
      toast(t('Hujjatni yaratib bo‘lmadi.'), 'danger');
    } finally { setBand(null); }
  }

  return (
    <section className="fz-card mt-2 p-3" aria-label={t('Hujjatlar')} data-testid="f2-hujjatlar">
      <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-text"><FileText aria-hidden="true" />{t('Hujjatlar')}
        <span className="text-[12px] font-normal text-text-dim">{t('{a} / {b} tayyor', { a: sanoq.tayyor, b: sanoq.jami })}</span></h3>
      <ul className="flex flex-col gap-1.5">
        {qatorlar.map((q) => {
          const sabab = xato[q.kalit] ?? q.sabab;
          return (
            <li key={q.kalit} className="flex flex-wrap items-center justify-between gap-2 text-[13px]" data-holat={q.holat}>
              <span className="min-w-0 flex-1 break-words">{q.nom}</span>
              {q.holat === 'bor' && <span className="text-[12px] text-text-dim">{t('Bor — yuqoridagi «Ф-2 Excel»')}</span>}
              {q.holat === 'yasash' && <button type="button" className="fz-btn" disabled={band != null} onClick={() => void yasa(q.kalit)}>
                <Download aria-hidden="true" />{band === q.kalit ? '…' : t('Yasash')}</button>}
              {q.holat === 'havola' && q.havola && <Link className="fz-btn" to={q.havola}>{t('Ochish')}</Link>}
              {q.holat === 'yoq' && <span className="text-[12px] text-text-dim">{t('Yo‘q')}</span>}
              {sabab && <span className="basis-full text-[12px] text-text-dim">{sabab}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
