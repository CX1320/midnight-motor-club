// Qualitative original axle architectures. No fabricated beam inertia,
// shaft strength, clutch ramp/preload or factory LSD calibration.
const freeze=x=>Object.freeze({...x,front:Object.freeze(x.front),rear:Object.freeze(x.rear),sources:Object.freeze(x.sources)});
export const STARTER_AXLE_ANCHORS=Object.freeze({
 '01':freeze({drive:'RWD',front:{layout:'independent',driven:false},rear:{layout:'independent',driven:true,differentialMount:'sprung-chassis',defaultDifferential:'open',optionalDiffFitment:'verify actual factory option'},sources:[
  'https://www.redbook.com.au/cars/details/2001-holden-commodore-executive-vx-auto/SPOT-ITM-231936/',
  'https://holden.wiki/docs/gmh_sip1/service%20information/vuutility/suspension/sect4avu/sect4avu.html',
  'https://holden.wiki/docs/gmh_sip1/service%20information/v2%20coupe/section%204/v24bc/v24bc.html'
 ]}),
 '02':freeze({drive:'RWD',front:{layout:'independent',driven:false},rear:{layout:'live-axle',driven:true,differentialMount:'unsprung-housing',defaultDifferential:'open',axleRollInertiaKgM2:null},sources:[
  'https://historicdb.fia.com/sites/default/files/car_attachment/1601071201/homologation_form_number_5058_group_a.pdf#page=7',
  'https://www.goauto.com.au/used-car-research/toyota/ke70/1981-10-01/4919.html'
 ]}),
 '03':freeze({drive:'FWD',front:{layout:'independent',driven:true,differentialMount:'sprung-chassis',defaultDifferential:'open'},rear:{layout:'independent',driven:false,subtype:'dual-link',differentialMount:null},sources:[
  'https://www.goauto.com.au/used-car-research/hyundai/x3-excel/1994-11-01/1098.html',
  'https://motorsport.org.au/wp-content/uploads/docs/default-source/manual/race/2024/ra23-group-3e-circuitexcel-2024---1.pdf'
 ]})
});
