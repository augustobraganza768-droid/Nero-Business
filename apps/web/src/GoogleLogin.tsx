import {useEffect,useRef,useState} from 'react';
declare const __NERO_GOOGLE_CLIENT_ID__: string;
type GIS={initialize:(options:{client_id:string;nonce:string;callback:(response:{credential:string})=>void;auto_select:boolean})=>void;renderButton:(element:HTMLElement,options:{theme:string;size:string;text:string})=>void};
const gis=()=> (window as Window & {google?:{accounts:{id:GIS}}}).google?.accounts.id;
let scriptPromise:Promise<GIS>|undefined;
function loadGoogle():Promise<GIS>{
  const ready=gis();if(ready)return Promise.resolve(ready);
  if(!scriptPromise)scriptPromise=new Promise<GIS>((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
    const timer=window.setTimeout(()=>{script.remove();reject(new Error('Google no respondió. Intenta nuevamente.'));},15000);
    script.onload=()=>{clearTimeout(timer);const id=gis();if(id)resolve(id);else{script.remove();reject(new Error('Google no está disponible.'));}};
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('No se pudo cargar Google.'));};document.head.appendChild(script);
  }).catch(e=>{scriptPromise=undefined;throw e;});
  return scriptPromise;
}
export function GoogleLogin({challenge,onCredential}:{challenge:()=>Promise<{nonce:string;expiresAt:string}>;onCredential:(credential:string)=>Promise<void>}){
  const mount=useRef<HTMLDivElement>(null),active=useRef(true),attempt=useRef(0),timer=useRef<number|undefined>(undefined);
  const [busy,B]=useState(false),[error,E]=useState(''),[ready,R]=useState(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;attempt.current++;clearTimeout(timer.current);};},[]);
  async function start(){
    const current=++attempt.current;const valid=()=>active.current&&attempt.current===current;
    B(true);E('');R(false);clearTimeout(timer.current);mount.current?.replaceChildren();
    try{
      const id=await loadGoogle();if(!valid())return;
      const c=await challenge();if(!valid()||!mount.current)return;
      let used=false;
      id.initialize({client_id:__NERO_GOOGLE_CLIENT_ID__,nonce:c.nonce,auto_select:false,callback:async response=>{
        if(!valid()||used)return;used=true;clearTimeout(timer.current);mount.current?.replaceChildren();R(false);B(true);
        try{await onCredential(response.credential);}catch(e){if(valid())E(e instanceof Error?e.message:'No se pudo iniciar sesión con Google.');}finally{if(valid())B(false);}
      }});
      id.renderButton(mount.current,{theme:'outline',size:'large',text:'continue_with'});R(true);
      timer.current=window.setTimeout(()=>{if(valid()){attempt.current++;mount.current?.replaceChildren();R(false);B(false);E('La solicitud expiró. Vuelve a preparar el acceso.');}},Math.max(0,new Date(c.expiresAt).getTime()-Date.now()));
    }catch(e){if(valid())E(e instanceof Error?e.message:'No se pudo preparar Google.');}finally{if(valid())B(false);}
  }
  if(!__NERO_GOOGLE_CLIENT_ID__)return <p>Google Login no está configurado.</p>;
  return <div style={{marginTop:16}}><button type="button" className="secondary" disabled={busy} onClick={()=>void start()}>{busy?'Procesando Google…':ready?'Renovar acceso con Google':'Preparar acceso con Google'}</button><div ref={mount} style={{marginTop:8}}/>{error&&<p role="alert" className="error">{error}</p>}</div>;
}
