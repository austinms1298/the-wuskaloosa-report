import './styles.css';
import yaml from 'js-yaml';
import { marked } from 'marked';
import { schedule, site } from './data/site.js';
import { moderate } from './moderation.js';

// ── Comments config ──────────────────────────────────────────────────────────
const COMMENTS_API = 'https://wuskaloosa-admin.austin-a73.workers.dev';
// Paste your Turnstile SITE key here once you've set one up (see
// worker/COMMENTS_SETUP.md). Leave blank to run comments without Turnstile —
// everything else works fine either way.
const TURNSTILE_SITE_KEY = '';

// Decode common HTML entities stored in CMS fields (e.g. &nbsp; from Quill)
const decodeEntities = (s = '') => String(s)
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#039;/g, "'")
  .replace(/&#39;/g, "'");

const rawPosts = import.meta.glob('./content/posts/*.md', {
  query: '?raw',
  import: 'default',
  eager: true
});

function parsePost(path, raw) {
  const match = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
  const data = match ? yaml.load(match[1]) : {};
  const body = match ? match[2] : raw;
  const slug = data.slug || path.split('/').pop().replace('.md', '');
  return {
    slug,
    title: data.title || 'Untitled',
    excerpt: decodeEntities(data.excerpt || ''),
    date: data.date ? new Date(data.date) : new Date(),
    image: data.image || '/images/post-placeholder.svg',
    category: data.category || 'Latest Take',
    featured: Boolean(data.featured),
    draft: Boolean(data.draft),
    schedulePdf: data.schedule_pdf || null,
    body,
    html: body.trim().startsWith('<') ? body.trim() : marked.parse(body)
  };
}

const posts = Object.entries(rawPosts)
  .map(([path, raw]) => parsePost(path, raw))
  .filter(p => !p.draft)
  .sort((a, b) => b.date - a.date);

const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;'
}[char]));


// Strip HTML tags and return up to maxLen plain-text characters from article body
function bodyPreview(html, maxLen = 300) {
  const plain = decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  if (plain.length <= maxLen) return plain;
  const cut = plain.lastIndexOf(' ', maxLen);
  return plain.slice(0, cut > 0 ? cut : maxLen) + '…';
}

// Extract h2/h3 section headings from article HTML for the outline block
function articleHeadings(html, max = 5) {
  return [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)]
    .slice(0, max)
    .map(m => m[1].replace(/<[^>]+>/g, '').trim())
    .filter(Boolean);
}

const formatDate = date => new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric'
}).format(date);

function postUrl(post) {
  return /^\d{4}\/week\d+$/.test(post.slug)
    ? `/${post.slug}`
    : `/post?slug=${encodeURIComponent(post.slug)}`;
}

function postCard(post) {
  return `
    <article class="post-card">
      <div class="post-card__body">
        <p class="eyebrow">${formatDate(post.date)} &middot; ${escapeHtml(post.category)}</p>
        <h3><a href="${postUrl(post)}">${escapeHtml(post.title)}</a></h3>
        <p style="white-space:pre-wrap">${escapeHtml(post.excerpt)}</p>
      </div>
    </article>`;
}

function header(active = 'home', hideBrand = false) {
  const links = [
    ['home', '/', 'Home'],
    ['archive', '/archive', 'Past Takes'],
    ['schedule', '/schedule', 'SEC Schedules'],
    ['subscribe', '/subscribe', 'Subscribe'],
    ['about', '/about', 'About'],
  ];
  return `
    <header class="site-header">
      ${hideBrand ? '' : `<a class="brand" href="/" aria-label="The Wuskaloosa Report home">
        <img src="/images/logo.png" alt="The Wuskaloosa Report" class="brand-logo">
      </a>`}
      <button class="menu-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu">☰</button>
      <nav id="site-nav" class="site-nav" aria-label="Primary navigation">
        ${links.map(([id, href, label]) => `<a class="${active === id ? 'active' : ''}" href="${href}">${label}</a>`).join('')}
      </nav>

    </header>`;
}

function footer() {
  return `
    <footer class="footer">
      <div><strong>${site.title}</strong><p>${site.tagline}</p></div>
      <p>© ${new Date().getFullYear()} The Wuskaloosa Report &mdash; <a href="mailto:${site.email}" style="color:#bbb">${site.email}</a></p>
    </footer>`;
}

function newsletter() {
  return `
    <style>
      #nl-bar{display:flex;justify-content:space-between;align-items:center;gap:30px;background:#8f1224;color:#fff;padding:30px 36px;overflow:hidden}
      #nl-bar .nl-title{font-family:var(--marker),'Oswald',sans-serif;font-size:30px;margin:0;line-height:1.1}
      #nl-bar .nl-sub{font-size:15px;font-weight:500;margin:5px 0 0;max-width:520px}
      #nl-bar .nl-btn{flex-shrink:0;background:#1e1818;color:#fff;font-weight:800;padding:14px 24px;font-size:13px;letter-spacing:.05em;text-decoration:none;white-space:nowrap;display:inline-block}
      @media(max-width:680px){#nl-bar{flex-direction:column;align-items:stretch;padding:26px 20px}}
    </style>
    <section id="nl-bar">
      <div>
        <p class="nl-title">DON'T MISS A TAKE!</p>
        <p class="nl-sub">Get the newest thoughts, analysis and opinions in your inbox.</p>
      </div>
      <a href="/subscribe" class="nl-btn">SUBSCRIBE NOW →</a>
    </section>`;
}


function subscribePage() {
  document.title = 'Subscribe | The Wuskaloosa Report';
  return '';
}
// "Send to your friends" — opens the reader's own email app with a ready-to-send message.
// (mailto: bodies are plain text; email apps turn full URLs on their own line into clickable links.)
function shareFriendsBtnHTML(post, compact = false) {
  const SHARE_ORIGIN = 'https://wuskaloosareport.com';   // always share the real site address
  const shareArticleUrl = `${SHARE_ORIGIN}${postUrl(post)}`;
  const shareSubscribeUrl = `${SHARE_ORIGIN}/subscribe`;
  const shareSubject = "Thought you'd love this week's Wuskaloosa Report";
  const shareBody = [
    'Hey!',
    '',
    "I'm a fan of The Wuskaloosa Report and I wanted to pass this one along to you. It's smart, sassy, and comes with the weekly football TV schedule so you never miss a game. I think you'll love it too. (This is a personal recommendation from me, not spam!)",
    '',
    `Read this week's take, "${post.title}", and get this week's football TV schedule:`,
    '',
    shareArticleUrl,
    '',
    'Want the Report delivered to your inbox each week? Be sure to subscribe:',
    '',
    shareSubscribeUrl,
    '',
    'Roll Tide!',
  ].join('\r\n');
  const shareHref = `mailto:?subject=${encodeURIComponent(shareSubject)}&body=${encodeURIComponent(shareBody)}`;
  if (compact) {
    return `<a class="action-chip" href="${escapeHtml(shareHref)}" aria-label="Send this article to your friends by email">
        <span class="action-chip__icon" aria-hidden="true">✉️</span>
        <span class="action-chip__label"><span class="chip-long">Send to Friends</span><span class="chip-short">Share</span></span>
      </a>`;
  }
  return `<a class="share-friends-btn" href="${escapeHtml(shareHref)}">
        <span class="share-friends-btn__icon">✉️</span>
        <span>Send to Your Friends!</span>
      </a>`;
}

