// Runs before the first paint, so the page never flashes in the wrong theme. Choices stay on this device.
(function () {
  var r = document.documentElement, a = {};
  try { a = JSON.parse(localStorage.getItem('sprachio:aparencia')) || {}; } catch (e) { /* private window */ }
  if (a.tema === 'claro' || a.tema === 'escuro') r.dataset.tema = a.tema; else delete r.dataset.tema;
  r.classList.toggle('letra-maior', !!a.letra);
  r.classList.toggle('linhas-soltas', !!a.linhas);
  r.classList.toggle('sem-movimento', !!a.parado);
  // The page itself did not arrive, or its files are of two versions (weak signal, or a new version going out).
  // Once it opens itself again; the second time it says so, instead of an empty screen.
  function falta() {
    var p = document.getElementById('palco'), m, t, x, a, k = 'sprachio:de-novo', antes = null;
    if (!p || !p.querySelector('.ve-espera-inicio')) return; // it is running, or the words below are already there
    try { antes = sessionStorage.getItem(k); sessionStorage.setItem(k, Date.now()); } catch (e) { antes = Date.now(); }
    if (!antes || Date.now() - antes > 60000) return setTimeout(function () { location.reload(); }, 1500);
    p.textContent = '';
    m = document.createElement('main'); m.className = 've-pagina ve-pilha'; m.id = 'conteudo';
    t = document.createElement('h1'); t.className = 've-titulo'; t.textContent = 'A página não carregou inteira';
    x = document.createElement('p'); x.textContent = 'Confira a internet e abra de novo. O que você escreveu continua guardado.';
    a = document.createElement('a'); a.href = location.href; a.textContent = 'Abrir de novo';
    a.addEventListener('click', function (c) { c.preventDefault(); location.reload(); });
    m.append(t, x, a); p.append(m);
  }
  addEventListener('error', function (e) { // a file that did not come, or a part that asks another for what it does not have
    if (e.target === window || e.target.type === 'module' || e.target.rel === 'stylesheet') falta();
  }, true);
  window.sprachioAparencia = function (nova) {
    try { localStorage.setItem('sprachio:aparencia', JSON.stringify(nova)); } catch (e) { /* only for this visit */ }
    if (nova.tema === 'claro' || nova.tema === 'escuro') r.dataset.tema = nova.tema; else delete r.dataset.tema;
    r.classList.toggle('letra-maior', !!nova.letra);
    r.classList.toggle('linhas-soltas', !!nova.linhas);
    r.classList.toggle('sem-movimento', !!nova.parado);
  };
})();
