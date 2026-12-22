async (page)=>{
  const checks=[];const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
  await page.goto('http://localhost:5173/');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>sessionStorage.removeItem('encore-studio-entered'));
  await page.reload();await page.getByRole('button',{name:'Start',exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.studio-app').dataset.reducedMotion==='true');
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:900});
    check('entry fits at '+width+'px',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1));
  }
  await page.getByRole('button',{name:'Start',exact:true}).click();await page.locator('.studio-phase-ready').waitFor();
  check('reduced motion stops idle plant animation',await page.locator('.plant-leaves').first().evaluate(n=>getComputedStyle(n).animationName==='none'));
  check('both studio views remain layered images',await page.locator('.studio-artwork img').evaluateAll(ns=>ns.every(n=>getComputedStyle(n).position==='absolute')));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('button',{name:'Pause music',exact:true}).click();
  await page.evaluate(()=>{window.__studioOriginalPlay=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=()=>Promise.reject(new DOMException('Gesture needed','NotAllowedError'));});
  try{
    await page.getByRole('button',{name:'Play music',exact:true}).click();
    await page.locator('.nav-settings').click();await page.getByRole('dialog').waitFor({state:'visible'});
    check('blocked autoplay has a clear tap-to-play fallback',await page.getByRole('button',{name:'Turn sound on',exact:true}).isVisible());
  }finally{await page.evaluate(()=>{HTMLMediaElement.prototype.play=window.__studioOriginalPlay;delete window.__studioOriginalPlay;});}
  await page.getByRole('button',{name:'Turn sound on',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-testid=studio-music]').paused);
  check('music recovers after the user gesture',true);await page.keyboard.press('Escape');
  await page.goto('http://localhost:5173/?tour=1');await page.locator('.room-page').waitFor();
  const before=await page.locator('.room-tabs button.active').innerText();
  await page.locator('.nav-settings').click();await page.getByRole('dialog').waitFor({state:'visible'});await page.keyboard.press('c');
  check('Settings prevents call shortcuts behind the modal',(await page.locator('.room-tabs button.active').innerText())===before);
  await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
  check('closed Settings does not leave a shortcut-blocking modal',await page.evaluate(()=>!document.querySelector('[role=dialog]')));
  await page.keyboard.press('c');await page.waitForFunction(()=>document.activeElement?.closest('.chat-input'));
  check('call shortcuts work again after Settings closes',await page.locator('.chat-input input').evaluate(n=>n===document.activeElement));
  await page.getByRole('button',{name:'Song requests',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  check('phone call controls remain fixed within reach',await page.locator('.stage-controls').evaluate(n=>getComputedStyle(n).position==='fixed'&&n.getBoundingClientRect().bottom<=innerHeight));
  check('room inputs share the cream surface',await page.locator('.request-panel input').first().evaluate(n=>getComputedStyle(n).backgroundColor===getComputedStyle(document.body).backgroundColor));
  check('room heading uses the rounded font',await page.locator('.room-heading h1').evaluate(n=>getComputedStyle(n).fontFamily.includes('Fredoka')));
  await page.getByRole('button',{name:'Leave',exact:true}).click();await page.locator('.session-complete').waitFor();await page.getByRole('button',{name:'Back to Encore',exact:true}).click();
  check('leaving the room keeps background music paused',await page.evaluate(()=>document.querySelector('[data-testid=studio-music]').paused));
  await page.getByRole('button',{name:'I’m here to listen',exact:true}).click();await page.waitForURL('**/login');await page.locator('.login-card').waitFor();
  check('listener navigation reaches the real sign-in page',page.url().endsWith('/login'));
  check('phone sign-in page has no horizontal overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  return {passed:checks.length,checks};
}
