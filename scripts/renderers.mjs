import {
  THEMES,
  FONT_MONO,
  FONT_SANS,
  escapeXml,
  wrapText,
  formatNumber,
  renderBlueprintShell,
} from './themes.mjs';

export function renderHeroStripSvg(data, config, themeKey) {
  const t = THEMES[themeKey];
  const width = 860;
  const height = 88;
  const modeLabel = data.source === 'graphql-live' ? 'LIVE SYNC' : 'LOCAL PREVIEW';

  const body = `
    <!-- Decorative left PCB trace -->
    <g stroke="${t.accent}" stroke-width="1.2" fill="none" opacity="0.4">
      <path d="M 16 0 L 16 14 L 26 24 L 26 62 L 16 72 L 16 88" />
      <circle cx="26" cy="24" r="2" fill="${t.accent}" />
      <circle cx="26" cy="62" r="2" fill="${t.card}" />
    </g>

    <!-- Handle pill + online LED -->
    <rect x="40" y="16" width="108" height="22" rx="5" fill="${t.chip}" stroke="${t.border}" stroke-width="1" />
    <circle cx="53" cy="27" r="3.5" fill="${t.accent}" class="led-pulse" />
    <text x="63" y="31" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${t.accent}">@${escapeXml(config.username)}</text>

    <!-- Location & status tag -->
    <rect x="156" y="16" width="166" height="22" rx="5" fill="${t.chip}" stroke="${t.border}" stroke-width="1" />
    <text x="166" y="31" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" fill="${t.muted}">${escapeXml(config.location)}</text>

    <!-- Tagline -->
    <text x="40" y="64" font-family="${FONT_SANS}" font-size="14.5" font-weight="600" fill="${t.text}">${escapeXml(config.tagline)}</text>

    <!-- Right telemetry badge -->
    <rect x="676" y="16" width="164" height="54" rx="7" fill="${t.chip}" fill-opacity="0.7" stroke="${t.border}" stroke-width="1" />
    <circle cx="692" cy="33" r="3.5" fill="${t.accent2}" class="led-pulse" />
    <text x="703" y="37" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="0.8" fill="${t.text}">SYS: ONLINE</text>
    <text x="690" y="57" font-family="${FONT_MONO}" font-size="10" fill="${t.muted}">REV 2.0 · ${escapeXml(modeLabel)}</text>
  `;

  return renderBlueprintShell({
    idPrefix: 'hero-strip',
    width,
    height,
    theme: t,
    title: `${config.displayName} Status`,
    showHeader: false,
    pcbTrace: false,
    body,
  });
}

