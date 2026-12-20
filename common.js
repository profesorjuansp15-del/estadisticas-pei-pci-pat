const $=id=>document.getElementById(id);
const LEVELS=[['inicial','Inicial','3, 4 y 5 años'],['primaria','Primaria','1.º a 6.º grado'],['secundaria','Secundaria','1.º a 5.º grado']];
const LEVEL_NAME=Object.fromEntries(LEVELS.map(l=>l.slice(0,2)));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const API_PREF='estadisticas_portal_api';
function apiUrl(){return String(window.ESTADISTICAS_CONFIG?.apiUrl||localStorage.getItem(API_PREF)||'').trim()}
function setApi(v){v=v.trim();if(!/^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/|macros\/)s\/[^/]+\/exec$/.test(v))throw Error('Ingrese la URL /exec de la aplicación web de Apps Script.');localStorage.setItem(API_PREF,v);return v}
function apiSettings(){const f=$('apiInput'),configured=!!window.ESTADISTICAS_CONFIG?.apiUrl;if(f){f.value=apiUrl();f.readOnly=configured}const p=$('apiSettings');if(p)p.open=!apiUrl()}
async function api(action,data={},token=''){
 const url=apiUrl();if(!url)throw Error('Configure la URL /exec del servidor independiente.');
 const options={method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,token,...data}),redirect:'follow',cache:'no-store'};
 // Los intentos de acceso no dejan el botón bloqueado si la red no responde.
 let timer,controller;
 const timeout=action==='challenge'||action==='login'?20000:action==='progress_load'||action==='progress_save'?45000:0;
 if(timeout){controller=new AbortController();options.signal=controller.signal;timer=setTimeout(()=>controller.abort(),timeout)}
 let response;
 try{response=await fetch(url,options)}catch(e){if(e.name==='AbortError')throw Error('El servidor está tardando demasiado. Intente nuevamente.');throw e}finally{clearTimeout(timer)}
 let result;try{result=await response.json()}catch(e){throw Error('El servidor no devolvió JSON. Revise la publicación de Apps Script.')}
 if(!result.ok)throw Error(result.error||'La operación no pudo completarse.');return result
}
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
function newSalt(){return hex(crypto.getRandomValues(new Uint8Array(16)))}
function newPassword(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%+-_';return Array.from(crypto.getRandomValues(new Uint8Array(22)),v=>alphabet[v%alphabet.length]).join('')}
async function derive(password,salt,iterations=210000){
 if(!crypto.subtle)throw Error('Use el portal mediante HTTPS para ingresar de forma segura.');
 if(!/^[0-9a-f]{32}$/i.test(salt))throw Error('Verificación de contraseña inválida.');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bytes=Uint8Array.from(salt.match(/../g),x=>parseInt(x,16));
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes,iterations,hash:'SHA-256'},key,256));
}
// Adelanta la petición de verificación mientras el usuario escribe la contraseña.
let pendingChallenge=null,challengeTimer=null;
const normalizedUser=value=>String(value||'').trim().toLowerCase();
function prepareChallenge(value){
 const username=normalizedUser(value);
 if(!/^[a-z0-9_.-]{3,64}$/.test(username)||!apiUrl())return null;
 if(pendingChallenge?.username===username&&Date.now()-pendingChallenge.started<120000)return pendingChallenge;
 const record={username,started:Date.now(),promise:null};
 record.promise=api('challenge',{usuario:username}).catch(error=>{if(pendingChallenge===record)pendingChallenge=null;throw error});
 record.promise.catch(()=>{});pendingChallenge=record;return record;
}
function warmLogin(){
 const username=$('username'),password=$('password');if(!username||!password)return;
 const warm=()=>{if(!$('loginBtn')?.disabled&&!$('loginView')?.hidden)prepareChallenge(username.value)};
 const schedule=()=>{clearTimeout(challengeTimer);challengeTimer=setTimeout(warm,260)};
 username.addEventListener('input',schedule);username.addEventListener('change',schedule);
 password.addEventListener('focus',warm);password.addEventListener('input',warm);
 // Algunos gestores de contraseñas completan los campos después de cargar la página.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)warm()});
 try{const last=sessionStorage.getItem('estadisticas_last_user');if(last&&!sessionStorage.getItem('estadistica_session')&&!sessionStorage.getItem('estadistica_admin_session'))prepareChallenge(last)}catch(e){}
 warm();for(const delay of [350,1000,2200])setTimeout(warm,delay);
}
async function loginCredentials(usuario,password){
 const username=normalizedUser(usuario);clearTimeout(challengeTimer);
 let prefetched=prepareChallenge(username);pendingChallenge=null;
 if(!prefetched)throw Error('Usuario o contraseña incorrectos.');
 let ch=await prefetched.promise,proof=await derive(password,ch.salt,ch.iterations),result;
 try{result=await api('login',{challenge:ch.challenge,proof})}catch(error){
  // El ticket puede desaparecer del caché de Google durante una espera prolongada.
  if(!String(error.message).includes('verificación caducó'))throw error;
  ch=await api('challenge',{usuario:username});proof=await derive(password,ch.salt,ch.iterations);result=await api('login',{challenge:ch.challenge,proof});
 }
 try{sessionStorage.setItem('estadisticas_last_user',username)}catch(e){}return result;
}
warmLogin();
function showMessage(id,text,error=false){const n=$(id);if(!n)return;n.textContent=text||'';n.classList.toggle('error',!!error);n.hidden=!text}
function busy(b,on,label='Procesando…'){if(on){b.dataset.old=b.textContent;b.textContent=label;b.disabled=true}else{b.textContent=b.dataset.old||b.textContent;b.disabled=false}}
function formatDate(v){if(!v)return '—';if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v.split('-').reverse().join('/');const d=new Date(v);return isNaN(d)?'—':d.toLocaleString('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'})}
async function logoData(file){if(!file||!file.type.startsWith('image/'))throw Error('Seleccione una imagen PNG, JPG o WebP.');if(file.size>12*1024*1024)throw Error('La imagen es demasiado grande.');const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,420/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/png')}finally{URL.revokeObjectURL(url)}}
