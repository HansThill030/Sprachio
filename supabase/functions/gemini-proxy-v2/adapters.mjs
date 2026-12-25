import {ApiError,boundedJson} from './handler.mjs';
const fail=(status,code)=>{throw new ApiError(status,code);};
export function createAdapters({url,anonKey,serviceKey,geminiKey,model,fetchImpl=fetch}){
  if(!url||!anonKey||!serviceKey||(geminiKey&&!/^gemini-[a-zA-Z0-9.-]+$/.test(model||'')))throw Error('Missing server configuration');
  const base=new URL(url);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('Invalid server URL');
  async function call(path,opts={},ms=10000){return fetchImpl(new URL(path,base),{...opts,signal:AbortSignal.timeout(ms),redirect:'error'});}
  const caller=token=>({apikey:anonKey,Authorization:'Bearer '+token});
  async function select(table,params,token){
    const res=await call('/rest/v1/'+table+'?'+new URLSearchParams({...params,limit:'2'}),{headers:caller(token)});
    if(!res.ok)fail(503,'authorization_unavailable');
    const rows=await boundedJson(res,180000,502);
    if(!Array.isArray(rows))fail(503,'authorization_unavailable');
    return rows.length===1?rows[0]:null;
  }
  async function isTeacher(id,token){
    const p=await select('perfis',{user_id:'eq.'+id,select:'user_id,role'},token);
    return p?.user_id===id&&['teacher','admin'].includes(p.role);
  }
  async function ownsClass(id,classId,token){
    const c=await select('turmas',{id:'eq.'+classId,professor_id:'eq.'+id,select:'id,professor_id'},token);
    return c?.id===classId&&c.professor_id===id;
  }
  async function serviceRpc(name,body){
    const res=await call('/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!res.ok)fail(503,'privacy_service_unavailable');
    return boundedJson(res,180000,502);
  }
  return {
    authenticate:async token=>{
      if(token===anonKey||token===serviceKey)return null;
      const res=await call('/auth/v1/user',{headers:caller(token)});
      if([401,403].includes(res.status))return null;
      if(!res.ok)fail(503,'authentication_unavailable');
      return boundedJson(res,100000,502);
    },
    authorizeClass:async(id,classId,token)=>await isTeacher(id,token)&&await ownsClass(id,classId,token),
    privacyPreferences:async(actor,request,action,policy,practice,school)=>serviceRpc('sprach_privacy_preferences',{p_actor:actor,p_request:request,p_action:action,p_policy:policy,p_practice:practice,p_school:school}),
    privacyGate:async(actor,operation,scope)=>serviceRpc('sprach_ai_privacy_gate',{p_actor:actor,p_operation:operation,p_scope:scope}),
    recordUsage:async(actor,request,action,redactions)=>serviceRpc('sprach_ai_usage',{p_actor:actor,p_request:request,p_action:action,p_redactions:redactions}),
    schoolReview:async(actor,delivery,request,action,version,feedback,reason)=>{
      const res=await call('/rest/v1/rpc/sprach_school_review',{method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify({p_actor:actor,p_delivery:delivery,p_request:request,p_action:action,p_version:version,p_feedback:feedback,p_reason:reason})});
      if(!res.ok)fail(503,'review_unavailable');
      return boundedJson(res,180000,502);
    },
    schoolAttempt:async(actor,delivery,request,action,feedback=null)=>{
      const res=await call('/rest/v1/rpc/sprach_school_attempt',{method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify({p_actor:actor,p_delivery:delivery,p_request:request,p_action:action,p_feedback:feedback})});
      if(!res.ok)fail(503,'school_operation_unavailable');
      return boundedJson(res,180000,502);
    },
    reserve:async(userId,requestId,operation,maxTokens)=>{
      const res=await call('/rest/v1/rpc/sprach_reserve_ai_quota',{method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify({p_user:userId,p_request:requestId,p_operation:operation,p_max_tokens:maxTokens})});
      if(!res.ok)fail(503,'quota_unavailable');
      return boundedJson(res,1000,502);
    },
    generate:async({prompt,images,maxTokens})=>{
      if(!geminiKey||!model)throw Error('External provider disabled');
      const parts=[{text:prompt},...images.map(i=>({inline_data:{mime_type:i.mimeType,data:i.data}}))];
      const res=await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),headers:{'x-goog-api-key':geminiKey,'Content-Type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts}],generationConfig:{maxOutputTokens:maxTokens,temperature:0.4}})});
      if(!res.ok)fail(502,'model_unavailable');
      const data=await boundedJson(res,350000,502);
      const c=data?.candidates?.[0];
      if(c?.finishReason!=='STOP'||!Array.isArray(c?.content?.parts))fail(502,'invalid_model_output');
      return c.content.parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('');
    }
  };
}
