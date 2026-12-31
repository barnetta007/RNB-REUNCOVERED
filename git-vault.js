/* Optional device-side encrypted token vault. No credentials sent to a server except the
   existing GitHub API calls after explicit unlock. WebAuthn PRF + AES-256-GCM. */
(function(root){"use strict";
const storageKey="rnb-reuncovered-git-vault-v1",context="rnb-reuncovered:private-git-token:v1";
const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=data=>btoa(String.fromCharCode(...new Uint8Array(data)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const aad=()=>new TextEncoder().encode(context);
function supported(){return !!(root.isSecureContext&&root.PublicKeyCredential&&navigator.credentials&&root.crypto?.subtle);}
function load(){try{const v=JSON.parse(localStorage.getItem(storageKey)||"null");return v?.version===1&&typeof v.id==="string"&&typeof v.salt==="string"&&typeof v.iv==="string"&&typeof v.cipher==="string"?v:null;}catch{return null;}}
function forget(){localStorage.removeItem(storageKey);}
function check(){if(!supported())throw Error("Passkeys oder Web Crypto sind in diesem Browser nicht verfügbar.");}
function output(credential){const result=credential?.getClientExtensionResults()?.prf?.results?.first;if(!result||result.byteLength!==32)throw Error("Dieser Passkey unterstützt keine PRF-Verschlüsselung. Bitte den iCloud-Schlüsselbund verwenden oder den Token manuell eingeben.");return result;}
async function register(){
 check();const salt=bytes(32);
 const credential=await navigator.credentials.create({publicKey:{challenge:bytes(32),rp:{name:"RnB Reuncovered",id:location.hostname},user:{id:bytes(32),name:"rnb-personal-sync",displayName:"RnB Reuncovered – Git Sync"},pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],authenticatorSelection:{authenticatorAttachment:"platform",residentKey:"required",userVerification:"required"},timeout:60000,attestation:"none",extensions:{prf:{eval:{first:salt}}}}});
 if(!credential)throw Error("Kein Passkey erstellt.");
 const ext=credential.getClientExtensionResults()?.prf;if(!ext?.enabled&&!ext?.results?.first)throw Error("Der erstellte Passkey unterstützt keine PRF-Verschlüsselung.");
 return {id:b64(credential.rawId),salt:b64(salt),secret:ext.results?.first||null};
}
async function secretFor(id,salt){
 check();const credential=await navigator.credentials.get({publicKey:{challenge:bytes(32),rpId:location.hostname,allowCredentials:[{type:"public-key",id:unb64(id),transports:["internal","hybrid"]}],userVerification:"required",timeout:60000,extensions:{prf:{eval:{first:unb64(salt)}}}}});
 if(!credential||b64(credential.rawId)!==id)throw Error("Passkey stimmt nicht mit der gespeicherten Freigabe überein.");
 return output(credential);
}
async function aes(secret){if(!secret||secret.byteLength!==32)throw Error("Ungültiger Schlüssel.");return crypto.subtle.importKey("raw",secret,{name:"AES-GCM"},false,["encrypt","decrypt"]);}
async function seal(token,pending){
 if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw Error("Kein gültiger GitHub-Token verbunden.");
 const secret=pending.secret||await secretFor(pending.id,pending.salt);
 try{const key=await aes(secret),iv=bytes(12);const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad()},key,new TextEncoder().encode(token));
 localStorage.setItem(storageKey,JSON.stringify({version:1,id:pending.id,salt:pending.salt,iv:b64(iv),cipher:b64(cipher)}));}
 finally{new Uint8Array(secret).fill(0);pending.secret=null;}
}
async function unlock(){
 const v=load();if(!v)throw Error("Kein verschlüsselter Token gespeichert.");const secret=await secretFor(v.id,v.salt);
 try{const key=await aes(secret);const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(v.iv),additionalData:aad()},key,unb64(v.cipher));try{const token=new TextDecoder().decode(plain);if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw Error("Ungültiger gespeicherter Token.");return token;}finally{new Uint8Array(plain).fill(0);}}
 finally{new Uint8Array(secret).fill(0);}
}
root.RnbGitVault={supported,has:()=>!!load(),register,seal,unlock,forget};
})(window);
