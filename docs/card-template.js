'use strict';

const CARD_BACKGROUND = '/tarjeta-musicala.webp';
const MAX_DEDICATION = 400;
const EXAMPLE_DEDICATION = 'Que este regalo te inspire a explorar tu creatividad, divertirte y descubrir una nueva pasión. ¡Disfruta cada momento! 🎁';
let artwork;
let previewVersion = 0;
let previewTimer;
let publishedInvitation;
let publishedText;

function loadCardAssets() {
  if (!artwork) artwork = Promise.all([loadImage(CARD_BACKGROUND), loadImage('/logo.png')]);
  return artwork;
}

function wrapDedication(ctx, text, width) {
  const output = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (ctx.measureText(word).width > width) {
        if (line) output.push(line);
        line = '';
        for (const character of word) {
          if (line && ctx.measureText(line + character).width > width) {
            output.push(line);
            line = '';
          }
          line += character;
        }
      } else if (line && ctx.measureText(`${line} ${word}`).width > width) {
        output.push(line);
        line = word;
      } else {
        line += `${line ? ' ' : ''}${word}`;
      }
    }
    output.push(line);
  }
  return output;
}

async function createCardCanvas(text, qrSource, outputWidth=1080, invitationUrl='') {
  const [background, logo] = await loadCardAssets();
  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = Math.round(outputWidth * 4 / 3);
  const ctx = canvas.getContext('2d', {alpha:false});
  ctx.scale(canvas.width / 1080, canvas.height / 1440);
  ctx.drawImage(background, 0, 0, 1080, 1440);

  // The portrait and typography use fixed positions for every card.
  ctx.fillStyle = '#ffe3bc';
  ctx.textAlign = 'center';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('UN REGALO QUE INSPIRA', 540, 736);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#fffaf5';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('Regala arte', 540, 818);
  ctx.strokeStyle = '#eec795aa';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(405, 850);
  ctx.lineTo(675, 850);
  ctx.stroke();

  const message = text.trim() || 'Escribe aquí un mensaje especial.';
  const top = 874, availableHeight = 220, width = 900;
  let fontSize = 40, wrapped, lineHeight;
  do {
    ctx.font = `${fontSize}px system-ui, Segoe UI Emoji, sans-serif`;
    wrapped = wrapDedication(ctx, message, width);
    lineHeight = Math.ceil(fontSize * 1.3);
    if (wrapped.length * lineHeight <= availableHeight || fontSize <= 18) break;
    fontSize--;
  } while (fontSize > 0);
  if (wrapped.length * lineHeight > availableHeight) {
    wrapped = wrapDedication(ctx, message.replace(/\s+/g,' '), width);
  }
  const messageY = top + (availableHeight - wrapped.length * lineHeight) / 2 + fontSize;
  ctx.fillStyle = '#ffffff';
  wrapped.forEach((line, index) => ctx.fillText(line, 540, messageY + index * lineHeight));

  const button=INVITATION_BUTTON;
  const qrArea=INVITATION_QR;
  ctx.fillStyle='#fff4e5';
  ctx.beginPath();
  ctx.roundRect(button.x,button.y,button.width,button.height,24);
  ctx.fill();
  ctx.fillStyle='#290d60';
  ctx.font='bold 36px system-ui, sans-serif';
  ctx.fillText('Abrir mi regalo  →',button.x+button.width/2,button.y+60);
  ctx.fillStyle='#f6e7fd';
  ctx.font='500 22px system-ui, sans-serif';
  ctx.fillText('Toca el botón o escanea el QR',button.x+button.width/2,1256);
  ctx.font='500 19px system-ui, sans-serif';
  ctx.fillText('Tu experiencia te está esperando',button.x+button.width/2,1286);

  ctx.fillStyle='#ffffff';
  ctx.fillRect(qrArea.x,qrArea.y,qrArea.width,qrArea.height);
  if (qrSource) {
    const qrImage = await loadImage(qrSource);
    ctx.drawImage(qrImage,qrArea.x,qrArea.y,qrArea.width,qrArea.height);
  } else {
    ctx.fillStyle='#583d7d';
    ctx.font='bold 23px system-ui, sans-serif';
    ctx.fillText('QR',qrArea.x+qrArea.width/2,qrArea.y+92);
    ctx.font='18px system-ui, sans-serif';
    ctx.fillText('al crear',qrArea.x+qrArea.width/2,qrArea.y+118);
  }

  const visibleLink=invitationUrl?(invitationUrl.length>110?'Abrir invitación digital · '+new URL(invitationUrl).hostname:invitationUrl):'Tu enlace único aparecerá al crear la invitación';
  let linkFont=21;
  do {ctx.font='500 '+linkFont+'px system-ui, sans-serif';linkFont--;} while(ctx.measureText(visibleLink).width>INVITATION_LINK.width && linkFont>12);
  ctx.fillStyle='#fce6ba';
  ctx.fillText(visibleLink,540,1349);

  const logoScale = Math.min(145 / logo.width, 66 / logo.height);
  const logoWidth = logo.width * logoScale, logoHeight = logo.height * logoScale;
  ctx.drawImage(logo, 540-logoWidth/2, 1365, logoWidth, logoHeight);
  return canvas;
}

