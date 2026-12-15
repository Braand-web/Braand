'use client';

// Browser dictation (Web Speech API, French) with honest degradation:
// unsupported browsers, denied microphone and recognition errors are said
// plainly, and the typed composer always remains available. No audio is
// sent to Braand by this component; recognition is the browser's own.
import {useEffect,useRef,useState} from 'react';
import {Mic,Square} from 'lucide-react';

type RecognitionResult={isFinal:boolean;0:{transcript:string}};
type RecognitionEvent={resultIndex:number;results:ArrayLike<RecognitionResult>};
type Recognition={
 lang:string;interimResults:boolean;continuous:boolean;
 onresult:((event:RecognitionEvent)=>void)|null;
 onerror:((event:{error:string})=>void)|null;
 onend:(()=>void)|null;
 start:()=>void;stop:()=>void;abort:()=>void;
};
function recognitionCtor(): (new()=>Recognition)|null {
 if (typeof window==='undefined') return null;
 const w=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
 return w.SpeechRecognition||w.webkitSpeechRecognition||null;
}
export const dictationSupported=()=>recognitionCtor()!==null;

export function VoiceDictation({onText,onNotice,disabled,label='Dicter votre demande'}:{
 onText:(text:string)=>void;onNotice:(message:string)=>void;disabled?:boolean;label?:string;
}){
 const [listening,setListening]=useState(false),[interim,setInterim]=useState('');
 const recognition=useRef<Recognition|null>(null);
 useEffect(()=>()=>{recognition.current?.abort();},[]);
 const stop=()=>{recognition.current?.stop();};
 const start=()=>{
  if(listening){stop();return;}
  const Ctor=recognitionCtor();
  if(!Ctor){onNotice('Dictée non proposée par ce navigateur : tapez votre demande, ou importez une note vocale audio.');return;}
  const rec=new Ctor();
  rec.lang='fr-FR';rec.interimResults=true;rec.continuous=true;
  rec.onresult=(event)=>{
   let final='',pending='';
   for(let i=event.resultIndex;i<event.results.length;i++){
    const result=event.results[i];
    if(result.isFinal)final+=result[0].transcript;else pending+=result[0].transcript;
   }
   setInterim(pending);
   if(final.trim())onText(final.trim());
  };
  rec.onerror=(event)=>{
   setListening(false);setInterim('');
   onNotice(event.error==='not-allowed'||event.error==='service-not-allowed'
    ?'Microphone refusé : autorisez le micro dans votre navigateur, ou tapez votre demande.'
    :event.error==='no-speech'?'Aucune voix entendue : réessayez en parlant près du micro.'
    :event.error==='network'?'Dictée interrompue (réseau du navigateur) : tapez votre demande ou réessayez.'
    :'Dictée interrompue : tapez votre demande ou réessayez.');
  };
  rec.onend=()=>{setListening(false);setInterim('');recognition.current=null;};
  recognition.current=rec;
  try{rec.start();setListening(true);}catch{onNotice('Dictée indisponible pour le moment : tapez votre demande.');}
 };
 return <>
  <button type="button" className="icon-button" aria-label={listening?'Arrêter la dictée':label}
   aria-pressed={listening} title={listening?'Arrêter la dictée':label+' (français, via votre navigateur)'}
   onClick={start} disabled={disabled}>
   {listening?<Square size={17}/>:<Mic size={19}/>}
  </button>
  {listening&&<span role="status" aria-live="polite" style={{fontSize:12,opacity:.75,maxWidth:180,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
   {interim||'Je vous écoute…'}</span>}
 </>;
}
