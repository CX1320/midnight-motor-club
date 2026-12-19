// Original workshop pictograms. The 160 × 112 drawing area is also used on
// narrow lists. Only catalogue keys select geometry, never player text.
const path=d=>'<path d="'+d+'"/>',circle=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>',
 oval=(x,y,h,v)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+h+'" ry="'+v+'"/>',
 box=(x,y,w,h,r=3)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'"/>',
 group=(t,draw)=>'<g transform="'+t+'">'+draw+'</g>',
 repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join(''),
 rotate=(deg,draw)=>group('rotate('+deg+' 80 56)',draw),
 solid=d=>'<g fill="#162733">'+d+'</g>',
 amber=d=>'<g stroke="#ffbf60">'+d+'</g>';
const ring=(x,y,r)=>circle(x,y,r)+circle(x,y,r*.72),
 radial=(n,r,draw)=>repeat(n,i=>group('rotate('+360*i/n+' 80 56) translate(80 '+(56-r)+')',draw));
const bearing=solid(path('M19 60A36 36 0 0 1 91 60L111 46A36 36 0 0 0 39 46Z'))+
 path('M19 60H29A26 26 0 0 1 81 60H91 M29 60L48 46M81 60L101 46M91 60L111 46')+
 amber(path('M29 48Q40 15 65 26')+oval(69,28,5,3));
const piston=solid(path('M51 21v37q29 15 58 0V21')+oval(80,21,29,10))+
 repeat(3,i=>path('M51 '+(28+i*6)+'q29 16 58 0'))+amber(ring(80,53,6));
const rod=solid(path('M73 30L69 75A17 17 0 1 0 91 75L87 30A11 11 0 1 0 73 30Z'))+
 circle(80,22,5)+circle(80,88,10)+path('M64 88H59V96H67M96 88H101V96H93')+amber(path('M80 37V67'));
const disk=solid(circle(80,56,46))+circle(80,56,40)+circle(80,56,20)+ring(80,56,11);
const cog=solid(circle(80,56,34))+radial(12,34,path('M-6 1L-5-7H5L6 1'))+ring(80,56,26)+amber(ring(80,56,9)+radial(6,15,circle(0,0,2)));
const bore=repeat(4,i=>oval(42+i*27,32,11,7));
const spring=repeat(8,i=>oval(80,23+9*i,25,7))+path('M55 23V86M105 23V86');
const axlePair=part=>rotate(14,group('translate(-25 0)',part)+group('translate(25 0)',part));
const coil=oval(80,18,19,6)+oval(80,93,19,6)+
 repeat(5,i=>path('M99 '+(18+i*15)+'c0 -5 -38 2.5 -38 7.5'))+
 amber(repeat(5,i=>path('M61 '+(25.5+i*15)+'c0 5 38 2.5 38 7.5')));
const damper=ring(80,14,8)+ring(80,98,8)+path('M76 22V46M84 22V46M75 86V91M85 86V91')+
 solid(box(68,43,24,43,5))+box(66,43,28,6)+amber(path('M68 57H92M68 65H92M75 73V79'));
const radiator=box(20,23,120,70,4)+box(29,29,102,58)+repeat(16,i=>path('M'+(33+6*i)+' 30v56'))+path('M20 31H11V19H4M140 80H151V95H156M109 22V14H125V22');
const bottle=solid(path('M48 94V36L63 26H72L83 16H106L118 30V94Q118 100 112 100H55Q48 100 48 94Z'))+box(55,17,17,9)+path('M88 24H101L109 36H83Z')+box(58,46,50,44);
const tyre=solid(path('M66 11H96A34 45 0 0 1 96 101H66'))+solid(oval(66,56,34,45))+oval(66,56,25,34)+oval(66,56,17,24)+amber(oval(62,56,8,12))+
 repeat(7,i=>path('M'+(94-Math.pow(i-3,2)*1.75)+' '+(20+12*i)+'l14 5 13-5'));
