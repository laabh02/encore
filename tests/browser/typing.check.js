async(page)=>{
  const errors=[];const capture=error=>errors.push(error.message);page.on('pageerror',capture);
  const checks=[];const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
  try{
    await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto('http://127.0.0.1:5173/');
    await page.evaluate(()=>{sessionStorage.removeItem('encore-studio-entered');localStorage.removeItem('encore-studio-settings-v1');});
    await page.reload();await page.getByRole('button',{name:'Start',exact:true}).click();await page.locator('.studio-phase-ready').waitFor();
    const html=await (await page.request.get('http://127.0.0.1:5173/')).text();
    check('server renders the same initial readiness attribute',html.includes('data-studio-ready="false"'));
    check('server and client both contain the settings navigation',html.includes('class="nav-settings"')&&await page.locator('.nav-settings').count()===1);
    const heading=page.locator('[data-typing-id="story-title"]');
    check('heading is waiting before it scrolls into view',await heading.getAttribute('data-typing-state')==='waiting');
    await heading.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>{const h=document.querySelector('[data-typing-id="story-title"]');const n=h.querySelectorAll('.typing-glyph.is-visible').length;return h.dataset.typingState==='typing'&&n>0&&n<h.querySelectorAll('.typing-glyph').length;});
    check('heading reveals some letters while later letters remain hidden',true);
    await page.waitForFunction(()=>!document.querySelector('[data-testid="studio-typing"]').paused);
    check('the supplied keyboard recording is the active looping sound',await page.locator('[data-testid="studio-typing"]').evaluate(n=>n.loop&&n.currentSrc.endsWith('/audio/creamy-keyboard.mp3')&&n.duration>0));
    const during=await heading.evaluate(n=>({height:n.offsetHeight,width:n.offsetWidth}));await page.waitForFunction(()=>document.querySelector('[data-typing-id="story-title"]').dataset.typingState==='done');
    const after=await heading.evaluate(n=>({height:n.offsetHeight,width:n.offsetWidth}));
    check('typing preserves heading layout',during.height===after.height&&during.width===after.width);
    check('keyboard recording stops as the last letter settles',await page.locator('[data-testid="studio-typing"]').evaluate(n=>n.paused));
    check('heading remains accessible as a complete phrase',(await heading.getAttribute('aria-label'))==='One song. Two people. A little connection.');
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await heading.scrollIntoViewIfNeeded();
    check('scrolling back does not retype or restart keyboard audio',(await heading.getAttribute('data-typing-state'))==='done'&&await page.locator('[data-testid="studio-typing"]').evaluate(n=>n.paused));
    const next=page.locator('[data-typing-id="sounds-title"]');await next.scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.querySelector('[data-typing-id="sounds-title"]').dataset.typingState==='typing');
    await page.getByRole('button',{name:'Take a look inside',exact:true}).first().click();await page.locator('.room-page').waitFor();
    check('entering a room stops keyboard and background music',await page.locator('[data-testid="studio-typing"]').evaluate(n=>n.paused)&&await page.locator('[data-testid="studio-music"]').evaluate(n=>n.paused));
    await page.emulateMedia({reducedMotion:'reduce'});await page.goto('http://127.0.0.1:5173/');await page.locator('.studio-phase-ready').waitFor();
    await page.waitForFunction(()=>document.querySelector('.studio-app').dataset.reducedMotion==='true');
    const reduced=page.locator('[data-typing-id="story-title"]');await reduced.scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.querySelector('[data-typing-id="story-title"]').dataset.typingState==='done');
    check('reduced motion displays the complete heading without typing sound',await page.locator('[data-testid="studio-typing"]').evaluate(n=>n.paused));
    await page.emulateMedia({reducedMotion:'no-preference'});await page.reload();await page.locator('.studio-phase-ready').waitFor();
    check('fresh hydration raises no unhandled script errors',errors.length===0);
    return {passed:checks.length,checks,errors};
  }finally{page.off('pageerror',capture);}
}
