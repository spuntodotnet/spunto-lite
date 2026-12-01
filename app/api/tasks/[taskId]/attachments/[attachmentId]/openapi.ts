import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Download a task attachment",
    description:
      "The bytes behind a `files` entry of a task event. PNG, JPEG, WebP and GIF are served inline with their own type; anything else downloads as `application/octet-stream`. Immutable, cached for a year.",
    tags: ["Tasks"],
    response: { content: "application/octet-stream", description: "The file (or the image, with its own content type)" },
    errors: [404],
  },
})
