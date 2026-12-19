'use strict';
const app=document.querySelector('#app'),toastEl=document.querySelector('#toast'),$=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statusMap={issued:'Por diseñar',finalized:'Disponible',redeemed:'Redimido',void:'Anulado',expired:'Vencido'};
let cfg={},gift=null,adminToken=sessionStorage.getItem('musicala-admin')||'',code='',selection={},busy=false,qr=null,adminGifts=[];
function show(s){toastEl.textContent=s;toastEl.style.display='block';clearTimeout(show.timer);show.timer=setTimeout(()=>toastEl.style.display='none',4400)}
async function request(route,data,admin=false){if(window.crmApi)return window.crmApi.request(route,data);if(window.pagesApi)return window.pagesApi.request(route,data);const opts={headers:{}};if(data!==undefined){opts.method='POST';opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(data)}if(admin)opts.headers.Authorization='Bearer '+adminToken;const r=await fetch('/api'+route,opts);const d=await r.json();if(!r.ok)throw Error(d.error||'No fue posible completar la solicitud.');return d}
function render(html){app.innerHTML=html}
function loading(btn,fn,label='Un momento…'){if(busy)return;busy=true;if(btn){btn.disabled=true;btn.dataset.old=btn.textContent;btn.textContent=label}Promise.resolve().then(fn).catch(e=>show(e.message||String(e))).finally(()=>{busy=false;if(btn?.isConnected){btn.disabled=false;btn.textContent=btn.dataset.old}})}
function giftBox(){return '<div class="biggift" aria-hidden="true"><div class="ribbon"></div><div class="giftlid"></div><div class="giftbody"></div></div>'}
async function finished(){qr=await request('/studio/qr',{code});selection={text:gift.chosenText};render('<div class="wrap success"><div class="preview"><div class="row between"><strong>Tu tarjeta</strong><span class="pill">'+esc(statusMap[gift.status])+'</span></div><div id="preview-card" class="fixed-card" aria-label="Tu tarjeta"></div></div><div><div class="eyebrow">Una sorpresa lista para enviar</div><h1>¡Tu regalo está listo!</h1><p>Envía la invitación PDF o comparte el enlace. El botón y el QR abrirán su experiencia personalizada.</p><div class="row"><button id="download" class="btn pink full">↓ Descargar invitación PDF</button><button id="share" class="btn full">Compartir regalo ↗</button><button id="copy" class="btn white full">Copiar enlace</button><button id="download-image" class="btn white full">Guardar imagen PNG</button><a class="btn white full" href="'+esc(qr.url)+'" target="_blank" rel="noopener">Ver experiencia del regalo</a></div><p class="hint">El bono solo se redime con Musicala.</p>'+deliveryNote()+'</div></div>');
updatePreview();
$('#download').onclick=e=>loading(e.target,downloadCard);
$('#share').onclick=e=>loading(e.target,shareCard);
$('#copy').onclick=()=>copy(qr.url);
$('#download-image').onclick=e=>loading(e.target,downloadImage);
}
async function copy(s){try{await navigator.clipboard.writeText(s);show('¡Copiado!')}catch{prompt('Copia este enlace o texto:',s)}}
function assetUrl(src){return window.pagesApi&&src.startsWith('/')?new URL(src.slice(1),window.pagesApi.base).href:src}
function loadImage(src){return new Promise((resolve,reject)=>{const i=new Image;i.onload=()=>resolve(i);i.onerror=()=>reject(Error('No se pudo cargar una imagen.'));i.src=assetUrl(src)})}
function adminLogin(){if(cfg.cloud){
  render('<div class="wrap" style="max-width:520px"><div class="panel"><div class="eyebrow">Equipo Musicala</div><h1 style="font-size:42px">Bonos de regalo</h1><p>Entra con tu cuenta de Google autorizada en el CRM de Musicala.</p><button class="btn full" id="google-login">Entrar con Google</button></div></div>');
  $('#google-login').onclick=e=>loading(e.target,async()=>{await request('/admin/login',{});await dashboard()});
  return;
}render('<div class="wrap" style="max-width:520px"><div class="panel"><div class="eyebrow">Equipo Musicala</div><h1 style="font-size:42px">Bonos de regalo</h1><p>Emite, comparte y valida los bonos desde un solo lugar.</p><form id="admin-login"><label class="field">Contraseña de acceso<input type="password" id="pass" required autocomplete="current-password"></label><button class="btn full">Entrar</button></form>'+(cfg.demo?'<div class="notice">Modo demostración. Usa la contraseña configurada en .env.</div>':'')+'</div></div>');$('#admin-login').onsubmit=e=>{e.preventDefault();loading(e.target.querySelector('button'),async()=>{const r=await request('/admin/login',{password:$('#pass').value});adminToken=r.token;sessionStorage.setItem('musicala-admin',adminToken);await dashboard()})}}
async function dashboard(){try{adminGifts=(await request('/admin/gifts',undefined,true)).gifts}catch(e){adminToken='';sessionStorage.removeItem('musicala-admin');return adminLogin()}
render('<div class="wrap dashboard"><div class="studio-head"><div><div class="eyebrow">Equipo Musicala</div><h1>Bonos de regalo</h1><p>Emite códigos y controla las redenciones.</p></div><div class="row admin-actions"><button class="btn pink small" id="create-invitation">Crear invitación</button><button class="btn white small" id="logout">Cerrar sesión</button></div></div>'+(cfg.demo?'<div class="notice">Modo demostración · sin consumo de API.</div>':'')+'<div class="stats">'+[['Emitidos',adminGifts.length],['Por diseñar',adminGifts.filter(x=>x.status==='issued').length],['Disponibles',adminGifts.filter(x=>x.status==='finalized').length],['Redimidos',adminGifts.filter(x=>x.status==='redeemed').length]].map(r=>'<div class="stat"><b>'+r[1]+'</b><small>'+r[0]+'</small></div>').join('')+'</div><div class="admin-grid"><section class="panel"><h2>Emitir bono</h2><form id="issue"><label class="field">Nombre del regalo<input id="product" placeholder="4 clases de piano" required maxlength="90"></label><label class="field">Qué incluye<textarea id="benefit" placeholder="4 clases de una hora en modalidad sede…" required maxlength="400"></textarea></label><label class="field">Condiciones particulares (opcional)<textarea id="terms" maxlength="600" placeholder="Restricciones, modalidad, reserva previa…"></textarea></label><label class="field">Quien regala<input id="giver" required maxlength="65"></label><label class="field">Quien recibe (opcional)<input id="receiver" maxlength="65"></label><label class="field">Dedicatoria (opcional)<textarea id="admin-dedication" maxlength="400" placeholder="Pega el mensaje del cliente…"></textarea></label><label class="field">Vencimiento (opcional)<input id="expires" type="date"></label><button class="btn pink full">Generar código</button></form></section><section class="panel"><div class="row between"><h2>Bonos emitidos</h2><button id="refresh" class="btn white small">Actualizar</button></div><label class="field">Buscar<input id="search" placeholder="Código, nombre, regalo o referencia"></label><div class="gift-list" id="gift-list"></div></section></div></div>');
$('#create-invitation').onclick=()=>invitationEditor();
$('#logout').onclick=async()=>{try{await request('/admin/logout',{},true)}catch{}adminToken='';sessionStorage.removeItem('musicala-admin');adminLogin()};$('#refresh').onclick=dashboard;$('#search').oninput=adminRows;adminRows();
$('#issue').onsubmit=e=>{e.preventDefault();loading(e.target.querySelector('button'),async()=>{const g=await request('/admin/create',{product:$('#product').value,benefit:$('#benefit').value,terms:$('#terms').value,sender:$('#giver').value,recipient:$('#receiver').value,expires:$('#expires').value,text:$('#admin-dedication').value},true);await dashboard();show('¡Bono creado! Copia su enlace o el mensaje para el cliente.');})};
}
function adminRows(){const q=$('#search').value.toLowerCase();const list=adminGifts.filter(g=>[g.id,g.code,g.sender,g.recipient,g.product,statusMap[g.status]].join(' ').toLowerCase().includes(q));$('#gift-list').innerHTML=list.length?list.map(g=>'<article class="gift-row"><div class="row between"><h3>'+esc(g.product)+'</h3><span class="pill">'+esc(statusMap[g.status])+'</span></div><div class="gift-meta">De '+esc(g.sender)+' · Para '+esc(g.recipient||'por definir')+'<br>'+esc(g.benefit)+'<br>Referencia: '+esc(g.id)+(g.expires?' · Vigencia: '+esc(g.expires):'')+'</div><div class="code">'+esc(g.code)+'</div><div class="row">'+(g.status==='issued'?'<a class="btn pink small" href="'+esc(g.studio)+'" target="_blank" rel="noopener">Preparar tarjeta</a>':'')+'<button class="btn white small" data-copy="'+esc(g.id)+'">Copiar acceso</button><button class="btn white small" data-message="'+esc(g.id)+'">Copiar mensaje al cliente</button>'+(g.status==='finalized'||g.status==='redeemed'?'<a class="btn white small" href="'+esc(g.studio)+'" target="_blank" rel="noopener">Abrir invitación</a><a class="btn white small" href="'+esc(g.gift)+'" target="_blank" rel="noopener">Ver regalo</a>':'')+(g.status==='finalized'?'<button class="btn green small" data-red="'+esc(g.id)+'">Marcar redimido</button>':'')+(!['redeemed','void','expired'].includes(g.status)?'<button class="btn white small" data-void="'+esc(g.id)+'">Anular</button>':'')+'</div></article>').join(''):'<p>Aún no hay bonos que coincidan.</p>';
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>copy(adminGifts.find(g=>g.id===b.dataset.copy).studio));
document.querySelectorAll('[data-message]').forEach(b=>b.onclick=()=>{const g=adminGifts.find(g=>g.id===b.dataset.message);copy('¡Hola, '+g.sender+'! 🎁 Gracias por elegir regalar arte con Musicala. Ya puedes diseñar tu tarjeta de regalo en este enlace:\n'+g.studio+'\nEscribe una dedicatoria en el formato de Musicala. Al finalizar podrás descargar la invitación PDF y compartirla con esa persona especial. Si necesitas ayuda, ¡aquí estamos! 💜')});
for(const [attr,st] of [['red','redeemed'],['void','void']])document.querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=()=>{if(confirm(st==='redeemed'?'¿Confirmas que verificaste y redimiste este bono?':'¿Anular este bono de forma definitiva?'))loading(b,async()=>{await request('/admin/status',{id:b.dataset[attr],status:st},true);await dashboard();show('Estado actualizado.')})})}
async function routePages(){
  const shared=new URLSearchParams(location.hash.slice(1)).get('regalo');
  if(shared)await invitationPage(shared);
  else landing();
}
(async()=>{
  try{
    cfg=await request('/config');
    if(cfg.pagesOnly){window.addEventListener('hashchange',routePages);await routePages();return;}
    if(cfg.cloud&&location.pathname==='/'){window.addEventListener('hashchange',routePages);if(new URLSearchParams(location.hash.slice(1)).has('regalo')){await routePages();return;}}
    if(location.pathname==='/admin'||location.pathname==='/admin/'){const valid=cfg.cloud?(await request('/admin/session')).authenticated:!!adminToken;if(valid)await dashboard();else adminLogin();}
    else if(location.pathname.startsWith('/regalo/'))await recipientPage(location.pathname.split('/').pop());
    else if(location.pathname.startsWith('/invitacion/'))await invitationPage(location.pathname.split('/').pop());
    else{
      const c=new URLSearchParams(location.search).get('code')||'';
      landing(c);
      if(c)try{await openStudio(c)}catch(e){show(e.message)}
    }
  }catch(e){
    render('<div class="wrap"><div class="panel"><h2>No pudimos conectar.</h2><p>'+esc(e.message)+'</p><button class="btn" id="reload">Reintentar</button></div></div>');
    $('#reload').onclick=()=>location.reload();
  }
})();
