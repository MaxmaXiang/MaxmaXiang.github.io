const fs = require('node:fs');
const crypto = require('node:crypto');
const { chromium, devices } = require('playwright');
const { load } = require('cheerio');
const manifest = JSON.parse(fs.readFileSync('qa-manifest/manifest.json', 'utf8'));
const dir = 'qa-report';
fs.mkdirSync(dir, {recursive:true});
const normalize = text => text.normalize('NFKC').replace(/\s+/g, ' ').trim();
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const report = {commit:manifest.commit, origin:manifest.origin, changedPaths:manifest.changedPaths, startedAt:new Date().toISOString(), pages:[]};
const profiles = [
  ['desktop', {viewport:{width:1440,height:900}, deviceScaleFactor:1}],
  ['mobile', {...devices['iPhone 13'], defaultBrowserType:undefined}]
];
function firstParty(url) {
  try {return new URL(url).origin === manifest.origin;} catch {return false;}
}
async function check(browser, entry, index, name, profile) {
  const result = {url:entry.url, source:entry.source, reason:entry.reason, profile:name, errors:[], warnings:[], images:[], jsErrors:[], consoleErrors:[], failedRequests:[], screenshot:null};
  report.pages.push(result);
  const context = await browser.newContext({...profile, serviceWorkers:'block'});
  const page = await context.newPage();
  page.on('pageerror', e => result.jsErrors.push(e.message));
  page.on('console', m => {if(m.type()==='error') result.consoleErrors.push({message:m.text(),url:m.location().url});});
  page.on('requestfailed', req => {if(req.failure()?.errorText !== 'net::ERR_ABORTED') result.failedRequests.push({url:req.url(),type:req.resourceType(),error:req.failure()?.errorText});});
  page.on('response', r => {if(r.status()>=400) result.failedRequests.push({url:r.url(),type:r.request().resourceType(),status:r.status()});});
  try {
    const response = await page.goto(entry.url, {waitUntil:'domcontentloaded',timeout:45000});
    result.httpStatus = response?.status();
    if (!response || !response.ok()) throw Error('HTTP navigation failed: '+result.httpStatus);
    if (new URL(page.url()).origin !== manifest.origin) throw Error('Unexpected redirect: '+page.url());
    const actual = await response.body();
    result.htmlHashMatches = hash(actual) === entry.sha256;
    if (!result.htmlHashMatches) result.errors.push('Published HTML differs from build artifact (SHA-256)');
    const raw = load(actual.toString('utf8'));
    result.title = await page.title();
    if (entry.source) {
      const title = normalize(entry.title || '');
      const heading = normalize(raw('#post-info .post-title, h1.post-title').first().text());
      result.titleMatches = !!title && (heading === title || normalize(result.title).includes(title));
      if (!result.titleMatches) result.errors.push('Article title mismatch: '+entry.title);
      const article = page.locator('#article-container');
      await article.waitFor({state:'visible',timeout:15000});
      result.articleTextLength = normalize(await article.innerText()).length;
      if (!result.articleTextLength && entry.bodySamples.length) result.errors.push('Article body empty');
      const text = normalize(await article.evaluate(e => {
        const copy=e.cloneNode(true);
        copy.querySelectorAll('script,style,.MathJax,math,mjx-container,.katex,pre,code,.headerlink').forEach(n=>n.remove());
        return copy.textContent;
      }));
      result.bodySamples = entry.bodySamples.map(s=>({text:s,found:text.includes(s)}));
      if (result.bodySamples.some(s=>!s.found)) result.warnings.push('Rendered DOM text differs from static sample (e.g. math or theme transformation); inspect report');
      result.articleImageCount = raw('#article-container img').length;
      if (result.articleImageCount !== entry.expectedImages) result.errors.push('Article image markup count differs from build');
    }
    // Trigger native and theme lazy loading by traversing actual rendered page.
    const imgs = page.locator('img');
    const count = await imgs.count();
    for (let i=0;i<count;i++) {
      const img=imgs.nth(i);
      try { if(await img.isVisible()) await img.scrollIntoViewIfNeeded({timeout:1500}); } catch {}
    }
    await page.evaluate(async () => {
      const visible = [...document.images].filter(i=>i.getClientRects().length);
      await Promise.race([Promise.allSettled(visible.map(i=>i.decode())),new Promise(r=>setTimeout(r,6000))]);
    });
    result.images = await page.evaluate(() => [...document.images].map(i=>({
      url:i.currentSrc || i.src, lazySource:i.dataset.lazySrc || i.dataset.src || null,
      alt:i.alt, visible:!!i.getClientRects().length, complete:i.complete, width:i.naturalWidth,
      height:i.naturalHeight, article:!!i.closest('#article-container')
    })));
    for (const img of result.images) {
      if (!img.visible) continue;
      const pending=img.lazySource && !img.url?.includes(img.lazySource) && /data:image|loading|placeholder/i.test(img.url||'');
      if (!img.complete || !img.width || pending) {
        const url=img.lazySource ? new URL(img.lazySource,entry.url).href : img.url;
        const message='Broken or unresolved visible image: '+(url||img.alt);
        if(firstParty(url)) result.errors.push(message); else result.warnings.push(message);
      }
    }
    await page.evaluate(()=>window.scrollTo(0,0));
    const shot=String(index).padStart(3,'0')+'-'+name+'.png';
    await page.screenshot({path:dir+'/'+shot,fullPage:true,animations:'disabled',timeout:30000});
    result.screenshot=shot;
  } catch(e) {
    result.errors.push(String(e.message||e));
    try {const shot=String(index).padStart(3,'0')+'-'+name+'-failure.png';await page.screenshot({path:dir+'/'+shot,timeout:10000});result.screenshot=shot;}catch{}
  } finally {
    if(result.jsErrors.length) result.errors.push(...result.jsErrors.map(x=>'Uncaught JS: '+x));
    for(const r of result.failedRequests) {
      const msg='Resource '+(r.status||r.error)+' '+r.type+' '+r.url;
      if(firstParty(r.url)&&['document','script','stylesheet','image'].includes(r.type)) result.errors.push(msg);
      else result.warnings.push(msg);
    }
    for(const e of result.consoleErrors) result.warnings.push('Console error: '+e.message);
    result.errors=[...new Set(result.errors)];
    result.warnings=[...new Set(result.warnings)];
    result.status=result.errors.length?'FAIL':result.warnings.length?'WARN':'PASS';
    console.log(JSON.stringify({profile:name,source:entry.source,url:entry.url,reason:entry.reason,status:result.status,hash:result.htmlHashMatches,images:result.images.length,jsErrors:result.jsErrors,errors:result.errors,warnings:result.warnings}));
    await context.close();
  }
}
function writeReport() {
  report.finishedAt=new Date().toISOString();
  report.summary={passed:report.pages.filter(p=>p.status==='PASS').length,warnings:report.pages.filter(p=>p.status==='WARN').length,failed:report.pages.filter(p=>p.status==='FAIL').length};
  fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
  const escape = s=>String(s??'').replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
  let md='# Hexo live browser acceptance\n\nCommit: '+report.commit+'\n\nChanged articles: '+manifest.changedPaths.length+'\n\nPassed: '+report.summary.passed+' / Warnings: '+report.summary.warnings+' / Failed: '+report.summary.failed+'\n\n| Page | Profile | Result | HTML hash | Images | JS errors | Screenshot |\n|---|---|---|---|---:|---:|---|\n';
  for(const p of report.pages) md+='| '+escape(p.source||p.url)+' | '+p.profile+' | '+p.status+' | '+(p.htmlHashMatches?'match':'not verified')+' | '+p.images.length+' | '+p.jsErrors.length+' | '+(p.screenshot?'['+p.screenshot+']('+p.screenshot+')':'none')+' |\n';
  for(const p of report.pages) if(p.errors.length||p.warnings.length) md+='\n## '+escape(p.source||p.url)+' — '+p.profile+'\n'+[...p.errors.map(s=>'- ERROR: '+escape(s)),...p.warnings.map(s=>'- WARN: '+escape(s))].join('\n')+'\n';
  if(report.fatal) md+='\nFatal: '+escape(report.fatal)+'\n';
  fs.writeFileSync(dir+'/report.md',md);
  if(process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,md);
  console.log('QA SUMMARY '+JSON.stringify(report.summary));
}
(async()=>{
  let browser;
  try {
    browser=await chromium.launch();
    for(let i=0;i<manifest.entries.length;i++) {
      for(const [name,profile] of profiles) await check(browser,manifest.entries[i],i,name,profile);
    }
  }catch(e){report.fatal=String(e.stack||e);console.error(e);}
  finally{if(browser)await browser.close();writeReport();}
  if(report.fatal||report.summary.failed||report.pages.length!==manifest.entries.length*profiles.length)process.exitCode=1;
})();
