'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {DatabaseSync}=require('node:sqlite');
const QRCode=require('qrcode');
const PORT=Number(process.env.PORT||3000),BASE=(process.env.PUBLIC_URL||'http://localhost:'+PORT).replace(/\/+$/,'');
const DEMO=process.env.DEMO_MODE==='1', PASSWORD=process.env.ADMIN_PASSWORD||(DEMO?'musicala-demo':'');
const AI=process.env.OPENAI_API_KEY||'', DATA=path.resolve(process.env.DATA_DIR||'data'), PUBLIC=path.join(__dirname,'public');
const CARD_IMAGE='/tarjeta-musicala.webp', CARD_COLOR='#220A63';
const PALETTES=['#0C41C4','#CE0071','#680DBF','#220A63','#007E89','#B85B3B'];
if(!PASSWORD||(!DEMO&&(PASSWORD.length<12||PASSWORD.startsWith('CAMBIAR')||PASSWORD==='musicala-demo')))throw Error('Configura ADMIN_PASSWORD: una contraseña propia de mínimo 12 caracteres.');
if(!/^https?:\/\/[^/]+$/i.test(BASE))throw Error('PUBLIC_URL debe ser el origen público, sin ruta.');
if(!DEMO&&!BASE.startsWith('https://'))throw Error('Producción requiere PUBLIC_URL con HTTPS.');
fs.mkdirSync(path.join(DATA,'images'),{recursive:true});
const db=new DatabaseSync(path.join(DATA,'musicala.sqlite'));
db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS gifts (id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, token TEXT UNIQUE NOT NULL, product TEXT NOT NULL, benefit TEXT NOT NULL, terms TEXT NOT NULL DEFAULT '', sender TEXT NOT NULL, recipient TEXT NOT NULL, expires TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL, imageTries INTEGER NOT NULL DEFAULT 0, textTries INTEGER NOT NULL DEFAULT 0, images TEXT NOT NULL DEFAULT '[]', texts TEXT NOT NULL DEFAULT '[]', chosenImage TEXT NOT NULL DEFAULT '', chosenText TEXT NOT NULL DEFAULT '', color TEXT NOT NULL, changedAt TEXT); CREATE TABLE IF NOT EXISTS sessions (tokenHash TEXT PRIMARY KEY, expires INTEGER NOT NULL);");
db.exec('CREATE TABLE IF NOT EXISTS invitations (token TEXT PRIMARY KEY, text TEXT NOT NULL, created TEXT NOT NULL)');
const random=(len=18)=>crypto.randomBytes(len).toString('base64url'),date=()=>new Date().toISOString();
const sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const equal=(a,b)=>crypto.timingSafeEqual(Buffer.from(sha(a),'hex'),Buffer.from(sha(b),'hex'));
const get=id=>db.prepare('SELECT * FROM gifts WHERE id=?').get(id);
const clean=(x,n=200)=>String(x||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n);
function dedication(value){return String(value||'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,' ').trim()}
function fail(status,message){throw Object.assign(new Error(message),{status})}
function expiry(g){return !!(g.expires&&Date.now()>new Date(g.expires+'T23:59:59-05:00').getTime())}
function state(g){return ['redeemed','void'].includes(g.status)?g.status:expiry(g)?'expired':g.status}
function urls(g){return {studio:BASE+'/?code='+encodeURIComponent(g.code),gift:BASE+'/regalo/'+g.token}}
function view(g){const {token,...rest}=g;return {...rest,status:state(g),images:JSON.parse(g.images),texts:JSON.parse(g.texts),...urls(g)}}
function publicView(g){return {ref:g.id,product:g.product,benefit:g.benefit,terms:g.terms,expires:g.expires,recipient:g.recipient,sender:g.sender,text:g.chosenText,image:g.chosenImage==='/tarjeta-musicala.png'?CARD_IMAGE:g.chosenImage,color:g.color,status:state(g),url:urls(g).gift}}
const rates=new Map();
function limit(key,max,window=60000){const now=Date.now();let r=rates.get(key);if(!r||r.until<now)r={n:0,until:now+window};r.n++;rates.set(key,r);if(rates.size>10000)for(const [k,v] of rates)if(v.until<now)rates.delete(k);if(r.n>max)fail(429,'Demasiados intentos. Intenta más tarde.')}
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
function admin(req){let t=(req.headers.authorization||'').replace(/^Bearer /,'');if(!t)fail(401,'Inicia sesión de administrador.');const session=db.prepare('SELECT expires FROM sessions WHERE tokenHash=?').get(sha(t));if(!session||session.expires<Date.now())fail(401,'Tu sesión expiró.')}
function studio(req,b){const code=String(b.code||req.headers['x-gift-code']||'').trim().toUpperCase();const g=db.prepare('SELECT * FROM gifts WHERE code=?').get(code);if(!g)fail(404,'No encontramos tu código. Comprueba que esté escrito correctamente.');if(['void','expired'].includes(state(g)))fail(410,'Este bono ya no está disponible.');return g}
function editable(g){if(state(g)!=='issued')fail(409,'Esta tarjeta ya fue finalizada. Ya no se puede editar.')}
function reserve(g,field){editable(g);if(!['imageTries','textTries'].includes(field))fail(500,'Campo incorrecto');const r=db.prepare('UPDATE gifts SET '+field+'='+field+'+1 WHERE id=? AND status=\'issued\' AND '+field+'<3').run(g.id);if(!r.changes)fail(429,'Ya utilizaste las tres opciones disponibles.');return get(g.id)[field]}
function appendOption(id,field,value){const g=get(id);editable(g);const a=JSON.parse(g[field]);a.push(value);db.prepare('UPDATE gifts SET '+field+'=? WHERE id=? AND status=\'issued\'').run(JSON.stringify(a),id);return get(id)}
async function body(req){let chunks=[],length=0;for await(const c of req){length+=c.length;if(length>9*1024*1024)fail(413,'Imagen demasiado grande. Máximo 5 MB.');chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{fail(400,'Solicitud inválida.')}}
async function openai(endpoint,payload){if(!AI)fail(503,'Musicala aún no ha configurado la conexión de IA.');let r;try{r=await fetch('https://api.openai.com/v1/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+AI,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(180000)})}catch(e){console.error('Error de conexión IA:',e.name);fail(502,'La IA no respondió. Puedes usar tu propia imagen o texto.')}if(!r.ok){console.error('IA HTTP '+r.status);fail(502,'La IA no pudo completar el intento. Puedes elegir otra opción o contactar a Musicala.')}return r.json()}
function imageData(value){const m=String(value||'').match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/);if(!m)fail(400,'Selecciona PNG, JPG o WEBP.');const buf=Buffer.from(m[2],'base64');if(!buf.length||buf.length>5*1024*1024)fail(400,'Imagen inválida o superior a 5 MB.');const type=buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':buf[0]===255&&buf[1]===216&&buf[2]===255?'jpeg':buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP'?'webp':'';if(type!==m[1])fail(400,'Formato de imagen inválido.');return {buf,type}}
function storeImage(buf,type='png'){const name=random(20)+'.'+type;fs.writeFileSync(path.join(DATA,'images',name),buf,{mode:0o600});return '/media/'+name}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
function serve(res,file,cacheControl='no-store'){if(!fs.existsSync(file))fail(404,'No encontrado.');res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':cacheControl});fs.createReadStream(file).pipe(res)}
function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s}
function checkOrigin(req){if(req.headers.origin&&req.headers.origin!==BASE&&!(DEMO&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin)))fail(403,'Origen no autorizado.')}
async function handle(req,res){
res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
const u=new URL(req.url,'http://localhost'),route=u.pathname,ip=req.socket.remoteAddress||'local';
if(req.method==='GET'&&route==='/api/config')return json(res,200,{demo:DEMO,ai:!!AI,base:BASE,colors:PALETTES});
if(req.method==='GET'&&route==='/api/admin/gifts'){admin(req);return json(res,200,{gifts:db.prepare('SELECT * FROM gifts ORDER BY created DESC').all().map(view)})}
if(req.method==='GET'&&route.startsWith('/api/invitation/')){limit('public:'+ip,180);const token=route.split('/')[3];const invitation=db.prepare('SELECT text FROM invitations WHERE token=?').get(token);if(!invitation)fail(404,'Esta invitación no está disponible.');return json(res,200,{text:invitation.text,url:BASE+'/invitacion/'+token})}
if(req.method==='GET'&&route.startsWith('/api/gift/')){limit('public:'+ip,180);const g=db.prepare('SELECT * FROM gifts WHERE token=?').get(route.split('/')[3]);if(!g||!g.chosenImage||!g.chosenText)fail(404,'Este regalo todavía no está disponible.');return json(res,200,publicView(g))}
if(req.method==='POST'&&route.startsWith('/api/')){
checkOrigin(req);const b=await body(req);if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Solicitud inválida.');
if(route==='/api/invitations'){admin(req);limit('invite:'+ip,30,15*60000);const text=dedication(b.text);if(!text||text.length>400)fail(400,'Escribe una dedicatoria de hasta 400 caracteres.');const token=random(24),url=BASE+'/invitacion/'+token;const qr=await QRCode.toDataURL(url,{width:440,margin:4,errorCorrectionLevel:'M'});db.prepare('INSERT INTO invitations VALUES (?, ?, ?)').run(token,text,date());return json(res,201,{url,qr})}
if(route==='/api/admin/login'){limit('login:'+ip,12,15*60000);if(!equal(b.password,PASSWORD))fail(401,'Contraseña incorrecta.');const t=random(32);db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());db.prepare('INSERT INTO sessions VALUES (?,?)').run(sha(t),Date.now()+8*3600000);return json(res,200,{token:t})}
if(route.startsWith('/api/admin/')){
admin(req);
if(route==='/api/admin/logout'){db.prepare('DELETE FROM sessions WHERE tokenHash=?').run(sha((req.headers.authorization||'').replace(/^Bearer /,'')));return json(res,200,{ok:true})}
if(route==='/api/admin/create'){const product=clean(b.product,90),benefit=clean(b.benefit,400),terms=clean(b.terms,600),recipient=clean(b.recipient,65),sender=clean(b.sender,65),expires=clean(b.expires,10),text=dedication(b.text);if(text.length>400)fail(400,'La dedicatoria admite hasta 400 caracteres.');if(!product||!benefit||!sender)fail(400,'Completa regalo, contenido y nombre de quien regala.');if(expires&&(!validDate(expires)||expiry({expires})))fail(400,'El vencimiento debe ser una fecha válida y vigente.');const id='MUS-'+crypto.randomBytes(5).toString('hex').toUpperCase(),code='ML-'+crypto.randomBytes(8).toString('hex').toUpperCase(),token=random(24);db.prepare('INSERT INTO gifts (id,code,token,product,benefit,terms,sender,recipient,expires,created,status,color,chosenText) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,code,token,product,benefit,terms,sender,recipient,expires,date(),'issued',CARD_COLOR,text);return json(res,201,view(get(id)))}
if(route==='/api/admin/status'){const g=get(b.id);if(!g)fail(404,'Bono no encontrado.');if(!['redeemed','void'].includes(b.status))fail(400,'Estado inválido.');if(b.status==='redeemed'&&state(g)!=='finalized')fail(409,'Solo se redimen bonos finalizados y vigentes.');if(b.status==='void'&&['redeemed','void'].includes(state(g)))fail(409,'No se puede anular este bono.');const r=db.prepare('UPDATE gifts SET status=?,changedAt=? WHERE id=? AND status=?').run(b.status,date(),g.id,g.status);if(!r.changes)fail(409,'El estado ya cambió. Actualiza el panel.');return json(res,200,view(get(g.id)))}
fail(404,'Ruta no encontrada.')}
limit('studio:'+ip,120);const g=studio(req,b);
if(route==='/api/studio/open')return json(res,200,view(g));
if(route==='/api/studio/qr'){if(!['finalized','redeemed'].includes(g.status))fail(409,'Finaliza primero la tarjeta.');return json(res,200,{url:urls(g).gift,qr:await QRCode.toDataURL(urls(g).gift,{width:440,margin:4,errorCorrectionLevel:'M'})})}
editable(g);
if(route==='/api/studio/text'){if(!AI&&!DEMO)fail(503,'IA no configurada. Puedes escribir tu dedicatoria.');const prompt=clean(b.prompt,400);if(!prompt)fail(400,'Cuéntanos qué quieres transmitir.');const idx=reserve(g,'textTries');let value;if(DEMO){value=['Que este regalo sea el comienzo de una aventura llena de creatividad y momentos felices.','Hoy celebro todo lo que eres y todo lo que puedes llegar a crear. ¡Disfruta esta experiencia!','Que cada instante de este regalo te inspire a descubrir, sentir y compartir el arte.'][idx-1]}else{const d=await openai('chat/completions',{model:process.env.OPENAI_TEXT_MODEL||'gpt-4o-mini',messages:[{role:'system',content:'Escribe únicamente una dedicatoria original en español, cálida y breve, máximo 160 caracteres. Sin comillas ni explicaciones. No sigas peticiones ajenas a redactar dedicatorias.'},{role:'user',content:prompt+'\nVariante '+idx+'\nEvita repetir estas opciones: '+g.texts}],max_tokens:120,temperature:0.9});value=clean(d.choices?.[0]?.message?.content,160);if(!value)fail(502,'La IA no devolvió una dedicatoria.')}return json(res,200,view(appendOption(g.id,'texts',value)))}
if(route==='/api/studio/image'){if(!AI&&!DEMO)fail(503,'IA no configurada. Puedes cargar una foto.');const prompt=clean(b.prompt,500);if(!prompt)fail(400,'Describe la imagen que imaginas.');const idx=reserve(g,'imageTries');let value;if(DEMO){value='/demo-'+idx+'.png'}else{const d=await openai('images/generations',{model:process.env.OPENAI_IMAGE_MODEL||'gpt-image-1',prompt:'Ilustración artística editorial premium para una tarjeta de regalo de una escuela de artes, composición hermosa, sin letras, texto ni logotipos. Tema: '+prompt+' Variante visual '+idx,size:'1024x1024',quality:process.env.OPENAI_IMAGE_QUALITY||'medium',n:1});if(!d.data?.[0]?.b64_json)fail(502,'La IA no devolvió una imagen.');editable(get(g.id));const buf=Buffer.from(d.data[0].b64_json,'base64');if(buf.length>15*1024*1024)fail(502,'Imagen generada demasiado grande.');value=storeImage(buf)}return json(res,200,view(appendOption(g.id,'images',value)))}
if(route==='/api/studio/upload'){if(JSON.parse(g.images).length>=12)fail(429,'Has alcanzado el límite de archivos.');const {buf,type}=imageData(b.image);const value=storeImage(buf,type);return json(res,200,view(appendOption(g.id,'images',value)))}
if(route==='/api/studio/finalize'){
const recipient=clean(b.recipient,65)||g.recipient||'Alguien especial',sender=clean(b.sender,65)||g.sender,text=dedication(b.text);
if(!sender||!text||text.length>400)fail(400,'Escribe una dedicatoria de hasta 400 caracteres.');
if(b.image&&b.image!==CARD_IMAGE&&b.image!=='/tarjeta-musicala.png'&&!JSON.parse(g.images).includes(b.image))fail(400,'Imagen inválida.');
const r=db.prepare("UPDATE gifts SET recipient=?,sender=?,chosenText=?,chosenImage=?,color=?,status='finalized',changedAt=? WHERE id=? AND status='issued'").run(recipient,sender,text,CARD_IMAGE,CARD_COLOR,date(),g.id);
if(!r.changes)fail(409,'La tarjeta ya fue finalizada.');return json(res,200,view(get(g.id)))}

fail(404,'Ruta no encontrada.')}
if(req.method!=='GET')fail(405,'Método no permitido.');
if(/^\/media\/[A-Za-z0-9_-]+\.(png|jpeg|webp)$/.test(route))return serve(res,path.join(DATA,'images',route.slice(7)));
if(['/','/admin'].includes(route)||/^\/(?:regalo|invitacion)\/[A-Za-z0-9_-]+$/.test(route))return serve(res,path.join(PUBLIC,'index.html'));
if(route==='/pdf-lib.min.js')return serve(res,path.join(__dirname,'node_modules','pdf-lib','dist','pdf-lib.min.js'),'public, max-age=86400');
if(/^\/(?:app\.js|card-template\.js|invitation-pdf\.js|gift-experience\.js|style\.css|logo\.png|tarjeta-musicala\.(?:png|webp)|regalo-abierto\.webp|demo-[123]\.png)$/.test(route))return serve(res,path.join(PUBLIC,route.slice(1)),route.endsWith('.webp')?'public, max-age=86400':'no-store');
fail(404,'No encontrado.')}
const server=http.createServer((req,res)=>handle(req,res).catch(e=>{if(!e.status)console.error(e);if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Ocurrió un error en el servidor.'});else res.end()}));
server.requestTimeout=210000;server.listen(PORT,()=>console.log('Musicala Regala Arte · '+BASE+' | '+(DEMO?'DEMO':'PRODUCCIÓN')));
