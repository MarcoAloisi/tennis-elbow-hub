// Requests the app once this small file is here, so on slow phones it does not compete with the stylesheets
// that hold back the first paint. vite.config.ts writes the address of the app in data-app.
import(document.querySelector('script[data-app]').dataset.app)
