import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile.config.json'), 'utf8'));
const AVATAR = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'avatar-pixels.json'), 'utf8').replace(/^\uFEFF/, ''));

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const USER_AGENT = `${CONFIG.username}-Retro-Readme-Generator`;

// ---------- Helpers ----------

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(text, maxLen) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function wrapText(text, maxChars, maxLines = 2) {
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  const usedWords = lines.join(' ').split(' ').filter(Boolean).length;
  const remaining = words.slice(usedWords).join(' ');
  if (remaining) {
    lines.push(truncate(remaining, maxChars));
  }
  return lines.slice(0, maxLines);
}

function formatCompact(num) {
  const n = Number(num) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  return String(n);
}

// ---------- Pixel Bitmap Font (5x5 uppercase + digits) ----------

const PIXEL_FONT = {
  '0': ['01110', '10011', '10101', '11001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00110', '01000', '11111'],
  '3': ['11110', '00001', '01110', '00001', '11110'],
  '4': ['00010', '00110', '01010', '11111', '00010'],
  '5': ['11111', '10000', '11110', '00001', '11110'],
  '6': ['01110', '10000', '11110', '10001', '01110'],
  '7': ['11111', '00010', '00100', '01000', '01000'],
  '8': ['01110', '10001', '01110', '10001', '01110'],
  '9': ['01110', '10001', '01111', '00001', '01110'],
  A: ['01110', '10001', '11111', '10001', '10001'],
  B: ['11110', '10001', '11110', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '11110', '10000', '11111'],
  F: ['11111', '10000', '11110', '10000', '10000'],
  G: ['01111', '10000', '10111', '10001', '01110'],
  H: ['10001', '10001', '11111', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '11100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001'],
  O: ['01110', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '11110', '10000', '10000'],
  Q: ['01110', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '11110', '10010', '10001'],
  S: ['01111', '10000', '01110', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10101', '11011', '10001'],
  X: ['10001', '01010', '00100', '01010', '10001'],
  Y: ['10001', '01010', '00100', '00100', '00100'],
  Z: ['11111', '00010', '00100', '01000', '11111'],
  '.': ['00000', '00000', '00000', '00000', '00100'],
  '-': ['00000', '00000', '01110', '00000', '00000'],
  '+': ['00000', '00100', '01110', '00100', '00000'],
  ' ': ['000', '000', '000', '000', '000'],
};

function renderPixelText(text, x, y, pixelSize, color, align = 'left', letterGap = 1) {
  const chars = String(text).toUpperCase().split('');
  let totalCols = 0;
  const glyphs = chars.map((ch) => PIXEL_FONT[ch] || PIXEL_FONT[' ']);
  glyphs.forEach((g, idx) => {
    totalCols += g[0].length + (idx < glyphs.length - 1 ? letterGap : 0);
  });
  const totalWidth = totalCols * pixelSize;
  let cursorX = x;
  if (align === 'center') cursorX = x - totalWidth / 2;
  if (align === 'right') cursorX = x - totalWidth;

  const rects = [];
  for (const glyph of glyphs) {
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] === '1') {
          const rx = cursorX + col * pixelSize;
          const ry = y + row * pixelSize;
          rects.push(`<rect x="${rx}" y="${ry}" width="${pixelSize}" height="${pixelSize}" fill="${color}"/>`);
        }
      }
    }
    cursorX += (glyph[0].length + letterGap) * pixelSize;
  }
  return rects.join('');
}

// ---------- Unique 10x10 Pixel Repo Icons ----------

