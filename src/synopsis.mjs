// Display metadata is isolated from eligibility, release-date sorting and audits.
import {parallelMap} from './identity.mjs';

const HOUR=3600000,DAY=24*HOUR;
const validItem=item=>/^tt\d+$/.test(item?.id||'')&&['movie','series'].includes(item.type);
const key=item=>item.type+'/'+item.id;
const matching=(item,entry)=>validItem(item)&&entry?.id===item.id&&entry.type===item.type;
const source=item=>'https://v3-cinemeta.strem.io/meta/'+key(item)+'.json';
export function cleanRating(value){
  const rating=typeof value==='number'&&Number.isFinite(value)?String(value):typeof value==='string'?value.trim():'';
  return /^(?:[1-9](?:\.[0-9])?|10(?:\.0)?)$/.test(rating)?(rating.includes('.')?rating:rating+'.0'):undefined;
}
export function verifiedRating(item,entry){
  return matching(item,entry)&&entry.sourceUrl===source(item)?cleanRating(entry.imdbRating):undefined;
}
export function ratingField(item,synopsis,details){
  const left=verifiedRating(item,synopsis),right=verifiedRating(item,details);
  const stamp=entry=>Date.parse(entry?.ratingCheckedAt||entry?.checkedAt)||0;
  const score=right&&(!left||stamp(details)>stamp(synopsis))?right:left;
  return score?{imdbRating:score}:{};
}
const cleanPlot=value=>{
  if(typeof value!=='string')return '';
  const plot=value.trim();
  if(plot.length<12||plot.length>5000||/<\/?[a-z][^>]*>/i.test(plot))return '';
  if(/^(?:no (?:plot|overview|synopsis|description)|(?:plot|synopsis|overview) (?:unknown|unavailable|not available)|add (?:a |the )?plot|coming soon|plot synopsis unavailable|telugu (?:ott|season) release reported|earliest telugu ott date reported|first season release:|first season premiered)/i.test(plot))return '';
  return plot;
};

