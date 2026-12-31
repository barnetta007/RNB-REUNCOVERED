/* RNB Audio Intelligence v1: local DSP, not a trained neural embedding.
   Audio stays on the device. Only numerical summaries are persisted. */
(function(root){"use strict";
const KEY="rnb-reuncovered-audio-profiles-v1",VERSION="dsp-v1",N=1024,SR=22050,HOP=512;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const avg=a=>a.reduce((s,x)=>s+x,0)/Math.max(1,a.length);
const norm=a=>{const s=a.reduce((t,x)=>t+x,0);return a.map(x=>s?x/s:0);};
const round=x=>Math.round(x*1e5)/1e5;
const idOK=id=>/^rnb-\d{5,}$/.test(id);
function valid(p){return p&&p.model===VERSION&&Number.isFinite(p.duration)&&p.duration>0&&p.duration<=900&&Array.isArray(p.bands)&&p.bands.length===8&&Array.isArray(p.chroma)&&p.chroma.length===12&&[...p.bands,...p.chroma,p.centroid,p.zcr,p.dynamic,p.flux].every(x=>Number.isFinite(x)&&x>=0&&x<=1)&& (p.bpm===null||Number.isFinite(p.bpm)&&p.bpm>=60&&p.bpm<=180);}
function load(){try{const p=JSON.parse(localStorage.getItem(KEY)||"{}");return Object.fromEntries(Object.entries(p).filter(([id,v])=>idOK(id)&&valid(v)));}catch{return {};}}
function write(p){localStorage.setItem(KEY,JSON.stringify(p));}
function save(id,p){if(!idOK(id)||!valid(p))throw Error("Ungültiges Audioprofil.");write({...load(),[id]:p});}
function remove(id){const p=load();delete p[id];write(p);}
function exportData(){return JSON.stringify({format:"rnb-audio-profiles-v1",profiles:load()},null,2);}
function importData(input){const d=JSON.parse(input);if(d?.format!=="rnb-audio-profiles-v1"||!d.profiles||typeof d.profiles!=="object"||Array.isArray(d.profiles))throw Error("Ungültiges Audio-Profilformat.");const old=load();let added=0;for(const [id,p] of Object.entries(d.profiles)){if(!idOK(id)||!valid(p))throw Error("Ungültiges Profil: "+id);if(!old[id]){old[id]=p;added++;}}write(old);return added;}
function fft(re,im){for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=re[i];re[i]=re[j];re[j]=t;}}for(let len=2;len<=N;len*=2){const angle=-2*Math.PI/len,wr=Math.cos(angle),wi=Math.sin(angle);for(let i=0;i<N;i+=len){let ar=1,ai=0;for(let j=0;j<len/2;j++){const u=i+j,v=u+len/2,tr=ar*re[v]-ai*im[v],ti=ar*im[v]+ai*re[v];re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti;const next=ar*wr-ai*wi;ai=ar*wi+ai*wr;ar=next;}}}}
const hann=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(N-1)));
const edges=[0,80,160,320,640,1280,2560,5120,11026];
function tempo(envelopes){const fs=SR/HOP,peaks=[];for(const a of envelopes){if(a.length<150)continue;const mean=avg(a),x=a.map(v=>v-mean);let energy=x.reduce((s,v)=>s+v*v,0);if(energy<1e-8)continue;let best=0,bestLag=0;for(let lag=Math.ceil(fs*60/180);lag<=Math.floor(fs*60/60);lag++){let sum=0;for(let i=lag;i<x.length;i++)sum+=x[i]*x[i-lag];const corr=sum/energy;if(corr>best){best=corr;bestLag=lag;}}if(best>.19)peaks.push(60*fs/bestLag);}if(!peaks.length)return null;peaks.sort((a,b)=>a-b);return Math.round(peaks[Math.floor(peaks.length/2)]);}
async function analyzeBuffer(buf,progress=()=>{}){if(!buf||buf.duration<3||buf.duration>900||!buf.numberOfChannels)throw Error("Bitte eine Audiodatei zwischen 3 Sekunden und 15 Minuten wählen.");const channels=Array.from({length:Math.min(2,buf.numberOfChannels)},(_,i)=>buf.getChannelData(i)),rate=buf.sampleRate;
 const duration=buf.duration,segment=Math.min(8,duration),starts=[...new Set([.12,.36,.60,.84].map(f=>Math.max(0,Math.min(duration-segment,duration*f-segment/2)).toFixed(3)))].map(Number);if(duration<=segment+1)starts.splice(1);
 const bands=Array(8).fill(0),chroma=Array(12).fill(0),rms=[],centroids=[],zcr=[],fluxes=[],envelopes=[];let frames=0,done=0,total=starts.length*Math.max(1,Math.floor((segment*SR-N)/HOP)+1);
 const re=new Float64Array(N),im=new Float64Array(N);
 for(const start of starts){let prev=null;const env=[];for(let off=0;off+N<=segment*SR;off+=HOP){let energy=0,zero=0,last=0;
 for(let i=0;i<N;i++){const pos=(start+(off+i)/SR)*rate,k=Math.floor(pos),frac=pos-k;let x=0;for(const c of channels)x+=((c[k]||0)*(1-frac)+(c[k+1]||0)*frac)/channels.length;if(i&&((x>=0)!==(last>=0)))zero++;last=x;energy+=x*x;re[i]=x*hann[i];im[i]=0;}
 done++;if(done%48===0){progress(Math.min(99,Math.round(done/total*100)));await new Promise(r=>setTimeout(r,0));}
 const level=Math.sqrt(energy/N);if(level<.0005){prev=null;env.push(0);continue;}fft(re,im);const mag=[],power=Array(8).fill(0),pitch=Array(12).fill(0);let sum=0,weighted=0;
 for(let k=1;k<N/2;k++){const f=k*SR/N,v=Math.hypot(re[k],im[k]);mag.push(v);sum+=v;weighted+=f*v;let b=0;while(b<7&&f>=edges[b+1])b++;power[b]+=v*v;if(f>=80&&f<=2500){const note=Math.round(69+12*Math.log2(f/440));pitch[(note%12+12)%12]+=v*v;}}
 if(sum<=0)continue;const nm=mag.map(x=>x/sum);let flux=0;if(prev)for(let k=0;k<nm.length;k++)flux+=Math.max(0,nm[k]-prev[k]);prev=nm;env.push(flux);fluxes.push(flux);norm(power).forEach((v,i)=>bands[i]+=v);norm(pitch).forEach((v,i)=>chroma[i]+=v);centroids.push(weighted/sum/(SR/2));zcr.push(zero/(N-1));rms.push(level);frames++;
 }envelopes.push(env);}
 if(frames<20)throw Error("Zu wenig auswertbares Audiosignal.");const sorted=rms.slice().sort((a,b)=>a-b),lo=sorted[Math.floor((sorted.length-1)*.1)],hi=sorted[Math.floor((sorted.length-1)*.9)];const dynamic=clamp(Math.log10((hi+1e-5)/(lo+1e-5))/2,0,1);
 const profile={model:VERSION,duration:round(duration),bands:norm(bands).map(round),chroma:norm(chroma).map(round),centroid:round(avg(centroids)),zcr:round(avg(zcr)),dynamic:round(dynamic),flux:round(avg(fluxes)),bpm:tempo(envelopes)};
 if(!valid(profile))throw Error("Audioprofil konnte nicht erstellt werden.");progress(100);return profile;
}
async function analyze(file,progress){if(!file||file.size>40*1024*1024)throw Error("Bitte eine Audiodatei bis 40 MB wählen.");const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error("Web Audio wird in diesem Browser nicht unterstützt.");const ctx=new C();try{const buf=await ctx.decodeAudioData(await file.arrayBuffer());return await analyzeBuffer(buf,progress);}finally{try{await ctx.close();}catch{}}}
function distance(a,b){return a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0)/2;}
function similarity(a,b){if(!valid(a)||!valid(b))return null;const tonal=Math.min(...Array.from({length:12},(_,shift)=>distance(a.chroma,b.chroma.map((_,i)=>b.chroma[(i+shift)%12]))));let sum=.45*distance(a.bands,b.bands)+.2*tonal+.12*Math.min(1,Math.abs(a.centroid-b.centroid)*4)+.07*Math.min(1,Math.abs(a.zcr-b.zcr)*4)+.08*Math.abs(a.dynamic-b.dynamic)+.08*Math.min(1,Math.abs(a.flux-b.flux)*2),w=1;
 if(a.bpm!==null&&b.bpm!==null){const ratio=a.bpm/b.bpm;sum+=.15*Math.min(1,Math.min(...[.5,1,2].map(x=>Math.abs(Math.log2(ratio/x))))*3);w+=.15;}return clamp(1-sum/w,0,1);}