function homePage() {
  const featured = posts[0];
  const archive = posts.filter(post => post.slug !== featured?.slug).slice(0, 3);
  const featuredHeadings = featured ? articleHeadings(featured.html) : [];
  return `

    <main>
      <section class="hero">
        <img src="/images/hero-panel.png" alt="A colorful caricature-style football broadcast panel seated on the University of Alabama campus" width="1520" height="400" fetchpriority="high" loading="eager" decoding="async">
      </section>

      <div class="home-grid page-shell">
        <section class="latest-take">
          <div class="latest-copy">
            <p class="eyebrow crimson">LATEST TAKE</p>
            <h1>${escapeHtml(featured?.title || 'The Latest Wuskaloosa Report')}</h1>
            ${featured
              ? `<p style="font-size:12px;font-weight:800;letter-spacing:.1em;color:var(--muted);text-transform:uppercase;margin:0 0 16px">${formatDate(featured.date)} &nbsp;&middot;&nbsp; ${escapeHtml(featured.category)}</p>
                 ${featured.excerpt
                   ? `<p style="font-size:18px;line-height:1.55;font-style:italic;border-left:3px solid var(--crimson);padding-left:14px;margin:0 0 18px;white-space:pre-wrap;color:var(--deep)">${escapeHtml(featured.excerpt)}</p>`
                   : ''}
                 <div style="border-top:1px solid var(--line);margin-bottom:18px"></div>
                 <p style="font-size:17px;line-height:1.75;color:var(--deep);margin:0 0 22px">${escapeHtml(bodyPreview(featured.html, 420))}</p>
                 ${featuredHeadings.length >= 2
                   ? `<div style="background:#fff;border:1px solid var(--line);border-left:3px solid var(--crimson);padding:14px 18px;margin-bottom:24px">
                        <p style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:0 0 10px">In this take</p>
                        <ul style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px">
                          ${featuredHeadings.map(h => `<li style="font-size:14px;font-weight:700;color:var(--deep);padding-left:16px;position:relative"><span style="position:absolute;left:0;color:var(--crimson)">›</span>${escapeHtml(h)}</li>`).join('')}
                        </ul>
                      </div>`
                   : ''}
                 <div class="home-cta-stack">
                   <a class="button" href="${postUrl(featured)}">Read More and Download your TV Schedule <span>→</span></a>
                   <a class="leave-comment-btn" href="${postUrl(featured)}#comments">
                     <span class="leave-comment-btn__icon">💬</span>
                     <span>Leave a Comment on This Post!</span>
                     <span class="leave-comment-btn__arrow">↓</span>
                   </a>
                   ${shareFriendsBtnHTML(featured)}
                 </div>`
              : '<p style="color:var(--muted);font-size:15px;margin:10px 0">The first take drops before kickoff. Check back soon.</p>'
            }
          </div>
        </section>

        <aside class="schedule-card">
          ${(() => {
            const SEC_OPP = ['Kentucky','South Carolina','Mississippi State','Georgia','Tennessee','Texas A&M','LSU','Vanderbilt','Auburn'];
            const todayR = new Date(); todayR.setHours(0,0,0,0);
            let wins=0,losses=0,secW=0,secL=0;
            schedule.forEach(g => {
              const gd = g.gameDate ? new Date(g.gameDate) : null;
              if(gd && gd < todayR && g.result) {
                const w = g.result.startsWith('W'), l = g.result.startsWith('L');
                if(w) wins++; if(l) losses++;
                if(SEC_OPP.includes(g.opponent)) { if(w) secW++; if(l) secL++; }
              }
            });
            const today = new Date(); today.setHours(0,0,0,0);
            const weekEnd = new Date(today); weekEnd.setDate(weekEnd.getDate() + 7);
            const rows = schedule.map(game => {
              const gd = game.gameDate ? new Date(game.gameDate) : null;
              const isThisWeek = gd && gd >= today && gd <= weekEnd;
              const isPast = gd && gd < today;
              const isBye = game.home === null;
              const label = isBye ? '' : (isThisWeek ? 'THIS WEEK!' : (isPast ? (game.result || 'FINAL') : (game.time || '')));
              const cls = isThisWeek ? 'featured' : '';
              const matchup = game.home === null ? game.opponent : `${game.home ? 'vs' : 'at'} ${game.opponent}`;
              const rCls = isPast && game.result ? (game.result.startsWith('W') ? 'result-w' : game.result.startsWith('L') ? 'result-l' : '') : '';
              return `<div class="schedule-row ${cls}"><span>${game.date}</span><strong>${matchup}</strong><b class="${rCls}">${label}</b></div>`;
            }).join('');
            return `<h2>2026 Alabama Football Schedule <span class="record-badges"><span class="record-badge">${wins}-${losses}</span><span class="record-badge sec">${secW}-${secL} SEC</span></span></h2>
          <div class="schedule-list">${rows}</div>`;
          })()}
          <a class="button button-small" href="/schedule">VIEW FULL SCHEDULE</a>
        </aside>

        <section class="archive-preview">
          <div class="section-heading"><h2>LAST WEEK'S TAKES ☆</h2>${archive.length ? `<a href="/archive">VIEW ALL →</a>` : ''}</div>
          ${archive.length ? `<div class="card-grid">${archive.map(postCard).join('')}</div>` : `<p style="color:var(--muted);font-size:14px;margin:8px 0 0">Takes are coming — check back soon.</p>`}
        </section>

        <aside class="sponsor-ad" id="ad-homepage">
          <p class="eyebrow">SPONSORSHIP</p>
          <h2>Your business could be featured here.</h2>
          <p>Reach Alabama football fans with a homepage sponsorship.</p>
          <a href="mailto:${site.email}?subject=Wuskaloosa%20Report%20Sponsorship">BECOME A SPONSOR →</a>
        </aside>

      </div>
    </main>`;
}

function archivePage() {
  const emptyState = `
    <div style="text-align:center;padding:60px 0;color:var(--muted)">
      <p style="font-family:var(--marker);font-size:40px;margin:0">Coming soon.</p>
      <p style="margin:12px 0 0;font-size:15px">The takes are loading — check back before kickoff.</p>
    </div>`;

  function buildSeasonSections() {
    const byYear = {};
    posts.forEach(p => {
      const yr = p.date instanceof Date ? p.date.getFullYear() : new Date(p.date).getFullYear();
      if (!byYear[yr]) byYear[yr] = [];
      byYear[yr].push(p);
    });
    const years = Object.keys(byYear).map(Number).sort((a, b) => b - a);
    return years.map((yr, i) => {
      const count = byYear[yr].length;
      const cards = byYear[yr].map(postCard).join('');
      return '<details class="archive-year"' + (i === 0 ? ' open' : '') + '>'
        + '<summary class="archive-year-hd">'
        + yr + ' Season'
        + '<span class="archive-year-count">' + count + ' take' + (count !== 1 ? 's' : '') + '</span>'
        + '</summary>'
        + '<div class="card-grid archive-grid">' + cards + '</div>'
        + '</details>';
    }).join('');
  }

  return '<main class="page-shell inner-page">'
    + '<p class="eyebrow crimson">EVERY TAKE</p>'
    + '<h1 class="page-title">Past Takes</h1>'
    + (posts.length ? buildSeasonSections() : emptyState)
    + '</main>';
}

