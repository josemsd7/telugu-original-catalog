import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {episodeVideos,refreshSeriesDetails,titleMetadata} from './src/meta.mjs';
import {manifest,MOVIE_ID} from './src/core.mjs';
import {exportStatic} from './export.mjs';
import {exportSeries} from './export-series.mjs';
import {exportMetadata} from './export-meta.mjs';
import {displaySynopsis,refreshSynopses,ratingField,cleanRating} from './src/synopsis.mjs';

test('metadata is declared, keeps current verified titles and IMDb movie playback identity',()=>{
  const id='tt28629017',resource=manifest().resources.find(x=>x.name==='meta');
  assert.deepEqual(resource,{name:'meta',types:['movie','series'],idPrefixes:['tt']});
  assert.ok('tt99999999'.startsWith(resource.idPrefixes[0]),'Future catalog entries must work with a cached manifest');
  const item={id,type:'movie',name:'Mana Shankara Vara Prasad Garu',releaseInfo:'2026',genres:['Telugu'],ottReleaseDate:'2026-02-11'};
  const {meta}=titleMetadata(item,{id,type:'movie',name:'Mega 157',cast:['Chiranjeevi'],year:'2026',released:'2026-01-12'});
  assert.equal(meta.name,item.name);assert.equal(meta.id,id);assert.equal(meta.released,'2026-01-12T00:00:00.000Z');assert.deepEqual(meta.cast,['Chiranjeevi']);
  assert.equal(meta.videos,undefined);assert.equal(meta.streams,undefined);
  assert.deepEqual(titleMetadata(item,{id:'tt9999999',type:'movie',cast:['Wrong actor']}).meta.cast,[]);
  assert.equal(titleMetadata({...item,released:undefined},{}).meta.released,undefined,'OTT dates must not replace original premiere dates');
});

test('episodes normalize both Cinemeta schemas without copying streams or other show IDs',()=>{
  const id='tt49873734';
  const videos=episodeVideos(id,[
    {id:id+':1:2',name:'Second episode',season:1,number:2,firstAired:'2026-10-30T00:00:00Z',streams:[{url:'https://example.org/video'}],overview:'Unused synopsis'},
    {id:id+':1:1',title:'First episode',season:1,episode:1,released:'2026-10-29T18:30:00Z'},
    {id:id+':1:1',title:'Duplicate',season:1,episode:1},
    {id:'tt9999999:1:3',title:'Wrong show',season:1,episode:3},
    {id:id+':2:1',name:'Future episode',season:2,number:1,firstAired:'2027-01-01'},
    {id:id+':0:1',name:'Special',season:0,number:1},
    {season:-1,episode:1},{season:1,episode:'3'}
  ]);
  assert.deepEqual(videos.map(x=>x.id),[id+':0:1',id+':1:1',id+':1:2',id+':2:1']);
  assert.equal(videos[2].released,'2026-10-30T00:00:00.000Z');assert.equal(videos[2].title,'Second episode');
  assert.equal(videos[2].streams,undefined);assert.equal(videos[2].overview,undefined);
});

test('episode refresh retains good cached lists through failures, wrong identities and empty responses',async()=>{
  const now=Date.parse('2026-10-31T12:00:00Z'),checkedAt=new Date(now-7*3600000).toISOString();
  const shows=['tt1111111','tt2222222','tt3333333'].map(id=>({id,type:'series',name:id}));
  const previous={entries:Object.fromEntries(shows.map(x=>[x.id,{schemaVersion:1,id:x.id,type:'series',checkedAt,videos:[{id:x.id+':1:1',title:'Episode 1',season:1,episode:1}]}]))};
  const result=await refreshSeriesDetails(previous,shows,{now,fetcher:async url=>{
    if(url.includes(shows[0].id))throw Error('Connection failed');
    if(url.includes(shows[1].id))return Response.json({meta:{id:'tt9999999',type:'series',videos:[]}});
    return Response.json({meta:{id:shows[2].id,type:'series',videos:[]}});
  }});
  assert.equal(result.warnings.length,3);
  for(const show of shows){assert.equal(result.entries[show.id].state,'cached');assert.deepEqual(result.entries[show.id].videos,previous.entries[show.id].videos);}
  assert.equal(previous.entries[shows[0].id].state,undefined,'Do not mutate previous snapshots');
});

