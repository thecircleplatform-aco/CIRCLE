(function () {
  'use strict';

  var percent = 1;
  var dismissed = false;
  var reactMarked = false;
  var scriptsDone = 0;
  var scriptTotal = 0;
  var waitPoll = null;

  function clamp(n) {
    return Math.max(1, Math.min(100, Math.round(n)));
  }

  function setProgress(next, status) {
    if (dismissed) return;
    percent = clamp(Math.max(percent, next));
    var fill = document.getElementById('circle-admin-boot-progress-fill');
    var label = document.getElementById('circle-admin-boot-percent');
    var bar = document.querySelector('.circle-admin-boot-progress');
    var statusEl = document.getElementById('circle-admin-boot-status');
    if (fill) fill.style.width = percent + '%';
    if (label) label.textContent = percent + '%';
    if (bar) bar.setAttribute('aria-valuenow', String(percent));
    if (status && statusEl) statusEl.textContent = status;
  }

  function setBooting(on) {
    if (typeof document === 'undefined' || !document.body) return;
    if (on) document.body.classList.add('circle-admin-booting');
    else document.body.classList.remove('circle-admin-booting');
  }

  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    if (waitPoll) window.clearInterval(waitPoll);
    setProgress(100, 'Ready');
    setBooting(false);
    var el = document.getElementById('circle-admin-boot-splash');
    if (!el) return;
    el.style.pointerEvents = 'none';
    el.style.opacity = '0';
    window.setTimeout(function () {
      try {
        el.remove();
      } catch (_) {}
    }, 280);
  }

  function scriptWeight(src) {
    if (!src) return 8;
    if (src.indexOf('__expo-metro-runtime') !== -1) return 8;
    if (src.indexOf('__common') !== -1) return 18;
    if (/index-[a-f0-9]+\.js/i.test(src)) return 44;
    if (src.indexOf('admin-boot-progress') !== -1) return 0;
    if (src.indexOf('boot-theme') !== -1) return 4;
    return 10;
  }

  function scriptsProgressPercent() {
    var scripts = document.querySelectorAll('script[src]');
    var totalWeight = 0;
    var loadedWeight = 0;
    for (var i = 0; i < scripts.length; i++) {
      var s = scripts[i];
      var src = s.getAttribute('src') || '';
      var w = scriptWeight(src);
      if (!w) continue;
      totalWeight += w;
      if (s.dataset.adminBootLoaded === '1') loadedWeight += w;
    }
    if (!totalWeight) return percent;
    return 10 + Math.round((loadedWeight / totalWeight) * 48);
  }

  function trackDeferredScripts() {
    var scripts = document.querySelectorAll('script[src]');
    scriptTotal = scripts.length;
    for (var i = 0; i < scripts.length; i++) {
      (function (script) {
        var src = script.getAttribute('src') || '';
        if (scriptWeight(src) === 0) return;
        function onDone() {
          if (script.dataset.adminBootLoaded === '1') return;
          script.dataset.adminBootLoaded = '1';
          scriptsDone++;
          var p = scriptsProgressPercent();
          var label =
            scriptsDone < scriptTotal
              ? 'Loading admin modules (' + scriptsDone + '/' + scriptTotal + ')…'
              : 'Starting dashboard…';
          setProgress(p, label);
        }
        if (script.readyState === 'loaded' || script.readyState === 'complete') onDone();
        else {
          script.addEventListener('load', onDone);
          script.addEventListener('error', onDone);
        }
      })(scripts[i]);
    }
  }

  function inFlightBundlePercent() {
    var entries = performance.getEntriesByType('resource');
    var main = null;
    for (var i = 0; i < entries.length; i++) {
      if (/index-[a-f0-9]+\.js/i.test(entries[i].name)) main = entries[i];
    }
    if (!main || main.responseEnd > 0) return percent;
    var elapsed = Math.max(0, performance.now() - main.startTime);
    var ratio = Math.min(1, elapsed / 12000);
    return 12 + Math.round(ratio * 46);
  }

  var phases = {
    start: { p: 1, s: 'Starting…' },
    dom: { p: 6, s: 'Loading shell…' },
    assets: { p: 12, s: 'Loading assets…' },
    scripts: { p: 48, s: 'Loading admin modules…' },
    react: { p: 62, s: 'Starting dashboard…' },
    shell: { p: 78, s: 'Preparing console…' },
    dashboard: { p: 90, s: 'Loading admin data…' },
    ready: { p: 100, s: 'Ready' },
  };

  window.circleAdminBoot = {
    getPercent: function () {
      return percent;
    },
    setProgress: setProgress,
    mark: function (phase) {
      var step = phases[phase];
      if (!step) return;
      if (phase === 'react') reactMarked = true;
      setProgress(step.p, step.s);
      if (phase === 'ready') dismiss();
    },
    dismiss: dismiss,
  };

  setBooting(true);
  setProgress(1, phases.start.s);

  document.addEventListener('DOMContentLoaded', function () {
    setProgress(phases.dom.p, phases.dom.s);
    trackDeferredScripts();
  });

  window.addEventListener('load', function () {
    setProgress(Math.max(percent, phases.assets.p), phases.assets.s);
    trackDeferredScripts();
  });

  waitPoll = window.setInterval(function () {
    if (dismissed) {
      window.clearInterval(waitPoll);
      return;
    }
    if (!reactMarked) {
      var next = Math.max(scriptsProgressPercent(), inFlightBundlePercent());
      if (next > percent) {
        setProgress(next, next >= 48 ? phases.scripts.s : phases.assets.s);
      }
    }
  }, 120);

  window.setTimeout(function () {
    if (!dismissed && percent < 100) dismiss();
  }, 45000);
})();
