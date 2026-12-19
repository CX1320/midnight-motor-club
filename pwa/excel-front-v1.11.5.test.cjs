// Run with @napi-rs/canvas installed. Exercise the production drawing functions.
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {readFileSync}=require('node:fs'),assert=require('node:assert/strict');
global.document={createElement:()=>createCanvas(1,1)};
(async()=>{
 const wheels=await import('../graphics-overhaul/physics/interceptor-v1.10.6.mjs');
 const src=readFileSync(__dirname+'/../graphics-overhaul/game-v1.11.5.js','utf8');
 const atlas=await loadImage(__dirname+'/../graphics-overhaul/assets/starter-cars/03-front-v1.11.5.webp');
 assert.equal(atlas.width,1681);assert.equal(atlas.height,1410);
 const c={id:'03',frontAtlas:atlas},cars=[c];
 const functions=src.slice(src.indexOf('const excelTyres='),src.indexOf('/* Garage-only composition'))+
  src.slice(src.indexOf('function garageCanvas('),src.indexOf('function garageEffects('));
 const render=new Function('cars','drawInterceptor','interceptorView',functions+';return {drawFrontPreview,drawDriverCarPreview,drawExcelPreview}')(cars,wheels.drawInterceptor,wheels.interceptorView);
 const cv=createCanvas(550,310),ctx=cv.getContext('2d');
 const pixel=(x,y)=>Array.from(ctx.getImageData(Math.round(x*1650/1681),Math.round((y+3)*1650/1681),1,1).data);
 const image=()=>cv.toBuffer('image/png');
 function proof(id){
  if(!process.env.MMC_FRONT_PROOF)return;
  const out=createCanvas(1650,930),o=out.getContext('2d');
  o.fillStyle='#252d36';o.fillRect(0,0,1650,930);o.drawImage(cv,0,0);
  require('fs').writeFileSync(process.env.MMC_FRONT_PROOF+'/'+id+'.png',out.toBuffer('image/png'));
 }
 render.drawFrontPreview(cv,c);proof('stock');
 assert.equal(cv.width,1650);assert.equal(cv.height,930);
 const stock=image();
 for(const [x,y] of [[1056,743],[1558,666],[1002,890],[1528,793],[202,861],[758,468]])assert(pixel(x,y)[3]>245);
 for(const [x,y] of [[10,30],[999,40],[1661,123],[250,300]])assert.equal(pixel(x,y)[3],0);
 const samples=[[677,271],[722,564],[411,584],[1153,632],[1373,434],[1121,544],[1056,743],[1558,666]];
 const protectedPixels=samples.map(pt=>pixel(...pt));
 render.drawExcelPreview(cv,c,false,.22,3);
 assert(!image().equals(stock),'wheel phase must be independent');
 assert(render.drawDriverCarPreview(cv,'03'));assert(image().equals(stock));
 c.paint='#dd2222';render.drawFrontPreview(cv,c);proof('paint');
 const panel=pixel(1220,535),reflection=pixel(724,457);assert(panel[0]>3*panel[1]);assert(reflection[0]>reflection[1]&&reflection[1]>panel[1]);
 assert.deepEqual(samples.map(pt=>pixel(...pt)),protectedPixels);
 delete c.paint;
 assert(render.drawDriverCarPreview(cv,'03','maccas'));proof('night');assert(!image().equals(stock));
 render.drawFrontPreview(cv,c);assert(image().equals(stock));
 console.log('Excel front preview passed: full resolution, tyre contacts, cutout, separate wheels, body paint mask, opponent and night variants.');
})().catch(e=>{console.error(e);process.exitCode=1;});
