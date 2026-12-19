(() => {
  'use strict';
  const key='mmc-menu-sound',volumeKey='mmc-volume', shell=document.getElementById('mmc-shell');
  const toggle=document.getElementById('menu-sound-toggle'),slider=document.getElementById('volume-slider'),volumeLabel=document.getElementById('volume-value');
  const Audio=window.AudioContext||window.webkitAudioContext;
  let enabled=true,volume=100,context=null,buffer=null,master=null;
  const clampVolume=value=>Math.max(0,Math.min(100,Math.round(Number(value))));
  try{enabled=localStorage.getItem(key)!=='off';const saved=localStorage.getItem(volumeKey);if(saved!==null&&saved.trim()&&Number.isFinite(Number(saved)))volume=clampVolume(saved);}catch{}
  const isMenu=()=>!['race','racing'].includes(shell.dataset.scene);
  function sync(){
    toggle.textContent='Menu sound: '+(enabled?'On':'Off');
    toggle.setAttribute('aria-pressed',String(enabled));
    slider.value=String(volume);volumeLabel.textContent=volume+'%';
    if(master)master.gain.value=volume/100;
  }
  // One short, original mechanical transient, synthesized once on-device.
  // No network requests, looping audio, timers or external sound assets.
  function makeClick(ctx){
    const rate=ctx.sampleRate,length=Math.max(1,Math.floor(rate*.035));
    const result=ctx.createBuffer(1,length,rate),data=result.getChannelData(0);
    let seed=1320,previous=0;
    for(let i=0;i<length;i++){
      const t=i/rate;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const noise=seed/4294967296*2-1,high=noise-previous*.82;previous=noise;
      const attack=Math.min(1,t/.0007),decay=Math.exp(-t/.006);
      const tick=.058*high+.088*Math.sin(2*Math.PI*1650*t)+.052*Math.sin(2*Math.PI*480*t);
      const second=t>.008?.025*Math.exp(-(t-.008)/.003)*Math.sin(2*Math.PI*1050*(t-.008)):0;
      // Four times the previous amplitude (+12 dB), with headroom.
      data[i]=Math.max(-.8,Math.min(.8,4*(tick*attack*decay+second)*Math.max(0,1-t/.035)));
    }
    return result;
  }
  function getAudio(){
    if(!Audio||!enabled||volume===0||!isMenu())return null;
    try{
      if(!context||context.state==='closed'){context=new Audio();buffer=null;master=context.createGain();master.gain.value=volume/100;master.connect(context.destination);}
      return context;
    }catch{return null;}
  }
  function unlock(event){
    if(!event.isTrusted)return;
    const ctx=getAudio();
    if(ctx&&ctx.state==='suspended')try{Promise.resolve(ctx.resume()).catch(()=>{});}catch{}
  }
  function play(ctx){
    if(!enabled||volume===0||!isMenu()||ctx.state!=='running')return;
    try{
      if(!buffer)buffer=makeClick(ctx);
      const source=ctx.createBufferSource();source.buffer=buffer;
      source.connect(master);source.onended=()=>{try{source.disconnect();}catch{}};
      source.start();
    }catch{} // Sound must never interfere with the button action.
  }
  function clickSound(event){
    const ctx=getAudio();if(!ctx)return;
    if(ctx.state==='running'){play(ctx);return;}
    // Browser autoplay policy may require a first trusted touch or key.
    // Avoid a backlog of synthetic controller clicks while audio is locked.
    if(event.isTrusted){try{Promise.resolve(ctx.resume()).then(()=>play(ctx)).catch(()=>{});}catch{}}
  }
  function handleClick(event){
    const button=event.target?.closest?.('button,[role="button"],summary');
    if(!button||button.id==="scrap-pile"||button===toggle||button.disabled||button.getAttribute('aria-disabled')==='true'||button.closest('[hidden]'))return;
    clickSound(event);
  }
  toggle.addEventListener('click',event=>{
    enabled=!enabled;
    try{localStorage.setItem(key,enabled?'on':'off');}catch{}
    sync();
    if(enabled)clickSound(event);
  });
  slider.addEventListener('input',()=>{
    const next=Number(slider.value);if(!Number.isFinite(next))return;
    volume=clampVolume(next);try{localStorage.setItem(volumeKey,String(volume));}catch{}sync();
  });
  slider.addEventListener('change',event=>clickSound(event));
  // A short metal scrape and two loose hardware impacts. Triggered by
  // the search animation only, through the same gain as the menu sound.
  let rummageBuffer;
  function rummage(){
    const ctx=getAudio();
    if(!ctx||ctx.state!=='running')return;
    try{
      if(!rummageBuffer){
        const rate=ctx.sampleRate;
        rummageBuffer=ctx.createBuffer(1,Math.ceil(.36*rate),rate);
        const out=rummageBuffer.getChannelData(0);
        let seed=3957,prev=0;
        for(let i=0;i<out.length;i++){
          const t=i/rate;
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          const noise=seed/2147483648-1;
          let v=.039*(noise-prev*.75)*Math.sin(Math.PI*Math.min(1,t/.195))**2;
          prev=noise;
          for(const [delay,freq,gain] of [[.068,890,.113],[.203,1270,.086]]){
            const u=t-delay;
            if(u<0)continue;
            const phase=2*Math.PI*freq*u;
            v+=gain*Math.min(1,u*1100)*Math.exp(-u*33)*(Math.sin(phase)+.44*Math.sin(phase*2.67)+.29*Math.sin(phase*3.94));
          }
          out[i]=v;
        }
      }
      const src=ctx.createBufferSource();
      src.buffer=rummageBuffer;src.playbackRate.value=.8+Math.random()*.35;
      src.connect(master);src.onended=()=>src.disconnect();src.start();
    }catch{}
  }
  window.MMCAudioSettings=Object.freeze({getVolume:()=>volume/100,rummage});
  document.addEventListener('pointerdown',unlock,{passive:true,capture:true});
  document.addEventListener('keydown',unlock,true);
  document.addEventListener('click',handleClick,true);
  sync();
})();
