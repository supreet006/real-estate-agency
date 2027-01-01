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

function isPrepareCall(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === "prepare" &&
    ts.isIdentifier(node.expression.expression) &&
    node.expression.expression.text === "db"
  );
}

const files = [...walk("app"), ...walk("lib")].filter((f) => f !== path.join("lib", "db.ts"));
let changedFiles = 0;
let changedCalls = 0;

for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  if (!text.includes(".prepare(")) continue;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const inserts = new Set();

  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ["get", "all", "run"].includes(node.expression.name.text)
    ) {
      const target = node.expression.expression;
      if (ts.isCallExpression(target) && isPrepareCall(target)) {
        const alreadyAwaited = ts.isAwaitExpression(node.parent) && node.parent.expression === node;
        if (!alreadyAwaited) inserts.add(target.expression.expression.getStart(source));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);

  if (!inserts.size) continue;
  let updated = text;
  for (const pos of [...inserts].sort((a, b) => b - a)) {
    updated = updated.slice(0, pos) + "await " + updated.slice(pos);
  }
  fs.writeFileSync(file, updated);
  changedFiles += 1;
  changedCalls += inserts.size;
  console.log(`${file}: ${inserts.size}`);
}

console.log(`files: ${changedFiles}, calls: ${changedCalls}`);
