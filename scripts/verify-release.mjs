import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const flags=process.argv.slice(2);
if(flags.some(flag=>flag!=='--checks-only')){
 console.error('Usage: node scripts/verify-release.mjs [--checks-only]');
 process.exit(2);
}
const tests=readdirSync(new URL('../tests/',import.meta.url)).filter(name=>name.endsWith('.test.ts')).sort().map(name=>`tests/${name}`);
if(!tests.length)throw Error('No release tests were found.');
const steps=[
 ['Automated tests',['--experimental-strip-types','--test',...tests]],
 ['Type check',['node_modules/typescript/bin/tsc','--noEmit']],
 ...(!flags.includes('--checks-only')?[['Production build',['scripts/run-framework.mjs','build']]]:[]),
];
for(const [label,args] of steps){
 console.log(`\n${label}`);
 const result=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',shell:false});
 if(result.error){console.error(`${label} could not start: ${result.error.message}`);process.exit(1);}
 if(result.status!==0){console.error(`${label} failed. Release checks stopped.`);process.exit(result.status??1);}
}
console.log(flags.includes('--checks-only')?'\nTests and types passed. A production build is still required.':'\nRelease checks passed. This command does not publish the site.');
