/** Pure classification of commit subjects and changed paths. */

export type SubjectInfo = {
  /** Conventional Commits type in lower case, or null when the subject does not follow the format. */
  type: string | null;
  scope: string | null;
  breaking: boolean;
  emojis: string[];
};

const CONVENTIONAL = /^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s/;
/** One pictograph, with any variation selector, skin tone, or joined pictograph that follows it. */
const EMOJI =
  /\p{Extended_Pictographic}(?:\p{Variation_Selector}|\p{Emoji_Modifier}|\p{Join_Control}\p{Extended_Pictographic})*/gu;

export function parseSubject(subject: string): SubjectInfo {
  const match = CONVENTIONAL.exec(subject.trim());
  return {
    type: match ? (match[1] as string).toLowerCase() : null,
    scope: match?.[2] ? match[2].toLowerCase() : null,
    breaking: Boolean(match?.[3]),
    emojis: subject.match(EMOJI) ?? [],
  };
}

const GENERATED: RegExp[] = [
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Podfile\.lock|pubspec\.lock|Gemfile\.lock|Cargo\.lock|composer\.lock|poetry\.lock|uv\.lock|flake\.lock|Package\.resolved)$/,
  /\.(g|freezed|gr|mocks|config|chopper|mapper)\.dart$/,
  /\.(min\.js|min\.css|map|snap|lock|pbxproj|xcworkspacedata|xcscheme|pb\.go|pb\.dart)$/,
  /(^|\/)(node_modules|Pods|build|dist|out|vendor|\.dart_tool|\.next|coverage|__snapshots__|generated|Generated)\//,
];

/** True for lock files, generated sources and build output. Their lines are not written by hand. */
export function isGenerated(path: string): boolean {
  return GENERATED.some((pattern) => pattern.test(path));
}

export type LanguageKind = "code" | "docs" | "config" | "data";
export type Language = { name: string; kind: LanguageKind };

const BY_EXTENSION: Record<string, Language> = {};
function register(kind: LanguageKind, name: string, extensions: string[]): void {
  for (const extension of extensions) BY_EXTENSION[extension] = { name, kind };
}
register("code", "Dart", ["dart"]);
register("code", "TypeScript", ["ts", "tsx", "mts", "cts"]);
register("code", "JavaScript", ["js", "jsx", "mjs", "cjs"]);
register("code", "Swift", ["swift"]);
register("code", "Kotlin", ["kt", "kts"]);
register("code", "Java", ["java"]);
register("code", "Objective-C", ["m", "mm", "h"]);
register("code", "C/C++", ["c", "cc", "cpp", "hpp"]);
register("code", "Python", ["py"]);
register("code", "Rust", ["rs"]);
register("code", "Go", ["go"]);
register("code", "Ruby", ["rb", "gemspec", "podspec"]);
register("code", "C#", ["cs"]);
register("code", "GDScript", ["gd"]);
register("code", "Shell", ["sh", "bash", "zsh", "fish"]);
register("code", "SQL", ["sql"]);
register("code", "HTML", ["html", "htm", "astro", "vue", "svelte"]);
register("code", "CSS", ["css", "scss", "sass", "less"]);
register("code", "Gradle", ["gradle"]);
register("docs", "Markdown", ["md", "mdx", "markdown", "txt", "rst"]);
register("config", "YAML", ["yaml", "yml"]);
register("config", "TOML", ["toml"]);
register("config", "JSON", ["json", "jsonc", "json5"]);
register("config", "XML", ["xml", "plist", "storyboard", "xib", "xcconfig"]);
register("config", "Godot scene", ["tscn", "tres", "godot"]);
register("data", "Data", ["csv", "tsv", "jsonl", "ndjson", "svg", "arb", "strings"]);

export function languageOf(path: string): Language | null {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return null;
  return BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? null;
}
