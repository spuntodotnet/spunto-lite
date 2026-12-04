// dist/static served as GitHub Pages serves it: a folder's index.html at `<path>/` (the bare path redirects there),
// `<path>.html` at `<path>`, 404.html for the rest. To check the export before it is published — no server of ours
// runs in production. `node scripts/serve.mjs [port]` (4322 by default).
import { createReadStream } from "node:fs"
import { stat } from "node:fs/promises"
import { createServer } from "node:http"
import { extname, join, normalize } from "node:path"

const root = join(import.meta.dirname, "../dist/static")
const port = Number(process.argv[2] ?? process.env.PORT ?? 4322)
const TYPES = {
  ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".xml": "application/xml", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2",
}
const kind = (file) => stat(file).then((s) => (s.isDirectory() ? "dir" : "file"), () => undefined)

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost")
  const path = normalize(decodeURIComponent(url.pathname))
  const send = (file, status = 200) => {
    res.writeHead(status, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" })
    createReadStream(file).pipe(res)
  }
  const file = join(root, path)
  const found = await kind(file)
  if (found === "file") return send(file)
  if (found === "dir") {
    if (!path.endsWith("/")) return res.writeHead(301, { location: `${path}/${url.search}` }).end()
    if ((await kind(join(file, "index.html"))) === "file") return send(join(file, "index.html"))
  }
  if (!path.endsWith("/") && (await kind(`${file}.html`)) === "file") return send(`${file}.html`)
  send(join(root, "404.html"), 404)
}).listen(port, "0.0.0.0", () => console.log(`dist/static on http://localhost:${port}`))
