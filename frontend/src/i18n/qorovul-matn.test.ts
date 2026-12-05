import { describe, expect, it } from 'vitest';
import { ochiqMatnlar } from './qorovul-matn';

describe('ochiqMatnlar: JSX {…} ichidagi > matn emas, boshqa hamma holat avvalgidek qat’iy', () => {
  it('ifoda ichidagi taqqoslash va arrow operatori ushlanmaydi', () => {
    expect(ochiqMatnlar("<div>{a > b && <p>{t('x')}</p>}</div>")).toEqual([]);
    expect(ochiqMatnlar("<div>{hujjat.jami > hujjat.limit && <p className=\"x\">{t('Limitdan oshdi')}</p>}</div>")).toEqual([]);
    expect(ochiqMatnlar("<div>{a >= b && x.length > 0 && <p>{t('x')}</p>}</div>")).toEqual([]);
    expect(ochiqMatnlar("<ul>{items.map((i) => <li key={i.id}>{t('x')}</li>)}</ul>")).toEqual([]);
    expect(ochiqMatnlar("<div>{(a >> 1) > b ? <i>{t('x')}</i> : null}</div>")).toEqual([]);
  });

  it('ochiq matn avvalgidek ushlanadi', () => {
    expect(ochiqMatnlar('<p>Matn > boshqa</p>')).toEqual(['boshqa']); // hali ham ushlanadi
    expect(ochiqMatnlar('<p>Oddiy matn</p>')).toEqual(['Oddiy matn']);
    expect(ochiqMatnlar('<p>{x}</p><span>oddiy matn</span>')).toEqual(['oddiy matn']);
    expect(ochiqMatnlar('<p placeholder="Qidirish" />')).toEqual(['Qidirish']);
  });

  it('ifoda ichidagi ichki JSX matni ham ushlanadi (faqat operator `>` niqoblanadi)', () => {
    expect(ochiqMatnlar('<div>{a > b && <p>Ochiq matn</p>}</div>')).toEqual(['Ochiq matn']);
    expect(ochiqMatnlar('<ul>{items.map((i) => <li>Ochiq matn</li>)}</ul>')).toEqual(['Ochiq matn']);
  });

  it('ifodadan tashqaridagi `>` niqoblanmaydi (eski xatti-harakat)', () => {
    expect(ochiqMatnlar('if (a > b) return <p>x</p>; <b>Matn</b>')).toEqual(ochiqMatnlarEski('if (a > b) return <p>x</p>; <b>Matn</b>'));
  });
});

function ochiqMatnlarEski(kod: string): string[] {
  const r: string[] = [];
  for (const m of kod.matchAll(/>([^<>{}`;=]*?)</g)) {
    const s = m[1].trim();
    if (/[A-Za-z]{2,}/.test(s)) r.push(s);
  }
  return r;
}
