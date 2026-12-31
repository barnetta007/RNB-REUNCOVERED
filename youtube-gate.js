/* Shared, conservative YouTube import gate. No audio identity or playback guarantee. */
(function(root,factory){const gate=factory();if(typeof module==="object"&&module.exports)module.exports=gate;else root.RnbYouTubeGate=gate;})(typeof window!=="undefined"?window:globalThis,function(){"use strict";
const version="exact-v2",validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{11}$/.test(id);
const words=s=>String(s||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/&/g," and ").replace(/['’]/g,"").replace(/[^a-z0-9]+/g," ").trim().replace(/ +/g," ");
const artist=s=>String(s.metadata?.primaryArtist||s.artist||"").replace(/\s*\(of [^)]+\)/ig,"").split(/\s+(?:feat\.?|ft\.?)\s+/i)[0].trim();
const compact=s=>words(s).replace(/ /g,"");
const unique=a=>[...new Set(a.filter(Boolean))];
const contains=(a,b)=>!!b&&(" "+a+" ").includes(" "+b+" ");
const banned=["cover","remix","mashup","sped up","slowed","reverb","nightcore","karaoke","reaction","instrumental","tutorial","live performance","live version","preview","snippet","teaser","type beat","ai cover","ai generated","tribute mix","compilation","playlist","medley","shorts","extended mix","acoustic version","fan made","unofficial remix"];
const decorate=/\s*(?:\((?:official (?:audio|video|music video|lyric video)|audio|lyrics?|hq|hd|cdq|no\s*shout|full|demo|unreleased|200[7-9]|201[01]|prod(?:uced)?\.?\s+by\s+[^)]{1,80})\)|\[(?:official (?:audio|video|music video)|audio|lyrics?|hq|hd|cdq|no\s*shout|full|demo|unreleased|200[7-9]|201[01])\]|[-–—]\s*(?:official (?:audio|video|music video|lyric video)|audio|lyrics?|hq|hd|cdq|no\s*shout|full|demo|unreleased))\s*$/i;
function cleanTitle(s){let t=String(s||"").trim(),old;do{old=t;t=t.replace(decorate,"").trim();}while(t!==old);return t;}
function seconds(s){const m=String(s||"").match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);return m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):0;}
function assess(song,v){
 const n=v?.snippet||{},st=v?.status||{},d=v?.contentDetails||{},reg=d.regionRestriction||{};
 const reject=reason=>({ok:false,reason,score:0});
 if(!validId(v?.id)||st.privacyStatus!=="public"||st.uploadStatus!=="processed"||st.embeddable!==true)return reject("not-public-processed-embeddable");
 if(reg.blocked?.includes("DE")||Array.isArray(reg.allowed)&&!reg.allowed.includes("DE")||d.contentRating?.ytRating==="ytAgeRestricted"||n.liveBroadcastContent&&n.liveBroadcastContent!=="none"||st.containsSyntheticMedia===true)return reject("restricted-or-nonstandard");
 const sec=seconds(d.duration);if(sec<90||sec>540)return reject("duration");
 const a=artist(song),fullArtist=String(song.artist||a).replace(/\s*\(of [^)]+\)/ig,"");
 const artistNames=unique([words(a),words(fullArtist)]),titleNames=unique([words(song.title),...(song.metadata?.alternateTitles||[]).filter(x=>typeof x==="string").map(words)]);
 const targetWords=words(song.title),full=words(n.title);
 if(!artistNames.length||!titleNames.length||banned.some(x=>contains(full,x)&&!contains(targetWords,x)))return reject("wrong-version");
 const cleaned=words(cleanTitle(n.title)),channel=words(n.channelTitle);
 const combined=artistNames.some(x=>titleNames.some(y=>cleaned===x+" "+y||cleaned===y+" "+x));
 const official=artistNames.some(x=>channel===x+" topic"||channel===x+" official"||channel===x+" vevo");
 const exactTitle=titleNames.includes(cleaned);
 const desc=words(String(n.description||"").slice(0,3500));
 const corroborates=artistNames.some(x=>titleNames.some(y=>contains(desc,x+" "+y)||contains(desc,y+" "+x)));
 const published=Date.parse(n.publishedAt||""),dated=Number.isFinite(published)&&published<=Date.parse("2013-01-01");
 const music=n.categoryId==="10";
 // An artist mention anywhere is NOT enough. Require exact full title structure or exact title on an artist Topic channel.
 if(!combined&&!(exactTitle&&official))return reject("artist-title-not-exact");
 // Short/common artist aliases or single-word generic titles require independent corroboration.
 const ambiguous=compact(a).length<=3||artistNames.some(x=>["mario","rob","evan","london","note","ray l","drew","rock city"].includes(x))||targetWords.split(" ").length===1;
 if(ambiguous&&!official&&!corroborates&&!dated)return reject("ambiguous-name-no-corroboration");
 // New reposts without independent support must not pass on title alone.
 if(!official&&!dated&&!corroborates&&!music)return reject("insufficient-context");
 let score=85+(official?10:0)+(dated?5:0)+(corroborates?5:0)+(music?5:0);
 if(!combined&&official)score=95+(music?5:0);
 score=Math.min(100,score);
 if(score<90)return reject("below-threshold");
 return {ok:true,score,reason:official?"exact-title-artist-channel": "exact-artist-title",seconds:sec,dated,official,corroborates,music};
}
function select(song,items){const candidates=items.map(v=>({v,match:assess(song,v)})).filter(x=>x.match.ok).sort((a,b)=>b.match.score-a.match.score||Number(b.match.official)-Number(a.match.official)||Number(b.match.dated)-Number(a.match.dated)||String(a.v.snippet.publishedAt||"").localeCompare(String(b.v.snippet.publishedAt||""))||a.v.id.localeCompare(b.v.id));if(!candidates.length)return {status:"withheld",reason:"no-strong-match"};
 const first=candidates[0],near=candidates.filter(x=>x.match.score>=first.match.score-5);
 // Substantially different track durations signal competing versions. Withhold rather than guess.
 if(near.some(x=>Math.abs(x.match.seconds-first.match.seconds)>Math.max(30,first.match.seconds*.18)))return {status:"withheld",reason:"competing-versions"};
 return {status:"auto-qualified",videoId:first.v.id,matchScore:first.match.score,reason:first.match.reason,durationSeconds:first.match.seconds,checkedAt:new Date().toISOString(),gateVersion:version,public:true,region:"DE",embeddable:true,regionAllowedByMetadata:true,identityMatch:"metadata-only",title:first.v.snippet.title,channel:first.v.snippet.channelTitle};
}
function historicalHighRating(s){return (s.metadata?.archiveRecommendations||[]).some(r=>r.kind==="individual"&&typeof r.source==="string"&&/^https?:\/\//.test(r.source)&&/^200[789]-|^201[01]-/.test(r.date||"")&&(r.scale===10&&Number(r.rating)>=9||/\b(?:very hot|ho+t+|must have|banger|burner)\b/i.test(r.label||"")));}
function eligible(s){return historicalHighRating(s)||s.metadata?.importPriority==="curated-artist-pilot"&&typeof s.source==="string"&&/^https?:\/\//.test(s.source);}
function priority(s){return (s.metadata?.importPriority==="curated-artist-pilot"?100:0)+(historicalHighRating(s)?20:0)+(s.metadata?.videoCandidates?.length?10:0);}
function queries(s){return unique(['"'+artist(s)+'" "'+s.title+'"',artist(s)+" "+s.title+" R&B"]);}
function validRecord(r,now=Date.now()){const t=Date.parse(r?.checkedAt);return !!(r&&r.status==="auto-qualified"&&r.gateVersion===version&&validId(r.videoId)&&r.matchScore>=90&&r.public===true&&r.embeddable===true&&r.region==="DE"&&r.regionAllowedByMetadata===true&&r.identityMatch==="metadata-only"&&Number.isFinite(t)&&t<=now+60000&&now-t<=30*86400000);}
async function find(song,api,known=[]){let videos=new Map();const get=async ids=>{const valid=unique(ids.filter(validId)).filter(x=>!videos.has(x));if(!valid.length)return;const data=await api("videos",{part:"snippet,status,contentDetails",id:valid.join(",")});for(const v of data.items||[])videos.set(v.id,v);};await get(known);let result=select(song,[...videos.values()]);if(result.status==="auto-qualified")return result;for(const q of queries(song)){const data=await api("search",{part:"snippet",type:"video",maxResults:15,regionCode:"DE",videoEmbeddable:"true",q});await get((data.items||[]).map(x=>x.id?.videoId));result=select(song,[...videos.values()]);if(result.status==="auto-qualified"&&result.matchScore>=95)return result;}return result;}
return {version,assess,select,eligible,priority,validRecord,find,artist,queries};
});
