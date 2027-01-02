'use strict';
const {invalid}=require('./gate.cjs');

// Sole adapter to Supabase Auth. No admin key, password verifier, token
// persistence, user_metadata role or real email outside Auth.
function provider({url,publishable,origin,lab=false}){
  if(lab ? !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) :
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co\/auth\/v1$/.test(url) ||
    !/^sb_publishable_[\w-]+$/.test(publishable)) throw Error('Auth unavailable');
  async function call(path,body,token,method='POST') {
    const response=await fetch(url+path,{method,redirect:'error',cache:'no-store',
      headers:{'Content-Type':'application/json',apikey:publishable,...(token?{Authorization:'Bearer '+token}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
    const value=await response.json().catch(()=>({}));
    if(!response.ok){
      if(response.status===429)invalid(429,'limit');
      if(value.error_code==='weak_password')invalid(422,'weak');
      if(path.startsWith('/otp')) invalid(503,'mail');
      if(path.startsWith('/token?grant_type=pkce'))invalid(403,'link');
      invalid(response.status>=500?503:401);
    }
    return value;
  }
  async function token(path,body){
    const grant=await call('/token?grant_type='+path,body);
    if(!grant.access_token) invalid(401);
    const user=await call('/user',undefined,grant.access_token,'GET');
    if(!user.id || !user.email_confirmed_at || user.is_anonymous || !user.email)invalid(401);
    return {id:user.id,email:user.email.toLowerCase(),token:grant.access_token};
  }
  return {
    begin:(email,ticket,challenge,create_user)=>call('/otp?redirect_to='+encodeURIComponent(origin+'/'),{
      email,create_user,data:{si_ticket:ticket},code_challenge_method:'s256',code_challenge:challenge
    }),
    exchange:(auth_code,code_verifier)=>token('pkce',{auth_code,code_verifier}),
    password:(access,password)=>call('/user',{password},access,'PUT'),
    login:(email,password)=>token('password',{email,password}),
    release:access=>call('/logout?scope=local',null,access).catch(()=>{}),
  };
}
module.exports={ provider };