test('fresh episode details are reused and new lists preserve actual episode numbers',async()=>{
  const id='tt49873734',shows=[{id,type:'series',name:'Rudravanam PS'}],now=Date.parse('2026-10-31T12:00:00Z');let calls=0;
  const result=await refreshSeriesDetails({},shows,{now,fetcher:async()=>{calls++;return Response.json({meta:{id,type:'series',videos:[{id:id+':1:1',name:'Episode #1.1',season:1,number:1,firstAired:'2026-10-30'}]}});}});
  assert.equal(result.entries[id].state,'ok');assert.equal(result.entries[id].videos[0].episode,1);
  await refreshSeriesDetails(result,shows,{now:now+3600000,fetcher:()=>{throw Error('Unnecessary request');}});assert.equal(calls,1);
  const empty=await refreshSeriesDetails({},shows,{now,fetcher:async()=>Response.json({meta:{id,type:'series',videos:[]}})});
  assert.equal(empty.entries[id].state,'missing_episodes');assert.deepEqual(empty.entries[id].videos,[]);
});

test('static meta exists for every catalog page and uses the same hosted posters and stable manifest',async()=>{
  const dir=await mkdtemp(tmpdir()+'/telugu-meta-test-'),destination=pathToFileURL(dir+'/'),checkedAt='2026-10-31T12:00:00Z';
  const movies={checkedAt,movies:Array.from({length:101},(_,i)=>({id:'tt'+String(1000000+i),type:'movie',name:'Movie '+i,ottReleaseDate:'2026-10-30',poster:'https://example.org/original.jpg'}))};
  const show={id:'tt2000000',type:'series',name:'Show'},series={checkedAt,series:[show]};
  const details={checkedAt,entries:{[show.id]:{id:show.id,type:'series',state:'ok',videos:[{id:show.id+':1:1',season:1,episode:1,title:'Pilot',released:checkedAt}]}}};
  try{
    await exportStatic(movies,destination);await exportSeries(series,destination);
    const path=new URL(`catalog/movie/${MOVIE_ID}/skip=100.json`,destination),page=JSON.parse(await readFile(path));
    page.metas[0].poster='https://example.org/hosted-page-two.jpg';await writeFile(path,JSON.stringify(page));
    const summary=await exportMetadata(movies,series,details,destination);
    assert.equal(summary.movies,101);assert.equal(summary.series,1);assert.equal(summary.episodeCount,1);assert.equal(summary.unresolvedSynopsisIds.length,102);assert.ok(summary.unresolvedSynopsisIds.some(x=>x.id===show.id&&x.type==='series'));
    const exported=JSON.parse(await readFile(new URL('manifest.json',destination)));
    const resource=exported.resources.find(x=>x.name==='meta');assert.deepEqual(resource.idPrefixes,['tt']);
    for(const item of [...movies.movies,...series.series]){
      assert.ok(resource.idPrefixes.some(prefix=>item.id.startsWith(prefix)));
      const {meta}=JSON.parse(await readFile(new URL(`meta/${item.type}/${item.id}.json`,destination)));
      assert.equal(meta.id,item.id);assert.equal(meta.type,item.type);assert.equal(meta.name,item.name);
    }
    const last=JSON.parse(await readFile(new URL(`meta/movie/${page.metas[0].id}.json`,destination)));
    assert.equal(last.meta.poster,page.metas[0].poster);
    const episode=JSON.parse(await readFile(new URL('meta/series/'+show.id+'.json',destination)));
    assert.equal(episode.meta.videos[0].id,show.id+':1:1');
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('synopsis requires exact IMDb ID/type, keeps valid caches on failure and never uses audit notes',async()=>{
  const now=Date.parse('2026-12-29T10:00:00Z'),movie={id:'tt1234567',type:'movie',name:'Movie',description:'Internal source evidence',ottReleaseDate:'2026-12-28',platforms:['Example']},series={id:'tt1234568',type:'series',name:'Series'};
  const result=await refreshSynopses({},[movie],[series],{now,fetcher:async url=>url.includes(movie.id)?Response.json({meta:{id:movie.id,type:'movie',description:'A detective investigates an unexpected disappearance.',streams:[{url:'https://example.org'}]}}):Response.json({meta:{id:series.id,type:'movie',description:'Wrong type description'}})});
  assert.equal(result.entries['movie/'+movie.id].synopsis,'A detective investigates an unexpected disappearance.');
  assert.equal(result.entries['movie/'+movie.id].streams,undefined);
  assert.equal(result.entries['series/'+series.id].synopsis,undefined);
  assert.equal(displaySynopsis(movie,result.entries['movie/'+movie.id]).source,'cinemeta');
  assert.equal(displaySynopsis(movie,{...result.entries['movie/'+movie.id],type:'series'}).description,'Telugu OTT release reported for 2026-12-28 on Example.');
  assert.equal(displaySynopsis(movie,{id:movie.id,type:'movie',synopsis:'No plot available'}).source,'reported_facts');
  const stale=await refreshSynopses(result,[movie],[series],{now:now+31*86400000,fetcher:async url=>url.includes(movie.id)?Response.json({meta:{id:movie.id,type:'movie'}}):Response.json({meta:{id:'tt9999999',type:'series',description:'Wrong title'}})});
  assert.equal(stale.entries['movie/'+movie.id].state,'cached');assert.equal(stale.entries['movie/'+movie.id].synopsis,result.entries['movie/'+movie.id].synopsis);
  assert.equal(stale.entries['series/'+series.id].state,'unavailable');
  const failed=await refreshSynopses(stale,[movie],[series],{now:now+32*86400000,fetcher:async()=>{throw Error('network outage');}});
  assert.equal(failed.entries['movie/'+movie.id].synopsis,result.entries['movie/'+movie.id].synopsis);
});

test('reviewed Vrushakarma synopsis requires exact title, year and corroborating cast',()=>{
  const item={id:'tt28666886',type:'movie',name:'Vrushakarma',releaseInfo:'2026',ottReleaseDate:'2026-12-25',platforms:['ZEE5'],description:'Audit notes'};
  const matched={id:item.id,type:'movie',name:item.name,year:'2026',cast:['Naga Chaitanya Akkineni','Meenakshi Chaudhary','Sparsh Shrivastava']};
  assert.equal(displaySynopsis(item,{},matched).source,'reviewed');
  for(const incorrect of [{...matched,year:'1990'},{...matched,cast:['Wrong actor']},{...matched,id:'tt1000000'},{...matched,type:'series'}])assert.equal(displaySynopsis(item,{},incorrect).source,'reported_facts');
  assert.equal(displaySynopsis(item,{id:item.id,type:'movie',synopsis:'A valid Cinemeta plot when supplied.'},matched).source,'cinemeta');
});

test('bounded synopsis backfill prioritizes both fresh catalogs and does not starve unseen entries',async()=>{
  const now=Date.parse('2026-12-29T10:00:00Z'), movies=[1,2,3].map(i=>({id:'tt100000'+i,type:'movie'})),shows=[{id:'tt2000001',type:'series'}];
  let attempts=[];
  const fetcher=async url=>{attempts.push(url);throw Error('unavailable');};
  const first=await refreshSynopses({},movies,shows,{now,limit:2,fetcher,concurrency:1});
  assert.deepEqual(attempts.map(x=>x.split('/meta/')[1]),['movie/tt1000001.json','series/tt2000001.json']);
  assert.equal(first.pending,2);
  attempts=[];
  await refreshSynopses(first,movies,shows,{now:now+7*3600000,limit:2,fetcher,concurrency:1});
  assert.deepEqual(attempts.map(x=>x.split('/meta/')[1]),['movie/tt1000002.json','movie/tt1000003.json']);
});

test('catalog and detail exports share exact synopsis and leave audit notes and episode IDs alone',async()=>{
  const dir=await mkdtemp(tmpdir()+'/telugu-synopsis-test-'),destination=pathToFileURL(dir+'/'),checkedAt='2026-12-29T10:00:00Z';
  const movie={id:'tt1111111',type:'movie',name:'Movie',ottReleaseDate:'2026-12-28',releaseInfo:'2026',description:'Full movie audit notes',platforms:['Example']};
  const show={id:'tt2222222',type:'series',name:'Show',firstSeasonReleaseDate:'2026-12-27',releaseInfo:'2026',description:'Full series audit notes'};
  const movies={checkedAt,movies:[movie]},series={checkedAt,series:[show]};
  const synopses={entries:{['movie/'+movie.id]:{id:movie.id,type:'movie',synopsis:'An unusual mission confronts a young detective.'},['series/'+show.id]:{id:show.id,type:'series',synopsis:'Two friends investigate their mysterious neighborhood.'}}};
  const details={entries:{[show.id]:{id:show.id,type:'series',videos:[{id:show.id+':1:1',season:1,episode:1,title:'Pilot'}]}}};
  try{
    await exportStatic(movies,destination,synopses);await exportSeries(series,destination,synopses);
    const summary=await exportMetadata(movies,series,details,destination,synopses);assert.equal(summary.synopsisCoverage.cinemeta,2);
    for(const [item,route,coverage] of [[movie,'catalog/movie/telugu-original-movies','coverage.json'],[show,'catalog/series/telugu-original-series','series/coverage.json']]){
      const root=JSON.parse(await readFile(new URL(route+'.json',destination))).metas[0],page=JSON.parse(await readFile(new URL(route+'/skip=0.json',destination))).metas[0];
      const meta=JSON.parse(await readFile(new URL('meta/'+item.type+'/'+item.id+'.json',destination))).meta;
      assert.equal(meta.description,root.description);assert.equal(page.description,root.description);assert.equal(meta.id,item.id);assert.equal(meta.releaseInfo,item.releaseInfo);
      const audit=JSON.parse(await readFile(new URL(coverage,destination))).accepted[0];assert.equal(audit.description,item.description);
      if(item.type==='series')assert.equal(meta.videos[0].id,show.id+':1:1');
    }
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('native IMDb ratings accept only exact Cinemeta title/type and valid IMDb score',()=>{
  const item={id:'tt1111111',type:'movie'},verified={id:item.id,type:'movie',sourceUrl:'https://v3-cinemeta.strem.io/meta/movie/'+item.id+'.json',imdbRating:'7.2'};
  assert.deepEqual(ratingField(item,verified),{imdbRating:'7.2'});
  assert.equal(cleanRating(7), '7.0');
  for(const bad of [null,undefined,'','N/A','0','0.9',10.1,Infinity,'NaN','7/10','7.20','10.1',' 8.3/10 '])assert.equal(cleanRating(bad),undefined);
  for(const bad of [{...verified,id:'tt9999999'},{...verified,type:'series'},{...verified,sourceUrl:'https://example.org'},{...verified,imdbRating:'N/A'}])assert.deepEqual(ratingField(item,bad),{});
  assert.deepEqual(ratingField(item,{...verified,checkedAt:'2026-12-01',imdbRating:'7.0'},{...verified,checkedAt:'2026-12-29',imdbRating:'7.3'}),{imdbRating:'7.3'});
});

test('IMDb rating survives absent synopsis, updates independently and retains prior genuine score during failure',async()=>{
  const item={id:'tt1111111',type:'movie'},now=Date.parse('2026-12-29T10:00:00Z'),key='movie/'+item.id;
  const initial=await refreshSynopses({},[item],[],{now,fetcher:async()=>Response.json({meta:{...item,imdbRating:'8.4'}})});
  assert.equal(initial.entries[key].state,'missing');assert.equal(initial.entries[key].synopsis,undefined);
  assert.equal(initial.entries[key].imdbRating,'8.4');
  const first={...initial,entries:{[key]:{...initial.entries[key],state:'ok',synopsis:'A verified plot should remain untouched.'}}};
  const next=await refreshSynopses(first,[item],[],{now:now+8*86400000,fetcher:async()=>Response.json({meta:{...item,imdbRating:'8.6',description:'Do not overwrite synopsis in the rating-only cycle.'}})});
  assert.equal(next.entries[key].imdbRating,'8.6');
  for(const field of ['synopsis','state','checkedAt','lastAttemptAt'])assert.equal(next.entries[key][field],first.entries[key][field]);
  const empty=await refreshSynopses(next,[item],[],{now:now+16*86400000,fetcher:async()=>Response.json({meta:{...item,imdbRating:'N/A'}})});
  assert.equal(empty.entries[key].imdbRating,'8.6');assert.equal(empty.entries[key].ratingCheckedAt,next.entries[key].ratingCheckedAt);
  const wrong=await refreshSynopses(empty,[item],[],{now:now+17*86400000,fetcher:async()=>Response.json({meta:{id:'tt9999999',type:'movie',imdbRating:'9.9'}})});
  assert.equal(wrong.entries[key].imdbRating,'8.6');
  const failed=await refreshSynopses(wrong,[item],[],{now:now+18*86400000,fetcher:async()=>{throw Error('network outage');}});
  assert.equal(failed.entries[key].imdbRating,'8.6');
  const unverified=await refreshSynopses({},[item],[],{now,fetcher:async()=>Response.json({meta:{id:item.id,type:'series',imdbRating:'9.9'}})});
  assert.equal(unverified.entries[key].imdbRating,undefined);
});

test('series episode metadata retains valid rating when exact fresh response temporarily omits it',async()=>{
  const id='tt1111111',show={id,type:'series'},now=Date.parse('2026-12-29T10:00:00Z'),videos=[{id:id+':1:1',season:1,episode:1,title:'Pilot'}];
  const first=await refreshSeriesDetails({},[show],{now,fetcher:async()=>Response.json({meta:{...show,videos,imdbRating:'6.7'}})});
  const next=await refreshSeriesDetails(first,[show],{now:now+7*3600000,fetcher:async()=>Response.json({meta:{...show,videos}})});
  assert.equal(next.entries[id].imdbRating,'6.7');assert.equal(next.entries[id].ratingCheckedAt,first.entries[id].ratingCheckedAt);
  assert.deepEqual(next.entries[id].videos,first.entries[id].videos);
});

test('movie and series previews and title details share native rating while unrated titles omit it',async()=>{
  const dir=await mkdtemp(tmpdir()+'/telugu-rating-test-'),destination=pathToFileURL(dir+'/'),checkedAt='2026-12-29T10:00:00Z';
  const movie={id:'tt1111111',type:'movie',name:'Movie',ottReleaseDate:'2026-12-28',description:'Audit text'};
  const unrated={id:'tt1111112',type:'movie',name:'Unrated',ottReleaseDate:'2026-12-27'};
  const show={id:'tt2222222',type:'series',name:'Show'};
  const movies={checkedAt,movies:[movie,unrated]},series={checkedAt,series:[show]};
  const sourceUrl=x=>'https://v3-cinemeta.strem.io/meta/'+x.type+'/'+x.id+'.json';
  const synopses={entries:{['movie/'+movie.id]:{...movie,sourceUrl:sourceUrl(movie),imdbRating:'7.8',synopsis:'The movie plot remains unchanged.'},['movie/'+unrated.id]:{...unrated,sourceUrl:sourceUrl(unrated),imdbRating:'N/A'}}};
  const details={entries:{[show.id]:{...show,sourceUrl:sourceUrl(show),imdbRating:'8.3',videos:[{id:show.id+':1:1',season:1,episode:1,title:'Pilot'}]}}};
  try{
    await exportStatic(movies,destination,synopses);await exportSeries(series,destination,synopses,details);
    await exportMetadata(movies,series,details,destination,synopses);
    for(const [item,route,expected] of [[movie,'catalog/movie/telugu-original-movies','7.8'],[unrated,'catalog/movie/telugu-original-movies',undefined],[show,'catalog/series/telugu-original-series','8.3']]){
      const root=JSON.parse(await readFile(new URL(route+'.json',destination))).metas.find(x=>x.id===item.id);
      const page=JSON.parse(await readFile(new URL(route+'/skip=0.json',destination))).metas.find(x=>x.id===item.id);
      const meta=JSON.parse(await readFile(new URL('meta/'+item.type+'/'+item.id+'.json',destination))).meta;
      assert.equal(meta.imdbRating,expected);assert.equal(root.imdbRating,expected);assert.equal(page.imdbRating,expected);
      assert.equal(meta.description,root.description);
      if(expected===undefined)assert.ok(!Object.hasOwn(meta,'imdbRating')&&!Object.hasOwn(root,'imdbRating'));
      if(item.type==='series')assert.equal(meta.videos[0].id,show.id+':1:1');
    }
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('reviewed synopsis fallback handles approved movie aliases and exact-ID series with missing cached credits',()=>{
  const film={id:'tt11773426',type:'movie',name:'Kingdom',releaseInfo:'2025',links:[{url:'https://www.netflix.com/in/title/81678097'}]};
  const identity={id:film.id,type:film.type,name:'Vd12',year:'2025',cast:['Vijay Deverakonda'],directors:['Gowtam Tinnanuri']};
  assert.equal(displaySynopsis(film,{},identity).source,'reviewed');
  assert.equal(displaySynopsis({...film,links:[]},{},identity).source,'reported_facts');
  assert.equal(displaySynopsis(film,{}, {...identity,directors:['Wrong director']}).source,'reported_facts');
  assert.equal(displaySynopsis(film,{id:film.id,type:film.type,synopsis:'Telugu OTT release reported for 2025-08-27.'},identity).source,'reviewed');
  const show={id:'tt15151786',type:'series',name:'Tharagathi Gadhi Daati',releaseInfo:'2021–'};
  const showIdentity={id:show.id,type:show.type,name:show.name,year:'2021',cast:[]};
  assert.equal(displaySynopsis(show,{},showIdentity).source,'reviewed');
  for(const incorrect of [{...showIdentity,id:'tt9999999'},{...showIdentity,type:'movie'},{...showIdentity,year:'2022'},{...showIdentity,name:'Other show'},{...showIdentity,cast:['Unrelated actor']}])assert.equal(displaySynopsis(show,{},incorrect).source,'reported_facts');
  assert.equal(displaySynopsis(show,{id:show.id,type:show.type,synopsis:'A valid updated plot description from Cinemeta.'},showIdentity).source,'cinemeta');
});

test('a previously missing Cinemeta plot is retried after one day even when IMDb rating is fresh',async()=>{
  const now=Date.parse('2026-12-30T10:00:00Z'),before=new Date(now-25*3600000).toISOString(),current=new Date(now).toISOString();
  const item={id:'tt1234567',type:'movie',name:'Test film'};
  const previous={entries:{['movie/'+item.id]:{id:item.id,type:item.type,schemaVersion:1,state:'missing',checkedAt:before,lastAttemptAt:before,ratingState:'ok',ratingAttemptedAt:current}}};
  let calls=0;
  const later=await refreshSynopses(previous,[item],[],{now,fetcher:async()=>{calls++;return Response.json({meta:{id:item.id,type:item.type,description:'A genuine plot now provided for this movie.'}});}});
  assert.equal(calls,1);assert.equal(later.entries['movie/'+item.id].synopsis,'A genuine plot now provided for this movie.');
});
