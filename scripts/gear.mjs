// Bundle the two catalogue scripts for the remote browser. No local browser.
import {mkdir, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {build} from 'vite'

const output=process.argv[2]
if(!output)throw Error('Use npm run catalog to prepare the remote thumbnails.')
await mkdir(output,{recursive:true})
for (const [kind,input] of [['roster','scripts/roster-entry.ts'],['gear','scripts/gear-entry.mjs']]) {
  const bundle=await build({configFile:false,publicDir:false,logLevel:'error',build:{
    write:false,target:'es2022',rolldownOptions:{input,output:{format:'es',codeSplitting:false}}
  }})
  if(bundle.output.length!==1||bundle.output[0].type!=='chunk')throw Error('Unexpected catalogue bundle')
  await writeFile(path.join(output,kind+'.mjs'),bundle.output[0].code)
}
