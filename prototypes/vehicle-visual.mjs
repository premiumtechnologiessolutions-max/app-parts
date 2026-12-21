// The visual index is not a parts/fitment catalog. Never infer model years
// or accept a different model when an exact reference key is absent.
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const makeAliases = new Map([
 ['vw','volkswagen'], ['mercedes','mercedesbenz'], ['benz','mercedesbenz'],
 ['تويوتا','toyota'], ['نيسان','nissan'], ['كيا','kia'], ['هيونداي','hyundai'],
 ['هوندا','honda'], ['مرسيدس','mercedesbenz'], ['بيامدبليو','bmw'],
 ['ميتسوبيشي','mitsubishi'], ['لاندروفر','landrover'], ['اودي','audi']
]);
const modelAliases = new Map([
 ['toyota:prado','landcruiserprado'], ['toyota:كورولا','corolla'],
 ['toyota:هايلوكس','hilux'], ['toyota:برادو','landcruiserprado'],
 ['kia:بيكانتو','picanto'], ['kia:سبورتاج','sportage'], ['kia:ريو','rio'],
 ['hyundai:توسان','tucson'], ['hyundai:النترا','elantra'], ['hyundai:إلنترا','elantra'],
 ['nissan:صني','sunny'], ['nissan:باترول','patrol']
]);
const makeKey = value => makeAliases.get(normalize(value)) ?? normalize(value);
const modelKey = (make,value) => modelAliases.get(make+':'+normalize(value)) ?? normalize(value);
function key(vehicle) {
 const make = makeKey(vehicle?.make);
 const model = modelKey(make,vehicle?.model);
 const year = String(vehicle?.year??'').trim();
 return make && model && /^\d{4}$/.test(year) ? [make,model,year].join(':') : null;
}
export function createVehicleVisualIndex(manifest) {
 const references = (manifest?.assets??[]).filter(a=>a.market==='LB' && a.mediaType==='image/webp' &&
  ['candidate','approved'].includes(a.reviewState) &&
  a.fitmentEvidence===false && Number.isInteger(a.referenceYear) &&
  /^images\/lb-[a-z0-9-]+-v[1-9][0-9]*\.webp$/.test(a.path));
 const entries = new Map();
 for(const asset of references) {
  const id = key({make:asset.referenceMake,model:asset.referenceModel,year:asset.referenceYear});
  if(!id) continue;
  if(entries.has(id)) entries.set(id,null); // ambiguous cannot show a guessed body style
  else entries.set(id,asset);
 }
 const unique = [...entries.values()].filter(Boolean);
 const makes = [...new Set(unique.map(a=>a.referenceMake))].sort();
 return Object.freeze({
  resolve(vehicle) {return entries.get(key(vehicle))??null;},
  makes: Object.freeze(makes),
  models(make) {return [...new Set(unique.filter(a=>makeKey(a.referenceMake)===makeKey(make)).map(a=>a.referenceModel))].sort();},
  years(make,model) {const m=makeKey(make);return [...new Set(unique.filter(a=>makeKey(a.referenceMake)===m&&modelKey(m,a.referenceModel)===modelKey(m,model)).map(a=>a.referenceYear))].sort((a,b)=>a-b);},
  coverage: Object.freeze({referenceCount:unique.length,makeCount:makes.length,ambiguousCount:[...entries.values()].filter(a=>!a).length,marketCompleteness:null})
 });
}
