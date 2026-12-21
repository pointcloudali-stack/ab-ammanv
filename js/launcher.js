/* Shows one app at a time. Each iframe loads on first use, then keeps its state while hidden. */
const buttons = document.querySelectorAll('#tabs button');
const frames = document.querySelectorAll('iframe');

function show(id) {
  frames.forEach(frame => {
    const active = frame.id === id;
    if (active && !frame.src) frame.src = frame.dataset.src;
    frame.classList.toggle('on', active);
    if (active && frame.contentWindow) frame.contentWindow.postMessage('av-auth-refresh', '*');
  });
  buttons.forEach(btn => btn.classList.toggle('on', btn.dataset.target === id));
}

buttons.forEach(btn => btn.addEventListener('click', () => show(btn.dataset.target)));
show('leads');
