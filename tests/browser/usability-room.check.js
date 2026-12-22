/** Run with a Playwright Page while the isolated room fixture runs on port 4177. */
export default async function checkRoomUsability(page){
 const assert=(ok,message)=>{if(!ok)throw Error(message);};
 await page.goto('http://127.0.0.1:4177/');
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:'More call controls',exact:true}).click();
 assert(await page.getByRole('slider',{name:'Listening volume'}).isVisible(),'More controls must reveal listening volume');
 await page.getByRole('button',{name:'Chat',exact:true}).click();
 await page.getByRole('textbox',{name:'Chat message'}).fill('My existing hello.');
 await page.getByRole('button',{name:'That moved me. Thank you.',exact:true}).click();
 assert(await page.getByRole('textbox',{name:'Chat message'}).inputValue()==='My existing hello. That moved me. Thank you.','Appreciation must preserve the existing draft');
 assert(await page.locator('.chat-bubble').count()===0,'Preparing appreciation must not send a message');
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const overflow=await page.locator('.room-page').evaluate(el=>[...el.querySelectorAll('*')].some(n=>n.getBoundingClientRect().right>innerWidth+1));
  assert(!overflow,'Room content overflows at '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.locator('.chat-input input').scrollIntoViewIfNeeded();
 const dock=await page.locator('.compact-room-dock').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;});
 assert(dock,'Essential controls must remain visible while using chat');
 await page.goto('http://127.0.0.1:4177/private.html#room=A1B2C3D4E5F6');
 assert(await page.getByRole('textbox',{name:'Have a friend’s code?'}).inputValue()==='A1B2C3D4E5F6','Joining link must prefill the room code');
 assert(!new URL(page.url()).hash,'Captured room code must be removed from URL');
 await page.getByRole('button',{name:'Join with code',exact:true}).click();
 await page.getByRole('button',{name:'Join private room',exact:true}).click();
 await page.getByText('Joined private fixture room',{exact:true}).waitFor();
 assert(await page.evaluate(()=>sessionStorage.getItem('encore-private-room-link'))===null,'Successful join must clear temporary code');
 return 'Room drafts, mobile controls and private share links passed';
}
