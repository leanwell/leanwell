import { LANG_COLORS } from './themes.mjs';

const GRAPHQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    bio
    followers {
      totalCount
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      nodes {
        name
        description
        url
        stargazerCount
        forkCount
        isPrivate
        primaryLanguage {
          name
          color
        }
        languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    pinnedItems(first: 4, types: REPOSITORY) {
      nodes {
        ... on Repository {
          name
          description
          url
          stargazerCount
          forkCount
          primaryLanguage {
            name
            color
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            weekday
          }
        }
      }
    }
  }
}
`;

function computeStreaks(weeks) {
  const days = weeks.flatMap((w) => w.contributionDays).sort((a, b) => a.date.localeCompare(b.date));
  if (days.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      currentRange: 'No activity',
      longestRange: 'No activity',
    };
  }

  let longest = 0;
  let longestStart = '';
  let longestEnd = '';
  let run = 0;
  let runStart = '';

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (run === 0) runStart = day.date;
      run += 1;
      if (run >= longest) {
        longest = run;
        longestStart = runStart;
        longestEnd = day.date;
      }
    } else {
      run = 0;
    }
  }

  // Current streak: if today has 0 commits yet, allow yesterday to keep streak alive.
  let idx = days.length - 1;
  if (days[idx].contributionCount === 0 && idx > 0 && days[idx - 1].contributionCount > 0) {
    idx -= 1;
  }

  let current = 0;
  let currentEnd = '';
  let currentStart = '';
  while (idx >= 0 && days[idx].contributionCount > 0) {
    if (current === 0) currentEnd = days[idx].date;
    currentStart = days[idx].date;
    current += 1;
    idx -= 1;
  }

  const fmtDate = (iso) => {
    if (!iso) return '';
    const d = new Date(`${iso}T00:00:00Z`);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  };

  return {
    currentStreak: current,
    longestStreak: longest,
    currentRange: current > 0 ? `${fmtDate(currentStart)} – ${fmtDate(currentEnd)}` : 'Start today',
    longestRange: longest > 0 ? `${fmtDate(longestStart)} – ${fmtDate(longestEnd)}` : '—',
  };
}

function buildEmptyWeeks(referenceDate = new Date()) {
  const end = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate()));
  // Rewind to the Sunday 51 weeks before the current week's Sunday
  const endWeekday = end.getUTCDay();
  const currentSunday = new Date(end);
  currentSunday.setUTCDate(end.getUTCDate() - endWeekday);
  const startSunday = new Date(currentSunday);
  startSunday.setUTCDate(currentSunday.getUTCDate() - 51 * 7);

  const weeks = [];
  const cursor = new Date(startSunday);
  for (let w = 0; w < 52; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      if (cursor <= end) {
        contributionDays.push({
          date: cursor.toISOString().slice(0, 10),
          contributionCount: 0,
          weekday: d,
        });
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({ contributionDays });
  }
  return weeks;
}

function pickFeaturedProjects(pinnedNodes, ownedRepos, config) {
  const byName = new Map(ownedRepos.map((r) => [r.name.toLowerCase(), r]));
  const selected = [];
  const seen = new Set();

  for (const repo of pinnedNodes) {
    if (!repo || !repo.name) continue;
    const key = repo.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(normalizeRepo(repo));
    if (selected.length === 4) return selected;
  }

  for (const name of config.fallbackFeaturedRepos) {
    const match = byName.get(name.toLowerCase());
    if (match && !seen.has(match.name.toLowerCase())) {
      seen.add(match.name.toLowerCase());
      selected.push(normalizeRepo(match));
      if (selected.length === 4) return selected;
    }
  }

  const remaining = [...ownedRepos].sort((a, b) => (b.stargazerCount ?? 0) - (a.stargazerCount ?? 0));
  for (const repo of remaining) {
    const key = repo.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      selected.push(normalizeRepo(repo));
      if (selected.length === 4) return selected;
    }
  }

  return selected;
}

function normalizeRepo(repo) {
  const langName = repo.primaryLanguage?.name || repo.language || 'Code';
  const langColor = repo.primaryLanguage?.color || LANG_COLORS[langName] || '#2dd4bf';
  return {
    name: repo.name,
    description: repo.description || 'Experimental hardware & software project.',
    url: repo.url || repo.html_url || `https://github.com/leanwell/${repo.name}`,
    stars: repo.stargazerCount ?? repo.stargazers_count ?? 0,
    forks: repo.forkCount ?? repo.forks_count ?? 0,
    language: langName,
    languageColor: langColor,
  };
}

