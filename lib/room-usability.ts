/** Suggestions only prepare a draft. Existing writing is never silently replaced. */
export function composeChatDraft(current:string,suggestion:string):string{
 const text=current.slice(0,500);const next=suggestion.trim();if(!next)return text;
 if(!text.trim())return next.slice(0,500);
 return text.length+1+next.length<=500?text+' '+next:text;
}
export const conversationStarters=['Hi! What have you been learning lately?','Is this your first time on Encore?','What inspired you to start making music?'];
export const appreciationDrafts=['That moved me. Thank you.','I loved your sound.','Thanks for sharing this moment with me.'];
