let cloudCurrent=null;
const cloudDelay=1500;
function cloudKey(ctx){return 'estadisticas_cloud_'+ctx.id+'_'+ctx.level}
function cloudAuto(ctx){return !!ctx.w?.document.getElementById('officeAuto')?.checked}
function cloudText(ctx){return JSON.stringify(ctx.w.respaldo())}
async function cloudHash(text){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
function cloudMeta(ctx){try{return JSON.parse(localStorage.getItem(cloudKey(ctx))||'null')}catch(e){return null}}
async function cloudRemember(ctx,text){try{localStorage.setItem(cloudKey(ctx),JSON.stringify({revision:ctx.revision,hash:await cloudHash(text)}))}catch(e){}}
function cloudStatus(ctx,message){if(ctx.status){ctx.status.textContent=message;ctx.status.title=message}}
function cloudTime(value){return value?new Date(value).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):''}
function cloudReadyStatus(ctx){cloudStatus(ctx,ctx.conflict?'Nube: conflicto de versiones':ctx.dirty?'Nube: cambios pendientes':!cloudAuto(ctx)?'Nube: autoguardado inactivo':ctx.updated?'Nube: guardado '+cloudTime(ctx.updated):'Nube: listo para guardar')}
function cloudPrepare(level,user,session,progress){
 cloudDispose();cloudCurrent={level,id:user.id,token:session,revision:progress.revision,updated:progress.updated,remote:progress.state,w:null,initializing:true,dirty:false,job:null,retry:null,timer:null,conflict:null,last:'',status:null};
}
function cloudDispose(){if(cloudCurrent){clearTimeout(cloudCurrent.timer);cloudCurrent=null}}
function cloudWrapHtml(html){const needle='officeInit();',pos=html.lastIndexOf(needle);if(pos<0)throw Error('El sistema no es compatible con el guardado en nube.');return html.slice(0,pos)+'window.parent.cloudStart(window);'+html.slice(pos+needle.length)}
function cloudToolbar(ctx){
 const doc=ctx.w.document,info=doc.getElementById('officeInfo');if(!info)return;
 const status=doc.createElement('span');status.style.cssText='display:block;color:#116b43;font-weight:700;font-size:11px';status.setAttribute('aria-live','polite');info.append(status);ctx.status=status;
 const button=doc.createElement('button');button.type='button';button.textContent='Guardar en nube';button.title='Guardar el avance con su cuenta para continuar en otro equipo';button.style.cssText='font-size:11px;padding:4px 8px;margin-top:4px';button.onclick=()=>cloudFlush(ctx,true);info.append(button);
 const actions=doc.createElement('span');actions.style.cssText='display:none;gap:5px;flex-wrap:wrap';actions.hidden=true;
 const current=doc.createElement('button');current.type='button';current.textContent='Usar versión de nube';current.onclick=()=>cloudResolve(ctx,true);
 const local=doc.createElement('button');local.type='button';local.textContent='Guardar versión de este equipo';local.onclick=()=>cloudResolve(ctx,false);
 actions.append(current,local);info.append(actions);ctx.actions=actions;
}
function cloudConflict(ctx,progress){ctx.conflict=progress;ctx.dirty=true;ctx.retry=null;if(ctx.actions){ctx.actions.hidden=false;ctx.actions.style.display='flex'}cloudStatus(ctx,'Nube: otro equipo tiene cambios. Elija la versión que desea continuar.');}
function cloudLocalCopy(ctx){
 const text=cloudText(ctx);try{localStorage.setItem(cloudKey(ctx)+'_conflicto',text)}catch(e){ctx.w.descargar('respaldo_conflicto_'+ctx.level+'.json','application/json',text)}
}
async function cloudUseRemote(ctx,progress){
 ctx.w.officeApplyState(ctx.w.officeReadState(progress.state));ctx.w.saveNow();ctx.revision=progress.revision;ctx.updated=progress.updated;ctx.last=cloudText(ctx);ctx.dirty=false;ctx.retry=null;ctx.conflict=null;if(ctx.actions){ctx.actions.hidden=true;ctx.actions.style.display='none'}await cloudRemember(ctx,ctx.last);cloudReadyStatus(ctx);
}
async function cloudResolve(ctx,useRemote){
 if(!ctx.conflict||ctx.job)return;
 const remote=ctx.conflict;
 if(useRemote){if(!ctx.w.confirm('¿Abrir el avance guardado en la nube? Se conservará una copia de los cambios de este equipo.'))return;cloudLocalCopy(ctx);ctx.initializing=true;try{await cloudUseRemote(ctx,remote)}catch(e){cloudStatus(ctx,'No se pudo abrir el avance: '+e.message)}finally{ctx.initializing=false}}
 else{if(!ctx.w.confirm('¿Guardar el avance de este equipo y sustituir la versión de nube?'))return;ctx.revision=remote.revision;ctx.updated=remote.updated;ctx.conflict=null;ctx.retry=null;ctx.actions.hidden=true;ctx.actions.style.display='none';ctx.dirty=true;await cloudFlush(ctx,true)}
}
function cloudSchedule(ctx){
 if(ctx!==cloudCurrent||ctx.initializing)return;ctx.dirty=true;cloudReadyStatus(ctx);
 clearTimeout(ctx.timer);if(cloudAuto(ctx)&&!ctx.conflict)ctx.timer=setTimeout(()=>cloudFlush(ctx),cloudDelay);
}
async function cloudStart(w){
 const ctx=cloudCurrent;if(!ctx||w!==$('systemFrame').contentWindow)return;ctx.w=w;
 // Espera primero la recuperación local de Office y solo después decide qué versión abrir.
 w.document.body.inert=true;cloudToolbar(ctx);cloudStatus(ctx,'Nube: recuperando su avance…');
 try{
  await w.officeInit();
  if(typeof w.portalAllowLeave==='function')w.portalAllowLeave();
  let localExists=false;try{localExists=!!localStorage.getItem('estadistica_portal_'+ctx.level+'_'+ctx.id)||!!await w.officeDBRead()}catch(e){}
  const local=cloudText(ctx),meta=cloudMeta(ctx),digest=await cloudHash(local);
  const localUnchanged=!!meta&&meta.hash===digest;
  if(ctx.remote!==null){
   const progress={revision:ctx.revision,updated:ctx.updated,state:ctx.remote};
   if(!localExists||localUnchanged||local===ctx.remote){await cloudUseRemote(ctx,progress)}
   else if(meta&&meta.revision===ctx.revision){ctx.last=ctx.remote;ctx.dirty=true}
   else{let hasData=false;try{const state=JSON.parse(local);hasData=Object.values(state.data||{}).some(rows=>Array.isArray(rows)&&rows.some(e=>e.nombre?.trim()||e.n?.some(Boolean)))}catch(e){}
    if(!hasData&&!meta)await cloudUseRemote(ctx,progress);else{ctx.last=ctx.remote;cloudConflict(ctx,progress)}}
  }else{ctx.last=local;if(localExists){ctx.last='';ctx.dirty=true}}
  const originalSave=w.save,originalBackup=w.officeBackup,originalToggle=w.officeToggle;
  w.save=function(){const result=originalSave.apply(this,arguments);cloudSchedule(ctx);return result};
  w.officeBackup=function(){const result=originalBackup.apply(this,arguments);cloudSchedule(ctx);return result};
  w.officeToggle=function(enabled){const result=originalToggle.apply(this,arguments);if(enabled)cloudSchedule(ctx);else{clearTimeout(ctx.timer);cloudReadyStatus(ctx)}return result};
  ctx.initializing=false;cloudReadyStatus(ctx);if(ctx.dirty&&cloudAuto(ctx)&&!ctx.conflict)cloudSchedule(ctx);
 }catch(e){ctx.initializing=false;ctx.conflict={revision:ctx.revision,updated:ctx.updated,state:ctx.remote};cloudStatus(ctx,'Nube: no se pudo recuperar el avance. Vuelva a abrir el nivel.');}
 finally{w.document.body.inert=false}
}
async function cloudFlush(ctx=cloudCurrent,force=false){
 if(!ctx||ctx!==cloudCurrent||ctx.initializing||ctx.conflict||!ctx.w)return false;
 clearTimeout(ctx.timer);ctx.timer=null;
 if(ctx.job){await ctx.job;return cloudFlush(ctx,force)}
 if(!force&&!cloudAuto(ctx)){cloudReadyStatus(ctx);return !ctx.dirty}
 const text=cloudText(ctx);
 if(text===ctx.last&&!ctx.retry){ctx.dirty=false;cloudReadyStatus(ctx);return true}
 const request=ctx.retry||{state:text,revision:ctx.revision,requestId:crypto.randomUUID()};ctx.retry=request;cloudStatus(ctx,'Nube: guardando avance…');
 ctx.job=(async()=>{
  try{
   const r=await api('progress_save',{level:ctx.level,...request},ctx.token);
   if(r.conflict){cloudConflict(ctx,r.progress);return false}
   ctx.revision=r.revision;ctx.updated=r.updated;ctx.last=request.state;ctx.retry=null;await cloudRemember(ctx,ctx.last);ctx.dirty=cloudText(ctx)!==ctx.last;cloudReadyStatus(ctx);return true;
  }catch(e){ctx.dirty=true;cloudStatus(ctx,'Nube: pendiente. '+e.message+' Se mantiene respaldo local.');return false}
 })();
 let result;try{result=await ctx.job}finally{ctx.job=null}
 if(result&&ctx.dirty&&ctx===cloudCurrent&&cloudAuto(ctx))cloudSchedule(ctx);
 else if(!result&&!ctx.conflict&&ctx===cloudCurrent&&cloudAuto(ctx)){ctx.timer=setTimeout(()=>cloudFlush(ctx),12000)}
 return result;
}
async function cloudMayLeave(){
 const ctx=cloudCurrent;if(!ctx||!ctx.w)return true;if(ctx.initializing)return false;
 try{ctx.w.officeCommitInput()}catch(e){}
 if(ctx.conflict)return ctx.w.confirm('Hay un conflicto pendiente. El avance de este equipo conserva su respaldo local. ¿Salir de este nivel?');
 if(cloudText(ctx)===ctx.last&&!ctx.retry)return true;
 if(!cloudAuto(ctx)&&!ctx.w.confirm('El autoguardado está inactivo. ¿Guardar en la nube antes de salir?'))return false;
 let ok=await cloudFlush(ctx,true);if(ok&&cloudText(ctx)!==ctx.last)ok=await cloudFlush(ctx,true);if(ok&&cloudText(ctx)===ctx.last)return true;
 return ctx.w.confirm('No se pudo terminar el guardado en la nube. ¿Salir conservando el respaldo de este navegador?');
}
window.addEventListener('beforeunload',event=>{const ctx=cloudCurrent;if(!ctx||!ctx.w)return;try{ctx.w.officeCommitInput();if(ctx.initializing||ctx.job||ctx.conflict||cloudText(ctx)!==ctx.last){event.preventDefault();event.returnValue=''}}catch(e){}});
window.addEventListener('online',()=>{if(cloudCurrent?.dirty&&cloudAuto(cloudCurrent))cloudSchedule(cloudCurrent)});