const REPO_ICONS = {
  radar: [
    '0001111000',
    '0010000100',
    '0100110010',
    '1001001001',
    '1010011001',
    '1010110001',
    '1001001001',
    '0100110010',
    '0010000100',
    '0001111000',
  ],
  split: [
    '0000110000',
    '0000110000',
    '0111111110',
    '0100110010',
    '1010110101',
    '1110110111',
    '0100110010',
    '0000110000',
    '0001111000',
    '0011111100',
  ],
  qr: [
    '1111001111',
    '1001011001',
    '1001001001',
    '1111011111',
    '0000100000',
    '1011011010',
    '0000101101',
    '1111010110',
    '1001001011',
    '1111011001',
  ],
  shield: [
    '0001111000',
    '0111111110',
    '0110000110',
    '0110110110',
    '0110110110',
    '0110000110',
    '0011001100',
    '0011111100',
    '0001111000',
    '0000110000',
  ],
  column: [
    '0111111110',
    '1111111111',
    '0010110100',
    '0010110100',
    '0010110100',
    '0010110100',
    '0010110100',
    '0010110100',
    '1111111111',
    '1111111111',
  ],
  sparkle: [
    '0000100000',
    '0001110000',
    '0011111000',
    '0110101100',
    '1111111110',
    '0110101100',
    '0011111000',
    '0001110010',
    '0000100111',
    '0000000010',
  ],
};

function renderRepoIcon(iconKey, ox, oy, cellSize = 6) {
  const grid = REPO_ICONS[iconKey] || REPO_ICONS.sparkle;
  const parts = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === '1') {
        const isEdge = r === 0 || r === 9 || c === 0 || c === 9 || (r + c) % 3 === 0;
        const fill = isEdge ? '#3b82f6' : '#60a5fa';
        parts.push(`<rect x="${ox + c * cellSize}" y="${oy + r * cellSize}" width="${cellSize}" height="${cellSize}" fill="${fill}"/>`);
      }
    }
  }
  return parts.join('');
}

const LANG_META = {
  TypeScript: { badge: 'TS', color: '#3178c6' },
  JavaScript: { badge: 'JS', color: '#f1e05a', text: '#111827' },
  Svelte: { badge: 'SV', color: '#ff3e00' },
  Dart: { badge: 'DT', color: '#00b4ab' },
  Rust: { badge: 'RS', color: '#dea584', text: '#111827' },
  Python: { badge: 'PY', color: '#3572a5' },
  'C++': { badge: 'C+', color: '#f34b7d' },
};

// ---------- GitHub API Fetcher ----------

