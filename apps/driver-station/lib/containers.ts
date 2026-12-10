/**
 * Container images the KoalbyMQP organization publishes to GitHub Packages (ghcr.io).
 *
 * GitHub's Packages API refuses anonymous requests, even for public packages, so this
 * runs on the server with GITHUB_TOKEN and reaches the browser through /api/containers.
 */

const ORG = "KoalbyMQP";

export type ContainerPackage = {
  /** Package name within the organization, such as "face-ui". */
  name: string;
  /** Image reference without a tag, such as "ghcr.io/koalbymqp/face-ui". */
  image: string;
  /** Repository the package is published from, when it is linked to one. */
  repository: string | null;
  /** Tagged images, newest first. */
  versions: { digest: string; tags: string[] }[];
};

type GitHubPackage = { name: string; repository?: { name: string } | null };
type GitHubPackageVersion = {
  /** The image digest. */
  name: string;
  created_at: string;
  metadata?: { container?: { tags?: string[] } };
};

async function githubList<T>(path: string, token: string): Promise<T[]> {
  let url: string | undefined = `https://api.github.com${path}`;
  const items: T[] = [];
  while (url) {
    const res: Response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`GitHub: ${(data as { message?: string } | null)?.message || res.statusText}`);
    items.push(...(data as T[]));
    // Follow GitHub pagination so version menus include older images too.
    url = res.headers
      .get("link")
      ?.split(",")
      .find((link) => link.includes('rel="next"'))
      ?.match(/<([^>]+)>/)?.[1];
  }
  return items;
}

export async function listContainerPackages(): Promise<ContainerPackage[]> {
  const token = process.env.GITHUB_TOKEN;
  if (!token)
    throw new Error("GITHUB_TOKEN is not set on the Driver Station server. It needs the read:packages scope.");
  // Public packages only: /api/containers answers without a sign-in, so it must not reveal private ones.
  const packages = await githubList<GitHubPackage>(
    `/orgs/${ORG}/packages?package_type=container&visibility=public&per_page=100`,
    token
  );
  return Promise.all(
    packages.map(async (pkg) => {
      const versions = await githubList<GitHubPackageVersion>(
        `/orgs/${ORG}/packages/container/${encodeURIComponent(pkg.name)}/versions?per_page=100`,
        token
      );
      return {
        name: pkg.name,
        image: `ghcr.io/${ORG.toLowerCase()}/${pkg.name}`,
        repository: pkg.repository?.name ?? null,
        versions: versions
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .map((version) => ({
            digest: version.name,
            // "latest" moves with every publish, so list the tags that identify this image first.
            tags: [...(version.metadata?.container?.tags ?? [])].sort(
              (a, b) => Number(a === "latest") - Number(b === "latest")
            ),
          }))
          // Untagged versions are the per-platform parts of an image, not something to run.
          .filter((version) => version.tags.length > 0),
      };
    })
  );
}
