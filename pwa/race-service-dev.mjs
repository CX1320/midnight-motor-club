// Read-only staging service adapter. Existing verified per-plate record,
// no new schema or write rule. Production account hookup/versioning pending.
import {cleanComponent,initialComponent} from './service-v1.3.28.mjs';
import {normalizeServiceInputs} from '../graphics-overhaul/physics/service-inputs.mjs';
export async function loadRaceServiceSnapshot({account,sdk,db,auth}){
 const uid=auth.currentUser?.uid;
 if(!uid)throw Error('Account required');
 const before=await account.ensureStarterVehicle();
 const plate=before.plate;
 const [,,settings,offset,plug]=await Promise.all([
  account.loadOilService(),account.loadServiceComponents(),account.loadPlugSettings(),account.loadTiming(),
  sdk.getDocFromServer(sdk.doc(db,'vehicleService',plate,'items','plug'))
 ]);
 const after=await account.ensureStarterVehicle();
 if(auth.currentUser?.uid!==uid||before.plate!==after.plate||before.modelId!==after.modelId)throw Error('Vehicle or account changed during inspection');
 const realPlug=plug.exists()?cleanComponent('plug',plug.data()):initialComponent('plug');
 const inspection=account.getVehicleInspection(plate);
 if(inspection?.sparkPlug?.installed!==realPlug.installed||inspection.sparkPlug.appearance!==realPlug.appearance)throw Error('Service changed during inspection; retry');
 return normalizeServiceInputs(plate,{...inspection,sparkPlug:{installed:realPlug.installed,appearance:realPlug.appearance,condition:realPlug.condition}},settings,offset);
}
