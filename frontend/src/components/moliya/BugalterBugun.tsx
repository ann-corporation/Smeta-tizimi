/** Buxgalterning birinchi ekrani tepasi (lib/moliya/bugalter-bugun). Har manba alohida keladi; hammasi mavjud yengil yoki keshli o'qish. Yozmaydi. */
import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { buxBankTaklifOl, buxTolovMuddatOl, type BankNavbat, type BuxTolovMuddat } from '../../api/t2-bux-hisob';
import { buxFakturalanmaganOl, type Fakturalanmagan } from '../../api/t2-bux-yangi';
import { aktImzosizOl, type AktImzosiz } from '../../api/t2-akt-imzosiz';
import { rahbarPanelOl } from '../../api/t2-rahbar-panel';
import { xaridNavbatOl } from '../../api/t2-xarid';
import { bugalterBugun } from '../../lib/moliya/bugalter-bugun';
import type { Manba, Oqish } from '../../lib/idora/ish-royxati';
import { IshRoyxati } from '../idora/IshRoyxati';

type M = { muddat?: Manba<BuxTolovMuddat>; bank?: Manba<BankNavbat>; imzosiz?: Manba<AktImzosiz>; f3?: Manba<Fakturalanmagan>; xarid?: Manba<number>; qarz60?: Manba<{ bor: boolean; summa: number | null }> };

export function BugalterBugun({ kid }: { kid: number }) {
  const bugun = bugunToshkent();
  const [versiya, setVersiya] = useState(0);
  const [m, setM] = useState<M>({});
  useEffect(() => {
    let bekor = false;
    setM({});
    /* Har manba alohida keladi; xato yoki yaroqsiz javob — null («o'qib bo'lmadi»), 0 emas. */
    const ol = (nom: keyof M, f: Oqish) => void Promise.resolve().then(f).then((x) => x ?? null, () => null).then((x) => { if (!bekor) setM((o) => ({ ...o, [nom]: x } as M)); });
    ol('muddat', async () => { const r = await buxTolovMuddatOl(kid, bugun); return r.ok && typeof r.natija?.muddatsiz_soni === 'number' ? r.natija : null; });
    ol('bank', async () => { const r = await buxBankTaklifOl(kid, { limit: 1 }); return r.ok && typeof r.natija?.jami?.kutmoqda === 'number' ? r.natija : null; });
    ol('imzosiz', () => aktImzosizOl(kid));
    ol('f3', () => buxFakturalanmaganOl(kid));
    ol('xarid', async () => { const r = await xaridNavbatOl(kid); return r.ok ? (r.natija.imkon.tolov ? r.natija.jami.tolash : 0) : null; });
    ol('qarz60', async () => { const r = await rahbarPanelOl({ kompaniyaId: kid }); const d = r.ok ? r.natija.kartalar?.debitor : null; return d ? { bor: d.qiymat != null, summa: d.yosh?.k60 ?? null } : null; });
    return () => { bekor = true; };
  }, [kid, bugun, versiya]);
  const r = useMemo(() => bugalterBugun({ bugun, muddat: m.muddat, bank: m.bank, imzosiz: m.imzosiz, f3: m.f3, xarid: m.xarid, qarz60: m.qarz60 }), [bugun, m]);
  return <IshRoyxati testId="bugalter-bugun" sarlavha={t('Bugun buxgalterdan kutilmoqda')} r={r} bosh={t('To‘lov, bank, akt va qarz bo‘yicha kutayotgan ish yo‘q')} qayta={() => setVersiya((x) => x + 1)} />;
}