async function ghFetch(url, options = {}) {
  const headers = {
    'User-Agent': USER_AGENT,
    Accept: 'application/vnd.github+json',
    ...options.headers,
  };
  if (GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${url}`);
  }
  return res.json();
}

function computeBestStreak(days) {
  let best = 0;
  let current = 0;
  for (const day of days) {
    if (day.contributionCount > 0) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return best;
}

async function fetchLiveData() {
  const data = {
    name: CONFIG.displayName,
    username: CONFIG.username,
    pronouns: CONFIG.pronouns,
    bio: CONFIG.bio,
    followers: CONFIG.fallbackStats.followers,
    publicRepos: CONFIG.fallbackStats.publicRepos,
    commits: CONFIG.fallbackStats.commits,
    pullRequests: CONFIG.fallbackStats.pullRequests,
    stars: CONFIG.fallbackStats.stars,
    bestStreakDays: CONFIG.fallbackStats.bestStreakDays,
    recentCommits: [],
    repos: CONFIG.pinnedRepos.map((r) => ({
      ...r,
      stars: 1,
      url: `https://github.com/${CONFIG.username}/${r.name}`,
    })),
  };

  try {
    const user = await ghFetch(`https://api.github.com/users/${CONFIG.username}`);
    data.name = user.name || CONFIG.displayName;
    data.bio = user.bio || CONFIG.bio;
    data.followers = typeof user.followers === 'number' ? user.followers : data.followers;
    data.publicRepos = typeof user.public_repos === 'number' ? user.public_repos : data.publicRepos;
  } catch (err) {
    console.warn('[warn] user fetch failed, using config fallback:', err.message);
  }

  try {
    const allRepos = await ghFetch(`https://api.github.com/users/${CONFIG.username}/repos?per_page=100&sort=updated`);
    const totalStars = allRepos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
    if (totalStars > 0) data.stars = totalStars;

    const repoMap = new Map(allRepos.map((r) => [r.name.toLowerCase(), r]));
    data.repos = CONFIG.pinnedRepos.map((cfg) => {
      const live = repoMap.get(cfg.name.toLowerCase());
      return {
        name: live?.name || cfg.name,
        description: live?.description?.trim() || cfg.description,
        language: live?.language || cfg.language,
        icon: cfg.icon,
        stars: live?.stargazers_count ?? 0,
        url: live?.html_url || `https://github.com/${CONFIG.username}/${cfg.name}`,
      };
    });
  } catch (err) {
    console.warn('[warn] repos fetch failed, using config fallback:', err.message);
  }

  try {
    const prs = await ghFetch(`https://api.github.com/search/issues?q=author:${CONFIG.username}+type:pr`);
    if (typeof prs.total_count === 'number') data.pullRequests = prs.total_count;
  } catch (err) {
    console.warn('[warn] PR search failed, using config fallback:', err.message);
  }

  // Pull real recent commits across pinned repos
  const commitResults = await Promise.allSettled(
    CONFIG.pinnedRepos.slice(0, 6).map(async (cfg) => {
      const commits = await ghFetch(
        `https://api.github.com/repos/${CONFIG.username}/${cfg.name}/commits?per_page=2`
      );
      return commits.map((c) => ({
        repo: cfg.name,
        date: c.commit?.author?.date || '',
        message: (c.commit?.message || '').split('\n')[0].trim(),
      }));
    })
  );

  const flatCommits = commitResults
    .filter((r) => r.status === 'fulfilled')
    .flatMap((r) => r.value)
    .filter((c) => c.message && !c.message.startsWith('Merge pull request'))
    .sort((a, b) => b.date.localeCompare(a.date));

  if (flatCommits.length > 0) {
    data.recentCommits = flatCommits.slice(0, 7);
  } else {
    data.recentCommits = [
      { repo: 'SubRadar', message: 'chore(release): v1.0.2 backup settings' },
      { repo: 'BurnerQR', message: 'style: upgrade header brand lockup' },
      { repo: 'EXIF-Strip', message: 'Add Ctrl+V paste & SHA-256 diff' },
      { repo: 'STOA', message: 'perf: enable API gzip compression' },
      { repo: 'ive-fan-app', message: 'feat: sync 5 latest 2026 IVE stories' },
    ];
  }

  // GraphQL exact contribution calendar + best streak when token is available
  if (GITHUB_TOKEN) {
    try {
      const query = `
        query($login: String!) {
          user(login: $login) {
            contributionsCollection {
              totalCommitContributions
              contributionCalendar {
                totalContributions
                weeks {
                  contributionDays {
                    contributionCount
                    date
                  }
                }
              }
            }
          }
        }
      `;
      const gql = await ghFetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { login: CONFIG.username } }),
      });
      const col = gql?.data?.user?.contributionsCollection;
      if (col) {
        const total = col.contributionCalendar?.totalContributions;
        if (typeof total === 'number' && total > 0) data.commits = total;
        const days = col.contributionCalendar?.weeks?.flatMap((w) => w.contributionDays) || [];
        const streak = computeBestStreak(days);
        if (streak > 0) data.bestStreakDays = streak;
      }
    } catch (err) {
      console.warn('[warn] GraphQL calendar failed, using fallback:', err.message);
    }
  }

  return data;
}

// ---------- SVG Builders ----------