export function renderStatsSvg(data, themeKey) {
  const t = THEMES[themeKey];
  const width = 860;
  const height = 192;

  const tiles = [
    { label: 'TOTAL STARS', value: formatNumber(data.totalStars), accent: t.accent2 },
    { label: 'COMMITS (1Y)', value: formatNumber(data.totalCommits), accent: t.accent },
    { label: 'PULL REQUESTS', value: formatNumber(data.totalPRs), accent: t.accent3 },
    { label: 'PUBLIC REPOS', value: formatNumber(data.publicRepos), accent: t.accent },
    { label: 'FOLLOWERS', value: formatNumber(data.followers), accent: t.accent3 },
    { label: 'ISSUES', value: formatNumber(data.totalIssues), accent: t.muted },
  ];

  const tilesMarkup = tiles.map((tile, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 20 + col * 164;
    const y = 48 + row * 64;
    return `
      <rect x="${x}" y="${y}" width="154" height="54" rx="7" fill="${t.chip}" fill-opacity="0.72" stroke="${t.border}" stroke-width="1" />
      <rect x="${x}" y="${y + 12}" width="3" height="30" rx="1.5" fill="${tile.accent}" />
      <text x="${x + 14}" y="${y + 21}" font-family="${FONT_MONO}" font-size="9.5" font-weight="700" letter-spacing="0.7" fill="${t.muted}">${escapeXml(tile.label)}</text>
      <text x="${x + 14}" y="${y + 43}" font-family="${FONT_MONO}" font-size="19" font-weight="700" fill="${t.text}">${escapeXml(tile.value)}</text>
    `;
  }).join('');

  // Streak panel on right (x: 526..840)
  const ringCx = 602;
  const ringCy = 112;
  const r = 38;
  const circ = 2 * Math.PI * r;
  const progress = Math.min(1, (data.streaks.currentStreak || 0) / Math.max(14, data.streaks.longestStreak || 14));
  const dash = (circ * Math.max(0.08, progress)).toFixed(1);

  const body = `
    ${tilesMarkup}
    <line x1="518" y1="48" x2="518" y2="172" stroke="${t.border}" stroke-width="1" stroke-dasharray="3 3" />

    <!-- Streak Circular Gauge -->
    <circle cx="${ringCx}" cy="${ringCy}" r="${r}" fill="none" stroke="${t.chip}" stroke-width="7" />
    <circle cx="${ringCx}" cy="${ringCy}" r="${r}" fill="none" stroke="${t.accent2}" stroke-width="7"
      stroke-dasharray="${dash} ${circ.toFixed(1)}" stroke-linecap="round"
      transform="rotate(-90 ${ringCx} ${ringCy})" />
    <text x="${ringCx}" y="${ringCy + 5}" text-anchor="middle" font-family="${FONT_MONO}" font-size="22" font-weight="700" fill="${t.text}">${escapeXml(String(data.streaks.currentStreak))}</text>
    <text x="${ringCx}" y="${ringCy + 20}" text-anchor="middle" font-family="${FONT_MONO}" font-size="8.5" font-weight="700" letter-spacing="0.8" fill="${t.accent2}">DAYS</text>

    <!-- Streak Details -->
    <text x="664" y="68" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="0.8" fill="${t.accent2}">CURRENT STREAK</text>
    <text x="664" y="85" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="${t.text}">${escapeXml(data.streaks.currentRange)}</text>

    <line x1="664" y1="100" x2="834" y2="100" stroke="${t.border}" stroke-width="1" />

    <text x="664" y="120" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="0.8" fill="${t.accent}">LONGEST STREAK</text>
    <text x="664" y="138" font-family="${FONT_MONO}" font-size="14" font-weight="700" fill="${t.text}">${escapeXml(String(data.streaks.longestStreak))} days</text>
    <text x="664" y="154" font-family="${FONT_SANS}" font-size="11" fill="${t.muted}">${escapeXml(data.streaks.longestRange)}</text>

    <text x="664" y="174" font-family="${FONT_MONO}" font-size="10" fill="${t.dim}">1Y CONTRIB: ${escapeXml(formatNumber(data.totalContributions))}</text>
  `;

  return renderBlueprintShell({
    idPrefix: 'stats',
    width,
    height,
    theme: t,
    title: 'TELEMETRY // GITHUB STATS & STREAK',
    tag: `UPDATED ${data.generatedAt}`,
    body,
  });
}

export function renderLanguagesSvg(data, themeKey) {
  const t = THEMES[themeKey];
  const width = 860;
  const height = 166;
  const langs = data.topLanguages.length
    ? data.topLanguages
    : [{ name: 'Code', color: t.accent, percent: 100 }];

  const barX = 24;
  const barY = 52;
  const barW = 812;
  const barH = 14;

  let cursor = barX;
  const segments = langs.map((lang, idx) => {
    const w = idx === langs.length - 1
      ? Math.max(0, barX + barW - cursor)
      : Math.max(4, Math.round((lang.percent / 100) * barW));
    const seg = `<rect x="${cursor}" y="${barY}" width="${w}" height="${barH}" fill="${escapeXml(lang.color)}" />`;
    cursor += w;
    return seg;
  }).join('');

  const legend = langs.map((lang, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = 24 + col * 204;
    const y = 96 + row * 30;
    return `
      <circle cx="${x + 5}" cy="${y - 4}" r="4.5" fill="${escapeXml(lang.color)}" />
      <text x="${x + 17}" y="${y}" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="${t.text}">${escapeXml(lang.name)}</text>
      <text x="${x + 188}" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" fill="${t.muted}">${escapeXml(lang.percent.toFixed(1))}%</text>
    `;
  }).join('');

  const body = `
    <defs>
      <clipPath id="lang-bar-clip-${t.key}">
        <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="7" ry="7" />
      </clipPath>
    </defs>
    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="7" fill="${t.chip}" />
    <g clip-path="url(#lang-bar-clip-${t.key})">
      ${segments}
    </g>
    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="7" fill="none" stroke="${t.border}" stroke-width="1" />
    ${legend}
  `;

  return renderBlueprintShell({
    idPrefix: 'languages',
    width,
    height,
    theme: t,
    title: 'SPEC // TOP LANGUAGES',
    tag: `${langs.length} ACTIVE LANGUAGES`,
    body,
  });
}

