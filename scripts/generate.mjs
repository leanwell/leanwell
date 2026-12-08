import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from './config.mjs';
import { fetchGitHubData } from './github.mjs';
import { generatePixelGifs } from './pixel-gif.mjs';
import {
  renderHeroStripSvg,
  renderStatsSvg,
  renderLanguagesSvg,
  renderHeatmapSvg,
  renderProjectCardSvg,
  renderTechStackSvg,
  renderSocialButtonSvg,
} from './renderers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');

function pictureTag(name, alt, widthAttr = '') {
  const wAttr = widthAttr ? ` width="${widthAttr}"` : '';
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/${name}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="assets/${name}-light.svg" />
  <img src="assets/${name}-dark.svg" alt="${alt}"${wAttr} />
</picture>`;
}

function buildReadme(data) {
  const projects = data.featuredProjects.slice(0, 4);

  const projectCell = (project, idx) => {
    if (!project) return '';
    return `<a href="${project.url}">
      ${pictureTag(`project-${idx + 1}`, `${project.name} repository card`, '420')}
    </a>`;
  };

  const socialButtons = CONFIG.socials
    .map(
      (s) => `  <a href="${s.url}" target="_blank" rel="noopener noreferrer">
    ${pictureTag(`social-${s.id}`, `${s.label} (${s.handle})`, '268')}
  </a>`
    )
    .join('\n');

  return `<h1 align="center">
  Hey <img src="assets/pixel-dev.gif" alt="Pixel Developer" width="32" height="32" align="absmiddle" /> I'm ${CONFIG.displayName}
</h1>

<p align="center">
  <img src="assets/banner-workbench.gif" alt="Mechatronics Workbench Isometric Room" width="860" />
</p>

<p align="center">
  ${pictureTag('hero-strip', `${CONFIG.displayName} Blueprint Status`, '860')}
</p>

## About Me

- **4th-year Mechatronics student** @ Technological University of the Philippines — building where hardware meets software. *lezzz go!*
- **Hardware & DIY:** ESP32 firmware, Raspberry Pi home services (\`sparkihub\`), custom 3D-printed enclosures & Bambu A1 tinkering.
- **Software & Apps:** Desktop tools in **Rust (GPUI)**, mobile apps in **Kotlin / Flutter**, and full-stack web with **TypeScript / React / Next.js**.

---

## Telemetry & Activity

<p align="center">
  ${pictureTag('stats', `${CONFIG.username} GitHub Stats and Streak`, '860')}
</p>

<p align="center">
  ${pictureTag('languages', `${CONFIG.username} Top Languages`, '860')}
</p>

<p align="center">
  ${pictureTag('heatmap', `${CONFIG.username} 52-Week Contribution Heatmap`, '860')}
</p>

---

## Featured Projects

<p align="center">
  ${projectCell(projects[0], 0)}
  ${projectCell(projects[1], 1)}
</p>
<p align="center">
  ${projectCell(projects[2], 2)}
  ${projectCell(projects[3], 3)}
</p>

---

## Tech Stack & Hardware

<p align="center">
  ${pictureTag('stack', `${CONFIG.displayName} Tech Stack Spec-Sheet`, '860')}
</p>

---

## Connect with Me

<p align="center">
${socialButtons}
</p>

<p align="center">
  <sub>Custom Hardware-meets-Software Blueprint · Auto-synced daily via GitHub Actions · <a href="scripts/generate.mjs">generator</a></sub>
</p>
`;
}

async function main() {
  fs.mkdirSync(assetsDir, { recursive: true });

  console.log(`Fetching GitHub data for @${CONFIG.username}...`);
  const data = await fetchGitHubData(CONFIG);
  console.log(`Data source: ${data.source} | Repos: ${data.publicRepos} | Stars: ${data.totalStars}`);

  console.log('Generating custom pixel-art GIFs...');
  const gifInfo = generatePixelGifs(assetsDir);
  console.log(`Generated pixel-dev.gif (${gifInfo.devBytes} B) & banner-workbench.gif (${gifInfo.bannerBytes} B)`);

  console.log('Rendering adaptive Dark & Light Blueprint SVGs...');
  const writeThemed = (baseName, renderer) => {
    for (const themeKey of ['dark', 'light']) {
      const svg = renderer(themeKey);
      fs.writeFileSync(path.join(assetsDir, `${baseName}-${themeKey}.svg`), svg, 'utf8');
    }
  };

  writeThemed('hero-strip', (theme) => renderHeroStripSvg(data, CONFIG, theme));
  writeThemed('stats', (theme) => renderStatsSvg(data, theme));
  writeThemed('languages', (theme) => renderLanguagesSvg(data, theme));
  writeThemed('heatmap', (theme) => renderHeatmapSvg(data, theme));
  writeThemed('stack', (theme) => renderTechStackSvg(CONFIG.techStack, theme));

  data.featuredProjects.slice(0, 4).forEach((project, idx) => {
    writeThemed(`project-${idx + 1}`, (theme) => renderProjectCardSvg(project, idx, theme));
  });

  for (const social of CONFIG.socials) {
    writeThemed(`social-${social.id}`, (theme) => renderSocialButtonSvg(social, theme));
  }

  const readme = buildReadme(data);
  fs.writeFileSync(path.join(rootDir, 'README.md'), readme, 'utf8');
  console.log('Updated README.md successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
