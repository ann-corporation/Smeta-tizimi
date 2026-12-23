/** AI javobining umumiy ko'rinishi: xato sababi, markdown (jadval bilan), ichki yo'l tekshiruvi. AiChat va suhbat ichidagi Jarvis javobi shuni ishlatadi. */
import ReactMarkdown, { type Components } from 'react-markdown';
import { mdBolaklar } from '../../lib/yordamchi/jadval';
import { t } from '../../i18n/til';

const XATO_MATNI: Record<string, string> = {
  BYUDJET_YOQ: 'AI hali sozlanmagan: platforma oylik limiti belgilanmagan. Administratorga murojaat qiling.',
  BYUDJET_TUGADI: 'AI oylik limiti tugadi. Administrator limitni oshirishi mumkin.',
  TOKEN_YETMAYDI: 'Tokenlar yetarli emas — hisobni to‘ldiring.',
  LIMIT_TUGADI: 'Obuna limiti tugadi — keyinroq tiklanadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.',
  KOMPANIYA_AI_OCHIQ: 'Kompaniya administratori AI ni o‘chirgan. Yoqish uchun administratorga murojaat qiling (Sozlamalar → AI).', PLATFORMA_AI_OCHIQ: 'AI vaqtincha o‘chirilgan. Uni platforma administratori yoqadi.',
  TOKEN_LIMIT_TUGADI: 'Kompaniyaning AI oylik token limiti tugadi.',
};

/** Javob matni: jadval bo'laklari <table>, qolgani markdown (remark-gfm yo'q — lib/yordamchi/jadval.ts). */
export function Markdown({ matn, bogla }: { matn: string; bogla: Components }) {
  return <>{mdBolaklar(matn).map((b, i) => b.tur === 'md'
    ? <ReactMarkdown key={i} components={bogla}>{b.matn}</ReactMarkdown>
    : <div key={i} className="my-2 max-w-full overflow-x-auto" data-testid="ai-jadval"><table className="w-full border-collapse text-xs">
        <thead><tr>{b.bosh.map((h, k) => <th key={k} className="border border-border bg-surface-2 px-2 py-1 font-semibold" style={{ textAlign: JADVAL_TEKIS[b.tekis[k]] }}><ReactMarkdown components={{ ...bogla, p: ({ children }) => <>{children}</> }}>{h}</ReactMarkdown></th>)}</tr></thead>
        <tbody>{b.qatorlar.map((q, r) => <tr key={r}>{q.map((x, k) => <td key={k} className="border border-border px-2 py-1" style={{ textAlign: JADVAL_TEKIS[b.tekis[k]] }}><ReactMarkdown components={{ ...bogla, p: ({ children }) => <>{children}</> }}>{x}</ReactMarkdown></td>)}</tr>)}</tbody>
      </table></div>)}</>;
}
const JADVAL_TEKIS = { l: 'left', r: 'right', c: 'center' } as const;

export const ichkiYolmi = (h?: string): h is string => typeof h === 'string' && h.startsWith('/') && !h.startsWith('//');

/** Javob kelmagan sabab — har doim matn: bo'sh javob ham xato (jim qolmaydi). */
export const aiXatoMatni = (y: { ok: boolean; code?: string; error?: string }): string =>
  t(XATO_MATNI[y.code ?? ''] ?? (y.ok ? 'AI bo‘sh javob qaytardi. Savolni boshqacha yozib ko‘ring.' : y.error ?? 'AI javob bera olmadi'));