export function renderHeatmapSvg(data, themeKey) {
  const t = THEMES[themeKey];
  const width = 860;
  const height = 206;

  const weeks = data.weeks || [];
  const allCounts = weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount));
  const maxCount = Math.max(1, ...allCounts);

  const levelFor = (count) => {
    if (count <= 0) return 0;
    const ratio = count / maxCount;
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.5) return 2;
    if (ratio <= 0.75) return 3;
    return 4;
  };

  const gridX = 64;
  const gridY = 64;
  const cell = 11;
  const gap = 3.5;
  const step = cell + gap;

  let lastMonth = '';
  const monthLabels = [];
  const cells = [];

  weeks.slice(-52).forEach((week, wIdx) => {
    const x = gridX + wIdx * step;
    const firstDay = week.contributionDays[0];
    if (firstDay) {
      const m = new Date(`${firstDay.date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      if (m !== lastMonth) {
        lastMonth = m;
        // Avoid month label colliding with right edge
        if (wIdx < 50) {
          monthLabels.push(`<text x="${x}" y="${gridY - 9}" font-family="${FONT_MONO}" font-size="9.5" fill="${t.muted}">${escapeXml(m)}</text>`);
        }
      }
    }

    week.contributionDays.forEach((day) => {
      const y = gridY + day.weekday * step;
      const lvl = levelFor(day.contributionCount);
      const fill = t.heatmap[lvl];
      cells.push(
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}" stroke="${t.border}" stroke-opacity="0.35" stroke-width="0.6"><title>${escapeXml(`${day.date}: ${day.contributionCount} contributions`)}</title></rect>`
      );
    });
  });

  const weekdayLabels = [
    { label: 'Mon', row: 1 },
    { label: 'Wed', row: 3 },
    { label: 'Fri', row: 5 },
  ].map((w) => `<text x="24" y="${gridY + w.row * step + 9}" font-family="${FONT_MONO}" font-size="9.5" fill="${t.muted}">${w.label}</text>`).join('');

  const legendBoxes = t.heatmap.map((color, idx) =>
    `<rect x="${736 + idx * 14}" y="177" width="10" height="10" rx="2" fill="${color}" stroke="${t.border}" stroke-opacity="0.4" stroke-width="0.6" />`
  ).join('');

  const footerText = data.source === 'graphql-live'
    ? `${formatNumber(data.totalContributions)} contributions in the last 12 months`
    : `${formatNumber(data.totalContributions)} recent public contributions (full 52w matrix syncs via GitHub Actions)`;

  const body = `
    ${weekdayLabels}
    ${monthLabels.join('')}
    ${cells.join('')}
    <text x="64" y="186" font-family="${FONT_MONO}" font-size="10" fill="${t.muted}">${escapeXml(footerText)}</text>
    <text x="728" y="186" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="${t.dim}">Less</text>
    ${legendBoxes}
    <text x="812" y="186" font-family="${FONT_MONO}" font-size="9.5" fill="${t.dim}">More</text>
  `;

  return renderBlueprintShell({
    idPrefix: 'heatmap',
    width,
    height,
    theme: t,
    title: 'ACTIVITY // 52-WEEK CONTRIBUTION MATRIX',
    tag: data.source === 'graphql-live' ? 'GRAPHQL LIVE' : 'PREVIEW MODE',
    body,
  });
}

export function renderProjectCardSvg(project, index, themeKey) {
  const t = THEMES[themeKey];
  const width = 420;
  const height = 148;
  const code = `PRJ-0${index + 1}`;
  const descLines = wrapText(project.description, 48, 2);

  const descMarkup = descLines.map((line, i) =>
    `<text x="20" y="${80 + i * 18}" font-family="${FONT_SANS}" font-size="12.5" fill="${t.muted}">${escapeXml(line)}</text>`
  ).join('');

  const body = `
    <text x="20" y="58" font-family="${FONT_SANS}" font-size="15.5" font-weight="700" fill="${t.text}">${escapeXml(project.name)}</text>
    ${descMarkup}

    <line x1="20" y1="116" x2="${width - 20}" y2="116" stroke="${t.border}" stroke-width="1" stroke-dasharray="2 3" />

    <circle cx="25" cy="131" r="4.5" fill="${escapeXml(project.languageColor)}" />
    <text x="36" y="135" font-family="${FONT_MONO}" font-size="11" font-weight="600" fill="${t.text}">${escapeXml(project.language)}</text>

    <text x="195" y="135" font-family="${FONT_MONO}" font-size="11" fill="${t.muted}">★ ${escapeXml(formatNumber(project.stars))}</text>
    <text x="265" y="135" font-family="${FONT_MONO}" font-size="11" fill="${t.muted}">⑂ ${escapeXml(formatNumber(project.forks))}</text>

    <text x="${width - 20}" y="135" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" fill="${t.accent}">OPEN REPO ↗</text>
  `;

  return renderBlueprintShell({
    idPrefix: `project-${index + 1}`,
    width,
    height,
    theme: t,
    title: `${code} // REPOSITORY`,
    tag: 'CLICK TO VIEW',
    body,
  });
}

