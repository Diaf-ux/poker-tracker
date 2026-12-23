(async()=>{
  const raw=new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')
  if(!raw) return
  const box=document.getElementById('profile')
  const status=document.getElementById('login-status')
  try {
    const id=JSON.parse(new URLSearchParams(raw).get('user')).id
    if(!Number.isSafeInteger(id)) return
    document.getElementById('my-id').textContent='Твой Telegram ID · '+id
  } catch {return}
  box.hidden=false
  status.textContent='Проверяю вход…'
  try {
    const res=await fetch('https://ipkjsupqcrinzybfpdfh.supabase.co/functions/v1/trainer-login',{
      method:'POST',body:raw,credentials:'omit',signal:AbortSignal.timeout(9000)})
    if(res.ok && (await res.json()).name==='Dima'){
      box.querySelector('summary').textContent='♠ Dima · Личный кабинет'
      status.textContent='Вход через Telegram подтверждён. История тренировок пока не сохраняется.'
      return
    }
    status.textContent=res.status===403?'Вход закрыт или данные устарели. Открой приложение заново через бота.':'Кабинет пока недоступен. Можно тренироваться как гость.'
  } catch {status.textContent='Не удалось подключиться. Тренировка доступна без входа.'}
})()
