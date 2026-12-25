import assert from "node:assert/strict";
import { test } from "node:test";
import { isGenerated, languageOf, parseSubject } from "../src/classify.ts";

test("a conventional subject gives its type and scope", () => {
  assert.deepEqual(parseSubject("feat(ring): draw the bark"), {
    type: "feat",
    scope: "ring",
    breaking: false,
    emojis: [],
  });
  assert.deepEqual(parseSubject("Fix!: drop the old flag"), { type: "fix", scope: null, breaking: true, emojis: [] });
});

test("a free-form subject has no type", () => {
  assert.equal(parseSubject("Update README").type, null);
  assert.equal(parseSubject("WIP: something").type, "wip");
  assert.equal(parseSubject("feat:no space after the colon").type, null);
});

test("emoji in a subject are collected", () => {
  assert.deepEqual(parseSubject("feat: ✨ add the forest 🌲").emojis, ["✨", "🌲"]);
});

test("a joined emoji sequence is one emoji", () => {
  const technologist = String.fromCodePoint(0x1f468, 0x200d, 0x1f4bb);
  const arrowAsEmoji = String.fromCodePoint(0x2b06, 0xfe0f);
  const waveWithTone = String.fromCodePoint(0x1f44b, 0x1f3fd);
  assert.deepEqual(parseSubject(`chore: ${technologist} pair on ${arrowAsEmoji} deps ${waveWithTone}`).emojis, [
    technologist,
    arrowAsEmoji,
    waveWithTone,
  ]);
});

test("lock files and generated sources are not hand-written", () => {
  for (const path of [
    "pnpm-lock.yaml",
    "app/pubspec.lock",
    "ios/Podfile.lock",
    "lib/model.g.dart",
    "lib/model.freezed.dart",
    "ios/Runner.xcodeproj/project.pbxproj",
    "node_modules/x/index.js",
    "web/dist/app.js",
  ]) {
    assert.equal(isGenerated(path), true, path);
  }
  for (const path of ["lib/model.dart", "src/lock.ts", "docs/build.md", "package.json"]) {
    assert.equal(isGenerated(path), false, path);
  }
});

test("a path maps to its language by extension", () => {
  assert.deepEqual(languageOf("lib/main.dart"), { name: "Dart", kind: "code" });
  assert.deepEqual(languageOf("src/App.TSX"), { name: "TypeScript", kind: "code" });
  assert.deepEqual(languageOf("docs/notes.md"), { name: "Markdown", kind: "docs" });
  assert.deepEqual(languageOf(".trunk/trunk.yaml"), { name: "YAML", kind: "config" });
  assert.equal(languageOf("Makefile"), null);
  assert.equal(languageOf(".gitignore"), null);
});
