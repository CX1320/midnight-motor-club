// Shared client preflight and coordinator-side baseline. Never publish a
// rejected message. This English-first filter is intentionally inspectable;
// production moderation must maintain its vocabulary and review evasion.
const forbiddenWords=new Set([
 'fuck','fucks','fucked','fucker','fuckers','fucking','fuckwit','fuckhead','motherfucker','motherfuckers','motherfucking',
 'shit','shits','shitty','shitting','shithead','shitheads','bullshit','horseshit','dipshit','dumbshit','shitbox',
 'bitch','bitches','bitching','cunt','cunts','ass','asses','asshole','assholes','arse','arsehole','arseholes','bastard','bastards',
 'dick','dicks','dickhead','dickheads','cock','cocks','cocksucker','cocksuckers','pussy','pussies','twat','twats',
 'wank','wanker','wankers','wanking','prick','pricks','piss','pissed','pissing','slut','sluts','whore','whores',
 'damn','damned','goddamn','hell','bloody','bollocks','bugger','crap','crappy',
 'nigger','niggers','nigga','niggas','fag','fags','faggot','faggots','dyke','dykes','kike','kikes','chink','chinks',
 'spic','spics','wetback','wetbacks','coon','coons','gook','gooks','raghead','ragheads','towelhead','towelheads',
 'retard','retards','retarded','tranny','trannies','paki','pakis','wog','wogs','abbo','abbos','chingchong'
]);
const leet={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','@':'a','$':'s','!':'i'};
const plain=value=>value.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}|\p{Cf}/gu,'');
const word=value=>value.replace(/^[!]+|[!]+$/g,'').replace(/[0134578@$!]/g,c=>leet[c]).replace(/[^a-z]/g,'');
const forbidden=value=>forbiddenWords.has(value)||forbiddenWords.has(value.replace(/(.)\1{2,}/g,'$1$1'))||forbiddenWords.has(value.replace(/(.)\1+/g,'$1'));
export function containsLobbyLink(text){
 const t=plain(text).replace(/\s*(?:\[dot\]|\(dot\)|\bdot\b)\s*/g,'.').replace(/[。｡]/g,'.');
 // Explicit protocols, www, email, IP addresses, bare domains and common
 // spaced-dot obfuscation. Numeric car specifications are not domains.
 return /\b(?:https?|hxxps?|ftp)\s*:\s*[\/\\]{0,2}|\bwww\s*\.|\b(?:mailto|tel|javascript|data)\s*:/i.test(t)||
 /[\p{L}\p{N}_.+-]+\s*@\s*[\p{L}\p{N}-]+\s*\./iu.test(t)||
 /\b(?:\d{1,3}\s*\.\s*){3}\d{1,3}\b/.test(t)||
 /(?:^|[^\p{L}\p{N}_])(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\s*\.\s*)+(?:com|net|org|edu|gov|mil|info|biz|online|site|store|shop|app|dev|io|gg|tv|me|xyz|link|club|live|cloud|tech|social|games|game|[a-z]{2}|xn--[a-z0-9-]+)(?=$|[^\p{L}\p{N}_-])/iu.test(t);
}
export function containsLobbyForbiddenLanguage(text){
 const t=plain(text);
 if(/(?:^|[^a-z])(?:f\*{2,}k?|sh\*+t|b\*+tch|c\*+nt)(?=$|[^a-z])/i.test(t))return true;
 // Whole words prevent ordinary words such as pass, class, shift,
 // cockpit and Scunthorpe being rejected by substring matching.
 const ordinary=t.match(/[a-z0-9@$!]+/g)??[];
 if(ordinary.some(v=>forbidden(word(v))))return true;
 // Rejoin punctuation-split tokens and deliberate single-letter spacing.
 for(const chunk of t.split(/\s+/))if(forbidden(word(chunk)))return true;
 const pieces=t.split(/\s+/).filter(Boolean);
 for(let i=0;i<pieces.length;i++){
  let combined='';
  for(let j=i;j<pieces.length&&j<i+16;j++){
   const part=word(pieces[j]);if(part.length!==1)break;
   combined+=part;if(combined.length>=3&&forbidden(combined))return true;
  }
 }
 return false;
}
export class LobbyChatPolicyError extends RangeError{
 constructor(kind,message){super(message);this.kind=kind;}
}
export function assertAllowedLobbyChat(text){
 if(typeof text!=='string')throw new RangeError('Enter a message');
 if(containsLobbyLink(text))throw new LobbyChatPolicyError('link','Links are not allowed in lobby chat.');
 if(containsLobbyForbiddenLanguage(text))throw new LobbyChatPolicyError('language','Swearing and slurs are not allowed in lobby chat.');
 return text;
}
