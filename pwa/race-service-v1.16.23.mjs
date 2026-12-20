import {snapshot} from './systems-store-v1.16.23.mjs';
import {endurance,isIridium,cleanComponent,initialComponent,plugSupplier,plugLines} from './service-v1.16.23.mjs';
import {normalizeServiceInputs} from '../graphics-overhaul/physics/service-inputs-v1.16.7.mjs';
export async function loadRaceServiceSnapshot({account,sdk,db,auth}){
 const uid=auth.currentUser?.uid;
 if(!uid)throw Error('Account required');
 const before=await account.ensureStarterVehicle();
 const plate=before.plate;
 const [,,settings,offset,plug,carb,mechanics,motor]=await Promise.all([
  account.loadOilService(),account.loadServiceComponents(),account.loadPlugSettings(),account.loadTiming(),
  sdk.getDocFromServer(sdk.doc(db,'vehicleService',plate,'items','plug')),
  sdk.getDocFromServer(sdk.doc(db,'vehicleCarby',plate)),
  sdk.getDocFromServer(sdk.doc(db,'vehicleSystems',plate)),
  sdk.getDocFromServer(sdk.doc(db,'engineProjects',uid))
 ]);
 const after=await account.ensureStarterVehicle();
 if(auth.currentUser?.uid!==uid||before.plate!==after.plate||before.modelId!==after.modelId)throw Error('Vehicle or account changed during inspection');
 const realPlug=plug.exists()?cleanComponent('plug',plug.data()):initialComponent('plug');
 const inspection=account.getVehicleInspection(plate);
 if(inspection?.sparkPlug?.installed!==realPlug.installed||inspection.sparkPlug.appearance!==realPlug.appearance)throw Error('Service changed during inspection; retry');
 let service=normalizeServiceInputs(plate,{...inspection,sparkPlug:{installed:realPlug.installed,appearance:realPlug.appearance,condition:realPlug.condition}},settings,offset);
 service={...service,systems:snapshot(mechanics.data(),motor.data()?.installed??'stock'),coolantQuality:(inspection.coolantQuality??100)/100,coolantRevision:inspection.coolantRevision??0};
 if(carb.data()?.raceButton)service={...service,raceButton:carb.data().raceButton};
 if(carb.data()?.byEngine)service={...service,carbyByEngine:carb.data().byEngine};
 // A fine electrode retains spark quality longer. Stored wear and failed
 // plugs stay untouched, as do the player's actual gap and heat range.
 const c=service.sparkPlug.condition,retention=endurance(realPlug.stockId)?.56:plugLines[plugSupplier(realPlug.stockId)]?.retention??.4;
 return isIridium(realPlug.stockId)&&c>0?{...service,sparkPlug:{...service.sparkPlug,condition:c+retention*c*(1-c)}}:service;
}
