// Address of the public repository. If empty, links to it stay hidden.
export const REPO = 'https://github.com/geromey/pedalconnect';
document.getElementById('nav')?.addEventListener('click', (e) => { if (e.target.closest('a') && e.currentTarget.matches(':popover-open')) e.currentTarget.hidePopover(); }); // the menu of small screens
for (const link of document.querySelectorAll('[data-repo]')) { link.hidden = !REPO; link.href = REPO + link.dataset.repo; }
