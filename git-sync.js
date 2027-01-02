/* Local-first private GitHub synchronization. Tokens remain in memory. */
(function(root){"use strict";
const fields=["ratings","marks","spotifyChecks"],format="rnb-reuncovered-personal-v1",repo="barnetta007/RNB-PERSONAL-DATA",api="https://api.github.com/repos/"+repo,baseKey="rnb-reuncovered-sync-base-v1",file="personal.json";
const empty=()=>({ratings:{},marks:{},spotifyChecks:{}});
const valid=(k,v)=>k==="ratings"?Number.isInteger(v)&&v>=1&&v<=10:k==="marks"?["Wiederentdeckt","Favorit","Not applicable"].includes(v):typeof v==="boolean";
function clean(data){if(!data||typeof data!=="object"||data.format!==format)throw Error("Ungültiges Sicherungsformat.");const out=empty();for(const k of fields){const m=data[k];if(!m||typeof m!=="object"||Array.isArray(m))throw Error("Ungültiges Feld: "+k);for(const [id,v] of Object.entries(m)){if(!/^rnb-\d{5,}$/.test(id)||!valid(k,v))throw Error("Ungültiger Eintrag: "+k+" / "+id);out[k][id]=v;}}return out;}
const snapshot=data=>clean({...data,format});
function equal(a,b){return fields.every(k=>{const ak=Object.keys(a[k]),bk=Object.keys(b[k]);return ak.length===bk.length&&ak.every(id=>Object.hasOwn(b[k],id)&&a[k][id]===b[k][id]);});}
function merge(base,local,remote,preference){
 const out=empty(),conflicts=[];
 for(const k of fields){const ids=new Set([...Object.keys(local[k]),...Object.keys(remote[k]),...Object.keys(base?.[k]||{})]);for(const id of ids){const l=local[k][id],r=remote[k][id],b=base?.[k]?.[id];let v;
 if(l===r)v=l;
 else if(!base&&(l===undefined||r===undefined))v=l===undefined?r:l;
 else if(base&&l===b)v=r;
 else if(base&&r===b)v=l;
 else{conflicts.push({field:k,id,local:l,remote:r});v=preference==="remote"?r:l;}
 if(v!==undefined)out[k][id]=v;
 }}
 return {data:out,conflicts};
}
function encode(text){const bytes=new TextEncoder().encode(text);let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);}
function decode(text){return new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g,"")),c=>c.charCodeAt(0)));}
function init(bridge){
 const $=id=>document.getElementById(id);let token="",branch="",busy=false,timer=0,blocked=false,session=0;let last="",pendingVault=null,quickResult="";const vault=window.RnbGitVault;
 const status=(s)=>{$("gitSyncStatus").textContent=s;$("gitSyncCompact").textContent=token?s:"Git-Sync nicht verbunden";const quick=$("gitDashboardSync"),live=$("gitDashboardStatus");if(s.startsWith("Synchronisiert ·"))quickResult="success";else if(/^(Nicht synchronisiert|Privates Repository nicht erreichbar|Passkey-Entsperrung nicht möglich|\d+ Konflikt)/.test(s))quickResult="error";else if(s.startsWith("Getrennt"))quickResult="";if(quick)quick.title=s;if(live)live.textContent=s;};
 function controls(){const saved=!!vault?.has(),available=!!vault?.supported();const quick=$("gitDashboardSync");if(quick){quick.disabled=busy;quick.dataset.state=busy?"busy":blocked?"error":quickResult|| (token?"connected":saved?"locked":"idle");quick.setAttribute("aria-label",busy?"Git-Synchronisation läuft":blocked?"Git-Konflikte auflösen":token?"Git jetzt synchronisieren":saved&&available?"Git entsperren und synchronisieren":"Git-Synchronisation einrichten");}for(const id of ["gitVaultUnlock","gitVaultQuick"]) {const b=$(id);if(b){b.hidden=!saved||!!token;b.disabled=busy||!available;}}const save=$("gitVaultSave"),forget=$("gitVaultForget");if(save){save.disabled=busy||!token||!available;save.textContent=pendingVault?"Passkey bestätigen & Token sichern":saved?"Passkey-Speicherung erneuern":"Token mit Passkey merken";}if(forget)forget.disabled=busy||!saved;$("gitSyncConnect").disabled=busy||!!token;$("gitSyncDisconnect").disabled=busy||!token;$("gitSyncNow").disabled=busy||!token;$("gitSyncToken").disabled=busy||!!token;$("gitPreferLocal").disabled=busy||!token||!blocked;$("gitPreferRemote").disabled=busy||!token||!blocked;}
 function base(){try{const v=JSON.parse(localStorage.getItem(baseKey)||"null");return v?.repo===repo?snapshot(v.data):null;}catch{return null;}}
 function saveBase(data){localStorage.setItem(baseKey,JSON.stringify({repo,data}));}
 async function request(path="",method="GET",body){const res=await fetch(api+path,{method,headers:{"Accept":"application/vnd.github+json","Authorization":"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error"});return res;}
 async function verify(){const res=await request();if(!res.ok)throw Error("Privates Repository nicht erreichbar (HTTP "+res.status+").");const d=await res.json();if(d.private!==true||d.full_name?.toLowerCase()!==repo.toLowerCase()||!d.default_branch)throw Error("Abbruch: Ziel muss das private Repository "+repo+" sein.");branch=d.default_branch;}
 async function read(){const res=await request("/contents/"+file+"?ref="+encodeURIComponent(branch));if(res.status===404)return {data:empty(),sha:null};if(!res.ok)throw Error("GitHub-Lesen fehlgeschlagen (HTTP "+res.status+").");const d=await res.json();if(d.encoding!=="base64"||!d.sha||typeof d.content!=="string")throw Error("Unerwartete GitHub-Dateiantwort.");return {data:clean(JSON.parse(decode(d.content))),sha:d.sha};}
 async function sync(preference){
 if(!token||busy||(!preference&&blocked))return;clearTimeout(timer);busy=true;controls();const run=session;status("Synchronisiere …");
 try{
 await verify();const remote=await read();const local=snapshot(bridge.read());const baseline=remote.sha?base():null;const result=merge(baseline,local,remote.data,preference);
 if(result.conflicts.length&&!preference){blocked=true;status(result.conflicts.length+" Konflikt(e). Wähle lokal oder Git für abweichende Einträge. Nichts wurde überschrieben.");return;}
 if(!remote.sha||!equal(result.data,remote.data)){
 const body={message:"Sync personal RnB ratings",content:encode(JSON.stringify({format,exportedAt:new Date().toISOString(),...result.data},null,2)+"\n"),branch,...(remote.sha?{sha:remote.sha}:{})};
 const response=await request("/contents/"+file,"PUT",body);
 if(!response.ok)throw Error(response.status===409||response.status===422?"Git-Datei wurde geändert oder Schreibzugriff fehlt. Bitte erneut synchronisieren.":"GitHub-Schreiben fehlgeschlagen (HTTP "+response.status+").");
 }
 if(run!==session)return;
 // Preserve edits performed while the network request was running.
 const now=snapshot(bridge.read());const final=merge(local,now,result.data,"local").data;
 bridge.write(final);saveBase(result.data);blocked=false;last=new Date().toLocaleTimeString();status("Synchronisiert · "+Object.keys(final.ratings).length+" Bewertungen · "+last);
 if(!equal(final,result.data))schedule();
 if(window.RnbDiscovery){
  try{
   const path="/contents/rnb-playlist.json";
   const res=await request(path+"?ref="+encodeURIComponent(branch));
   if(!res.ok&&res.status!==404)throw Error("Lesefehler "+res.status);
   const file=res.ok?await res.json():null;
   if(file&&(!file.sha||file.encoding!=="base64"||!file.content))throw Error("Datei nicht lesbar");
   const remote=file?JSON.parse(decode(file.content)):null;
   const data=window.RnbDiscovery.merge(remote);
   if(data&&JSON.stringify(data)!==JSON.stringify(remote)){
    const content=encode(JSON.stringify(data));
    if(content.length>1350000)throw Error("Playlist-Datei zu groß");
    const put=await request(path,"PUT",{message:"Sync private RNB playlist and discoveries",branch,content,...(file?{sha:file.sha}:{})});
    if(!put.ok)throw Error("Schreibfehler "+put.status+" · erneut synchronisieren");
   }
   window.RnbDiscovery.synced(data);
  }catch(e){window.RnbDiscovery.error(e.message);}
 }
 }catch(e){status("Nicht synchronisiert: "+e.message+" Lokale Daten bleiben erhalten.");}finally{busy=false;controls();}
 }
 function schedule(){if(!token||blocked)return;clearTimeout(timer);timer=setTimeout(()=>{if(busy){schedule();return;}sync();},8000);}
 async function connect(value,fromVault=false){
 if(busy||token)return;if(!/^github_pat_[A-Za-z0-9_]+$/.test(value)){status("Bitte ein Fine-grained Personal Access Token verwenden.");return;}
 token=value;session++;blocked=false;busy=true;controls();
 try{await verify();status("Privates Repository verbunden.");}
 catch(e){token="";status(e.message+(fromVault?" Bitte gegebenenfalls einen neuen Token eingeben.":""));}
 finally{busy=false;controls();}if(token)sync();
 }
 $("gitSyncConnect").addEventListener("click",()=>{const value=$("gitSyncToken").value.trim();$("gitSyncToken").value="";connect(value);});
 async function unlockVault(){if(busy||token||!vault?.has())return;busy=true;controls();let value="";
 try{value=await vault.unlock();}
 catch(e){status("Passkey-Entsperrung nicht möglich. "+(e.name==="NotAllowedError"?"Abgebrochen oder nicht verfügbar.":e.message)+" Lokale Bewertungen bleiben erhalten.");}
 finally{busy=false;controls();}if(value)connect(value,true);
 }
 $("gitDashboardSync")?.addEventListener("click",()=>{if(busy)return;quickResult="";if(blocked){window.openRnbSettings?.("git");return;}if(token){sync();return;}if(vault?.has()&&vault?.supported()){unlockVault();return;}window.openRnbSettings?.("git");});$("gitVaultUnlock")?.addEventListener("click",unlockVault);$("gitVaultQuick")?.addEventListener("click",unlockVault);
 $("gitVaultSave")?.addEventListener("click",async()=>{
 if(!token||busy||!vault?.supported())return;
 if(!pendingVault&&vault.has()&&!confirm("Gespeicherte Token-Freigabe durch einen neuen Passkey ersetzen?"))return;
 busy=true;controls();
 try{
 if(!pendingVault){pendingVault=await vault.register();if(!pendingVault.secret){status("Passkey erstellt. Tippe auf „Passkey bestätigen & Token sichern“, um die Verschlüsselung abzuschließen.");return;}}
 await vault.seal(token,pendingVault);pendingVault=null;status("Token verschlüsselt gespeichert. Beim nächsten Start per Passkey entsperren.");
 }catch(e){if(pendingVault?.secret)new Uint8Array(pendingVault.secret).fill(0);pendingVault=null;status("Passkey-Speicherung nicht möglich: "+e.message);}
 finally{busy=false;controls();}
 });
 $("gitVaultForget")?.addEventListener("click",()=>{if(busy||!confirm("Verschlüsselten Token auf diesem Gerät entfernen? Bewertungen und Git-Datei bleiben erhalten."))return;try{vault.forget();status("Verschlüsselte Token-Kopie entfernt.");}catch(e){status("Entfernen nicht möglich: "+e.message);}controls();});
 $("gitSyncDisconnect").addEventListener("click",()=>{clearTimeout(timer);token="";branch="";session++;blocked=false;if(pendingVault?.secret)new Uint8Array(pendingVault.secret).fill(0);pendingVault=null;status("Getrennt. Lokale Daten bleiben erhalten.");controls();});
 $("gitSyncNow").addEventListener("click",()=>{if(!blocked)sync();else status("Bitte zuerst Konflikte auflösen.");});
 for(const [id,p] of [["gitPreferLocal","local"],["gitPreferRemote","remote"]])$(id).addEventListener("click",()=>{if(confirm("Nur bei widersprüchlichen Einträgen "+(p==="local"?"den lokalen Stand":"den Git-Stand")+" übernehmen?"))sync(p);});
 window.addEventListener("online",schedule);document.addEventListener("visibilitychange",()=>{if(!document.hidden)schedule();});controls();if(vault?.has())status("Gespeicherter Token verfügbar. Per Passkey entsperren.");return {schedule,connected:()=>!!token};
}
root.RnbGitSync={init,merge,equal,clean,empty};
})(typeof window!=="undefined"?window:globalThis);
