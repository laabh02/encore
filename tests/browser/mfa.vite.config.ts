import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
export default defineConfig({root:fileURLToPath(new URL('.',import.meta.url)),plugins:[react()],resolve:{alias:[{find:/(?:\.\.\/)+lib\/client$/,replacement:fileURLToPath(new URL('./mfa-transport.ts',import.meta.url))}]},server:{host:'127.0.0.1',port:4176,strictPort:true,fs:{allow:[fileURLToPath(new URL('../..',import.meta.url))]}}});
