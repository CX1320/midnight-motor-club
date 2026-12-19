// Test the real title screen, account, garage and device store. Only the two
// external Google identity modules are replaced. No account or network needed.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://mmc.test';
const mock={
 'firebase-app.js':`
  export function initializeApp(config,name){
   if(!config.projectId)throw Error('Missing Firebase configuration');
   return {name};
  }`,
 'firebase-auth.js':`
  export const inMemoryPersistence={},browserPopupRedirectResolver={};
  export class GoogleAuthProvider{setCustomParameters(options){this.options=options}}
  const fixture=window.identityFixture={attempts:0,exits:0};
  export function initializeAuth(app,options){
   fixture.memoryOnly=options.persistence===inMemoryPersistence;
   fixture.popup=options.popupRedirectResolver===browserPopupRedirectResolver;
   return fixture.session={currentUser:null};
  }
  export async function signInWithPopup(session,provider){
   fixture.attempts++;fixture.prompt=provider.options?.prompt;
   const response=window.identityResponse||'success';
   if(response==='delayed')await new Promise(resolve=>fixture.accept=resolve);
   if(response.startsWith('auth/'))throw Object.assign(Error('Mock sign-in failed'),{code:response});
   const user={uid:'google-fixture',emailVerified:response!=='unverified',
     providerData:[{providerId:response==='other-provider'?'password':'google.com'}]};
   session.currentUser=user;return {user};
  }
  export async function signOut(session){
   if(fixture.failExit)throw Error('Mock sign-out failed');
   fixture.exits++;session.currentUser=null;
  }`
};
async function test(context,page){
 const unexpected=[],identities=[],errors=[];
 await context.routeWebSocket('**/*',socket=>{unexpected.push(socket.url());return socket.close()});
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  const module=url.pathname.match(/^\/firebasejs\/[\d.]+\/(firebase-(?:app|auth)\.js)$/)?.[1];
  if(url.origin==='https://www.gstatic.com'&&module){
   identities.push(module);
   return route.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':origin},body:mock[module]});
  }
  if(url.origin!==origin||/firestore/i.test(url.pathname)){
   unexpected.push(url.href);return route.abort();
  }
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
  return route.fulfill({path:file});
 });
 page.on('pageerror',err=>errors.push(err.message));
 page.setDefaultTimeout(7000);
 const click=s=>page.locator(s).click();
 const title=async()=>{
  await page.waitForSelector('#device-play:enabled');
  await page.waitForSelector('#google-login:enabled');
  assert.equal(await page.locator('#cloud-play').count(),0);
 };
 const garage=async()=>{
  await page.waitForSelector('#game[data-scene="garage"][data-licence="locked"]');
  await page.waitForFunction(()=>window.MMCAccount?.canSwitchGarage?.());
 };
 const progress=()=>page.evaluate(async()=>({
  uid:window.MMC_ACCOUNT_UID,deviceOnly:MMCAccount.deviceOnly,
  profile:MMCAccount.getProfile(),vehicle:await MMCAccount.ensureStarterVehicle()
 }));
 const options=async()=>{
  if(!await page.locator('#options-panel').isVisible())await click('#options-toggle');
 };
 const returnToTitle=async()=>{
  await options();await click('#change-garage');await title();
 };
 const signIn=async response=>{
  await page.evaluate(value=>window.identityResponse=value,response);
  await click('#google-login');
 };
 try{
  await page.goto(origin+'/index.html');await title();
  assert.deepEqual(identities,[],'Google SDK loaded before a sign-in request');
  await context.setOffline(true);
  await signIn('success');
  await page.locator('#login-status').filter({hasText:/connection|offline/i}).waitFor();
  await title();assert.deepEqual(identities,[]);
  await click('#device-play');await click('#choices [data-car="02"]');
  await click('#transmission-manual');await click('#transmission-confirm');await garage();
  const guest=await progress();
  assert.equal(guest.deviceOnly,true);assert.equal(guest.uid,'mmc-local-tester');
  assert.deepEqual(guest.profile,{id:'02',transmission:'manual',cash:500,rep:0});
  assert.match(guest.vehicle.plate,/^[A-Z]{3}-\d{3}$/);
  await context.setOffline(false);
  await returnToTitle();assert.deepEqual(identities,[]);
  for(const [response,message] of [
   ['auth/popup-closed-by-user',/cancelled/i],['auth/popup-blocked',/pop-ups/i],
   ['auth/network-request-failed',/connection/i],['unverified',/unable to sign in/i],
   ['other-provider',/unable to sign in/i]
  ]){
   await signIn(response);
   await page.locator('#login-status').filter({hasText:message}).waitFor();
   await title();
   assert.equal(await page.evaluate(()=>identityFixture.session.currentUser),null);
   assert.equal(await page.locator('#game').isVisible(),false);
  }
  await signIn('success');await garage();
  assert.deepEqual(identities.slice().sort(),['firebase-app.js','firebase-auth.js']);
  assert.deepEqual(await page.evaluate(()=>{
   const {memoryOnly,popup,prompt,attempts,exits,session}=identityFixture;
   return [memoryOnly,popup,prompt,attempts,exits,session.currentUser.uid];
  }),[true,true,'select_account',6,2,'google-fixture']);
  assert.deepEqual(await progress(),guest,'Google identity must keep the same device and plate');
  await options();await page.waitForSelector('#sign-out:visible');
  assert.match(await page.locator('#account-status').innerText(),/Google signed in/i);
  await page.evaluate(()=>identityFixture.failExit=true);await click('#sign-out');
  await page.locator('#account-status').filter({hasText:/sign-out failed/i}).waitFor();
  assert.deepEqual(await progress(),guest);
  await page.evaluate(()=>identityFixture.failExit=false);await click('#sign-out');
  await page.waitForSelector('#sign-out',{state:'hidden'});
  assert.equal(await page.evaluate(()=>identityFixture.session.currentUser),null);
  assert.deepEqual(await progress(),guest);
  // Delayed popup completion cannot silently change the chosen guest session.
  await returnToTitle();await signIn('delayed');
  await page.waitForFunction(()=>!!window.identityFixture?.accept);
  await click('#device-play');await garage();
  await page.evaluate(()=>identityFixture.accept());
  await page.waitForFunction(()=>identityFixture.exits===1);
  assert.equal(await page.evaluate(()=>identityFixture.session.currentUser),null);
  assert.deepEqual(await progress(),guest);
  await options();assert.equal(await page.locator('#sign-out').isVisible(),false);
  // Leave a successful Google session without an explicit sign-out. Reopening
  // the game offline must restore the garage without reloading Google modules.
  await returnToTitle();await signIn('success');await garage();
  const calls=identities.length;
  await context.setOffline(true);await page.goto(origin+'/index.html');await garage();
  assert.equal(identities.length,calls);
  assert.equal(await page.evaluate(()=>typeof window.identityFixture),'undefined');
  assert.deepEqual(await progress(),guest);
  await options();assert.equal(await page.locator('#sign-out').isVisible(),false);
  assert.deepEqual(await page.evaluate(async()=>(await indexedDB.databases()).map(d=>d.name)),['mmc-device-test-v1']);
  assert.deepEqual(unexpected,[],'Unexpected network or Firestore request');
  assert.deepEqual(errors,[]);
  console.log('Google identity passed cancellation, failure, offline play, same garage, session-only login, sign-out and late popup handling. No Firestore requests.');
 }catch(error){
  console.error({identities,unexpected,errors,screen:(await page.locator('body').innerText()).slice(0,600)});
  throw error;
 }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
  await test(context,await context.newPage());
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
