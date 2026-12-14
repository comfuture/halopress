// Progressive pagination for published Pages. The server owns every list's
// source and markup. No query is started on the initial load.
(() => {
  let active
  const selector = '[data-feed]'
  const links = 'a[data-feed-page]'
  const key = feed => 'list.' + feed.dataset.feed
  const current = new URL(location.href)

  // Sibling pagination retains the most recent cursor for each other feed.
  function syncLinks(url) {
    // Recovery stays a native link so Retry also works with no cursor change.
    for (const link of document.querySelectorAll(links + ', a[data-feed-reset]')) {
      const own = key(link.closest(selector))
      const cursor = new URL(link.href).searchParams.get(own)
      const next = new URL(url)
      if (cursor) next.searchParams.set(own, cursor)
      else next.searchParams.delete(own)
      next.hash = link.hash
      link.href = next.href
    }
    current.href = url.href
  }

  async function navigate(url, clicked) {
    active?.abort()
    const request = new AbortController()
    active = request
    const changed = [...document.querySelectorAll(selector)].filter(feed =>
      current.searchParams.get(key(feed)) !== url.searchParams.get(key(feed)))
    if (!changed.length) {
      for (const feed of document.querySelectorAll(selector)) feed.removeAttribute('aria-busy')
      return
    }
    for (const feed of changed) feed.setAttribute('aria-busy', 'true')
    try {
      const response = await fetch(url, { signal: request.signal, cache: 'no-store', redirect: 'error' })
      if (!response.ok) throw new Error()
      const html = new DOMParser().parseFromString(await response.text(), 'text/html')
      if (request.signal.aborted) return
      const replacements = changed.map(feed => html.getElementById(feed.id))
      if (replacements.some((item, i) => item?.dataset.feed !== changed[i].dataset.feed)) throw new Error()
      changed.forEach((feed, i) => feed.replaceWith(replacements[i]))
      if (clicked) {
        history.pushState(null, '', url)
        replacements[0].focus({ preventScroll: true })
        replacements[0].scrollIntoView({ block: 'start' })
      }
      syncLinks(url)
    } catch {
      // Preserve native navigation, including server error handling.
      if (!request.signal.aborted) location.assign(url.href)
    } finally {
      if (request === active) {
        for (const feed of document.querySelectorAll(selector)) feed.removeAttribute('aria-busy')
      }
    }
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const link = event.target.closest(links)
    if (!link || link.origin !== location.origin || link.pathname !== location.pathname) return
    event.preventDefault()
    navigate(new URL(link.href), true)
  })
  window.addEventListener('popstate', () => navigate(new URL(location.href), false))
})()
