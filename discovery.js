/* Private RNB snapshot and artist-based discovery. No credentials in the snapshot. */
(()=>{
"use strict";
const gate=window.RnbYouTubeGate,yt=window.RnbYT,key="rnb-private-discovery-v1",format="rnb-playlist-v1";
const button=$("discoverRun"),say=t=>$("discoverStatus").textContent=t,syncText=t=>$("discoverSync").textContent=t;
const norm=s=>String(s||"").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g,"");
const video=id=>typeof id==="string"&&/^[\w-]{11}$/.test(id);
const url=id=>"https://www.youtube.com/watch?v="+id;
const artist=s=>s.metadata?.primaryArtist||s.artist.split(/\s+(?:feat|ft)\.?\s+/i)[0];
// Keys group uploads, never replace the IDs used for ratings.
const akey=a=>norm(a.replace(/\s*\((?:of|from) [^)]+\)/ig,"").split(/\s+(?:feat|ft)\.?\s+/i)[0]);
function cleanTitle(value){
 let t=String(value||"").trim(),before;
 do{
  before=t;
  t=t.replace(/\s*[\[(]([^\]()]{1,120})[\])][\s.!…ッ]*$/i,(full,part)=>{
   if(/\b(?:remix|live|acoustic|cover|instrumental|version|mix|part|edit|reprise)\b/i.test(part))return full;
   return /^(?:(?:w\/|with|\+)\s*)?(?:lyrics?\b|download\b|dl link|hd\b|hq\b|cdq\b|official (?:lyric |music )?(?:video|audio)|audio$|feat\.?\s|ft\.?\s|prod(?:uced)?\.?\s+by|(?:r\s*(?:&|n)\s*b\s+20\d\d|(?:new|hot+)\s+(?:(?:hot+|new)\s+)?(?:r\s*(?:&|n)\s*b|song|music|20\d\d))|musicbeatzclub\s+20\d\d|new$|20\d\d$|demo$|unreleased$)/i.test(part.trim())?"":full;
  }).trim();
  t=t.replace(/\s+(?:(?:-|\+|–|—)\s*)?(?:\*?new\*?\s+(?:hot+\s+)?(?:r\s*(?:&|n)\s*b(?:\s+(?:song|music))?|song|music|20\d{2})|hot+\s+(?:r\s*(?:&|n)\s*b|song)|lyrics?(?:\s*(?:&|\+)\s*download(?: link)?)?|official (?:music |lyric )?(?:video|audio)|hq|hd|cdq)(?:\s+20\d{2})?[\s!*\.]*$/i,"").trim();
  t=t.replace(/\s+(?:feat|ft)\.?\s+.*$/i,"").trim();
 }while(t&&t!==before);
 return t||value;
}
const pair=(a,t)=>akey(a)+"/"+norm(cleanTitle(t));
const identity=s=>pair(artist(s),s.title);
const seconds=t=>t.record?.durationSeconds||t.metadata?.youtubeAvailability?.durationSeconds;
const closeTime=(a,b)=>a&&b&&Math.abs(a-b)<=Math.max(8,Math.min(a,b)*.05);
function near(a,b){
 if(/\d/.test(a+b)||a[0]!==b[0]||a.at(-1)!==b.at(-1))return false;
 if(a===b||a.length<9||b.length<9||Math.abs(a.length-b.length)>1)return false;
 if(a.length>b.length)return near(b,a);
 let i=0;while(i<a.length&&a[i]===b[i])i++;
 return a.slice(i+(a.length===b.length?1:0))===b.slice(i+1);
}
function sameSong(a,b){
 const left=identity(a),right=identity(b);
 if(left===right)return true;
 const [x,t]=left.split("/"),[y,u]=right.split("/");
 return x===y&&near(t,u)&&closeTime(seconds(a),seconds(b));
}
const protectedSong=s=>!!rating(s)||!!s.batchRank||!!s.protectedId||!!(typeof marks!=="undefined"&&marks[s.id])||status(s)==="Not applicable";
const backups=t=>Array.isArray(t.alternates)?t.alternates.filter(a=>video(a?.record?.videoId)):[];
function attachBackup(main,other){
 const byVideo=new Map();
 for(const entry of [...backups(main),other,...backups(other)]){
  if(entry.record.videoId===main.record.videoId)continue;
  const {alternates,...copy}=entry;
  const prev=byVideo.get(copy.record.videoId);
  if(!prev||Date.parse(copy.record.checkedAt)>Date.parse(prev.record.checkedAt))byVideo.set(copy.record.videoId,copy);
 }
 if(byVideo.size)main.alternates=[...byVideo.values()];
}
function consolidate(rows){
 const result=[],byId=new Map();
 for(const row of rows.flatMap(t=>[t,...backups(t).filter(a=>a.id!==t.id&&protectedSong(a))])){
  const old=byId.get(row.id);
  if(!old){byId.set(row.id,{...row});continue;}
  const latest=(Date.parse(row.record.checkedAt)||0)>(Date.parse(old.record.checkedAt)||0)?row:old;
  const merged={...old,...latest};
  attachBackup(merged,latest===row?old:row);
  byId.set(row.id,merged);
 }
 for(const t of byId.values()){
  const i=result.findIndex(x=>x.record.videoId===t.record.videoId||sameSong(x,t));
  if(i<0){result.push(t);continue;}
  const old=result[i];
  if(protectedSong(old)&&protectedSong(t)){result.push(t);continue;}
  const quality=x=>(gate.validRecord(x.record)?1000:0)+(x.record.matchScore||0)+(x.record.reason==="exact-title-artist-channel"?2:0);
  const prefer=!protectedSong(old)&&(protectedSong(t)||quality(t)>quality(old));
  const main=prefer?t:old,other=prefer?old:t;
  attachBackup(main,other);result[i]=main;
 }
 return result;
}
const split=t=>{
 const m=String(t).match(/^(.{2,65}?)\s+[-–—]\s+(.{2,150})$/);
 if(!m)return null;
 const a=m[1].trim().replace(/\s+(?:feat|ft)\.?\s+.*$/i,"");
 const title=m[2].replace(/(?:\s*[\[(](?:official (?:music )?(?:video|audio)|lyrics?|audio|hq|hd|demo|cdq|unreleased|200[789]|201[012]|prod\.? by [^)\]]+)[\])])+\s*$/i,"").trim();
 return title&&a?{artist:a,title}:null;
};
function playlistSong(i){
 const topic=i.channel.match(/^(.+) - Topic$/i);
 let x=split(i.title);
 if(!x){
  const m=i.title.match(/^(.{2,65}?)\s*(?:[~–—-]|\s{2,})\s*(.+)$/);
  if(m)x={artist:m[1],title:m[2]};
 }
 if(!x)return topic?{artist:topic[1],title:i.title}:null;
 const reversed={artist:cleanTitle(x.title),title:x.artist};
 if(!names.has(akey(x.artist))&&names.has(akey(reversed.artist)))return reversed;
 return x;
}
const idFor=id=>"rnb-99"+Array.from(id,c=>String(c.charCodeAt(0)).padStart(3,"0")).join("");
let names=new Set(),base=[],data=null,busy=false,again=false;
let ids=new Set(),pairs=new Set(),links=new Set(),counts=new Map(),channels=new Map();
function valid(d){
 return d?.format===format&&typeof d.list==="string"&&Number.isFinite(Date.parse(d.checkedAt))&&Array.isArray(d.items)&&Array.isArray(d.tracks)&&
 d.items.every(i=>typeof i?.title==="string"&&typeof i.channel==="string")&&
 d.tracks.every(t=>video(t?.record?.videoId)&&typeof t.artist==="string"&&typeof t.title==="string"&&/^rnb-\d{5,}$/.test(t.id)&&typeof t.date==="string");
}
try{const d=JSON.parse(localStorage.getItem(key));if(valid(d))data=d;}catch{}
function known(s){return ids.has(s.youtubeVideoId)||links.has(s.id)||pairs.has(identity(s));}
// Older rows only have a video check time. Freeze the first available group
// before revalidation so later availability checks never reorder the library.
function stampLegacy(rows){
 const pilot=rows.find(t=>t.batchRank&&Date.parse(t.record.checkedAt))?.record.checkedAt;
 for(const t of rows){
  if(t.importedAt||t.legacyGroup)continue;
  const time=Date.parse(t.batchRank?pilot:t.record.checkedAt);
  if(Number.isFinite(time))t.legacyGroup=Math.floor(time/1000)*1000;
 }
}
function rebuild(){
 if(!base.length)return;
 if(data){stampLegacy(data.tracks);data.tracks=consolidate(data.tracks);}
 const all=new Map(base.map(s=>[s.id,s]));
 for(const t of data?.tracks||[]){
  const id=t.record.videoId,old=all.get(t.id);
  if(old&&identity(old)!==pair(t.artist,t.title))continue;
  if(!old&&t.id!==idFor(id))continue;
  const s=old||{id:t.id,artist:t.artist,title:t.title,blogDate:t.date,producer:"",note:"YouTube · Upload-Datum",source:url(id),focus:false,youtubeSearch:"https://www.youtube.com/results?search_query="+encodeURIComponent(t.artist+" "+t.title)};
  const alt=backups(t);
  const playable=gate.validRecord(t.record)?t:alt.find(a=>gate.validRecord(a.record))||t;
  all.set(t.id,{...s,importedAt:t.importedAt,importTime:Date.parse(t.importedAt)||t.legacyGroup||0,importRank:t.importRank??t.batchRank??0,title:old?s.title:cleanTitle(s.title),backupVideos:[t,...alt].filter(a=>a!==playable&&gate.validRecord(a.record)&&closeTime(seconds(t),seconds(a))).map(a=>a.record.videoId),batchRank:t.batchRank,privateDiscovery:true,youtubeVideoId:playable.record.videoId,metadata:{...s.metadata,primaryArtist:t.artist.split(/\s+feat\.\s+/i)[0],youtubeAvailability:playable.record}});
 }
 songs=[...all.values()];
 names=new Set(songs.map(s=>akey(artist(s))));
 for(const i of data?.items||[]){const m=i.title.match(/^(.{2,65}?)-\S/);if(m)names.add(akey(m[1]));}

 ids=new Set();pairs=new Set();links=new Set();
 const unique=new Set();
 for(const i of data?.items||[]){
  if(video(i.id))ids.add(i.id);
  if(i.songId)links.add(i.songId);
  const x=playlistSong(i);
  if(x)pairs.add(identity(x));
 }
 counts=new Map();
 const add=(a,k)=>{if(!unique.has(k)){unique.add(k);counts.set(akey(a),(counts.get(akey(a))||0)+1);}};
 const matched=new Set();
 for(const s of songs){
  const v=localGateSong(s);
  if(!known(v)&&!s.backupVideos?.some(id=>ids.has(id)))continue;
  links.add(s.id);matched.add(identity(s));
  if(v.youtubeVideoId)matched.add(v.youtubeVideoId);
  if(!rating(s)&&status(s)!=="Not applicable")add(artist(s),identity(s));
 }
 for(const i of data?.items||[]){
  const x=playlistSong(i);
  if(!i.unavailable&&i.channel&&!matched.has(i.id)&&!all.has(i.songId)&&!matched.has(x&&identity(x))){
   const channel=norm(i.channel);
   if(channel)channels.set(channel,(channels.get(channel)||0)+1);
  }
  if(x&&!i.unavailable&&!matched.has(i.id)&&!matched.has(identity(x))&&!all.has(i.songId))add(x.artist,identity(x));
 }
}
function persist(){
 rebuild();
 try{localStorage.setItem(key,JSON.stringify(data));}catch{say("Lokaler Speicher voll. Git-Sync prüfen.");}
 render();
}
function changed(){
 persist();syncText("Playlist lokal · Git-Sync ausstehend");
 window.rnbSync?.schedule();
}
function score(model,list){
 if(!data)return;
 // Explicit ratings take precedence. At most two equivalent votes from saves.

 for(const s of list){
  const n=counts.get(akey(artist(s)))||0;
  const uploads=channels.get(norm(s.metadata?.youtubeAvailability?.channel))||0;
  if((!n&&uploads<2)||known(s))continue;
  const p=model.scores.get(s.id);
  if(!p)continue;
  const weight=Math.min(2,0.65*Math.log2(1+n)),mass=2+1.35*p.matches;
  const baseline=p.score??(model.baseline-1)*100/9;
  const channelWeight=uploads>=2?Math.min(.6,uploads*.1):0;
  p.score=Math.round((baseline*mass+80*weight+72*channelWeight)/(mass+weight+channelWeight));
  if(channelWeight)p.reasons.push("YouTube-Kanal · "+uploads+" Playlist-Titel");
  if(n)p.reasons.push("RNB-Playlist · "+n+" weitere Titel des Künstlers");
  if(!p.matches)p.confidence="Gering";
 }
}
function seeds(limit=3){
 const map=new Map();
 function row(a){
  const k=akey(a);
  if(!map.has(k))map.set(k,{a,k,sum:0,n:0,high:0,saves:0});
  return map.get(k);
 }
 for(const s of songs){
  const r=rating(s);
  if(!r||status(s)==="Not applicable")continue;
  const p=row(artist(s));p.sum+=r-5.5;p.n++;p.high=Math.max(p.high,r);
 }
 for(const i of data.items){
  if(i.unavailable)continue;
  const x=playlistSong(i);
  if(x&&counts.has(akey(x.artist)))row(x.artist);
 }
 for(const s of songs)if(counts.has(akey(artist(s))))row(artist(s));
 const recent=Array.isArray(data.recent)?data.recent:[];
 return [...map.values()].map(p=>{
  p.saves=counts.get(p.k)||0;
  p.rank=p.sum/(2+p.n)+Math.max(0,p.high-6)*.45+Math.min(1.8,.7*Math.log2(1+p.saves));
  return p;
 }).filter(p=>p.k.length>=4&&p.rank>0&&(p.high>=7||p.saves)&&!/[|<>"#]/.test(p.a))
 .sort((a,b)=>Number(recent.includes(a.k))-Number(recent.includes(b.k))||b.rank-a.rank).slice(0,limit);
}
async function discover(opts){
 const runId=session;
 const chosen=opts?opts.choose(seeds(24),{artist,akey,known,playlistSong,items:data.items}):seeds();
 const limit=opts?.limit||12,from=opts?.from||2007,to=opts?.to||2012;
 const cap=opts?Math.max(4,Math.ceil(limit/Math.min(4,chosen.length))):4;
 if(!chosen.length){say("Noch keine eindeutigen Künstler. Bewerte weitere Songs oder füge Titel zur RNB-Playlist hinzu.");return;}
 const index=new Map(),seen=new Set(ids),groups=new Map();
 const imported=new Set(data.tracks.map(t=>t.id));
 for(const t of data.tracks)for(const v of [t,...backups(t)])seen.add(v.record.videoId);
 for(const s of songs){
  for(const t of [s.title,...(s.metadata?.alternateTitles||[])]){const k=pair(artist(s),t);if(!index.has(k))index.set(k,[]);if(!index.get(k).includes(s))index.get(k).push(s);}
  const v=localGateSong(s);if(v.youtubeVideoId)seen.add(v.youtubeVideoId);
 }
 let failure="";
 const pages=chosen.slice(),tokens=new Set(),extraUploads=[];
 const maxCalls=opts?Math.min(24,Math.max(5,Math.ceil(limit/4))):3;
 let calls=0;
 while(pages.length&&calls<maxCalls){
  if(opts?.cancelled)return;
  const p=pages.shift();
  calls++;
  const message="YouTube-Suche "+calls+"/"+maxCalls+" · "+p.a;
  say(message);opts?.report(message);
  let videos;
  try{videos=await yt.discoverVideos(p.a,{from,to,pageToken:p.pageToken});}catch(e){failure=e.message;break;}
  if(opts?.cancelled)return;
  if(opts&&videos.nextPage&&!tokens.has(p.k+videos.nextPage)){
   tokens.add(p.k+videos.nextPage);pages.push({...p,pageToken:videos.nextPage});
  }
  if(runId!==session||!yt.authorized())return;
  for(const v of videos){
   const n=v.snippet,x=split(n?.title);
   if(!x||!video(v.id)||seen.has(v.id)||akey(x.artist)!==p.k||n.categoryId!=="10"||!Number.isFinite(Date.parse(n.publishedAt))||+n.publishedAt.slice(0,4)<from||+n.publishedAt.slice(0,4)>to)continue;
   if(/\b(?:remix|cover|live|mix|snippet|reaction|karaoke|instrumental|freestyle|interview|concert|shorts|lyrics video|tutorial|medley|sped up|slowed|preview|part \d+|album|playlist|compilation|type beat|mashup|tribute|reverb|acoustic|nightcore|demo reel)\b/i.test(x.title)||!norm(x.title))continue;
   const k=identity(x),matches=index.get(k)||[];
   if(k===opts?.exclude||pairs.has(k)||matches.length>1)continue;
   const old=matches[0];
   if(old&&imported.has(old.id)){
    const existing=data.tracks.find(t=>t.id===old.id);
    if(existing&&!backups(existing).length&&status(old)!=="Not applicable"){
     const rec=gate.select(x,[v]);
     if(gate.validRecord(rec)&&rec.matchScore>=95&&closeTime(seconds(existing),rec.durationSeconds))
      extraUploads.push({parent:old.id,entry:{id:idFor(v.id),artist:x.artist,title:x.title,date:n.publishedAt.slice(0,10),record:rec}});
    }
    continue;
   }
   if(old&&(rating(old)||known(old)||status(old)==="Not applicable"||passedAvailabilityGate(localGateSong(old))))continue;
   if(!old&&["rockcity","london","mario","evan","drew","note"].includes(p.k)&&!gate.assess(x,v).corroborates)continue;
   const target=old||{artist:p.a,title:x.title};
   // Validate the actual title, then group different upload labels using the clean key.
   const candidate={...target,metadata:{...target.metadata,alternateTitles:[...(target.metadata?.alternateTitles||[]),x.title]}};
   const m=gate.assess(candidate,v);
   if(!m.ok||m.score<95||(!m.dated&&(!opts||!(m.official||m.corroborates)))||!m.music)continue;
   if(!old&&songs.some(s=>akey(artist(s))===p.k&&sameSong({...x,record:{durationSeconds:m.seconds}},localGateSong(s))))continue;
   const group=groups.get(old?.id||k)||{old,target:{...candidate,metadata:{...candidate.metadata,alternateTitles:[]}},p,items:[]};
   group.target.metadata.alternateTitles.push(x.title);
   if(!group.items.some(item=>item.id===v.id))group.items.push(v);groups.set(old?.id||k,group);
  }
  if(opts){
   const countsByArtist=new Map();
   for(const g of groups.values())countsByArtist.set(g.p.k,Math.min(cap,1+(countsByArtist.get(g.p.k)||0)));
   if([...countsByArtist.values()].reduce((a,b)=>a+b,0)>=limit&&calls>=Math.min(3,chosen.length))break;
  }
 }
 if(runId!==session||opts?.cancelled)return;
 const picks=[];
 for(const g of groups.values()){
  const record=gate.select(g.target,g.items);
  if(!gate.validRecord(record))continue;
  const v=g.items.find(x=>x.id===record.videoId);
  const date=v.snippet.publishedAt.slice(0,10);
  const affinity=g.old ? (model.scores.get(g.old.id)?.score??50) : 50;
  const priority=(opts?.bonus(g.target)||0)+g.p.rank+(affinity-50)/30+(/^(2008|2009)/.test(date) ? .8 : 0)
   +(g.old&&gate.eligible(g.old) ? .6 : 0)+(record.matchScore-95)/10
   +Math.min(.6,(channels.get(norm(record.channel))||0)*.15);
  const track={id:g.old?.id||idFor(record.videoId),artist:artist(g.target),title:g.target.title,date,record};
  for(const item of g.items){
   if(item.id===record.videoId)continue;
   const backup=gate.select(g.target,[item]);
   if(gate.validRecord(backup)&&closeTime(backup.durationSeconds,record.durationSeconds))
    attachBackup(track,{id:idFor(item.id),artist:track.artist,title:split(item.snippet.title).title,date:item.snippet.publishedAt.slice(0,10),record:backup});
  }
  picks.push({priority,k:g.p.k,track});
 }
 const perArtist=new Map(),newTracks=[];
 for(const x of picks.sort((a,b)=>b.priority-a.priority)){
  const n=perArtist.get(x.k)||0;
  if(newTracks.length>=limit)break;
  if(n>=cap||data.tracks.some(t=>t.id===x.track.id||sameSong(t,x.track))||seen.has(x.track.record.videoId)||rating(x.track)||status(x.track)==="Not applicable")continue;
  const earlier=newTracks.find(t=>sameSong(t,x.track));
  if(earlier){attachBackup(earlier,x.track);continue;}
  seen.add(x.track.record.videoId);perArtist.set(x.k,n+1);newTracks.push(x.track);
 }
 if(!failure&&!opts){
  data.lastSearch=new Date().toISOString();
  data.recent=[...new Set([...(Array.isArray(data.recent)?data.recent:[]),...chosen.map(x=>x.k)])].slice(-6);
 }
 for(const {parent,entry} of extraUploads.sort((a,b)=>b.entry.record.matchScore-a.entry.record.matchScore)){
  const existing=data.tracks.find(t=>t.id===parent);
  if(existing&&!backups(existing).length&&!seen.has(entry.record.videoId)){
   attachBackup(existing,entry);
   seen.add(entry.record.videoId);
  }
 }
 const importedAt=new Date().toISOString();
 newTracks.forEach((t,index)=>{t.importedAt=importedAt;t.importRank=index+1;});
 data.tracks.push(...newTracks);changed();
 if(opts){opts.done(newTracks,failure);return;}
 say(data.items.length+" Playlist-Einträge · "+newTracks.length+" neue Titel in „Made for you“"+(failure?" · "+failure:""));
}

let added=new Map(),session=0;
function list(){
 const all=yt.playlistChoices().filter(p=>/^r\s*&?\s*n\s*b$/i.test(p.title.trim()));
 return all.length===1?all[0]:all.find(p=>p.id===yt.selectedPlaylistId());
}
async function run(manual=false,onlySync=false,opts=null){
 if(!base.length)return;
 if(busy){if(opts)opts.report("Eine Suche läuft bereits. Bitte kurz warten.");else again=true;return;}
 if(!yt.authorized()){if(manual)window.openRnbSettings?.("youtube");return;}
 const p=list();
 if(!p){say("Keine eindeutige RNB-Playlist. Bitte in den YouTube-Einstellungen auswählen.");return;}
 if(data&&data.list!==p.id){say("Andere Playlist-ID. Gespeicherte RNB-Playlist bleibt geschützt.");return;}
 const current=session;
 busy=true;button.disabled=true;
 try{
  say("Lade RNB-Playlist …");
  const items=await yt.readPlaylist(p.id);
  if(current!==session||!yt.authorized())return;
  if(!items.length&&data?.items.length&&p.count!==0)throw Error("Leere Antwort. Bisherige Playlist bleibt erhalten.");
  const byName=new Map();
  for(const s of songs){const k=identity(s);byName.set(k,byName.has(k)?null:s.id);}
  const old=new Map((data?.items||[]).map(i=>[i.id,i.songId]));
  for(const s of songs){const v=localGateSong(s);if(v.youtubeVideoId)old.set(v.youtubeVideoId,s.id);}
  for(const item of items){
   const id=added.get(item.id)||old.get(item.id);
   const parsed=playlistSong(item);
   if(id)item.songId=id;
   else if(parsed){
    const match=byName.get(identity(parsed));
    if(match)item.songId=match;
   }
   if(video(item.id))item.url=url(item.id);
  }
  data={...data,format,list:p.id,checkedAt:new Date().toISOString(),items,tracks:data?.tracks||[]};
  changed();
  say(items.length+" Playlist-Einträge · "+data.tracks.length+" YouTube-Funde");
  if(!onlySync)await verifyTracks();
  if(opts){if(!opts.cancelled&&session===current)await discover(opts);return;}
  if(!onlySync&&(manual||Date.now()-(Date.parse(data.lastSearch)||0)>86400000))await discover();
  if(manual){$("settingsDialog").close();openMetric("all");}
 }catch(e){say("YouTube · "+e.message);}
 finally{busy=false;button.disabled=false;if(again){again=false;run(false,true);}}
}
// Match the exact bookmarked upload, allowing title decorations recorded at import.
function checkUpload(t,v){
 if(!v||v.id!==t.record.videoId)return null;
 const parsed=split(v.snippet?.title);
 const target=parsed&&identity(t)===identity(parsed)?{...t,metadata:{alternateTitles:[parsed.title]}}:t;
 const direct=gate.select(target,[v]);
 if(gate.validRecord(direct)||!t.batchRank||!t.expectedTitle)return direct;
 const n=v.snippet;
 if(!n||norm(n.title)!==norm(t.expectedTitle)||!norm(n.title).includes(norm(t.title)))return null;
 const name=artist(t),key=akey(name);
 const names=key==="rockcity"?[key,"rcity"]:[key];
 const credits=norm(n.title)+" "+norm(n.channelTitle)+" "+norm((n.description||"").slice(0,350));
 if(!names.some(a=>a.length>=4&&credits.includes(a)))return null;
 if(/\b(remix|cover|karaoke|reaction|slowed|instrumental|snippet|sped up)\b/i.test(n.title))return null;
 const canonical={...v,snippet:{...n,title:name+" - "+t.title}};
 const result=gate.select({...t,artist:name},[canonical]);
 return {...result,title:n.title};
}
let verifying=null;
function verifyTracks(){
 if(verifying)return verifying;
 const current=session;
 const expired=data.tracks.flatMap(t=>[t,...backups(t)]).filter(t=>!gate.validRecord(t.record)).slice(0,50);
 if(!expired.length)return;
 verifying=(async()=>{
  const videos=await yt.lookupVideos(expired.map(t=>t.record.videoId));
  if(current!==session)return;
  let updated=false;
  for(const t of data.tracks.flatMap(t=>[t,...backups(t)])){
   if(!expired.some(x=>x.id===t.id&&x.record.videoId===t.record.videoId))continue;
   const result=checkUpload(t,videos.find(v=>v.id===t.record.videoId));
   if(gate.validRecord(result)){t.record=result;updated=true;}
  }
  if(updated)changed();
 })().finally(()=>{verifying=null;});
 return verifying;
}
function merge(remote){
 if(remote&&!valid(remote))throw Error("Unbekanntes Playlist-Format");
 if(remote&&data&&remote.list!==data.list)throw Error("Abweichende Playlist-ID");
 if(remote){
  const tracks=consolidate([...remote.tracks,...(data?.tracks||[])]);
  const newer=!data||Date.parse(remote.checkedAt)>Date.parse(data.checkedAt)?remote:data;
  const search=(Date.parse(data?.lastSearch)||0)>(Date.parse(remote.lastSearch)||0)?data:remote;
  data={...newer,tracks,recent:search.recent,lastSearch:search.lastSearch};
  persist();
  if(yt.authorized()&&list()?.id===data.list&&data.tracks.some(t=>t.batchRank&&t.record.status==="pending")){
   Promise.resolve(verifyTracks()).catch(e=>say("YouTube · "+e.message));
  }
 }
 return data;
}
window.RnbDiscovery={
 duplicate(s,record){
  const candidate={...s,record};
  return ids.has(record.videoId)||known(s)||songs.some(t=>t.id!==s.id&&
   (t.youtubeVideoId===record.videoId||t.backupVideos?.includes(record.videoId)||
   (rating(t)||passedAvailabilityGate(localGateSong(t)))&&sameSong(candidate,localGateSong(t))));
 },
 unique(list){
  const keep=[];
  for(const s of list){
   const i=keep.findIndex(t=>(s.youtubeVideoId&&s.youtubeVideoId===t.youtubeVideoId)||sameSong(t,s));
   if(i<0||protectedSong(s)&&protectedSong(keep[i]))keep.push(s);
   else if(protectedSong(s))keep[i]=s;
  }
  return keep;
 },
 trial:opts=>run(false,false,opts),
 archive(rows){base=rows;rebuild();if(list())run();},score,known,merge,
 synced(d){syncText(d?d.items.length+" Playlist-Einträge · privat mit Git synchronisiert":"Git bereit · YouTube verbinden");},
 error(msg){syncText("Playlist-Sync fehlgeschlagen · "+msg);}
};
button.addEventListener("click",()=>run(true));
window.addEventListener("rnb-lists-ready",()=>run());
window.addEventListener("rnb-youtube-reset",()=>{session++;added.clear();});
window.addEventListener("rnb-list-changed",e=>{
 if(e.detail.list!==list()?.id)return;
 if(e.detail.song)added.set(e.detail.video,e.detail.song);
 run(false,true);
});
if(songs.length){base=songs;rebuild();render();}
if(data)say(data.items.length+" Playlist-Einträge · "+data.tracks.length+" YouTube-Funde");
})();