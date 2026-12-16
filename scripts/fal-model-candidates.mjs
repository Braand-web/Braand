// Premium fal.ai models Braand activates, each limited to reviewed fields.
// Inputs are rebuilt from fal's own OpenAPI schema on the release runner; a
// model whose schema is missing, unbounded or differs is skipped, never guessed.
export {boundedModel} from '../lib/fal-bounds.mjs';
export const CANDIDATES=[
 {id:'google/gemini-omni-flash',name:'Omni Flash',kind:'video',tasks:['video_short','video_narrative']},
 {id:'google/gemini-omni-flash/reference-to-video',name:'Omni Flash (référence)',kind:'video',tasks:['video_reference','video_from_image']},
 {id:'google/gemini-omni-flash/image-to-video',name:'Omni Flash (image)',kind:'video',tasks:['video_from_image']},
 {id:'google/nano-banana-2.1',name:'Nano Banana 2.1',kind:'image',tasks:['image']},
 {id:'google/nano-banana-2.1/edit',name:'Nano Banana 2.1 Retouche',kind:'image',tasks:['image_edit']},
 {id:'bytedance/seedance-2.5/text-to-video',name:'Seedance 2.5',kind:'video',tasks:['video_narrative']},
 {id:'bytedance/seedance-2.5/image-to-video',name:'Seedance 2.5 (image)',kind:'video',tasks:['video_from_image']},
 {id:'bytedance/seedance-2.5/reference-to-video',name:'Seedance 2.5 (référence)',kind:'video',tasks:['video_reference']},
 {id:'bytedance/seedance-2.0/fast/text-to-video',name:'Seedance 2.0 Fast',kind:'video',tasks:['video_short']},
 {id:'openai/sora-2/text-to-video',name:'Sora 2',kind:'video',tasks:['video_narrative','video_short']},
 {id:'openai/sora-2/image-to-video',name:'Sora 2 (image)',kind:'video',tasks:['video_from_image','video_reference']},
 {id:'openai/sora-2/text-to-video/pro',name:'Sora 2 Pro',kind:'video',tasks:['video_narrative']},
 {id:'google/imagen-4',name:'Imagen 4',kind:'image',tasks:['image_precision']},
 {id:'google/imagen-4/ultra',name:'Imagen 4 Ultra',kind:'image',tasks:['image_precision']},
 {id:'fal-ai/nano-banana',name:'Nano Banana',kind:'image',tasks:['image']},
 {id:'fal-ai/nano-banana/edit',name:'Nano Banana Retouche',kind:'image',tasks:['image_edit']},
 {id:'fal-ai/bytedance/seedream/v4/text-to-image',name:'Seedream 4',kind:'image',tasks:['image']},
 {id:'fal-ai/bytedance/seedream/v4/edit',name:'Seedream 4 Retouche',kind:'image',tasks:['image_edit']},
 {id:'fal-ai/flux-pro/v1.1-ultra',name:'FLUX 1.1 Pro Ultra',kind:'image',tasks:['image_precision','image']},
 {id:'fal-ai/flux-pro/kontext',name:'FLUX Kontext Pro',kind:'image',tasks:['image_edit_precision','image_edit']},
 {id:'fal-ai/imagen4/preview/ultra',name:'Imagen 4 Ultra',kind:'image',tasks:['image_precision']},
 {id:'fal-ai/imagen4/preview/fast',name:'Imagen 4 Fast',kind:'image',tasks:['image']},
 {id:'openai/gpt-image-2.5/sunburst/text-to-image',name:'GPT Image 2.5 Sunburst',kind:'image',tasks:['image_precision','image']},
 {id:'openai/gpt-image-2.5/sunburst/edit',name:'GPT Image 2.5 Sunburst Retouche',kind:'image',tasks:['image_edit_precision','image_edit']},
 {id:'openai/gpt-image-2.5/flare/text-to-image',name:'GPT Image 2.5 Flare',kind:'image',tasks:['image','image_precision']},
 {id:'openai/gpt-image-2.5/flare/edit',name:'GPT Image 2.5 Flare Retouche',kind:'image',tasks:['image_edit','image_edit_precision']},
 {id:'openai/gpt-image-2',name:'GPT Image 2',kind:'image',tasks:['image']},
 {id:'openai/gpt-image-2/edit',name:'GPT Image 2 Retouche',kind:'image',tasks:['image_edit']},
 {id:'fal-ai/gpt-image-1/text-to-image',name:'GPT Image 1',kind:'image',tasks:['image']},
 {id:'fal-ai/sora-2/text-to-video',name:'Sora 2',kind:'video',tasks:['video_narrative','video_short']},
 {id:'fal-ai/sora-2/image-to-video',name:'Sora 2 (image)',kind:'video',tasks:['video_from_image','video_reference']},
 {id:'fal-ai/sora-2/text-to-video/pro',name:'Sora 2 Pro',kind:'video',tasks:['video_narrative']},
 {id:'fal-ai/ideogram/v3',name:'Ideogram 3 (texte dans l’image)',kind:'image',tasks:['image_precision']},
 {id:'fal-ai/kling-video/v2.1/master/text-to-video',name:'Kling 2.1 Master',kind:'video',tasks:['video_narrative','video_short']},
 {id:'fal-ai/kling-video/v2.1/master/image-to-video',name:'Kling 2.1 Master (image)',kind:'video',tasks:['video_from_image','video_reference']},
 {id:'fal-ai/veo3/fast',name:'Veo 3 Fast',kind:'video',tasks:['video_short','video_narrative']},
 {id:'fal-ai/bytedance/seedance/v1/pro/image-to-video',name:'Seedance Pro (image)',kind:'video',tasks:['video_from_image']},
 {id:'fal-ai/minimax/hailuo-02/standard/image-to-video',name:'Hailuo 02 (image)',kind:'video',tasks:['video_from_image']},
 {id:'veed/fabric-1.0',name:'VEED Fabric (UGC)',kind:'video',tasks:['video_ugc']},
 {id:'fal-ai/bytedance/omnihuman',name:'OmniHuman (UGC)',kind:'video',tasks:['video_ugc']},
 {id:'fal-ai/clarity-upscaler',name:'Clarity Upscaler',kind:'image',tasks:['image_upscale']},
 {id:'fal-ai/birefnet/v2',name:'BiRefNet (détourage)',kind:'image',tasks:['image_background_removal']},
 // Voix : facturée aux 1000 caractères (champ texte borné). Musique : une
 // piste par requête depuis un prompt borné — l'unité réelle de fal reste
 // vérifiée en direct avant tout devis (échec fermé en cas d'écart). La
 // transcription attend l'unité réelle de fal (durée de l'audio non bornable
 // depuis le schéma).
 {id:'elevenlabs/tts/eleven-v4',name:'Eleven v4 (voix)',kind:'audio',tasks:['audio_speech']},
 {id:'fal-ai/lyria2',name:'Lyria 2 (musique)',kind:'audio',tasks:['audio_music']},
];

