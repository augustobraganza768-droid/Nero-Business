import {defineConfig,loadEnv} from 'vite';
import tailwindcss from '@tailwindcss/vite';
import {fileURLToPath} from 'node:url';
export default defineConfig(({mode})=>{
 const root=fileURLToPath(new URL('../../',import.meta.url));
 const env=loadEnv(mode,root,'GOOGLE_CLIENT_ID');
 return {plugins:[tailwindcss()],define:{__NERO_GOOGLE_CLIENT_ID__:JSON.stringify(env.GOOGLE_CLIENT_ID??'')},server:{host:'localhost',port:5173,strictPort:true}};
});
