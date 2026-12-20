// A fitted tyre item carries both axles. Preserve the stock compound on
// runners and never give them the powered tyre's grip multiplier.
export const runnerWidthM=.115;
export function wheelSet(tyre,drive){
 const upgraded=!!tyre&&!tyre.factory;
 const paired=upgraded&&drive!=='AWD';
 return {upgraded,paired,runner:paired?(drive==='FWD'?'rear':'front'):null};
}