const gearCase=solid(path('M24 23H52L66 33H98L120 47H141V65H120L98 79H66L52 89H24Z'))+path('M33 23V89M53 23V89M64 34V78M98 34V78M120 47V65M141 52H153V60H141')+amber(ring(81,56,14));
const shifter=path('M23 89H132L121 101H35ZM65 88L88 39H98L87 88M51 88L56 76H99L108 89')+solid(circle(96,25,15))+amber(path('M89 19V31M103 19V31M96 19V25M89 25H103'));
const cage=path('M12 84L34 32L58 13H104L137 60L146 90H54L12 84L99 75L146 90M54 90L59 49L75 23H112L137 60M58 13L75 23M34 32L59 49M99 75L104 13M112 23L111 89M59 49L111 89M54 90L112 23');
const frame=path('M8 85L136 37L152 53L27 102ZM14 82V59L131 15L145 33L22 78L14 59M8 85L14 59L27 102L22 78M152 53L145 33M136 37L131 15M38 50L73 84L95 28L127 63M49 69L67 39M103 47L124 63');
const chute=solid(path('M19 51A61 42 0 0 1 141 51Q126 40 110 51Q96 40 80 51Q65 40 50 51Q34 40 19 51Z'))+
 path('M50 51Q50 13 80 9Q110 13 110 51M80 9V51M19 51L80 99L141 51M50 51L80 99L110 51M80 51V104');
const plug=solid(path('M74 10H86V22H91V57H97V69H91V93H84V101H77V93H69V69H63V57H69V22H74Z'))+
 repeat(5,i=>path('M67 '+(26+i*6)+'H93'))+repeat(4,i=>path('M69 '+(77+i*5)+'l22-4'))+amber(path('M68 92V104H77'));
// Compressor scroll, Roots blower with belt drive, and bottle with pressure gauge.
const turbo=box(12,48,37,27)+solid(box(8,43,8,38))+
 solid(path('M144 11H76C42 11 25 33 25 60A43 43 0 1 0 111 60Q111 45 100 34H144Z'))+
 path('M36 43Q47 21 76 21H95M100 34L92 29M104 17H130M119 34V41H131V34')+
 solid(box(139,7,9,31))+circle(69,61,34)+circle(69,61,27)+
 group('translate(-11 5)',radial(8,26,path('M0-1Q9 8 2 20'))+amber(radial(8,26,path('M0 0Q-4 6-4 11'))+ring(80,56,7)));
const supercharger=solid(path('M22 41L31 27H82L95 41M19 27V12H72Q87 12 93 27Z'))+
 repeat(3,i=>oval(29+i*17,20,6,4))+
 solid(box(10,40,91,41,10))+repeat(5,i=>box(19+i*15,47,8,27,4))+
 solid(path('M17 81L11 91H101L94 81Z'))+box(6,91,100,7)+
 solid(path('M93 35H122V54H93Z'))+path('M98 35V54')+
 amber(path('M104 42V86A19 19 0 0 0 142 86V42A19 19 0 0 0 104 42Z'))+
 repeat(2,i=>group('translate(43 '+(i*44-14)+')',solid(circle(80,56,14))+circle(80,56,5)+radial(5,10,circle(0,0,1))));
const nitrous=path('M77 19H91V43Q91 65 119 65V76M106 26H91')+
 solid(circle(118,26,15))+path('M109 26A9 9 0 0 1 127 26')+amber(path('M118 30L124 21'))+
 box(107,75,24,20)+box(102,95,34,6)+amber(path('M112 81H126M112 88H126'))+
 group('rotate(9 55 58)',solid(path('M48 26V16H62V26Q78 31 78 44V94Q78 103 69 103H41Q32 103 32 94V44Q32 31 48 26Z'))+
  box(62,17,10,7)+amber(solid(box(43,10,24,6)))+path('M41 39Q43 34 49 33M48 26H62')+
  box(29,44,52,7)+box(29,83,52,7)+amber(path('M39 73V60L48 73V60M52 69Q52 65 56 67T53 76H59')+oval(66,66,5,7)));
