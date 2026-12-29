const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Moscow'})
const displayDate = new Intl.DateTimeFormat('ru-RU', {timeZone:'Europe/Moscow', day:'numeric', month:'long'})
const plural = new Intl.PluralRules('ru')
const events = {wedding:'Свадьба', meeting:'Встреча', party:'Праздник', other:'Другое'}
const numericDate = date => date.split('-').reverse().join('.')

function duration(date, returnDate) {
  // ISO calendar dates parse at UTC midnight, independently of the device zone.
  const days = (Date.parse(returnDate) - Date.parse(date)) / 86400000
  return days + ' ' + ({one:'день', few:'дня', many:'дней'})[plural.select(days)]
}

function contacts(kind) {
  return `
    <div class="request-fields request-contacts">
      <label>Ваше имя<input name="name" placeholder="Имя" maxlength="80" autocomplete="section-${kind} name" required></label>
      <label>Телефон<input name="phone" type="tel" inputmode="tel" placeholder="+7 000 000-00-00" maxlength="40" autocomplete="section-${kind} tel" required></label>
      <label>Комментарий <span>по желанию</span><textarea name="comment" maxlength="1000" rows="2"
        placeholder="${kind==='rental'?'Где удобно забрать машину?':'Остановки, ожидание, цвет салона'}"></textarea></label>
    </div>
    <p class="request-hint">Сначала вы увидите текст заявки. Отправить её можно будет в WhatsApp.</p>
    <div role="alert"></div>
    <button class="request-action" type="submit">Подготовить сообщение</button>`
}

const markup = `
  <dialog id="booking" class="request" aria-labelledby="orderTitle">
    <div class="request-head">
      <span>Аренда · <span id="duration"></span></span>
      <button type="button" data-dismiss>Закрыть</button>
    </div>
    <form id="order">
      <div class="request-rental">
        <div class="request-car">
          <h2 id="orderTitle" tabindex="-1" autofocus><span></span><span></span><b></b></h2>
          <img id="rentalPhoto" alt="">
        </div>
        <div class="request-dates">
          <p>Получение<time id="rentalDate"></time></p>
          <p>Возврат<time id="rentalReturn"></time></p>
        </div>
      </div>
      <div class="request-body">${contacts('rental')}</div>
    </form>
  </dialog>
  <dialog id="composition" class="request" aria-labelledby="lineupTitle">
    <div class="request-head">
      <span>Свадьбы и кортежи</span>
      <button type="button" data-dismiss>Закрыть</button>
    </div>
    <section id="requestEditor">
      <div class="request-intro">
        <h2 id="lineupTitle" tabindex="-1" autofocus>Состав кортежа</h2>
        <button type="button" class="request-link" id="trips" aria-haspopup="dialog">Посмотреть выезды</button>
      </div>
      <div class="request-body">
        <div class="request-line">
          <span id="amount" aria-live="polite"></span>
          <button type="button" id="undoCars">Отменить</button>
          <button type="button" id="resetCars">Очистить</button>
        </div>
        <div id="counts"></div>
        <button id="helpCars" type="button" class="request-link" aria-pressed="false">Попросить подобрать машины</button>
        <p class="request-hint" id="composeHint"></p>
        <button type="button" id="applyCars" class="request-action">Дата и маршрут</button>
      </div>
    </section>
    <form id="weddingOrder" hidden>
      <div class="request-intro">
        <h2 id="weddingTitle" tabindex="-1">Дата и маршрут</h2>
        <button type="button" id="editCars" class="request-link">Изменить состав</button>
        <p id="summary"></p>
      </div>
      <div class="request-body">
        <div class="request-fields request-trip">
          <label>Повод<select name="event">${Object.entries(events).map(([value,name])=>`<option value="${value}">${name}</option>`).join('')}</select></label>
          <label>Дата подачи<span class="request-native"><input name="date" type="date" required><span aria-hidden="true"></span></span></label>
          <label>Время <span>по желанию</span><span class="request-native"><input name="time" type="time"><span aria-hidden="true"></span></span></label>
          <label>Откуда<input name="from" maxlength="180" placeholder="Город или адрес" required></label>
          <label>Куда<input name="to" maxlength="180" placeholder="Город или адрес" required></label>
        </div>
        ${contacts('wedding')}
      </div>
    </form>
    <div id="example" hidden>
      <img alt="" width="38" height="46">
      <a target="_blank" rel="noopener noreferrer"></a>
      <button class="request-link" type="button">Убрать</button>
    </div>
  </dialog>
  <section id="receipt" hidden>
    <div class="request-intro">
      <h2 id="resultTitle" tabindex="-1">Сообщение готово</h2>
      <p hidden id="ticket"></p>
    </div>
    <div class="request-body">
      <p>Заявка ещё не отправлена. Проверьте текст и отправьте его в WhatsApp, чтобы уточнить стоимость и даты.</p>
      <div id="letter"></div>
      <a id="send" class="request-action" target="_blank" rel="noopener noreferrer">Открыть WhatsApp</a>
      <div class="request-line">
        <button type="button" id="copy">Скопировать текст</button>
        <button type="button" id="restart">Новая заявка</button>
      </div>
    </div>
  </section>`

