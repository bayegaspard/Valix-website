// Marks the section being read in the Contents list on the Terms and Privacy pages.
(function () {
  var links = Array.prototype.slice.call(document.querySelectorAll('.legal-toc-desktop a'));
  if (!links.length || !('IntersectionObserver' in window)) return;

  var byId = {};
  links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
  var headings = Object.keys(byId).map(function (id) { return document.getElementById(id); }).filter(Boolean);

  function mark(id) {
    links.forEach(function (a) { a.removeAttribute('aria-current'); });
    if (byId[id]) byId[id].setAttribute('aria-current', 'true');
  }

  var visible = {};
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
    for (var i = 0; i < headings.length; i++) {
      if (visible[headings[i].id]) { mark(headings[i].id); return; }
    }
  }, { rootMargin: '-110px 0px -65% 0px' });

  headings.forEach(function (h) { observer.observe(h); });
  if (headings[0]) mark(headings[0].id);

  // Close the phone contents list after a section is chosen.
  var mobile = document.querySelector('.legal-toc-mobile');
  if (mobile) {
    mobile.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') mobile.removeAttribute('open');
    });
  }
})();