function schedulePage() {
  // ── All 16 SEC teams, alphabetical ──────────────────────────────────────
  // loc: 'home' | 'away' | 'neutral' | 'bye'
  const SEC = [
    { name: 'Alabama', isHome: true, games: [
      ['Sept. 5',  'East Carolina',      'home'],
      ['Sept. 12', 'Kentucky',           'away'],
      ['Sept. 19', 'Florida State',      'home'],
      ['Sept. 26', 'South Carolina',     'home'],
      ['Oct. 3',   'Mississippi State',  'away'],
      ['Oct. 10',  'Georgia',            'home'],
      ['Oct. 17',  'Tennessee',          'away'],
      ['Oct. 24',  'Texas A&M',          'home'],
      ['Oct. 31',  '',                   'bye' ],
      ['Nov. 7',   'LSU',                'away'],
      ['Nov. 14',  'Vanderbilt',         'away'],
      ['Nov. 21',  'UT-Chattanooga',     'home'],
      ['Nov. 28',  'Auburn',             'home'],
    ]},
    { name: 'Arkansas', games: [
      ['Sept. 5',  'North Alabama',      'home'],
      ['Sept. 12', 'Utah',               'away'],
      ['Sept. 19', 'Georgia',            'home'],
      ['Sept. 26', 'Tulsa',              'home'],
      ['Oct. 3',   'Texas A&M',          'away'],
      ['Oct. 10',  'Tennessee',          'home'],
      ['Oct. 17',  'Vanderbilt',         'away'],
      ['Oct. 24',  '',                   'bye' ],
      ['Oct. 31',  'Missouri',           'home'],
      ['Nov. 7',   'Auburn',             'away'],
      ['Nov. 14',  'South Carolina',     'home'],
      ['Nov. 21',  'Texas',              'away'],
      ['Nov. 28',  'LSU',                'home'],
    ]},
    { name: 'Auburn', games: [
      ['Sept. 5',  'Baylor (Atlanta)',   'neutral'],
      ['Sept. 12', 'Southern Miss',      'home'],
      ['Sept. 19', 'Florida',            'home'],
      ['Sept. 26', 'Vanderbilt',         'home'],
      ['Oct. 3',   'Tennessee',          'away'],
      ['Oct. 10',  '',                   'bye' ],
      ['Oct. 17',  'Georgia',            'away'],
      ['Oct. 24',  'LSU',                'home'],
      ['Oct. 31',  'Ole Miss',           'away'],
      ['Nov. 7',   'Arkansas',           'home'],
      ['Nov. 14',  'Mississippi State',  'away'],
      ['Nov. 21',  'Samford',            'home'],
      ['Nov. 28',  'Alabama',            'away'],
    ]},
    { name: 'Florida', games: [
      ['Sept. 5',  'Florida Atlantic',   'home'],
      ['Sept. 12', 'Campbell',           'home'],
      ['Sept. 19', 'Auburn',             'away'],
      ['Sept. 26', 'Ole Miss',           'home'],
      ['Oct. 3',   'Missouri',           'away'],
      ['Oct. 10',  'South Carolina',     'home'],
      ['Oct. 17',  'Texas',              'away'],
      ['Oct. 24',  '',                   'bye' ],
      ['Oct. 31',  'Georgia (Atlanta)',  'neutral'],
      ['Nov. 7',   'Oklahoma',           'home'],
      ['Nov. 14',  'Kentucky',           'away'],
      ['Nov. 21',  'Vanderbilt',         'home'],
      ['Nov. 28',  'Florida State',      'away'],
    ]},
    { name: 'Georgia', games: [
      ['Sept. 5',  'Tennessee State',    'home'],
      ['Sept. 12', 'Western Kentucky',   'home'],
      ['Sept. 19', 'Arkansas',           'away'],
      ['Sept. 26', 'Oklahoma',           'home'],
      ['Oct. 3',   'Vanderbilt',         'home'],
      ['Oct. 10',  'Alabama',            'away'],
      ['Oct. 17',  'Auburn',             'home'],
      ['Oct. 24',  '',                   'bye' ],
      ['Oct. 31',  'Florida (Atlanta)',  'neutral'],
      ['Nov. 7',   'Ole Miss',           'away'],
      ['Nov. 14',  'Missouri',           'home'],
      ['Nov. 21',  'South Carolina',     'away'],
      ['Nov. 28',  'Georgia Tech',       'home'],
    ]},
    { name: 'Kentucky', games: [
      ['Sept. 5',  'Youngstown State',   'home'],
      ['Sept. 12', 'Alabama',            'home'],
      ['Sept. 19', 'Texas A&M',          'away'],
      ['Sept. 26', 'South Alabama',      'home'],
      ['Oct. 3',   'South Carolina',     'away'],
      ['Oct. 10',  'LSU',                'home'],
      ['Oct. 17',  'Oklahoma',           'away'],
      ['Oct. 24',  'Vanderbilt',         'home'],
      ['Oct. 31',  '',                   'bye' ],
      ['Nov. 7',   'Tennessee',          'away'],
      ['Nov. 14',  'Florida',            'home'],
      ['Nov. 21',  'Missouri',           'away'],
      ['Nov. 28',  'Louisville',         'home'],
    ]},
    { name: 'LSU', games: [
      ['Sept. 5',  'Clemson',            'home'],
      ['Sept. 12', 'Louisiana Tech',     'home'],
      ['Sept. 19', 'Ole Miss',           'away'],
      ['Sept. 26', 'Texas A&M',          'home'],
      ['Oct. 3',   'McNeese State',      'home'],
      ['Oct. 10',  'Kentucky',           'away'],
      ['Oct. 17',  'Mississippi State',  'home'],
      ['Oct. 24',  'Auburn',             'away'],
      ['Oct. 31',  '',                   'bye' ],
      ['Nov. 7',   'Alabama',            'home'],
      ['Nov. 14',  'Texas',              'home'],
      ['Nov. 21',  'Tennessee',          'away'],
      ['Nov. 28',  'Arkansas',           'away'],
    ]},
    { name: 'Mississippi State', games: [
      ['Sept. 5',  'Louisiana-Monroe',   'home'],
      ['Sept. 12', 'Minnesota',          'away'],
      ['Sept. 19', 'South Carolina',     'away'],
      ['Sept. 26', 'Missouri',           'home'],
      ['Oct. 3',   'Alabama',            'home'],
      ['Oct. 10',  '',                   'bye' ],
      ['Oct. 17',  'LSU',                'away'],
      ['Oct. 24',  'Oklahoma',           'home'],
      ['Oct. 31',  'Texas',              'away'],
      ['Nov. 7',   'Vanderbilt',         'home'],
      ['Nov. 14',  'Auburn',             'home'],
      ['Nov. 21',  'Tennessee Tech',     'home'],
      ['Nov. 28',  'Ole Miss',           'away'],
    ]},
    { name: 'Missouri', games: [
      ['Sept. 5',  'Arkansas-Pine Bluff','home'],
      ['Sept. 12', 'Kansas',             'away'],
      ['Sept. 19', 'Troy',               'home'],
      ['Sept. 26', 'Mississippi State',  'away'],
      ['Oct. 3',   'Florida',            'home'],
      ['Oct. 10',  'Texas A&M',          'home'],
      ['Oct. 17',  'Ole Miss',           'away'],
      ['Oct. 24',  '',                   'bye' ],
      ['Oct. 31',  'Arkansas',           'away'],
      ['Nov. 7',   'Texas',              'home'],
      ['Nov. 14',  'Georgia',            'away'],
      ['Nov. 21',  'Kentucky',           'home'],
      ['Nov. 28',  'Oklahoma',           'home'],
    ]},
    { name: 'Oklahoma', games: [
      ['Sept. 5',  'UTEP',               'home'],
      ['Sept. 12', 'Michigan',           'away'],
      ['Sept. 19', 'New Mexico',         'home'],
      ['Sept. 26', 'Georgia',            'away'],
      ['Oct. 3',   '',                   'bye' ],
      ['Oct. 10',  'Texas (Dallas)',     'neutral'],
      ['Oct. 17',  'Kentucky',           'home'],
      ['Oct. 24',  'Mississippi State',  'away'],
      ['Oct. 31',  'South Carolina',     'home'],
      ['Nov. 7',   'Florida',            'away'],
      ['Nov. 14',  'Ole Miss',           'home'],
      ['Nov. 21',  'Texas A&M',          'home'],
      ['Nov. 28',  'Missouri',           'away'],
    ]},
    { name: 'Ole Miss', games: [
      ['Sept. 5',  'Louisville (Nashville)','neutral'],
      ['Sept. 12', 'Charlotte',          'home'],
      ['Sept. 19', 'LSU',                'home'],
      ['Sept. 26', 'Florida',            'away'],
      ['Oct. 3',   '',                   'bye' ],
      ['Oct. 10',  'Vanderbilt',         'away'],
      ['Oct. 17',  'Missouri',           'home'],
      ['Oct. 24',  'Texas',              'away'],
      ['Oct. 31',  'Auburn',             'home'],
      ['Nov. 7',   'Georgia',            'home'],
      ['Nov. 14',  'Oklahoma',           'away'],
      ['Nov. 21',  'Wofford',            'home'],
      ['Nov. 28',  'Mississippi State',  'home'],
    ]},
    { name: 'South Carolina', games: [
      ['Sept. 5',  'Kent State',         'home'],
      ['Sept. 12', 'Towson',             'home'],
      ['Sept. 19', 'Mississippi State',  'home'],
      ['Sept. 26', 'Alabama',            'away'],
      ['Oct. 3',   'Kentucky',           'home'],
      ['Oct. 10',  'Florida',            'away'],
      ['Oct. 17',  '',                   'bye' ],
      ['Oct. 24',  'Tennessee',          'home'],
      ['Oct. 31',  'Oklahoma',           'away'],
      ['Nov. 7',   'Texas A&M',          'home'],
      ['Nov. 14',  'Arkansas',           'away'],
      ['Nov. 21',  'Georgia',            'home'],
      ['Nov. 28',  'Clemson',            'away'],
    ]},
    { name: 'Tennessee', games: [
      ['Sept. 5',  'Furman',             'home'],
      ['Sept. 12', 'Georgia Tech',       'away'],
      ['Sept. 19', 'Kennesaw State',     'home'],
      ['Sept. 26', 'Texas',              'home'],
      ['Oct. 3',   'Auburn',             'home'],
      ['Oct. 10',  'Arkansas',           'away'],
      ['Oct. 17',  'Alabama',            'home'],
      ['Oct. 24',  'South Carolina',     'away'],
      ['Oct. 31',  '',                   'bye' ],
      ['Nov. 7',   'Kentucky',           'home'],
      ['Nov. 14',  'Texas A&M',          'away'],
      ['Nov. 21',  'LSU',                'home'],
      ['Nov. 28',  'Vanderbilt',         'away'],
    ]},
    { name: 'Texas', games: [
      ['Sept. 5',  'Texas State',        'home'],
      ['Sept. 12', 'Ohio State',         'home'],
      ['Sept. 19', 'UTSA',               'home'],
      ['Sept. 26', 'Tennessee',          'away'],
      ['Oct. 3',   '',                   'bye' ],
      ['Oct. 10',  'Oklahoma (Dallas)',  'neutral'],
      ['Oct. 17',  'Florida',            'home'],
      ['Oct. 24',  'Ole Miss',           'home'],
      ['Oct. 31',  'Mississippi State',  'home'],
      ['Nov. 7',   'Missouri',           'away'],
      ['Nov. 14',  'LSU',                'away'],
      ['Nov. 21',  'Arkansas',           'home'],
      ['Nov. 27',  'Texas A&M',          'away'],
    ]},
    { name: 'Texas A&M', games: [
      ['Sept. 5',  'Missouri State',     'home'],
      ['Sept. 12', 'Arizona State',      'home'],
      ['Sept. 19', 'Kentucky',           'home'],
      ['Sept. 26', 'LSU',                'away'],
      ['Oct. 3',   'Arkansas',           'home'],
      ['Oct. 10',  'Missouri',           'away'],
      ['Oct. 17',  'The Citadel',        'home'],
      ['Oct. 24',  'Alabama',            'away'],
      ['Oct. 31',  '',                   'bye' ],
      ['Nov. 7',   'South Carolina',     'away'],
      ['Nov. 14',  'Tennessee',          'home'],
      ['Nov. 21',  'Oklahoma',           'away'],
      ['Nov. 27',  'Texas',              'home'],
    ]},
    { name: 'Vanderbilt', games: [
      ['Sept. 5',  'Austin Peay',        'home'],
      ['Sept. 12', 'Delaware',           'home'],
      ['Sept. 19', 'NC State',           'home'],
      ['Sept. 26', 'Auburn',             'away'],
      ['Oct. 3',   'Georgia',            'away'],
      ['Oct. 10',  'Ole Miss',           'home'],
      ['Oct. 17',  'Arkansas',           'home'],
      ['Oct. 24',  'Kentucky',           'away'],
      ['Oct. 31',  '',                   'bye' ],
      ['Nov. 7',   'Mississippi State',  'away'],
      ['Nov. 14',  'Alabama',            'home'],
      ['Nov. 21',  'Florida',            'away'],
      ['Nov. 28',  'Tennessee',          'home'],
    ]},
  ];

  const gameRow = ([date, opp, loc]) => {
    if (loc === 'bye') {
      return `<div class="sgr bye"><span class="sgr-date">${date}</span><span class="sgr-opp bye-label">— Bye Week —</span><span class="sgr-loc"></span></div>`;
    }
    const label = loc === 'away' ? `<span class="sgr-at">at</span> ${opp}` : loc === 'neutral' ? `<span class="sgr-at">vs.</span> ${opp}` : opp;
    const locBadge = loc === 'home' ? '<span class="sgr-home">HOME</span>' : loc === 'neutral' ? '<span class="sgr-neutral">NEUTRAL</span>' : '<span class="sgr-away">AWAY</span>';
    return `<div class="sgr"><span class="sgr-date">${date}</span><span class="sgr-opp">${label}</span>${locBadge}</div>`;
  };

  const teamBlock = (t) => `
    <details class="sec-team"${t.isHome ? ' open' : ''}>
      <summary class="sec-team-hd">
        <span class="sec-team-name">${t.name}</span>
        <span class="sec-arrow">▼</span>
      </summary>
      <div class="sec-games">
        ${t.games.map(gameRow).join('')}
      </div>
    </details>`;

  return `

    <main class="page-shell inner-page">
      <p class="eyebrow crimson">2026 SEASON</p>
      <h1 class="page-title">SEC Schedules</h1>
      <p style="color:var(--muted);font-size:14px;margin:-28px 0 36px">All 16 SEC teams. Click any team to expand their schedule.</p>
      <div class="sec-accordion">
        ${SEC.map(teamBlock).join('')}
      </div>
    </main>`;
}

