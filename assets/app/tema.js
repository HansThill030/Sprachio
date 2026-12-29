// Runs before the first paint, so the page never flashes in the wrong theme. Choices stay on this device.
(function () {
  var r = document.documentElement, a = {};
  try { a = JSON.parse(localStorage.getItem('sprachio:aparencia')) || {}; } catch (e) { /* private window */ }
  if (a.tema === 'claro' || a.tema === 'escuro') r.dataset.tema = a.tema; else delete r.dataset.tema;
  r.classList.toggle('letra-maior', !!a.letra);
  r.classList.toggle('linhas-soltas', !!a.linhas);
  r.classList.toggle('sem-movimento', !!a.parado);
  window.sprachioAparencia = function (nova) {
    try { localStorage.setItem('sprachio:aparencia', JSON.stringify(nova)); } catch (e) { /* only for this visit */ }
    if (nova.tema === 'claro' || nova.tema === 'escuro') r.dataset.tema = nova.tema; else delete r.dataset.tema;
    r.classList.toggle('letra-maior', !!nova.letra);
    r.classList.toggle('linhas-soltas', !!nova.linhas);
    r.classList.toggle('sem-movimento', !!nova.parado);
  };
})();
