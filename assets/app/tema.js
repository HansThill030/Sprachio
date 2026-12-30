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
    var p = document.getElementById('palco'), a;
    if (!e.target || e.target.type !== 'module' || !p) return;
    p.textContent = '';
    p.className = 've-pagina';
    p.append('A página não carregou inteira. Confira a internet. ');
    a = document.createElement('a'); a.href = location.href; a.textContent = 'Abrir de novo';
    a.addEventListener('click', function (x) { x.preventDefault(); location.reload(); });
    p.append(a);
  }, true);
  window.sprachioAparencia = function (nova) {
    try { localStorage.setItem('sprachio:aparencia', JSON.stringify(nova)); } catch (e) { /* only for this visit */ }
    if (nova.tema === 'claro' || nova.tema === 'escuro') r.dataset.tema = nova.tema; else delete r.dataset.tema;
    r.classList.toggle('letra-maior', !!nova.letra);
    r.classList.toggle('linhas-soltas', !!nova.linhas);
    r.classList.toggle('sem-movimento', !!nova.parado);
  };
})();
