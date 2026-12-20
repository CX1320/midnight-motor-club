// Glazing measured per shell, ordered profile / parking / left / right.
// Coordinates in 256-wide review frames. Keep the B pillars, roof, wing,
// window seals, mirror housings and headrests opaque.
import {finishes} from './factory-paint-v1.16.3.mjs';
const panes=[
 ['64 43 80 29 104 27 105 46;115 27 136 30 153 42 147 48 117 46','32 44 49 25 62 22 57 48;65 23 76 23 84 39 63 49;94 24 132 24 149 28 173 48 101 48','86 35 110 24 171 23 165 35;191 30 205 41 212 54 195 43;209 45 222 59 217 57','93 37 87 23 137 26 177 38;71 26 66 43 51 51 60 34;55 42 46 55 36 61'],
 ['61 40 75 17 106 17 107 40;115 17 138 18 161 40 117 40','37 44 52 21 67 20 59 45;72 20 83 20 89 51 64 47;94 18 145 18 172 46 101 49','77 40 91 28 161 16 165 39 143 36;182 25 195 37 199 54 184 46;199 40 214 66 204 56','92 42 93 16 159 20 191 46;79 24 72 51 54 59 67 32;60 38 49 60 40 65'],
 ['52 30 71 15 97 12 98 34;104 12 130 13 159 39 106 35','31 39 51 17 62 15 54 43;66 16 81 17 91 48 58 43;94 17 142 18 170 46 104 50','63 33 103 17 147 13 155 17 150 32 120 29;169 24 191 37 198 60 171 41;195 42 216 69 203 62','104 32 99 15 145 14 174 19 209 36;85 22 81 40 54 59 67 36;62 41 48 63 39 68'],
 ['49 47 71 28 77 27 62 47;68 47 82 26 108 26 110 47;117 26 136 27 158 46 121 47','25 56 51 33 42 58;47 58 56 31 68 31 59 60;72 30 81 30 87 62 64 61;92 31 143 31 181 56 96 60','84 40 105 25 178 21 184 42 163 39;193 25 198 53 209 56 203 33;207 35 216 58 225 63','83 45 86 21 156 23 184 44;73 25 63 34 56 55 71 53;59 36 49 56 35 61'],
 ['59 36 78 25 103 23 102 40 65 39;115 23 134 25 156 38 147 43 116 41','34 44 51 28 65 25 59 47;70 25 82 26 91 49 64 47;95 26 141 26 183 48 112 47','100 29 125 23 144 24 158 29;192 26 201 44 218 57 208 39','99 30 114 24 144 25 160 29;74 26 59 36 46 56 66 44'],
 ['57 38 74 27 103 24 103 43 58 41;112 24 132 25 156 39 145 44 114 43','31 41 54 22 64 21 56 46;69 20 79 21 87 43 60 45;96 20 141 22 182 44 106 45','109 26 144 19 171 20 164 33;184 28 200 41 206 54 192 42','103 33 95 20 128 19 158 27;83 26 69 36 57 54 76 41'],
 ['50 45 78 26 67 44;71 44 84 25 109 25 110 44;118 25 134 25 153 42 120 45','34 46 51 26 62 25 54 48;68 24 78 25 87 47 61 48;94 23 144 24 177 48 102 50','146 30 178 30 183 45 162 39;194 33 201 56 216 61 206 43','83 45 84 27 142 31 107 35;69 31 59 42 48 61 65 54'],
 ['71 38 84 23 102 22 102 40;112 22 140 23 154 39 115 40','43 40 56 20 67 19 59 43;70 19 82 20 90 45 64 43;92 18 142 18 172 43 98 45','151 23 174 23 171 34;194 34 205 45 218 69 197 53','91 34 90 21 129 25;68 33 54 47 38 71 63 55'],
 ['83 40 105 28 104 41;110 27 140 26 144 41 110 41','36 36 55 20 78 17 83 40;86 17 145 20 168 40 92 40','95 39 138 26 171 25 165 35;194 32 210 43 220 59 194 48','102 37 93 26 145 31 169 40;69 31 52 43 40 58 69 47'],
 ['84 43 96 28 118 27 119 43;128 27 145 28 151 44 129 44','36 46 52 31 65 29 60 48;70 28 80 28 85 48 64 48;91 28 143 27 167 47 97 49','156 34 181 29 181 44;201 36 214 52 220 66 203 54','79 45 77 26 117 30 100 39;65 35 49 49 39 66 60 54'],
 ['69 40 83 25 108 25 109 42;116 25 134 26 152 40 119 42','39 41 51 25 68 24 60 44;73 23 84 24 91 46 66 43;94 23 143 24 168 44 101 46','96 46 118 35 169 28 172 39;196 40 210 53 223 73 207 60','103 44 99 31 140 34 165 46;76 35 60 46 50 67 73 53'],
 ['53 38 82 25 102 24 102 41;111 23 137 25 149 43 112 41','36 38 54 21 66 20 61 42;71 19 84 19 92 44 66 42;95 17 144 19 173 42 105 43','76 36 126 22 180 14 177 25 127 28;195 24 212 39 221 63 204 47','96 27 83 15 136 19 178 32;68 24 54 34 41 58 73 45'],
 ['65 37 80 27 95 24 95 40;102 23 129 24 150 41 104 40','41 46 56 30 66 28 58 49;70 27 83 27 90 53 62 50;94 26 142 27 175 51 102 53','186 17 199 27 213 44 190 39','61 27 72 24 59 47 39 64'],
 ['44 44 62 30 87 28 87 46;96 28 125 29 148 42 146 48 99 46','30 48 51 27 63 25 50 52;68 26 81 25 90 50 55 52;94 24 132 24 150 31 181 54 104 54','49 48 88 33 145 26 147 41 99 43;164 29 184 42 198 60 168 45;189 46 211 71 201 64','115 47 110 29 165 34 203 50;94 28 78 39 66 60 92 47;72 45 59 63 42 72'],
 ['55 31 76 21 105 20 107 38 57 37;115 20 135 23 156 36 149 40 117 38','34 42 50 25 65 22 58 44;69 22 82 23 92 45 63 45;96 23 143 24 179 44 112 46','107 25 136 20 155 22 172 28;184 25 199 38 211 58 191 45','93 27 121 19 148 22 171 29;95 25 76 38 61 58 88 45'],
 ['59 42 78 22 105 21 108 42;114 21 134 22 154 42 117 44','35 37 54 17 68 15 60 40;73 15 85 16 96 42 65 40;96 15 143 15 182 41 111 43','83 40 104 24 162 20 166 37 137 34;183 26 197 38 207 58 187 46;201 42 222 67 211 59','93 40 90 22 144 23 173 39 126 36;76 26 63 38 53 58 71 46;58 43 47 61 35 69'],
 ['67 36 83 20 106 17 108 38;115 17 136 20 156 34 152 39 119 38','40 42 54 25 66 20 58 46;71 20 81 23 86 39 65 45;94 22 135 23 150 29 173 45 104 49','88 36 114 29 123 28 122 35;173 31 186 38 194 61 174 50;191 43 209 67 198 61','139 35 137 29 156 30 177 37;87 31 75 38 64 62 85 51;70 44 61 63 45 72']
];
// Main light housings on the two rear views, in the same grid.
const lamps=[
 [18,34,80,158,32,47,84],[9,38,70,141,31,35,79],[9,45,60,155,45,47,81],
 [14,70,61,135,56,54,82],[21,27,52,176,33,36,70],[12,24,82,151,48,35,80],
 [12,24,75,168,40,35,82],[12,59,73,166,42,50,83],[9,16,73,136,29,55,79],
 [13,18,80,129,35,46,80],[13,16,73,151,25,49,85],[14,43,74,109,65,55,84],
 [10,51,58,75,65,52,82],[16,15,63,128,32,40,82],[12,16,69,135,41,35,69],
 [15,33,56,130,34,47,81],[10,20,80,112,46,46,78]
];
const paths=new Map();
function glass(id,view){
 const key=id+':'+view;
 if(paths.has(key))return paths.get(key);
 const path=new Path2D(),s=view===1?4:3,offset=view===0?96:view===1?0:24;
 for(const polygon of panes[+id-1][view].split(';')){
  const p=polygon.split(' ').map(Number);
  path.moveTo(p[0]*s,p[1]*s+offset);
  for(let j=2;j<p.length;j+=2)path.lineTo(p[j]*s,p[j+1]*s+offset);
  path.closePath();
 }
 paths.set(key,path);return path;
}
const clamp=x=>Math.max(0,Math.min(1,x));
const colourRow=[0,38,0,355,21,0,190,25,45,78,28,214,30,0,208,352,217];
function finish(ctx,id,view,hex){
 const width=view===1?1024:768,h=512;
 const data=ctx.getImageData(0,0,width,h),d=data.data;
 const target=hex.slice(1).match(/../g).map(x=>parseInt(x,16));
 const hue=colourRow[+id-1],base=hue===0?181:[355,352,217,190,78,214].includes(hue)?102:166;
 const [x0,w0,h0,x1,w1,y1,h1]=lamps[+id-1],s=view===1?4:3;
 for(let i=0;i<d.length;i+=4){
  if(d[i+3]<210)continue;
  const r=d[i],g=d[i+1],b=d[i+2],v=Math.max(r,g,b),m=Math.min(r,g,b),delta=v-m;
  if(v<35||m>242)continue;
  const x=i/4%width/s,y=(Math.floor(i/4/width)-(view===0?96:view===1?0:24))/s;
  if(view>=2){
   const u=view===3?256-x:x;
   const lamp=u>=x0-2&&u<x0+w0+2&&y>=h0-25&&y<=h0||u>x1-3&&u<x1+w1+2&&y>=y1-5&&y<=h1+3;
   if(lamp){
    if(hue===0&&(delta>32||r>g*1.18||v<99)||id==='13'&&r>g*1.8||r>b*1.55&&g>r*.47&&g>b*1.6&&hue>60)continue;
    if(id==='04'&&y>61&&y<87&&u<183)continue;
    if(id==='16'&&y>53&&y<80&&(u<45||u>130&&u<164))continue;
   }
   if(u>37&&u<125&&y>54&&y<82&&delta<20&&v<80)continue;
  }
  if(view===1){
   const nose=y>68&&x>139;
   if(nose&&delta<38&&y<91&&hue!==0||nose&&x<156&&y<95&&r>g*1.4&&g>b*1.6&&r>140)continue;
   if(id==='17'&&x>171&&x<236&&y>74&&y<90&&delta<55)continue;
  }
  if(view===0){
   if(x<15&&y>48&&y<65&&r>g*1.48&&(id==='16'||id==='04'||hue===0))continue;
   if(x>225&&y>51&&y<68&&delta<34)continue;
   if(id==='04'&&y>66&&y<75)continue; // lower silver insert
  }
  let a;
  if(hue){
   const angle=60*(v===r?(g-b)/delta:v===g?2+(b-r)/delta:4+(r-g)/delta);
   if(!delta)continue;
   const diff=Math.abs(((angle-hue+540)%360)-180);
   a=clamp((50-diff)/19)*clamp((delta-5)/14);
   if(hue>0&&hue<65&&angle<4)a=0;
  }else{
   a=clamp((58-delta)/26)*clamp((v-60)/55);
   if(view===1&&y>74&&y<93&&(x>139&&x<181||x>225||id==='01'&&x>180))a=0;
   if(view===1&&y>89&&y<110&&x>169&&x<240&&v<75)a=0;
  }
  // The KE70 bonnet picks up a cold sky reflection. Keep its highlights
  // continuous across the panel without colouring the lamps below it.
  if(id==='02'&&view===1&&x>118&&x<233&&y>48&&y<67&&v>58)
   a=Math.max(a,clamp((v-58)/26)*clamp((67-y)/2));
  if(!a)continue;
  const high=clamp((m-213)/40),luma=(.3*r+.58*g+.12*b)*.56+.44*v;
  const light=Math.min(1.43,luma/base);
  for(let k=0;k<3;k++){
   const lit=target[k]*Math.pow(light,.85)+Math.max(0,light-1)*29;
   d[i+k]+=a*(1-high*.94)*(lit-d[i+k]);
  }
 }
 ctx.putImageData(data,0,0);
}
// All readbacks occur on isolated, cached bodies, never on the race surface.
export function dress(ctx,id,view,name,reflection,tint=0){
 if(typeof Path2D==='undefined')return;
 const p=glass(id,view),colour=finishes(id).find(c=>c.name===name);
 if(colour){
  ctx.save();ctx.clip(p);
  const keep=document.createElement('canvas');keep.width=ctx.canvas.width;keep.height=ctx.canvas.height;
  keep.getContext('2d').drawImage(ctx.canvas,0,0);
  finish(ctx,id,view,colour.hex);ctx.drawImage(keep,0,0);ctx.restore();
 }
 ctx.save();ctx.clip(p);
 const top=[134,65,74,74][view];
 const glaze=ctx.createLinearGradient(0,top,0,top+130);
 glaze.addColorStop(0,'#9cb5c8');glaze.addColorStop(.53,'#486175');glaze.addColorStop(1,'#101b28');
 ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.54;ctx.fillStyle=glaze;ctx.fill(p);
 ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=.42;ctx.fillStyle='#000';ctx.fill(p);
 ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=1;
 if(tint){
  ctx.globalCompositeOperation='source-over';ctx.fillStyle='#060d16';
  ctx.globalAlpha=[0,.24,.48,.77][tint]??0;ctx.fill(p);
  ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=1;
 }
 const streak=ctx.createLinearGradient(160,top,222,top+148);
 for(const [x,c] of [[0,'#f1faff00'],[.36,'#ebf9ff27'],[.39,'#eefaff65'],[.41,'#deeaff0c'],[.7,'#8dcfff11'],[1,'#0f223800']])streak.addColorStop(x,c);
 ctx.fillStyle=streak;ctx.fill(p);
 if(reflection){
  ctx.globalAlpha=.23;ctx.translate(ctx.canvas.width,top-22);ctx.scale(-1,1);
  ctx.drawImage(reflection,0,0,reflection.width,reflection.height*.74,0,0,ctx.canvas.width,190);
 }
 ctx.restore();
}
export function roadReflection(ctx,id,right,ox){
 if(typeof Path2D==='undefined'||!ctx.canvas)return;
 ctx.save();ctx.translate(ox,512);ctx.clip(glass(id,right?3:2));
 ctx.globalAlpha*=.16;ctx.translate(768,0);ctx.scale(-1,1);
 const source=ctx.canvas;
 ctx.drawImage(source,0,0,source.width,source.height*.52,0,0,768,242);ctx.restore();
}
