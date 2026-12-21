import {modelNames} from './model-names-v1.16.26.mjs';
// NPC car meet; stakes are virtual MMC currency, not real money.
export const MACCAS_ENTRY=10,MACCAS_POT=20;
export const MACCAS_NPCS=Object.freeze([
 {id:'mc-1',modelId:'01',model:modelNames['01'],name:'Shane',plate:'MCA-101',paint:'#d1d3d4'},
 {id:'mc-2',modelId:'02',model:modelNames['02'],name:'Kyle',plate:'MCA-102',paint:'#d1d3d4'},
 {id:'mc-3',modelId:'03',model:modelNames['03'],name:'Tash',plate:'MCA-103',paint:'#d1d3d4'}
].map(Object.freeze));
export const isStreetVenue=venue=>venue==='cash-days'||venue==='maccas';
