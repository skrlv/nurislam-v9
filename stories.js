// Shared viewer for sample interiors and the owner's older trip album.
// Only the latter may attach a reference to a convoy request.
export function initGallery(wedding) {
  const dialog = document.querySelector('#gallery')
  const field = dialog.querySelector('.photo-view'), meta = dialog.querySelector('.photo-meta')
  const title = dialog.querySelector('h2')
  const choices = dialog.querySelector('.photo-options')
  const zoomButton = dialog.querySelector('#enlarge')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let series, index, mode, media, scale, x, y, gesture, moved, revision=0
  const pointers = new Map()
  const fit = (v,b) => Math.max(-b,Math.min(b,v))
  function zoom(z,dx,dy,smooth=false) {
    if (!media?.naturalWidth) return
    scale=Math.min(4,Math.max(1,z))
    const rect=field.getBoundingClientRect()
    const ratio=Math.min(rect.width/media.naturalWidth,rect.height/media.naturalHeight)
    x=fit(dx,Math.max(0,(media.naturalWidth*ratio*scale-rect.width)/2))||0
    y=fit(dy,Math.max(0,(media.naturalHeight*ratio*scale-rect.height)/2))||0
    media.style.transition=smooth&&!reduced.matches?'transform .32s var(--ease)':'none'
    media.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'
    zoomButton.textContent=scale>1?'Целиком':'Ближе'
    field.classList.toggle('enlarged',scale>1)
  }
  function magnify(px=0,py=0) {
    if (media?.tagName==='VIDEO') { if (media.paused) media.play().catch(()=>{}); else media.pause(); return }
    if (scale>1) zoom(1,0,0,true)
    else zoom(2.25,-px*1.25,-py*1.25,true)
  }
  function clear() {
    media?.pause?.()
    media=null
    pointers.clear()
    scale=1; x=y=0
    field.replaceChildren()
    field.classList.remove('enlarged')
    meta.replaceChildren()
  }
  function link(url,label) {
    const el = document.createElement('a')
    el.href=url; el.textContent=label; el.target='_blank'; el.rel='noopener noreferrer'
    return el
  }
  async function show(at) {
    const request=++revision
    index=(at+series.length)%series.length
    const item=series[index]
    const next = document.createElement(item.video?'video':'img')
    if (!item.video) {
      next.alt=item.alt
      next.src=item.src
      try {
        await next.decode()
      } catch {
        if (request!==revision || !dialog.open) return
        clear()
        const retry=document.createElement('button')
        retry.textContent='Загрузить ещё раз'
        retry.onclick=()=>show(index)
        field.append(retry)
        return
      }
    }
    if (request!==revision || !dialog.open) return
    clear()
    for (const [i,b] of choices.querySelectorAll('button').entries()) b.setAttribute('aria-pressed',String(i===index))
    const caption=document.createElement('p')
    caption.textContent=(index+1)+' / '+series.length+'   '+(item.title && mode!=='interior'?item.title:item.alt)
    meta.append(caption)
    if (mode==='interior') {
      const credit=document.createElement('small')
      const author=link(item.source,item.author)
      author.title=item.title||item.alt
      credit.append('Пример салона. Комплектация может отличаться. ',author,' · ',link(item.licenseUrl,item.license),' · WebP')
      meta.append(credit)
    } else {
      if (mode==='about' && index===0) {
        const intro=document.createElement('small')
        intro.textContent='«Меня зовут Нурислам. Я занимаюсь прокатом Rolls-Royce». '
        meta.append(intro,link('https://www.instagram.com/p/DXKcq3JDMpN/','Рассказ Нурислама'))
      } else meta.append(link(item.link,'Публикация в Instagram'))
      if (mode==='trips') {
        const match=document.createElement('button')
        match.textContent='Хочу так же'
        match.onclick=()=>{dialog.close(); wedding(item)}
        meta.append(match)
      }
    }
    media = next
    media.draggable = false
    if (item.video) {
      media.playsInline=true
      media.muted=true
      media.poster='./media/video'+item.video+'.webp'
      media.setAttribute('aria-label',item.alt)
      media.onplay=()=>{zoomButton.textContent='Пауза'}
      media.onpause=()=>{if(media?.tagName==='VIDEO')zoomButton.textContent='Смотреть'}
      zoomButton.textContent='Смотреть'
    } else {
      media.alt = item.alt
      zoomButton.textContent='Ближе'
    }
    if (item.video) {
      media.onerror = () => {
        if (request!==revision) return
        field.replaceChildren(link(item.link,'Открыть оригинал в Instagram'))
      }
      media.src = item.src
    }
    field.append(media)
    if (!reduced.matches) media.animate([{opacity:.22},{opacity:1}],{duration:265,easing:'ease-out'})
    if (mode!=='interior' && series.length>1 && !navigator.connection?.saveData) {
      const neighbor = series[(index+1)%series.length]
      if (!neighbor.video) { const img=new Image(); img.fetchPriority='low'; img.src=neighbor.src }
    }
  }
  async function open(kind,car) {
    const id=++revision
    mode=kind
    title.textContent=kind==='interior'?car.name:kind==='about'?'О Нурисламе':'Выезды'
    dialog.showModal()
    field.focus({preventScroll:true})
    field.textContent='Загрузка…'
    dialog.querySelector('.controls').hidden=true
    try {
      let images
      if (kind==='interior') images=(await import('./interiors/catalog.js')).interiors[car.slug]
      else {
        const album=await getAlbum()
        const ids=kind==='about'?['56','51','v5','59','75']:['03','v3','arch','leather','v5','02','v2','25','17','26','23','31','40','29','73','59','60','66','76','75','32','63','79','27','55','67','37','80','52','45','47','19']
        images=ids.map(key=>{
          const video=key.startsWith('v')?key[1]:null
          const frame=album.find(f=>f.id===(video?'0'+video:key))
          return {...frame,key,video,src:video?'./media/video'+video+'.mp4':frame.url}
        })
      }
      if (!dialog.open || revision!==id) return
      if (!images?.length) {field.textContent='Фотографии салона пока недоступны.';return}
      series=images
      dialog.querySelector('.controls').hidden=false
      for (const button of dialog.querySelectorAll('#previous,#next')) button.hidden=series.length<2
      const visible = show(0)
      if (kind==='trips') {
        const picker=document.createElement('select')
        picker.setAttribute('aria-label','Выберите выезд или альбом')
        const chapters=[
          ['Все выезды',null],
          ['У ворот Дербента',['v3','arch','03','leather','v5']],
          ['По Махачкале',['v2','02']],
          ['Перед встречей',['25','17','26','23']],
          ['Вечерний выезд',['31','40','29','73','59']],
          ['Rolls-Royce Ghost',['60','66','leather','76','arch','03','v3','75','32','63','v2']],
          ['Mercedes-Maybach',['79','v2','02','27']],
          ['Mercedes-Benz W222',['37','79','55','67']]
        ]
        chapters.forEach(([name],i)=>picker.add(new Option(name,i)))
        picker.onchange=()=>{
          const ids=chapters[picker.selectedIndex][1]
          series=ids?ids.map(id=>images.find(item=>item.key===id)):images
          show(0)
        }
        choices.append(picker)
      }
      await visible
      if (kind==='interior' && series===images && dialog.open && !navigator.connection?.saveData) {
        for (const [i,item] of images.entries()) {
          const thumb=document.createElement('button')
          thumb.setAttribute('aria-label',item.alt)
          thumb.setAttribute('aria-pressed',String(i===index))
          const preview=new Image()
          preview.alt=''
          preview.fetchPriority='low'
          preview.src=item.src
          thumb.append(preview)
          thumb.onclick=()=>show(i)
          choices.append(thumb)
        }
      }
    } catch {
      if (id===revision) field.textContent='Не удалось открыть альбом. Повторите попытку.'
    }
  }
  function step(delta){ if(series?.length)show(index+delta) }
  dialog.querySelector('#previous').onclick=()=>step(-1)
  dialog.querySelector('#next').onclick=()=>step(1)
  zoomButton.onclick=()=>magnify()
  dialog.oncancel=e=>{if(scale>1){e.preventDefault();zoom(1,0,0,true)}}
  dialog.onclose=()=>{if(!dialog.open){revision++;clear();choices.replaceChildren();series=null}}
  dialog.onkeydown=e=>{
    if (e.altKey||e.metaKey||e.ctrlKey||e.target.tagName==='SELECT')return
    if (e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}
    if (e.target===field&&(e.key===' '||e.key==='Enter')){e.preventDefault();magnify()}
  }
  function pinch() {
    const [a,b]=[...pointers.values()]
    return {d:Math.hypot(a.x-b.x,a.y-b.y)||1,x:(a.x+b.x)/2,y:(a.y+b.y)/2}
  }
  field.onpointerdown=e=>{
    if(e.button!==0||!media||e.target.closest('button'))return
    field.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if (pointers.size===1) {
      moved=false
      gesture={px:e.clientX,py:e.clientY,x,y}
    } else if (pointers.size===2) {
      moved=true
      gesture={at:pinch(),scale,x,y}
    }
  }
  field.onpointermove=e=>{
    if (!pointers.has(e.pointerId))return
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if (pointers.size===2&&gesture.at) {
      const p=pinch(), b=field.getBoundingClientRect(), a=gesture.at
      const z=Math.min(4,Math.max(1,gesture.scale*p.d/a.d)), r=z/gesture.scale
      zoom(z,gesture.x*r+(a.x-b.left-b.width/2)*(1-r)+p.x-a.x,
        gesture.y*r+(a.y-b.top-b.height/2)*(1-r)+p.y-a.y)
    } else if (pointers.size===1&&!moved&&scale>1) zoom(scale,gesture.x+e.clientX-gesture.px,gesture.y+e.clientY-gesture.py)
  }
  field.onpointercancel=()=>{moved=true;pointers.clear()}
  field.onpointerup=e=>{
    if (!pointers.delete(e.pointerId)||moved||pointers.size)return
    const dx=e.clientX-gesture.px,dy=e.clientY-gesture.py
    if (scale===1&&Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.18)step(dx>0?-1:1)
    else if (Math.hypot(dx,dy)<10) {
      const b=field.getBoundingClientRect()
      magnify(e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2)
    }
  }
  window.addEventListener('resize',()=>{if(dialog.open&&scale>1)zoom(scale,x,y)})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)media?.pause?.()})
  return {interior:car=>open('interior',car),trips:()=>open('trips'),about:()=>open('about')}
}

let albumReady
function getAlbum() {
  if (!albumReady) albumReady = new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='./frames.js'
    script.onload=()=>resolve(frames)
    script.onerror=()=>{albumReady=null;reject(new Error('album'))}
    document.head.append(script)
  })
  return albumReady
}
