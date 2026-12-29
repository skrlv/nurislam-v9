import {fleet} from './fleet.js'
import {initCalendar} from './calendar.js'
import {initOrders} from './order.js'
import {initGallery} from './stories.js'

const $ = selector => document.querySelector(selector)
const nm = $('.nm'), keys = $('.keys'), garage = $('.garage')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const dates = initCalendar()
const orders = initOrders({fleet, whatsapp:$('#whatsapp').href})
const gallery = initGallery(orders.wedding)
const strap = new Image(430,184)
strap.className = 'strap'
strap.alt = ''
strap.src = './web/keys/strap.webp'

let selected = fleet.find(car => car.slug === nm.dataset.car)
let ticket = 0
let pending = Promise.resolve()
const cache = new Map([[selected.slug, $('.bodywork')]])
function imageFor(car, priority) {
  if (!cache.has(car.slug)) {
    const img = new Image()
    img.className = 'bodywork'
    img.fetchPriority = priority
    img.alt = car.name
    img.draggable = false
    img.src = car.src
    cache.set(car.slug,img)
  }
  return cache.get(car.slug)
}

// Decode before changing any visible state. Old layers keep their own geometry.
async function select(car) {
  const serial = ++ticket
  $('#load-error').textContent = ''
  if (car === selected) return true
  const img = imageFor(car,'high')
  try {
    await img.decode()
  } catch {
    if (serial === ticket) {
      cache.delete(car.slug)
      $('#load-error').textContent = 'Машина не загрузилась. Нажмите на ключ ещё раз.'
    }
    return false
  }
  if (serial !== ticket) return false
  const old = garage.lastElementChild
  const next = document.createElement('div')
  next.className = 'car'
  next.dataset.car = car.slug
  next.innerHTML = '<i class="cast" aria-hidden="true"></i><i class="contact" aria-hidden="true"></i>'
  next.append(img)
  for (const node of [...garage.children]) if (node !== old) node.remove()
  old.setAttribute('aria-hidden','true')
  garage.append(next)
  selected = car
  nm.dataset.car = car.slug
  const brand = $('.brand'), model = $('.model')
  const sameBrand = brand.textContent === car.brand
  brand.textContent = car.brand
  if (car.model.startsWith('W')) {
    const prefix = document.createElement('span')
    prefix.className = 'prefix'
    prefix.textContent = 'W'
    model.replaceChildren(prefix,car.model.slice(1))
  } else model.textContent = car.model
  indicate()
  if (motion.matches) old.remove()
  else {
    old.getAnimations().forEach(a=>a.cancel())
    const exit = old.animate([{opacity:1},{opacity:.92,offset:.28},{opacity:0}],{duration:370,easing:'ease-in-out',fill:'forwards'})
    exit.onfinish = () => old.remove()
    next.animate([{opacity:0},{opacity:1}],{duration:350,easing:'cubic-bezier(.32,.62,.28,1)'})
    for (const el of sameBrand ? [model,strap] : [model,brand,strap]) {
      el.getAnimations().forEach(a=>a.cancel())
      el.animate([{opacity:.08, translate:'0 3px'},{opacity:1,translate:'none'}],{duration:245,easing:'ease-out'})
    }
  }
  return true
}

function indicate() {
  for (const btn of keys.children) {
    const active = btn.dataset.slug === selected.slug
    btn.setAttribute('aria-pressed', String(active))
    if (active) btn.querySelector('.object').prepend(strap)
  }
}

for (const car of fleet) {
  const b = document.createElement('button')
  b.type = 'button'
  b.dataset.slug = car.slug
  b.setAttribute('aria-label',car.name)
  b.innerHTML = '<span class="object"><img width="320" height="480" draggable="false" alt="" class="fob" src="./web/keys/'+car.slug+'.webp"></span><span class="caption">'+car.model+'</span>'
  b.onclick = () => { pending = select(car) }
  keys.append(b)
}
indicate()

// Allow a tap on the form or gallery while the selected vehicle is decoding.
function afterSelection(action) {
  return async () => {
    const request = pending
    const ok = await request
    if (request !== pending || $('dialog[open]')) return
    if (ok === false) { pending = Promise.resolve(); return }
    action()
  }
}
$('#salon').onclick = afterSelection(() => gallery.interior(selected))
$('#quote').onclick = afterSelection(() => {
  const period = dates.current()
  if (period) orders.rental(selected,...period)
})
$('#menu nav').replaceChildren(...[...$('.mast nav').children].map(b=>b.cloneNode(true)))
document.querySelectorAll('[data-page]').forEach(btn => {
  btn.onclick = () => {
    btn.closest('dialog')?.close()
    const page = btn.dataset.page
    if (page === 'weddings') return orders.wedding()
    if (page === 'about') return gallery.about()
    const dialog = $('#'+page)
    dialog.showModal()
    dialog.scrollTop = 0
  }
})
document.querySelectorAll('dialog.sheet,#gallery').forEach(dialog => {
  dialog.querySelector('[data-close]').onclick = () => dialog.close()
  const outside = e => {
    const r = dialog.getBoundingClientRect()
    return e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom
  }
  let down = false
  dialog.addEventListener('pointerdown',e=>{down = outside(e)})
  dialog.addEventListener('click',e=>{
    if (down && e.target===dialog && outside(e)) dialog.close()
    down = false
  })
})
window.addEventListener('trips',gallery.trips)

async function warmCache() {
  if (navigator.connection?.saveData) return
  for (const car of fleet) {
    if (document.hidden) return
    if (cache.has(car.slug)) continue
    const img = imageFor(car,'low')
    try { await img.decode() } catch { cache.delete(car.slug) }
  }
}
window.addEventListener('load',()=>{
  if (window.requestIdleCallback) requestIdleCallback(warmCache,{timeout:1700})
  else setTimeout(warmCache,280)
},{once:true})
