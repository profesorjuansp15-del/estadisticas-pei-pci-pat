let selected='inicial',token=sessionStorage.getItem('estadistica_session')||'',user=null,loaded='',heartbeat=null,opening=false;
function renderChoices(){ $('levelPicker').innerHTML=LEVELS.map(([k,n,d])=>`<button type="button" class="level-choice ${selected===k?'active':''}" aria-pressed="${selected===k}" data-level="${k}">${esc(n)}<small>${esc(d)}</small></button>`).join('');$('levelPicker').querySelectorAll('button').forEach(b=>b.onclick=()=>{selected=b.dataset.level;renderChoices()}) }
function renderTabs(){$('portalTabs').innerHTML=LEVELS.map(([k,n])=>`<button data-level="${k}" class="${loaded===k?'active':''}" ${user.levels.includes(k)?'':'disabled'}>${esc(n)}</button>`).join('');$('portalTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>openLevel(b.dataset.level));$('ieName').textContent=user.nombre;const logo=$('ieLogo');logo.hidden=!user.logo;if(user.logo)logo.src=user.logo}
async function mayLeave(){return cloudMayLeave()}
function showPortal(){$('loginView').hidden=true;$('portalView').hidden=false;renderTabs();clearInterval(heartbeat);heartbeat=setInterval(checkSession,90000)}
function releaseFrame(){cloudDispose();const f=$('systemFrame');try{f.contentWindow?.portalAllowLeave?.()}catch(e){}f.removeAttribute('srcdoc');f.src='about:blank';f.hidden=true}
function showLogin(msg){clearInterval(heartbeat);releaseFrame();loaded='';user=null;token='';sessionStorage.removeItem('estadistica_session');$('portalPlaceholder').hidden=false;$('portalView').hidden=true;$('loginView').hidden=false;showMessage('loginMessage',msg,!!msg)}
async function openLevel(level){
 if(opening||!user||!user.levels.includes(level)||level===loaded)return;
 opening=true;
 try{
  if(!await mayLeave())return;
  $('portalPlaceholder').hidden=false;$('systemFrame').hidden=true;$('portalStatus').textContent='Recuperando su avance de '+LEVEL_NAME[level]+'…';
  const [r,p]=await Promise.all([api('system',{level},token),api('progress_load',{level},token)]);
  user=r.user;try{$('systemFrame').contentWindow?.portalAllowLeave?.()}catch(e){}
  cloudPrepare(level,user,token,p.progress);loaded=level;$('systemFrame').srcdoc=cloudWrapHtml(r.html);$('systemFrame').hidden=false;$('portalPlaceholder').hidden=true;renderTabs();
 }catch(e){loaded='';releaseFrame();$('portalStatus').textContent=e.message;renderTabs()}finally{opening=false}
}
async function checkSession(){if(!token||!user)return;try{const r=await api('session',{},token);user=r.user;if(user.rol!=='IE')throw Error('Acceso institucional no válido.');if(loaded&&!user.levels.includes(loaded)){loaded='';releaseFrame();$('portalPlaceholder').hidden=false;$('portalStatus').textContent='Este nivel dejó de estar autorizado.'}else if(loaded)$('systemFrame').contentWindow.postMessage({type:'ESTADISTICAS_POLICY',user},location.origin);renderTabs()}catch(e){showLogin('La sesión no pudo ser validada. '+e.message)}}
$('loginForm').onsubmit=async e=>{e.preventDefault();const b=$('loginBtn');busy(b,true,'Verificando…');showMessage('loginMessage','');try{if(!window.ESTADISTICAS_CONFIG?.apiUrl)setApi($('apiInput').value);const r=await loginCredentials($('username').value,$('password').value);$('password').value='';if(r.user.rol==='ADMIN'){sessionStorage.setItem('estadistica_admin_session',r.token);location.href='admin.html';return}token=r.token;user=r.user;sessionStorage.setItem('estadistica_session',token);showPortal();if(user.levels.includes(selected))await openLevel(selected);else $('portalStatus').textContent='Seleccione uno de los niveles habilitados para su cuenta.'}catch(e){showMessage('loginMessage',e.message,true)}finally{busy(b,false)}};
$('logoutBtn').onclick=async()=>{if(!await mayLeave())return;try{await api('logout',{},token)}catch(e){}showLogin('')};
async function restorePortal(){if(!token)return;try{const r=await api('session',{},token);if(r.user.rol!=='IE')throw Error('Cuenta no institucional.');user=r.user;showPortal()}catch(e){showLogin(e.message)}}
apiSettings();renderChoices();restorePortal();
