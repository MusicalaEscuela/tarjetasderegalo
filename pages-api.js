import QRCode from 'qrcode';
import {deflate, Inflate} from 'pako';

// GitHub Pages invitations are self-contained. The message stays in the URL
// fragment (which is not sent to the hosting server), so a database is optional.
const base = new URL('.', document.baseURI).href;

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

function decode(encoded) {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded) || encoded.length > 2400) throw Error('La invitación no es válida.');
  const value=atob(encoded.replace(/-/g,'+').replace(/_/g,'/'));
  return Uint8Array.from(value,character=>character.charCodeAt(0));
}

function inflateMessage(bytes) {
  const decoder=new Inflate({chunkSize:2048});
  const output=new Uint8Array(2400);
  let length=0;
  decoder.onData=chunk=>{
    if (length+chunk.length>output.length) throw Error('La invitación supera el tamaño permitido.');
    output.set(chunk,length);
    length+=chunk.length;
  };
  decoder.push(bytes,true);
  if (decoder.err || !decoder.ended) throw Error('La invitación no es válida.');
  return output.subarray(0,length);
}

export async function publish(data) {
  const text=String(data?.text||'').trim();
  if (!text || text.length>400) throw Error('Escribe una dedicatoria de hasta 400 caracteres.');
  const bytes=new TextEncoder().encode(text);
  let payload='t'+encode(bytes);
  const compact='z'+encode(deflate(bytes));
  if (compact.length<payload.length) payload=compact;
  const url=base+'#regalo='+payload;
  return {url,qr:await QRCode.toDataURL(url,{width:600,margin:4,errorCorrectionLevel:'M'})};
}

export async function open(payload) {
  if (!payload || !['t','z'].includes(payload[0])) throw Error('La invitación no es válida.');
  let bytes=decode(payload.slice(1));
  if (payload[0]==='z') bytes=inflateMessage(bytes);
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).trim();
  if (!text || text.length>400) throw Error('La invitación no es válida.');
  return {text,url:base+'#regalo='+payload};
}

window.pagesApi={base,async request(route,data) {
  if (route==='/config') return {demo:false,pagesOnly:true,base};
  if (route==='/invitations') return publish(data);
  if (route.startsWith('/invitation/')) return open(route.slice('/invitation/'.length));
  throw Error('Los bonos administrativos se gestionan desde el servidor de Musicala.');
}};
