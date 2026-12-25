// Address of the public repository. If empty, links to it stay hidden.
export const REPO = 'https://github.com/geromey/pedalconnect';
for (const link of document.querySelectorAll('[data-repo]')) { link.hidden = !REPO; link.href = REPO + link.dataset.repo; }
