/** Nazorat o'qish vositalarining savol tanigichlari (director savollari). Yozish buyrug'i hech qachon tanilmaydi. */
const norm = (q: string) => q.toLowerCase().replace(/[‘’ʻʼ'`]/g, '');
const YOZUV = /yarat|qo.shib|qo.sh\b|qosh\b|bekor qil|tasdiqla\b|o.zgartir\b|yubor\b|ochir\b|созда|добав|отправ|утверди|отмени\b|ярат|бекор қил/u;

export const NAZORAT_NOMLARI = ['pul_qotgan', 'obyekt_zarar', 'kim_kechiktiryapti', 'material_farq', 'oy_kerak', 'taminot_narx', 'imzo_nazorat', 'pto_qarz'] as const;
export type NazoratNom = (typeof NAZORAT_NOMLARI)[number];

const SAVOL: Record<NazoratNom, RegExp> = {
  pul_qotgan: /pul(imiz|lar|ni)?\s+(qayerda|qaerda|qotib|qotgan|tiqilib)|qotib qolgan pul|qotgan pul|pul qotib|где\s+(застрял\p{L}*|завис\p{L}*|лежат)\s+деньги|деньги\s+(застрял|завис)|пул\p{L}*\s+(қаерда|қотиб)|қотиб қолган пул/u,
  obyekt_zarar: /(qaysi|qaysilari)\s+obyekt\p{L}*\s.*(zarar|yoqot|yo.qot|minus)|qaysi obyekt\p{L}* zarar|zarardagi obyekt|zararda bolgan obyektlar|какие?\s+объект\p{L}*.*(убыт|в минус)|убыточн\p{L}+\s+объект|қайси объект\p{L}*.*зарар/u,
  kim_kechiktiryapti: /\bkim(lar)?\s+kechik|kim\s+.*kechiktir|nima kechikyapti|kechikayotgan ishlar|кто\s+(задерж|тормоз|просроч)|ким\s+кечик/u,
  material_farq: /(material\p{L}*)\s+.*(smeta\p{L}*).*(haqiqat|fakt|farq)|smeta va haqiqat|arzon(roq)?\s+yopil|normadan\s+kop\s+sarf|материал\p{L}*.*(по смете|смет\p{L}*).*(факт|расхож|разниц)|смета и факт|ниже (реальной|закупочной) цены|норма\p{L}* расход\p{L}* перерасход|перерасход материал/u,
  oy_kerak: /(bu|shu|joriy)\s+oy(da|ga|)\s+.*(nima|qancha|pul|mablag).*kerak|oyga nima kerak|(что|сколько)\s+(денег\s+)?(нужно|потребуется)\s+.*(этом|текущем)\s+месяц|бу ой\p{L}*\s+.*керак/u,
  taminot_narx: /(yetkazib beruvchi|yetkazuvchi|taminotchi)\p{L}*\s+.*(qimmat|narx)|taminot\s+.*narx\s+(nazorat|holat)|nechta kirim\p{L}*.*narx|narxsiz kirim|(поставщик)\p{L}*\s+.*(дорож|подорожа|подня\p{L}+ цен)|контрол\p{L}+ цен|приход\p{L}+ без цен|етказиб берувчи.*қиммат/u,
  imzo_nazorat: /imzo\p{L}*\s+.*(kutayotgan|kutilmoqda|kutmoqda|nazorat|ozgar|bekor)|(imzolanmagan|imzo kutayotgan)\s+hujjat|eskirgan nusxa|подпис\p{L}+\s+.*(ждут|ожида|контрол|измен|отмен)|ждут подписи|имзо\p{L}*\s+.*(кут|ўзгар|назорат)/u,
  pto_qarz: /pto\p{L}*\s+.*(qarz|hujjat)|hujjat\s+qarz|yetishmayotgan\s+hujjat|qaysi hujjat\p{L}* yetishm|долг\p{L}*\s+(по\s+)?(документ|пто)|пто\p{L}*\s+.*(долг|не хват)|ҳужжат қарз/u,
};

export function nazoratIntent(nom: NazoratNom, question: string): true | null {
  const q = norm(question);
  if (YOZUV.test(q)) return null;
  if (nom === 'imzo_nazorat' && /aosr|аоср/u.test(q)) return null;
  return SAVOL[nom].test(q) ? true : null;
}