function aboutPage() {
  return `

    <main class="page-shell inner-page narrow">
      <p class="eyebrow crimson">ABOUT THE REPORT</p>
      <h1 class="page-title">Smart takes, Sassy opinions, and Some football!</h1>

      <p style="font-size:18px;line-height:1.7;margin-bottom:0">
        Jackie Wuska Wear is a native of Birmingham and resides in Tuscaloosa with her husband Jason Wear
        and four-legged children Albert, Chas, Lola and Vivvy — who often make appearances in her football commentary.
        Jackie attended The University of Alabama for undergraduate and grad school, where a few friends
        deemed the nickname <strong>"Wuskaloosa"</strong> upon her.
      </p>

      <p style="font-size:18px;line-height:1.7">
        Jackie proudly works for United Way of West Alabama. However, 12 years ago she began sharing college
        football television schedules with other avid football fans. At first, the football schedule would be
        delivered with a simple, <em>"Enjoy! RTR!"</em>
      </p>

      <p style="font-size:18px;line-height:1.7">
        But with the success of the Coach Saban Era of Alabama Football, Jackie — along with the majority of
        Alabama fans — caught a severe case of <em>"getting the big head."</em> As a result, a direct link
        may be seen between the intensity and growth in Alabama's football superiority and the increase in
        the length of Jackie's commentary in her delivery of football schedules. The delusion of grandeur
        got so out of hand that Jackie began unsuccessfully (despite championing some very pertinent campaign
        platforms) running for Homecoming Queen annually for the past eight years (and counting)…decades
        after graduating from UA.
      </p>

      <blockquote style="border-left:4px solid var(--crimson);margin:36px 0;padding:16px 24px;background:rgba(143,18,36,.05);font-family:var(--marker);font-size:26px;font-weight:400;line-height:1.3;color:var(--deep)">
        This website is both a direct result of the cockiness that has become… <span class="crimson">ALABAMA FOOTBALL</span>
        as well as an effort for Alabama fans to channel our inner Jedi so that we may play the necessary
        Jedi mind tricks to fully restore Alabama's football dominance.
      </blockquote>

      <p style="font-size:18px;line-height:1.7">
        Jackie understands some folks were not raised to love UA and tries not to judge them or their parents —
        and is actually even more appreciative of their visiting WuskaloosaReport.com, realizing the experience
        may be very much like a <em>"Eww, smell this…"</em> encounter…requiring curiosity and courage on their part.
      </p>

      <p style="font-size:18px;line-height:1.7">
        While you may not learn anything from the posts when you visit WuskaloosaReport.com, by doing so,
        you are helping fulfill Jackie's childhood dream to ensure each and every man, woman and child has
        access to the times and channels for all college football games.
      </p>

      <p style="font-size:20px;font-weight:700;margin:40px 0 48px">Thank you, enjoy and RTR!</p>

      <hr style="border:none;border-top:1px solid var(--line);margin:0 0 48px">
      <p class="eyebrow crimson">GET IN TOUCH</p>
      <p style="font-size:17px;line-height:1.7">Questions, corrections, sponsorship inquiries, or just want to argue about the offensive line? We're here for all of it.</p>
      <a class="button" href="mailto:${site.email}" style="margin-bottom:48px">EMAIL US <span>→</span></a>

    </main>`;
}

function notFoundPage() {
  return `

    <main class="page-shell inner-page narrow" style="text-align:center">
      <p class="eyebrow crimson">404</p>
      <h1 class="page-title" style="font-size:clamp(60px,10vw,120px)">OUT of Bounds.</h1>
      <p class="lead">That page ran the wrong route. Let's get you back on the field.</p>
      <a class="button" href="/" style="margin-top:28px">BACK TO THE HOME FIELD <span>→</span></a>
    </main>`;
}

// ── Comments: markup helpers ─────────────────────────────────────────────────

// Generic silhouette avatar. Swap this function's return value later to add
// rotating/custom avatars without touching anything else in the comment UI.
function avatarMarkup() {
  return `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <circle cx="20" cy="20" r="20" fill="#ded9d0"/>
    <circle cx="20" cy="16.5" r="7" fill="#fff"/>
    <path d="M5 37c1.8-10 8.5-14.5 15-14.5S33.2 27 35 37" fill="#fff"/>
  </svg>`;
}

function commentCountWords(n, upper) {
  if (upper) return `${n} ${n === 1 ? 'COMMENT' : 'COMMENTS'}`;
  return `${n} ${n === 1 ? 'Comment' : 'Comments'}`;
}