// Reviewed synopsis records contain original, concise plot paraphrases from identity-checked public title sources. They are display-only, durable across refreshes, and never create eligibility or alter ordering.
// For records lacking cast in the catalog identity cache, an exact IMDb title ID was verified against independent title/year/credit evidence before review. If cast becomes available, a corroborating reviewed participant is required.
const reviewed={
  "movie/tt28666886": {
    "name": "Vrushakarma",
    "year": "2026",
    "cast": [
      "Naga Chaitanya Akkineni",
      "Meenakshi Chaudhary",
      "Sparsh Shrivastava"
    ],
    "synopsis": "Arjun sets out in search of buried riches and stumbles into an archaeological mystery, where supernatural dangers put his ambitions to the test.",
    "sourceUrl": "https://www.zee5.com/movies/details/vrushakarma/0-0-1z51122990"
  },
  "movie/tt33044571": {
    "name": "Aakasamlo Oka Tara",
    "year": "2026",
    "cast": [
      "Dulquer Salmaan",
      "Satvika Veeravalli"
    ],
    "synopsis": "Kalpana, a girl from rural Andhra Pradesh, pursues her ambition of exploring space with help from a man who believes in her when others do not.",
    "sourceUrl": "https://www.netflix.com/title/81994052"
  },
  "movie/tt32324552": {
    "name": "Ranabaali",
    "year": "2026",
    "cast": [
      "Vijay Deverakonda",
      "Rashmika Mandanna",
      "Arnold Vosloo"
    ],
    "synopsis": "During the devastating famine of the late nineteenth century, a warrior from Rayalaseema stands against colonial injustice and a British official threatening his community.",
    "sourceUrl": "https://www.netflix.com/title/81900289"
  },
  "movie/tt52922878": {
    "name": "Challenge",
    "year": "2026",
    "cast": [
      "Harshavardhan"
    ],
    "synopsis": "After a disagreement about chores, two siblings insist they can take over the household work for a Sunday and discover how much effort their parents put into everyday life.",
    "sourceUrl": "https://skycmedia.com/en/movies/challenge-ott-movie-review-16784",
    "identityUrl": "https://www.imdb.com/title/tt52922878/",
    "director": "Satish Vegesna"
  },
  "movie/tt28629017": {
    "name": "Mana ShankaraVaraprasad Garu",
    "year": "2026",
    "cast": [
      "Chiranjeevi",
      "Nayanthara"
    ],
    "synopsis": "A security officer assumes a new identity to reconnect with his estranged family, juggling a dangerous assignment and an unexpected romantic rival.",
    "sourceUrl": "https://www.zee5.com/movies/details/mana-shankara-vara-prasad-garu/0-0-1z5904059",
    "aliases": [
      "Mega 157"
    ]
  },
  "movie/tt27881494": {
    "name": "Telusu Kadha",
    "year": "2025",
    "cast": [
      "Raashi Khanna",
      "Srinidhi Shetty"
    ],
    "synopsis": "Varun marries Anjali after a painful separation, but the return of his former girlfriend unsettles his marriage and forces him to confront unresolved feelings.",
    "sourceUrl": "https://www.netflix.com/title/82020122",
    "aliases": [
      "Telusu Kada"
    ]
  },
  "movie/tt11773426": {
    "name": "Kingdom",
    "year": "2025",
    "cast": [
      "Vijay Deverakonda"
    ],
    "synopsis": "A police officer searches for his missing brother and infiltrates a criminal organization on an undercover assignment, only to encounter someone tied to his own past.",
    "sourceUrl": "https://www.netflix.com/title/81678097",
    "aliases": [
      "Vd12"
    ],
    "boundProviderUrl": "https://www.netflix.com/in/title/81678097",
    "director": "Gowtam Tinnanuri"
  },
  "movie/tt31711509": {
    "name": "Haddhu Ledhu Raa",
    "year": "2024",
    "cast": [
      "Ashish Gandhi",
      "Ashok",
      "Hrithika Srinivas"
    ],
    "synopsis": "Childhood friends are pushed into a dangerous conflict with a formidable adversary, putting their loyalty and courage to the test.",
    "sourceUrl": "https://www.youtube.com/watch?v=nlN0OGpfOsI",
    "allowUncredited": true,
    "identityUrl": "https://www.imdb.com/title/tt31711509/"
  },
  "movie/tt28630710": {
    "name": "Viswam",
    "year": "2024",
    "cast": [
      "Kavya Thapar",
      "Jisshu Sengupta"
    ],
    "synopsis": "A man whose family died in a terrorist attack uncovers a dangerous conspiracy while falling in love with a costume designer. He must protect a child who witnessed a murder.",
    "sourceUrl": "https://www.aha.video/movie/viswam-telugu"
  },
  "movie/tt32089590": {
    "name": "Bhale Unnade",
    "year": "2024",
    "cast": [
      "Raj Tarun",
      "Manisha Kandkur"
    ],
    "synopsis": "Radha, an unconventional saree draper, falls in love with Krishna. Their engagement brings questions about intimacy, masculinity and their differing expectations of a relationship.",
    "sourceUrl": "https://www.123telugu.com/reviews/bhale-unnade-telugu-movie-review.html"
  },
  "movie/tt24227752": {
    "name": "Raa Raa Penimiti",
    "year": "2023",
    "cast": [
      "Nandita Swetha"
    ],
    "synopsis": "Separated from her husband during the pandemic, a woman spends her days longing for their reunion, reflecting on love and the loneliness of waiting.",
    "sourceUrl": "https://www.primevideo.com/detail/0JVKIEC4BZLRZZMHEV05UGB2IB",
    "aliases": [
      "Raa Raa... Penimiti"
    ]
  },
  "movie/tt17493810": {
    "name": "Maya Lo",
    "year": "2023",
    "cast": [
      "Naresh Agastya",
      "Bhavana Vazhapandal"
    ],
    "synopsis": "A journey together leads Krish and Sindhu to revisit their shared history, untangling old disagreements and the role their friend Maya played in their relationship.",
    "sourceUrl": "https://www.primevideo.com/detail/0GXAVD0766U4VX8LK9ALPGZEU5",
    "aliases": [
      "#MayaLo"
    ]
  },
  "movie/tt21983580": {
    "name": "Rahasya",
    "year": "2022",
    "cast": [
      "Nivas Sistu"
    ],
    "synopsis": "When a suspected terrorist is found murdered in Visakhapatnam, investigators Vishwa Tej and Vedavathi must unravel the case despite their sharply different beliefs.",
    "sourceUrl": "https://www.ottplay.com/news/rahasya-ott-release-date-when-and-where-to-watch-nivas-sistu-sarah-aachars-thriller/f72f327c57961"
  },
  "series/tt29494549": {
    "name": "Mr.Nagabushanam",
    "year": "2023",
    "cast": [
      "Ram Nitin",
      "Ram Nithin",
      "Mounika Reddy"
    ],
    "synopsis": "A travel-loving software engineer keeps rejecting marriage proposals, but lockdown and an online reunion with a childhood friend bring romance into his carefully independent life.",
    "sourceUrl": "https://www.airtelxstream.in/tv-shows/mr-nagabhushanam/ETVWIN_TVSHOW_651fc9f970c593410d001bf1",
    "aliases": [
      "Mr. Nagabhushanam"
    ],
    "allowUncredited": true,
    "identityUrl": "https://www.imdb.com/title/tt29494549/"
  },
  "series/tt18336500": {
    "name": "Telugu Indian Idol",
    "year": "2022",
    "cast": [
      "Sreerama Chandra",
      "Sreerama Chandra Mynampati",
      "Nithya Menen",
      "Thaman",
      "Karthik"
    ],
    "synopsis": "Aspiring Telugu vocalists perform before a judging panel and compete through successive rounds for the title of Telugu Indian Idol.",
    "sourceUrl": "https://www.aha.video/webepisode/telugu-indian-idol-s1-ep24",
    "allowUncredited": true,
    "identityUrl": "https://www.imdb.com/title/tt18336500/"
  },
  "series/tt15151786": {
    "name": "Tharagathi Gadhi Daati",
    "year": "2021",
    "cast": [
      "Harshith Reddy",
      "Payal Radhakrishna",
      "Nikhil Devadula"
    ],
    "synopsis": "In a small-town tuition class, student Krishna meets Jasmine and navigates the uncertainty of first love alongside friendships, exams and family expectations.",
    "sourceUrl": "https://www.aha.video/webepisode/tharagathi-gadhi-daati-oh-cheliya-naa-priya-sakhiya-s1-e1",
    "allowUncredited": true,
    "identityUrl": "https://www.imdb.com/title/tt15151786/"
  },
  "series/tt12363422": {
    "name": "Bangaru Kodalu",
    "year": "2020",
    "cast": [
      "Amar Sasanka",
      "Mounika Devi",
      "Priyanka"
    ],
    "synopsis": "Neelu persuades Divya to substitute for her as Vikas's prospective bride. Divya's kindness wins over his family, complicating their relationships and marriage plans.",
    "sourceUrl": "https://www.airtelxstream.in/tv-shows/bangaru-kodalu/SUNNXT_TVSHOW_98912",
    "aliases": [
      "Bangara Kodalu"
    ],
    "identityUrl": "https://www.imdb.com/title/tt12363422/"
  },
  "series/tt12368910": {
    "name": "Kathalo Rajakumari",
    "year": "2018",
    "cast": [
      "Ashika Gopal Padukone",
      "Madhusudhan",
      "Sushma Reddy"
    ],
    "synopsis": "A maid named Avani unexpectedly marries Akshay, who has returned from Singapore, and struggles for acceptance within his affluent household.",
    "sourceUrl": "https://www.tataplaybinge.com/watch/shows/kathalo-rajakumari/4212",
    "allowUncredited": true,
    "identityUrl": "https://www.imdb.com/title/tt12368910/"
  }
};
const comparable=value=>String(value||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const yearOf=value=>String(value||'').match(/^\d{4}/)?.[0];
function reviewedMatches(item,identity,known){
  if(!known||!matching(item,identity)||yearOf(item.releaseInfo)!==known.year||String(identity.year)!==known.year)return false;
  const names=[known.name,...(known.aliases||[])].map(comparable);
  if(!names.includes(comparable(item.name))||!names.includes(comparable(identity.name)))return false;
  if(known.boundProviderUrl&&!item.links?.some(link=>link.url===known.boundProviderUrl))return false;
  if(known.director&&!identity.directors?.some(d=>comparable(d)===comparable(known.director)))return false;
  const actual=Array.isArray(identity.cast)?identity.cast.map(comparable).filter(Boolean):[];
  const expected=known.cast.map(comparable);
  if(known.allowUncredited){
    // Deliberately no broad title-only match: the exact IMDb record was reviewed.
    return known.identityUrl==='https://www.imdb.com/title/'+item.id+'/'&&(!actual.length||expected.some(actor=>actual.includes(actor)));
  }
  return expected.length>0&&expected.every(actor=>actual.includes(actor));
}

export function displaySynopsis(item,entry={},identity={}){
  if(matching(item,entry)&&cleanPlot(entry.synopsis))return {description:cleanPlot(entry.synopsis),source:'cinemeta',sourceUrl:'https://v3-cinemeta.strem.io/meta/'+key(item)+'.json'};
  const known=reviewed[key(item)];
  if(reviewedMatches(item,identity,known)){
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
      const ttl=valid?.state==='ok'?30*DAY:valid?.state==='missing'?DAY:6*HOUR;
      const synopsisDue=!options.ratingsOnly&&(!valid||!(now-Date.parse(valid.lastAttemptAt||valid.checkedAt)<ttl));
      const ratingTtl=valid?.ratingState==='ok'?7*DAY:valid?.ratingState==='missing'?DAY:6*HOUR;
      const ratingDue=!valid||!(now-Date.parse(valid.ratingAttemptedAt)<ratingTtl);
      if(synopsisDue||ratingDue)candidates.push({item,synopsisDue,ratingDue});
    }
  }
  // Co-fetch ratings from the same exact-ID/type title metadata request. A rating-
  // only migration/refetch never changes synopsis state or its refresh timestamp.
  // Existing synopsis backfill remains first (unseen titles before seen titles).
  const max=options.limit??200;
  const priority=c=>options.ratingsOnly
    ? Number(Boolean(entries[key(c.item)]?.ratingAttemptedAt))
    : c.synopsisDue?Number(Boolean(entries[key(c.item)]?.lastAttemptAt||entries[key(c.item)]?.checkedAt)):2+Number(Boolean(entries[key(c.item)]?.ratingAttemptedAt));
  const batch=candidates.sort((a,b)=>priority(a)-priority(b)).slice(0,max);
  const deadline=options.deadlineMs??180000;
  let attempted=0;
  const start=Date.now();
  await parallelMap(batch,options.concurrency||8,async ({item,synopsisDue})=>{
    if(Date.now()-start>=deadline)return;
    const k=key(item),old=entries[k],url=source(item);
    const base={schemaVersion:1,id:item.id,type:item.type,sourceUrl:url};
    attempted++;
    let next={...(old||base)};
    const oldScore=verifiedRating(item,old);
    const updateRating=(entry,score,state)=>{
      delete entry.imdbRating;delete entry.ratingCheckedAt;
      if(score){entry.imdbRating=score;entry.ratingCheckedAt=checkedAt;}
      else if(oldScore){entry.imdbRating=oldScore;entry.ratingCheckedAt=old.ratingCheckedAt||old.checkedAt;}
      entry.ratingAttemptedAt=checkedAt;entry.ratingState=score?'ok':oldScore?'cached':state;
    };
    try{
      const response=await fetcher(url,{headers:{Accept:'application/json','User-Agent':'TeluguOriginalCatalog (title synopsis metadata; no playback)'},signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error('Synopsis metadata HTTP '+response.status);
      const {meta}=await response.json();
      if(!matching(item,meta))throw Error('Synopsis metadata identity mismatch');
      if(synopsisDue){
        const synopsis=cleanPlot(meta.description);
        if(!synopsis&&cleanPlot(old?.synopsis)){
          next={...next,state:'cached',lastAttemptAt:checkedAt,error:'Synopsis temporarily absent'};
        }else{
          next={...base,checkedAt,lastAttemptAt:checkedAt,state:synopsis?'ok':'missing',...(synopsis?{synopsis}:{})};
        }
      }
      updateRating(next,cleanRating(meta.imdbRating),'missing');
    }catch(error){
      warnings.push(k+': '+String(error.message||error).slice(0,160));
      if(synopsisDue)next={...next,state:cleanPlot(old?.synopsis)?'cached':'unavailable',lastAttemptAt:checkedAt,error:String(error.message||error).slice(0,160)};
      updateRating(next,undefined,'unavailable');
    }
    entries[k]=next;
  });
  return {schemaVersion:1,checkedAt,entries,warnings,attempted,pending:Math.max(0,candidates.length-attempted)};
}
