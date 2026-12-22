async(page)=>{
 const checks=[];const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);};
 const keyWarnings=[];const capture=msg=>{if(/same key|unique.*key/i.test(msg.text()))keyWarnings.push(msg.text());};page.on('console',capture);
 try{
  await page.setViewportSize({width:1440,height:1000});await page.goto('http://127.0.0.1:4175/lobby.html');await page.evaluate(()=>localStorage.removeItem('encore:prefs:v1:lobby-fixture-member'));await page.reload();await page.locator('.private-rooms').waitFor();
  for(let i=0;i<4;i++){await page.evaluate(()=>window.lobbyFixture.refresh());await page.waitForTimeout(80);}
  check('lobby refreshes preserve exactly one private-room panel',await page.locator('.private-rooms').count()===1);
  await page.getByRole('button',{name:'Check my devices',exact:true}).click();await page.locator('.device-check').waitFor();
  await page.locator('.device-check').getByRole('button',{name:'Back',exact:true}).click();
  check('returning from devices preserves exactly one private-room panel',await page.locator('.private-rooms').count()===1);
  check('lobby components never reuse a sibling key',keyWarnings.length===0);
  await page.getByRole('button',{name:'Create a private room',exact:true}).click();await page.getByRole('dialog',{name:'Prepare your private room'}).waitFor();
  await page.getByRole('button',{name:'Create room code',exact:true}).click();await page.getByRole('textbox',{name:'Your private room code',exact:true}).waitFor();
  check('create private room works after repeated refreshes',await page.getByRole('textbox',{name:'Your private room code',exact:true}).inputValue()==='A1B2C3- D4E5F6'.replace(' ',''));
  await page.getByRole('button',{name:'Cancel private room',exact:true}).click();await page.getByRole('button',{name:'Create a private room',exact:true}).waitFor();
  check('chat settings and readiness are absent from the lobby',await page.locator('.lobby').getByRole('heading',{name:'Chat settings',exact:true}).count()===0&&await page.locator('.lobby [aria-label="Call readiness"]').count()===0);
  await page.getByRole('button',{name:'Settings',exact:true}).click();const settings=page.getByRole('dialog',{name:'Your settings.'});await settings.waitFor();
  check('account settings contain chat and call readiness',await settings.getByRole('heading',{name:'Chat settings',exact:true}).isVisible()&&await settings.getByRole('heading',{name:'You’re ready to connect',exact:true}).isVisible());
  await page.keyboard.press('Escape');await page.getByRole('button',{name:'Check my devices',exact:true}).click();await page.getByRole('button',{name:'Find my musician',exact:true}).click();await page.locator('.queue-state').waitFor();
  check('matchmaking sends the chosen listener role',await page.evaluate(()=>window.lobbyFixture.actions.some(x=>x.action==='queue_join'&&x.payload.role==='listener')));
  check('waiting explains which partner is needed',await page.locator('.queue-state').innerText().then(t=>/musician/i.test(t)&&/listener/i.test(t)));
  await page.evaluate(()=>window.lobbyFixture.refresh({queue:null,session:{id:'fixture-matched-session',musician_id:'fixture-musician',listener_id:'lobby-fixture-member',room_name:'fixture-no-media',created_at:new Date().toISOString(),connected_at:null,ended_at:null,cohort:'18+'}}));await page.locator('.room-page').waitFor();
  check('a matched snapshot opens the call room',true);
  await page.evaluate(()=>window.lobbyFixture.refresh({messages:[{id:'fixture-message',sender_id:'fixture-musician',body:'shit',created_at:new Date().toISOString()}]}));
  await page.getByRole('button',{name:'Chat',exact:true}).click();await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('checkbox',{name:'Mask explicit words in chat',exact:true}).uncheck();await page.keyboard.press('Escape');
  check('account chat settings apply immediately to a mounted call',await page.locator('.chat-messages').getByText('shit',{exact:true}).isVisible());
  await page.reload();await page.getByRole('button',{name:'Check my devices',exact:true}).click();await page.locator('.device-check').waitFor();
  await page.evaluate(()=>window.lobbyFixture.refresh({session:{id:'fixture-restored-session',musician_id:'fixture-musician',listener_id:'lobby-fixture-member',room_name:'fixture-no-media',created_at:new Date().toISOString(),connected_at:null,ended_at:null,cohort:'18+'}}));await page.locator('.room-page').waitFor();
  check('a delayed matched snapshot also exits the device-check view',true);
  await page.reload();await page.locator('.private-rooms').waitFor();
  await page.getByRole('textbox',{name:'Have a friend’s code?',exact:true}).fill('a1b2c3-d4e5f6');await page.getByRole('button',{name:'Join with code',exact:true}).click();await page.getByRole('dialog',{name:'Join your friend’s room'}).waitFor();await page.getByRole('button',{name:'Join private room',exact:true}).click();await page.locator('.room-page').waitFor();
  check('joining a private code opens the real room component',await page.evaluate(()=>window.lobbyFixture.actions.some(x=>x.action==='private_join'&&x.payload.code==='A1B2C3D4E5F6')));
  await page.reload();await page.locator('.private-rooms').waitFor();await page.evaluate(()=>window.lobbyFixture.refresh({queue:{role:'musician',joined_at:new Date().toISOString()}}));await page.locator('.queue-state').waitFor();
  check('a restored queue displays its authoritative musician role',await page.locator('.queue-state').innerText().then(t=>t.includes('queued as a musician')));
  await page.getByRole('button',{name:'Change role or preferences',exact:true}).click();await page.getByRole('button',{name:'Check my devices',exact:true}).waitFor();
  check('leaving search restores the queued role before allowing changes',await page.getByRole('button',{name:'I want to perform',exact:false}).getAttribute('aria-pressed')==='true');
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Toggle navigation'}).click();await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByRole('dialog',{name:'Your settings.'}).waitFor();
  check('phone settings are reachable and fit the screen',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  return {passed:checks.length,checks};
 }finally{page.off('console',capture);}
}
