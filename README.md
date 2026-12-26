# naite

Draw a year of git history as the cross-section of a tree.

`naite` (나이테) is the Korean word for tree rings.
The tool reads every repository you point it at, and it draws one page that shows where the year went.

- The angle is the hour of the day. Midnight is at the top and time runs clockwise.
- One ring is one week. January is at the pith and the current week is under the bark.
- A ring is thicker toward the hours that held more commits that week.

A tree grows wider on the side that gets the light.
This one grows wider toward the hours you worked.

![The cross-section of an invented year, widest toward the morning](docs/demo.jpg)

The picture shows an invented year, drawn by `--demo`.

## Run it

Node.js 24 or later runs the TypeScript sources directly.
There is nothing to build and there are no runtime dependencies.

```bash
node src/cli.ts --root ~/code
open out/2026/index.html
```

To see a page before you point the tool at your own repositories, draw an invented year.
It reads no repository and no transcript.

```bash
node src/cli.ts --demo
open out/demo/index.html
```

A fuller example:

```bash
node src/cli.ts \
  --year 2026 \
  --root ~/code/personal \
  --repo ~/.dotfiles \
  --author-email me@example.com \
  --author-email 12345+me@users.noreply.github.com \
  --name "My Name" \
  --lang en \
  --letter ./letter.txt
```

## Options

| Option                   | Meaning                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `--year <yyyy>`          | Year to draw. The default is the current year, drawn up to today.                                                      |
| `--root <dir>`           | Directory whose child repositories are read. Repeatable. The default is the current directory.                         |
| `--repo <dir>`           | One more repository. Repeatable.                                                                                       |
| `--author-email <email>` | Author who counts as "mine". Repeatable. The default is `git config user.email`.                                       |
| `--all-authors`          | Count every author.                                                                                                    |
| `--name <text>`          | Name printed on the page. The default is `git config user.name`, or no name with `--redact`.                           |
| `--lang <ko\|en>`        | Language of the page. The default is `ko`.                                                                             |
| `--sessions <dir>`       | Claude Code transcript directory. The default is `~/.claude/projects`.                                                 |
| `--no-sessions`          | Do not read transcripts.                                                                                               |
| `--letter <file>`        | Plain-text letter printed at the end. Blank lines separate paragraphs.                                                 |
| `--out <dir>`            | Output directory. The default is `./out/<year>`, `./out/<year>-public` with `--redact`, or `./out/demo` with `--demo`. |
| `--redact`               | Write pages that are safe to publish. See "Publishing".                                                                |
| `--demo`                 | Draw an invented year. The same year always gives the same forest.                                                     |

## Output

| File          | Content                                                           |
| ------------- | ----------------------------------------------------------------- |
| `index.html`  | The page. One file. It makes no network request.                  |
| `trees/`      | One page for each repository, linked from its tree in the forest. |
| `ring.svg`    | The cross-section alone on paper, with a title block. It prints.  |
| `report.json` | The aggregated numbers behind the main page.                      |

The page has these parts:

1. The cross-section, with a core sample taken along its widest direction.
2. The shape of a day: commits by hour, by weekday and hour, and the direction each month leaned.
3. The shape of the year: a calendar, the months, the longest streak, the busiest day, and a table that names the busiest repositories and the new trees of each month.
4. The forest: one small tree for each repository. The number of rings is its age in weeks and the area follows its commit count. A moon marks a tree whose busiest three hours fall between 18:00 and 05:00. Select a tree to open the page of that repository. Below the forest are its records: the largest, the steadiest, the fastest growing, the oldest and the youngest tree.
5. The work: commit types, scopes, languages.
6. Claude Code sessions, when transcripts are found: requests, tool calls, working time, and the most sessions that worked at the same moment.
7. A letter, when you give one.

## What is counted

- Every non-merge commit on every ref except the stash and notes.
- The hour is the author date in the time zone the author recorded. Nothing is converted.
- A commit is counted once when its hash repeats, or when the repository, author, author date and subject all repeat. The second rule removes the copies that a rebase or a cherry-pick leaves on another branch.
- Only the authors you name are counted. The page lists how many commits by other authors were left out.
- Line counts leave out lock files, generated sources, build output and binary files. The patterns are in `src/classify.ts`.
- A week is seven days counted from January 1. It is not an ISO week.
- On the page of a repository that was planted during the year, the rings start at the week of its first commit.
- A linked worktree or a submodule holds a `.git` file and repeats history, so it is skipped.
- Two repositories with the same directory name are shown with their parent directory in front.

## Claude Code sessions

When `~/.claude/projects` exists, the tool reads the session transcripts in it and adds a section about them.

