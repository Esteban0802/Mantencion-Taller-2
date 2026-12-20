// Captura las interfaces reales con un origen de datos ficticio, aislado y de solo lectura.
// No utiliza credenciales, cuentas ni conexiones de Firebase.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.VECTARIA_PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'img/corporativa');
const base={empresaId:'empresa-demo',sucursalId:'sucursal-demo',activo:true},now=Date.now(),monday=new Date();monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
const dia=n=>{const d=new Date(monday);d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);};
const empresa={nombre:'Empresa Demostración',activa:true,modulos:{inventario:true,programacion:true,sheq:true,ordenesServicio:true,checklists:true,aprobaciones:true},storageCuotaVersion:1,maxStorageGB:25,storageUsadoBytes:0},sucursal={empresaId:base.empresaId,nombre:'Sucursal Demostración',activa:true};
const users=[['tecnico-1','Técnico Demo 01','tecnico'],['tecnico-2','Técnico Demo 02','tecnico'],['tecnico-3','Técnico Demo 03','tecnico'],['tecnico-4','Técnico Demo 04','tecnico'],['jefe','Jefe de Taller Demo','jefe_taller'],['bodega','Bodega Demo','bodeguero'],['sheq','SHEQ Demo','sheq'],['planificador','Planificación Demo','planificador']].map(([id,nombre,rol])=>({id,uid:id,nombre,nombreCompleto:nombre,rol,...base,correo:id+'@example.test'}));
const datos={'empresas/empresa-demo':empresa,'sucursales/sucursal-demo':sucursal,...Object.fromEntries(users.map(u=>['usuarios/'+u.id,u]))};
const etapas=['Ingreso','Evaluación','Mantención','Pruebas','Entrega'];
for(let n=1;n<=4;n++){const ot={...base,os:'DEMO-OT-00'+n,cliente:['Cliente Demo Norte','Cliente Demo Centro','Cliente Demo Sur','Cliente Demo Norte'][n-1],equipo:['Compresor GX11','Compresor GA30','Secador FD50','Compresor GX7'][n-1],serie:'DEMO-'+n,flujoVersion:2,cerrada:false,creadoPor:'jefe',estado:'EN_PROCESO',etapaActualNombre:etapas[n-1],etapaActualId:'e_'+(n-1),fechaCreacion:{__ts:now-n*86400000},fechaActualizacion:{__ts:now-n*3600000},etapasPersonalizadas:etapas.map((nombre,i)=>({id:'e_'+i,nombre,completada:i<n-1,items:[{texto:'Revisión del equipo',ok:i<n-1,fotos:[],comentarios:[]}]}))};datos['ots/ot-demo-'+n]=ot;datos['otsResumen/ot-demo-'+n]=ot;}
for(let n=1;n<=3;n++){const items=[{id:'filtro',np:'FIL-001',descripcion:'Filtro de aceite',cantidad:5,recibido:n===3?0:5,retirado:n===1?2:0,devueltoUtilizable:0,devueltoDanado:0},{id:'kit',np:'KIT-100',descripcion:'Kit de mantención',cantidad:2,recibido:n===3?0:2,retirado:0,devueltoUtilizable:0,devueltoDanado:0}];datos['inventarioServicio/os-demo-'+n]={...base,os:'DEMO-SRV-00'+n,cliente:['Cliente Demo Norte','Cliente Demo Centro','Cliente Demo Sur'][n-1],equipo:['Compresor GA30','Compresor GX11','Secador FD50'][n-1],serie:'DEMO-SRV-'+n,ubicacion:'Estante '+['A','B','C'][n-1]+' / Nivel 1',items,esperado:7,recibido:n===3?0:7,retirado:n===1?2:0,disponible:n===3?0:n===1?5:7,estado:n===3?'Pendiente de recepción':n===1?'Retiro parcial':'Disponible',fechaIngreso:now-n*86400000,fechaActualizacion:now-n*3600000,creadoPor:'bodega',version:1,ultimoRetiraNombre:n===1?'Técnico Demo 01':''};}
datos['sheqContratos/faena-demo']={...base,cliente:'Cliente Demo Norte',ubicacion:'Faena Demostración',fechaInicio:'2026-01-01',fechaTermino:'2027-12-31',requisitosPersonal:['Cédula de identidad','Contrato de Trabajo','Examen ocupacional'],requisitosVehiculos:['SOAP'],usuariosIds:users.filter(u=>u.rol==='tecnico').map(u=>u.id),personalIds:users.filter(u=>u.rol==='tecnico').map(u=>u.id),vehiculosIds:['vehiculo-demo']};
datos['sheqVehiculos/vehiculo-demo']={...base,patente:'DEMO01',marca:'Vehículo',modelo:'Demostración',tipo:'Camioneta',contratosIds:['faena-demo']};
for(const [i,u]of users.filter(u=>u.rol==='tecnico').entries())for(const [j,tipoDocumento]of ['Cédula de identidad','Contrato de Trabajo','Examen ocupacional'].entries())datos['sheqDocumentos/doc-'+i+'-'+j]={...base,entidadTipo:'persona',entidadId:u.id,contratoId:'faena-demo',tipoDocumento,validacionExplicita:true,estado:i===2&&j===2?'pendiente':'aprobado',fechaEmision:'2026-01-01',fechaVencimiento:'2027-12-31',historial:[]};
for(let n=0;n<7;n++){const a={...base,fecha:dia(n%5),semanaInicio:dia(0),grupo:'tecnico',tipo:n%3?'terreno':'interno',cliente:['Cliente Demo Norte','Cliente Demo Centro','Cliente Demo Sur'][n%3],equipo:'Compresor de demostración',os:'DEMO-SRV-00'+(n+1),actividad:n%3?'Servicio preventivo':'Mantención en Taller',descripcion:'Trabajo de demostración',usuarioIds:['tecnico-'+(n%4+1)],tecnicoIds:['tecnico-'+(n%4+1)],supervisorIds:[],sheqIds:[],estado:'publicada',ubicacion:n%3?'Faena Demostración':'Taller',horaInicio:'08:00',horaFin:'17:00'};datos['programaciones/asignacion-'+n]=a;}
datos['programacionSemanas/semana-demo']={...base,semanaInicio:dia(0),estado:'publicada',snapshotPublicado:Object.entries(datos).filter(([p])=>p.startsWith('programaciones/')).map(([id,d])=>({id:id.split('/')[1],...d})),turnosEmergenciaIds:[]};

