export const dynamic = "force-static"

/**
 * The interactive reference of `/openapi.json` (Scalar, like Cloud's `/api/docs`). Scalar's script
 * comes from its CDN: the page needs the network, the API it describes doesn't.
 */
export async function GET() {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Spunto Lite API</title>
  </head>
  <body>
    <script id="api-reference" data-url="/openapi.json"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>`
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } })
}