function buildHeroSvg(data) {
  const wallLines = [];
  for (let x = 24; x < 860; x += 28) {
    wallLines.push(`<rect x="${x}" y="0" width="2" height="252" fill="#101c2f" opacity="0.7"/>`);
  }

  const floorLines = [];
  for (let y = 256; y < 320; y += 16) {
    floorLines.push(`<rect x="0" y="${y}" width="860" height="2" fill="#1f1712" opacity="0.75"/>`);
  }

  const terminalLines = data.recentCommits.slice(0, 6).map((c, idx) => {
    const repoShort = c.repo.length > 10 ? c.repo.slice(0, 10) : c.repo;
    const msg = truncate(`${repoShort}: ${c.message}`, 33);
    const y = 114 + idx * 13;
    const color = idx === 4 ? '#4ade80' : '#c7d2e4';
    const text = idx === 4 ? '$ git log --oneline' : msg;
    return `<text x="348" y="${y}" font-family="'Courier New', Consolas, monospace" font-size="9.2" fill="${color}">${escapeXml(text)}</text>`;
  });

  // Clock hands based on current time (UTC+8 feel or UTC)
  const now = new Date();
  const minAngle = (now.getUTCMinutes() / 60) * 360 - 90;
  const hrAngle = (((now.getUTCHours() + 8) % 12) / 12) * 360 + (now.getUTCMinutes() / 60) * 30 - 90;
  const cx = 640;
  const cy = 50;
  const hrX = (cx + Math.cos((hrAngle * Math.PI) / 180) * 10).toFixed(1);
  const hrY = (cy + Math.sin((hrAngle * Math.PI) / 180) * 10).toFixed(1);
  const minX = (cx + Math.cos((minAngle * Math.PI) / 180) * 15).toFixed(1);
  const minY = (cy + Math.sin((minAngle * Math.PI) / 180) * 15).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="320" viewBox="0 0 860 320" role="img" aria-label="${escapeXml(data.name)} retro pixel desk banner">
  <defs>
    <clipPath id="hero-clip"><rect width="860" height="320" rx="14"/></clipPath>
    <linearGradient id="lamp-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#facc15" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#facc15" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="screen-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1d283a"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <style>
      @keyframes floatZ {
        0%, 100% { transform: translateY(0px); opacity: 0.4; }
        50% { transform: translateY(-6px); opacity: 1; }
      }
      @keyframes blink {
        0%, 49% { opacity: 1; }
        50%, 100% { opacity: 0; }
      }
      .sleep-z { animation: floatZ 2.6s ease-in-out infinite; }
      .cursor { animation: blink 1.1s steps(1) infinite; }
    </style>
  </defs>

  <g clip-path="url(#hero-clip)">
    <!-- Night wall & wood floor -->
    <rect width="860" height="252" fill="#0b1322"/>
    ${wallLines.join('\n    ')}
    <rect y="246" width="860" height="8" fill="#1b1817"/>
    <rect y="254" width="860" height="66" fill="#2c2017"/>
    ${floorLines.join('\n    ')}

    <!-- Window (left) -->
    <rect x="64" y="64" width="166" height="106" fill="#3b2618"/>
    <rect x="72" y="72" width="70" height="40" fill="#070c16"/>
    <rect x="150" y="72" width="72" height="40" fill="#070c16"/>
    <rect x="72" y="120" width="70" height="42" fill="#070c16"/>
    <rect x="150" y="120" width="72" height="42" fill="#070c16"/>
    <!-- Clouds & crescent moon -->
    <rect x="86" y="88" width="24" height="8" fill="#334155"/>
    <rect x="92" y="84" width="12" height="4" fill="#475569"/>
    <rect x="166" y="128" width="28" height="8" fill="#334155"/>
    <rect x="194" y="84" width="6" height="18" fill="#e2e8f0"/>
    <rect x="194" y="96" width="14" height="6" fill="#e2e8f0"/>
    <!-- Stars -->
    <rect x="84" y="132" width="3" height="3" fill="#cbd5e1"/>
    <rect x="122" y="84" width="3" height="3" fill="#f8fafc"/>
    <rect x="130" y="140" width="3" height="3" fill="#94a3b8"/>
    <rect x="162" y="86" width="3" height="3" fill="#94a3b8"/>
    <rect x="206" y="136" width="3" height="3" fill="#f8fafc"/>
    <!-- Window sill -->
    <rect x="56" y="170" width="182" height="10" fill="#523320"/>

    <!-- Framed Nameplate Sign -->
    <rect x="336" y="24" width="204" height="44" fill="#e8e1d0" stroke="#1e293b" stroke-width="4"/>
    ${renderPixelText(data.name.toUpperCase().slice(0, 10), 438, 36, 4, '#0f172a', 'center', 1)}

    <!-- Analog Wall Clock -->
    <circle cx="${cx}" cy="${cy}" r="26" fill="#e8e1d0" stroke="#1e293b" stroke-width="4"/>
    <circle cx="${cx}" cy="${cy}" r="2" fill="#0f172a"/>
    <line x1="${cx}" y1="${cy}" x2="${hrX}" y2="${hrY}" stroke="#0f172a" stroke-width="3" stroke-linecap="square"/>
    <line x1="${cx}" y1="${cy}" x2="${minX}" y2="${minY}" stroke="#0f172a" stroke-width="2" stroke-linecap="square"/>

    <!-- Bookshelf 1 -->
    <rect x="614" y="146" width="154" height="8" fill="#523320"/>
    <rect x="626" y="106" width="16" height="40" fill="#2563eb"/>
    <rect x="644" y="114" width="14" height="32" fill="#eab308"/>
    <rect x="660" y="102" width="16" height="44" fill="#16a34a"/>
    <rect x="684" y="112" width="12" height="34" fill="#ef4444"/>
    <rect x="698" y="116" width="14" height="30" fill="#38bdf8"/>
    <rect x="720" y="118" width="28" height="28" fill="#dc2626"/>
    <rect x="724" y="124" width="20" height="4" fill="#fca5a5" opacity="0.6"/>

    <!-- Bookshelf 2 (trophies) -->
    <rect x="642" y="206" width="126" height="8" fill="#523320"/>
    <!-- 3 pixel trophies -->
    <g fill="#facc15">
      <rect x="696" y="186" width="14" height="10"/><rect x="700" y="196" width="6" height="6"/><rect x="698" y="202" width="10" height="4"/>
      <rect x="716" y="186" width="14" height="10"/><rect x="720" y="196" width="6" height="6"/><rect x="718" y="202" width="10" height="4"/>
      <rect x="736" y="186" width="14" height="10"/><rect x="740" y="196" width="6" height="6"/><rect x="738" y="202" width="10" height="4"/>
    </g>
    <rect x="696" y="186" width="14" height="3" fill="#fef08a"/>
    <rect x="716" y="186" width="14" height="3" fill="#fef08a"/>
    <rect x="736" y="186" width="14" height="3" fill="#fef08a"/>

    <!-- Sleeping pixel cat -->
    <g>
      <rect x="608" y="264" width="44" height="16" fill="#d97706"/>
      <rect x="644" y="252" width="18" height="16" fill="#f59e0b"/>
      <rect x="644" y="246" width="6" height="6" fill="#f59e0b"/>
      <rect x="656" y="246" width="6" height="6" fill="#f59e0b"/>
      <rect x="594" y="274" width="16" height="6" fill="#b45309"/>
      <rect x="652" y="260" width="4" height="2" fill="#451a03"/>
      <text class="sleep-z" x="668" y="238" font-family="'Courier New', monospace" font-size="14" font-weight="bold" fill="#94a3b8">z</text>
    </g>

    <!-- Potted pixel plant (left) -->
    <g>
      <rect x="164" y="246" width="28" height="24" fill="#6d4c3d"/>
      <rect x="160" y="240" width="36" height="8" fill="#8b634b"/>
      <rect x="176" y="204" width="4" height="36" fill="#22c55e"/>
      <rect x="160" y="218" width="16" height="6" fill="#22c55e"/>
      <rect x="180" y="212" width="16" height="6" fill="#4ade80"/>
      <rect x="164" y="200" width="12" height="6" fill="#4ade80"/>
      <rect x="180" y="200" width="12" height="6" fill="#16a34a"/>
    </g>

    <!-- Lamp glow behind desk -->
    <polygon points="292,134 336,134 358,214 270,214" fill="url(#lamp-glow)"/>

    <!-- Desk -->
    <rect x="272" y="214" width="320" height="14" fill="#6e472b"/>
    <rect x="284" y="228" width="14" height="62" fill="#523320"/>
    <rect x="564" y="228" width="14" height="62" fill="#523320"/>
    <rect x="272" y="214" width="320" height="3" fill="#8c5a37"/>

    <!-- Desk Lamp -->
    <rect x="292" y="122" width="44" height="14" fill="#facc15"/>
    <rect x="310" y="136" width="6" height="68" fill="#334155"/>
    <rect x="298" y="204" width="30" height="10" fill="#1e293b"/>

    <!-- Retro Monitor -->
    <rect x="334" y="90" width="234" height="108" fill="#334155"/>
    <rect x="340" y="96" width="222" height="96" fill="url(#screen-glow)"/>
    <rect x="438" y="198" width="26" height="16" fill="#475569"/>
    <rect x="418" y="210" width="66" height="4" fill="#64748b"/>
    <!-- Terminal Header dots -->
    <rect x="348" y="100" width="206" height="1" fill="#334155"/>
    ${terminalLines.join('\n    ')}
    <rect class="cursor" x="348" y="182" width="7" height="8" fill="#4ade80"/>

    <!-- Coffee Mug -->
    <rect x="526" y="196" width="20" height="18" fill="#f1f5f9"/>
    <rect x="546" y="200" width="5" height="10" fill="#cbd5e1"/>
    <rect x="530" y="188" width="2" height="5" fill="#94a3b8" opacity="0.6"/>
    <rect x="538" y="185" width="2" height="8" fill="#94a3b8" opacity="0.5"/>

    <!-- Office Chair (front silhouette) -->
    <rect x="412" y="220" width="58" height="14" fill="#334155"/>
    <rect x="436" y="234" width="10" height="44" fill="#1e293b"/>
    <rect x="414" y="278" width="54" height="8" fill="#1e293b"/>

    <!-- Subtle footer tag -->
    <text x="840" y="304" text-anchor="end" font-family="'Courier New', Consolas, monospace" font-size="11" fill="#94a3b8" opacity="0.75">${escapeXml(CONFIG.footerTag)}</text>
  </g>
  <rect x="1" y="1" width="858" height="318" rx="13" fill="none" stroke="#1e2d40" stroke-width="2"/>
</svg>`;
}

function buildAvatarPixels(ox, oy, cellSize) {
  const parts = [];
  for (let y = 0; y < AVATAR.size; y++) {
    for (let x = 0; x < AVATAR.size; x++) {
      const color = AVATAR.rows[y][x];
      parts.push(`<rect x="${ox + x * cellSize}" y="${oy + y * cellSize}" width="${cellSize}" height="${cellSize}" fill="${color}"/>`);
    }
  }
  return parts.join('');
}

function buildAboutSvg(data) {
  const bioLines = wrapText(data.bio, 64, 2);
  const avatarSize = AVATAR.size * 5; // 24 * 5 = 120px
  const metaParts = [
    `@${data.username}`,
    data.pronouns,
    `${formatCompact(data.followers)} ${data.followers === 1 ? 'follower' : 'followers'}`,
    `${data.publicRepos} repositories`,
    CONFIG.linkedinLabel,
  ].filter(Boolean);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="178" viewBox="0 0 860 178" role="img" aria-label="About ${escapeXml(data.name)}">
  <rect x="1" y="1" width="858" height="176" rx="12" fill="#0d1522" stroke="#1e2d40" stroke-width="2"/>

  <!-- Prompt -->
  <text x="34" y="40" font-family="'Courier New', Consolas, monospace" font-size="14" font-weight="bold" fill="#4ade80" letter-spacing="1.5">&gt; ABOUT</text>

  <!-- Name -->
  <text x="34" y="76" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="28" font-weight="700" fill="#f1f5f9">${escapeXml(data.name)}</text>

  <!-- Bio -->
  ${bioLines
    .map(
      (line, idx) =>
        `<text x="34" y="${106 + idx * 22}" font-family="'Courier New', Consolas, monospace" font-size="13.5" fill="#cbd5e1">${escapeXml(line)}</text>`
    )
    .join('\n  ')}

  <!-- Metadata Row -->
  <text x="34" y="154" font-family="'Courier New', Consolas, monospace" font-size="12" fill="#7c8ea8">${escapeXml(metaParts.join('  ·  '))}</text>

  <!-- Pixel Avatar Frame -->
  <rect x="696" y="23" width="${avatarSize + 12}" height="${avatarSize + 12}" fill="#0a0f18" stroke="#e2e8f0" stroke-width="3"/>
  <g shape-rendering="crispEdges">
    ${buildAvatarPixels(702, 29, 5)}
  </g>
</svg>`;
}

