/**
 * Til qo'riqchisining "tarjimaga o'tmagan matn" aniqlagichi (qorovul.test.ts shu yerdan foydalanadi).
 *
 * Eski qoida: `>` dan keyingi, `< > { } ` ; =` belgilarisiz va harf bor matn — ochiq matn.
 * Yagona aniqlik: JSX `{…}` ifodasi ICHIDAGI taqqoslash/arrow operatori (`a > b`, `a >= b`, `x => y`)
 * teg yopilishi emas — shu operatorning `>` belgisi regex ko'rmasin deb `;` ga almashtiriladi (regex shu belgida to'xtaydi, ya'ni matn oldingi `>` dan davom etib yangi topilma tug'dirmaydi).
 * Boshqa hamma holat avvalgidek qat'iy: teg `>` si, ifoda ichidagi ichki JSX matni (`{c && <p>Matn</p>}`),
 * ifodadan tashqaridagi `<p>Matn > boshqa</p>` va h.k. o'zgarmaydi.
 */
import ts from 'typescript';

const OPERATORLAR = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.GreaterThanGreaterThanToken,
  ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken,
  ts.SyntaxKind.EqualsGreaterThanToken,
]);

/** JSX `{…}` ifodasi ichidagi taqqoslash/arrow operatorlaridagi `>` belgilarini `;` bilan almashtiradi (uzunlik saqlanadi). */
export function jsxIfodaOperatorlariniNiqobla(kod: string): string {
  if (!kod.includes('>')) return kod;
  const sf = ts.createSourceFile('x.tsx', kod, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const belgilar: number[] = [];
  const yur = (n: ts.Node, ifodaIchida: boolean): void => {
    const ichida = ifodaIchida || n.kind === ts.SyntaxKind.JsxExpression;
    if (ichida && ts.isBinaryExpression(n) && OPERATORLAR.has(n.operatorToken.kind)) {
      const bosh = n.operatorToken.getStart(sf);
      for (let i = bosh; i < n.operatorToken.end; i++) if (kod[i] === '>') belgilar.push(i);
    }
    if (ichida && ts.isArrowFunction(n)) {
      const bosh = n.equalsGreaterThanToken.getStart(sf);
      for (let i = bosh; i < n.equalsGreaterThanToken.end; i++) if (kod[i] === '>') belgilar.push(i);
    }
    ts.forEachChild(n, (c) => yur(c, ichida));
  };
  yur(sf, false);
  if (!belgilar.length) return kod;
  const a = kod.split('');
  for (const i of belgilar) a[i] = ';';
  return a.join('');
}

const HARF = /[A-Za-zА-Яа-яЎўҚқҒғҲҳ]{2,}/;

/** Tarjimaga o'tmagan interfeys matnlari: JSX matn tugunlari va placeholder/title/aria-label/alt atributlari. */
export function ochiqMatnlar(kod: string): string[] {
  const r: string[] = [];
  for (const m of jsxIfodaOperatorlariniNiqobla(kod).matchAll(/>([^<>{}`;=]*?)</g)) {
    const s = m[1].replace(/&[a-z]+;/g, ' ').trim();
    if (HARF.test(s)) r.push(s);
  }
  for (const m of kod.matchAll(/\b(?:placeholder|title|aria-label|alt)="([^"]*)"/g)) if (HARF.test(m[1])) r.push(m[1]);
  return r;
}