function cardPreview() {
  return '<aside class="preview fixed-preview"><div class="row between"><strong>Vista previa</strong></div><div id="preview-card" class="fixed-card" aria-label="Vista previa de tu tarjeta"><div class="loading">Preparando tarjeta…</div></div><p class="canvas-note">Invitación PDF interactiva · Imagen imprimible</p></aside>';
}

async function updatePreview() {
  const target = $('#preview-card');
  if (!target) return;
  const version = ++previewVersion;
  try {
    const displayWidth = Math.max(target.clientWidth, 260);
    const previewWidth = Math.min(810, Math.round(displayWidth * Math.min(devicePixelRatio || 1, 2)));
    const activeLink=gift?qr:(publishedText===selection.text?publishedInvitation:null);
    const canvas = await createCardCanvas(selection.text, activeLink?.qr, previewWidth,activeLink?.url);
    if (version === previewVersion && target.isConnected) target.replaceChildren(canvas);
  } catch (error) {
    if (version === previewVersion && target.isConnected) target.textContent = error.message;
  }
}

function dedicationField(text) {
  return '<label class="field dedication-field">Tu dedicatoria<textarea id="dedication" maxlength="'+MAX_DEDICATION+'" rows="4" placeholder="Escribe o pega aquí tu mensaje…">'+esc(text)+'</textarea></label><div class="row between dedication-meta"><button class="text-button" id="example" type="button">Usar ejemplo</button><span id="message-count" aria-live="off">'+text.length+' / '+MAX_DEDICATION+'</span></div>';
}

function bindDedication() {
  const field = $('#dedication');
  function changed() {
    selection.text = field.value;
    $('#message-count').textContent = field.value.length+' / '+MAX_DEDICATION;
    clearTimeout(previewTimer);
    previewVersion++;
    previewTimer=setTimeout(updatePreview,80);
  }
  field.oninput = changed;
  $('#example').onclick = () => {
    field.value = EXAMPLE_DEDICATION;
    changed();
  };
  updatePreview();
}

async function exportCard() {
  const text=selection.text;
  const link=await ensureInvitation(text);
  const canvas = await createCardCanvas(text,link.qr,1080,link.url);
  return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('No se pudo generar el PNG.')), 'image/png'));
}

async function ensureInvitation(text=selection.text) {
  if (!text.trim()) throw Error('Escribe tu dedicatoria.');
  if (gift && qr) return qr;
  if (gift) throw Error('Finaliza el bono antes de crear la invitación.');
  if (publishedInvitation && publishedText===text) return publishedInvitation;
  const invitation=await request('/invitations',{text},true);
  publishedText=text;
  publishedInvitation=invitation;
  updatePreview();
  return invitation;
}

async function invitationPdf() {
  const text=selection.text;
  const link=await ensureInvitation(text);
  const canvas=await createCardCanvas(text,link.qr,1080,link.url);
  return {link,blob:await createInvitationPdf(canvas,link.url,text)};
}

async function downloadCard() {
  if (!selection.text.trim()) return show('Escribe tu dedicatoria.');
  const {blob}=await invitationPdf();
  saveCardBlob(blob,'pdf');
}

async function downloadImage() {
  const blob=await exportCard();
  saveCardBlob(blob,'png');
}

async function copyInvitation() {
  const link=await ensureInvitation();
  await copy(link.url);
}

function saveCardBlob(blob,extension='pdf') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (gift?'Musicala-'+gift.id:'Musicala-Regala-Arte')+'.'+extension;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function canShareCard() {
  if (!navigator.share || !navigator.canShare) return false;
  const testFile=new File([''], 'invitacion.pdf', {type:'application/pdf'});
  return navigator.canShare({files:[testFile]});
}

async function shareCard() {
  if (!selection.text.trim()) return show('Escribe tu dedicatoria.');
  const {blob,link}=await invitationPdf();
  const filename=(gift?'Musicala-'+gift.id:'Musicala-Regala-Arte')+'.pdf';
  const file=new File([blob],filename,{type:'application/pdf'});
  if (navigator.canShare?.({files:[file]})) {
    try {
      await navigator.share({title:'Regala arte · Musicala',text:'¡Tengo una sorpresa para ti! '+link.url,files:[file]});
      return;
    } catch (error) {
      if (error.name==='AbortError') return;
    }
  }
  saveCardBlob(blob,'pdf');
  show('Invitación descargada. Ya puedes compartirla.');
}

