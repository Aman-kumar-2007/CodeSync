import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Keep the admin and student CSS/entry points separate, but build both from the repository root.
function adminEntry() {
  const rewrite = (req, res, next) => {
    const url = new URL(req.url, "http://localhost")
    if (/^\/welcome\/?$/.test(url.pathname)) {
      res.writeHead(302, { Location: "/" })
      res.end()
      return
    }
    if (/^\/(privacy-policy|terms)\/?$/.test(url.pathname)) {
      req.url = "/public-info/index.html" + url.search
      return next()
    }
    // The relative admin script must resolve under /admin/ in development.
    if (url.pathname === "/admin") {
      res.writeHead(302, { Location: "/admin/" + url.search })
      res.end()
      return
    }
    if (url.pathname === "/admin/") req.url = "/admin/index.html" + url.search
    next()
  }
  return {
    name: "codesync-admin-entry",
    configureServer(server) { server.middlewares.use(rewrite) },
    configurePreviewServer(server) { server.middlewares.use(rewrite) },
  }
}
export default defineConfig({
  plugins: [adminEntry(), react(), tailwindcss()],
  resolve: { dedupe: ["react", "react-dom", "@supabase/supabase-js", "lucide-react"] },
  build: {
    rolldownOptions: {
      input: {
        student: resolve(import.meta.dirname, "index.html"),
        admin: resolve(import.meta.dirname, "admin/index.html"),
        publicInfo: resolve(import.meta.dirname, "public-info/index.html"),
      },
    },
  },
})