const sdk=`
const D=window.__demoDatos;
export class Timestamp{constructor(ms){this.ms=ms;this.seconds=Math.floor(ms/1000);this.nanoseconds=0;}toDate(){return new Date(this.ms)}toMillis(){return this.ms}static fromMillis(ms){return new Timestamp(ms)}static fromDate(d){return new Timestamp(d.getTime())}static now(){return new Timestamp(Date.now())}}
const hydrate=v=>v&&typeof v==='object'?(v.__ts?Timestamp.fromMillis(v.__ts):Array.isArray(v)?v.map(hydrate):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,hydrate(x)]))):v;
export const collection=(base,...p)=>({path:[base.path,...p].filter(Boolean).join('/')}),doc=(base,...p)=>({path:[base.path,...p].filter(Boolean).join('/')}),where=(field,op,value)=>({type:'where',field,op,value}),orderBy=(field,direction='asc')=>({type:'order',field,direction}),limit=n=>({type:'limit',n}),startAfter=d=>({type:'cursor',id:d.id}),query=(c,...f)=>({...c,filters:[...(c.filters||[]),...f]});
const val=v=>v?.__ts||v?.toMillis?.()||v;
const snapshot=(p,d)=>({id:p.split('/').at(-1),ref:{path:p},exists:()=>d!==undefined,data:()=>hydrate(structuredClone(d))});
export const getDoc=async r=>snapshot(r.path,D[r.path]);
export async function getDocs(q){let a=Object.entries(D).filter(([p])=>p.startsWith(q.path+'/')&&p.split('/').length===q.path.split('/').length+1);for(const f of q.filters||[]){if(f.type==='where')a=a.filter(([,d])=>{const x=val(d[f.field]),v=val(f.value);return f.op==='=='?x===v:f.op==='>='?x>=v:f.op==='<='?x<=v:f.op==='>'?x>v:f.op==='<'?x<v:f.op==='in'?v.includes(x):f.op==='array-contains'?x?.includes(v):true;});if(f.type==='order')a.sort((a,b)=>{const x=f.field==='__name__'?a[0]:val(a[1][f.field]),y=f.field==='__name__'?b[0]:val(b[1][f.field]);return(x<y?-1:x>y?1:0)*(f.direction==='desc'?-1:1);});if(f.type==='cursor'){const i=a.findIndex(([p])=>p.split('/').at(-1)===f.id);a=a.slice(i+1);}if(f.type==='limit')a=a.slice(0,f.n);}const docs=a.map(([p,d])=>snapshot(p,d));return{docs,size:docs.length,empty:!docs.length,forEach:f=>docs.forEach(f)};}
export const getCountFromServer=async q=>({data:()=>({count:Object.keys(D).filter(p=>p.startsWith(q.path+'/')&&p.split('/').length===2).length})});
export const onSnapshot=(q,fn)=>{setTimeout(()=>getDocs(q).then(fn),0);return()=>{}};
const blocked=()=>{throw Error('Captura de demostración: escrituras bloqueadas')};export const addDoc=blocked,setDoc=blocked,updateDoc=blocked,deleteDoc=blocked;export const serverTimestamp=()=>Timestamp.now(),deleteField=()=>null;export const writeBatch=()=>({set:blocked,update:blocked,delete:blocked,commit:blocked});
`;
async function main(){await fs.mkdir(out,{recursive:true});const browser=await chromium.launch({channel:'msedge',headless:true});try{
 for(const [key,file,rol]of [['taller','ordenes.html','jefe_taller'],['bodega','inventario.html','bodeguero'],['sheq','sheq.html','sheq'],['programacion','programacion.html','planificador']]){
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,reducedMotion:'reduce'}),errors=[],external=[];
  const usuario=users.find(u=>u.rol===rol);await page.addInitScript(({datos,usuario,empresa})=>{window.__demoDatos=datos;window.__demoUsuario=usuario;window.__demoEmpresa=empresa;localStorage.setItem('usuarioActivo',JSON.stringify(usuario));localStorage.setItem('empresaActiva',JSON.stringify(empresa));},{datos,usuario,empresa});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{const u=new URL(route.request().url());let body,type='text/javascript';
   if(u.pathname.endsWith('/js/firebase-config.js'))body='export const app={},db={},storage={},firebaseConfig={},auth={currentUser:{uid:window.__demoUsuario.uid},authStateReady:async()=>{}};';
   else if(u.pathname.endsWith('/js/session.js'))body='export const protegerPagina=()=>window.__demoUsuario,cerrarSesion=()=>{},reautenticarAccionCritica=async()=>false,leerEmpresaInicial=async()=>({id:"empresa-demo",exists:()=>true,data:()=>window.__demoEmpresa});';
   else if(u.pathname.endsWith('firebase-firestore.js'))body=sdk;
   else if(u.pathname.endsWith('firebase-functions.js'))body='export const getFunctions=()=>({}),httpsCallable=(_,name)=>async()=>{throw Error("Llamada no permitida en captura: "+name)};';
   else if(u.pathname.endsWith('firebase-storage.js'))body='export const ref=(_,p)=>({fullPath:p}),getDownloadURL=async()=>"",uploadBytes=async()=>{throw Error("Escritura no permitida")},deleteObject=async()=>{throw Error("Escritura no permitida")};';
   else if(u.hostname==='captura.vectaria.test'){const p=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!p.startsWith(root+path.sep))return route.abort();try{body=await fs.readFile(p);type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'}[path.extname(p)]||'application/octet-stream';}catch{return route.fulfill({status:404,body:'No encontrado'});}}
   else{external.push(u.origin+u.pathname);return route.abort();}
   await route.fulfill({body,contentType:type});
  });
  await page.goto('http://captura.vectaria.test/'+file);await page.waitForTimeout(1200);
  if(key==='bodega'){await page.getByRole('tab',{name:'Servicio',exact:true}).click();await page.getByRole('heading',{name:'DEMO-SRV-001',exact:true}).waitFor();}
  if(key==='sheq'){const avisos=page.locator('dialog[open]');if(await avisos.count())await page.keyboard.press('Escape');await page.locator('[data-vista=personal]').click();await page.locator('#tablaPersonalSheq').getByText('Técnico Demo 01',{exact:true}).waitFor();}
  await page.waitForTimeout(300);
  const texto=await page.locator('body').innerText();await fs.writeFile(path.join(root,'tmp/captura-'+key+'.txt'),texto);
  await page.screenshot({path:path.join(out,key+'.jpg'),type:'jpeg',quality:90,...(key==='programacion'?{clip:{x:0,y:0,width:1440,height:850}}:{})});
  if(errors.length||external.length){console.log(key,{errors,external,final: texto.slice(-400)});throw Error('La captura no terminó sin errores: '+key);}
  assert(texto.includes('Demo')||texto.includes('Demostración'),'No aparecen datos ficticios en '+key);console.log('Captura real con datos ficticios: '+key);await page.close();
 }
 }finally{await browser.close();}}
main().catch(e=>{console.error(e);process.exitCode=1;});