export function initOrders({fleet,whatsapp}) {
  document.body.insertAdjacentHTML('beforeend', markup)
  const byId = id => document.getElementById(id)
  const booking = byId('booking'), composition = byId('composition')
  const order = byId('order'), weddingOrder = byId('weddingOrder'), editor = byId('requestEditor')
  const example = byId('example'), result = byId('receipt')
  let selection, frame, pending = false, copyTimer
  const lineup = ({cars, assisted}) => fleet.filter(({id})=>cars[id])
    .map(({id,name})=>name+(cars[id]>1?' × '+cars[id]:'')).join(', ') ||
    (assisted?'Прошу Нурислама подобрать автомобили':'Машины пока не выбраны')

  // Keep an independent, undoable convoy. Rental never writes to these counts.
  const history = []
  const empty = Object.fromEntries(fleet.map(({id})=>[id,0]))
  let convoy
  const rows = fleet.map(car=>{
    const row = document.createElement('div')
    row.dataset.model = car.id
    const thumbnail = document.createElement('img')
    thumbnail.alt = ''
    const name = document.createElement('span')
    name.textContent = car.name
    const output = document.createElement('output')
    output.setAttribute('aria-label',car.name)
    const step = n => {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.step = n
      button.textContent = n===1 ? '+' : '−'
      button.setAttribute('aria-label',(n===1?'Добавить ':'Убрать ')+car.name)
      button.onclick = () => pick({...convoy.cars,[car.id]:convoy.cars[car.id]+n})
      return button
    }
    const remove = step(-1), add = step(1)
    row.append(thumbnail,name,remove,output,add)
    byId('counts').append(row)
    return {row,car,thumbnail,output,remove,add}
  })
  function pick(cars, assisted=false, remember=true) {
    if (remember) history.push(convoy)
    if (history.length>60) history.shift()
    convoy = {cars,assisted}
    const n = Object.values(cars).reduce((sum,value)=>sum+value,0)
    for (const {car,output,remove,add,row} of rows) {
      const count = cars[car.id]
      remove.disabled = count===0
      add.disabled = count>=20
      output.value = count
      row.classList.toggle('included',count>0)
    }
    const noun = {one:'автомобиль',few:'автомобиля',many:'автомобилей'}[plural.select(n)]
    byId('amount').textContent = assisted?'Подбор':n+' '+noun
    byId('summary').replaceChildren(...lineup(convoy).split(', ').flatMap((name,i)=>{
      const piece = document.createElement('span')
      piece.textContent = name
      return i?[', ',piece]:[piece]
    }))
    byId('undoCars').disabled = !history.length
    byId('resetCars').disabled = !n&&!assisted
    byId('helpCars').hidden = n>0
    byId('helpCars').setAttribute('aria-pressed',String(assisted))
    byId('helpCars').textContent = assisted?'Отменить подбор':'Попросить подобрать машины'
    byId('composeHint').textContent = assisted?'Нурислам предложит машины для вашей поездки.':
      n?'Нурислам уточнит, какие машины свободны на вашу дату.':'Выберите хотя бы одну машину или попросите Нурислама помочь с подбором.'
    byId('applyCars').disabled = !n&&!assisted
    clearError(weddingOrder)
  }
  byId('undoCars').onclick = () => {
    const last = history.pop()
    if (last) pick(last.cars,last.assisted,false)
  }
  byId('resetCars').onclick = () => pick(empty)
  byId('helpCars').onclick = () => pick(empty,!convoy.assisted)
  byId('trips').onclick = () => window.dispatchEvent(new CustomEvent('trips'))
  byId('applyCars').onclick = () => show(composition,weddingOrder,'weddingTitle')
  byId('editCars').onclick = () => show(composition,editor,'lineupTitle')
  pick(empty,false,false)

  function reference() {
    return frame ? 'Кадр «'+frame.title+'» '+frame.link+'\n' : ''
  }
  function attach(item) {
    frame = item
    example.hidden = !item
    if (item) {
      example.querySelector('img').src = item.url
      const link = example.querySelector('a')
      link.href = item.link
      link.textContent = 'Как в кадре «'+item.title+'»'
    }
    weddingOrder.elements.comment.maxLength = 1000-reference().length
    weddingOrder.elements.comment.setCustomValidity('')
    clearError(weddingOrder)
  }
  example.querySelector('button').onclick = () => {
    attach(null)
    byId(editor.hidden?'editCars':'trips').focus()
  }

  // Keep native pickers, but avoid US-style date hints or WebKit's
  // apparent prefilled time when the control is empty and unfocused.
  function updateDateFields() {
    const {date,time} = weddingOrder.elements
    date.nextElementSibling.textContent = date.value ? numericDate(date.value) : 'Выберите дату'
    time.nextElementSibling.textContent = time.value || 'Не указано'
    time.nextElementSibling.classList.toggle('request-empty',!time.value)
  }
  weddingOrder.addEventListener('change',updateDateFields)

  function show(dialog,view,title) {
    for (const section of dialog.querySelectorAll(':scope > form, :scope > section')) {
      section.hidden = section!==view
    }
    if (dialog===composition && view!==result) {
      view.querySelector('.request-intro').append(example)
      weddingOrder.elements.date.min = day.format(new Date())
      updateDateFields()
    }
    dialog.setAttribute('aria-labelledby',title)
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    byId(title).focus({preventScroll:true})
  }

  function rental(car,date,returnDate) {
    if (pending) return
    selection = {event:'rental',cars:{[car.id]:1},date,returnDate}
    byId('duration').textContent = duration(date,returnDate)
    const title = byId('orderTitle')
    title.setAttribute('aria-label',car.name)
    const [brand,separator,model] = title.children
    brand.textContent = car.brand
    separator.textContent = car.name.slice(car.brand.length,-car.model.length)
    model.textContent = car.model
    byId('rentalPhoto').src = car.src
    for (const [key,value] of [['rentalDate',date],['rentalReturn',returnDate]]) {
      const time = byId(key)
      time.dateTime = value
      time.textContent = displayDate.format(new Date(value))+' '+value.slice(0,4)
    }
    clearError(order)
    show(booking,order,'orderTitle')
  }
  function wedding(item) {
    if (pending) return
    if (item!==undefined) attach(item)
    for (const {thumbnail,car} of rows) if (!thumbnail.hasAttribute('src')) thumbnail.src = car.src
    if (weddingOrder.hidden) show(composition,editor,'lineupTitle')
    else show(composition,weddingOrder,'weddingTitle')
  }

  function message(data,id) {
    const date = numericDate(data.date)
    const trip = data.event==='rental' ?
      ['Аренда '+lineup(data)+', '+duration(data.date,data.returnDate),
        'Получение: '+date,'Возврат: '+numericDate(data.returnDate)] :
      [events[data.event]+', '+date+(data.time?' в '+data.time:''),
        'Откуда: '+data.from,'Куда: '+data.to,lineup(data)]
    const question = data.event==='rental' ?
      'Подскажите, свободна ли машина и сколько будет стоить аренда?' :
      'Подскажите, какие машины свободны и сколько будет стоить поездка?'
    return ['Здравствуйте, Нурислам!',id?'Моя заявка '+id+'.':'',...trip,
      data.comment,question,
      data.name+', '+data.phone].filter(Boolean).join('\n')
  }

  function confirm(dialog,data,id) {
    const text = message(data,id)
    byId('letter').textContent = text
    byId('send').href = whatsapp+'?text='+encodeURIComponent(text)
    byId('ticket').textContent = id
    dialog.append(result)
    show(dialog,result,'resultTitle')
  }
  function resetReceipt(dialog) {
    if (result.parentElement!==dialog || result.hidden) return
    const form = dialog.querySelector('form')
    form.reset()
    for (const el of form.querySelectorAll('input,textarea')) el.setCustomValidity('')
    if (form===weddingOrder) {
      history.length = 0
      pick(empty,false,false)
      attach(null)
    }
    clearTimeout(copyTimer)
    byId('copy').textContent = 'Скопировать текст'
    byId('send').removeAttribute('href')
    byId('letter').textContent = byId('ticket').textContent = ''
    result.hidden = true
  }
  for (const dialog of [booking,composition]) {
    const leave = () => { if (!pending) dialog.close() }
    dialog.querySelector('[data-dismiss]').onclick = leave
    dialog.addEventListener('cancel',e=>{ if (pending) e.preventDefault() })
    dialog.addEventListener('close',()=>resetReceipt(dialog))
    const outside = e => {
      const r = dialog.getBoundingClientRect()
      return e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom
    }
    let down = false
    dialog.addEventListener('pointerdown',e=>{ down = outside(e) })
    dialog.addEventListener('click',e=>{
      if (down && e.target===dialog && outside(e)) leave()
      down = false
    })
  }
  byId('restart').onclick = () => {
    const dialog = result.parentElement
    resetReceipt(dialog)
    if (dialog===booking) show(booking,order,'orderTitle')
    else wedding()
  }
  byId('copy').onclick = async e => {
    const button = e.currentTarget
    try {
      await navigator.clipboard.writeText(byId('letter').textContent)
      button.textContent = 'Текст скопирован'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(byId('letter'))
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      button.textContent = document.execCommand?.('copy')?'Текст скопирован':'Текст выделен'
    }
    clearTimeout(copyTimer)
    copyTimer = setTimeout(()=>button.textContent='Скопировать текст',1800)
  }

  function clearError(form) {
    form.querySelector('[role=alert]').replaceChildren()
    form.querySelector('[type=submit]').textContent = 'Подготовить сообщение'
  }
  function invalid(el,message) {
    el.setCustomValidity(message)
    el.reportValidity()
  }
  for (const form of [order,weddingOrder]) {
    const isRental = form===order
    const dialog = form.closest('dialog')
    form.oninput = e => {
      e.target.setCustomValidity('')
      clearError(form)
    }
    form.onsubmit = async event => {
      event.preventDefault()
      if (pending || form.hidden) return
      const data = Object.fromEntries(new FormData(form))
      for (const k of Object.keys(data)) data[k] = data[k].trim()
      for (const k of (isRental?['name']:['from','to','name'])) {
        if (!data[k]) return invalid(form.elements[k],'Заполните это поле.')
      }
      if (!/^\+?[0-9 ().\-]+$/.test(data.phone) || !/^\d{10,15}$/.test(data.phone.replace(/\D/g,''))) {
        return invalid(form.elements.phone,'Укажите номер телефона из 10–15 цифр.')
      }
      if (isRental) Object.assign(data,selection)
      else {
        data.comment = reference()+data.comment
        if (data.comment.length>1000) return invalid(form.elements.comment,'Сократите комментарий на '+(data.comment.length-1000)+' симв.')
        Object.assign(data,convoy)
      }
      clearError(form)
      confirm(dialog,data,'')
    }
  }
  return {rental,wedding}
}
