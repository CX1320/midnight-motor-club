const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {manifest,patch,ids}=require('./build.mjs')
const events=require('./events.cjs')
test('requires distinct production identifiers',()=>{
  for(const invalid of [[],[480,2,3],[0,2,3],[1,2,2],['1x',2,3]])
    assert.throws(()=>ids(...invalid))
  assert.deepEqual(ids('11','12','13'),[11,12,13])
})
test('only approved events cross to Steam',()=>{
  const log=[], achieved=new Set()
  const send=events({achievement:{isActivated:id=>achieved.has(id),
    activate:id=>{achieved.add(id);return true}},
    localplayer:{setRichPresence:(k,v)=>log.push([k,v])}})
  for (const x of ['scene:garage','scene:collection','scene:race','scene:private plate',
    null,'constructor','UNAPPROVED','MMC_STREET_WIN','MMC_LICENCED','MMC_STREET_WIN'])send(x)
  assert.deepEqual(log,['Garage','Race','Playing'].map(s=>['steam_display','#MMC_'+s]))
  assert.deepEqual([...achieved],['MMC_STREET_WIN','MMC_LICENCED'])
})
test('staged game disables web update and install paths',()=>{
  for(const file of manifest().files.filter(f=>f==='index.html'||/^graphics-overhaul\/game-v.*js$/.test(f))){
    const out=patch(file,fs.readFileSync('../'+file,'utf8'))
    if(file==='index.html')assert.doesNotMatch(out,/src="pwa\/install-v/)
    else assert.match(out,/function startAutoUpdate\(\)\{ return;/)
  }
})
test('use successful account transactions only',async()=>{
  const file=manifest().files.find(f=>/^pwa\/account-v.*\.js$/.test(f))
  const src=patch(file,fs.readFileSync('../'+file,'utf8'))
  const log=[],window={MMC_ACCOUNT_UID:'player',dispatchEvent:e=>log.push(e.type)}
  let status='loss',licensed=false
  const store={result:async()=>({race:{status}})}
  const track={loadDriver:async()=>({}),loadRulesAcceptance:async()=>licensed,acceptRules:async()=>licensed}
  function method(name){
    const start=src.indexOf('async '+name+'(')
    assert.ok(start>0)
    const body=src.slice(start,src.indexOf('\n }',start)).split(/\n +\},/)[0]
    const end=body.trimEnd().endsWith('}')?'':'}'
    return Function('window','trackStore','getMaccasStore',
      "const auth={currentUser:{uid:'player'}},loaded=true,LICENCE_RULES_VERSION=2;let accountProfile={};return ({"+body+end+'}).'+name)(window,track,()=>store)
  }
  await method('loadLicence')()
  await assert.rejects(method('issueLicence')('Nick'))
  await method('settleMaccas')('a',false)
  assert.deepEqual(log,[])
  licensed=true
  await method('issueLicence')('Nick')
  await method('loadLicence')()
  status='win'
  await method('settleMaccas')('b',true)
  assert.deepEqual(log,['MMC_LICENCED','MMC_LICENCED','MMC_STREET_WIN'])
})
