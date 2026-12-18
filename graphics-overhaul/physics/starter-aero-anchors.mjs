// Literature anchors only. None of these data sets is a validated complete
// factory drag/lift/moment map. Do NOT manufacture frontal area from the
// bounding rectangle or infer lift from Cd. Exact build calibration pending.
const make=x=>Object.freeze({...x,frontalAreaM2:null,frontLiftCoefficient:null,rearLiftCoefficient:null,crosswindMap:null,sources:Object.freeze(x.sources)});
export const STARTER_AERO_ANCHORS=Object.freeze({
 '01':make({cdHint:.32,quality:'third-party estimate',note:'VX V6 Executive sedan automatic and VXII manual catalog estimates, not Holden wind-tunnel data.',
 sources:['https://www.automobile-catalog.com/car/2000/1056020/holden_commodore_executive_v6_sedan__automatic.html','https://www.automobile-catalog.com/car/2001/1056695/holden_commodore_executive_v6_sedan.html']}),
 '02':make({cdHint:.45,quality:'related export body estimate',note:'E70 1.3 export sedan estimate; Australian KE70 bumpers/trim differ, unverified.',
 sources:['https://www.automobile-catalog.com/car/1982/3486740/toyota_corolla_1300.html']}),
 '03':make({cdHint:.31,quality:'related variant published claim',note:'X3 phase-II 3-door European Accent manual and automatic, same published external dimensions. Australian DOHC Sprint exact Cd unverified.',
 sources:['https://www.automobile-catalog.com/car/1998/1162850/hyundai_accent_1_5i_gs_3-dr.html','https://www.automobile-catalog.com/car/1998/1163435/hyundai_accent_1_5i_gs_3-dr_automatic.html']})
});
