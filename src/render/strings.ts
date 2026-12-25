/** Every word the page prints, in Korean and in English. */

export type Language = "ko" | "en";

function parts(iso: string): { year: number; month: number; day: number } {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)), day: Number(iso.slice(8, 10)) };
}

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Whole percent, except near the ends, where rounding would print 0% or 100% for a value that is neither. */
function percent(share: number): string {
  const value = share * 100;
  const fine = (value > 0 && value < 1) || (value > 99 && value < 100);
  return `${fine ? value.toFixed(1) : Math.round(value)}%`;
}

function oneDecimal(value: number): string {
  return value.toFixed(1).replace(/\.0$/, "");
}

/** Korean counts in 만 and 억. Intl prints 21,092,000 as 2109.2만, which nobody writes. */
function compactKorean(value: number): string {
  const n = Math.round(value);
  if (n >= 100_000_000) return `${oneDecimal(n / 100_000_000)}억`;
  if (n >= 10_000) {
    const units = n / 10_000;
    return `${units >= 100 ? Math.round(units).toLocaleString("ko-KR") : oneDecimal(units)}만`;
  }
  return n.toLocaleString("ko-KR");
}

const ko = {
  language: "ko" as Language,
  number: (value: number): string => Math.round(value).toLocaleString("ko-KR"),
  compact: compactKorean,
  percent,
  date: (iso: string): string => `${parts(iso).month}월 ${parts(iso).day}일`,
  fullDate: (iso: string): string => `${parts(iso).year}년 ${parts(iso).month}월 ${parts(iso).day}일`,
  month: (month: number): string => `${month}월`,
  hour: (hour: number): string => `${hour}시`,
  hourRange: (start: number, width: number): string => `${start}시~${(start + width) % 24 || 24}시`,
  weekdays: ["월", "화", "수", "목", "금", "토", "일"],
  commits: (count: number): string => `커밋 ${Math.round(count).toLocaleString("ko-KR")}개`,
  less: "적음",
  more: "많음",
  midnight: "자정",
  noon: "정오",

  title: (year: number): string => `${year}년의 나이테`,
  pageTitle: (year: number, name: string): string => (name ? `${year}년의 나이테 · ${name}` : `${year}년의 나이테`),
  lead: (count: string): string => `올해 남긴 커밋 ${count}개를 나무 한 그루의 단면으로 그렸습니다.`,
  howToRead: "읽는 법",
  legend: (center: string, bark: string): string[] => [
    "한 바퀴는 하루입니다. 맨 위가 자정이고, 시계 방향으로 시간이 흐릅니다.",
    `나이테 한 겹은 한 주입니다. 한가운데가 ${center}이고, 껍질 바로 안쪽이 ${bark}입니다.`,
    "커밋이 많았던 시각 쪽으로 나이테가 두꺼워집니다.",
  ],
  centerJanuary: "1월",
  centerPlanted: "심은 주",
  barkThisWeek: "이번 주",
  barkYearEnd: "12월의 마지막 주",
  finding: (range: string, share: string): string =>
    `이 나무는 ${range} 쪽으로 가장 넓게 자랐습니다. 올해 커밋의 ${share}가 이 세 시간 안에 쌓였습니다.`,
  busiestKey: (range: string, share: string): string => `가장 바빴던 세 시간 ${range} · 커밋의 ${share}`,
  regrow: "다시 자라는 모습 보기",
  poster: "단면만 SVG로 열기",
  ringLabel: (year: number): string => `${year}년 커밋의 시각과 주를 나타낸 나무 단면`,
  weekRange: (start: string, end: string): string => `${ko.date(start)} ~ ${ko.date(end)}`,
  coreTitle: "코어 샘플",
  coreNote: (hour: string, center: string): string =>
    `단면의 점선을 따라 뽑아낸 조각입니다. 왼쪽 끝이 ${center}이고 오른쪽 끝이 껍질입니다. 칸이 넓을수록 그 주에 ${hour} 무렵의 커밋이 많았습니다.`,

  tiles: {
    commits: "커밋",
    activeDays: "커밋한 날",
    activeDaysNote: (elapsed: string): string => `${elapsed}일 가운데`,
    repos: "저장소",
    reposNote: (born: string): string => `올해 심은 저장소 ${born}곳`,
    streak: "가장 긴 연속 기록",
    streakUnit: "일",
    lines: "추가된 줄",
    linesNote: (removed: string): string => `지운 줄 ${removed}`,
    files: "고친 파일",
    filesNote: "커밋마다 센 수의 합",
  },

  day: {
    title: "하루의 모양",
    lead: (busy: string, quiet: string | null, small: string, weekend: string): string =>
      `가장 바빴던 세 시간은 ${busy}${quiet ? `이고, 가장 조용했던 세 시간은 ${quiet}` : ""}입니다. 자정부터 새벽 6시 사이에 만든 커밋은 ${small}개이고, 주말에 만든 커밋은 전체의 ${weekend}입니다.`,
    hours: "시각별 커밋 수",
    weekdays: "요일과 시각",
    months: "달마다 기운 방향",
    monthsNote:
      "달마다 커밋의 시각 분포를 단면과 같은 방식으로 그렸습니다. 모양이 뻗은 쪽이 그 달에 가장 바빴던 시각이고, 아래에 적힌 시각은 가장 바빴던 세 시간입니다.",
    hourTip: (hour: number, count: string): string => `${hour}시~${hour + 1}시\n커밋 ${count}개`,
    cellTip: (weekday: string, hour: number, count: string): string =>
      `${weekday}요일 ${hour}시~${hour + 1}시\n커밋 ${count}개`,
  },

  year: {
    title: "한 해의 모양",
    lead: (elapsed: string, active: string): string =>
      `올해 지나온 ${elapsed}일 가운데 ${active}일에 커밋이 있었습니다.`,
    streak: (start: string, end: string, days: string): string =>
      `가장 긴 연속 기록은 ${start}부터 ${end}까지 ${days}일입니다.`,
    streakOpen: "이 기록은 오늘도 이어지고 있습니다.",
    calendar: "날마다의 커밋",
    months: "달마다의 커밋",
    chronicle: "달마다의 기록",
    chronicleColumns: ["달", "커밋", "가장 바빴던 저장소", "그 달에 심은 나무"],
    dayTip: (date: string, weekday: string, count: string): string => `${date} ${weekday}요일\n커밋 ${count}개`,
    monthTip: (month: string, count: string, added: string, removed: string): string =>
      `${month}\n커밋 ${count}개\n추가 ${added}줄, 삭제 ${removed}줄`,
    busiest: "가장 바빴던 날",
    busiestLead: (date: string, count: string): string => `${date}에 커밋 ${count}개를 남겼습니다.`,
    first: "올해의 첫 커밋",
    firstLead: (date: string, time: string, repo: string): string => `${date} ${time}, ${repo}`,
    latest: "가장 최근 커밋",
  },

  forest: {
    title: "숲",
    lead: (repos: string, born: string): string =>
      `저장소 하나가 나무 한 그루입니다. 나이테의 수는 그 저장소가 올해 살아온 주의 수이고, 단면의 넓이는 커밋 수에 비례합니다. ${repos}그루 가운데 ${born}그루는 올해 심은 나무입니다.`,
    order: "심은 순서대로 놓았습니다. 가운데가 짙은 나무는 올해 이전부터 자라던 나무입니다.",
    night: (count: string): string =>
      `가장 바빴던 세 시간이 저녁 6시부터 새벽 5시 사이에 있는 나무에는 달 표시를 붙였고, 모두 ${count}그루입니다.`,
    open: "나무를 누르면 그 저장소의 단면이 크게 열립니다.",
    records: "숲의 기록",
    largest: "가장 큰 나무",
    largestNote: (commits: string): string => `커밋 ${commits}개`,
    steadiest: "가장 꾸준한 나무",
    steadiestNote: (days: string): string => `커밋한 날 ${days}일`,
    fastest: "가장 빨리 자란 나무",
    fastestNote: (perWeek: string): string => `한 주에 커밋 ${perWeek}개`,
    oldest: "가장 오래된 나무",
    youngest: "가장 어린 나무",
    plantedOn: (date: string): string => `${date}에 심음`,
    planted: (date: string): string => `${date} 심음`,
    since: (year: number): string => `${year}년부터`,
    tip: (
      name: string,
      commits: string,
      added: string,
      removed: string,
      days: string,
      peak: string,
      language: string | null,
    ): string =>
      [
        name,
        `커밋 ${commits}개, 커밋한 날 ${days}일`,
        `추가 ${added}줄, 삭제 ${removed}줄`,
        `가장 바쁜 시각 ${peak}`,
        language ? `주로 쓴 언어 ${language}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    table: "저장소 표로 보기",
    columns: ["저장소", "커밋", "추가", "삭제", "커밋한 날", "첫 커밋", "가장 바쁜 시각", "언어"],
  },

  work: {
    title: "무엇을 했나",
    lead: (share: string, type: string, count: string): string =>
      `커밋의 ${share}가 Conventional Commits 형식을 따랐습니다. 가장 많이 쓴 유형은 ${type}이고 ${count}개입니다.`,
    types: "커밋 유형",
    scopes: "자주 쓴 범위",
    languages: "언어별 추가된 줄",
    languagesNote: "잠금 파일, 생성된 코드, 바이너리 파일은 제외했습니다.",
    emojis: "제목에 쓴 이모지",
    lineTip: (name: string, added: string, removed: string): string => `${name}\n추가 ${added}줄\n삭제 ${removed}줄`,
    countTip: (name: string, count: string): string => `${name}\n커밋 ${count}개`,
  },

  claude: {
    title: "Claude와 함께",
    lead: (from: string, to: string): string =>
      `이 기기에 세션 기록이 남아 있는 ${from}부터 ${to}까지의 숫자입니다. 그보다 앞선 기록과 다른 기기에 남은 기록은 들어 있지 않습니다.`,
    sessions: "세션",
    sessionsNote: (days: string): string => `요청이 있었던 날 ${days}일`,
    prompts: "직접 입력한 요청",
    promptsNote: (commands: string): string => `슬래시 명령 ${commands}번은 따로 셈`,
    tools: "도구 호출",
    toolsNote: (messages: string): string => `응답 ${messages}개 안에서`,
    subagents: "하위 에이전트",
    subagentsNote: "세션이 직접 띄운 수",
    hours: "에이전트가 일한 시간",
    hoursUnit: "시간",
    hoursNote: "5분 넘게 멈춘 구간은 제외",
    tokens: "생성한 토큰",
    tokensNote: "출력 토큰 기준",
    rhythm: "요청한 시각과 커밋한 시각",
    rhythmNote: "두 분포를 각각 하루 전체에 대한 비율로 그려서 같은 눈금으로 비교했습니다.",
    seriesCommits: "커밋",
    seriesPrompts: "요청",
    shareTip: (series: string, hour: number, share: string, count: string): string =>
      `${series} ${hour}시~${hour + 1}시\n하루의 ${share}\n${count}건`,
    toolList: "가장 많이 쓴 도구",
    projectList: "요청이 많았던 저장소",
    skillList: "자주 부른 스킬",
    agentList: "하위 에이전트 종류",
    modelList: "응답한 모델",
    callTip: (name: string, count: string): string => `${name}\n${count}번`,
    projectTip: (name: string, prompts: string, sessions: string): string =>
      `${name}\n요청 ${prompts}건\n세션 ${sessions}개`,
    busiest: (date: string, prompts: string, sessions: string): string =>
      `요청이 가장 많았던 날은 ${date}이고, 세션 ${sessions}개에 요청 ${prompts}건을 입력했습니다.`,
    longest: (project: string, date: string, hours: string): string =>
      `가장 오래 일한 세션은 ${date}에 ${project}에서 시작했고, 에이전트가 ${hours}시간 동안 일했습니다.`,
    peak: (date: string, time: string, count: string): string =>
      `가장 많은 세션이 동시에 움직이던 때는 ${date} ${time}이고, 그때 세션 ${count}개가 함께 일하고 있었습니다.`,
  },

  tree: {
    pageTitle: (name: string, year: number): string => `${name} · ${year}년의 나이테`,
    lead: (count: string): string => `이 저장소에 올해 남긴 커밋 ${count}개를 나무 한 그루의 단면으로 그렸습니다.`,
    finding: (range: string, share: string): string =>
      `이 나무는 ${range} 쪽으로 가장 넓게 자랐습니다. 이 저장소에 올해 남긴 커밋의 ${share}가 이 세 시간 안에 쌓였습니다.`,
    leadPlanted: (elapsed: string, active: string): string =>
      `심은 날부터 지나온 ${elapsed}일 가운데 ${active}일에 커밋이 있었습니다.`,
    back: "숲으로 돌아가기",
    previous: "앞서 심은 나무",
    next: "다음에 심은 나무",
    planted: "심은 날",
    plantedNote: (weeks: string): string => `올해 ${weeks}주째 자라는 중`,
    older: "처음 심은 해",
    olderNote: "올해 이전부터 자란 나무",
  },

  letter: { title: "편지" },

  colophon: {
    title: "만든 방법",
    made: (date: string): string => `${date}에 naite가 만들었습니다.`,
    notes: (repos: string, dropped: string, others: string): string[] => [
      `저장소 ${repos}곳의 모든 브랜치에서 병합 커밋을 제외한 커밋을 읽었습니다.`,
      "시각은 작성자 날짜를 작성자가 기록한 시간대 그대로 사용했습니다.",
      `해시가 같거나, 작성자와 작성 시각과 제목이 모두 같은 커밋 ${dropped}개는 한 번만 셌습니다.`,
      `다른 작성자의 커밋 ${others}개는 집계에 넣지 않았습니다.`,
      "줄 수에서는 잠금 파일, 생성된 코드, 바이너리 파일을 제외했습니다.",
    ],
    others: "다른 작성자",
  },
};

export type Strings = typeof ko;

const en: Strings = {
  language: "en",
  number: (value) => Math.round(value).toLocaleString("en-US"),
  compact: (value) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value),
  percent,
  date: (iso) => `${EN_MONTHS[parts(iso).month - 1]} ${parts(iso).day}`,
  fullDate: (iso) => `${EN_MONTHS[parts(iso).month - 1]} ${parts(iso).day}, ${parts(iso).year}`,
  month: (month) => EN_MONTHS[month - 1] as string,
  hour: (hour) => `${String(hour).padStart(2, "0")}:00`,
  hourRange: (start, width) =>
    `${String(start).padStart(2, "0")}:00–${String((start + width) % 24 || 24).padStart(2, "0")}:00`,
  weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  commits: (count) => `${Math.round(count).toLocaleString("en-US")} commits`,
  less: "fewer",
  more: "more",
  midnight: "midnight",
  noon: "noon",

  title: (year) => `The rings of ${year}`,
  pageTitle: (year, name) => (name ? `The rings of ${year} · ${name}` : `The rings of ${year}`),
  lead: (count) => `${count} commits from this year, drawn as the cross-section of one tree.`,
  howToRead: "How to read it",
  legend: (center, bark) => [
    "One turn is one day. Midnight is at the top and time runs clockwise.",
    `One ring is one week. ${center} is at the center and ${bark} is just under the bark.`,
    "A ring grows thicker toward the hours that held more commits.",
  ],
  centerJanuary: "January",
  centerPlanted: "The planting week",
  barkThisWeek: "this week",
  barkYearEnd: "the last week of December",
  finding: (range, share) =>
    `This tree grew widest toward ${range}. ${share} of the year's commits landed in those three hours.`,
  busiestKey: (range, share) => `Busiest three hours ${range} · ${share} of commits`,
  regrow: "Watch it grow again",
  poster: "Open the section as SVG",
  ringLabel: (year) => `Tree cross-section of commits in ${year} by hour and week`,
  weekRange: (start, end) => `${en.date(start)} – ${en.date(end)}`,
  coreTitle: "Core sample",
  coreNote: (hour, center) =>
    `A strip taken along the dotted line of the section. ${center} is on the left and the bark is on the right. A wider cell means more commits around ${hour} in that week.`,

  tiles: {
    commits: "Commits",
    activeDays: "Days with a commit",
    activeDaysNote: (elapsed) => `out of ${elapsed} days`,
    repos: "Repositories",
    reposNote: (born) => `${born} planted this year`,
    streak: "Longest streak",
    streakUnit: " days",
    lines: "Lines added",
    linesNote: (removed) => `${removed} removed`,
    files: "Files changed",
    filesNote: "summed over commits",
  },

  day: {
    title: "The shape of a day",
    lead: (busy, quiet, small, weekend) =>
      `The busiest three hours are ${busy}${quiet ? `, and the quietest are ${quiet}` : ""}. ${small} commits were made between midnight and six in the morning, and ${weekend} of all commits were made on a weekend.`,
    hours: "Commits by hour",
    weekdays: "Weekday and hour",
    months: "Which way each month leaned",
    monthsNote:
      "Each month's hours drawn the same way as the section. The shape reaches toward the busiest hours, and the label gives the busiest three.",
    hourTip: (hour, count) => `${en.hourRange(hour, 1)}\n${count} commits`,
    cellTip: (weekday, hour, count) => `${weekday} ${en.hourRange(hour, 1)}\n${count} commits`,
  },

  year: {
    title: "The shape of the year",
    lead: (elapsed, active) => `${active} of the ${elapsed} days so far had a commit.`,
    streak: (start, end, days) => `The longest streak ran ${days} days, from ${start} to ${end}.`,
    streakOpen: "It is still running today.",
    calendar: "Commits by day",
    months: "Commits by month",
    chronicle: "Month by month",
    chronicleColumns: ["Month", "Commits", "Busiest repositories", "Planted that month"],
    dayTip: (date, weekday, count) => `${weekday}, ${date}\n${count} commits`,
    monthTip: (month, count, added, removed) => `${month}\n${count} commits\n${added} lines added, ${removed} removed`,
    busiest: "The busiest day",
    busiestLead: (date, count) => `${count} commits on ${date}.`,
    first: "First commit of the year",
    firstLead: (date, time, repo) => `${date} ${time}, ${repo}`,
    latest: "Most recent commit",
  },

  forest: {
    title: "The forest",
    lead: (repos, born) =>
      `Each repository is one tree. The number of rings is the number of weeks it lived this year, and the area of the section follows its commit count. ${born} of the ${repos} trees were planted this year.`,
    order: "Trees stand in planting order. A dark center marks a tree that was growing before this year.",
    night: (count) => `A moon marks a tree whose busiest three hours fall between 18:00 and 05:00. There are ${count}.`,
    open: "Select a tree to open that repository's section.",
    records: "Records of the forest",
    largest: "Largest tree",
    largestNote: (commits) => `${commits} commits`,
    steadiest: "Steadiest tree",
    steadiestNote: (days) => `${days} days with a commit`,
    fastest: "Fastest growing tree",
    fastestNote: (perWeek) => `${perWeek} commits a week`,
    oldest: "Oldest tree",
    youngest: "Youngest tree",
    plantedOn: (date) => `planted ${date}`,
    planted: (date) => `planted ${date}`,
    since: (year) => `since ${year}`,
    tip: (name, commits, added, removed, days, peak, language) =>
      [
        name,
        `${commits} commits on ${days} days`,
        `${added} lines added, ${removed} removed`,
        `busiest hour ${peak}`,
        language ? `mostly ${language}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    table: "Show the repositories as a table",
    columns: ["Repository", "Commits", "Added", "Removed", "Active days", "First commit", "Busiest hour", "Language"],
  },

  work: {
    title: "What the work was",
    lead: (share, type, count) =>
      `${share} of the commits follow Conventional Commits. The most used type is ${type}, with ${count}.`,
    types: "Commit types",
    scopes: "Frequent scopes",
    languages: "Lines added by language",
    languagesNote: "Lock files, generated code and binary files are left out.",
    emojis: "Emoji in subjects",
    lineTip: (name, added, removed) => `${name}\n${added} lines added\n${removed} removed`,
    countTip: (name, count) => `${name}\n${count} commits`,
  },

  claude: {
    title: "With Claude",
    lead: (from, to) =>
      `Numbers from ${from} to ${to}, the span of session transcripts kept on this machine. Earlier transcripts and those on other machines are not included.`,
    sessions: "Sessions",
    sessionsNote: (days) => `on ${days} days with a request`,
    prompts: "Typed requests",
    promptsNote: (commands) => `${commands} slash commands counted apart`,
    tools: "Tool calls",
    toolsNote: (messages) => `inside ${messages} replies`,
    subagents: "Subagents",
    subagentsNote: "started by a session itself",
    hours: "Agent working time",
    hoursUnit: " h",
    hoursNote: "pauses over five minutes left out",
    tokens: "Tokens generated",
    tokensNote: "output tokens",
    rhythm: "When requests and commits happened",
    rhythmNote: "Each distribution is drawn as a share of its own day, so both use the same scale.",
    seriesCommits: "Commits",
    seriesPrompts: "Requests",
    shareTip: (series, hour, share, count) => `${series} ${en.hourRange(hour, 1)}\n${share} of the day\n${count}`,
    toolList: "Most used tools",
    projectList: "Repositories with the most requests",
    skillList: "Skills called most",
    agentList: "Subagent kinds",
    modelList: "Models that replied",
    callTip: (name, count) => `${name}\n${count} times`,
    projectTip: (name, prompts, sessions) => `${name}\n${prompts} requests\n${sessions} sessions`,
    busiest: (date, prompts, sessions) =>
      `The day with the most requests was ${date}: ${prompts} requests across ${sessions} sessions.`,
    longest: (project, date, hours) =>
      `The longest session started on ${date} in ${project}, and the agent worked for ${hours} hours.`,
    peak: (date, time, count) => `The most sessions working at the same moment was ${count}, on ${date} at ${time}.`,
  },

  tree: {
    pageTitle: (name, year) => `${name} · The rings of ${year}`,
    lead: (count) => `${count} commits made in this repository this year, drawn as the cross-section of one tree.`,
    finding: (range, share) =>
      `This tree grew widest toward ${range}. ${share} of this repository's commits this year landed in those three hours.`,
    leadPlanted: (elapsed, active) => `${active} of the ${elapsed} days since it was planted had a commit.`,
    back: "Back to the forest",
    previous: "Planted before",
    next: "Planted after",
    planted: "Planted",
    plantedNote: (weeks) => `growing for ${weeks} weeks this year`,
    older: "First planted",
    olderNote: "growing since before this year",
  },

  letter: { title: "A letter" },

  colophon: {
    title: "How this was made",
    made: (date) => `Made by naite on ${date}.`,
    notes: (repos, dropped, others) => [
      `Every non-merge commit on every branch of ${repos} repositories was read.`,
      "Hours come from the author date, in the time zone the author recorded.",
      `${dropped} commits that repeat a hash, or repeat the author, the author time and the subject, were counted once.`,
      `${others} commits by other authors were left out.`,
      "Line counts leave out lock files, generated code and binary files.",
    ],
    others: "Other authors",
  },
};

export function stringsFor(language: Language): Strings {
  return language === "en" ? en : ko;
}
