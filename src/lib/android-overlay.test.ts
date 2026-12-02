import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const OVERLAY = "rustore/android-overlay";

type XmlDoc = {
  comments: string[];
  attributes: string[];
};

/** Разбор XML ресурсов без Android SDK. «--» в комментарии — не well-formed. */
function parseOverlayXml(source: string, label: string): XmlDoc {
  const s = source.replace(/^\uFEFF/, "");
  let i = 0;
  const comments: string[] = [];
  const attributes: string[] = [];

  const fail = (message: string): never => {
    const line = s.slice(0, i).split("\n").length;
    throw new Error(`${label}:${line}: ${message}`);
  };

  const startsWith = (literal: string) => s.startsWith(literal, i);

  function skipWs() {
    while (i < s.length && /[\t\n\r ]/.test(s[i] ?? "")) i += 1;
  }

  function advance(from: number) {
    if (i <= from) fail("разбор не продвинулся");
  }

  function parseName(): string {
    const match = /^[:A-Za-z_][:A-Za-z0-9_.-]*/.exec(s.slice(i));
    if (!match) fail("ожидалось имя");
    i += match[0].length;
    return match[0];
  }

  function parseRef() {
    const from = i;
    if (s[i] !== "&") fail("ожидалась ссылка");
    const semi = s.indexOf(";", i + 1);
    if (semi < 0 || semi - i > 16) fail("битая ссылка на символ");
    const body = s.slice(i + 1, semi);
    const ok =
      body === "amp" ||
      body === "lt" ||
      body === "gt" ||
      body === "quot" ||
      body === "apos" ||
      /^#\d+$/.test(body) ||
      /^#[xX][\da-fA-F]+$/.test(body);
    if (!ok) fail(`неизвестная ссылка &${body};`);
    i = semi + 1;
    advance(from);
  }

  function parseQuoted() {
    const quote = s[i];
    if (quote !== '"' && quote !== "'") fail("значение атрибута без кавычек");
    i += 1;
    while (i < s.length && s[i] !== quote) {
      if (s[i] === "<") fail("< в значении атрибута");
      if (s[i] === "&") {
        parseRef();
        continue;
      }
      i += 1;
    }
    if (s[i] !== quote) fail("незакрытое значение атрибута");
    i += 1;
  }

  function parseComment() {
    const from = i;
    if (!startsWith("<!--")) fail("ожидался комментарий");
    i += 4;
    const end = s.indexOf("-->", i);
    if (end < 0) fail("незакрытый комментарий");
    const body = s.slice(i, end);
    // XML 1.0: внутри комментария нельзя «--», и он не может кончаться на «-».
    if (body.includes("--") || body.endsWith("-")) fail("в комментарии нельзя --");
    comments.push(body);
    i = end + 3;
    advance(from);
  }

  function parsePi() {
    const from = i;
    if (!startsWith("<?")) fail("ожидалась инструкция");
    i += 2;
    const end = s.indexOf("?>", i);
    if (end < 0) fail("незакрытая инструкция");
    i = end + 2;
    advance(from);
  }

  function parseCdata() {
    const from = i;
    if (!startsWith("<![CDATA[")) fail("ожидался CDATA");
    i += 9;
    const end = s.indexOf("]]>", i);
    if (end < 0) fail("незакрытый CDATA");
    i = end + 3;
    advance(from);
  }

  function parseAttrs() {
    const seen = new Set<string>();
    for (;;) {
      skipWs();
      if (startsWith("/>") || startsWith(">")) return;
      const from = i;
      const name = parseName();
      if (seen.has(name)) fail(`повтор атрибута ${name}`);
      seen.add(name);
      attributes.push(name);
      skipWs();
      if (s[i] !== "=") fail("ожидалось =");
      i += 1;
      skipWs();
      parseQuoted();
      advance(from);
    }
  }

  function parseElement() {
    const from = i;
    if (s[i] !== "<" || startsWith("</") || startsWith("<!--") || startsWith("<?")) fail("ожидался элемент");
    i += 1;
    const name = parseName();
    parseAttrs();
    skipWs();
    if (startsWith("/>")) {
      i += 2;
      advance(from);
      return;
    }
    if (s[i] !== ">") fail("ожидалось >");
    i += 1;
    for (;;) {
      if (i >= s.length) fail(`не закрыт ${name}`);
      if (startsWith("</")) {
        const closeFrom = i;
        i += 2;
        const close = parseName();
        if (close !== name) fail(`закрыт ${close}, открыт ${name}`);
        skipWs();
        if (s[i] !== ">") fail("ожидалось >");
        i += 1;
        advance(closeFrom);
        advance(from);
        return;
      }
      if (startsWith("<!--")) {
        parseComment();
        continue;
      }
      if (startsWith("<![CDATA[")) {
        parseCdata();
        continue;
      }
      if (startsWith("<?")) {
        parsePi();
        continue;
      }
      if (s[i] === "<") {
        parseElement();
        continue;
      }
      const textFrom = i;
      while (i < s.length && s[i] !== "<") {
        if (s[i] === "&") parseRef();
        else i += 1;
      }
      advance(textFrom);
    }
  }

  skipWs();
  if (startsWith("<?xml")) parsePi();

  let rooted = false;
  while (i < s.length) {
    skipWs();
    if (i >= s.length) break;
    if (startsWith("<!--")) {
      parseComment();
      continue;
    }
    if (startsWith("<?")) {
      parsePi();
      continue;
    }
    if (s[i] === "<") {
      if (rooted) fail("второй корневой элемент");
      parseElement();
      rooted = true;
      continue;
    }
    fail("текст вне корневого элемента");
  }
  if (!rooted) fail("нет корневого элемента");
  return { comments, attributes };
}

