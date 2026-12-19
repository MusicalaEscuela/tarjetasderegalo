const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
test('emisión, límites concurrentes, QR, redención, caducidad, persistencia y privacidad',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mus-reg-')),port=31478,base='http://localhost:'+port;
 let proc;
 async function start(){proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),PUBLIC_URL:base,DATA_DIR:dir,DEMO_MODE:'1',ADMIN_PASSWORD:'musicala-demo'},stdio:'pipe'});let ready=false;for(let i=0;i<50;i++){try{ready=(await fetch(base+'/api/config')).ok;if(ready)break}catch{}await new Promise(r=>setTimeout(r,100))}assert.ok(ready,'server starts')}
 async function stop(){if(proc&&!proc.killed){const p=proc;proc=null;p.kill();await new Promise(r=>p.on('close',r))}}
 try{
 await start();
 const call=async(route,b,token)=>{const r=await fetch(base+'/api'+route,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(b===undefined?{}:{body:JSON.stringify(b)})});return [r.status,await r.json()]};
 assert.equal((await call('/admin/gifts'))[0],401);
 assert.equal((await call('/admin/login',{password:'incorrecta'}))[0],401);
 const [,session]=await call('/admin/login',{password:'musicala-demo'});
 const message='Ma, te amo. ❤️\n¡Feliz Navidad! 🎄🎁';
 assert.equal((await call('/invitations',{text:message}))[0],401);
 const [inviteStatus,invite]=await call('/invitations',{text:message},session.token);
 assert.equal(inviteStatus,201);
 assert.ok(invite.qr.startsWith('data:image/png;base64,'));
 assert.equal((await call('/invitation/'+invite.url.split('/').pop()))[1].text,message);
 assert.equal((await fetch(invite.url)).status,200);
 assert.equal((await fetch(base+'/pdf-lib.min.js')).status,200);
 assert.equal((await fetch(base+'/regalo-abierto.webp')).status,200);
 const [draftStatus,draft]=await call('/admin/create',{product:'Regalo de arte',benefit:'Una experiencia artística',sender:'Familia',text:message},session.token);
 assert.equal(draftStatus,201);
 assert.equal((await call('/studio/open',{code:draft.code}))[1].chosenText,message);
 const [fixedStatus,fixed]=await call('/studio/finalize',{code:draft.code,text:message});
 assert.equal(fixedStatus,200);
 assert.equal(fixed.chosenImage,'/tarjeta-musicala.webp');
 assert.equal((await call('/gift/'+draft.gift.split('/').pop()))[1].text,message);
 assert.equal((await fetch(base+'/tarjeta-musicala.webp')).status,200);
 assert.equal((await call('/admin/create',{product:'Bono',benefit:'Clase',sender:'A',expires:'2021-01-01'},session.token))[0],400);
 const [created,g]=await call('/admin/create',{product:'4 clases de piano',benefit:'4 sesiones en sede',terms:'Con reserva previa',sender:'Camila'},session.token);assert.equal(created,201);
 const code=g.code;
 assert.equal((await call('/studio/open',{code:'invalid'}))[0],404);
 const images=await Promise.all(Array.from({length:5},()=>call('/studio/image',{code,prompt:'Piano de colores'})));
 assert.equal(images.filter(v=>v[0]===200).length,3);assert.equal(images.filter(v=>v[0]===429).length,2);
 for(let i=0;i<3;i++)assert.equal((await call('/studio/text',{code,prompt:'Feliz cumpleaños'}))[0],200);
 assert.equal((await call('/studio/text',{code,prompt:'otra'}))[0],429);
 const [,s]=await call('/studio/open',{code});assert.equal(s.imageTries,3);assert.equal(s.textTries,3);
 assert.equal((await call('/gift/'+g.gift.split('/').pop()))[0],404);
 assert.equal((await call('/studio/finalize',{code,recipient:'Sofía',sender:'Camila',text:'¡Disfruta el arte!',image:'/fake.png',color:'#CE0071'}))[0],400);
 const [done]=await call('/studio/finalize',{code,recipient:'Sofía',sender:'Camila',text:'¡Disfruta el arte!',image:s.images[0],color:'#CE0071'});assert.equal(done,200);
 const [,qr]=await call('/studio/qr',{code});assert.ok(qr.qr.startsWith('data:image/png;base64,'));
 const [,gift]=await call('/gift/'+g.gift.split('/').pop());assert.equal(gift.recipient,'Sofía');assert.equal(gift.code,undefined);assert.equal(gift.status,'finalized');assert.equal(gift.terms,'Con reserva previa');
 assert.equal((await call('/studio/finalize',{code}))[0],409);
 assert.equal((await call('/admin/status',{id:g.id,status:'redeemed'},session.token))[0],200);
 assert.equal((await call('/admin/status',{id:g.id,status:'redeemed'},session.token))[0],409);
 assert.equal((await call('/gift/'+g.gift.split('/').pop()))[1].status,'redeemed');
 const img=await fetch(base+s.images[0]);assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/png');
 await stop();await start();const [,after]=await call('/studio/open',{code});assert.equal(after.imageTries,3);assert.equal(after.status,'redeemed');
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true})}
});