const icons={
 turbo,supercharger,nitrous,
 tubs:solid(path('M15 85V62A47 47 0 0 1 109 62V85Z'))+path('M33 85V62A47 47 0 0 1 127 62V85Z')+
  solid(path('M51 85V62A47 47 0 0 1 145 62V85Z'))+amber(path('M61 75V62A37 37 0 0 1 135 62V75M15 92H145')),
 ecu:rotate(-10,solid(box(20,20,120,65,7))+box(28,26,104,52)+repeat(9,i=>path('M'+(36+i*11)+' 31v18'))+
  amber(box(52,54,56,19)+path('M60 59h9m-9 5h7m-7 5h9M60 59v10M85 59h-9v10h9M92 59v10h9V59'))+
  repeat(2,i=>group('translate('+i*52+' 0)',box(32,85,44,12)+repeat(7,j=>path('M'+(36+j*6)+' 89v5'))))),

 oilfilter:rotate(-15,path('M45 27V85Q80 103 115 85V27')+oval(80,27,35,13)+oval(80,27,10,5)+amber(path('M46 47Q80 61 114 47M46 55Q80 69 114 55'))),
 fuelfilter:rotate(-28,box(39,33,82,46,14)+box(14,51,25,10)+box(121,51,25,10)+amber(path('M64 56H96L86 48M96 56L86 64'))),
 brakefluid:bottle+circle(83,69,16)+amber(path('M83 58V71M83 77V79M63 55Q51 69 63 83M103 55Q115 69 103 83')),
 bearings:group('translate(-5 -6)',bearing)+group('translate(158 118) rotate(180)',bearing),
 block:solid(path('M14 40L39 17H145L123 41V89L97 101H24V87H14ZM14 40H123M123 41L145 17V70L123 89'))+bore+
  repeat(4,i=>box(23+i*24,49,16,26))+amber(path('M24 85H103L115 78M130 51L139 43M130 62L139 54')),
 'cylinder-head':solid(path('M9 51L39 21H150L120 51V84H9ZM120 51L150 21V55L120 84'))+group('translate(-2 4)',bore)+path('M9 51H120')+amber(repeat(4,i=>box(16+26*i,59,18,16,6))),
 headgasket:rotate(-17,box(9,30,142,52,12)+repeat(4,i=>ring(32+i*32,56,14))+repeat(5,i=>circle(17+i*31,36,2)+circle(17+i*31,76,2))),
 rods:rotate(36,rod),
 pistons:rotate(29,group('translate(14 31) scale(.82 .72)',rod)+piston),
 crankshaft:rotate(-22,path('M8 47H23V65H8ZM136 47H152V65H136Z')+repeat(4,i=>group('translate('+(23+29*i)+' 56) scale(1 '+(i%2?1:-1)+')',
  solid(path('M0-7V-25Q0-33 8-33H23Q29-33 29-24V8Q17 25 0 8Z'))+box(7,-27,15,14)+amber(circle(14,1,8))))),
 cams:rotate(-22,box(8,48,144,16)+repeat(6,i=>group('translate('+(25+i*22)+' 56) rotate('+(i%3*115)+')',
  solid(path('M-9 0L-5-19Q0-28 5-19L9 0A9 9 0 1 1-9 0'))+amber(circle(0,1,4))))),
 'valve-springs':rotate(17,spring),
 springs:axlePair(coil),shocks:axlePair(damper),
 valvetrain:rotate(15,repeat(2,i=>group('translate('+(i*49-25)+' 0)',box(76,9,8,76)+group('translate(32 13) scale(.6 .56)',spring)+solid(path('M76 78L59 92V97H101V92L84 78Z'))))),
 radiator:rotate(-7,radiator),
 'engine-cooling':rotate(-14,disk+repeat(7,i=>group('rotate('+i*360/7+' 80 56)',solid(path('M73 45L60 28Q75 11 87 22L85 45Z'))))+amber(circle(80,56,12))),
 plug:rotate(34,plug),
 filter:rotate(-16,box(18,20,124,72,9)+box(24,26,112,60)+repeat(13,i=>path('M'+(29+i*8)+' 27l4 57 4-57'))),
 oil:rotate(-9,bottle+amber(path('M83 53L71 70A12 12 0 1 0 95 70Z'))),
 coolant:bottle+amber(path('M64 69H102M83 52V85M70 57L96 81M70 81L96 57')),
 pack:group('translate(-26 0)',bottle)+group('translate(93 6) rotate(27 40 60) scale(.68 .85)',plug)+group('translate(69 56) scale(.54 .5)',solid(box(18,20,124,72,9))+repeat(12,i=>path('M'+(29+i*9)+' 27v57'))),
 exhaust:rotate(-12,repeat(4,i=>path('M'+(19+27*i)+' 27Q'+(19+27*i)+' 64 108 '+(62+i*7)+'L134 '+(65+i*6)))+box(10,17,108,12)+box(133,63,15,23)),
 intake:rotate(-7,repeat(4,i=>group('translate('+24*i+' 0)',solid(path('M29 43Q15 53 25 84H40Q33 61 48 46Z'))))+solid(box(20,22,110,26,10))+box(129,28,16,15)+box(16,84,105,8)),
 clutch:disk+radial(8,30,box(-8,-5,16,10,3))+amber(radial(6,15,circle(0,0,2))),
 converter:group('translate(18 0)',solid(circle(80,56,43)))+solid(circle(74,56,45))+group('translate(-6 0)',ring(80,56,33)+radial(8,29,path('M-3-4L4 5'))+amber(ring(80,56,13))),
 diff:box(9,48,142,16)+box(4,38,9,36)+box(147,38,9,36)+box(68,6,24,23)+solid(circle(80,56,35))+circle(80,56,23)+radial(10,29,circle(0,0,2))+amber(ring(80,56,10)),
 tyres:rotate(15,tyre),
 pads:disk+radial(12,31,circle(0,0,2))+solid(path('M99 15Q133 25 130 77L111 79Q118 50 91 36Z'))+amber(path('M103 25Q126 42 120 68')),
 gearbox:rotate(-16,gearCase),manual:rotate(-11,shifter),auto:rotate(-12,gearCase),
 gears:group('translate(-14 14) scale(.82)',cog)+group('translate(66 2) scale(.61)',cog),
 cage:rotate(-5,cage),chutes:chute,twin:group('translate(-5 3) scale(.72)',chute)+group('translate(45 23) scale(.74)',chute),
 front:frame,back:frame+group('translate(69 3) scale(.58)',tyre),pro:frame+group('translate(26 -2) scale(.66)',cage),
 engine:gearCase
};
const aliases={cam:'cams',headGasket:'headgasket','front-brake':'pads','rear-brake':'pads','brake-pads':'pads',coupler:'clutch',chute0:'chutes',chute1:'twin',
 'front-springs':'springs','rear-springs':'springs','front-shocks':'shocks','rear-shocks':'shocks'};