function isAndroidRank(name: string): boolean {
  return name === "android:rank";
}

function xmlFiles(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...xmlFiles(path));
    else if (name.endsWith(".xml")) found.push(path);
  }
  return found;
}

function xmllintStatus(target: { file: string } | { xml: string }): number | null {
  const args = ["--nonet", "--noout"];
  let input: string | undefined;
  if ("file" in target) args.push(target.file);
  else {
    args.push("-");
    input = target.xml;
  }
  const result = spawnSync("xmllint", args, { input, encoding: "utf8" });
  const code = result.error && "code" in result.error ? result.error.code : undefined;
  if (code === "ENOENT") return null;
  return result.status ?? 1;
}

function methodBody(source: string, signatureAt: number): string {
  const open = source.indexOf("{", signatureAt);
  assert.ok(open >= 0, "нет тела build()");
  let depth = 0;
  for (let at = open; at < source.length; at += 1) {
    const ch = source[at];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, at);
    }
  }
  throw new Error("build() не закрыт");
}

/** Локальные объявления вида `Type name =` в теле метода. */
function declaredLocals(body: string): string[] {
  const names: string[] = [];
  const re = /^[ \t]*(?:final[ \t]+)?[A-Za-z_][\w.]*(?:<[^;\n]+>)?[ \t]+([A-Za-z_]\w*)[ \t]*=/gm;
  for (const match of body.matchAll(re)) {
    if (match[1]) names.push(match[1]);
  }
  return names;
}

function duplicateNames(names: string[]): string[] {
  const seen = new Set<string>();
  const dupes: string[] = [];
  for (const name of names) {
    if (seen.has(name)) dupes.push(name);
    seen.add(name);
  }
  return dupes;
}

const BUTTON_COMMENT = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <!-- --btn-fill тёмной темы. Чернила кнопки #06221F ставятся из Java. -->
    <solid android:color="#2DD4BF" />
</shape>
`;

const RANKED_SHORTCUTS = `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
    <shortcut android:enabled="true" android:rank="1" android:shortcutId="photo" />
</shortcuts>
`;

test("разбор отвергает -- в комментарии и замечает android:rank", () => {
  assert.throws(() => parseOverlayXml(BUTTON_COMMENT, "button.xml"), /нельзя --/);
  const ranked = parseOverlayXml(RANKED_SHORTCUTS, "shortcuts.xml");
  assert.equal(ranked.attributes.some((name) => isAndroidRank(name)), true);
  const clean = parseOverlayXml(
    `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <!-- btn-fill / btn-ink светлой темы -->
    <solid android:color="#0B7A72" />
</shape>
`,
    "clean.xml",
  );
  assert.equal(clean.comments.some((comment) => comment.includes("--")), false);
  assert.equal(clean.attributes.some((name) => isAndroidRank(name)), false);
  assert.throws(
    () => parseOverlayXml(`<?xml version="1.0"?><shape><solid></shape>`, "open.xml"),
    /закрыт|не закрыт/,
  );

  const lint = xmllintStatus({ xml: BUTTON_COMMENT });
  if (lint !== null) assert.notEqual(lint, 0);
  const locals = declaredLocals("  String water = \"\";\n  Intent water = new Intent();\n");
  assert.deepEqual(duplicateNames(locals), ["water"]);
});

test("xml оверлея Android разбирается без -- в комментариях и без android:rank", () => {
  const files = xmlFiles(OVERLAY);
  assert.ok(files.length >= 8, `мало xml в оверлее: ${files.length}`);
  assert.ok(files.some((file) => file.endsWith("shortcuts.xml")));
  for (const file of files) {
    const doc = parseOverlayXml(readFileSync(file, "utf8"), file);
    assert.equal(
      doc.comments.some((comment) => comment.includes("--")),
      false,
      file,
    );
    if (file.endsWith("shortcuts.xml")) {
      const ranks = doc.attributes.filter((name) => isAndroidRank(name));
      assert.deepEqual(ranks, [], file);
    }
    const lint = xmllintStatus({ file });
    if (lint !== null) assert.equal(lint, 0, file);
  }
});

test("build() виджета не объявляет одно имя дважды", () => {
  const source = readFileSync(
    join(OVERLAY, "java/ru/calorievision/app/CvHomeWidgetProvider.java"),
    "utf8",
  );
  const at = source.indexOf("static RemoteViews build(");
  assert.ok(at >= 0);
  const names = declaredLocals(methodBody(source, at));
  assert.deepEqual(duplicateNames(names), []);
  assert.ok(names.includes("water"));
  assert.ok(names.includes("waterIntent"));
});