function buildStatsSvg(data) {
  const stats = [
    { label: 'COMMITS', value: formatCompact(data.commits) },
    { label: 'PULL REQS', value: formatCompact(data.pullRequests) },
    { label: 'STARS', value: formatCompact(data.stars) },
    { label: 'BEST STREAK', value: `${data.bestStreakDays}D` },
  ];

  const colWidth = 860 / 4;
  const items = stats.map((st, idx) => {
    const cx = Math.round(colWidth * idx + colWidth / 2);
    const divider =
      idx > 0
        ? `<line x1="${colWidth * idx}" y1="22" x2="${colWidth * idx}" y2="82" stroke="#1e2d40" stroke-width="1"/>`
        : '';
    return `
  ${divider}
  <g>
    ${renderPixelText(st.value, cx, 26, 5, '#f1f5f9', 'center', 1)}
    <text x="${cx}" y="76" text-anchor="middle" font-family="'Courier New', Consolas, monospace" font-size="12" fill="#94a3b8" letter-spacing="1.2">${escapeXml(st.label)}</text>
  </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="104" viewBox="0 0 860 104" role="img" aria-label="GitHub stats for ${escapeXml(data.name)}">
  <rect x="1" y="1" width="858" height="102" rx="12" fill="#0d1522" stroke="#1e2d40" stroke-width="2"/>
  ${items.join('')}
</svg>`;
}

function buildRepoCardSvg(repo) {
  const descLines = wrapText(repo.description, 32, 2);
  const lang = LANG_META[repo.language] || { badge: repo.language.slice(0, 2).toUpperCase(), color: '#3b82f6' };
  const badgeTextColor = lang.text || '#ffffff';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="140" viewBox="0 0 420 140" role="img" aria-label="${escapeXml(repo.name)} repository card">
  <rect x="1" y="1" width="418" height="138" rx="12" fill="#0d1522" stroke="#1e2d40" stroke-width="2"/>

  <!-- Pixel icon container -->
  <rect x="18" y="20" width="96" height="100" rx="8" fill="#091326" stroke="#172554" stroke-width="2"/>
  <g shape-rendering="crispEdges">
    ${renderRepoIcon(repo.icon, 36, 40, 6)}
  </g>

  <!-- Repo Title -->
  <text x="134" y="42" font-family="'Courier New', Consolas, monospace" font-size="16" font-weight="700" fill="#f1f5f9">${escapeXml(repo.name)}</text>

  <!-- Description -->
  ${descLines
    .map(
      (line, idx) =>
        `<text x="134" y="${66 + idx * 18}" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12.5" fill="#94a3b8">${escapeXml(line)}</text>`
    )
    .join('\n  ')}

  <!-- Stars -->
  <text x="134" y="114" font-family="'Courier New', Consolas, monospace" font-size="13.5" font-weight="700" fill="#4ade80">★ ${escapeXml(formatCompact(repo.stars))}</text>

  <!-- Language badge -->
  <rect x="292" y="99" width="22" height="18" rx="3" fill="${escapeXml(lang.color)}"/>
  <text x="303" y="112" text-anchor="middle" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="10" font-weight="800" fill="${escapeXml(badgeTextColor)}">${escapeXml(lang.badge)}</text>
  <text x="320" y="113" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="12.5" fill="#cbd5e1">${escapeXml(repo.language)}</text>
</svg>`;
}

// ---------- Main ----------

async function main() {
  fs.mkdirSync(ASSETS, { recursive: true });
  const data = await fetchLiveData();

  fs.writeFileSync(path.join(ASSETS, 'hero.svg'), buildHeroSvg(data), 'utf8');
  fs.writeFileSync(path.join(ASSETS, 'about.svg'), buildAboutSvg(data), 'utf8');
  fs.writeFileSync(path.join(ASSETS, 'stats.svg'), buildStatsSvg(data), 'utf8');

  for (const repo of data.repos) {
    const fileName = `repo-${repo.name.toLowerCase().replace(/[^a-z0-9-]/g, '-')}.svg`;
    fs.writeFileSync(path.join(ASSETS, fileName), buildRepoCardSvg(repo), 'utf8');
  }

  console.log(`Generated ${3 + data.repos.length} retro SVG cards for @${data.username}:`);
  console.log(`  commits=${data.commits}, prs=${data.pullRequests}, stars=${data.stars}, streak=${data.bestStreakDays}D, followers=${data.followers}, repos=${data.publicRepos}`);
  console.log(`  recentCommits=${data.recentCommits.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
