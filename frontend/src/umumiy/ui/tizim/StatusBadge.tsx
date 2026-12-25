/** Holat chipi: bitta shakl, 4 ma'no — kulrang qoralama, ko'k jarayonda, yashil tayyor, qizil kechikkan/rad. */
import type { ReactNode } from 'react';

export type HolatTusi = 'draft' | 'progress' | 'done' | 'late';
const SINF: Record<HolatTusi, string> = { draft: 'fz-stamp--draft', progress: 'fz-stamp--info', done: 'fz-stamp--ok', late: 'fz-stamp--danger' };

export function StatusBadge({ tone = 'draft', title, children }: { tone?: HolatTusi; title?: string; children: ReactNode }) {
  return <span className={`fz-stamp whitespace-nowrap ${SINF[tone]}`} title={title} data-tone={tone}>{children}</span>;
}
