import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.dirname(here)
const read = file=>fs.readFileSync(file,'utf8')
const write = (file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2))
export function ids(...args) {
  if (args.length!==3 || args.some(s=>!(/^[1-9]\d*$/.test(s)) || +s>=2**32 || +s===480)
      || new Set(args.map(Number)).size!==3) throw Error('Supply MMC App ID, Windows depot ID and Linux depot ID')
  return args.map(Number)
}
export function manifest() {
  const name=read(path.join(root,'sw.js')).match(/pwa\/test-files-v[\d.]+\.js/)?.[0]
  if (!name) throw Error('Offline manifest missing')
  const source=read(path.join(root,name))
  const files=JSON.parse(source.match(/MMC_TEST_FILES=Object.freeze\((\[[\s\S]*?\])\)/)[1])
  if (!files.includes('index.html') || files.some(f=>!/^(index\.html|manifest\.webmanifest|(?:graphics-overhaul|pwa)\/[\w./-]+)$/.test(f)||f.includes('..')))
    throw Error('Unexpected runtime path')
  return {files,version:source.match(/MMC_TEST_VERSION='([\d.]+)'/)[1]}
}
function change(s,from,to) {
  const parts=s.split(from)
  if (parts.length!==2) throw Error('Review Steam hook: '+from)
  return parts.join(to)
}
export function patch(file,s) {
  if (file==='index.html') {
    s=change(s,'Test garage','Local garage')
    s=change(s,'No login required','Saved on this device')
    s=change(s,'</head>','<style>#google-login,#install-app,#sign-out,#device-note{display:none!important}</style></head>')
    s=change(s,/<script src="pwa\/install-v[\d.]+\.js"><\/script>/,'')
  } else if (/^graphics-overhaul\/game-v[\d.]+\.js$/.test(file)) {
    s=change(s,'function startAutoUpdate(){','function startAutoUpdate(){ return;')
  } else if (/^pwa\/account-v[\d.]+\.js$/.test(file)) {
    const notify=name=>'window.dispatchEvent(new Event("'+name+'"));'
    s=change(s,'login.onclick=googleLogin;','login.disabled=true;')
    s=change(s,'return {driver,licensed:!!driver&&licensed===true};',
      'if(driver&&licensed===true)'+notify('MMC_LICENCED')+'return {driver,licensed:!!driver&&licensed===true};')
    s=change(s,'return {driver,licensed:true};',notify('MMC_LICENCED')+'return {driver,licensed:true};')
    const start=s.indexOf('async settleMaccas(')
    if(start<0) throw Error('Missing street result')
    const end=s.indexOf('\n },',start)
    if(end<0) throw Error('Review street result')
    s=s.slice(0,start)+change(s.slice(start,end),'return result;',
      "if(result.race?.status==='win')"+notify('MMC_STREET_WIN')+'return result;')+s.slice(end)
  }
  return s
}
async function build() {
  const {packager}=await import('@electron/packager')
  const preview=process.argv.length===3 && process.argv[2]==='--preview'
  const [appId,win,linux]=preview?[]:ids(...process.argv.slice(2))
  const {files,version}=manifest()
  const out=path.join(here,preview?'playtest':'out'), stage=path.join(out,'stage')
  fs.rmSync(stage,{recursive:true,force:true})
  fs.mkdirSync(stage,{recursive:true})
  for (const prefix of ['pwa/account-v','graphics-overhaul/game-v'])
    if(files.filter(f=>f.startsWith(prefix)&&f.endsWith('.js')).length!==1)throw Error('Review '+prefix)
  for (const file of files) {
    const src=path.join(root,file),dst=path.join(stage,'game',file)
    if(!fs.realpathSync(src).startsWith(root+path.sep)||!fs.statSync(src).size)throw Error(file)
    fs.mkdirSync(path.dirname(dst),{recursive:true})
    if(/\.(html|js)$/.test(file))fs.writeFileSync(dst,patch(file,read(src)))
    else fs.copyFileSync(src,dst)
  }
  for(const f of preview?['preview.cjs']:['main.cjs','events.cjs','preload.cjs'])fs.copyFileSync(path.join(here,f),path.join(stage,f))
  write(path.join(stage,'config.json'),{appId,files})
  write(path.join(stage,'package.json'),{name:preview?'mmc-preview':'mmc',productName:preview?'MMC Preview':'Midnight Motor Club',main:preview?'preview.cjs':'main.cjs',version})
  const depots=[]
  for(const [platform,id,arch] of [['linux',linux,'linux64'],['win32',win,'win64']]){
    const lib=path.join(stage,'node_modules/steamworks.js')
    fs.rmSync(lib,{recursive:true,force:true})
    if(!preview)fs.cpSync(path.join(here,'node_modules/steamworks.js'),lib,{
      recursive:true,filter:f=>!f.endsWith('.lib')&&(!f.includes(path.sep+'dist'+path.sep)||f.includes(path.sep+'dist'+path.sep+arch))})
    const [folder]=await packager({dir:stage,out,platform,arch:'x64',name:'MMC',executableName:'MMC',
      electronVersion:JSON.parse(read(path.join(here,'package.json'))).devDependencies.electron,
      asar:false,prune:false,overwrite:true})
    depots.push('  "'+id+'" { "FileMapping" { "LocalPath" "'+path.basename(folder)+'/*" "DepotPath" "." "Recursive" "1" } }')
  }
  if(preview)return
  fs.writeFileSync(path.join(out,'preview.vdf'),[
    '"AppBuild"','{',' "AppID" "'+appId+'"',' "Desc" "MMC '+version+'"',' "Preview" "1"',
    ' "ContentRoot" "."',' "BuildOutput" "logs"',' "Depots"',' {',...depots,' }','}'
  ].join('\n'))
}
if(process.argv[1]===fileURLToPath(import.meta.url))build().catch(error=>{console.error(error);process.exitCode=1})
