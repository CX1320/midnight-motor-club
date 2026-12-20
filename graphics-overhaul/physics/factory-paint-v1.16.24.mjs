// Curated production finishes. Swatches approximate diffuse colour in daylight.
// The identifier persisted is the factory name, never an arbitrary CSS value.
const ranges=[
 'Tungsten Pearl:858b92|Heron White:e7e9e7|Phantom:222428|Genesis Blue:245188',
 'Beige:d8c7a7|White:e6e5df|Yellow:efbf35',
 'Super Silver:b9bfc4|Imperial Red:bb2028|Ebony Black:22252a|Ambassador Blue:224472|Noble White:e6e8e8',
 'Permanent Red:b31c28|Alpine White:eeede7|Azure Silver:aeb9be',
 'Light My Fire:e25516|Heron White:e9e9e6|Red Hot:d31a25|Phantom Black:222427|Spitfire Green:71ac31|Slipstream Blue:125297|Nitrate Silver:b1b6ba',
 'Liquid Silver:b5bcc3|Winter White:edece6|Galaxy Blue:233651|Congo Green:184941|Regency Red:852333',
 'Everglade:1a5656|Cardinal Red:a21c32|Stark White:e5e6e1|Marine Blue:194066|Platinum:acafb2',
 'Tangerine:ee6518|Glacier White:eceae1',
 'Warwick Yellow:efc84d|Picardy Red:bb2720|Silver Mink:aab0af|Ermine White:e7e5db',
 'Monza Green:39492e|Track Red:c21919|True Blue:154489|Yellow Glow:f4dc41|Wild Violet:573567|Ultra White:e8e8e4',
 'Antique Beige:c7a483|Skyview Blue:77b2d0',
 'Blue 567:285d9c|White 924:eae8dc|Yellow 926:efc54a|Green 930:30523b',
 'Burnt Orange:d0681f|Earth Green:617445',
 'Championship White:edead8|Sunlight Yellow:f6cb19|Vogue Silver Metallic:afb6bf|Black Pearl:222227',
 'Velocity:1865ad|Winter White:efefee|Envi:79ac37|Vibe:503461|Menace:902456|Shockwave:214b8e',
 'Flash Red:c8212c|Superior White:eeeae5|Frosty Blue Metallic:84a9be|Teal Green Metallic:176360',
 'WR Blue:154990|Crystal Grey:80868b|Obsidian Black Pearl:202126|Premium Silver:b9bec3|Pure White:f1f0ea'
];
const palettes=ranges.map(row=>Object.freeze(row.split('|').map(pair=>{
 const [name,hex]=pair.split(':');return Object.freeze({name,hex:'#'+hex});
})));
export const finishes=id=>palettes[+id-1]??[];
const key=(id,plate)=>['mmc-finish',globalThis.MMC_ACCOUNT_UID??'device',id,plate].join(':');
const validPlate=plate=>/^[A-Z]{3}-[0-9]{3}$/.test(plate);
const validTint=tint=>Number.isInteger(tint)&&tint>=0&&tint<=3;
function saved(id,plate){
 if(!validPlate(plate))return {};
 try{
  const value=localStorage.getItem(key(id,plate));
  if(!value)return {};
  return value.startsWith('{')?JSON.parse(value)??{}:{name:value};
 }catch{return {}}
}
export function savedFinish(id,plate){
 const {name}=saved(id,plate);
 return finishes(id).find(c=>c.name===name)?.name??'';
}
export function savedTint(id,plate){
 const {tint}=saved(id,plate);return validTint(tint)?tint:0;
}
export function hiddenKit(id,plate){
 const value=saved(id,plate).hidden;
 return typeof value==='string'?value:'';
}
export function saveFinish(id,plate,name,tint=savedTint(id,plate),hidden=hiddenKit(id,plate)){
 if(!validPlate(plate)||!(name===''&&finishes(id).length||finishes(id).some(c=>c.name===name))||!validTint(tint))return false;
 try{localStorage.setItem(key(id,plate),tint||hidden?JSON.stringify({name,tint,hidden}):name);return true}catch{return false}
}
