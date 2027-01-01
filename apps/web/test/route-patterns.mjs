import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Read every declared screen without running the browser bootstrap or relying on formatting.
export function routePatterns() {
  const text = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const source = ts.createSourceFile('app.js', text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const table = source.statements
    .filter(ts.isVariableStatement)
    .flatMap(s => [...s.declarationList.declarations])
    .find(d => ts.isIdentifier(d.name) && d.name.text === 'screens')?.initializer;
  assert.ok(table && ts.isArrayLiteralExpression(table), 'Expected the screens array in app.js');
  return table.elements.map(row => {
    assert.ok(ts.isArrayLiteralExpression(row), 'Each screen needs an explicit route');
    const path = row.elements[0];
    assert.ok(path && ts.isStringLiteral(path) && path.text.startsWith('/'), 'Expected a literal route');
    return path.text;
  });
}