function timeAgo(ts) {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} day${day === 1 ? '' : 's'} ago`;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(ts));
}

function commentItemHTML(c, replies = []) {
  const likeWord = c.likeCount === 1 ? 'like' : 'likes';
  const isReply = !!c.parentId;
  return `<li class="comment-item${isReply ? ' is-reply' : ''}" data-id="${escapeHtml(c.id)}">
    <div class="comment-avatar">${avatarMarkup()}</div>
    <div class="comment-main">
      <p class="comment-meta"><span class="comment-name">${escapeHtml(c.name)}</span><span class="comment-time">${timeAgo(c.createdAt)}</span></p>
      <p class="comment-text">${escapeHtml(c.body)}</p>
      <div class="comment-actions">
        <button type="button" class="comment-like-btn${c.liked ? ' is-liked' : ''}" data-id="${escapeHtml(c.id)}" aria-pressed="${c.liked ? 'true' : 'false'}" aria-label="${c.liked ? 'Unlike' : 'Like'} this comment, currently ${c.likeCount} ${likeWord}">
          <span class="comment-like-icon" aria-hidden="true">${c.liked ? '♥' : '♡'}</span> Like <span class="comment-like-count">${c.likeCount}</span>
        </button>
        <button type="button" class="comment-reply-btn" data-id="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}" data-is-reply="${isReply ? '1' : ''}" aria-label="Reply to ${escapeHtml(c.name)}">Reply</button>
        ${c.isMine ? `<button type="button" class="comment-delete-btn" data-id="${escapeHtml(c.id)}" aria-label="Delete your ${isReply ? 'reply' : 'comment'}">Delete</button>` : ''}
      </div>
      ${replies.length ? `<ul class="comment-replies">${replies.map(r => commentItemHTML(r)).join('')}</ul>` : ''}
    </div>
  </li>`;
}

function commentsSectionHTML() {
  return `
    <section class="comments" id="comments" aria-labelledby="comments-heading">
      <div class="comments-inner">
        <h2 id="comments-heading" class="comments-heading">Join the Conversation</h2>
        <p class="comments-guidelines">Keep it friendly and on-topic.
          <button type="button" class="comments-rules-link" id="btn-view-rules">View Posting Rules</button>
        </p>

        <form class="comment-form" id="comment-form" novalidate>
          <label for="comment-name" class="sr-only">Name</label>
          <input type="text" id="comment-name" name="name" class="comment-name-input" placeholder="Your name" maxlength="60" autocomplete="name" required>

          <label for="comment-body" class="sr-only">Comment</label>
          <textarea id="comment-body" name="body" class="comment-body-input" rows="4" placeholder="Share your take…" maxlength="2000" aria-describedby="comment-warning" required></textarea>

          <p class="comment-warning" id="comment-warning" role="status" aria-live="polite" hidden></p>

          ${TURNSTILE_SITE_KEY ? `<div class="cf-turnstile" data-sitekey="${escapeHtml(TURNSTILE_SITE_KEY)}" data-size="compact" id="comment-turnstile"></div>` : ''}

          <div class="comment-form-actions">
            <span class="comment-status" id="comment-status" role="status" aria-live="polite"></span>
            <button type="submit" class="button button-small" id="btn-post-comment">Post Comment</button>
          </div>
        </form>

        <div class="comments-list-header">
          <p class="comments-count" id="comments-count-label">0 Comments</p>
          <div class="comments-sort" role="group" aria-label="Sort comments">
            <button type="button" class="comments-sort-btn is-active" data-sort="newest" aria-pressed="true">Newest</button>
            <span class="comments-sort-sep" aria-hidden="true">|</span>
            <button type="button" class="comments-sort-btn" data-sort="liked" aria-pressed="false">Most Liked</button>
          </div>
        </div>

        <ul class="comment-list" id="comment-list" aria-live="polite" aria-busy="true"></ul>
      </div>
    </section>

    <div class="rules-modal" id="rules-modal" role="dialog" aria-modal="true" aria-labelledby="rules-modal-heading" hidden>
      <div class="rules-modal__backdrop" id="rules-modal-backdrop"></div>
      <div class="rules-modal__panel" role="document">
        <button type="button" class="rules-modal__close" id="rules-modal-close" aria-label="Close posting rules">&times;</button>
        <h3 id="rules-modal-heading">Wuskaloosa Community Guidelines</h3>
        <p>Keep Wuskaloosa friendly, useful, and appropriate for everyone. Please don&rsquo;t post:</p>
        <ul>
          <li>Profanity or vulgar language</li>
          <li>Political discussion, partisan commentary, or ideological arguments</li>
          <li>Personal attacks or harassment</li>
          <li>Hate speech or discriminatory language</li>
          <li>Threats</li>
          <li>Sexually explicit or inappropriate content</li>
          <li>Spam, excessive links, or promotion</li>
          <li>Intentionally disruptive or inflammatory comments</li>
        </ul>
        <p>Keep comments relevant to the article, place, event, business, or topic being discussed.</p>
      </div>
    </div>`;
}

function postPage() {
  let slug = new URLSearchParams(window.location.search).get('slug');
  if (!slug) slug = window.location.pathname.replace(/^\//, '');
  const post = posts.find(item => item.slug === slug);
  if (!post) return `

    <main class="page-shell inner-page narrow">
      <p class="eyebrow crimson">404</p>
      <h1>Take not found.</h1>
      <p><a href="/archive" style="color:var(--crimson);font-weight:700">← Back</a></p>
    </main>`;

  const pdfBanner = post.schedulePdf
    ? `<a class="schedule-download" href="${escapeHtml(post.schedulePdf)}" download>
        <span class="schedule-download__icon">📄</span>
        <span>
          <strong>This Weeks Televised Football Schedule</strong>
          <span>Click to download &amp; print</span>
        </span>
        <span class="schedule-download__cta">DOWNLOAD →</span>
      </a>`
    : '';

  const shareFriendsBtn = shareFriendsBtnHTML(post);
  const shareFriendsChip = shareFriendsBtnHTML(post, true);

  return `

    <main>
      <div class="ad-slot-wrap" id="ad-post-top"></div>
      <article class="article">
        <header class="article-header">
          <p style="font-size:13px;font-weight:700;color:var(--muted);margin:0 0 20px">
            <a href="/archive" style="color:var(--crimson)">← Back</a>
          </p>
          <p class="eyebrow crimson">${escapeHtml(post.category)} &middot; ${formatDate(post.date)} &middot; <a href="#comments" class="comment-count-link" id="comment-count-top">${commentCountWords(0, true)}</a></p>
          <h1>${escapeHtml(post.title)}</h1>
          <p class="lead" style="white-space:pre-wrap">${escapeHtml(post.excerpt)}</p>
          <div class="article-actions">
            ${pdfBanner}
            <div class="article-actions__row">
              <button type="button" class="action-chip" id="reader-play" aria-label="Listen to this article" aria-pressed="false" hidden>
                <span class="action-chip__icon" id="reader-icon" aria-hidden="true">▶</span>
                <span class="action-chip__label"><span id="reader-label">Listen</span> <span class="action-chip__meta" id="reader-meta"></span></span>
              </button>
              <a class="action-chip" href="#comments" aria-label="Leave a comment on this post">
                <span class="action-chip__icon" aria-hidden="true">💬</span>
                <span class="action-chip__label"><span class="chip-long">Leave a Comment</span><span class="chip-short">Comment</span></span>
              </a>
              ${shareFriendsChip}
            </div>
            <div class="reader-panel" id="reader-panel" hidden>
              <div class="reader-panel__info">
                <span class="reader-panel__status" id="reader-title" role="status" aria-live="polite"></span>
                <div class="article-reader__track" id="reader-track"><div class="article-reader__fill" id="reader-fill"></div></div>
              </div>
              <button type="button" class="article-reader__speed" id="reader-speed" aria-label="Playback speed: 1x">1×</button>
              <button type="button" class="article-reader__stop" id="reader-stop" aria-label="Stop listening">■</button>
            </div>
          </div>
        </header>
        <div class="article-body">${post.html}</div>
        <div class="article-share-end">${shareFriendsBtn}</div>
      </article>
      ${commentsSectionHTML()}
      <div class="ad-slot-wrap ad-slot-wrap--after-comments" id="ad-post-bottom"></div>
    </main>`;
}

// Router — handles both clean URLs (/archive) and .html URLs (/archive.html)
const rawPath = window.location.pathname;
const path = rawPath.replace(/\.html$/, '');

let page = homePage();
if (path === '/archive')  page = archivePage();
if (path === '/schedule') page = schedulePage();
if (path === '/about')    page = aboutPage();
if (path === '/subscribe') page = subscribePage();
if (path === '/post')     page = postPage();
if (/^\/\d{4}\/week\d+$/.test(path)) page = postPage();
if (path === '/404')      page = notFoundPage();

document.querySelector('#app').innerHTML = page;

// Activate social embeds after injecting page HTML.
// Kept in sync with public/admin/index.html's detectEmbedKind()/restoreEmbeds() —
// same patterns, same classes/attributes — so a post looks identical in Preview
// and once published.
(function activateSocialEmbeds() {
  function detectEmbedKind(url) {
    if (/(?:twitter\.com|x\.com)\/\w+\/status\/\d+/i.test(url)) return 'twitter';
    if (/facebook\.com\/[\w.-]+\/videos\/\d+|facebook\.com\/reel\/\d+|fb\.watch\//i.test(url)) return 'fb-video';
    if (/facebook\.com\/[\w.-]+\/posts\/|facebook\.com\/permalink\.php|facebook\.com\/photo(?:\.php)?|facebook\.com\/story\.php|facebook\.com\/watch\/\?/i.test(url)) return 'fb-post';
    if (/facebook\.com\//i.test(url)) return 'fb-post';
    return null;
  }

  // Old posts were saved with the embed's class/data attributes stripped by Quill.
  // Scan every blockquote for a link we recognize and restore what's needed so
  // the right widget script can find and render it.
  document.querySelectorAll('blockquote:not(.twitter-tweet):not(.fb-video):not(.fb-post)').forEach(bq => {
    const links = [...bq.querySelectorAll('a')];
    for (const link of links) {
      const kind = detectEmbedKind(link.href);
      if (!kind) continue;
      if (kind === 'twitter') {
        bq.classList.add('twitter-tweet');
        bq.setAttribute('data-dnt', 'true');
      } else {
        bq.classList.add(kind);
        bq.setAttribute('data-href', link.href);
        bq.setAttribute('data-width', 'auto');
        bq.setAttribute('data-show-text', 'false');
      }
      break;
    }
  });

  // Twitter/X — load widgets.js if needed. Guard against a page that already has
  // window.twttr defined (shouldn't normally happen on a fresh page load, but if
  // it does, re-run the scan explicitly instead of silently doing nothing).
  if (document.querySelector('.twitter-tweet, .twitter-timeline')) {
    if (window.twttr && window.twttr.widgets) {
      window.twttr.widgets.load();
    } else {
      const s = document.createElement('script');
      s.src = 'https://platform.x.com/widgets.js';
      s.async = true;
      s.charset = 'utf-8';
      document.body.appendChild(s);
    }
  }

  // Facebook — load the XFBML SDK if any fb-video/fb-post embeds are present.
  if (document.querySelector('.fb-video, .fb-post')) {
    if (window.FB && window.FB.XFBML) {
      window.FB.XFBML.parse();
    } else {
      if (!document.getElementById('fb-root')) {
        const root = document.createElement('div');
        root.id = 'fb-root';
        document.body.insertBefore(root, document.body.firstChild);
      }
      const s = document.createElement('script');
      s.src = 'https://connect.facebook.net/en_US/sdk.js#xfbml=1&version=v19.0';
      s.async = true;
      s.defer = true;
      s.crossOrigin = 'anonymous';
      document.body.appendChild(s);
    }
  }

  upgradeVideoEmbeds();
})();

// Quill (the admin editor) rewrites ANY <iframe> pasted into a post down to its
// own bare <iframe class="ql-video" src="...">, discarding every wrapper div,
// inline style, width and height we try to attach at save time — only `src`
// survives. So embed sizing has to happen here, after the fact, reading whatever
// info is still available in that surviving src URL. Kept in sync with the same
// function in public/admin/index.html's buildPreviewDoc, so Preview matches live.
function upgradeVideoEmbeds(root) {
  (root || document).querySelectorAll('iframe.ql-video').forEach(iframe => {
    if (iframe.parentElement && iframe.parentElement.classList.contains('embed-ratio')) return; // already upgraded
    const src = iframe.getAttribute('src') || '';
    let w, h, capWidth = null;
    if (/facebook\.com\/plugins\//i.test(src)) {
      try {
        const u = new URL(src, window.location.href);
        w = parseInt(u.searchParams.get('width'), 10) || 500;
        h = parseInt(u.searchParams.get('height'), 10) || 280;
        capWidth = w; // Facebook computed this for the real video — don't stretch it bigger
      } catch (e) { return; }
    } else if (/youtube\.com\/embed\/|player\.vimeo\.com\//i.test(src)) {
      w = 16; h = 9; // standard widescreen ratio, fills the article width
    } else {
      return; // unrecognized source — leave Quill's bare default alone
    }
    const outer = document.createElement('div');
    if (capWidth) { outer.style.maxWidth = capWidth + 'px'; outer.style.margin = '1em auto'; }
    else { outer.style.margin = '1em 0'; }
    const inner = document.createElement('div');
    inner.className = 'embed-ratio';
    inner.style.position = 'relative';
    inner.style.width = '100%';
    inner.style.paddingBottom = ((h / w) * 100).toFixed(2) + '%';
    inner.style.height = '0';
    inner.style.overflow = 'hidden';
    iframe.style.position = 'absolute';
    iframe.style.top = '0';
    iframe.style.left = '0';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = '0';
    iframe.parentNode.insertBefore(outer, iframe);
    outer.appendChild(inner);
    inner.appendChild(iframe);
  });
}

// Inject newsletter bar before footer on all pages except /subscribe
if (path !== '/subscribe') {
  const footerEl = document.querySelector('.footer');
  if (footerEl) footerEl.insertAdjacentHTML('beforebegin', newsletter());
}

// Update active nav link
const _navSection = path === '/archive' ? 'archive' : path === '/schedule' ? 'schedule' : path === '/about' ? 'about' : path === '/subscribe' ? 'subscribe' : 'home';
document.querySelectorAll('#site-nav a').forEach(a => a.classList.remove('active'));
const _navActive = document.querySelector(`#site-nav a[data-nav="${_navSection}"]`);
if (_navActive) _navActive.classList.add('active');


