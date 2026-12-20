const sessionLevelKey='estadistica_session_level';
let selected='inicial',activeLevel=sessionStorage.getItem(sessionLevelKey)||'',token=sessionStorage.getItem('estadistica_session')||'',user=null,loaded='',heartbeat=null,opening=false;
function renderChoices(){ $('levelPicker').innerHTML=LEVELS.map(([k,n,d])=>`<button type="button" class="level-choice ${selected===k?'active':''}" aria-pressed="${selected===k}" data-level="${k}">${esc(n)}<small>${esc(d)}</small></button>`).join('');$('levelPicker').querySelectorAll('button').forEach(b=>b.onclick=()=>{selected=b.dataset.level;renderChoices()}) }
function renderPortalHeader(){
 $('portalLevel').textContent='Nivel '+LEVEL_NAME[activeLevel];
 $('ieName').textContent=user.nombre;
 const logo=$('ieLogo');logo.hidden=!user.logo;if(user.logo)logo.src=user.logo;
}
async function mayLeave(){return cloudMayLeave()}
function showPortal(){$('loginView').hidden=true;$('portalView').hidden=false;renderPortalHeader();clearInterval(heartbeat);heartbeat=setInterval(checkSession,90000)}
function releaseFrame(){cloudDispose();const f=$('systemFrame');try{f.contentWindow?.portalAllowLeave?.()}catch(e){}f.removeAttribute('srcdoc');f.src='about:blank';f.hidden=true}
function showLogin(msg){clearInterval(heartbeat);releaseFrame();loaded='';user=null;token='';sessionStorage.removeItem('estadistica_session');sessionStorage.removeItem(sessionLevelKey);activeLevel='';$('portalPlaceholder').hidden=false;$('portalView').hidden=true;$('loginView').hidden=false;showMessage('loginMessage',msg,!!msg)}
async function openLevel(level){
 if(opening||!user||level!==activeLevel||!user.levels.includes(level)||level===loaded)return;
 opening=true;$('logoutBtn').disabled=true;
 const requestToken=token;
 try{
  if(!await mayLeave())return;
  $('portalPlaceholder').hidden=false;$('retryLevel').hidden=true;$('systemFrame').hidden=true;$('portalStatus').textContent='Recuperando su avance de '+LEVEL_NAME[level]+'…';
  const [r,p]=await Promise.all([api('system',{level},token),api('progress_load',{level},token)]);
  if(token!==requestToken||activeLevel!==level)return;
  user=r.user;try{$('systemFrame').contentWindow?.portalAllowLeave?.()}catch(e){}
  cloudPrepare(level,user,token,p.progress);loaded=level;$('systemFrame').srcdoc=cloudWrapHtml(r.html);$('systemFrame').hidden=false;$('portalPlaceholder').hidden=true;renderPortalHeader();
 }catch(e){if(token===requestToken&&activeLevel===level){loaded='';releaseFrame();$('portalStatus').textContent=e.message;$('retryLevel').hidden=false;renderPortalHeader()}}finally{opening=false;$('logoutBtn').disabled=false}
}
async function checkSession(){
 if(!token||!user)return;
 try{
  const r=await api('session',{},token);user=r.user;
  if(user.rol!=='IE'||!user.levels.includes(activeLevel))throw Error('Este nivel dejó de estar autorizado.');
  if(loaded)$('systemFrame').contentWindow.postMessage({type:'ESTADISTICAS_POLICY',user},location.origin);
  renderPortalHeader();
 }catch(e){showLogin('La sesión no pudo ser validada. '+e.message)}
}
$('loginForm').onsubmit=async e=>{
 e.preventDefault();
 const b=$('loginBtn'),requestedLevel=selected;
 busy(b,true,'Verificando…');showMessage('loginMessage','');
 $('levelPicker').querySelectorAll('button').forEach(button=>button.disabled=true);
 try{
  if(!window.ESTADISTICAS_CONFIG?.apiUrl)setApi($('apiInput').value);
  const r=await loginCredentials($('username').value,$('password').value);
  $('password').value='';
  if(r.user.rol==='ADMIN'){sessionStorage.setItem('estadistica_admin_session',r.token);location.href='admin.html';return}
  if(!r.user.levels.includes(requestedLevel)){
   await api('logout',{},r.token).catch(()=>{});
   throw Error('Su cuenta no tiene acceso al nivel '+LEVEL_NAME[requestedLevel]+'. Seleccione un nivel autorizado.');
  }
  token=r.token;user=r.user;activeLevel=requestedLevel;
  sessionStorage.setItem('estadistica_session',token);sessionStorage.setItem(sessionLevelKey,activeLevel);
  showPortal();await openLevel(activeLevel);
 }catch(e){showMessage('loginMessage',e.message,true)}
 finally{busy(b,false);$('levelPicker').querySelectorAll('button').forEach(button=>button.disabled=false)}
};
$('retryLevel').onclick=()=>openLevel(activeLevel);
$('logoutBtn').onclick=async()=>{
 if(!await mayLeave())return;
 try{await api('logout',{},token)}catch(e){}
 showLogin('');
};
async function restorePortal(){
 if(!token)return;
 if(!LEVEL_NAME[activeLevel]){
  const previousToken=token;showLogin('Seleccione el nivel e inicie sesión para continuar.');
  api('logout',{},previousToken).catch(()=>{});return;
 }
 try{
  const r=await api('session',{},token);
  if(r.user.rol!=='IE'||!r.user.levels.includes(activeLevel))throw Error('El nivel seleccionado ya no está autorizado.');
  user=r.user;selected=activeLevel;renderChoices();showPortal();await openLevel(activeLevel);
 }catch(e){showLogin(e.message)}
}
apiSettings();renderChoices();restorePortal();

