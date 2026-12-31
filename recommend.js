/* RnB Reuncovered: transparent, local metadata-based recommendations. */
(function(root){"use strict";
const normalize=v=>String(v||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const unique=values=>[...new Set(values.map(normalize).filter(Boolean))];
const arr=v=>Array.isArray(v)?v:[];
function features(s){
 const m=s.metadata||{};
 const primary=m.primaryArtist||String(s.artist||"").split(/\s+(?:feat\.?|ft\.?)\s+/i)[0];
 const artist=unique([primary,...arr(m.featuredArtists)]);
 const producer=unique(arr(m.producerKeys).length?m.producerKeys:String(m.producer||s.producer||"").split(/\s+(?:&|and)\s+/i));
 return {artist,producer,writer:unique(arr(m.songwriters)),demo:unique([m.demoFor]),theme:unique(arr(m.lyricThemes)),genre:unique(arr(m.genreTags).filter(g=>!/^(r\s*&?\s*b|rnb|soul)$/i.test(g)))};
}
const weights={artist:1.35,producer:1.2,writer:.8,demo:.35,theme:.25,genre:.2};
const labels={artist:"Künstler",producer:"Produzent",writer:"Songwriter",demo:"Demo-Ziel",theme:"Textthema",genre:"Subgenre"};
function similarity(a,b){const hits=[];let weight=0;for(const k of Object.keys(weights)){if(a[k].some(v=>b[k].includes(v))){hits.push(k);weight+=weights[k];}}return {weight:Math.min(2.5,weight),hits};}
function calculate(songs,rating){
 const training=songs.map(s=>({s,r:Number(rating(s)),f:features(s)})).filter(x=>Number.isInteger(x.r)&&x.r>=1&&x.r<=10);
 const mean=(11+training.reduce((sum,x)=>sum+x.r,0))/(2+training.length);
 const scores=new Map();
 for(const s of songs){
 if(Number(rating(s))>0)continue;
 const f=features(s),matches=[];
 let w=0,total=0;const kinds=new Set();
 for(const x of training){const sim=similarity(f,x.f);if(sim.weight<=0)continue;w+=sim.weight;total+=sim.weight*x.r;sim.hits.forEach(k=>kinds.add(k));matches.push({id:x.s.id,title:x.s.title,artist:x.s.artist,rating:x.r,weight:sim.weight});}
 if(!matches.length){scores.set(s.id,{score:null,confidence:"Keine Vergleichsdaten",matches:0,reasons:[],neighbors:[]});continue;}
 const estimate=(2*mean+total)/(2+w);
 const score=Math.max(0,Math.min(100,Math.round((estimate-1)/9*100)));
 const confidence=matches.length>=5&&w>=5?"Hoch":matches.length>=3&&w>=2.5?"Mittel":"Gering";
 const neighbors=matches.sort((a,b)=>b.weight-a.weight||b.rating-a.rating).slice(0,3);
 scores.set(s.id,{score,confidence,matches:matches.length,reasons:[...kinds].map(k=>labels[k]),neighbors});
 }
 return {scores,ratedCount:training.length,baseline:mean};
}
root.RnbRecommend={calculate,features,similarity};
})(typeof window!=="undefined"?window:globalThis);
