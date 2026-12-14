// Check either a local copy of the site or the public build. No account data or saved browser session is used.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const site = process.env.PREVIEW_URL || 'https://hoonkero.github.io/ResumeHoonkero/';
const sizes = [[320,568],[320,720],[360,640],[360,800],[375,667],[390,844],[414,896],[430,932],[540,720],[768,1024],[820,1180],[1024,768],[1280,720],[1366,768],[1440,900],[1710,809],[844,390],[667,375],[640,360],[896,414],[850,560],[900,600],[1024,600],[960,730],[768,740],[851,1100]];
const issues = [];

function measure() {
  const box = el => el.getBoundingClientRect();
  const out = [];
  function check(container, selector) {
    const parent = document.querySelector(container);
    const p = box(parent);
    let loss = 0;
    for (const el of parent.querySelectorAll(selector)) {
      if (!el.offsetWidth || el.matches('.role-probe,.phrase-probe') || getComputedStyle(el).visibility === 'hidden') continue;
      const r = box(el);
      loss = Math.max(loss, r.right - p.right, p.left - r.left, r.bottom - p.bottom, p.top - r.top);
    }
    if (loss > 2) out.push([selector, Math.ceil(loss)]);
  }
  check(".intro", ".intro-copy, .intro-links, h1, [data-intro]");
  check(".role", "[data-role]");
  check(".tile-skills", ".tile-tags, .skill-tag");
  check(".tile-projects", ".tile-project-names span");
  check(".projects", ".project-inner, .project-link, .project-actions, .project-row");
  check(".contacts", ".contact-inner, .sitemap, .contact-card");
  check(".skills", ".skills-copy, #skills-title, #skills-title .skill-phrase-top>span, #skills-title .skill-phrase-bottom>span");
  check(".tile-documents", ".tile-label,.tile-papers img");
  const title = box(document.querySelector('.tile-documents .tile-label'));
  for(const sheet of document.querySelectorAll('.tile-papers img')){
    if(box(sheet).top < title.bottom) out.push(['tile overlap',title.bottom-box(sheet).top]);
  }
  for (const el of document.querySelectorAll('#skills-title .skill-phrase-top, #skills-title .skill-phrase-bottom')) {
    if (el.scrollWidth>el.clientWidth+6) out.push(['skill text',el.scrollWidth-el.clientWidth]);
  }
  check(".teams", ".team-copy, .team-logo img, .team-wordmark");
  const logos = [...document.querySelectorAll('.team-field button')].filter(el=>el.offsetWidth);
  for (const [i,el] of logos.entries()) {
    const r = box(el);
    const b = box(document.querySelector('.team-copy button'));
    if (r.top < b.bottom && r.bottom > b.top && r.left < b.right && r.right > b.left) out.push(['button overlap', i]);
  }
  return out;
}

async function preview(page, name) {
  // A small JPEG preview in the CI log keeps the review independent of external hosting.
  const data = (await page.screenshot({type:'jpeg', quality:63, scale:'css'})).toString('base64');
  for (const chunk of data.match(/.{1,4096}/g)) console.log('PREVIEW ' + name + ' ' + chunk);
}

