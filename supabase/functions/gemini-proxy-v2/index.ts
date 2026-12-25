// Deliberately separate from the deployed gemini-proxy. Staging only.
import { createHandler } from './handler.mjs';
import { createAdapters } from './adapters.mjs';
import { mockGenerate } from './privacy.mjs';
const env=(key:string)=>Deno.env.get(key) ?? '';
const origins=env('SPRACH_AI_ALLOWED_ORIGINS').split(',').map(x=>x.trim()).filter(Boolean);
if(env('SPRACH_AI_PROVIDER_MODE')!=='mock'||env('SPRACH_AI_STAGE_ENABLED')!=='true'||!origins.length||origins.some(x=>{try {const u=new URL(x);return u.protocol!=='https:'||u.origin!==x;}catch{return true;}}))throw Error('Staging not configured');
Deno.serve(createHandler({...createAdapters({url:env('SUPABASE_URL'),anonKey:env('SUPABASE_ANON_KEY'),serviceKey:env('SUPABASE_SERVICE_ROLE_KEY'),geminiKey:'',model:''}),generate:mockGenerate,origins}));
