// Runs the script in the built-in browser (no Tampermonkey there). The script reloads the game at times, which would end it.
// Use: open https://polarlogix.de/en/imprint, have the script in localStorage['plaAdvisor.src'], paste this.
// The game runs in a full-page frame; every new game page gets the script again, early enough to see what it loads.
document.body.innerHTML = '';
const fr = document.createElement('iframe');
fr.id = 'game';
fr.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483647';
document.body.appendChild(fr);
window.restarts = 0;
const seen = new WeakSet();
setInterval(() => {
  const w = fr.contentWindow;
  if (!w || !w.document || !/^\/play/.test(w.location.pathname) || seen.has(w.document)) return;
  seen.add(w.document);
  w.eval(localStorage.getItem('plaAdvisor.src'));
  window.restarts++;
}, 5);
window.G = () => fr.contentWindow.__plaAdvisor;
fr.src = '/play';
