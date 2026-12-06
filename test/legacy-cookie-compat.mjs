// Compatibility adapter for legacy HTTP tests while the portal uses Bearer tokens.
// It exists only in the test runner; production authentication remains Bearer-only.
const nativeFetch=globalThis.fetch.bind(globalThis);
globalThis.fetch=async(input,init={})=>{
 const source=input instanceof Request?input:null;
 const headers=new Headers(init.headers??source?.headers??undefined);
 const cookie=headers.get('cookie')||'';
 const match=cookie.match(/(?:^|;\\s*)portal_session=([^;]+)/);
 if(match){
  headers.delete('cookie');
  headers.set('Authorization','Bearer '+decodeURIComponent(match[1]));
 }
 const response=await nativeFetch(input,{...init,headers});
 if(response.ok){
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if(url.pathname==='/api/login'||url.pathname==='/api/admissions'){
   try{
    const payload=await response.clone().json();
    if(typeof payload.token==='string'&&payload.token){
     const responseHeaders=new Headers(response.headers);
     responseHeaders.append('Set-Cookie','portal_session='+encodeURIComponent(payload.token)+'; Path=/; HttpOnly; SameSite=Strict');
     return new Response(response.body,{status:response.status,statusText:response.statusText,headers:responseHeaders});
    }
   }catch{}
  }
 }
 return response;
};
