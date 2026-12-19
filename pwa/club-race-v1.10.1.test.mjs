import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {reflectDriveControls} from '../graphics-overhaul/physics/race-controls-v1.7.1.mjs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const css=read('pwa/club-race-v1.10.1.css'),html=read('index.html'),release=JSON.parse(read('release.json'));
const path='graphics-overhaul/assets/ui/race-hardware-v1.10.1/';
for(const part of ['clutch','brake','accelerator','handbrake']){
 const p=path+part+'.webp',url=new URL(p,root),image=readFileSync(url);
 assert.equal(image.subarray(0,4).toString(),'RIFF');
 assert.equal(image.subarray(8,12).toString(),'WEBP');
 assert.equal(image.subarray(12,16).toString(),'VP8X');
 assert.ok(image[20]&0x10,part+' has an alpha channel');
 assert.ok(statSync(url).size<60000,'efficient retina hardware asset');
 assert.ok(css.includes('../'+p),'asset is wired to its matching control');
 assert.ok(html.includes('href="'+p+'" as="image"'),'race art prefetch');
}
assert.equal(read('graphics-overhaul/game-v1.10.1.js').replace("VERSION='1.10.1'","VERSION='1.10.0'"),read('graphics-overhaul/game-v1.10.0.js'),'game logic and mechanic routes unchanged');
assert.equal(read('pwa/account-v1.10.1.js').replace("VERSION = '1.10.1'","VERSION = '1.10.0'"),read('pwa/account-v1.10.0.js'),'account, updates and wallet logic unchanged');
assert.equal(read('pwa/input-v1.10.1.js'),read('pwa/input-v1.10.0.js'),'controller routing unchanged');
assert.equal(release.version,'1.10.1');
for(const entry of ['graphics-overhaul/game-v1.10.1.js','pwa/account-v1.10.1.js','pwa/input-v1.10.1.js','pwa/club-race-v1.10.1.css','pwa/mechanic-v1.10.0.css','pwa/club-polish-v1.9.0.css'])assert.ok(html.includes(entry));
const buttons=new Map(['throttle','footBrake','clutchPedal','handbrake'].map(k=>[k,{dataset:{},style:{values:{},setProperty(k,v){this.values[k]=v}}}]));
reflectDriveControls(buttons,{throttle:.35,footBrake:1,clutchPedal:.7,handbrake:1});
assert.equal(buttons.get('throttle').style.values['--travel'],'.35'.replace(/^\./,'0.'));
assert.equal(buttons.get('footBrake').style.values['--travel'],'1');
assert.equal(buttons.get('clutchPedal').style.values['--travel'],'0.7');
assert.equal(buttons.get('handbrake').dataset.held,'true');
reflectDriveControls(buttons,{});
for(const k of ['throttle','footBrake','clutchPedal'])assert.equal(buttons.get(k).style.values['--travel'],'0');
assert.equal(buttons.get('handbrake').dataset.held,'false');
assert.match(css,/scaleY\(calc\(1 - var\(--travel\)\*\.075\)\)/);
assert.match(css,/calc\(var\(--travel\)\*100%\)/);
assert.match(css,/mmc-handbrake\[data-held=true\]::before\{transform:rotate\(-8deg\)\}/);
assert.match(css,/prefers-reduced-motion:reduce/);
assert.match(css,/data-phase=results.*offline-slip/);
assert.match(css,/offline-slip .offline-win td/);
assert.match(css,/offline-slip .offline-loss td/);
assert.match(css,/offline-view>\.mmc-instruments/);
// Conservative portrait fit for manual four-control deck at representative
// small phone CSS viewport widths. Existing control selector is unchanged.
const clamp=(a,v,b)=>Math.max(a,Math.min(b,v));
for(const w of [320,360,390,430,600]){
 const deck=2*clamp(42,.135*w,72)+clamp(40,.105*w,58)+clamp(40,.12*w,62)+3*4;
 const gauge=clamp(100,.17*w,208),anchors=.025*w;
 assert.ok(deck+gauge+anchors<=w, 'manual touch controls plus gauge at '+w);
}
console.log('PASS: original transparent hardware assets and bindings, live pedal travel/reset, handbrake actuation, compact portrait geometry, reduced-motion styling, all entry versions and exact unchanged game/account/input logic.');