// Mobile menu toggle
const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.site-nav');
toggle?.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') === 'true';
  toggle.setAttribute('aria-expanded', String(!open));
  nav.classList.toggle('open');
});

// Newsletter handled by Kit embed

// ── Ads — load asynchronously after page render ────────────────────────────────
async function loadAds() {
  try {
    const res = await fetch('/ads/config.json');
    if (!res.ok) return;
    const cfg = await res.json();
    const intervalMs = ((cfg.rotate && cfg.rotate.interval) || 6) * 1000;

    function resolveAds(slotKey) {
      if (cfg.library) {
        let slug = new URLSearchParams(window.location.search).get('slug');
        if (!slug) slug = window.location.pathname.replace(/^\//, '');
        const postConfig = slug ? cfg.posts?.[slug] : null;
        const field = slotKey === 'post-top' ? 'top' : slotKey === 'post-bottom' ? 'bottom' : 'homepage';
        const raw = postConfig?.[field] !== undefined
          ? postConfig[field]
          : (cfg.defaults?.[slotKey] || null);
        if (!raw) return [];
        const ids = Array.isArray(raw) ? raw : [raw];
        return ids.map(id => cfg.library[id]).filter(Boolean);
      }
      const ad = cfg[slotKey] || null;
      return ad ? [ad] : [];
    }

    function adLayerHTML(ad) {
      const openTag = ad.link
        ? `<a href="${escapeHtml(ad.link)}" target="_blank" rel="noopener sponsored">`
        : '<span>';
      const closeTag = ad.link ? '</a>' : '</span>';
      return `${openTag}<img src="${escapeHtml(ad.imageUrl)}" alt="Sponsor" loading="eager"
        onerror="this.closest('.ad-layer').style.display='none'">${closeTag}`;
    }

    // Pre-decode an ad image before making it visible
    function preloadAd(ad) {
      if (!ad || !ad.imageUrl) return Promise.resolve();
      const img = new Image();
      img.src = ad.imageUrl;
      if (img.decode) return img.decode().catch(() => {});
      return new Promise(r => { img.onload = img.onerror = r; });
    }

    // Two-layer crossfade rotator — container size NEVER changes
    function startRotation(el, ads, isRect) {
      // Label
      const label = document.createElement('p');
      label.className = 'ad-label';
      label.textContent = 'Advertisement';

      // Fixed-size rotator container
      const rotator = document.createElement('div');
      rotator.className = isRect
        ? 'ad-rotator ad-rotator--rect'
        : 'ad-rotator ad-rotator--leader';

      // Layer A (initially visible) and Layer B (hidden)
      const layerA = document.createElement('div');
      layerA.className = 'ad-layer';
      layerA.style.opacity = '1';
      layerA.innerHTML = adLayerHTML(ads[0]);

      const layerB = document.createElement('div');
      layerB.className = 'ad-layer';
      layerB.style.opacity = '0';
      layerB.innerHTML = adLayerHTML(ads[1] || ads[0]);

      rotator.appendChild(layerA);
      rotator.appendChild(layerB);
      el.innerHTML = '';
      el.appendChild(label);
      el.appendChild(rotator);

      if (ads.length < 2) return;

      let idx = 0;
      let front = 0; // 0 = A on top, 1 = B on top
      const layers = [layerA, layerB];

      async function tick() {
        idx = (idx + 1) % ads.length;
        const nextAd = ads[idx];
        const back = 1 - front;
        // Swap content into the hidden layer while it's invisible, then decode
        layers[back].innerHTML = adLayerHTML(nextAd);
        await preloadAd(nextAd);
        // Crossfade
        layers[back].style.opacity = '1';
        layers[front].style.opacity = '0';
        front = back;
      }

      // Delay rotation start until after the page has settled
      const startTimer = () => { setInterval(tick, intervalMs); };
      if (document.readyState === 'complete') {
        setTimeout(startTimer, 500);
      } else {
        window.addEventListener('load', () => setTimeout(startTimer, 500), { once: true });
      }
    }

    function injectAd(elId, slotKey) {
      const el = document.getElementById(elId);
      if (!el) return;
      const ads = resolveAds(slotKey);
      if (!ads.length) return;
      startRotation(el, ads, false);
    }

    injectAd('ad-post-top', 'post-top');
    injectAd('ad-post-bottom', 'post-bottom');

    // Homepage box
    const homeEl = document.getElementById('ad-homepage');
    if (homeEl) {
      const homeAds = resolveAds('homepage');
      if (homeAds.length) {
        homeEl.style.background = 'none';
        homeEl.style.border = '1px solid var(--line)';
        homeEl.style.padding = '0';
        homeEl.style.alignItems = 'center';
        startRotation(homeEl, homeAds, true);
      }
    }
  } catch { /* ads are non-critical — fail silently */ }
}

// ── Comments ──────────────────────────────────────────────────────────────────

function getAnonId() {
  try {
    let id = localStorage.getItem('wk_anon_id');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `anon-${Date.now()}-${Math.random().toString(16).slice(2)}`);
      localStorage.setItem('wk_anon_id', id);
    }
    return id;
  } catch {
    return `anon-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

function loadTurnstileScript() {
  if (window.__wkTurnstileLoading) return;
  window.__wkTurnstileLoading = true;
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
  s.async = true;
  s.defer = true;
  document.head.appendChild(s);
}

function getTurnstileToken() {
  const input = document.querySelector('#comment-turnstile input[name="cf-turnstile-response"]');
  return input ? input.value : '';
}

async function initComments(slug) {
  const section = document.getElementById('comments');
  if (!section) return;

  const form        = document.getElementById('comment-form');
  const nameInput   = document.getElementById('comment-name');
  const bodyInput   = document.getElementById('comment-body');
  const warningEl   = document.getElementById('comment-warning');
  const statusEl    = document.getElementById('comment-status');
  const postBtn     = document.getElementById('btn-post-comment');
  const listEl      = document.getElementById('comment-list');
  const countLabel  = document.getElementById('comments-count-label');
  const countTop    = document.getElementById('comment-count-top');
  const sortBtns    = [...document.querySelectorAll('.comments-sort-btn')];
  const rulesBtn    = document.getElementById('btn-view-rules');
  const rulesModal  = document.getElementById('rules-modal');
  const rulesClose  = document.getElementById('rules-modal-close');
  const rulesBackdrop = document.getElementById('rules-modal-backdrop');

  const anonId = getAnonId();
  let sort = 'newest';
  let lastFocused = null;

  // Prefill + remember name
  try {
    const savedName = localStorage.getItem('wk_comment_name');
    if (savedName) nameInput.value = savedName;
  } catch {}

  if (TURNSTILE_SITE_KEY) loadTurnstileScript();

  function updateCounts(n) {
    countLabel.textContent = commentCountWords(n, false);
    if (countTop) countTop.textContent = commentCountWords(n, true);
  }

  function renderList(comments) {
    if (!comments.length) {
      listEl.innerHTML = '<li class="comments-empty">No comments yet. Be the first to join the conversation.</li>';
    } else {
      // Replies sit under their parent comment, oldest first; the chosen sort only orders top-level comments.
      const ids = new Set(comments.map(c => c.id));
      const repliesByParent = {};
      const topLevel = [];
      comments.forEach(c => {
        if (c.parentId && ids.has(c.parentId)) (repliesByParent[c.parentId] = repliesByParent[c.parentId] || []).push(c);
        else topLevel.push(c);
      });
      Object.values(repliesByParent).forEach(list => list.sort((x, y) => x.createdAt - y.createdAt));
      listEl.innerHTML = topLevel.map(c => commentItemHTML(c, repliesByParent[c.id] || [])).join('');
    }
    listEl.setAttribute('aria-busy', 'false');
  }

  async function loadComments() {
    listEl.setAttribute('aria-busy', 'true');
    try {
      const params = new URLSearchParams({ slug, sort, anonId });
      const res = await fetch(`${COMMENTS_API}/api/comments?${params.toString()}`);
      if (!res.ok) throw new Error('bad response');
      const data = await res.json();
      renderList(data.comments || []);
      updateCounts(data.total || 0);
    } catch {
      listEl.innerHTML = '<li class="comments-empty">Comments couldn’t be loaded right now.</li>';
      listEl.setAttribute('aria-busy', 'false');
    }
  }

  function runModeration() {
    const result = moderate(nameInput.value, bodyInput.value);
    const bodyEmpty = bodyInput.value.trim() === '';
    if (!result.allowed && !bodyEmpty) {
      warningEl.textContent = 'Please review your comment — it may not meet Wuskaloosa’s posting rules.';
      warningEl.hidden = false;
      postBtn.disabled = true;
      postBtn.classList.add('is-disabled');
      return false;
    }
    warningEl.hidden = true;
    warningEl.textContent = '';
    postBtn.disabled = false;
    postBtn.classList.remove('is-disabled');
    return true;
  }

  nameInput.addEventListener('input', runModeration);
  bodyInput.addEventListener('input', runModeration);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = nameInput.value.trim();
    const body = bodyInput.value.trim();
    if (!name) { nameInput.focus(); return; }
    if (!body) { bodyInput.focus(); return; }
    if (!runModeration()) return;

    postBtn.disabled = true;
    postBtn.textContent = 'Posting…';
    statusEl.textContent = '';

    try {
      const res = await fetch(`${COMMENTS_API}/api/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, name, body, anonId, turnstileToken: getTurnstileToken() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        warningEl.textContent = data.error || 'Please review your comment before posting.';
        warningEl.hidden = false;
        postBtn.disabled = false;
        postBtn.textContent = 'Post Comment';
        return;
      }

      try { localStorage.setItem('wk_comment_name', name); } catch {}
      bodyInput.value = '';
      warningEl.hidden = true;
      statusEl.textContent = 'Comment posted.';
      setTimeout(() => { statusEl.textContent = ''; }, 4000);
      postBtn.disabled = false;
      postBtn.textContent = 'Post Comment';
      await loadComments();
    } catch {
      warningEl.textContent = 'Something went wrong posting your comment. Please try again.';
      warningEl.hidden = false;
      postBtn.disabled = false;
      postBtn.textContent = 'Post Comment';
    }
  });

  sortBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.sort === sort) return;
      sort = btn.dataset.sort;
      sortBtns.forEach(b => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      loadComments();
    });
  });

  // ── Replies ────────────────────────────────────────────────────────────────
  function closeReplyForm() {
    listEl.querySelectorAll('.reply-form').forEach(f => f.remove());
  }

  function openReplyForm(replyBtn) {
    closeReplyForm();
    const parentId = replyBtn.dataset.id;
    const parentName = replyBtn.dataset.name || '';
    const isReplyToReply = !!replyBtn.dataset.isReply;
    let savedName = '';
    try { savedName = localStorage.getItem('wk_comment_name') || ''; } catch {}

    const formEl = document.createElement('form');
    formEl.className = 'comment-form reply-form';
    formEl.noValidate = true;
    formEl.dataset.parentId = parentId;
    formEl.innerHTML = `
      <label class="sr-only">Name</label>
      <input type="text" class="comment-name-input" name="name" placeholder="Your name" maxlength="60" autocomplete="name" value="${escapeHtml(savedName)}" required>
      <label class="sr-only">Your reply</label>
      <textarea class="comment-body-input" name="body" rows="3" placeholder="Reply to ${escapeHtml(parentName)}…" maxlength="2000" required></textarea>
      <p class="comment-warning" role="status" aria-live="polite" hidden></p>
      <div class="comment-form-actions">
        <span class="comment-status" role="status" aria-live="polite"></span>
        <span class="reply-form-buttons">
          <button type="button" class="reply-cancel-btn">Cancel</button>
          <button type="submit" class="button button-small reply-submit-btn">Post Reply</button>
        </span>
      </div>`;

    // The form opens right under the comment that was clicked.
    replyBtn.closest('.comment-actions').insertAdjacentElement('afterend', formEl);

    const nameEl = formEl.querySelector('[name="name"]');
    const bodyEl = formEl.querySelector('[name="body"]');
    const warnEl = formEl.querySelector('.comment-warning');
    const submitEl = formEl.querySelector('.reply-submit-btn');
    if (isReplyToReply && parentName) bodyEl.value = `@${parentName} `;

    function check() {
      const result = moderate(nameEl.value, bodyEl.value);
      const empty = bodyEl.value.trim() === '';
      if (!result.allowed && !empty) {
        warnEl.textContent = 'Please review your reply — it may not meet Wuskaloosa’s posting rules.';
        warnEl.hidden = false;
        submitEl.disabled = true;
        submitEl.classList.add('is-disabled');
        return false;
      }
      warnEl.hidden = true; warnEl.textContent = '';
      submitEl.disabled = false;
      submitEl.classList.remove('is-disabled');
      return true;
    }
    nameEl.addEventListener('input', check);
    bodyEl.addEventListener('input', check);

    (savedName ? bodyEl : nameEl).focus();
    if (savedName) bodyEl.setSelectionRange(bodyEl.value.length, bodyEl.value.length);
  }

  listEl.addEventListener('click', e => {
    const replyBtn = e.target.closest('.comment-reply-btn');
    if (replyBtn) { openReplyForm(replyBtn); return; }
    if (e.target.closest('.reply-cancel-btn')) closeReplyForm();
  });

  listEl.addEventListener('submit', async e => {
    const formEl = e.target.closest('.reply-form');
    if (!formEl) return;
    e.preventDefault();
    const nameEl = formEl.querySelector('[name="name"]');
    const bodyEl = formEl.querySelector('[name="body"]');
    const warnEl = formEl.querySelector('.comment-warning');
    const submitEl = formEl.querySelector('.reply-submit-btn');
    const name = nameEl.value.trim();
    const body = bodyEl.value.trim();
    if (!name) { nameEl.focus(); return; }
    if (!body) { bodyEl.focus(); return; }
    if (!moderate(name, body).allowed) return;

    submitEl.disabled = true;
    submitEl.textContent = 'Posting…';
    try {
      // (Turnstile isn't enabled for this site; if it ever is, replies will need their own token.)
      const res = await fetch(`${COMMENTS_API}/api/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, name, body, anonId, parentId: formEl.dataset.parentId, turnstileToken: getTurnstileToken() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        warnEl.textContent = data.error || 'Please review your reply before posting.';
        warnEl.hidden = false;
        submitEl.disabled = false;
        submitEl.textContent = 'Post Reply';
        return;
      }
      try { localStorage.setItem('wk_comment_name', name); } catch {}
      await loadComments();   // re-renders the list, which also closes the reply form
    } catch {
      warnEl.textContent = 'Something went wrong posting your reply. Please try again.';
      warnEl.hidden = false;
      submitEl.disabled = false;
      submitEl.textContent = 'Post Reply';
    }
  });

  listEl.addEventListener('click', async e => {
    const btn = e.target.closest('.comment-like-btn');
    if (!btn) return;
    const id = btn.dataset.id;
    btn.disabled = true;
    try {
      const res = await fetch(`${COMMENTS_API}/api/comments/${encodeURIComponent(id)}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anonId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        btn.classList.toggle('is-liked', data.liked);
        btn.setAttribute('aria-pressed', data.liked ? 'true' : 'false');
        btn.querySelector('.comment-like-icon').textContent = data.liked ? '♥' : '♡';
        btn.querySelector('.comment-like-count').textContent = data.likeCount;
        const likeWord = data.likeCount === 1 ? 'like' : 'likes';
        btn.setAttribute('aria-label', `${data.liked ? 'Unlike' : 'Like'} this comment, currently ${data.likeCount} ${likeWord}`);
      }
    } catch { /* fail silently, button re-enables below */ }
    btn.disabled = false;
  });

  listEl.addEventListener('click', async e => {
    const btn = e.target.closest('.comment-delete-btn');
    if (!btn) return;

    // Two-click confirm (no native browser dialog) — first click arms it,
    // a second click within 4s actually deletes.
    if (!btn.classList.contains('is-confirming')) {
      btn.classList.add('is-confirming');
      btn.textContent = 'Confirm delete?';
      btn._confirmTimer = setTimeout(() => {
        btn.classList.remove('is-confirming');
        btn.textContent = 'Delete';
      }, 4000);
      return;
    }

    clearTimeout(btn._confirmTimer);
    const id = btn.dataset.id;
    btn.disabled = true;
    btn.textContent = 'Deleting…';

    try {
      const res = await fetch(`${COMMENTS_API}/api/comments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anonId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        btn.closest('.comment-item')?.remove();
        updateCounts(data.total || 0);
        if (!listEl.children.length) {
          listEl.innerHTML = '<li class="comments-empty">No comments yet. Be the first to join the conversation.</li>';
        }
      } else {
        btn.disabled = false;
        btn.classList.remove('is-confirming');
        btn.textContent = 'Delete';
        statusEl.textContent = data.error || 'Could not delete comment.';
        setTimeout(() => { statusEl.textContent = ''; }, 4000);
      }
    } catch {
      btn.disabled = false;
      btn.classList.remove('is-confirming');
      btn.textContent = 'Delete';
    }
  });

  function openRules() {
    lastFocused = document.activeElement;
    rulesModal.hidden = false;
    rulesClose.focus();
    document.addEventListener('keydown', onRulesKeydown);
  }
  function closeRules() {
    rulesModal.hidden = true;
    document.removeEventListener('keydown', onRulesKeydown);
    if (lastFocused) lastFocused.focus();
  }
  function onRulesKeydown(e) {
    if (e.key === 'Escape') closeRules();
  }
  rulesBtn?.addEventListener('click', openRules);
  rulesClose?.addEventListener('click', closeRules);
  rulesBackdrop?.addEventListener('click', closeRules);

  await loadComments();
}

// ── Article reader (listen to the article) ───────────────────────────────────
// Uses the visitor's own device voice via the browser's built-in speech synthesis:
// free, works on every post, nothing is uploaded anywhere.
function initArticleReader() {
  const panel = document.getElementById('reader-panel');
  const bodyEl = document.querySelector('.article-body');
  if (!panel || !bodyEl || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;

  const playBtn = document.getElementById('reader-play');
  const iconEl = document.getElementById('reader-icon');
  const labelEl = document.getElementById('reader-label');
  const titleEl = document.getElementById('reader-title');
  const metaEl = document.getElementById('reader-meta');
  const fillEl = document.getElementById('reader-fill');
  const speedBtn = document.getElementById('reader-speed');
  const stopBtn = document.getElementById('reader-stop');
  const synth = window.speechSynthesis;

  // Say acronyms the way a fan would.
  const SAY = [
    [/\bSEC\b/g, 'S E C'], [/\bLSU\b/gi, 'L S U'], [/\bCFP\b/g, 'C F P'], [/\bRTR\b/g, 'R T R'],
    [/\bUA\b/g, 'U A'], [/\bTV\b/g, 'T V'], [/\bBBall\b/gi, 'basketball'], [/\bvs\.?(?=\s)/gi, 'versus'],
    [/&/g, ' and '], [/\s+/g, ' '],
  ];
  const speakable = t => SAY.reduce((acc, [re, to]) => acc.replace(re, to), t).trim();

  // Build the list of things to read: the title, then each paragraph / heading / list item.
  // Embedded tweets, videos and images are skipped.
  const SKIP = '.twitter-tweet, .fb-video, .fb-post, .embed-ratio, iframe, figure, script, style';
  const blocks = [];
  const titleNode = document.querySelector('.article-header h1');
  if (titleNode) blocks.push({ el: titleNode, text: speakable(titleNode.textContent) });
  bodyEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote').forEach(el => {
    if (el.closest(SKIP) || (el.tagName === 'P' && el.closest('li, blockquote'))) return;
    if (el.tagName === 'BLOCKQUOTE' && el.querySelector('p, li')) return;
    const text = speakable(el.textContent.replace(/\u00a0/g, ' '));
    if (text.replace(/[^a-z0-9]/gi, '').length < 2) return;
    blocks.push({ el, text });
  });

  // Chrome cuts off very long utterances, so read in sentence-sized chunks.
  const chunks = [];
  blocks.forEach(b => {
    const rawSentences = b.text.match(/[^.!?…]+[.!?…]*["”’)]*\s*/g) || [b.text];
    // A single very long sentence is split at commas, then at word boundaries.
    const sentences = [];
    rawSentences.forEach(sn => {
      if (sn.length <= 220) { sentences.push(sn); return; }
      let piece = '';
      sn.split(/(?<=[,;:—–])\s+|\s+/).forEach(w => {
        if ((piece + ' ' + w).length > 200 && piece) { sentences.push(piece + ' '); piece = ''; }
        piece += (piece ? ' ' : '') + w;
      });
      if (piece) sentences.push(piece + ' ');
    });
    let cur = '';
    sentences.forEach(sn => {
      if ((cur + sn).length > 220 && cur) { chunks.push({ el: b.el, text: cur.trim() }); cur = ''; }
      cur += sn;
    });
    if (cur.trim()) chunks.push({ el: b.el, text: cur.trim() });
  });
  if (!chunks.length) return;
  const totalChars = chunks.reduce((n, c) => n + c.text.length, 0);
  const startChars = []; chunks.reduce((n, c, i) => (startChars[i] = n, n + c.text.length), 0);
  const words = chunks.reduce((n, c) => n + c.text.split(/\s+/).length, 0);

  const RATES = [1, 1.25, 1.5, 2];
  let rateIdx = 0, idx = 0, state = 'idle', session = 0, activeEl = null, voice = null;

  const minutes = () => Math.max(1, Math.round(words / (165 * RATES[rateIdx])));
  function updateMeta() {
    metaEl.textContent = state === 'idle' ? `· ${minutes()} min` : '';
  }

  function pickVoice() {
    const all = synth.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang));
    if (!all.length) return null;
    const score = v => {
      let n = 0;
      if (/^en[-_]US/i.test(v.lang)) n += 4;
      if (/premium|enhanced|natural|neural/i.test(v.name)) n += 6;
      if (/samantha|ava|allison|aaron|nicky|evan|google us english|aria|jenny|guy|zira/i.test(v.name)) n += 3;
      if (v.localService) n += 1;
      if (/novelty|whisper|bells|boing|bad news|good news|cellos|organ|zarvox|trinoids|albert|junior|ralph|fred/i.test(v.name)) n -= 20;
      return n;
    };
    return all.sort((a, b) => score(b) - score(a))[0];
  }
  synth.addEventListener && synth.addEventListener('voiceschanged', () => { voice = pickVoice(); });

  function setActive(el) {
    if (activeEl === el) return;
    activeEl?.classList.remove('reader-active');
    activeEl = el;
    activeEl?.classList.add('reader-active');
  }

  function render() {
    const playing = state === 'playing';
    iconEl.textContent = playing ? '❚❚' : '▶';
    labelEl.textContent = playing ? 'Pause' : state === 'paused' ? 'Resume' : 'Listen';
    playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    playBtn.setAttribute('aria-label', playing ? 'Pause' : state === 'paused' ? 'Resume listening' : 'Listen to this article');
    panel.hidden = state === 'idle';
    titleEl.textContent = `${playing ? 'Reading aloud…' : 'Paused'} · ≈ ${minutes()} min · ${RATES[rateIdx]}×`;
    speedBtn.textContent = `${RATES[rateIdx]}×`;
    speedBtn.setAttribute('aria-label', `Playback speed: ${RATES[rateIdx]}x. Click to change.`);
    updateMeta();
  }

  function setProgress(charsIntoChunk = 0) {
    const done = (startChars[idx] || 0) + Math.min(charsIntoChunk, chunks[idx]?.text.length || 0);
    fillEl.style.width = `${Math.min(100, (done / totalChars) * 100).toFixed(1)}%`;
  }

  function speakCurrent() {
    const my = ++session;
    synth.cancel();
    setTimeout(() => {
      if (my !== session) return;
      if (idx >= chunks.length) { finish(); return; }
      const chunk = chunks[idx];
      const u = new SpeechSynthesisUtterance(chunk.text);
      if (!voice) voice = pickVoice();
      if (voice) u.voice = voice;
      u.lang = (voice && voice.lang) || 'en-US';
      u.rate = RATES[rateIdx];
      u.onstart = () => { if (my === session) { setActive(chunk.el); setProgress(0); } };
      u.onboundary = e => { if (my === session && typeof e.charIndex === 'number') setProgress(e.charIndex); };
      u.onend = () => { if (my !== session) return; idx++; if (idx >= chunks.length) finish(); else speakCurrent(); };
      u.onerror = e => {
        if (my !== session || e.error === 'interrupted' || e.error === 'canceled') return;
        idx++; if (idx >= chunks.length) finish(); else speakCurrent();
      };
      window.__wkReaderUtterance = u;   // keep a reference — some browsers drop it mid-sentence otherwise
      synth.speak(u);
    }, 40);
  }

  function finish() {
    session++; state = 'idle'; idx = 0; synth.cancel();
    setActive(null); fillEl.style.width = '0%'; render();
  }

  playBtn.addEventListener('click', () => {
    if (state === 'playing') {
      // Pause = stop speaking and remember where we were (works the same in every browser).
      session++; synth.cancel(); state = 'paused'; render();
    } else {
      state = 'playing'; render(); speakCurrent();
    }
  });
  stopBtn.addEventListener('click', finish);
  speedBtn.addEventListener('click', () => {
    rateIdx = (rateIdx + 1) % RATES.length;
    render();
    if (state === 'playing') speakCurrent();
  });
  window.addEventListener('pagehide', () => { session++; synth.cancel(); });

  voice = pickVoice();
  render();
  playBtn.hidden = false;
}

loadAds();

if (path === '/post' || /^\/\d{4}\/week\d+$/.test(path)) {
  let commentSlug = new URLSearchParams(window.location.search).get('slug');
  if (!commentSlug) commentSlug = window.location.pathname.replace(/^\//, '');
  initComments(commentSlug);
  initArticleReader();
}
