// The donate page's supporters (build-blog.mjs puts this in the page, with its data). The list runs down the page beside
// as many sections as it needs, and the sections under it take the whole width. When even all of them aren't tall
// enough for everyone, the names left over aren't lost: a section at the page's foot has every one of them.
;(function () {
  var data = DONATE_DATA
  var KEY = 'rookahead.supporters.v1'
  var give = document.querySelector('.give')
  var list = give.querySelector('.give-new')
  var all = document.querySelector('.give-all')
  var marks = data.marks
  /** The first five, #1 first, and everyone after them, the latest first. */
  var first = []
  var later = []

  function esc(s) {
    return s.replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';' })
  }
  function name(p) {
    return '<a href="/@' + encodeURIComponent(p.username) + '">' + esc(p.username) + '</a>'
  }
  function mark(p) {
    return p.no ? marks.firstSmall[p.no - 1] : marks.supporterSmall
  }
  /** "Today", "Yesterday", "29 Dec". */
  function day(p) {
    if (!data.given[p.username]) return ''
    var d = new Date(data.given[p.username] + 'T00:00:00')
    var ago = Math.round((new Date().setHours(0, 0, 0, 0) - d) / 864e5)
    return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  }
  function rows(people, dates) {
    return people.map(function (p) { return '<li>' + mark(p) + name(p) + (dates && day(p) ? '<small>' + day(p) + '</small>' : '') + '</li>' }).join('')
  }

  function fit() {
    var people = later.concat(first.slice().reverse())
    var ul = list.querySelector('ul')
    var room = 30
    list.hidden = !people.length
    give.classList.toggle('alone', !people.length)
    give.dataset.beside = 1
    if (people.length && innerWidth > 860) {
      var ends = [['.give-why', '.give-card'], ['.give-first'], ['.give-funds'], ['.faq']]
      for (var k = 1; k <= 4; k++) {
        give.dataset.beside = k
        ul.innerHTML = rows(people.slice(0, 1), true)
        var end = Math.max.apply(null, ends[k - 1].map(function (s) { return give.querySelector(s).getBoundingClientRect().bottom }))
        room = Math.max(1, Math.floor((end - ul.getBoundingClientRect().top - 14) / ul.firstChild.offsetHeight))
        if (room >= people.length) break
      }
    }
    ul.innerHTML = rows(people.slice(0, room), true)
    all.hidden = people.length <= room
    if (!all.hidden) {
      var names = later.slice().sort(function (a, b) { return a.username.localeCompare(b.username) })
      all.querySelector('ul').innerHTML = rows(first.concat(names), false)
    }
  }

  function show() {
    give.querySelector('.give-first ul').innerHTML = marks.first
      .map(function (m, i) {
        var p = first.find(function (f) { return f.no === i + 1 })
        return p ? '<li>' + m + name(p) + (day(p) ? '<small>' + day(p) + '</small>' : '') + '</li>' : '<li class="open">' + m + '<span>Still open</span></li>'
      })
      .join('')
    fit()
  }

  /** What help_people says, or what it said last time. */
  function read(raw) {
    var named = function (p) { return p && typeof p.username === 'string' }
    first = (raw.first || []).filter(function (p) { return named(p) && p.no >= 1 && p.no <= 5 }).map(function (p) { return { username: p.username, no: p.no } })
    later = (raw.people || [])
      .filter(function (p) { return named(p) && (p.badges || []).some(function (b) { return b.kind === 'supporter' }) })
      .map(function (p) { return { username: p.username } })
  }

  var kept = null
  try {
    kept = JSON.parse(localStorage.getItem(KEY))
  } catch {}
  // The names with a day on this page, until the live list is here.
  read(kept || { first: Object.keys(data.given).slice(0, 5).map(function (n, i) { return { username: n, no: i + 1 } }) })
  show()
  fetch(data.url, { method: 'POST', headers: { apikey: data.key, 'content-type': 'application/json' }, body: '{}' })
    .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status) })
    .then(function (raw) {
      var before = JSON.stringify([first, later])
      read(raw)
      if (JSON.stringify([first, later]) !== before) show()
      try {
        localStorage.setItem(KEY, JSON.stringify({ first: first, people: later.map(function (p) { return { username: p.username, badges: [{ kind: 'supporter' }] } }) }))
      } catch {}
    })
    .catch(function () {})
  var wait
  addEventListener('resize', function () {
    cancelAnimationFrame(wait)
    wait = requestAnimationFrame(fit)
  })
  if (document.fonts) document.fonts.ready.then(fit)
})()
