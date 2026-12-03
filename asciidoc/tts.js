(function () {
  var synth = window.speechSynthesis;
  if (!synth) return;
  var root = document.getElementById('content') || document.body;
  var blocks = [].slice.call(root.querySelectorAll('p, li, h1, h2, h3, h4, td, dt, dd, .title'))
    .filter(function (e) { return e.textContent.trim().length > 1 && !e.closest('pre'); });
  var idx = 0, playing = false, cur = null, voice = null;

  var bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;background:#222;color:#fff;' +
    'padding:8px 10px;border-radius:8px;font:13px sans-serif;display:flex;gap:6px;align-items:center;opacity:.95';
  bar.innerHTML = '<button id="tp">&#9654; Читать</button><button id="ts">&#9632;</button>' +
    '<label>x<input id="tr" type="number" min="0.5" max="3" step="0.1" value="1" style="width:48px"></label>';
  document.body.appendChild(bar);
  var $ = function (i) { return document.getElementById(i); };

  function pickVoice() {
    var v = synth.getVoices().filter(function (x) { return /^ru/i.test(x.lang); });
    voice = v.filter(function (x) { return /online|natural|google/i.test(x.name); })[0] || v[0] || null;
  }
  pickVoice();
  synth.onvoiceschanged = pickVoice;

  function mark(e) {
    if (cur) { cur.style.background = ''; cur.style.boxShadow = ''; }
    cur = e;
    if (e) { e.style.background = 'rgba(255,190,0,0.12)'; e.style.boxShadow = '-3px 0 0 rgba(255,190,0,0.7)'; e.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
  function speak() {
    if (!playing || idx >= blocks.length) { stop(); return; }
    var e = blocks[idx];
    mark(e);
    var u = new SpeechSynthesisUtterance(e.textContent.replace(/\s+/g, ' ').trim());
    u.lang = 'ru-RU';
    if (voice) u.voice = voice;
    u.rate = parseFloat($('tr').value) || 1;
    u.onend = function () { if (playing) { idx++; speak(); } };
    u.onerror = function (ev) { if (ev.error !== 'canceled' && ev.error !== 'interrupted') stop(); };
    synth.speak(u);
  }
  function start(i) {
    synth.cancel();
    idx = i; playing = true;
    $('tp').innerHTML = '&#10074;&#10074; Пауза';
    speak();
  }
  function stop() {
    playing = false; synth.cancel(); mark(null);
    $('tp').innerHTML = '&#9654; Читать';
  }
  $('tp').onclick = function () {
    if (!playing) { start(idx); }
    else if (synth.paused) { synth.resume(); $('tp').innerHTML = '&#10074;&#10074; Пауза'; }
    else { synth.pause(); $('tp').innerHTML = '&#9654; Дальше'; }
  };
  $('ts').onclick = function () { idx = 0; stop(); };
  $('tr').onchange = function () { if (playing) start(idx); };
  // Двойной клик по абзацу: читать с этого места
  root.addEventListener('dblclick', function (ev) {
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].contains(ev.target)) { start(i); return; }
    }
  });
})();
