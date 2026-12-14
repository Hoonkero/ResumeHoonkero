// Check the public build only. No account data or saved browser session is used.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const site = 'https://hoonkero.github.io/ResumeHoonkero/';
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
  check(".skills", ".skills-copy, .skill-phrase");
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
  await page.goto(site, {waitUntil:'load',timeout:30000});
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
  for(const [width,height] of [[390,844],[1152,720],[320,568],[844,390],[768,1024]]) {
    await page.setViewportSize({width,height});
    await key('Home');
    for (const id of ['home','documents','skills','projects','experience','contacts']) {
      if (id!=='home') await key('ArrowDown');
      await page.waitForSelector('#'+id+'.active');
      const capture = name => preview(page, width+'-'+name);
      if ((width===390 && id!=='documents') || width===1152 || ['home','projects','experience'].includes(id)) await capture(id);
      const action = '#'+id+' button[data-action]';
      if (await page.locator(action).count()===0) continue;
      await click(action);
      const checkDialog = async (label) => {
        await page.waitForSelector('dialog[open]');
        const over = await page.locator('dialog').evaluate(el=>el.scrollWidth-el.clientWidth);
        if(over>1) issues.push([width,label,over]);
      };
      await checkDialog(id);
      if(width===390) await capture(id+'-list');
      if(id==='projects') assert.equal(await page.locator('dialog .project-row').count(),11);
      if(id==='documents'||id==='experience') {
        const rows = page.locator('dialog '+(id==='documents'?'.list-item':'.team-list-item'));
        const count = await rows.count();
        assert.equal(count, id==='documents'?3:5);
        for(let i=0;i<count;i++) {
          await rows.nth(i).click();
          await settle();
          await checkDialog(id+i);
          if(id==='experience') {
            const img = page.locator('dialog .team-photo img');
            assert.ok(await img.evaluate(el=>el.naturalWidth>0));
            if (width===390) console.log('PHOTO', i, await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]));
          }
          if (width===390 || (width===1152 && i===0) || (width===320 && i===3)) await capture(id+'-'+i);
          if (i===0) await key('Escape'); else await click('.detail-back');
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
  console.log('REPORT',JSON.stringify(issues));
  assert.equal(issues.length,0);
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try { await run(browser); } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
