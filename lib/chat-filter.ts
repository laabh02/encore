// A local display preference, not moderation or a guarantee of suitable content.
export function maskExplicitWords(text:string,enabled:boolean):string{
 if(!enabled)return text;
 return text.replace(/\b(fuck(?:ing|ed|er|ers|s)?|motherfuck(?:er|ers|ing)?|shit(?:ty|s|ting)?|bullshit|bitch(?:es|ing)?|asshole(?:s)?|bastard(?:s)?|cunt(?:s)?|dick(?:s)?|pussy|porn(?:ography)?)\b/gi,word=>'•'.repeat(word.length));
}
