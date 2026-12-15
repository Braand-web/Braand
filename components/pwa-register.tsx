'use client';

// Registers the static-shell service worker (public/sw.js). Registration is
// best-effort: unsupported browsers simply keep the normal web app.
import {useEffect} from 'react';

export function PwaRegister(){
 useEffect(()=>{
  if(!('serviceWorker' in navigator))return;
  navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{/* offline shell is optional */});
 },[]);
 return null;
}
