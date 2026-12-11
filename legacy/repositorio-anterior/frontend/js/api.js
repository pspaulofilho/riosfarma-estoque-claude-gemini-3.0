// API no mesmo servidor para execução local; HTTPS autorizado para hospedagem estática.
export const hosted = !['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const staticHost = /(?:^|\.)(?:github\.io|netlify\.app)$/.test(location.hostname);
export function normalizeApi(value) {
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw Error('Informe somente a origem HTTPS do servidor autorizado, sem caminhos.');
  return url.origin;
}
const configured=window.RIOSFARMA_API || (hosted ? localStorage.getItem('rios_api') : '') || '';
let BASE='';
try { if(configured) BASE=normalizeApi(configured); } catch { /* configuração inválida: pedir correção */ }
export let token=sessionStorage.getItem('rios_session')||'';
if (sessionStorage.getItem('rios_session_origin') !== (BASE || location.origin)) { token=''; sessionStorage.removeItem('rios_session'); }
export function setToken(t){token=t;sessionStorage.setItem('rios_session',t);sessionStorage.setItem('rios_session_origin',BASE||location.origin)}
export async function api(path,body){
  if(staticHost&&!BASE)throw Error('Configure o endereço HTTPS do backend autorizado na tela de login.');
  let response;
  try { response=await fetch(BASE+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}); }
  catch { throw Error('Não foi possível conectar ao servidor. Confira a URL HTTPS, a rede e a configuração CORS.'); }
  let data; try {data=await response.json()} catch {throw Error('O endereço não respondeu como servidor da API. Confira o backend autorizado.');}
  if(!response.ok)throw Error(data.error||'Falha na operação');return data;
}
