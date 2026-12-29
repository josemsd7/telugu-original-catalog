// Display metadata is isolated from eligibility, release-date sorting and audits.
import {parallelMap} from './identity.mjs';

const HOUR=3600000,DAY=24*HOUR;
const validItem=item=>/^tt\d+$/.test(item?.id||'')&&['movie','series'].includes(item.type);
const key=item=>item.type+'/'+item.id;
const matching=(item,entry)=>validItem(item)&&entry?.id===item.id&&entry.type===item.type;
const cleanPlot=value=>{
  if(typeof value!=='string')return '';
  const plot=value.trim();
  if(plot.length<12||plot.length>5000||/<\/?[a-z][^>]*>/i.test(plot))return '';
  if(/^(?:no (?:plot|overview|synopsis|description)|(?:plot|synopsis|overview) (?:unknown|unavailable|not available)|add (?:a |the )?plot|coming soon|earliest telugu ott date reported|first season release:)/i.test(plot))return '';
  return plot;
};

// A reviewed fallback for a specific movie where Cinemeta currently has no plot.
// The synopsis is an original factual summary of the official, identity-matched
// ZEE5 title page; no publisher article prose is reused.
const reviewed={
  'movie/tt28666886':{
    name:'Vrushakarma',year:'2026',
    cast:['Naga Chaitanya Akkineni','Meenakshi Chaudhary','Sparsh Shrivastava'],
    synopsis:'Arjun sets out in search of buried riches and stumbles into an archaeological mystery, where supernatural dangers put his ambitions to the test.',
    sourceUrl:'https://www.zee5.com/movies/details/vrushakarma/0-0-1z51122990'
  }
};

export function displaySynopsis(item,entry={},identity={}){
  if(matching(item,entry)&&cleanPlot(entry.synopsis))return {description:cleanPlot(entry.synopsis),source:'cinemeta',sourceUrl:'https://v3-cinemeta.strem.io/meta/'+key(item)+'.json'};
  const known=reviewed[key(item)];
  if(known&&matching(item,identity)&&item.name===known.name&&identity.name===known.name&&item.releaseInfo===known.year&&identity.year===known.year&&Array.isArray(identity.cast)&&known.cast.every(actor=>identity.cast.includes(actor))){
    return {description:known.synopsis,source:'reviewed',sourceUrl:known.sourceUrl};
  }
  const when=/^\d{4}-\d{2}-\d{2}$/.test(item.ottReleaseDate||'')?item.ottReleaseDate:'';
  const platforms=Array.isArray(item.platforms)?item.platforms.filter(x=>typeof x==='string'&&x.trim()).join(', '):'';
  const premiere=/^\d{4}-\d{2}-\d{2}$/.test(item.firstSeasonReleaseDate||'')?item.firstSeasonReleaseDate:'';
  const release=when||platforms?'Telugu OTT release reported'+(when?' for '+when:'')+(platforms?' on '+platforms:'')+'.':'';
  const first=item.type==='series'&&premiere?'First season premiered '+premiere+'.':'';
  return {description:[first,release].filter(Boolean).join(' ')||'Synopsis unavailable.',source:'reported_facts'};
}
export function synopsisEntry(item,details={}){return details.entries?.[key(item)];}
export async function refreshSynopses(previous={},movies=[],series=[],options={}){
  const now=options.now??Date.now(),checkedAt=new Date(now).toISOString(),fetcher=options.fetcher||fetch;
  const entries={},warnings=[],candidates=[];
  const seen=new Set();
  // Interleave current catalogs so first refresh prioritizes both recent movies
  // and shows without modifying either existing release sequence.
  for(let index=0;index<Math.max(movies.length,series.length);index++){
    for(const item of [movies[index],series[index]]){
      if(!validItem(item)||seen.has(key(item)))continue;
      seen.add(key(item));
      const old=previous.entries?.[key(item)];
      if(matching(item,old)&&old.schemaVersion===1)entries[key(item)]={...old};
      const valid=entries[key(item)];
      const ttl=valid?.state==='ok'?30*DAY:valid?.state==='missing'?7*DAY:6*HOUR;
      if(!valid||!(now-Date.parse(valid.lastAttemptAt||valid.checkedAt)<ttl))candidates.push(item);
    }
  }
  // A rolling bounded backfill avoids turning a display-only field into a long
  // prerequisite for live release publication. Once filled, refresh monthly.
  const max=options.limit??200;
  const batch=candidates.sort((a,b)=>Number(Boolean(entries[key(a)]))-Number(Boolean(entries[key(b)]))).slice(0,max);
  const deadline=options.deadlineMs??180000;
  let attempted=0;
  const start=Date.now();
  await parallelMap(batch,options.concurrency||8,async item=>{
    if(Date.now()-start>=deadline)return;
    const k=key(item),old=entries[k],url='https://v3-cinemeta.strem.io/meta/'+k+'.json';
    attempted++;
    try{
      const response=await fetcher(url,{headers:{Accept:'application/json','User-Agent':'TeluguOriginalCatalog (title synopsis metadata; no playback)'},signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error('Synopsis metadata HTTP '+response.status);
      const {meta}=await response.json();
      if(!matching(item,meta))throw Error('Synopsis metadata identity mismatch');
      const synopsis=cleanPlot(meta.description);
      if(!synopsis&&cleanPlot(old?.synopsis)){
        entries[k]={...old,state:'cached',lastAttemptAt:checkedAt,error:'Synopsis temporarily absent'};
      }else{
        entries[k]={schemaVersion:1,id:item.id,type:item.type,sourceUrl:url,checkedAt,lastAttemptAt:checkedAt,state:synopsis?'ok':'missing',...(synopsis?{synopsis}:{})};
      }
    }catch(error){
      warnings.push(k+': '+String(error.message||error).slice(0,160));
      entries[k]={...(old||{schemaVersion:1,id:item.id,type:item.type,sourceUrl:url}),state:cleanPlot(old?.synopsis)?'cached':'unavailable',lastAttemptAt:checkedAt,error:String(error.message||error).slice(0,160)};
    }
  });
  return {schemaVersion:1,checkedAt,entries,warnings,attempted,pending:Math.max(0,candidates.length-attempted)};
}
