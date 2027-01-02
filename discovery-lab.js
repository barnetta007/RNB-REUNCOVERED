/* Optional discovery controls. Imported tracks use the ordinary private format. */
(()=>{
"use strict";
const toggle=$("labEnabled"),mode=$("labMode"),ref=$("labRef"),start=$("labStart"),stop=$("labStop"),view=$("labView"),out=$("labResult");
const pref="rnb-lab-enabled-v1",last="rnb-lab-last-v1";
let running=null,order=new Map();
const report=message=>out.textContent=message;
const save=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
function remember(ids){
 order=new Map(ids.map((id,i)=>[id,i]));
 view.hidden=!order.size;
 $("labFilter").hidden=!order.size||!toggle.checked;
}
window.DiscoveryLab={rank:id=>order.get(id)};
remember([]);
try{
 toggle.checked=localStorage.getItem(pref)!=="off";
 const ids=JSON.parse(localStorage.getItem(last)||"[]");
 if(Array.isArray(ids))remember(ids.filter(id=>/^rnb-\d{5,}$/.test(id)));
}catch{}
const year=new Date().getFullYear();
for(let y=2000;y<=year;y++)for(const id of ["labFrom","labTo"])$(id).add(new Option(String(y),String(y)));
$("labFrom").value="2007";$("labTo").value="2011";
function choices(){
 const old=ref.value,rows=[...songs].filter(s=>status(s)!=="Not applicable").sort((a,b)=>rating(b)-rating(a)||a.artist.localeCompare(b.artist));
 ref.replaceChildren(...rows.map(s=>new Option(s.artist+" – "+s.title+(rating(s)?" · "+rating(s)+"/10":""),s.id)));
 if(rows.some(s=>s.id===old))ref.value=old;
 $("labNames").replaceChildren(...[...new Set(rows.map(s=>s.metadata?.primaryArtist||s.artist))].sort().map(a=>new Option(a,a)));
}
function display(){
 $("labBody").hidden=!toggle.checked;
 $("discoverRun").hidden=toggle.checked;
 $("labFilter").hidden=!toggle.checked||!order.size;
 $("labArtistBox").hidden=mode.value!=="artist";
 $("labRefBox").hidden=mode.value!=="similar";
 $("labHelp").textContent=({
  personal:"Deine Sterne und gespeicherten Songs bestimmen die Künstlerauswahl.",
  artist:"Suche nach einem Künstler. Schreibweise wie im Videotitel verwenden.",
  similar:"Vergleicht Künstler, Produzenten und weitere Songdaten. Keine Audioanalyse.",
  surprise:"Sucht Künstler aus dem Archiv, die in deiner aktiven Sammlung und Playlist fehlen."
 })[mode.value]+" Nur passende, einbettbare Treffer. Die Anzahl kann niedriger ausfallen.";
}
toggle.addEventListener("change",()=>{
 save(pref,toggle.checked?"on":"off");
 if(!toggle.checked&&$("ratingFilter").value==="lastImport")resetFilters();
 display();
});
mode.addEventListener("change",()=>{choices();display();report("");});
$("labArtist").addEventListener("focus",choices);
$("settingsDialog").addEventListener("toggle",()=>{if($("settingsDialog").open&&!running)choices();});
function plan(){
 const from=Number($("labFrom").value),to=Number($("labTo").value),limit=Number($("labLimit").value);
 if(from>to)throw Error("Das Startjahr muss vor oder im Endjahr liegen.");
 const type=mode.value,name=$("labArtist").value.trim(),song=songs.find(s=>s.id===ref.value);
 if(type==="artist"&&(!name||/[|<>"#]/.test(name)))throw Error("Bitte einen Künstlernamen eingeben.");
 if(type==="similar"&&!song)throw Error("Bitte einen Referenzsong wählen.");
 const rec=window.RnbRecommend,features=type==="similar"?rec.features(song):null;
 const sim=s=>features?rec.similarity(features,rec.features(s)).weight:0;
 const options={from,to,limit,report,cancelled:false,bonus:s=>sim(s)*1.6,
  choose(seeds,{artist,akey,known,playlistSong,items}){
   const pool=new Map();
   function add(a,rank){
    const k=akey(a);
    if(k.length<2||/[|<>"#]/.test(a))return;
    if(!pool.has(k)||pool.get(k).rank<rank)pool.set(k,{a,k,rank});
   }
   if(type==="artist")add(name,1);
   if(type==="personal")for(const p of seeds)add(p.a,p.rank);
   if(type==="similar"){
    options.exclude=akey(artist(song))+"/"+song.title.split(/\s+(?:feat|ft)\.?\s+/i)[0].normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g,"");
    add(artist(song),2);
    for(const s of songs)if(s.id!==song.id&&sim(s)>0&&status(s)!=="Not applicable")add(artist(s),sim(s));
   }
   if(type==="surprise"){
    const used=new Set();
    for(const s of songs)if(rating(s)||known(s)||s.privateDiscovery||passedAvailabilityGate(localGateSong(s)))used.add(akey(artist(s)));
    for(const item of items){const x=playlistSong(item);if(x)used.add(akey(x.artist));}
    for(const s of songs){
     const a=artist(s);
     if(used.has(akey(a))||status(s)==="Not applicable"||akey(a).length<4)continue;
     const affinity=(model.scores.get(s.id)?.score??50)/100;
     add(a,affinity+Math.random()*.55+(window.RnbYouTubeGate.eligible(s) ? .25 : 0));
    }
   }
   const rows=[...pool.values()];
   if(!rows.length)throw Error(type==="personal"?"Noch zu wenig Vergleichsdaten. Versuche die Künstlersuche.":"Keine passenden Künstler verfügbar.");
   return type==="personal"?rows:rows.sort((a,b)=>b.rank-a.rank);
  },
  done(tracks,error){
   const ids=tracks.map(t=>t.id);
   if(ids.length){remember(ids);save(last,JSON.stringify(ids));}
   report(ids.length+" von maximal "+limit+" Titeln importiert."+(error?" YouTube · "+error:!ids.length?" Versuche einen anderen Künstler oder Zeitraum.":""));
  }
 };
 return options;
}
view.addEventListener("click",()=>{
 $("settingsDialog").close();resetFilters();$("ratingFilter").value="lastImport";render();
 $("collectionHeading").scrollIntoView({block:"start"});
});
stop.addEventListener("click",()=>{if(running){running.cancelled=true;report("Abbruch nach der laufenden Anfrage …");}});
start.addEventListener("click",async()=>{
 if(running)return;
 if(!songs.length)return report("Archiv wird geladen. Bitte kurz warten.");
 if(!window.RnbYT.authorized()){report("Bitte oben YouTube verbinden.");$("ytConnect").focus();return;}
 try{
  running=plan();report("RNB-Playlist wird abgeglichen …");
  for(const id of ["labStart","labEnabled","labMode","labFrom","labTo","labLimit","labArtist","labRef","labView"])$(id).disabled=true;
  stop.hidden=false;
  await window.RnbDiscovery.trial(running);
  if(running.cancelled)report("Abgebrochen. Keine neuen Titel importiert.");
  else if(out.textContent.startsWith("RNB-Playlist wird")||out.textContent.startsWith("YouTube-Suche "))report($("discoverStatus").textContent);
 }catch(e){report(e.message);}
 finally{
  running=null;stop.hidden=true;
  for(const id of ["labStart","labEnabled","labMode","labFrom","labTo","labLimit","labArtist","labRef","labView"])$(id).disabled=false;
 }
});
display();choices();
window.addEventListener("load",choices,{once:true});
})();