function aggregateLanguages(langMaps) {
  const totals = new Map();
  let sum = 0;

  for (const { name, color, bytes } of langMaps) {
    if (!name || !bytes) continue;
    sum += bytes;
    const prev = totals.get(name) || { name, color: color || LANG_COLORS[name] || '#2dd4bf', bytes: 0 };
    prev.bytes += bytes;
    totals.set(name, prev);
  }

  if (sum === 0) return [];

  return [...totals.values()]
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8)
    .map((entry) => ({
      ...entry,
      percent: Number(((entry.bytes / sum) * 100).toFixed(1)),
    }));
}

async function fetchGraphQL(username, token, config) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'leanwell-profile-generator',
    },
    body: JSON.stringify({ query: GRAPHQL_QUERY, variables: { login: username } }),
  });

  if (!res.ok) {
    throw new Error(`GraphQL HTTP ${res.status}: ${await res.text()}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data.user;
  const repos = user.repositories.nodes || [];
  const totalStars = repos.reduce((acc, r) => acc + (r.stargazerCount || 0), 0);

  const langEntries = [];
  for (const r of repos) {
    for (const edge of r.languages?.edges || []) {
      langEntries.push({
        name: edge.node.name,
        color: edge.node.color,
        bytes: edge.size,
      });
    }
  }

  const contrib = user.contributionsCollection;
  const weeks = contrib.contributionCalendar.weeks || [];
  const streaks = computeStreaks(weeks);
  const totalCommits = contrib.totalCommitContributions + contrib.restrictedContributionsCount;

  return {
    source: 'graphql-live',
    username: user.login,
    name: user.name || config.displayName,
    followers: user.followers.totalCount,
    publicRepos: user.repositories.totalCount,
    totalStars,
    totalCommits,
    totalPRs: contrib.totalPullRequestContributions,
    totalIssues: contrib.totalIssueContributions,
    totalContributions: contrib.contributionCalendar.totalContributions,
    weeks,
    streaks,
    topLanguages: aggregateLanguages(langEntries),
    featuredProjects: pickFeaturedProjects(user.pinnedItems?.nodes || [], repos, config),
    generatedAt: new Date().toISOString().slice(0, 10),
  };
}

async function fetchRestFallback(username, config) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'leanwell-profile-generator',
  };

  const getJson = async (url) => {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`REST ${res.status} for ${url}`);
    return res.json();
  };

  const user = await getJson(`https://api.github.com/users/${username}`);
  const reposRaw = await getJson(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`);
  const ownedRepos = reposRaw.filter((r) => !r.fork);
  const totalStars = ownedRepos.reduce((acc, r) => acc + (r.stargazers_count || 0), 0);

  // Fetch language bytes for up to 15 most recently updated non-fork repos
  const langEntries = [];
  const sampleRepos = ownedRepos.slice(0, 15);
  const langResults = await Promise.allSettled(
    sampleRepos.map((r) => getJson(`https://api.github.com/repos/${username}/${r.name}/languages`))
  );
  for (const result of langResults) {
    if (result.status !== 'fulfilled') continue;
    for (const [name, bytes] of Object.entries(result.value)) {
      langEntries.push({ name, color: LANG_COLORS[name], bytes });
    }
  }

  // Populate calendar from recent public events for realistic local preview
  const weeks = buildEmptyWeeks(new Date());
  const dayMap = new Map();
  for (const week of weeks) {
    for (const day of week.contributionDays) {
      dayMap.set(day.date, day);
    }
  }

  let eventCommits = 0;
  let eventPRs = 0;
  try {
    const events = await getJson(`https://api.github.com/users/${username}/events/public?per_page=100`);
    for (const ev of events) {
      const date = ev.created_at?.slice(0, 10);
      const cell = dayMap.get(date);
      let weight = 1;
      if (ev.type === 'PushEvent') {
        weight = Math.max(1, ev.payload?.size || 1);
        eventCommits += weight;
      } else if (ev.type === 'PullRequestEvent') {
        eventPRs += 1;
      }
      if (cell) cell.contributionCount += weight;
    }
  } catch {
    // Ignore public events fetch errors in preview mode
  }

  const totalContributions = [...dayMap.values()].reduce((acc, d) => acc + d.contributionCount, 0);
  const streaks = computeStreaks(weeks);

  return {
    source: 'rest-preview',
    username: user.login,
    name: user.name || config.displayName,
    followers: user.followers || 0,
    publicRepos: user.public_repos || ownedRepos.length,
    totalStars,
    totalCommits: eventCommits,
    totalPRs: eventPRs,
    totalIssues: 0,
    totalContributions,
    weeks,
    streaks,
    topLanguages: aggregateLanguages(langEntries),
    featuredProjects: pickFeaturedProjects([], ownedRepos, config),
    generatedAt: new Date().toISOString().slice(0, 10),
  };
}

function buildStaticSnapshot(config) {
  const weeks = buildEmptyWeeks(new Date());
  return {
    source: 'rest-preview',
    username: config.username,
    name: config.displayName,
    followers: 5,
    publicRepos: 25,
    totalStars: 19,
    totalCommits: 0,
    totalPRs: 0,
    totalIssues: 0,
    totalContributions: 0,
    weeks,
    streaks: computeStreaks(weeks),
    topLanguages: [
      { name: 'Rust', color: LANG_COLORS.Rust, percent: 58.4 },
      { name: 'C', color: LANG_COLORS.C, percent: 31.4 },
      { name: 'Java', color: LANG_COLORS.Java, percent: 8.4 },
      { name: 'TypeScript', color: LANG_COLORS.TypeScript, percent: 0.4 },
      { name: 'C++', color: LANG_COLORS['C++'], percent: 0.4 },
      { name: 'PowerShell', color: '#2dd4bf', percent: 0.4 },
      { name: 'CSS', color: LANG_COLORS.CSS, percent: 0.3 },
      { name: 'Inno Setup', color: '#2dd4bf', percent: 0.2 },
    ],
    featuredProjects: [
      {
        name: 'echo-windows',
        description: 'A Windows Music Player built with Rust + GPUI',
        url: 'https://github.com/leanwell/echo-windows',
        stars: 0,
        forks: 0,
        language: 'Rust',
        languageColor: LANG_COLORS.Rust,
      },
      {
        name: 'sparkihub',
        description: 'Custom NAS, Bambu A1 Service, Print Service using rPi',
        url: 'https://github.com/leanwell/sparkihub',
        stars: 0,
        forks: 0,
        language: 'Code',
        languageColor: '#2dd4bf',
      },
      {
        name: 'esp32lyrics',
        description: 'ESP32 lyrics display hardware & firmware project',
        url: 'https://github.com/leanwell/esp32lyrics',
        stars: 4,
        forks: 0,
        language: 'C++',
        languageColor: LANG_COLORS['C++'],
      },
      {
        name: 'rmRFbg',
        description: 'Remove background from images',
        url: 'https://github.com/leanwell/rmRFbg',
        stars: 1,
        forks: 0,
        language: 'TypeScript',
        languageColor: LANG_COLORS.TypeScript,
      },
    ],
    generatedAt: new Date().toISOString().slice(0, 10),
  };
}

export async function fetchGitHubData(config) {
  const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN || '';
  if (token) {
    try {
      return await fetchGraphQL(config.username, token, config);
    } catch (err) {
      console.warn(`GraphQL fetch failed, falling back to public REST API: ${err.message}`);
    }
  }
  try {
    return await fetchRestFallback(config.username, config);
  } catch (err) {
    console.warn(`REST fallback failed (${err.message}); using local snapshot.`);
    return buildStaticSnapshot(config);
  }
}
