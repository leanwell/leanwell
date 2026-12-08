export const THEMES = {
  dark: {
    key: 'dark',
    canvas: '#0b0f14',
    card: '#111820',
    chip: '#16202c',
    grid: '#1a2533',
    border: '#233244',
    text: '#e6edf3',
    muted: '#8b9bb0',
    dim: '#5c6f86',
    accent: '#2dd4bf',
    accentSoft: 'rgba(45, 212, 191, 0.14)',
    accent2: '#f59e0b',
    accent2Soft: 'rgba(245, 158, 11, 0.14)',
    accent3: '#38bdf8',
    accent3Soft: 'rgba(56, 189, 248, 0.14)',
    heatmap: ['#16202c', '#114242', '#126b68', '#1aa396', '#2dd4bf'],
  },
  light: {
    key: 'light',
    canvas: '#f6f8fa',
    card: '#ffffff',
    chip: '#eef3f8',
    grid: '#e2eaf2',
    border: '#cdd9e5',
    text: '#16202a',
    muted: '#516275',
    dim: '#7a8c9e',
    accent: '#0f766e',
    accentSoft: 'rgba(15, 118, 110, 0.10)',
    accent2: '#b45309',
    accent2Soft: 'rgba(180, 83, 9, 0.10)',
    accent3: '#0284c7',
    accent3Soft: 'rgba(2, 132, 199, 0.10)',
    heatmap: ['#e8eff5', '#99e6dc', '#52c4b8', '#1a998d', '#0f766e'],
  },
};

export const LANG_COLORS = {
  Rust: '#dea584',
  'C++': '#f34b7d',
  C: '#555555',
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Kotlin: '#A97BFF',
  Java: '#b07219',
  Dart: '#00B4AB',
  PHP: '#4F5D95',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Shell: '#89e051',
  Vue: '#41b883',
  'C#': '#178600',
  Go: '#00ADD8',
  Dockerfile: '#384d54',
};

export const FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
export const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

/** Escape special XML characters for safe inline SVG text and attributes. */
export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Word-wrap text into at most maxLines lines of maxChars length, truncating with ellipsis. */
export function wrapText(text, maxChars, maxLines = 2) {
  const clean = String(text ?? '').trim().replace(/\s+/g, ' ');
  if (!clean) return [];

  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = last.length > maxChars - 3
          ? `${last.slice(0, maxChars - 3).trimEnd()}...`
          : `${last}...`;
        return lines;
      }
      current = word.length > maxChars ? `${word.slice(0, maxChars - 3)}...` : word;
    } else {
      lines.push(word.slice(0, maxChars - 3) + '...');
      if (lines.length === maxLines) return lines;
      current = '';
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/** Format numbers cleanly (e.g. 1250 -> 1.3k). */
export function formatNumber(n) {
  const num = Number(n) || 0;
  if (num >= 10000) return `${(num / 1000).toFixed(1)}k`;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(num);
}

/**
 * Shared Blueprint SVG card wrapper with drafting grid, corner fiducial brackets,
 * subtle PCB accent trace, and optional schematic header strip.
 */
export function renderBlueprintShell({
  idPrefix,
  width,
  height,
  theme,
  title = '',
  tag = '',
  body = '',
  extraStyles = '',
  showHeader = true,
  pcbTrace = true,
}) {
  const patternId = `bp-grid-${idPrefix}-${theme.key}`;
  const clipId = `bp-clip-${idPrefix}-${theme.key}`;
  const fidLen = 10;

  const headerMarkup = showHeader
    ? `
      <g class="bp-header">
        <rect x="0" y="0" width="${width}" height="34" fill="${theme.chip}" fill-opacity="0.55" />
        <line x1="0" y1="34" x2="${width}" y2="34" stroke="${theme.border}" stroke-width="1" />
        <circle cx="18" cy="17" r="3.5" fill="${theme.accent}" />
        <text x="30" y="21" font-family="${FONT_MONO}" font-size="11" font-weight="700" letter-spacing="1.2" fill="${theme.text}">${escapeXml(title)}</text>
        ${tag ? `<text x="${width - 18}" y="21" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="0.8" fill="${theme.muted}">${escapeXml(tag)}</text>` : ''}
      </g>
    `
    : '';

  const pcbMarkup = pcbTrace
    ? `
      <g opacity="0.32" stroke="${theme.accent}" stroke-width="1" fill="none">
        <path d="M ${width - 96} ${height} L ${width - 96} ${height - 10} L ${width - 78} ${height - 22} L ${width - 34} ${height - 22}" />
        <circle cx="${width - 34}" cy="${height - 22}" r="2.2" fill="${theme.card}" />
        <circle cx="${width - 78}" cy="${height - 22}" r="1.6" fill="${theme.accent}" />
      </g>
    `
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title || idPrefix)}">
  <defs>
    <pattern id="${patternId}" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="${theme.grid}" stroke-width="0.75" />
    </pattern>
    <clipPath id="${clipId}">
      <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" ry="10" />
    </clipPath>
  </defs>
  <style>
    .sans { font-family: ${FONT_SANS}; }
    .mono { font-family: ${FONT_MONO}; }
    @keyframes bpPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.35; }
    }
    .led-pulse { animation: bpPulse 2.4s ease-in-out infinite; }
    ${extraStyles}
  </style>
  <g clip-path="url(#${clipId})">
    <rect x="0" y="0" width="${width}" height="${height}" fill="${theme.card}" />
    <rect x="0" y="0" width="${width}" height="${height}" fill="url(#${patternId})" opacity="0.85" />
    ${headerMarkup}
    ${pcbMarkup}
    ${body}
  </g>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" ry="10" fill="none" stroke="${theme.border}" stroke-width="1" />
  <g stroke="${theme.accent}" stroke-width="1.5" fill="none" stroke-linecap="square" opacity="0.75">
    <path d="M 1 ${fidLen + 1} L 1 1 L ${fidLen + 1} 1" />
    <path d="M ${width - fidLen - 1} 1 L ${width - 1} 1 L ${width - 1} ${fidLen + 1}" />
    <path d="M 1 ${height - fidLen - 1} L 1 ${height - 1} L ${fidLen + 1} ${height - 1}" />
    <path d="M ${width - fidLen - 1} ${height - 1} L ${width - 1} ${height - 1} L ${width - 1} ${height - fidLen - 1}" />
  </g>
</svg>`;
}
