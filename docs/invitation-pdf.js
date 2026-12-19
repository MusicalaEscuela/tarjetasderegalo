'use strict';

// Shared coordinates keep clickable PDF areas aligned with the rendered card.
const INVITATION_BUTTON = {x:82,y:1120,width:690,height:96};
const INVITATION_QR = {x:804,y:1108,width:194,height:194};
const INVITATION_LINK = {x:82,y:1320,width:916,height:42};
let pdfLibrary;

function loadPdfLibrary() {
  if (!pdfLibrary) pdfLibrary = new Promise((resolve,reject) => {
    if (window.PDFLib) return resolve(window.PDFLib);
    const script=document.createElement('script');
    script.src=assetUrl('/pdf-lib.min.js');
    script.onload=()=>resolve(window.PDFLib);
    script.onerror=()=>{pdfLibrary=null;reject(Error('No se pudo cargar el generador de PDF. Intenta de nuevo.'))};
    document.head.appendChild(script);
  });
  return pdfLibrary;
}

async function createInvitationPdf(canvas, url, dedication) {
  const {PDFDocument,PDFString}=await loadPdfLibrary();
  const doc=await PDFDocument.create();
  doc.setTitle('Musicala · Regala arte');
  doc.setAuthor('Musicala');
  doc.setSubject(dedication);
  const width=540,height=720;
  const page=doc.addPage([width,height]);
  const jpeg=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('No se pudo crear la invitación.')),'image/jpeg',0.94));
  const image=await doc.embedJpg(await jpeg.arrayBuffer());
  page.drawImage(image,{x:0,y:0,width,height});

  for (const area of [INVITATION_BUTTON,INVITATION_QR,INVITATION_LINK]) {
    const annotation=doc.context.obj({
      Type:'Annot',Subtype:'Link',
      Rect:[area.x/2,height-(area.y+area.height)/2,(area.x+area.width)/2,height-area.y/2],
      Border:[0,0,0],
      A:{S:'URI',URI:PDFString.of(url)}
    });
    page.node.addAnnot(doc.context.register(annotation));
  }
  const bytes=await doc.save();
  return new Blob([bytes],{type:'application/pdf'});
}