- A line of a session counts only when it ran inside a repository that is being read, or inside a `--root` directory.
- The working directory is checked on every line, because a session can move to another directory. Lines from any other directory are not counted.
- The home directory holds everything else on the machine. As a `--repo` it matches only a session started exactly there, and as a `--root` it matches nothing.
- Only counts are kept: sessions, typed requests, tool calls by name, skills, subagents, models, output tokens and working time. No message text is stored or printed.
- Working time is the time between lines that are no more than five minutes apart.
- History that a resumed session copies from an older transcript is counted once.
- The numbers cover only the transcripts that are still on this machine. The page states the span.

## The letter

`--letter` prints a plain-text file as the last section.
A short final paragraph is set as the signature.
The letter may quote numbers from the report, so that it stays true when the page is generated again:

| Placeholder              | Value                                           |
| ------------------------ | ----------------------------------------------- |
| `{{commits}}`            | Commits counted                                 |
| `{{repos}}`              | Repositories with a commit                      |
| `{{bornRepos}}`          | Repositories whose first commit is in this year |
| `{{activeDays}}`         | Days with a commit                              |
| `{{streakDays}}`         | Length of the longest streak                    |
| `{{topType}}`            | Most used commit type                           |
| `{{topTypeCount}}`       | Commits of that type                            |
| `{{largestRepo}}`        | Repository with the most commits                |
| `{{largestRepoCommits}}` | Commits in that repository                      |
| `{{sessions}}`           | Claude Code sessions                            |
| `{{prompts}}`            | Typed requests                                  |
| `{{hours:21-24}}`        | Commits made from 21:00 up to 24:00             |

## Publishing

A normal run prints repository names and some commit subjects, so it is for your own eyes.
`--redact` writes a second set of pages that you can publish.

```bash
node src/cli.ts --root ~/code --redact
open out/2026-public/index.html
```

| Part of the report                                      | In a redacted run                                     |
| ------------------------------------------------------- | ----------------------------------------------------- |
| Repository and project names                            | Replaced with `tree-01`, `tree-02`, in planting order |
| Commit subjects and scopes                              | Removed                                               |
| Names of other authors, author emails                   | Removed                                               |
| Names of skills and subagents                           | Removed                                               |
| Commit types outside the standard set                   | Counted under `other`                                 |
| Tools that come from a connected server                 | Counted under `MCP`                                   |
| Counts, dates, hours, standard types, languages, models | Kept                                                  |

A redacted run stops when its output directory already holds a file that it does not write.
Such a file may be a page from a run that was not redacted, and it would be published with the rest.

A redacted run prints a name only when you pass `--name`. It does not fall back to your git identity.
The text of `--letter` is yours to choose, and it is printed as you wrote it.
Dates and counts are kept, so a person who knows a public repository well can still match a tree to it.
`ring.svg` holds no repository name in either kind of run.

## Privacy

- `out/` is in `.gitignore`. A report holds repository names and commit subjects, so do not commit one by accident.
- The page loads no font, script or image from the network. It uses the fonts already on the machine.
- Git runs with the settings that let a repository's own config start a program turned off, with no network transport, and with optional locks off. A scanned repository is only read.
- A partial clone is told not to fetch what it lacks. Git before 2.45 ignores that setting, so use a newer git when you scan a repository that you did not create.

## Development

```bash
bun install
node --test "test/**/*.test.ts"
node_modules/.bin/tsc --noEmit
```

| Path              | Role                                                              |
| ----------------- | ----------------------------------------------------------------- |
| `src/git.ts`      | Finds repositories and reads `git log`                            |
| `src/classify.ts` | Commit subjects, generated files, languages                       |
| `src/analyze.ts`  | Turns commits into the report                                     |
| `src/sessions.ts` | Reads Claude Code transcripts                                     |
| `src/demo.ts`     | Invents a year of history for `--demo`                            |
| `src/rings.ts`    | Geometry of the cross-section                                     |
| `src/render/`     | SVG, HTML, strings, styles, page file names and the client script |
| `src/site.ts`     | Builds every output file of one run, without writing it           |
| `src/redact.ts`   | Makes the copy of a report that is safe to publish                |
| `src/cli.ts`      | Arguments and orchestration                                       |

### How a ring gets its shape

1. The hourly counts of one week are smoothed around the clock with a Gaussian of 1.25 hours.
2. The smoothed count is raised to the power 0.6, so that one loud week does not flatten the others.
3. Every ring also gets the same base thickness all the way around. The base is chosen so that the narrowest radius is half the widest.
4. The rings are stacked from the pith outward and scaled to fit.

## License

MIT
