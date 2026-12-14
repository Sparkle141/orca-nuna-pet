const $ = selector => document.querySelector(selector)
const bubble = location.hash === '#bubble'
$(bubble ? 'aside' : 'main').hidden = false

if (bubble) {
  const aside = $('aside')
  let center = innerWidth / 2
  function align() {
    const width = aside.offsetWidth
    const left = Math.max(6, Math.min(center - width / 2, innerWidth - width - 6))
    aside.style.marginLeft = left + 'px'
    aside.style.setProperty('--tip', Math.max(20, Math.min(center - left, width - 20)) + 'px')
  }
  overlay.onAnchor((x, below) => {
    center = x
    aside.classList.toggle('below', below)
    align()
  })
  overlay.onLine(text => {
    aside.classList.toggle('fade', !text)
    if (text) $('#line').textContent = text
    align()
  })
}

function age(start) {
  if (!start) return '시간 미상'
  const m = Math.max(0, Math.floor((Date.now() - start) / 60000))
  if (m < 1) return '방금'
  return m < 60 ? m + '분' : m < 1440 ? Math.floor(m / 60) + '시간' : Math.floor(m / 1440) + '일'
}

function element(tag, text) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  return node
}

const hint = '행을 누르면 항목 링크나 제목이 복사돼요'
$('footer').textContent = hint
let reset
function rowButton(row, group) {
  const button = element('button')
  button.className = 'row'
  const text = row.number ? 'item:' + row.number : row.title
  const live = group === 'live'
  const details = [row.bot, row.agent, live && row.model].filter(Boolean).join('  ·  ')
  button.title = [row.title, details, '복사  ' + text].join('\n')
  const info = element('div')
  info.append(element('strong', live ? row.bot + '  ·  ' + row.agent : row.title),
    element('small', live ? row.model : details))
  const duration = age(row.end || row.start)
  const prefix = group === 'finished' && !row.end ? '시작 ' : ''
  button.append(info, element('time', prefix + duration + (duration === '방금' || !row.start ? '' : ' 전')))
  button.onclick = async () => {
    const copied = await overlay.copy(text)
    $('footer').textContent = copied ? (row.number ? text : '제목') + ' 복사 완료' : '복사할 수 없어요'
    clearTimeout(reset)
    reset = setTimeout(() => { $('footer').textContent = hint }, 2000)
  }
  return button
}

const groups = { needs: '확인 필요', waiting: '대기 중', live: '일하는 워커', finished: '최근 완료한 워커' }
overlay.onReport(report => {
  const coverage = report.loaded + ' / ' + report.total + ' 봇 확인' + (report.partial ? '  ·  일부 결과' : '')
  $('#status').textContent = report.offline ? 'Orca unreachable  ·  마지막 확인 결과' : coverage
  const sections = Object.entries(groups).map(([key, label]) => {
    const section = element('section')
    section.id = key
    const rows = report[key]
    const heading = element('h2', label)
    heading.append(element('span', String(rows.length)))
    section.append(heading)
    if (!rows.length) section.append(element('p', '없음'))
    for (const row of rows) section.append(rowButton(row, key))
    return section
  })
  $('article').replaceChildren(...sections)
})
$('#close').onclick = overlay.close
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') overlay.close()
})

if (!bubble) {
  const name = $('#user-name')
  const language = $('#language')
  overlay.onSpeech((settings, prompt) => {
    name.value = settings.userName
    $('#skip').hidden = !prompt
    language.value = settings.language
  })
  overlay.onFocusName(() => { name.focus(); name.select() })
  $('#name-form').onsubmit = event => {
    event.preventDefault()
    name.value = name.value.trim()
    overlay.saveName(name.value)
    $('#skip').hidden = true
    name.blur()
    $('footer').textContent = '이름을 저장했어요'
    clearTimeout(reset)
    reset = setTimeout(() => { $('footer').textContent = hint }, 2000)
  }
  $('#skip').onclick = () => {
    name.value = ''
    overlay.saveName('')
    $('#skip').hidden = true
  }
  language.onchange = () => overlay.language(language.value)
  $('#open-lines').onclick = overlay.revealLines
  overlay.onNotice(message => {
    $('#notice').textContent = message
    $('#notice').hidden = !message
  })
  const glasses = $('#glasses')
  overlay.onSettings(value => {
    glasses.checked = value.glasses
  })
  $('#settings').onchange = () => overlay.settings({ glasses: glasses.checked })
}
