const {ipcRenderer} = require('electron')
window.addEventListener('DOMContentLoaded',()=>{
  const shell=document.getElementById('mmc-shell')
  const update=()=>ipcRenderer.send('mmc-event','scene:'+shell.dataset.scene)
  new MutationObserver(update).observe(shell,{attributes:true,attributeFilter:['data-scene']})
  update()
  for (const name of ['MMC_LICENCED','MMC_STREET_WIN'])
    window.addEventListener(name,()=>ipcRenderer.send('mmc-event',name))
})
