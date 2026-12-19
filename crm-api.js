import {initializeApp} from 'firebase/app';
import {getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged} from 'firebase/auth';
import {getFirestore,collection,doc,getDoc,getDocs,setDoc,query,limit,runTransaction,writeBatch,serverTimestamp,Timestamp} from 'firebase/firestore';
import QRCode from 'qrcode';
import './pages-api.js';

const app=initializeApp({
  apiKey:'AIzaSyCj78u6_-jdAwZj3aN3Sx6LcpitLiwnsy0',
  authDomain:'musicala-crm.firebaseapp.com',
  projectId:'musicala-crm',
  storageBucket:'musicala-crm.firebasestorage.app',
  messagingSenderId:'776078601391',
  appId:'1:776078601391:web:522ca90254cc25ecb0b85a'
},'regala-arte');
const auth=getAuth(app);
const db=getFirestore(app);
const origin=location.origin;
const gifts=collection(db,'regalaArteGifts');
const access=collection(db,'regalaArteAccess');
const invitations=collection(db,'regalaArteInvitations');
const authReady=new Promise(resolve=>{
  const unsubscribe=onAuthStateChanged(auth,()=>{unsubscribe();resolve()});
});

function text(value,length) {
  return String(value??'').trim().slice(0,length);
}

function dedication(value) {
  const result=String(value??'').replace(/\r\n?/g,'\n').trim();
  if(result.length>400)throw Error('La dedicatoria admite hasta 400 caracteres.');
  return result;
}

function randomHex(length) {
  return [...crypto.getRandomValues(new Uint8Array(length))].map(value=>value.toString(16).padStart(2,'0')).join('').toUpperCase();
}

function randomToken() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

function expired(data) {
  return !!data.expiresAt && data.expiresAt.toMillis()<Date.now();
}

function state(data) {
  return ['void','redeemed'].includes(data.status)?data.status:expired(data)?'expired':data.status;
}

function giftView(token,data,code='') {
  return {...data,token,code,status:state(data),created:data.createdAt?.toDate().toISOString()||'',
    studio:origin+'/?code='+encodeURIComponent(code),gift:origin+'/regalo/'+token};
}

function publicView(token,data) {
  return {ref:data.id,product:data.product,benefit:data.benefit,terms:data.terms,sender:data.sender,
    recipient:data.recipient,expires:data.expires,text:data.chosenText,status:state(data),
    image:'/tarjeta-musicala.webp',color:'#220A63',url:origin+'/regalo/'+token};
}

async function isAdmin() {
  await authReady;
  const user=auth.currentUser;
  if(!user||!user.emailVerified)return false;
  try {
    await getDocs(query(gifts,limit(1)));
    return true;
  } catch(error) {
    if(error.code==='permission-denied')return false;
    throw error;
  }
}

async function requireAdmin() {
  if(!await isAdmin())throw Error('Inicia sesión con una cuenta autorizada del equipo de Musicala.');
}

async function login() {
  await authReady;
  await signInWithPopup(auth,new GoogleAuthProvider());
  if(!await isAdmin()) {
    await signOut(auth);
    throw Error('Esta cuenta no está autorizada para administrar bonos de Musicala.');
  }
  return {token:'firebase'};
}

async function createInvitation(data) {
  await requireAdmin();
  const message=dedication(data.text);
  if(!message)throw Error('Escribe una dedicatoria.');
  const token=randomToken();
  await setDoc(doc(invitations,token),{text:message,createdAt:serverTimestamp()});
  const url=origin+'/invitacion/'+token;
  return {url,qr:await QRCode.toDataURL(url,{width:600,margin:4,errorCorrectionLevel:'M'})};
}

async function readInvitation(identifier) {
  let token=identifier;
  if(!/^[A-Za-z0-9_-]{32}$/.test(token)) {
    if(!/^[tz][A-Za-z0-9_-]{1,2400}$/.test(token))throw Error('Esta invitación no está disponible.');
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
    token=[...new Uint8Array(hash)].map(value=>value.toString(16).padStart(2,'0')).join('');
  }
  const snapshot=await getDoc(doc(invitations,token));
  if(!snapshot.exists())throw Error('Esta invitación no está disponible.');
  return {text:snapshot.data().text,url:origin+'/invitacion/'+identifier};
}

async function openCode(input) {
  const code=text(input,40).toUpperCase();
  if(!/^ML-[A-F0-9]{32}$/.test(code))throw Error('Comprueba el código de regalo.');
  const pointer=await getDoc(doc(access,code));
  if(!pointer.exists())throw Error('No encontramos tu código de regalo.');
  const token=pointer.data().token;
  const snapshot=await getDoc(doc(gifts,token));
  if(!snapshot.exists())throw Error('Este bono no está disponible.');
  const view=giftView(token,snapshot.data(),code);
  if(['void','expired'].includes(view.status))throw Error('Este bono ya no está disponible.');
  return view;
}