async function run(browser) {
  const page = await browser.newPage({reducedMotion:'reduce', locale:'ru-RU'});
  page.setDefaultTimeout(7500);
  page.on('pageerror', err => issues.push(err.message));
  page.on('response', r => {if (r.status()>=400) issues.push([r.status(),r.url()])});
  const res = await page.goto(site, {waitUntil:'load',timeout:30000});
  assert.equal(res.status(),200);
  if (!process.env.PREVIEW_URL) {
    // Match the live HTML and all versioned scripts against this build.
    const fs = require('node:fs');
    assert.equal((await res.body()).equals(fs.readFileSync('dist/index.html')), true, 'HTML version');
    for (const filename of ['styles.css','main.js','resume-data.js']) {
      const url = await page.evaluate(f=>performance.getEntriesByType('resource').find(e=>e.name.includes('/'+f+'?v='))?.name, filename);
      assert.ok(url && url.startsWith(site));
      const asset = await page.request.get(url);
      assert.equal(asset.status(),200);
      assert.equal((await asset.body()).equals(fs.readFileSync('dist/'+filename)),true, filename+' version');
    }
    const files = fs.readdirSync('dist/media/documents', {recursive:true}).filter(p=>p.endsWith('.webp'));
    assert.equal(files.length,8);
    await Promise.all(files.map(async file=>{
      const asset = await page.request.get(site+'media/documents/'+file);
      assert.equal(asset.status(),200);
      assert.ok((await asset.body()).equals(fs.readFileSync('dist/media/documents/'+file)), file);
    }));
    console.log("VERSIONS live assets and 8 document pages match");
    const demo = await page.request.get('https://hoonkero.github.io/timetable-kiosk/', {timeout:14000});
    console.log('DEMO',demo.status());
    if(demo.status()===404) issues.push('demo missing');
  }
  await page.waitForSelector('body.ready');
  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img=>img.decode()));
    await new Promise(resolve=>requestAnimationFrame(()=> requestAnimationFrame(resolve)));
  });
  const click = async selector => {await page.locator(selector).click();await settle()};
  const key = async k => {await page.keyboard.press(k);await settle()};
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await settle();
    const result = await page.evaluate(measure);
    console.log("SIZE",width,height,JSON.stringify(result));
    if (result.length) issues.push([width,height,result]);
  }
  for(const [width,height] of [[390,844],[1152,720],[320,568],[844,390],[768,1024],[640,360],[360,800]]) {
    await page.setViewportSize({width,height});
    await key('Home');
    for (const id of ['home','documents','skills','projects','experience','contacts']) {
      if (id!=='home') await key('ArrowDown');
      await page.waitForSelector('#'+id+'.active');
      const capture = name => preview(page, width+'-'+name);
      if (['home','documents'].includes(id) && [320,390,1152,844].includes(width)) await capture(id);
      const action = '#'+id+' button[data-action]';
      if (await page.locator(action).count()===0) continue;
      await click(action);
      const checkDialog = async (label) => {
        await page.waitForSelector('dialog[open]');
        const over = await page.locator('dialog').evaluate(el=>el.scrollWidth-el.clientWidth);
        if(over>1) issues.push([width,label,over]);
      };
      await checkDialog(id);
      if([390,1152].includes(width) && id==='documents') await capture(id+'-list');
      if(id==='projects') assert.equal(await page.locator('dialog .project-row').count(),11);
      if(id==='documents'||id==='experience') {
        const rows = page.locator('dialog '+(id==='documents'?'.list-item':'.team-list-item'));
        const count = await rows.count();
        assert.equal(count, id==='documents'?7:5);
        for(let i=0;i<count;i++) {
          await rows.nth(i).click();
          await settle();
          await checkDialog(id+i);
          if(id==='experience') {
            const img = page.locator('dialog .team-photo img');
            assert.ok(await img.evaluate(el=>el.naturalWidth>0));
            if (width===390) console.log('PHOTO', i, await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]));
          }
          if(id==='documents') {
            assert.equal(await page.locator('.document-sheet img').count(), i===1?2:1);
            const issuesHere=await page.evaluate(()=>{
              const r=el=>el.getBoundingClientRect();
              const bar=document.querySelector('.detail-bar');
              const b=r(bar), c=document.querySelector('.document-caption'), cap=r(c);
              const nav=r(document.querySelector('.document-nav'));
              const out=[];
              if(nav.left < r(document.querySelector('.detail-back')).right || nav.right>r(document.querySelector('.detail-close')).left)out.push('nav');
              if(c.scrollHeight>c.clientHeight+3)out.push(['caption',c.scrollHeight-c.clientHeight]);
              for(const el of document.querySelectorAll('.document-sheet img')) {
                const f=r(el);
                if(f.top<b.bottom-1||f.bottom>cap.top+1||!el.naturalWidth||f.left<0||f.right>innerWidth)out.push(['sheet',f.top,f.bottom]);
              }
              return out;
            });
            if(issuesHere.length) issues.push(['document',width,i,issuesHere]);
            if((width===390 && [0,1,2].includes(i)) || (width===1152 && [0,1,5].includes(i)) ||
              (width===320 && [0,3].includes(i)) || (width===844 && [0,1].includes(i)) || (width===640 && [0,3].includes(i)) || (width===360 && i===3)) await capture(id+'-'+i);
            if(i===0) {
              await click('[data-step="1"]');
              assert.equal(await page.locator('.document-sheet img').count(),2);
              await key('ArrowLeft');
              assert.equal(await page.locator('.document-sheet img').count(),1);
            }
          }
          if (i!==1) await key('Escape'); else await click('.detail-back');
          if (!(await rows.first().isVisible())) {
            issues.push(['back',width,id,i]);
            if(await page.locator('dialog[open]').count()) await click('.detail-close');
            await click(action);
          }
        }
      }
      await click('.detail-close');
      await page.waitForSelector('dialog',{state:'hidden'});
    }
    console.log('PANELS', width, 'OK');
  }
  await page.setViewportSize({width:390,height:844});
  await key('Home');
  await page.emulateMedia({reducedMotion:'no-preference'});
  for(let i=0;i<4;i++){
    const current=await page.locator('[data-role]').textContent();
    await page.waitForFunction(role=>document.querySelector('[data-role]').textContent!==role,current);
    await page.waitForTimeout(270);
    const result = await page.evaluate(measure);
    if(result.length) issues.push(['role',i,result]);
    console.log('ROLE',i,JSON.stringify(result));
    if(i===0) await preview(page,'390-role');
  }
  await page.mouse.move(195,440);
  await page.mouse.wheel(0,200);
  await page.waitForSelector('#documents.active');
  await page.waitForTimeout(1050);
  await page.locator('[data-action="document-list"]').click();
  await key('Escape');
  await page.waitForSelector('dialog',{state:'hidden'});
  await key('End');
  await page.waitForSelector('#contacts.active');
  await page.waitForFunction(()=>Math.abs(document.querySelector('#contacts').getBoundingClientRect().top)<1);
  await page.locator('.sitemap a[href="#home"]').click();
  await page.waitForSelector('#home.active');
  await page.waitForFunction(()=>Math.abs(document.querySelector('#home').getBoundingClientRect().top)<1);
  await page.locator('.intro-links [href="#experience"]').click();
  await page.waitForFunction(()=>Math.abs(document.querySelector('#experience').getBoundingClientRect().top)<1);
  await preview(page,'390-flying');
  await page.locator('[data-action="team-list"]').click();
  await key('Escape');
  await page.waitForSelector('dialog',{state:'hidden'});
  await page.setViewportSize({width:1152,height:720});
  await key('Home');
  await page.waitForFunction(()=>Math.abs(document.querySelector('#home').getBoundingClientRect().top)<1);
  const papers=page.locator('.tile-documents');
  await papers.hover();
  await page.waitForTimeout(600);
  await preview(page,'hover');
  const getCorners = () => papers.locator('img').evaluateAll(imgs=>imgs.map(img=>{
    const b=img.getBoundingClientRect();return [b.x,b.y,b.width,b.height];
  }));
  const before=await getCorners();
  await papers.hover({position:{x:12,y:14}});
  await page.waitForTimeout(500);
  assert.deepEqual(await getCorners(),before);
  console.log("STABLE home documents");
  await papers.click();
  await page.waitForFunction(()=>Math.abs(document.querySelector('#documents').getBoundingClientRect().top)<1);
  await preview(page,'gallery');
  await click('[data-action="document-list"]');
  await click('[data-document="0"].list-item');
  await key('ArrowLeft');
  assert.match(await page.locator('#detail-title').textContent(),/Основное общее/);
  await key('Escape');
  await click('.detail-close');
  console.log('REPORT',JSON.stringify(issues));
  assert.equal(issues.length,0);
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try { await run(browser); } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
