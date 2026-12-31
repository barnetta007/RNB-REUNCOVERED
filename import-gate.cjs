/* Run with Node 20+: YOUTUBE_API_KEY must be configured as a secret.
   Only public catalogue candidates are processed; no personal repository access. */
const fs=require("node:fs");const G=require("./youtube-gate.js");
const file="youtube-availability.json",key=process.env.YOUTUBE_API_KEY;
const read=(p,f)=>fs.existsSync(p)?JSON.parse(fs.readFileSync(p,"utf8")):f;
async function api(path,params){const url=new URL("https://www.googleapis.com/youtube/v3/"+path);for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));url.searchParams.set("key",key);
 let response;try{response=await fetch(url,{signal:AbortSignal.timeout(20000)});}catch{throw Error("YouTube network request failed");}if(!response.ok)throw Error("YouTube API HTTP "+response.status+" (check quota/key)");return response.json();}
async function main(){
 if(!key){console.log("No YOUTUBE_API_KEY configured; no records will be promoted.");return;}
 const songs=read("songs.json",[]),prior=read(file,{records:{}});if(!Array.isArray(songs))throw Error("Invalid catalogue");
 const records={...prior.records};const known=new Set(songs.map(s=>s.id));for(const id of Object.keys(records))if(!known.has(id))delete records[id];
 const now=Date.now(),due=songs.filter(G.eligible).filter(s=>{const r=records[s.id],t=Date.parse(r?.checkedAt);return !r||r.gateVersion!==G.version||!Number.isFinite(t)||now-t>(r.status==="auto-qualified"?21:7)*86400000;}).sort((a,b)=>{const aRank=records[a.id]?.status==="auto-qualified"?0:1,bRank=records[b.id]?.status==="auto-qualified"?0:1;return aRank-bRank||G.priority(b)-G.priority(a);}).slice(0,24);
 let passed=0,withheld=0;
 for(const s of due){const old=records[s.id];const r=await G.find(s,api,[s.youtubeVideoId,old?.videoId,...(s.metadata?.videoCandidates||[]).map(x=>x.id)]);records[s.id]={...r,checkedAt:r.checkedAt||new Date().toISOString(),gateVersion:G.version};if(r.status==="auto-qualified")passed++;else withheld++;}
 if(due.length||!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify({format:"rnb-youtube-registry-v1",gateVersion:G.version,records},null,2)+"\n");console.log("Checked "+due.length+"; qualified "+passed+"; withheld "+withheld+".");
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
