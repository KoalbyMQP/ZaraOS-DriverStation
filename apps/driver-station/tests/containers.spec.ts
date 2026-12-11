import { test, expect } from "@playwright/test";
import { listContainerPackages } from "../lib/containers";

const api = "https://api.github.com/orgs/KoalbyMQP";
const originalFetch = globalThis.fetch;
const originalToken = process.env.GITHUB_TOKEN;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = originalToken;
});

const version = (digest: string, created_at: string, tags: string[]) => ({
  name: digest,
  created_at,
  metadata: { package_type: "container", container: { tags } },
});

test("lists the organization's public packages with their tagged images, newest first", async () => {
  process.env.GITHUB_TOKEN = "test-token";
  const faceVersions = `${api}/packages/container/face-ui/versions?per_page=100`;
  const responses: Record<string, Response> = {
    [`${api}/packages?package_type=container&visibility=public&per_page=100`]: Response.json([
      { name: "face-ui", repository: { name: "Apps" } },
      { name: "zaraos/dev" },
    ]),
    // GitHub pages through versions; the order they arrive in is not relied on.
    [faceVersions]: Response.json(
      [version("sha256:old", "2026-04-01T00:00:00Z", ["v1.0.0"]), version("sha256:part", "2026-06-01T00:00:00Z", [])],
      { headers: { Link: `<${faceVersions}&page=2>; rel="next", <${faceVersions}&page=2>; rel="last"` } }
    ),
    [`${faceVersions}&page=2`]: Response.json([version("sha256:new", "2026-05-01T00:00:00Z", ["latest", "v2.0.0"])]),
    [`${api}/packages/container/zaraos%2Fdev/versions?per_page=100`]: Response.json([]),
  };
  const requested: string[] = [];
  globalThis.fetch = async (input, init) => {
    requested.push(String(input));
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-token");
    return responses[String(input)] ?? Response.json({ message: "Not Found" }, { status: 404 });
  };

  expect(await listContainerPackages()).toEqual([
    {
      name: "face-ui",
      image: "ghcr.io/koalbymqp/face-ui",
      repository: "Apps",
      versions: [
        { digest: "sha256:new", tags: ["v2.0.0", "latest"] },
        { digest: "sha256:old", tags: ["v1.0.0"] },
      ],
    },
    { name: "zaraos/dev", image: "ghcr.io/koalbymqp/zaraos/dev", repository: null, versions: [] },
  ]);
  expect(requested.sort()).toEqual(Object.keys(responses).sort());
});

test("reports a missing token without contacting GitHub, and passes on GitHub's own errors", async () => {
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return Response.json({ message: "You need at least read:packages scope to list packages." }, { status: 403 });
  };
  delete process.env.GITHUB_TOKEN;
  await expect(listContainerPackages()).rejects.toThrow("GITHUB_TOKEN is not set");
  expect(requests).toBe(0);

  process.env.GITHUB_TOKEN = "test-token";
  await expect(listContainerPackages()).rejects.toThrow(
    "GitHub: You need at least read:packages scope to list packages."
  );
  expect(requests).toBe(1);
});
