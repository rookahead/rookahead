// Donating by UPI, and what comes after it (build-blog.mjs puts this in the donate page, with its data). UPI tells us nothing,
// so whoever paid sends the payment's ID or a screenshot, and it waits in the owner's log (/donate#log) until they've
// found the money and pressed Confirm. Only then is there a receipt: it's at /donate#receipt=<its key>, for whoever has the link.
;(function () {
  var data = PAY_DATA
  var AUTH = 'rookahead.auth'
  /** What they've paid but not sent yet ({ amount }), or the one they sent last ({ key }). */
  var OPEN = 'rookahead.donation'
  var page = document.querySelector('main.donate')
  var got = document.querySelector('.got')
  var tabs = page.querySelectorAll('.give-tabs [data-tab]')
  var chips = page.querySelectorAll('.amounts button')
  var app = page.querySelector('.pay-app')
  var ways = page.querySelector('.give-ways')
  var form = page.querySelector('.pay-form')
  var amount = 250
  var shot = ''
  /** The key of one we couldn't find, being sent again. */
  var again = null

  function $(s) { return got.querySelector(s) }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';' })
  }
  function rupees(paise) { return '₹' + (paise / 100).toLocaleString('en-IN') }
  function saved(key) {
    try {
      return JSON.parse(localStorage.getItem(key))
    } catch {
      return null
    }
  }
  function keep(key, value) {
    try {
      if (value) localStorage.setItem(key, JSON.stringify(value))
      else localStorage.removeItem(key)
    } catch {}
  }
  /** The page's columns are measured (donate-people.js): again, now something has changed height. */
  function moved() { dispatchEvent(new Event('resize')) }
  function copies(button, text) {
    button.addEventListener('click', function () {
      navigator.clipboard.writeText(text).then(function () {
        button.querySelector('em').textContent = 'Copied'
        setTimeout(function () { button.querySelector('em').textContent = 'Copy' }, 1600)
      })
    })
  }

  /** The app's own login, renewed when it has run out (as the app does it, one tab at a time), or null for a guest. */
  function login() {
    var fresh = function () {
      var s = saved(AUTH)
      return s && s.access_token && s.expires_at * 1000 > Date.now() + 60000 ? s.access_token : null
    }
    if (!saved(AUTH) || fresh()) return Promise.resolve(fresh())
    var renew = function () {
      if (fresh()) return fresh()
      var s = saved(AUTH)
      if (!s || !s.refresh_token) return null
      return fetch(data.base + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: data.key, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }) })
        .then(function (r) {
          // Turned down: they aren't logged in any more. Anything else is worth another try.
          if (r.status >= 400 && r.status < 500 && r.status !== 429) return null
          return r.ok ? r.json() : Promise.reject(new Error('login'))
        })
        .then(function (n) {
          if (!n) return null
          if (!n.expires_at) n.expires_at = Math.floor(Date.now() / 1000) + n.expires_in
          keep(AUTH, n)
          return n.access_token
        })
    }
    return navigator.locks ? navigator.locks.request('lock:' + AUTH, renew) : renew()
  }
  function send(url, body, token) {
    var headers = { apikey: data.key, 'content-type': 'application/json' }
    if (token) headers.authorization = 'Bearer ' + token
    return fetch(data.base + url, { method: 'POST', headers: headers, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return null }).then(function (j) {
        if (r.ok) return j
        throw new Error((j && j.error) || 'failed')
      })
    })
  }
  function rpc(name, body, token) { return send('/rest/v1/rpc/' + name, body || {}, token) }

  // ── The card ──
  function way(name) {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.tab === name)) })
    document.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== name })
    moved()
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () { way(t.dataset.tab) })
  })
  // UPI is India's: elsewhere the other ways come up first.
  if (!/^Asia\/(Kolkata|Calcutta)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)) way('card')

  // An amount picks its QR code and the link for the phone's UPI app.
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      amount = Number(c.dataset.amount)
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === c)) })
      page.querySelectorAll('[data-qr]').forEach(function (q) { q.hidden = q.dataset.qr !== c.dataset.amount })
      app.href = c.dataset.link
    })
  })
  copies(page.querySelector('.upi-id'), page.querySelector('.upi-id span').textContent)

  // ── "Get your receipt" ──
  var sum = form.querySelector('[name=sum]')
  var tid = form.querySelector('[name=tid]')
  var mail = form.querySelector('[name=mail]')
  var file = form.querySelector('[type=file]')
  var submit = form.querySelector('.pay-btn')
  var note = form.querySelector('.pay-note')
  function say(text) {
    note.textContent = text
    note.hidden = !text
    moved()
  }
  function paid(open) {
    ways.hidden = true
    form.hidden = false
    form.querySelector('h2').textContent = open.amount ? 'Your ' + rupees(open.amount * 100) + ' donation' : 'Your donation'
    sum.closest('label').hidden = Boolean(open.amount)
    sum.value = open.amount || ''
    mail.closest('label').hidden = Boolean(saved(AUTH))
    say('')
  }
  function begin() {
    var open = { amount: amount, at: Date.now() }
    keep(OPEN, open)
    paid(open)
  }
  page.querySelector('.pay-paid').addEventListener('click', begin)
  // Off to the UPI app: this is what they come back to.
  app.addEventListener('click', function () { setTimeout(begin, 400) })
  form.querySelector('.pay-back').addEventListener('click', function () {
    keep(OPEN, null)
    again = null
    form.hidden = true
    ways.hidden = false
    moved()
  })
  sum.addEventListener('input', function () { sum.value = sum.value.replace(/\D/g, '').slice(0, 6) })
  function picked(url) {
    shot = url
    form.querySelector('.pay-shot').classList.toggle('has', Boolean(url))
    form.querySelector('.pay-shot span').textContent = url ? 'Screenshot added' : 'Add a screenshot'
  }
  /** Small enough to send, and still easy to read. */
  file.addEventListener('change', function () {
    var f = file.files[0]
    file.value = ''
    if (!f) return
    var img = new Image()
    var url = URL.createObjectURL(f)
    img.onload = function () {
      var out = ''
      for (var side = 1600; side > 500 && (!out || out.length > 600000); side -= 300) {
        var k = Math.min(1, side / Math.max(img.width, img.height))
        var c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.width * k))
        c.height = Math.max(1, Math.round(img.height * k))
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        out = c.toDataURL('image/jpeg', 0.8)
      }
      URL.revokeObjectURL(url)
      picked(out)
      say('')
    }
    img.onerror = function () {
      URL.revokeObjectURL(url)
      say('That picture couldn’t be opened. Try another.')
    }
    img.src = url
  })
  var WHY = {
    bad: 'Something in there isn’t right. Check it and send it again.',
    used: 'That transaction ID has already been sent.',
    busy: 'Too many at once today. Please send it again tomorrow.',
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault()
    var code = tid.value.replace(/\s/g, '')
    if (!(Number(sum.value) >= 1 && Number(sum.value) <= 100000)) return say('How much did you send?')
    if (!code && !shot) return say('Add the transaction ID or a screenshot.')
    if (code && !/^[A-Za-z0-9]{8,40}$/.test(code)) return say('That transaction ID doesn’t look right. It’s in your UPI app, under the payment.')
    if (!mail.closest('label').hidden && mail.value.trim() && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(mail.value.trim())) return say('That email doesn’t look right.')
    submit.disabled = true
    login()
      .then(function (token) {
        return rpc('donation_send', { rupees: Number(sum.value), tid: code || null, shot: shot || null, email: token ? null : mail.value.trim() || null, k: again }, token)
      })
      .then(function (r) {
        if (!r || !r.key) return say(WHY[r && r.error] || WHY.bad)
        keep(OPEN, { key: r.key, at: Date.now() })
        again = null
        tid.value = ''
        picked('')
        form.hidden = true
        ways.hidden = false
        return receipt(r.key)
      })
      .catch(function () { say('It couldn’t be sent. Please try again.') })
      .then(function () { submit.disabled = false })
  })

  // ── After it ──
  function turn(html) {
    page.hidden = true
    got.hidden = false
    got.classList.remove('is-log')
    got.innerHTML = html
    scrollTo(0, 0)
  }
  function lost() {
    history.replaceState(history.state, '', location.pathname)
    got.hidden = true
    page.hidden = false
    moved()
  }
  function done(e) {
    e.preventDefault()
    lost()
  }
  function thanks(name) {
    return '<div class="slip-top">' + data.words + data.rook + '<h1' + (name && name.length > 13 ? ' class="long"' : '') + '>' + esc('Thank you' + (name ? ', ' + name : '') + '!') + '</h1></div>'
  }
  var ICONS = {
    name: '<path d="M12 20s-7-4.4-8.9-8.8C1.7 8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.3 3.5 3.9 6.7C19 15.6 12 20 12 20z"/>',
    slip: '<path d="M5.5 3.5h13v17l-2.2-1.6-2.1 1.6-2.2-1.6-2.2 1.6-2.1-1.6-2.2 1.6zM9 8.5h6M9 12.5h6"/>',
  }
  function row(icon, title, text) {
    return '<li>' + (ICONS[icon] ? '<i><svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[icon] + '</svg></i>' : icon) + '<div><b>' + title + '</b><span>' + text + '</span></div></li>'
  }
  /** A guest's way to the badge: log in, or, already logged in, one press. */
  function badgeWay(key, token, main) {
    return token
      ? '<button type="button" class="got-claim' + main + '">Get the badge</button>'
      : '<a class="' + main.trim() + '" href="/login?next=' + encodeURIComponent('/donate#receipt=' + key) + '">Log in for the badge</a>'
  }
  function claims(key, token) {
    var claim = $('.got-claim')
    if (claim) claim.addEventListener('click', function () {
      claim.disabled = true
      rpc('claim_donation', { k: key }, token).then(function () { return receipt(key) }).catch(function () { claim.disabled = false })
    })
  }
  function receipt(key) {
    return login()
      .catch(function () { return null })
      .then(function (token) {
        return Promise.all([rpc('donation', { k: key }, token), rpc('supporters').catch(function () { return [] })]).then(function (r) {
          var d = r[0]
          if (!d) return lost()
          if (d.state === 'missing') {
            lost()
            way('upi')
            again = key
            paid({ amount: d.paise / 100 })
            sum.closest('label').hidden = false
            return say('We couldn’t find this payment. Check the transaction ID and send it again.')
          }
          if (location.hash !== '#receipt=' + key) history.replaceState(history.state, '', '#receipt=' + key)
          if (d.state === 'sent') return waiting(key, d, token)
          var open = saved(OPEN)
          if (open && open.key === key) keep(OPEN, null)
          show(key, d, r[1], token)
        })
      })
  }
  function waiting(key, d, token) {
    var link = location.origin + '/donate#receipt=' + key
    turn(
      '<div class="slip-wait">' + thanks(d.username) + '</div><section class="after"><h2>We’re checking your payment.</h2>' +
        (d.username
          ? '<p>' + (d.mine ? 'You’ll get a message with your receipt and badge once it’s confirmed.' : 'The receipt will be here once it’s confirmed.') + '</p><div class="acts"><a class="got-main got-done" href="/donate">Done</a></div>'
          : '<p>' + (d.mailed ? 'We’ll email your receipt once it’s confirmed. It will be at this link too.' : 'Your receipt will be at this link once it’s confirmed.') + '</p><button type="button" class="upi-id got-link"><span>' + esc(link.replace(/^https?:\/\//, '')) + '</span><em>Copy</em></button><div class="acts">' + badgeWay(key, token, ' got-main') + '<a class="got-done" href="/donate">Done</a></div>') +
        '</section>',
    )
    $('.got-done').addEventListener('click', done)
    if ($('.got-link')) copies($('.got-link'), link)
    claims(key, token)
  }
  function show(key, d, people, token) {
    var name = d.username
    var others = name && !d.mine
    var mark = d.badge && d.badge.kind === 'first' ? data.marks.first[d.badge.no - 1] : data.marks.supporter
    var badge = d.badge && d.badge.kind === 'first' ? 'First five #' + d.badge.no : 'The Supporter badge'
    var listed = people.some(function (p) { return p.username === name })
    var facts = [
      ['Donation', rupees(d.paise)],
      ['Date', new Date(d.day + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })],
      ['Paid with', 'UPI'],
      ['Receipt', 'RK-' + String(d.no).padStart(4, '0')],
    ]
    var rows = ''
    if (!others && d.badge) rows += row(mark, badge, 'A badge on your profile')
    if (!name) rows += row(mark, badge, token ? 'Add this donation to your account' : 'Log in to get it')
    if (!others && name && listed) rows += row('name', 'Your name', 'With the supporters')
    if (!others) rows += row('slip', 'This receipt', d.mine ? 'Also in your messages' : 'Yours to keep, at this link')
    turn(
      '<article class="slip">' + thanks(name) + '<dl>' +
        facts.map(function (f, i) { return '<div' + (i ? '' : ' class="sum"') + '><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>' }).join('') +
        '</dl><div class="slip-foot"><span>rookahead.com</span><b>Received</b></div></article><section class="after"><h2>' +
        (others ? esc(name) + ' supports Rookahead.' : 'Your donation arrived.') + '</h2><p>' + (others ? 'Free game review, for everyone.' : 'You’re helping keep Rookahead free for everyone.') + '</p><ul>' + rows +
        '</ul><div class="acts"><button type="button" class="got-main got-save">Save as picture</button>' +
        (others ? '<a class="got-done" href="/donate">Donate too</a>' : name ? '<a href="/profile">See my profile</a>' : badgeWay(key, token, '')) + '</div></section>',
    )
    if ($('.got-done')) $('.got-done').addEventListener('click', done)
    $('.got-save').addEventListener('click', function () { picture($('.slip h1').textContent, facts, 'Received', facts[3][1]) })
    claims(key, token)
  }

  // ── The receipt as a picture, drawn like the one on the page ──
  function picture(thanks, facts, stamp, no) {
    var W = 420, TOP = 262, H = 536
    var defs = document.querySelector('.ban-defs defs').innerHTML
    var line = function (y, x) {
      var out = ''
      for (var i = 0; i < 2; i++) out += '<svg x="' + (x + i * 573) + '" y="' + y + '" width="234" height="58" viewBox="60 0 2826 700"><use href="#ban-rook-word"/></svg><svg x="' + (x + 262 + i * 573) + '" y="' + y + '" width="304" height="58" viewBox="2776 0 3664 700"><use href="#ban-ahead-word"/></svg>'
      return out
    }
    var top = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W * 3 + '" height="' + TOP * 3 + '" viewBox="0 0 ' + W + ' ' + TOP + '"><defs>' + defs + '</defs><rect width="' + W + '" height="' + TOP + '" fill="#00206b"/><g fill="#002c88" transform="rotate(-6 210 131)">' + line(-22, -60) + line(52, -270) + line(126, -60) + line(200, -270) + '</g>' + data.rook.replace('<svg ', '<svg x="92" y="14" width="236" height="165" ') + '</svg>'
    var img = new Image()
    img.onload = function () {
      Promise.all(['800 27px "Elms Sans"', '600 15px "DM Sans"', '400 15px "DM Sans"', '800 32px "DM Sans"'].map(function (f) { return document.fonts.load(f) })).then(function () {
        var c = document.createElement('canvas')
        c.width = W * 3
        c.height = H * 3
        var x = c.getContext('2d')
        x.scale(3, 3)
        x.beginPath()
        x.roundRect(0, 0, W, H, 16)
        x.clip()
        x.fillStyle = '#fff'
        x.fillRect(0, 0, W, H)
        x.drawImage(img, 0, 0, W, TOP)
        var put = function (text, font, colour, left, y, align) {
          x.font = font
          x.fillStyle = colour
          x.textAlign = align || 'left'
          x.fillText(text, left, y)
        }
        x.letterSpacing = '-0.9px'
        var size = 27
        do x.font = '800 ' + size + 'px "Elms Sans"'
        while (x.measureText(thanks).width > W - 40 && --size > 14)
        put(thanks, x.font, '#fff', W / 2, 214, 'center')
        x.letterSpacing = '0px'
        x.strokeStyle = '#cfd6e6'
        x.lineWidth = 2
        x.setLineDash([6, 5])
        x.beginPath()
        x.moveTo(16, TOP + 1)
        x.lineTo(W - 16, TOP + 1)
        x.stroke()
        facts.forEach(function (f, i) {
          var y = TOP + [61, 104, 145, 186][i]
          put(f[0], '400 15.5px "DM Sans"', '#626a7c', 28, y)
          put(f[1], i ? '600 15.5px "DM Sans"' : '800 32px "DM Sans"', '#15181f', W - 28, y, 'right')
        })
        put('rookahead.com', '400 14px "DM Sans"', '#626a7c', 28, H - 32)
        x.font = '700 14px "DM Sans"'
        var w = x.measureText(stamp).width + 24
        x.fillStyle = '#fbe3f0'
        x.beginPath()
        x.roundRect(W - 28 - w, H - 51, w, 28, 8)
        x.fill()
        put(stamp, '700 14px "DM Sans"', '#a92f72', W - 28 - w / 2, H - 32, 'center')
        // The two bites at the torn line.
        x.globalCompositeOperation = 'destination-out'
        ;[0, W].forEach(function (at) {
          x.beginPath()
          x.arc(at, TOP, 11, 0, 7)
          x.fill()
        })
        c.toBlob(function (blob) {
          var a = document.createElement('a')
          a.href = URL.createObjectURL(blob)
          a.download = 'rookahead-receipt-' + no.toLowerCase() + '.png'
          a.click()
          setTimeout(function () { URL.revokeObjectURL(a.href) }, 20000)
        })
      })
    }
    img.src = 'data:image/svg+xml,' + encodeURIComponent(top)
  }

  // ── The owner's log ──
  /** A guest's email, written and waiting in the owner's own mail. */
  function letter(d, arrived) {
    var link = location.origin + '/donate#receipt=' + d.key
    var subject = arrived ? 'Your Rookahead receipt' : 'We couldn’t find your payment'
    var body = arrived
      ? 'Thank you! Your ' + rupees(d.paise) + ' arrived. You’re helping keep Rookahead free for everyone.\n\nYour receipt: ' + link + '\n\nLog in there to get your supporter badge.'
      : 'We looked for your ' + rupees(d.paise) + ' but couldn’t find it. Check the transaction ID and send it again: ' + link
    return matchMedia('(pointer: coarse)').matches
      ? 'mailto:' + encodeURIComponent(d.email) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
      : 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(d.email) + '&su=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
  }
  function day(at) {
    var then = new Date(at)
    var ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5)
    return ago < 1 ? 'Today' : ago === 1 ? 'Yesterday' : then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: then.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
  }
  function log() {
    return login().then(function (token) {
      if (!token) return location.replace('/login?next=' + encodeURIComponent('/donate#log'))
      return rpc('donation_log', {}, token).then(function (all) {
        if (!all) return lost()
        turn('<h1>Donations</h1>' + (all.length ? '<ul class="log">' + all.map(function (d) {
          var mailTo = d.email && d.state !== 'sent' ? '<a target="_blank" rel="noopener" href="' + esc(letter(d, d.state === 'paid')) + '">Email them</a>' : ''
          return '<li data-id="' + d.id + '"><b>' + esc(d.username || d.email || 'Guest') + '</b><strong>' + rupees(d.paise) + '</strong><span class="log-id">' +
            (d.tid ? '<button type="button" class="log-copy"><span>' + esc(d.tid) + '</span><em>Copy</em></button>' : '') +
            (d.shot ? '<button type="button" class="log-shot"><em>See screenshot</em></button>' : '') + (d.tid || d.shot ? '' : '<i>Screenshot</i>') + '</span><time>' + day(d.at) + '</time><div>' +
            (d.state === 'paid' ? mailTo + '<i class="ok">Confirmed</i>'
              : d.state === 'missing' ? mailTo + '<i>Not found</i><button type="button" class="log-yes">Confirm</button>'
              : '<button type="button" class="log-no">Not found</button><button type="button" class="log-yes">Confirm</button>') + '</div></li>'
        }).join('') + '</ul>' : '<p>Nothing yet.</p>'))
        got.classList.add('is-log')
        got.querySelectorAll('.log li').forEach(function (li, i) {
          var d = all[i]
          var press = function (arrived) {
            return function () {
              li.querySelectorAll('button').forEach(function (b) { b.disabled = true })
              rpc('donation_settle', { d: d.id, arrived: arrived }, token)
                .then(function (yes) { if (yes && d.email) window.open(letter(d, arrived), '_blank', 'noopener') })
                .then(log)
                .catch(function () { li.querySelectorAll('button').forEach(function (b) { b.disabled = false }) })
            }
          }
          var on = function (s, f) { if (li.querySelector(s)) li.querySelector(s).addEventListener('click', f) }
          on('.log-yes', press(true))
          on('.log-no', press(false))
          on('.log-shot', function () {
            rpc('donation_shot', { d: d.id }, token).then(function (url) {
              if (!url) return
              var box = document.createElement('dialog')
              box.className = 'log-pic'
              box.innerHTML = '<img alt="The screenshot they sent" />'
              box.firstChild.src = url
              box.addEventListener('click', function () { box.close() })
              box.addEventListener('close', function () { box.remove() })
              document.body.append(box)
              box.showModal()
            })
          })
          if (li.querySelector('.log-copy')) copies(li.querySelector('.log-copy'), d.tid)
        })
      })
    })
  }

  // ── Arriving ──
  function arrive() {
    if (location.hash === '#log') return log().catch(lost), true
    var key = (/^#receipt=([0-9a-f-]{36})$/.exec(location.hash) || [])[1]
    if (key) receipt(key).catch(lost)
    return key
  }
  addEventListener('hashchange', arrive)
  if (!arrive()) {
    // Paid but never sent: that step again, for three days. Sent: its receipt, once it's there (or that we couldn't find it).
    var open = saved(OPEN)
    if (open && !open.key && Date.now() - open.at < 2592e5) {
      way('upi')
      paid(open)
    } else if (open && open.key && Date.now() - open.at < 2592e6) {
      rpc('donation', { k: open.key }).then(function (d) {
        if (!d) keep(OPEN, null)
        else if (d.state !== 'sent') return receipt(open.key)
      }).catch(function () {})
    } else if (open) keep(OPEN, null)
  }
})()
