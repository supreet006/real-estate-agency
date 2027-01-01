import fs from "node:fs";
import ts from "typescript";

const log = fs.readFileSync("/tmp/tsc3.log", "utf8");
const lines = [...log.matchAll(/^(.+?)\((\d+),(\d+)\): error TS1064: .*Did you mean to write '(.+)'\?$/gm)];
const byFile = new Map();
for (const m of lines) {
  const file = m[1];
  const line = Number(m[2]);
  let type = m[4];
  if (!type.startsWith("Promise<")) type = `Promise<${type}>`;
  if (!byFile.has(file)) byFile.set(file, []);
  byFile.get(file).push({ line, type });
}

for (const [file, fixes] of byFile) {
  const text = fs.readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  function visit(node) {
    if ((ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node)) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)) {
      if (node.returnType && node.type) {
        const startLine = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        const fix = fixes.find((f) => f.line === startLine || f.line === startLine + 1 || f.line === startLine + 2);
        if (fix && !text.slice(node.type.getStart(source), node.type.getEnd()).startsWith("Promise<")) {
          edits.push({ start: node.type.getStart(source), end: node.type.getEnd(), replacement: fix.type });
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (!edits.length) continue;
  edits.sort((a, b) => b.start - a.start);
  let updated = text;
  for (const e of edits) updated = updated.slice(0, e.start) + e.replacement + updated.slice(e.end);
  fs.writeFileSync(file, updated);
  console.log(`${file}: ${edits.length}`);
}
