# CLAUDE.md

`naite` draws a year of git history as the cross-section of a tree.
`README.md` describes the output and every option.

## Commands

```bash
node --test "test/**/*.test.ts"
node_modules/.bin/tsc --noEmit
node_modules/.bin/prettier --check "src/**/*.ts" "test/**/*.ts"
node src/cli.ts --demo
```

The last command draws an invented year into `out/demo/`.
Use it to look at a page without reading a real repository.

## Rules of this repository

- There is no runtime dependency. Node 24 runs the `.ts` files through type stripping, so use only syntax that can be erased: no enums, no parameter properties, no namespaces. Import with the `.ts` extension.
- `out/` holds private history and is in `.gitignore`. Do not commit a report. Do not copy a repository name or a commit subject from a report into a commit, an issue or a document.
- The session scope in `src/sessions.ts` is a privacy boundary. The working directory of every line is checked. A change there needs a test for a session that moves out of scope.
- The output of `--redact` must stay safe to publish. A new field of `Report` that holds a name or free text needs a rule in `src/redact.ts` and a private string in `test/redact.test.ts`.
- A page makes no network request. Do not add a URL for a font, a script or an image.
- `src/render/client.ts` is JavaScript inside a template literal, so an escape needs two backslashes. `test/render.test.ts` parses the script.
- Git only reads. Every call goes through `git()` in `src/git.ts`, which applies `gitArguments` and `gitEnvironment`. Do not add a git call that writes.
- The words of a page are in `src/render/strings.ts`, in Korean and in English. Add both.
- A check on real data belongs in a scratch directory, not in `test/`. Tests use invented names only.
