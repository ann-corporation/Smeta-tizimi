/**
 * Yuk beruvchi uchun narx variantlari yonma-yon: t·km (yuk turi bo'yicha tarif), reys, soat. Hisob — mavjud narxHisobla (hisob-yadro).
 * Har variant faqat o'z stavkasi bilan; stavka yoki miqdor yo'q bo'lsa sababi yoziladi (0 ko'rsatilmaydi). Tarif yo'q — shu yerda kiritiladi.
 */
import { useCallback, useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { narxHisobla, type Tarif } from '../../lib/transport/narxlash';
import { ytTarifQosh, ytTariflar, type YukTarif } from '../../api/t2-yuk-tarif';

type Usul = 'tkm' | 'reys' | 'soat';
const USUL: readonly { kod: Usul; nom: string }[] = [{ kod: 'tkm', nom: 'Tonna·km bo‘yicha' }, { kod: 'reys', nom: 'Reys uchun' }, { kod: 'soat', nom: 'Soatbay (yo‘l vaqti)' }];

export type Variant = { usul: Usul; narx: number | null; qqsBilan: number | null; sabab: string | null };
export function tarifVariantlari(x: Tarif, km: number | null, tonna: number | null, daqiqa: number | null): Variant[] {
  return USUL.map(({ kod }) => {
    const stavka = kod === 'tkm' ? x.tonnaKmNarx : kod === 'reys' ? x.reysNarx : x.soatNarx;
    if (stavka == null) return { usul: kod, narx: null, qqsBilan: null, sabab: 'tarifda stavka yo‘q' };
    const n = narxHisobla({ ...x, kmNarx: null, tonnaKmNarx: kod === 'tkm' ? stavka : null, reysNarx: kod === 'reys' ? stavka : null, soatNarx: kod === 'soat' ? stavka : null, marjaFoiz: null },
      { km, tonna, soat: daqiqa == null ? null : daqiqa / 60 }, null);
    const yet = n.yetishmaydi[0];
    return { usul: kod, narx: n.tarifQqsSiz, qqsBilan: n.qqsBilan, sabab: yet === 'km' ? 'masofa hisoblanmadi' : yet === 'tonna' ? 'tonna yozilmagan' : yet === 'soat' ? 'yo‘l vaqti noma’lum' : null };
  });
}

const pul = (n: number) => n.toLocaleString('ru-RU');
const son = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null; };

export default function TarifVariantlar({ kompaniyaId, km, tonna, daqiqa }: { kompaniyaId: number; km: number | null; tonna: number | null; daqiqa: number | null }) {
  const [tariflar, setTariflar] = useState<YukTarif[] | null>(null);
  const ol = useCallback(async () => setTariflar(await ytTariflar(kompaniyaId)), [kompaniyaId]);
  useEffect(() => { void ol(); }, [ol]);
  if (!tariflar) return null;
  return (
    <details className="dz-ochiladi" data-testid="tarif-variantlar">
      <summary>{t('Narx variantlari (tarif bo‘yicha)')}</summary>
      {tariflar.length === 0 ? <TarifKiritish kompaniyaId={kompaniyaId} onSaqlandi={ol} /> : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {tariflar.map((x) => (
            <li key={x.id}>
              <b className="text-[14px]">{x.nom}</b>
              <div className="mt-1 grid gap-2 sm:grid-cols-3">
                {tarifVariantlari(x.tarif, km, tonna, daqiqa).map((v) => (
                  <div key={v.usul} className="rounded-xl bg-surface-2 p-2 text-[13px]">
                    <span className="dz-izoh block">{t(USUL.find((u) => u.kod === v.usul)!.nom)}</span>
                    {v.narx != null ? <><b className="block text-[16px]">{pul(v.narx)}</b><span className="dz-izoh">{t('QQS siz')}{v.qqsBilan != null ? ` · ${t('QQS bilan')}: ${pul(v.qqsBilan)}` : ''}</span></> : <span className="text-text-mute">{t(v.sabab ?? 'ma’lumot yetishmaydi')}</span>}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

type Qayta = { (): PromiseLike<unknown> };

function TarifKiritish({ kompaniyaId, onSaqlandi }: { kompaniyaId: number; onSaqlandi: Qayta }) {
  const [nom, setNom] = useState(''), [tkm, setTkm] = useState(''), [reys, setReys] = useState(''), [soat, setSoat] = useState('');
  const [band, setBand] = useState(false), [xato, setXato] = useState(false);
  const stavkaBor = son(tkm) != null || son(reys) != null || son(soat) != null;
  const maydon = (yorliq: string, v: string, set: (s: string) => void) => <label className="dz-yorliq"><span>{t(yorliq)}</span><input className="dz-maydon" inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} /></label>;
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); setBand(true); setXato(false); void ytTarifQosh(kompaniyaId, { nom: nom.trim(), tonna_km_narx: son(tkm), reys_narx: son(reys), soat_narx: son(soat) }).then(async (ok) => { setBand(false); if (ok) await onSaqlandi(); else setXato(true); }); }}>
      <p className="dz-izoh m-0">{t('Tarif kiritilmagan. Yuk turi uchun o‘z stavkangizni yozing — variantlar shundan hisoblanadi.')}</p>
      <label className="dz-yorliq"><span>{t('Tarif nomi (yuk turi)')}</span><input className="dz-maydon" maxLength={200} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
      <div className="grid gap-2 sm:grid-cols-3">{maydon('1 t·km narxi', tkm, setTkm)}{maydon('1 reys narxi', reys, setReys)}{maydon('1 soat narxi', soat, setSoat)}</div>
      {xato && <p className="dz-izoh m-0 !text-danger" role="alert">{t('Tarif saqlanmadi (ruxsat yoki tarmoq).')}</p>}
      <button type="submit" className="dz-btn dz-btn--keng" disabled={band || !nom.trim() || !stavkaBor}>{t('Tarifni saqlash')}</button>
    </form>
  );
}
