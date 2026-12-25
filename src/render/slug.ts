/**
 * File names for the pages of repositories.
 * A name keeps its letters, digits, dots, dashes and underscores. The result never starts with a dot,
 * and two names never share a file even on a file system that ignores case.
 */
export function pageSlugs(names: string[]): Map<string, string> {
  const slugs = new Map<string, string>();
  const used = new Set<string>();
  for (const name of names) {
    const base =
      (name === "~" ? "home" : name)
        .replace(/[^A-Za-z0-9._-]+/g, "-")
        .replace(/^[.-]+/, "")
        .replace(/-+$/, "") || "repo";
    let slug = base;
    for (let n = 2; used.has(slug.toLowerCase()); n++) slug = `${base}-${n}`;
    used.add(slug.toLowerCase());
    slugs.set(name, slug);
  }
  return slugs;
}
