'use strict';

const OPENED_GIFT_IMAGE='/regalo-abierto.webp';

async function invitationPage(token) {
  try {
    const data=await request('/invitation/'+token);
    showGiftExperience(data,false);
  } catch (error) {
    unavailableGift(error.message);
  }
}

async function recipientPage(token) {
  try {
    const data=await request('/gift/'+token);
    showGiftExperience(data,true);
  } catch (error) {
    unavailableGift(error.message);
  }
}

function unavailableGift(message) {
  render('<div class="wrap" style="max-width:650px"><div class="panel"><h2>Este regalo no está disponible.</h2><p>'+esc(message)+'</p><a class="btn" href="https://wa.me/573196680098">Contactar Musicala</a></div></div>');
}

function showGiftExperience(data,isVoucher) {
  document.title='Una sorpresa para ti · Musicala';
  const personalRecipient=isVoucher && data.recipient && data.recipient!=='Alguien especial';
  const title=personalRecipient?esc(data.recipient)+',<br>¡tienes un regalo!':'¡Una sorpresa para ti!';
  const introduction=isVoucher&&data.sender?'Con mucho cariño, de '+esc(data.sender):'Alguien especial quiere regalarte un momento lleno de arte.';
  render('<div class="experience-wrap"><section class="experience-cover"><div class="experience-art"><img src="'+esc(assetUrl('/tarjeta-musicala.webp'))+'" alt="Caja de regalo de Musicala con un lazo rosa"></div><div class="experience-cover-content"><div class="eyebrow">Un regalo que inspira</div><h1>'+title+'</h1><p>'+introduction+'</p><button class="btn experience-open" id="reveal">Abrir mi regalo <span aria-hidden="true">✦</span></button><small>Hay algo especial esperando por ti</small></div></section></div>');
  const revealAsset=new Image();
  revealAsset.src=assetUrl(OPENED_GIFT_IMAGE);
  $('#reveal').onclick=()=>{
    $('#reveal').disabled=true;
    $('.experience-cover').classList.add('is-opening');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(()=>{
      revealGift(data,isVoucher);
      if (!reduced) giftConfetti();
      window.scrollTo({top:0,behavior:'instant'});
    },reduced?0:500);
  };
}

function revealGift(data,isVoucher) {
  const personalLabel=isVoucher&&data.sender?'De '+esc(data.sender)+' para ti':'Una dedicatoria especial';
  const details=isVoucher?voucherDetails(data):'<section class="experience-details"><h2>Descubre tu lado creativo</h2><p>En Musicala puedes vivir experiencias de música, danza, teatro y artes visuales. Cuéntanos qué te gustaría explorar.</p><a class="btn experience-whatsapp" href="https://wa.me/573196680098" target="_blank" rel="noopener">Conoce Musicala por WhatsApp ↗</a></section>';
  render('<div class="experience-wrap experience-revealed"><section class="experience-reveal-hero"><img src="'+esc(assetUrl(OPENED_GIFT_IMAGE))+'" alt="Regalo abierto que ilumina música, danza y arte"><div class="experience-hero-text"><div class="eyebrow">Regala arte · Musicala</div><h1>¡El arte te espera!</h1></div></section><section class="experience-message"><div class="eyebrow">'+personalLabel+'</div><p>'+esc(data.text)+'</p></section>'+details+'<div class="experience-signoff"><img src="'+esc(assetUrl('/logo.png'))+'" alt="Musicala"><p>Que este regalo sea el inicio de algo maravilloso.</p></div></div>');
}

function voucherDetails(data) {
  const active=data.status==='finalized';
  const message='Hola Musicala 🎁 Recibí un regalo de '+data.sender+' y quiero redimirlo: '+data.product+'. Referencia: '+data.ref+'. ¿Me ayudan a agendar?';
  const whatsapp='https://wa.me/573196680098?text='+encodeURIComponent(message);
  return '<section class="experience-details"><div class="eyebrow">Tu regalo</div><h2>'+esc(data.product)+'</h2><p>'+esc(data.benefit)+'</p>'+(data.expires?'<p><strong>Válido hasta:</strong> '+esc(data.expires)+'</p>':'')+(data.terms?'<div class="terms"><strong>Condiciones</strong><br>'+esc(data.terms)+'</div>':'')+'<p class="hint">Referencia: '+esc(data.ref)+'</p><div class="experience-redemption"><h3>¿Cómo disfrutarlo?</h3><p>Escríbenos para confirmar tu regalo y coordinar tu experiencia artística.</p>'+(active?'<a class="btn experience-whatsapp" href="'+esc(whatsapp)+'" target="_blank" rel="noopener">Redimir mi regalo por WhatsApp ↗</a>':'<div class="notice">Estado: '+esc(statusMap[data.status])+'</div><a class="btn white full" href="https://wa.me/573196680098" target="_blank" rel="noopener">Consultar con Musicala</a>')+'</div></section>';
}

function giftConfetti() {
  const colors=['#FAD39F','#F6E7FF','#CE0071','#A66BFF','#0C41C4'];
  for (let index=0;index<34;index++) {
    const piece=document.createElement('i');
    piece.className='confetti';
    piece.style.left=Math.random()*100+'vw';
    piece.style.background=colors[index%colors.length];
    piece.style.animationDelay=Math.random()*.45+'s';
    document.body.append(piece);
    setTimeout(()=>piece.remove(),2600);
  }
}
