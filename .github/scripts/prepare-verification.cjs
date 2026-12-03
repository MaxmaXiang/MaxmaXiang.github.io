const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const Hexo = require('hexo');
const { load } = require('cheerio');

const root = process.cwd();
const origin = 'https://mxblog.tech';
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const normalize = text => text.normalize('NFKC').replace(/\s+/g, ' ').trim();
function changedPaths() {
  if (process.env.GITHUB_EVENT_NAME !== 'push') return [];
  const before = process.env.BEFORE_SHA;
  const head = process.env.GITHUB_SHA;
  if (!before || /^0+$/.test(before)) {
    return execFileSync('git', ['ls-files', '-z', 'source/_posts/']).toString().split('\0').filter(Boolean);
  }
  return execFileSync('git', ['diff', '--no-renames', '--name-only', '--diff-filter=ACMRT', '-z', before, head, '--', 'source/_posts/']).toString().split('\0').filter(Boolean);
}
function outputFile(route) {
  let rel = route.replace(/^\/+/, '');
  if (rel.endsWith('/') || !rel) rel += 'index.html';
  const candidates = [rel];
  try { candidates.push(decodeURI(rel)); } catch {}
  for (const candidate of candidates) {
    const full = path.resolve(root, 'public', candidate);
    if (!full.startsWith(path.resolve(root, 'public') + path.sep)) throw Error('Unsafe route: ' + route);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  }
  throw Error('Generated HTML missing: ' + route);
}
function inspect(route, source, title, reason) {
  const file = outputFile(route);
  const html = fs.readFileSync(file);
  const $ = load(html);
  const article = $('#article-container');
  if (source && !article.length) throw Error('Missing article container: ' + source);
  const snippets = article.find('p,h2,h3,h4,li').map((_, e) => {
    const node = $(e).clone();
    node.find('script,style,.MathJax,math,mjx-container,.katex,pre,code,.headerlink').remove();
    return normalize(node.text());
  }).get().filter(s => s.length >= 15);
  const samples = [...new Set([snippets[0], snippets[Math.floor(snippets.length / 2)], snippets.at(-1)].filter(Boolean))].map(s => s.slice(0, 100));
  return { route, url: new URL(route.replace(/^\/+/, ''), origin + '/').href, source, title, reason, sha256: sha256(html), bodySamples: samples, expectedImages: article.find('img').length };
}
async function main() {
  const hexo = new Hexo(root, { silent: true });
  await hexo.init();
  try {
    // Load the actual Hexo post model; the routes and output HTML come from the existing build.
    await hexo.load();
    const posts = hexo.locals.get('posts').toArray().sort((a,b) => +b.date - +a.date);
    const paths = changedPaths().filter(p => /\.(md|markdown)$/i.test(p));
    const mapped = new Map(posts.map(p => ['source/' + p.source.replace(/^\/+/, ''), p]));
    const missing = paths.filter(p => !mapped.has(p));
    if (missing.length) throw Error('Changed posts not in Hexo output: ' + missing.join(', '));
    const entries = [inspect('/', null, null, 'homepage')];
    for (const p of paths) {
      const post = mapped.get(p);
      entries.push(inspect(post.path, p, post.title, 'changed-post'));
    }
    if (!paths.length) {
      if (!posts.length) throw Error('No published posts for smoke test');
      const latest = posts[0];
      entries.push(inspect(latest.path, 'source/' + latest.source, latest.title, 'smoke-latest'));
      for (const post of posts) {
        const entry = inspect(post.path, 'source/' + post.source, post.title, 'smoke-image');
        if (entry.expectedImages && entry.source !== entries[1].source) { entries.push(entry); break; }
      }
    }
    const manifest = { commit: process.env.GITHUB_SHA, origin, changedPaths: paths, entries };
    fs.mkdirSync('qa-manifest', {recursive: true});
    fs.writeFileSync('qa-manifest/manifest.json', JSON.stringify(manifest, null, 2));
    console.log('QA manifest:', JSON.stringify(entries.map(e => ({source:e.source, url:e.url, reason:e.reason, images:e.expectedImages}))));
  } finally { await hexo.exit(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
