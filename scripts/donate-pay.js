// Donating by UPI or card, and the receipt (build-blog.mjs puts this in the donate page, with its data). The amount goes to
// our own function (supabase/functions/donate), Razorpay's checkout takes the money, and the function asks Razorpay
// whether it came. Only then is there a receipt: it's at /donate#receipt=<its key>, for whoever has the link.
;(function () {
  var data = PAY_DATA
  var AUTH = 'rookahead.auth'
  var OPEN = 'rookahead.donation'
  var page = document.querySelector('main.donate')
  var got = document.querySelector('.got')
  var chips = page.querySelectorAll('.amounts button')
  var pay = page.querySelector('.pay-btn')
  var other = page.querySelector('.other')
  var field = other.querySelector('input')
  var note = page.querySelector('.pay-note')
  var guest = page.querySelector('.pay-guest')
  var amount = 250
  var busy = false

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
  function check(key) {
    return send('/functions/v1/donate/check', { key: key }).then(function (r) { return r.paid === true })
  }

  // ── The card ──
  document.querySelectorAll('.give-tabs [data-tab]').forEach(function (t, i, tabs) {
    t.addEventListener('click', function () {
      tabs.forEach(function (o) { o.setAttribute('aria-selected', String(o === t)) })
      document.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== t.dataset.tab })
      dispatchEvent(new Event('resize'))
    })
  })
  function draw() {
    pay.textContent = busy ? 'Opening…' : amount ? 'Donate ' + rupees(amount * 100) : 'Donate'
    pay.disabled = busy
  }
  function say(text) {
    note.textContent = text
    note.hidden = !text
  }
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === c)) })
      amount = Number(c.dataset.amount)
      other.hidden = amount !== 0
      say('')
      if (!amount) {
        typed()
        field.focus()
      } else draw()
      dispatchEvent(new Event('resize'))
    })
  })
  function typed() {
    field.value = field.value.replace(/\D/g, '').slice(0, 5)
    amount = Number(field.value)
    say('')
    draw()
  }
  field.addEventListener('input', typed)
  field.addEventListener('keydown', function (e) { if (e.key === 'Enter') pay.click() })
  guest.hidden = Boolean(saved(AUTH))

  /** Razorpay's own script, only once someone means to pay. */
  function razorpay() {
    if (window.Razorpay) return Promise.resolve()
    return new Promise(function (done, fail) {
      var s = document.createElement('script')
      s.src = 'https://checkout.razorpay.com/v1/checkout.js'
      s.onload = done
      s.onerror = function () {
        s.remove()
        fail(new Error('script'))
      }
      document.head.append(s)
    })
  }
  var WHY = {
    amount: 'Choose an amount from ₹10 to ₹50,000.',
    closed: 'Donating by UPI isn’t open yet.',
    busy: 'Too many tries right now. Please try again in an hour.',
    login: 'Your login has run out. Log in again, then donate.',
  }
  pay.addEventListener('click', function () {
    if (busy) return
    if (amount < 10 || amount > 50000) return say(WHY.amount)
    busy = true
    say('')
    draw()
    Promise.all([login().then(function (token) { return send('/functions/v1/donate/start', { rupees: amount }, token) }), razorpay()])
      .then(function (r) {
        var d = r[0]
        keep(OPEN, { key: d.key, at: Date.now() })
        var paid = false
        var box = new window.Razorpay({
          key: d.id,
          order_id: d.order,
          amount: d.paise,
          currency: 'INR',
          name: 'Rookahead',
          description: 'Donation',
          image: 'https://rookahead.com/icon-192.png',
          theme: { color: '#1b4ef5' },
          // Nobody should borrow to donate.
          config: { display: { hide: [{ method: 'emi' }, { method: 'paylater' }] } },
          handler: function () {
            paid = true
            wait(d.key)
          },
          modal: {
            // Closed: often they changed their mind, but a UPI app may have paid already.
            ondismiss: function () {
              if (paid) return
              check(d.key).then(function (yes) { if (yes) receipt(d.key) }).catch(function () {})
            },
          },
        })
        box.open()
      })
      .catch(function (e) { say(WHY[e.message] || 'The payment couldn’t open. Please try again.') })
      .then(function () {
        busy = false
        draw()
      })
  })

  // ── After it ──
  function turn(html) {
    page.hidden = true
    got.hidden = false
    got.innerHTML = html
    scrollTo(0, 0)
  }
  function waiting(key, late) {
    turn('<div class="got-wait">' + data.rook + '<h1>' + (late ? 'It isn’t here yet' : 'Checking your payment…') + '</h1>' + (late ? '<p>If the money has left your account, your receipt will be here once it arrives.</p><button type="button" class="got-main">Check again</button>' : '') + '</div>')
    if (late) $('.got-main').addEventListener('click', function () { wait(key) })
  }
  /** Asks until the money is there, for most of a minute. */
  function wait(key) {
    var until = Date.now() + 45000
    history.replaceState(history.state, '', '#receipt=' + key)
    waiting(key, false)
    ;(function ask() {
      check(key)
        .catch(function (e) {
          if (e.message === 'key') throw e
          return false
        })
        .then(function (yes) {
          if (yes) return receipt(key)
          if (Date.now() > until) return waiting(key, true)
          setTimeout(ask, 2500)
        })
        .catch(lost)
    })()
  }
  function lost() {
    history.replaceState(history.state, '', location.pathname)
    got.hidden = true
    page.hidden = false
    dispatchEvent(new Event('resize'))
  }

  var HOW = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet' }
  var ICONS = {
    name: '<path d="M12 20s-7-4.4-8.9-8.8C1.7 8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 2.8 1.5-1.7 3-2.8 5-2.8 3.4 0 5.3 3.5 3.9 6.7C19 15.6 12 20 12 20z"/>',
    slip: '<path d="M5.5 3.5h13v17l-2.2-1.6-2.1 1.6-2.2-1.6-2.2 1.6-2.1-1.6-2.2 1.6zM9 8.5h6M9 12.5h6"/>',
  }
  function row(icon, title, text) {
    return '<li>' + (ICONS[icon] ? '<i><svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[icon] + '</svg></i>' : icon) + '<div><b>' + title + '</b><span>' + text + '</span></div></li>'
  }
  function receipt(key) {
    return login()
      .catch(function () { return null })
      .then(function (token) {
        return Promise.all([
          send('/rest/v1/rpc/donation', { k: key }, token),
          send('/rest/v1/rpc/supporters', {}).catch(function () { return [] }),
        ]).then(function (r) {
          var d = r[0]
          if (!d) return lost()
          if (!d.paid) return wait(key)
          var open = saved(OPEN)
          if (open && open.key === key) keep(OPEN, null)
          if (location.hash !== '#receipt=' + key) history.replaceState(history.state, '', '#receipt=' + key)
          show(key, d, r[1], token)
        })
      })
  }
  function show(key, d, people, token) {
    var name = d.username
    var others = name && !d.mine
    var mark = !d.badge ? data.marks.supporter : d.badge.kind === 'first' ? data.marks.first[d.badge.no - 1] : data.marks.supporter
    var badge = d.badge && d.badge.kind === 'first' ? 'First five #' + d.badge.no : 'The Supporter badge'
    var listed = people.some(function (p) { return p.username === name })
    var facts = [
      ['Donation', rupees(d.paise)],
      ['Date', new Date(d.day + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })],
      ['Paid with', HOW[d.method] || 'Razorpay'],
      ['Receipt', d.test ? 'Test' : 'RK-' + String(d.no).padStart(4, '0')],
    ]
    var stamp = d.test ? 'Test payment' : 'Received'
    var thanks = 'Thank you' + (name ? ', ' + name : '') + '!'
    var rows = ''
    if (!others && !d.test && d.badge) rows += row(mark, badge, 'A badge on your profile')
    if (!others && !d.test && !name) rows += row(mark, badge, token ? 'Add this donation to your account' : 'Log in to get it')
    if (!others && name && listed) rows += row('name', 'Your name', 'With the supporters')
    if (!others) rows += row('slip', 'This receipt', d.mine && !d.test ? 'Also in your messages' : 'Yours to keep, at this link')
    var second = others || d.test ? '<a href="/donate">' + (others ? 'Donate too' : 'Done') + '</a>'
      : name ? '<a href="/profile">See my profile</a>'
      : token ? '<button type="button" class="got-claim">Get the badge</button>'
      : '<a href="/login?next=' + encodeURIComponent('/donate#receipt=' + key) + '">Log in for the badge</a>'
    turn(
      '<article class="slip"><div class="slip-top">' + data.words + data.rook + '<h1' + (name && name.length > 13 ? ' class="long"' : '') + '>' + esc(thanks) + '</h1></div><dl>' +
        facts.map(function (f, i) { return '<div' + (i ? '' : ' class="sum"') + '><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>' }).join('') +
        '</dl><div class="slip-foot"><span>rookahead.com</span><b>' + stamp + '</b></div></article><section class="after"><h2>' +
        (others ? esc(name) + ' supports Rookahead.' : 'Your donation arrived.') + '</h2><p>' + (others ? 'Free game review, for everyone.' : 'You’re helping keep Rookahead free for everyone.') + '</p><ul>' + rows +
        '</ul><div class="acts"><button type="button" class="got-main got-save">Save as picture</button>' + second + '</div></section>',
    )
    // Its own link, opened again: the page as it was.
    if (second.indexOf('/donate"') > 0) $('.acts a').addEventListener('click', function (e) {
      e.preventDefault()
      lost()
    })
    $('.got-save').addEventListener('click', function () { picture(thanks, facts, stamp, d.test ? 'test' : facts[3][1]) })
    var claim = $('.got-claim')
    if (claim) claim.addEventListener('click', function () {
      claim.disabled = true
      send('/rest/v1/rpc/claim_donation', { k: key }, token).then(function () { return receipt(key) }).catch(function () { claim.disabled = false })
    })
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

  // ── Arriving ──
  function arrive() {
    var key = (/^#receipt=([0-9a-f-]{36})$/.exec(location.hash) || [])[1]
    if (key) receipt(key).catch(lost)
    return key
  }
  addEventListener('hashchange', arrive)
  if (!arrive()) {
    // Left for a UPI app and came back to a page that had to load again: was it paid?
    var open = saved(OPEN)
    if (open && Date.now() - open.at < 864e5) check(open.key).then(function (yes) { if (yes) return receipt(open.key) }).catch(function () {})
    else if (open) keep(OPEN, null)
  }
})()
