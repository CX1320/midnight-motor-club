import {createOfflineRace} from './offline-race-v1.11.6.mjs';
import {CATALOG,fits} from './performance-catalog.mjs';
import {tyreGeometry,racePoseGeometry} from './race-car-art-v1.11.4.mjs';
import assert from 'node:assert/strict';
let n=0;
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual'])for(const laneChoice of ['left','right'])for(const drag of [true,false]){
 const plate='OWN-123',catalogId=CATALOG.find(p=>p.family==='tyres'&&fits(p,modelId,transmission)).id;
 const player={modelId,transmission,plate,driverName:'Tester',admission:{mode:'driver',plate,inspectedSafety:{}},upgrades:drag?[{catalogId,condition:100}]:[]};
 const race=createOfflineRace({player,laneChoice,opponentId:'02',mode:'driver'});
 const lane=race.view().lanes.find(l=>l.laneId===laneChoice);
 for(const pose of ['close','far']){
  const stock=racePoseGeometry(modelId,pose,laneChoice),geometry={};
  assert.equal(tyreGeometry({stock,geometry},lane),drag?geometry:stock);
 }
 n++;
}
console.log(n,'owned driver tyre selections passed in both close and far views');
