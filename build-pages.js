'use strict';

const fs=require('node:fs');
const path=require('node:path');
const esbuild=require('esbuild');

async function build() {
  const output=path.join(__dirname,'docs');
  fs.mkdirSync(output,{recursive:true});
  const files=['index.html','style.css','app.js','card-template.js','gift-experience.js','invitation-pdf.js','logo.png','tarjeta-musicala.webp','regalo-abierto.webp'];
  for (const name of files) fs.copyFileSync(path.join(__dirname,'public',name),path.join(output,name));
  const indexPath=path.join(output,'index.html');
  const html=fs.readFileSync(indexPath,'utf8')
    .replace('<head>','<head><base href="./">')
    .replace(/(href|src)="\//g,'$1="')
    .replace('<script defer src="invitation-pdf.js">','<script defer src="pages-api.js"></script><script defer src="invitation-pdf.js">');
  fs.writeFileSync(indexPath,html);
  fs.copyFileSync(require.resolve('pdf-lib/dist/pdf-lib.min.js'),path.join(output,'pdf-lib.min.js'));
  await esbuild.build({entryPoints:[path.join(__dirname,'pages-api.js')],bundle:true,minify:true,platform:'browser',format:'iife',outfile:path.join(output,'pages-api.js')});
  fs.writeFileSync(path.join(output,'.nojekyll'),'');
  console.log('Sitio estático listo en docs/.');
}

build().catch(error=>{console.error(error);process.exitCode=1;});
