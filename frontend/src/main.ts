import { ViteSSG } from 'vite-ssg'
import { createPinia } from 'pinia'
import App from './App.vue'
import { routes, setupGuards } from './router'

// Import styles
import './assets/styles/variables.css'
import './assets/styles/base.css'
import './assets/styles/components.css'

// The build ships the prerendered store state as a JSON block (see vite.config.ts).
// ViteSSG expects it here.
if (!import.meta.env.SSR) {
  const block = document.querySelector('script[id="initial-state"]')
  if (block) (window as any).__INITIAL_STATE__ = JSON.parse(block.textContent!)
}

export const createApp = ViteSSG(
  App,
  {
    routes,
    scrollBehavior() {
      return { top: 0 }
    },
  },
  ({ app, router, initialState, routePath }) => {
    const pinia = createPinia()
    app.use(pinia)
    // Ship the store state fetched during prerender to the browser, so
    // hydration starts from the same data the static HTML was rendered with.
    if (import.meta.env.SSR) {
      initialState.pinia = pinia.state.value
      initialState.page = router.resolve(routePath ?? '/').name
    } else {
      pinia.state.value = initialState.pinia || {}
      // Routes that are not prerendered (/login, /admin/...) are served the home
      // page, and a guide newer than the build gets 404.html. Hydrating another
      // page's HTML would keep its classes, so empty it and render from scratch.
      router.isReady().then(() => {
        if (router.currentRoute.value.name !== initialState.page) {
          document.getElementById('app').replaceChildren()
        }
      })
    }
    setupGuards(router)
  },
  { hydration: true },
)