function hybrid(model,songs,rating,profiles){const scores=new Map(model.scores);for(const s of songs){const a=profiles[s.id];if(!valid(a))continue;const neighbors=[];for(const t of songs){const r=Number(rating(t));if(t.id===s.id||!Number.isInteger(r)||r<1||r>10)continue;const sim=similarity(a,profiles[t.id]);if(sim===null)continue;neighbors.push({id:t.id,title:t.title,artist:t.artist,rating:r,similarity:sim});}neighbors.sort((x,y)=>y.similarity-x.similarity);const top=neighbors.filter(x=>x.similarity>=.70).slice(0,8);if(top.length<2)continue;
 const old=scores.get(s.id),weights=top.map(x=>Math.pow(Math.max(0,(x.similarity-.65)/.35),3)),w=weights.reduce((a,b)=>a+b,0);if(w<.15)continue;const audio=clamp(Math.round((top.reduce((sum,x,i)=>sum+x.rating*weights[i],0)/w-1)/9*100),0,100),alpha=Math.min(.55,.15+.08*top.length)*Math.min(1,w/1.5);
 const score=old?.score!=null?Math.round(old.score*(1-alpha)+audio*alpha):audio;
 scores.set(s.id,{...old,score,confidence:old?.score!=null?old.confidence:"Gering",matches:old?.matches||0,reasons:[...(old?.reasons||[]),"Klangprofil (DSP)"],neighbors:old?.neighbors||[],audio:{score:audio,weight:old?.score!=null?round(alpha):1,matches:top.length,neighbors:top.slice(0,3).map(x=>({...x,similarity:round(x.similarity)}))}});
 }return {...model,scores};}
root.RnbAudio={load,save,remove,exportData,importData,analyze,analyzeBuffer,similarity,hybrid,valid};
})(typeof window!=="undefined"?window:globalThis);
