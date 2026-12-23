const assert=require('node:assert/strict'), crypto=require('node:crypto')
const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519')
const key=publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex')
const src=require('fs').readFileSync(__dirname+'/../supabase/functions/trainer-login/index.js','utf8')
let handler,bound=null,writes=0
const env={TRAINER_BOT_ID:'123',TRAINER_DIMA_ID:'456'}
new Function('Deno','fetch',src.replace(/[0-9a-f]{64}/,key))({env:{get:k=>env[k]},serve:f=>handler=f},async(url,o)=>{
  assert(url.includes('name=eq.Dima'))
  if(o.method==='PATCH'){
    assert(url.includes('telegram_user_id=is.null'))
    if(bound) return Response.json([])
    bound=JSON.parse(o.body).telegram_user_id
    writes++
  }
  return Response.json(bound==='456'?[{name:'Dima'}]:[])
})
async function run(id,age=0,bot='123',suffix=''){
  const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)-age),user:JSON.stringify({id})})
  const msg=bot+':WebAppData\nauth_date='+p.get('auth_date')+'\nuser='+p.get('user')
  p.set('signature',crypto.sign(null,Buffer.from(msg),privateKey).toString('base64url'))
  return (await handler(new Request('https://localhost',{method:'POST',headers:{origin:'https://poker-trainer-test.pages.dev'},body:p.toString()+suffix}))).status
}
;(async()=>{
  for(const args of [[457],[456,700],[456,0,'124'],[456,0,'123','&user=bad'],[456,0,'123','&extra=bad']])assert.equal(await run(...args),403)
  assert.equal(writes,0)
  assert.equal(await run(456),200)
  assert.equal(await run(456),200)
  assert.equal(writes,1)
  bound='999'
  assert.equal(await run(456),409)
  delete env.TRAINER_DIMA_ID
  assert.equal(await run(456),503)
  console.log('login tests passed')
})()
