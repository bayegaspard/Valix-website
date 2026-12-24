/* Runs first in <head>: marks that JavaScript is on, and that motion is welcome
   unless the visitor asked for reduced motion. Kept as a file, not inline, so
   the Content Security Policy can block every inline script. */
(function (d) {
  d.classList.add('js');
  var s = document.currentScript;
  if (s && s.hasAttribute('data-motion') && window.matchMedia &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches) d.classList.add('motion');
})(document.documentElement);
