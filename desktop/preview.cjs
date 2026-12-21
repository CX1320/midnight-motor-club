const {app, BrowserWindow, protocol, dialog} = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const {files} = require('./config.json')
const origin = 'mmc://game'
const allowed = new Set(files)
const types = {html:'text/html', js:'text/javascript', mjs:'text/javascript', css:'text/css',
  webp:'image/webp', png:'image/png', jpg:'image/jpeg', mp3:'audio/mpeg',
  woff:'font/woff', webmanifest:'application/manifest+json', json:'application/json'}

protocol.registerSchemesAsPrivileged([{scheme:'mmc', privileges:{
  standard:true, secure:true, supportFetchAPI:true, corsEnabled:true
}}])
app.on('window-all-closed', () => app.quit())

async function run() {
  if (!app.requestSingleInstanceLock()) return app.quit()
  await app.whenReady()
  const win = new BrowserWindow({title:'Midnight Motor Club', width:1280,height:800,
    fullscreen:true,autoHideMenuBar:true,backgroundColor:'#111923',
    webPreferences:{partition:'persist:mmc-preview-v1',
      sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false,
      }})
  const wc = win.webContents
  const session = wc.session
  session.setPermissionRequestHandler((_wc,_permission,reply)=>reply(false))
  session.setPermissionCheckHandler(()=>false)
  session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},
    (_details,done)=>done({cancel:true}))
  session.protocol.handle('mmc',async request=>{
    const url = new URL(request.url)
    const file = url.pathname.slice(1)
    if (url.host!=='game' || !allowed.has(file)) return new Response(null,{status:404})
    const bytes = await fs.readFile(path.join(__dirname,'game',file))
    return new Response(bytes,{headers:{'Content-Type':types[file.split('.').pop()]||'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data:; object-src 'none'; frame-src 'none'; base-uri 'none'"}})
  })
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',(event,url)=>{
    if (url.split('?')[0]!==origin+'/index.html') event.preventDefault()
  })
  wc.on('before-input-event', (event,input)=>{
    if(input.type==='keyDown' && input.key==='F11'){ event.preventDefault(); win.setFullScreen(!win.isFullScreen()) }
    if(input.type==='keyDown' && input.control && input.key.toLowerCase()==='q') win.close()
  })
  await win.loadURL(origin+'/index.html?device=1')
}
run().catch(error=>{
  console.error(error)
  dialog.showErrorBox('Midnight Motor Club','Extract the complete preview archive before opening MMC.\n'+error.message)
  app.exit(1)
})
