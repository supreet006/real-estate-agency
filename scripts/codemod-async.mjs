import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (p.endsWith(".ts") || p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

function isFunctionLike(node) {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  );
}

const files = [...walk("app"), ...walk("lib")];
let totalMarked = 0;
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  if (!text.includes("await ")) continue;
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const inserts = new Set();

  function visit(node) {
    if (ts.isAwaitExpression(node)) {
      let cur = node.parent;
      while (cur && !isFunctionLike(cur)) cur = cur.parent;
      if (cur && !cur.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)) {
        if (ts.isFunctionDeclaration(cur) || ts.isFunctionExpression(cur)) {
          // Insert before the `function` keyword.
          const start = cur.getStart(source);
          const idx = text.indexOf("function", start);
          if (idx >= 0 && idx < cur.body.getStart(source)) inserts.add(idx);
        } else if (ts.isArrowFunction(cur)) {
          inserts.add(cur.getStart(source));
        } else if (ts.isMethodDeclaration(cur) || ts.isGetAccessorDeclaration(cur) || ts.isSetAccessorDeclaration(cur)) {
          inserts.add(cur.name.getStart(source));
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);

  if (!inserts.size) continue;
  let updated = text;
  for (const pos of [...inserts].sort((a, b) => b - a)) {
    updated = updated.slice(0, pos) + "async " + updated.slice(pos);
  }
  fs.writeFileSync(file, updated);
  totalMarked += inserts.size;
  console.log(`${file}: ${inserts.size}`);
}
console.log("marked:", totalMarked);
