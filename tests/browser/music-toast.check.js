async(page)=>{
 const checks=[];const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
 await page.setViewportSize({width:1440,height:900});await page.goto('http://127.0.0.1:4175/lobby.html');await page.evaluate(()=>localStorage.removeItem('encore-studio-settings-v1'));await page.reload();await page.locator('[data-studio-ready="true"]').waitFor();
 const player=page.getByRole('complementary',{name:'Background music player'});
 check('a music toast appears in the bottom-right corner',await player.isVisible());
 check('player fits inside the desktop screen',await player.evaluate(n=>{const r=n.getBoundingClientRect();return r.right<=innerWidth&&r.bottom<=innerHeight&&r.left>innerWidth/2;}));
 await player.getByRole('button',{name:'Choose music',exact:true}).click();
 const titles=['Moody','Old Mix','New Age Whale','Retro Cassete','Last Night'];
 for(const title of titles)check(title+' is credited to lv',await player.getByRole('button',{name:'Play '+title+' by lv',exact:true}).isVisible());
 await player.getByRole('button',{name:'Play Old Mix by lv',exact:true}).click();
 await page.waitForFunction(()=>{const a=document.querySelector('[data-testid="studio-music"]');return a.currentSrc.endsWith('/audio/old-mix.mp3')&&!a.paused&&a.currentTime>0&&a.duration>0;});
 check('choosing a song plays its real supplied recording',true);
 check('individual tracks do not trap the playlist in a loop',await page.locator('[data-testid="studio-music"]').evaluate(a=>!a.loop));
 await player.getByRole('button',{name:'Next song',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-testid="studio-music"]').currentSrc.endsWith('/audio/old-mix.mp3'));
 const nextName=await player.locator('.music-toast-title').innerText();check('next chooses another song from the shuffled mix',titles.includes(nextName)&&nextName!=='Old Mix');
 await player.getByRole('button',{name:'Previous song',exact:true}).click();check('previous returns to the song that actually played',await player.locator('.music-toast-title').innerText()==='Old Mix');
 await player.getByRole('button',{name:'Next song',exact:true}).click();check('next follows listening history after going back',await player.locator('.music-toast-title').innerText()===nextName);
 await page.locator('[data-testid="studio-music"]').evaluate(a=>a.dispatchEvent(new Event('ended')));await page.waitForFunction(name=>document.querySelector('.music-toast-title').textContent!==name,nextName);
 check('a finished song advances without immediately repeating',titles.includes(await player.locator('.music-toast-title').innerText()));
 await player.getByRole('button',{name:'Choose music',exact:true}).click();await player.getByRole('button',{name:'Play Last Night by lv',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-testid="studio-music"]').currentSrc.endsWith('/audio/last-night.mp3'));
 await page.locator('[data-testid="studio-music"]').evaluate(a=>a.dispatchEvent(new Event('ended')));await page.waitForFunction(()=>!document.querySelector('[data-testid="studio-music"]').currentSrc.endsWith('/audio/last-night.mp3'));
 check('automatic playback uses a different random song',await player.locator('.music-toast-title').innerText()!=='Last Night');
 await player.getByRole('button',{name:'Previous song',exact:true}).click();check('the previous song remains available after an automatic shuffle',await player.locator('.music-toast-title').innerText()==='Last Night');
 await player.getByRole('button',{name:'Pause music',exact:true}).click();check('pause controls the shared music element',await page.locator('[data-testid="studio-music"]').evaluate(a=>a.paused));
 await player.getByRole('button',{name:'Next song',exact:true}).click();check('skipping while paused keeps the player paused',await page.locator('[data-testid="studio-music"]').evaluate(a=>a.paused));
 await player.getByRole('button',{name:'Play music',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-testid="studio-music"]').paused);
 await player.getByRole('button',{name:'Choose music',exact:true}).click();await player.getByRole('slider',{name:'Music volume',exact:true}).fill('15');check('playlist volume updates the shared music element',Math.abs(await page.locator('[data-testid="studio-music"]').evaluate(a=>a.volume)-.15)<.001);
 await page.keyboard.press('Escape');check('Escape closes the song picker and restores focus',await player.getByRole('button',{name:'Choose music',exact:true}).evaluate(n=>n===document.activeElement&&n.getAttribute('aria-expanded')==='false'));
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});check('player fits at '+width+'px',await player.evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}));}
 await page.evaluate(()=>window.lobbyFixture.refresh({session:{id:'music-fixture-session',musician_id:'fixture-musician',listener_id:'lobby-fixture-member',room_name:'fixture-no-media',created_at:new Date().toISOString(),connected_at:null,ended_at:null,cohort:'18+'}}));await page.locator('.room-page').waitFor();
 check('calls hide the player and immediately stop its audio',await player.count()===0&&await page.locator('[data-testid="studio-music"]').evaluate(a=>a.paused));
 return {passed:checks.length,checks};
}
