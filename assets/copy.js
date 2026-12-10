(() => {
  'use strict';
  // Copies the code only: no line numbers, no removed lines, no hunk headers.
  const copyText = text => {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((ok, ng) => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? ok() : ng(); } catch (e) { ng(e); }
      ta.remove();
    });
  };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.scb-copy');
    if (!b) return;
    const fig = b.closest('.scb');
    const text = Array.from(fig.querySelectorAll('pre .line'))
      .filter(l => !l.classList.contains('remove') && !l.classList.contains('scb-hunk'))
      .map(l => l.textContent).join('\n');
    const label = b.dataset.label || (b.dataset.label = b.textContent);
    const ko = label === '복사';
    copyText(text).then(() => {
      b.textContent = ko ? '복사됨' : 'Copied'; b.classList.add('scb-done');
      setTimeout(() => { b.textContent = label; b.classList.remove('scb-done'); }, 1500);
    }, () => { b.textContent = ko ? '실패' : 'Failed'; });
  });
  // A host page may attach its own copy button to every <pre>; ours replaces it.
  const tidy = () => {
    document.querySelectorAll('.scb pre > button').forEach(x => x.remove());
    document.querySelectorAll('.scb-copy.scb-done').forEach(b => {
      b.classList.remove('scb-done'); if (b.dataset.label) b.textContent = b.dataset.label;
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tidy); else tidy();
})();
