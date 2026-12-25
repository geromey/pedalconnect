// Address of the public repository, such as 'https://github.com/…/pedalconnect'. Empty until it exists: links to it stay hidden.
export const REPO = '';
for (const link of document.querySelectorAll('[data-repo]')) { link.hidden = !REPO; link.href = REPO + link.dataset.repo; }
