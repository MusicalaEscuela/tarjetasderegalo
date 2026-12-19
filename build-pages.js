'use strict';

const fs=require('node:fs');
const path=require('node:path');
const esbuild=require('esbuild');
const crypto=require('node:crypto');

async function build() {
  const firebase=process.argv.includes('--firebase');
  const output=path.join(__dirname,firebase?'firebase-dist':'docs');
  const entry=firebase?'crm-api.js':'pages-api.js';
  fs.mkdirSync(output,{recursive:true});
  const files=['index.html','style.css','app.js','card-template.js','gift-experience.js','invitation-pdf.js','logo.png','tarjeta-musicala.webp','regalo-abierto.webp'];
  for (const name of files) fs.copyFileSync(path.join(__dirname,'public',name),path.join(output,name));
  const indexPath=path.join(output,'index.html');
  const html=fs.readFileSync(indexPath,'utf8')
    .replace('href="/"','href="./"')
    .replace(/(href|src)="\//g,'$1="')
    .replace('<head>',firebase?'<head><base href="/">':'<head><base href="./">')
    .replace('<script defer src="invitation-pdf.js">','<script defer src="'+entry+'"></script><script defer src="invitation-pdf.js">');
  fs.copyFileSync(require.resolve('pdf-lib/dist/pdf-lib.min.js'),path.join(output,'pdf-lib.min.js'));
  await esbuild.build({entryPoints:[path.join(__dirname,entry)],bundle:true,minify:true,platform:'browser',format:'iife',outfile:path.join(output,entry)});
  const versioned=html.replace(/(href|src)="([^"?]+\.(?:js|css))"/g,(match,attribute,asset)=>{
    const version=crypto.createHash('sha256').update(fs.readFileSync(path.join(output,asset))).digest('hex').slice(0,12);
    return attribute+'="'+asset+'?v='+version+'"';
  });
  fs.writeFileSync(indexPath,versioned);
  fs.writeFileSync(path.join(output,'.nojekyll'),'');
  console.log('Sitio listo en '+path.basename(output)+'/.');
}

build().catch(error=>{console.error(error);process.exitCode=1;});
