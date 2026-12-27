// Client contract for the explicitly enabled staging RPCs. No fallback on RPC failure.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const accessV2Enabled=config=>config?.SPRACH_ACCESS_V2===true;
export function invitationCode(crypto=globalThis.crypto){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes=new Uint8Array(6);crypto.getRandomValues(bytes);
  // 32-character alphabet, exactly 8 possible byte values per symbol.
  return Array.from(bytes,b=>alphabet[b%32]).join('');
}
async function rpc(request,name,body,owner,currentOwner,allowed){
  if(!owner||currentOwner()!==owner)throw Error('session_changed');
  const response=await request('rpc/'+name,{method:'POST',body:JSON.stringify(body)});
  if(currentOwner()!==owner)throw Error('session_changed');
  if(!response.ok)throw Error('operation_unconfirmed');
  const result=await response.json();
  if(currentOwner()!==owner||!allowed.includes(result))throw Error('operation_unconfirmed');
  return result;
}
export async function joinClass(request,code,owner,currentOwner){
  if(typeof code!=='string'||!/^[A-Z0-9]{6}$/.test(code))return 'unavailable';
  return rpc(request,'sprach_join_class',{p_code:code},owner,currentOwner,['joined','requested','already_member','limit','unavailable','denied']);
}
export async function removeMember(request,classId,memberId,owner,currentOwner){
  if(!UUID.test(classId||'')||!UUID.test(memberId||''))return 'unavailable';
  return rpc(request,'sprach_remove_member',{p_class:classId,p_member:memberId},owner,currentOwner,['removed','unavailable','denied']);
}
export async function changeRole(request,target,expected,next,owner,currentOwner){
  if(!UUID.test(target||'')||target.toLowerCase()===String(owner).toLowerCase()||!['student','teacher'].includes(expected)||!['student','teacher'].includes(next)||expected===next)return 'denied';
  return rpc(request,'sprach_change_role',{p_target:target,p_expected:expected,p_new:next},owner,currentOwner,['changed','denied','unavailable','blocked']);
}
