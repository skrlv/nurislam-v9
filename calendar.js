// Use Moscow civil time for today. Arithmetic on plain calendar dates stays
// independent of the visitor's time zone and daylight saving changes.
const localDay = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'})
const short = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'})
const long = new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'UTC'})
const month = new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'})
const today = () => localDay.format(new Date())
const iso = d => d.toISOString().slice(0,10)
const day = str => new Date(str+'T00:00:00Z')
const add = (str,n) => iso(new Date(+day(str)+n*86400000))
const monthOf = str => str.slice(0,7)+'-01'
function shift(str,n) {
  const d = day(monthOf(str))
  d.setUTCMonth(d.getUTCMonth()+n)
  return iso(d)
}
function label(time,str) {
  const date = day(str)
  const v = short.format(date)
  time.textContent = v
  time.dateTime = str
  time.title = long.format(date)
  time.setAttribute('aria-label',time.title)
  time.className = v.length > 9 ? 'long' : v.length > 7 ? 'medium' : ''
}

export function initCalendar() {
  const cal = document.querySelector('#calendar')
  const fields = [...cal.querySelectorAll('[data-end]')]
  const home = [...document.querySelectorAll('.period button')]
  const days = cal.querySelector('.days')
  const back = cal.querySelector('#prevMonth'), next = cal.querySelector('#nextMonth')
  let start = today()
  let period = [start,add(start,2)]
  let draft, end, visible, focus
  function paintDates() {
    home.forEach((b,i)=>label(b.querySelector('time'),period[i]))
  }
  function render(refocus=false) {
    const min = end ? add(draft[0],1) : today()
    fields.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(i===end))
      label(b.querySelector('time'),draft[i])
    })
    back.disabled = visible <= monthOf(min)
    next.disabled = visible >= '9999-12-01'
    cal.querySelector('.month-head strong').textContent = month.format(day(visible)).replace(/ г\.$/,'')
    cal.querySelector('#cal-help').textContent = end ? 'Выберите день возврата, минимум через сутки.' : 'Выберите день получения в Дагестане.'
    days.replaceChildren()
    const offset = (day(visible).getUTCDay()+6)%7
    for (let date = visible; monthOf(date) === visible; date=add(date,1)) {
      const b = document.createElement('button')
      if (date === visible) b.style.gridColumnStart = String(offset+1)
      b.textContent = day(date).getUTCDate()
      b.dataset.day = date
      b.setAttribute('aria-label',long.format(day(date)))
      b.setAttribute('aria-pressed',String(draft.includes(date)))
      if (date === today()) b.setAttribute('aria-current','date')
      if (date>draft[0] && date<draft[1]) b.className = 'inside'
      b.disabled = date<min || date==='9999-12-31'&&!end
      b.tabIndex = date === focus ? 0 : -1
      b.onclick = () => {
        const keyboard = b.matches(':focus-visible')
        draft[end] = date
        if (!end) {
          if (draft[1] <= date) draft[1] = add(date,1)
          end = 1
          focus = add(date,1)
          visible = monthOf(focus)
        } else focus = date
        render(keyboard)
      }
      days.append(b)
      if (date==='9999-12-31') break
    }
    if (!days.querySelector('button[tabindex="0"]:enabled')) {
      const first = days.querySelector('button:enabled')
      if (first) { focus=first.dataset.day; first.tabIndex=0 }
    }
    if (refocus) days.querySelector('button[tabindex="0"]')?.focus({preventScroll:true})
  }
  function choose(i) {
    end=i
    focus=draft[i]
    visible=monthOf(focus)
    render()
  }
  function open(i) {
    const now = today()
    draft = period[0] < now ? [now,add(now,2)] : [...period]
    choose(i)
    cal.showModal()
    cal.scrollTop = 0
    fields[i].focus({preventScroll:true})
  }
  back.onclick = ()=>{ visible=shift(visible,-1);render() }
  next.onclick = ()=>{ visible=shift(visible,1);render() }
  days.onkeydown = e => {
    const n = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key]
    if (!n) return
    e.preventDefault()
    const target = add(e.target.dataset.day,n)
    if (target < (end ? add(draft[0],1) : today()) || target.length!==10 || target[0]==='+') return
    focus=target;visible=monthOf(focus);render(true)
  }
  fields.forEach((b,i)=>{b.onclick=()=>choose(i)})
  home.forEach((b,i)=>{b.onclick=()=>open(i)})
  cal.querySelector('#apply').onclick = () => {
    if (draft[0] < today() || draft[0]>=draft[1]) return choose(0)
    period = [...draft]
    paintDates()
    cal.close()
  }
  paintDates()
  return {current(){
    if (period[0]<today()) { open(0); return null }
    return [...period]
  }}
}
