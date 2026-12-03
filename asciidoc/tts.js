(function () {
  var synth = window.speechSynthesis;
  var root = document.getElementById('content') || document.body;
  var blocks = [].slice.call(root.querySelectorAll('p, li, h1, h2, h3, h4, td, dt, dd, .title'))
    .filter(function (e) { return e.textContent.trim().length > 1 && !e.closest('pre'); });
  var idx = 0, playing = false, cur = null, bvoice = null, audio = null, token = 0;
  var piper = null, cache = {};
  var LS = window.localStorage;
  var PIPER_URL = 'https://esm.sh/@mintplex-labs/piper-tts-web@1.0.4?deps=onnxruntime-web@1.20.1';
  var ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
  var sessions = {};

  var bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;background:#222;color:#fff;' +
    'padding:8px 10px;border-radius:8px;font:13px sans-serif;display:flex;flex-wrap:wrap;gap:6px;align-items:center;max-width:340px';
  bar.innerHTML = '<button id="tp">&#9654; Читать</button><button id="ts">&#9632;</button>' +
    '<label>x<input id="tr" type="number" min="0.5" max="2" step="0.1" value="1" style="width:46px"></label>' +
    '<select id="te"><option value="piper">Piper (нейро)</option><option value="browser">Голос браузера</option></select>' +
    '<select id="tv"><option value="ru_RU-denis-medium">Denis</option><option value="ru_RU-dmitri-medium">Dmitri</option>' +
    '<option value="ru_RU-irina-medium">Irina</option><option value="ru_RU-ruslan-medium">Ruslan</option></select>' +
    '<span id="tst" style="flex-basis:100%;opacity:.7"></span>';
  document.body.appendChild(bar);
  var $ = function (i) { return document.getElementById(i); };
  var status = function (s) { $('tst').textContent = s || ''; };
  $('te').value = LS.getItem('tts_e') || 'piper';
  $('tv').value = LS.getItem('tts_v') || 'ru_RU-denis-medium';
  $('tr').value = LS.getItem('tts_r') || '1';

  function pickVoice() {
    if (!synth) return;
    var v = synth.getVoices().filter(function (x) { return /^ru/i.test(x.lang); });
    bvoice = v.filter(function (x) { return /online|natural|google/i.test(x.name); })[0] || v[0] || null;
  }
  pickVoice();
  if (synth) synth.onvoiceschanged = pickVoice;

  function mark(e) {
    if (cur) { cur.style.background = ''; cur.style.boxShadow = ''; }
    cur = e;
    if (e) {
      e.style.background = 'rgba(255,190,0,0.12)'; e.style.boxShadow = '-3px 0 0 rgba(255,190,0,0.7)';
      e.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
  function text(i) { return blocks[i].textContent.replace(/\s+/g, ' ').trim(); }

  function loadPiper() {
    if (!piper) piper = import(PIPER_URL);
    return piper;
  }
  function getSession(voice) {
    if (!sessions[voice]) {
      sessions[voice] = loadPiper().then(function (m) {
        var T = m.TtsSession || (m.default && m.default.TtsSession);
        return T.create({
          voiceId: voice,
          wasmPaths: {
            onnxWasm: ORT_BASE,
            piperData: 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data',
            piperWasm: 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm'
          },
          progress: function (p) { if (p && p.total) status('Загрузка модели: ' + Math.round(p.loaded * 100 / p.total) + '%'); }
        });
      });
    }
    return sessions[voice];
  }
  function synthPiper(i, voice) {
    var key = voice + ':' + i;
    if (!cache[key]) {
      cache[key] = getSession(voice).then(function (s) { return s.predict(text(i)); })
      .then(function (b) { return URL.createObjectURL(b); });
    }
    return cache[key];
  }

  function next(my) { if (my === token && playing) { idx++; speak(); } }
  function speak() {
    if (!playing || idx >= blocks.length) { stop(); return; }
    var my = token, i = idx;
    mark(blocks[i]);
    if ($('te').value === 'piper') {
      var voice = $('tv').value;
      status('Синтез...');
      synthPiper(i, voice).then(function (url) {
        if (my !== token) return;
        status('');
        if (i + 1 < blocks.length) synthPiper(i + 1, voice).catch(function () {});
        audio = new Audio(url);
        audio.playbackRate = parseFloat($('tr').value) || 1;
        audio.onended = function () { next(my); };
        audio.play();
      }).catch(function (err) {
        console.error(err);
        if (my !== token) return;
        status('Piper не загрузился, переключаю на голос браузера');
        $('te').value = 'browser';
        speak();
      });
    } else if (synth) {
      var u = new SpeechSynthesisUtterance(text(i));
      u.lang = 'ru-RU';
      if (bvoice) u.voice = bvoice;
      u.rate = parseFloat($('tr').value) || 1;
      u.onend = function () { next(my); };
      u.onerror = function (ev) { if (ev.error !== 'canceled' && ev.error !== 'interrupted') stop(); };
      synth.speak(u);
    }
  }
  function halt() {
    token++;
    if (synth) synth.cancel();
    if (audio) { audio.pause(); audio = null; }
  }
  function start(i) {
    halt(); idx = i; playing = true; paused = false;
    $('tp').innerHTML = '&#10074;&#10074; Пауза';
    speak();
  }
  var paused = false;
  function stop() {
    halt(); playing = false; paused = false; mark(null); status('');
    $('tp').innerHTML = '&#9654; Читать';
  }
  $('tp').onclick = function () {
    if (!playing) { start(idx); return; }
    if (paused) {
      if (audio) audio.play(); else if (synth) synth.resume();
      paused = false; $('tp').innerHTML = '&#10074;&#10074; Пауза';
    } else {
      if (audio) audio.pause(); else if (synth) synth.pause();
      paused = true; $('tp').innerHTML = '&#9654; Дальше';
    }
  };
  $('ts').onclick = function () { idx = 0; stop(); };
  $('tr').onchange = function () { LS.setItem('tts_r', $('tr').value); if (playing) start(idx); };
  $('te').onchange = function () { LS.setItem('tts_e', $('te').value); if (playing) start(idx); };
  $('tv').onchange = function () { LS.setItem('tts_v', $('tv').value); if (playing) start(idx); };
  root.addEventListener('dblclick', function (ev) {
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].contains(ev.target)) { start(i); return; }
    }
  });
})();