export function artKey(p){
 if(['turbo','supercharger','nitrous'].includes(p.adderKind))return p.adderKind;
 if(p.type==='Turbochargers')return 'turbo';
 if(p.type==='Superchargers')return 'supercharger';
 if(['Nitrous kits','Nitrous bottles','Nitrous refills','Nitrous refill','refill'].includes(p.type)||p.kind==='refill'||p.adderKind==='refill')return 'nitrous';
 if(p.contents)return 'pack';
 if(p.source==='raceworks'){
  const k=p.slot;
  if(k==='swap')return p.level==='manual'?'manual':'auto';
  if(k==='frame')return p.id.endsWith('-1')?'front':p.id.endsWith('-2')?'back':'pro';
  if(k==='chutes')return p.id.endsWith('-2')?'twin':'chutes';
  if(k==='diffRatio')return 'diff';
  if(k.endsWith('Ratios'))return 'gears';
  if(k.endsWith('-head'))return 'cylinder-head';
  if(k.endsWith('-block'))return 'block';
  return k;
 }
 if(p.slot==='stallRpm')return 'converter';
 if(p.family==='pads'||p.slot==='brake-pads')return 'pads';
 const k=p.part?.split('/')[1]??p.componentType??p.kind??p.family??p.key?.split('/').at(-1)??p.slot??(p.volumeLitres?'oil':'');
 if(k==='coupler'&&/converter/i.test(p.name))return 'converter';
 return aliases[k]??k;
}
const cache=new Map();
export function drawing(key){
 if(!Object.hasOwn(icons,key))return '';
 if(!cache.has(key)){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 112" fill="none" stroke="#e8f4ff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">'+icons[key]+'</svg>';
  cache.set(key,'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")');
 }
 return cache.get(key);
}