export function renderTechStackSvg(techStack, themeKey) {
  const t = THEMES[themeKey];
  const width = 860;
  const leftMargin = 22;
  const rightLimit = width - 22;
  const chipHeight = 24;
  const chipGapX = 8;
  const rowGapY = 8;

  let cursorY = 52;
  const groupBlocks = [];

  for (const group of techStack) {
    const accentColor = t[group.accent] || t.accent;
    groupBlocks.push(`
      <circle cx="${leftMargin + 4}" cy="${cursorY - 4}" r="3" fill="${accentColor}" />
      <text x="${leftMargin + 14}" y="${cursorY}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="1" fill="${t.muted}">${escapeXml(group.category)}</text>
    `);

    cursorY += 10;
    let x = leftMargin;

    for (const item of group.items) {
      const chipW = Math.max(46, Math.round(item.length * 7.1 + 24));
      if (x + chipW > rightLimit) {
        x = leftMargin;
        cursorY += chipHeight + rowGapY;
      }
      groupBlocks.push(`
        <rect x="${x}" y="${cursorY}" width="${chipW}" height="${chipHeight}" rx="5" fill="${t.chip}" stroke="${t.border}" stroke-width="1" />
        <circle cx="${x + 10}" cy="${cursorY + chipHeight / 2}" r="2.2" fill="${accentColor}" />
        <text x="${x + 17}" y="${cursorY + 15.5}" font-family="${FONT_MONO}" font-size="11" font-weight="600" fill="${t.text}">${escapeXml(item)}</text>
      `);
      x += chipW + chipGapX;
    }

    cursorY += chipHeight + 22;
  }

  const height = cursorY + 4;

  return renderBlueprintShell({
    idPrefix: 'stack',
    width,
    height,
    theme: t,
    title: 'SCHEMATIC // TECH STACK & HARDWARE',
    tag: 'FULL-STACK + MECHATRONICS',
    body: groupBlocks.join(''),
  });
}

function renderSocialIcon(id, color) {
  if (id === 'instagram') {
    return `
      <rect x="15" y="14" width="20" height="20" rx="5" fill="none" stroke="${color}" stroke-width="1.8" />
      <circle cx="25" cy="24" r="4.5" fill="none" stroke="${color}" stroke-width="1.8" />
      <circle cx="30.5" cy="18.5" r="1.3" fill="${color}" />
    `;
  }
  if (id === 'youtube') {
    return `
      <rect x="13" y="15" width="24" height="18" rx="4.5" fill="none" stroke="${color}" stroke-width="1.8" />
      <polygon points="22,19.5 22,28.5 30,24" fill="${color}" />
    `;
  }
  return `
    <rect x="13" y="15" width="24" height="18" rx="3.5" fill="none" stroke="${color}" stroke-width="1.8" />
    <path d="M 14.5 17 L 25 25 L 35.5 17" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
  `;
}

export function renderSocialButtonSvg(social, themeKey) {
  const t = THEMES[themeKey];
  const width = 268;
  const height = 50;
  const iconColor = social.id === 'instagram' ? t.accent2 : social.id === 'youtube' ? '#f43f5e' : t.accent;

  const body = `
    <rect x="8" y="8" width="34" height="34" rx="7" fill="${t.chip}" stroke="${t.border}" stroke-width="1" />
    ${renderSocialIcon(social.id, iconColor)}
    <text x="52" y="22" font-family="${FONT_MONO}" font-size="10" font-weight="700" letter-spacing="0.9" fill="${t.muted}">${escapeXml(social.label.toUpperCase())}</text>
    <text x="52" y="38" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${t.text}">${escapeXml(social.handle)}</text>
    <text x="${width - 14}" y="29" text-anchor="end" font-family="${FONT_MONO}" font-size="12" font-weight="700" fill="${t.accent}">↗</text>
  `;

  return renderBlueprintShell({
    idPrefix: `social-${social.id}`,
    width,
    height,
    theme: t,
    title: social.label,
    showHeader: false,
    pcbTrace: false,
    body,
  });
}
