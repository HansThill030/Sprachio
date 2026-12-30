// Runs before the first paint, so the page never flashes in the wrong theme. Choices stay on this device.
(function () {
  var r = document.documentElement, a = {};
  try { a = JSON.parse(localStorage.getItem('sprachio:aparencia')) || {}; } catch (e) { /* private window */ }
  if (a.tema === 'claro' || a.tema === 'escuro') r.dataset.tema = a.tema; else delete r.dataset.tema;
  r.classList.toggle('letra-maior', !!a.letra);
  r.classList.toggle('linhas-soltas', !!a.linhas);
  r.classList.toggle('sem-movimento', !!a.parado);
  // The page itself did not arrive (weak signal, or a new version going out): say it, instead of an empty screen.
  addEventListener('error', function (e) {
    var p = document.getElementById('palco'), m, t, x, a;
    if (!e.target || e.target.type !== 'module' || !p) return;
    p.textContent = '';
    m = document.createElement('main'); m.className = 've-pagina ve-pilha'; m.id = 'conteudo';
    t = document.createElement('h1'); t.className = 've-titulo'; t.textContent = 'A página não carregou inteira';
    x = document.createElement('p'); x.textContent = 'Confira a internet e abra de novo. O que você escreveu continua guardado.';
    a = document.createElement('a'); a.href = location.href; a.textContent = 'Abrir de novo';
    a.addEventListener('click', function (c) { c.preventDefault(); location.reload(); });
    m.append(t, x, a); p.append(m);
  }, true);
  window.sprachioAparencia = function (nova) {
    try { localStorage.setItem('sprachio:aparencia', JSON.stringify(nova)); } catch (e) { /* only for this visit */ }
    if (nova.tema === 'claro' || nova.tema === 'escuro') r.dataset.tema = nova.tema; else delete r.dataset.tema;
    r.classList.toggle('letra-maior', !!nova.letra);
    r.classList.toggle('linhas-soltas', !!nova.linhas);
    r.classList.toggle('sem-movimento', !!nova.parado);
  };
})();
