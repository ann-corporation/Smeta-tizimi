import { useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { t } from '../../i18n/til';
import { buxJurnalOl, buxTolovOl, type BuxShartnoma } from '../../api/t2-bux-hisob';
import { TolovForma } from '../../components/moliya/TolovForma';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { bankFarqHujjatlari, type FarqHujjat, type FarqSabab } from '../../lib/buxgalteriya/bank-farq';
import { MANBA_NOM, yozuvYol } from '../../lib/buxgalteriya/hisob';
import { Son } from './umumiy';
import { ddmmyyyy, type Davr } from './yordamchi';

const SABAB: Record<FarqSabab, () => string> = {
  daftarda_yoq: () => t('To‘lov bor, provodkasi yo‘q'),
  reestrda_yoq: () => t('Daftarda bor, to‘lovlar reestrida yo‘q'),
  summa_boshqa: () => t('Summasi ikki joyda har xil'),
};
const ENG_KOP = 20;

/** Farqni tashkil qilayotgan hujjatlar. O'qilmasa jim qolmaydi: nima o'qilmagani aytiladi. */
export function BankFarqHujjatlar({ kid, davr, versiya }: { kid: number; davr: Davr; versiya: number }) {
  const router = useInRouterContext();
  const [d, setD] = useState<{ royxat: FarqHujjat[]; toliq: boolean; shartnomalar: BuxShartnoma[]; summalar: number[] } | 'xato' | null>(null);
  const [qoshish, setQoshish] = useState<FarqHujjat | null>(null);
  const [qayta, setQayta] = useState(0);
  const boshla = async (x: FarqHujjat) => {
    if (await tasdiqSora({ sarlavha: t('To‘lovlarga qo‘shish'), matn: t('Bu summa daftarda allaqachon yozilgan. Reestrga qo‘shsangiz, keyin provodka ikkinchi marta yozilmaganini tekshiring (kerak bo‘lsa qo‘lda yozuvni storno qiling).'), tasdiqMatni: t('Davom etish') })) setQoshish(x);
  };
  useEffect(() => {
    let tirik = true;
    const oqi = async () => {
      try {
        const [j, p] = await Promise.all([buxJurnalOl(kid, { dan: davr.dan, gacha: davr.gacha, hisob: '5110', limit: 500 }), buxTolovOl(kid, { dan: davr.dan, gacha: davr.gacha })]);
        if (!tirik) return;
        if (!j.ok || !Array.isArray(j.natija?.qatorlar) || !p.ok || !Array.isArray(p.natija?.tolovlar)) { setD('xato'); return; }
        setD({ royxat: bankFarqHujjatlari(j.natija.qatorlar, p.natija.tolovlar), toliq: j.natija.qatorlar.length >= j.natija.jami && p.natija.tolovlar.length < p.natija.limit, shartnomalar: p.natija.shartnomalar ?? [], summalar: p.natija.tolovlar.flatMap((q) => (q.summa == null ? [] : [Math.abs(q.summa)])) });
      } catch { if (tirik) setD('xato'); }
    };
    void oqi();
    return () => { tirik = false; };
  }, [kid, davr.dan, davr.gacha, versiya, qayta]);
  if (d == null) return <p className="text-[12px] text-text-mute">{t('Yuklanmoqda…')}</p>;
  if (d === 'xato') return <p className="text-[12px] text-text-mute">{t('Farq qiluvchi hujjatlar ro‘yxatini o‘qib bo‘lmadi.')}</p>;
  return (
    <div data-testid="bank-farq-royxat">
      <ul className="m-0 max-h-60 list-none divide-y divide-border overflow-auto p-0 text-[12.5px]">
        {d.royxat.slice(0, ENG_KOP).map((x) => {
          const yol = yozuvYol(x.manba_tur, x.manba_id);
          const nom = `${ddmmyyyy(x.sana)} · ${MANBA_NOM[x.manba_tur] ? t(MANBA_NOM[x.manba_tur]) : t('Boshqa hujjat')} · ${x.hujjat ?? `#${x.manba_id ?? '—'}`}`;
          return (
            <li key={x.kalit} className="flex min-h-[32px] flex-wrap items-center justify-between gap-x-3 py-1">
              <span className="min-w-0 break-words">{yol && router ? <Link to={yol} className="text-accent underline">{nom}</Link> : nom}<span className="block text-[11.5px] text-text-mute">{SABAB[x.sabab]()}</span></span>
              <span className="flex items-center gap-2"><Son v={x.farq} />
                {x.sabab === 'reestrda_yoq' && d.shartnomalar.length > 0 && <button type="button" className="fz-btn fz-btn--sm" onClick={() => void boshla(x)}>{t('To‘lovlarga qo‘shish')}</button>}</span>
              {x.sabab === 'reestrda_yoq' && d.summalar.includes(Math.abs(x.daftar)) && <span className="basis-full text-[11.5px] text-warn" data-testid="bank-takror">{t('Reestrda shu summadagi to‘lov bor: takror bo‘lishi mumkin.')}</span>}
            </li>
          );
        })}
      </ul>
      {qoshish && <TolovForma kompaniyaId={kid} shartnomalar={d.shartnomalar.map((s) => ({ id: s.id, raqam: s.raqam, taraf: s.kontragent }))}
        boshlangich={{ sana: qoshish.sana, summa: String(Math.abs(qoshish.daftar)) }} yop={() => setQoshish(null)} onSaved={() => setQayta((n) => n + 1)} />}
      {d.royxat.length > ENG_KOP &&<p className="text-[12px] text-text-mute">{t('Yana {n} ta', { n: d.royxat.length - ENG_KOP })}</p>}
      {!d.toliq && <p className="text-[12px] text-warn">{t('Yozuvlarning hammasi o‘qilmadi: ro‘yxat to‘liq emas. Davrni toraytiring.')}</p>}
    </div>
  );
}