function deliveryNote() {
  const local=cfg.base && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(cfg.base);
  return local?'<p class="notice local-delivery">Prueba local: el enlace y el QR funcionan en este computador. Para enviarlos a otros dispositivos, Musicala debe tener un dominio público.</p>':'';
}

function landing(prefill='') {
  gift = null;
  qr = null;
  selection = {text:''};
  const access=cfg.pagesOnly?'<a class="btn pink full" href="https://musicala-regala-arte.web.app/">Ir a Regala Arte ↗</a>':'<form id="access" class="login-form"><label class="field">Código de regalo<input id="access-code" placeholder="ML-…" autocomplete="off" required value="'+esc(prefill)+'"></label><button class="btn pink full">Abrir mi bono →</button></form>';
  render('<div class="wrap hero public-gift-home"><div class="hero-copy"><div class="eyebrow">Un regalo que inspira</div><h1>El arte es un <em>regalo.</em></h1><p>Si recibiste un regalo de Musicala, abre el enlace de tu invitación o ingresa el código que te compartieron.</p>'+access+'<p class="hint"><a href="https://wa.me/573196680098" target="_blank" rel="noopener">¿Necesitas ayuda con tu regalo? Escríbenos.</a></p></div><div class="public-gift-art"><img src="'+esc(assetUrl(CARD_BACKGROUND))+'" alt="Regalo artístico de Musicala"></div></div>');
  if($('#access'))$('#access').onsubmit = e => {
    e.preventDefault();
    loading(e.target.querySelector('button'),()=>openStudio($('#access-code').value));
  };
}

function invitationEditor() {
  gift=null;
  qr=null;
  selection={text:''};
  publishedInvitation=null;
  publishedText=null;
  render('<div class="wrap fixed-editor"><div class="studio-head"><div><div class="eyebrow">Equipo Musicala</div><h1>Crear invitación</h1><p>Escribe la dedicatoria y genera la tarjeta que recibirá esa persona.</p></div><button type="button" class="btn white small" id="back-dashboard">Volver a bonos</button></div><div class="studio-grid"><div class="steps"><section class="panel message-panel"><h2>Dedicatoria de la invitación</h2>'+dedicationField(selection.text)+'<div class="card-actions"><button class="btn pink full" id="download">Descargar invitación PDF ↓</button><button class="btn white full mobile-share" id="share-card" hidden>Compartir invitación ↗</button><div class="row secondary-actions"><button class="text-button" id="copy-link">Copiar enlace</button><button class="text-button" id="download-image">Guardar imagen (PNG)</button></div></div><p class="hint">El PDF incluye el botón y el QR para abrir la invitación.</p>'+deliveryNote()+'</section></div>'+cardPreview()+'</div></div>');
  bindDedication();
  $('#back-dashboard').onclick=()=>dashboard();
  $('#download').onclick = e => loading(e.target,downloadCard);
  const share=$('#share-card');
  share.hidden=!canShareCard();
  share.onclick=e=>loading(e.target,shareCard);
  $('#copy-link').onclick=e=>loading(e.target,copyInvitation);
  $('#download-image').onclick=e=>loading(e.target,downloadImage);
}

async function openStudio(c) {
  code = c.trim();
  gift = await request('/studio/open',{code});
  history.replaceState(null,'','/?code='+encodeURIComponent(code));
  selection = {text:gift.chosenText || selection.text || ''};
  qr = null;
  if (gift.status === 'finalized' || gift.status === 'redeemed') return finished();
  studio();
}

function studio() {
  render('<div class="wrap fixed-editor"><div class="studio-head"><div><div class="eyebrow">Tu regalo de Musicala</div><h1>Dedica tu regalo.</h1><p>'+esc(gift.product)+' · '+esc(gift.benefit)+'</p></div></div><div class="studio-grid"><div class="steps"><section class="panel message-panel"><h2>Un mensaje para esa persona especial</h2>'+dedicationField(selection.text)+'<button class="btn pink full" id="finalize">Finalizar y crear mi tarjeta →</button><p class="hint">Al finalizar podrás descargar una invitación PDF con botón, QR y enlace al regalo.</p>'+deliveryNote()+'</section></div>'+cardPreview()+'</div></div>');
  bindDedication();
  $('#finalize').onclick = e => {
    if (busy) return;
    if (!selection.text.trim()) return show('Escribe tu dedicatoria.');
    if (!confirm('¿Todo listo? Al finalizar ya no podrás editar esta tarjeta.')) return;
    loading(e.target,async()=>{
      gift = await request('/studio/finalize',{code,text:selection.text});
      await finished();
    });
  };
}

