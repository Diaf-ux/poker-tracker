const origin = 'https://poker-trainer-test.pages.dev'
const player = 'f82d3f2b-152b-4439-b7ee-2b28b624f9b9'
const publicKey = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d'
const headers = {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply = (status, body={}) => Response.json(body,{status,headers})
async function verify(raw, bot, allowed) {
  const data = new URLSearchParams(raw)
  if (new Set(data.keys()).size !== data.size || [...data].some(([k,v])=>!/^[a-zA-Z0-9_]+$/.test(k)||/[\r\n]/.test(v))) return false
  const age = Date.now()/1000 - Number(data.get('auth_date'))
  if (!(age>=-30 && age<=600)) return false
  const sig = data.get('signature') || ''
  if (!/^[\w-]{86}(==)?$/.test(sig)) return false
  data.delete('signature')
  data.delete('hash')
  data.sort()
  const msg = bot+':WebAppData\n'+[...data].map(([k,v])=>k+'='+v).join('\n')
  const key = await crypto.subtle.importKey('raw',Uint8Array.from(publicKey.match(/../g),x=>parseInt(x,16)),'Ed25519',false,['verify'])
  const bytes = Uint8Array.from(atob(sig.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0))
  if (!await crypto.subtle.verify('Ed25519',key,bytes,new TextEncoder().encode(msg))) return false
  const id = JSON.parse(data.get('user')).id
  return Number.isSafeInteger(id) && String(id)===allowed
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers})
  if(req.method!=='POST'||req.headers.get('origin')!==origin) return reply(403)
  const bot=Deno.env.get('TRAINER_BOT_ID'), allowed=Deno.env.get('TRAINER_DIMA_ID')
  if(![bot,allowed].every(v=>/^[1-9]\d{0,15}$/.test(v))) return reply(503)
  try {
    const raw=await req.text()
    if(raw.length>16384 || !await verify(raw,bot,allowed)) return reply(403)
  } catch {return reply(403)}
  try {
    const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const url=Deno.env.get('SUPABASE_URL')+'/rest/v1/players?id=eq.'+player+'&name=eq.Dima&select=name'
    const auth={apikey:key,Authorization:'Bearer '+key}
    const current=await fetch(url+'&telegram_user_id=eq.'+allowed,{headers:auth})
    if(!current.ok) return reply(503)
    if((await current.json()).length===1) return reply(200,{name:'Dima'})
    const bind=await fetch(url+'&telegram_user_id=is.null',{method:'PATCH',
      headers:{...auth,'Content-Type':'application/json',Prefer:'return=representation'},
      body:JSON.stringify({telegram_user_id:allowed})})
    if(!bind.ok) return reply(503)
    return (await bind.json()).length===1?reply(200,{name:'Dima'}):reply(409)
  } catch {return reply(503)}
})