async function createGift(data) {
  await requireAdmin();
  const product=text(data.product,90),benefit=text(data.benefit,400),sender=text(data.sender,65);
  const recipient=text(data.recipient,65)||'Alguien especial',terms=text(data.terms,600),expires=text(data.expires,10);
  if(!product||!benefit||!sender)throw Error('Completa los datos del regalo y de quien regala.');
  let expiresAt=null;
  if(expires) {
    const expiry=new Date(expires+'T23:59:59-05:00');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(expires)||Number.isNaN(expiry.getTime())||expiry.getTime()<=Date.now())throw Error('Escribe una fecha de vencimiento válida y vigente.');
    expiresAt=Timestamp.fromDate(expiry);
  }
  const id='MUS-'+randomHex(5),code='ML-'+randomHex(16),token=randomToken();
  const value={id,product,benefit,terms,sender,recipient,expires,expiresAt,createdAt:serverTimestamp(),status:'issued',chosenText:dedication(data.text),finalizedAt:null,changedAt:null};
  const batch=writeBatch(db);
  batch.set(doc(gifts,token),value);
  batch.set(doc(access,code),{id,token});
  await batch.commit();
  return giftView(token,(await getDoc(doc(gifts,token))).data(),code);
}

async function listGifts() {
  await requireAdmin();
  const [giftDocs,accessDocs]=await Promise.all([getDocs(gifts),getDocs(access)]);
  const codes=new Map(accessDocs.docs.map(snapshot=>[snapshot.data().token,snapshot.id]));
  return {gifts:giftDocs.docs.map(snapshot=>giftView(snapshot.id,snapshot.data(),codes.get(snapshot.id)||''))
    .sort((a,b)=>b.created.localeCompare(a.created))};
}

async function finalize(data) {
  const gift=await openCode(data.code);
  const message=dedication(data.text);
  if(!message)throw Error('Escribe tu dedicatoria.');
  const reference=doc(gifts,gift.token);
  await runTransaction(db,async transaction=>{
    const snapshot=await transaction.get(reference);
    if(!snapshot.exists()||state(snapshot.data())!=='issued')throw Error('Este bono ya no puede editarse.');
    transaction.update(reference,{chosenText:message,status:'finalized',changedAt:serverTimestamp(),finalizedAt:serverTimestamp()});
  });
  return giftView(gift.token,(await getDoc(reference)).data(),gift.code);
}

async function updateGift(data) {
  await requireAdmin();
  const snapshots=await getDocs(gifts);
  const found=snapshots.docs.find(snapshot=>snapshot.data().id===data.id);
  if(!found)throw Error('Bono no encontrado.');
  await runTransaction(db,async transaction=>{
    const snapshot=await transaction.get(found.ref);
    const current=snapshot.data();
    if(data.status==='redeemed'&&state(current)!=='finalized')throw Error('Solo se redimen bonos vigentes y finalizados.');
    if(data.status==='void'&&!['issued','finalized'].includes(current.status))throw Error('Este bono ya no se puede anular.');
    if(!['void','redeemed'].includes(data.status))throw Error('Estado inválido.');
    transaction.update(found.ref,{status:data.status,changedAt:serverTimestamp()});
  });
  return {ok:true};
}

window.crmApi={async request(route,data) {
  try{
    if(route==='/config')return {demo:false,cloud:true,base:origin};
    if(route==='/admin/session')return {authenticated:await isAdmin()};
    if(route==='/admin/login')return login();
    if(route==='/admin/logout'){await signOut(auth);return {ok:true};}
    if(route==='/admin/gifts')return listGifts();
    if(route==='/admin/create')return createGift(data);
    if(route==='/admin/status')return updateGift(data);
    if(route==='/invitations')return await createInvitation(data);
    if(route.startsWith('/invitation/'))return await readInvitation(route.slice('/invitation/'.length));
    if(route==='/studio/open')return openCode(data.code);
    if(route==='/studio/finalize')return finalize(data);
    if(route==='/studio/qr'){
      const gift=await openCode(data.code);
      if(!['finalized','redeemed'].includes(gift.status))throw Error('Finaliza primero la tarjeta.');
      return {url:gift.gift,qr:await QRCode.toDataURL(gift.gift,{width:600,margin:4,errorCorrectionLevel:'M'})};
    }
    if(route.startsWith('/gift/')){
      const token=route.slice('/gift/'.length);
      if(!/^[A-Za-z0-9_-]{32}$/.test(token))throw Error('Este regalo no está disponible.');
      const snapshot=await getDoc(doc(gifts,token));
      if(!snapshot.exists()||!snapshot.data().finalizedAt)throw Error('Este regalo todavía no está disponible.');
      return publicView(token,snapshot.data());
    }
    throw Error('No encontramos esa operación.');
  }catch(error){
    if(error.code==='permission-denied')throw Error('No tienes permiso para realizar esta operación.');
    throw error;
  }
}};
