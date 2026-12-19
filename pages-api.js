const base = new URL('.', document.baseURI).href;

window.pagesApi={base,async request(route) {
  if (route==='/config') return {demo:false,pagesOnly:true,base};
  throw Error('Abre tu invitación desde el sitio oficial de Regala Arte.');
}};
