// Self-update (services/self-update.ts): which references are pinned, and how our successor is
// described — our config minus what came from our image, plus our networks. `npm test`.
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { ContainerInspectInfo, ImageInspectInfo } from "dockerode"

const dataDir = mkdtempSync(join(tmpdir(), "lite-self-update-test-"))
process.env.DATA_DIR = "/app/data"
process.env.DB_PATH = join(dataDir, "test.db")

const { isPinned, planRecreate } = await import("./self-update")

describe("isPinned", () => {
  it("follows floating tags", () => {
    for (const ref of ["ghcr.io/spuntodotnet/spunto-lite:latest", "ghcr.io/spuntodotnet/spunto-lite", "localhost:5000/lite:main"])
      assert.equal(isPinned(ref), false, ref)
  })
  it("stays on commits, versions and digests", () => {
    for (const ref of [
      "ghcr.io/spuntodotnet/spunto-lite:sha-9e7f64b",
      "ghcr.io/spuntodotnet/spunto-lite:1.2.3",
      "ghcr.io/spuntodotnet/spunto-lite@sha256:5fe27c4dd0c11ad95d90871cf0bcdbd359507cef5b171bb61443d0fd07e6d018",
    ])
      assert.equal(isPinned(ref), true, ref)
  })
})

describe("planRecreate", () => {
  const ref = "ghcr.io/spuntodotnet/spunto-lite:latest"
  const oldImage = {
    Id: "sha256:" + "a".repeat(64),
    RepoDigests: [`ghcr.io/spuntodotnet/spunto-lite@sha256:${"1".repeat(64)}`],
    Config: {
      Env: ["PATH=/usr/bin", "NODE_ENV=production", "SPUNTO_LITE_VERSION=latest-" + "0".repeat(40)],
      Cmd: ["npm", "run", "start"],
      Entrypoint: ["docker-entrypoint.sh"],
      WorkingDir: "/app",
      ExposedPorts: { "80/tcp": {} },
      Labels: { "org.opencontainers.image.revision": "0".repeat(40) },
    },
  } as unknown as ImageInspectInfo
  const newImage = {
    Id: "sha256:" + "b".repeat(64),
    Config: { Env: ["SPUNTO_LITE_VERSION=latest-" + "f".repeat(40)] },
  } as unknown as ImageInspectInfo
  const container = {
    Id: "145fb09d0b7e" + "c".repeat(52),
    Name: "/spunto-lite",
    Image: oldImage.Id,
    Config: {
      Hostname: "145fb09d0b7e",
      Image: ref,
      Env: [...oldImage.Config.Env!, "DATA_ENCRYPTION_KEY=secret", "PORT=80"],
      Cmd: ["npm", "run", "start"],
      Entrypoint: ["docker-entrypoint.sh"],
      WorkingDir: "/app",
      ExposedPorts: { "80/tcp": {}, "443/tcp": {} },
      Labels: { "org.opencontainers.image.revision": "0".repeat(40), "com.docker.compose.service": "spunto-lite" },
    },
    HostConfig: { NetworkMode: "spunto-lite_default", RestartPolicy: { Name: "unless-stopped" }, Binds: ["/var/run/docker.sock:/var/run/docker.sock"] },
    NetworkSettings: {
      Networks: {
        "spunto-lite_default": { IPAMConfig: { IPv4Address: "10.79.0.10" }, Aliases: ["spunto-lite", "spunto-lite", "145fb09d0b7e"] },
        "mp-shared-net": { Aliases: ["spunto-lite"] },
      },
    },
    Mounts: [{ Type: "volume", Name: "spunto-lite-data", Destination: "/app/data" }],
  } as unknown as ContainerInspectInfo

  const plan = planRecreate({ container, image: oldImage, ref }, newImage)

  it("keeps what we were given and leaves the image's defaults to the new image", () => {
    const c = plan.create as Record<string, unknown>
    assert.equal(c.Image, ref)
    assert.deepEqual(c.Env, ["DATA_ENCRYPTION_KEY=secret", "PORT=80"])
    assert.deepEqual(c.Labels, { "com.docker.compose.service": "spunto-lite" })
    assert.deepEqual(c.ExposedPorts, { "443/tcp": {} })
    for (const key of ["Cmd", "Entrypoint", "WorkingDir", "Hostname"]) assert.equal(key in c, false, key)
    assert.equal(c.HostConfig, container.HostConfig)
  })

  it("rejoins our networks with our aliases and pinned address, not our old id", () => {
    assert.deepEqual((plan.create.NetworkingConfig as { EndpointsConfig: unknown }).EndpointsConfig, {
      "spunto-lite_default": { IPAMConfig: { IPv4Address: "10.79.0.10" }, Aliases: ["spunto-lite"] },
    })
    assert.deepEqual(plan.extraNetworks, [{ name: "mp-shared-net", endpoint: { Aliases: ["spunto-lite"] } }])
    assert.deepEqual(plan.health, { network: "spunto-lite_default", port: 80 })
  })

  it("names both versions and where to report", () => {
    assert.equal(plan.name, "spunto-lite")
    assert.equal(plan.from, "latest-" + "0".repeat(40))
    assert.equal(plan.to, "latest-" + "f".repeat(40))
    assert.equal(plan.reportPath, "/report/self-update.json")
  })
})
