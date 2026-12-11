"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Badge } from "@repo/ui/components/badge/badge";
import { Banner } from "@repo/ui/components/banner/banner";
import { Button } from "@repo/ui/components/button/button";
import { DropdownMenu } from "@repo/ui/components/dropdown/dropdown";
import { Empty } from "@repo/ui/components/empty/empty";
import { Field } from "@repo/ui/components/field/field";
import { InputGroup } from "@repo/ui/components/input-group/input-group";
import { LayerCard } from "@repo/ui/components/layer-card/layer-card";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import {
  ArrowClockwiseIcon,
  CaretRightIcon,
  MagnifyingGlassIcon,
  PackageIcon,
  SlidersHorizontalIcon,
  WarningCircleIcon,
} from "@repo/ui/icons";
import { LaunchOptionsDialog } from "@/components/LaunchOptionsDialog";
import { useConnection } from "@/contexts/ConnectionContext";
import { appSlug, isLive, useProject, type AppLaunch } from "@/contexts/ProjectContext";
import type { ContainerPackage } from "@/lib/containers";
import { hasLaunchOptions, useLaunchOptions } from "@/lib/launch-options";

const errorIcon = <WarningCircleIcon weight="fill" />;
const imageName = (repository: string) => repository.split("/").at(-1) || repository;
const runnableTags = (tags: string[]) =>
  [...new Set(tags.filter((tag) => tag && tag !== "<none>"))].sort((a, b) =>
    b.localeCompare(a, undefined, { numeric: true })
  );

type CatalogApp = {
  id: string;
  name: string;
  /** The repository that publishes the app, or "Local" for an image that is only on the robot. */
  source?: string | null;
  versions: AppLaunch[];
  installed?: boolean;
  installationKnown?: boolean;
  /** Every name for the newest published image; a running version outside them can be offered an update. */
  current?: string[];
};

/** Split an image reference into the app it runs and its version, or null if it is not one. */
function parseImage(image: string): { name: string; app: string; version: string } | null {
  const [repository = "", digest] = image.split("@");
  // Read the tag from the last path segment so registry ports stay intact.
  const [name = "", tag] = (repository.split("/").at(-1) ?? "").split(":");
  const app = appSlug(name);
  if (!app || /\s|:\/\//.test(image) || tag === "" || digest === "") return null;
  return { name, app, version: digest ?? tag ?? "latest" };
}

function DirectImageForm() {
  const labelId = useId();
  const { connection } = useConnection();
  const { startApp, pendingRuns } = useProject();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const image = value.trim();
  const url = `image:${image}`;
  const pending = pendingRuns.includes(url);
  const parsed = parseImage(image);
  const customized = hasLaunchOptions(useLaunchOptions(parsed?.app ?? ""));

  function runImage() {
    if (!connection || !image || pending) return;
    if (!parsed) {
      setError("Enter an image reference such as ghcr.io/koalbymqp/python-example:test-1, without https://.");
      return;
    }
    setError(null);
    void startApp({ url, ...parsed, image });
  }

  return (
    <>
      <form
        aria-label="Run container image"
        onSubmit={(event) => {
          event.preventDefault();
          runImage();
        }}
      >
        <Field
          label={<span id={labelId}>Container image</span>}
          description={
            !connection
              ? "Connect to a robot to run an image."
              : customized
                ? `Runs on the connected robot with your launch options for ${parsed!.app}.`
                : "Run an image directly on the connected robot."
          }
          error={error ? { message: <span role="alert">{error}</span>, match: true } : undefined}
        >
          <InputGroup disabled={pending}>
            <InputGroup.Input
              name="image"
              aria-labelledby={labelId}
              placeholder="ghcr.io/koalbymqp/python-example:test-1"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={!!error}
            />
            <InputGroup.Addon align="end">
              <InputGroup.Button
                type="button"
                shape="square"
                icon={SlidersHorizontalIcon}
                aria-label="Launch options"
                title={parsed ? `Launch options for ${parsed.app}` : "Enter an image to set its launch options"}
                disabled={!parsed || pending}
                onClick={() => setOptionsOpen(true)}
              />
            </InputGroup.Addon>
            <InputGroup.Button
              type="submit"
              variant="primary"
              icon={pending ? <Spinner /> : undefined}
              disabled={!connection || !image || pending}
            >
              {pending ? "Starting…" : "Run image"}
            </InputGroup.Button>
          </InputGroup>
        </Field>
      </form>
      {/* Outside the form: the dialog has its own, and its submit would bubble into this one. */}
      {parsed && (
        <LaunchOptionsDialog app={parsed.app} name={parsed.name} open={optionsOpen} onOpenChange={setOptionsOpen} />
      )}
    </>
  );
}

function AppRow({ app }: { app: CatalogApp }) {
  const { connection } = useConnection();
  const { startApp, updateApp, pendingRuns, instances, busy } = useProject();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const latest = app.versions[0];
  const pending = app.versions.some((v) => pendingRuns.includes(v.url));
  const customized = hasLaunchOptions(useLaunchOptions(latest?.app ?? ""));
  const running = latest && instances.find((instance) => instance.app === latest.app && isLive(instance));
  const outdated = app.current && running && !app.current.includes(running.version) ? running : null;
  const updating = !!outdated && busy[outdated.id] === "updating";
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <span className="max-w-full truncate font-medium" title={app.name}>
          {app.name}
        </span>
        {app.source && <Badge variant="secondary">{app.source}</Badge>}
        {latest && (
          <Badge variant="outline" className="max-w-56 shrink">
            <span className="truncate" title={latest.version}>
              {latest.version}
            </span>
          </Badge>
        )}
        <span className="text-(length:--kumo-font-size-xs)/[var(--tw-leading,var(--kumo-line-height-xs))] whitespace-nowrap text-kumo-subtle tabular-nums">
          {app.versions.length} {app.versions.length === 1 ? "version" : "versions"}
        </span>
        {app.installationKnown && (
          <span className="text-(length:--kumo-font-size-xs)/[var(--tw-leading,var(--kumo-line-height-xs))] text-kumo-subtle">
            {app.installed ? "Installed" : "Not installed"}
          </span>
        )}
        {customized && <Badge variant="outline">Custom options</Badge>}
      </div>
      {outdated && (
        <Button
          size="sm"
          icon={updating ? <Spinner size={12} /> : undefined}
          disabled={!connection || !!busy[outdated.id]}
          aria-label={`Update ${app.name} to ${latest.version}`}
          title={`Running ${outdated.version}. Replace it with ${latest.version}, keeping its options.`}
          onClick={() => void updateApp(outdated, latest)}
        >
          {updating ? "Updating…" : "Update"}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenu.Trigger>
          <Button
            variant="primary"
            size="sm"
            icon={pending ? <Spinner size={12} /> : undefined}
            disabled={!connection || !latest || pending}
            aria-label={`Run ${app.name}`}
            title={
              !connection ? "Connect to a robot to run apps" : !latest ? "No tagged versions available" : undefined
            }
          >
            {pending ? "Starting…" : "Run"}
            <CaretRightIcon />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="end" className="w-64">
          <DropdownMenu.Group>
            <DropdownMenu.Label>Run a version</DropdownMenu.Label>
            {app.versions.map((version) => (
              <DropdownMenu.Item key={version.url} onClick={() => void startApp(version)}>
                <span className="truncate">{version.version}</span>
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Group>
          <DropdownMenu.Separator />
          <DropdownMenu.Item icon={SlidersHorizontalIcon} onClick={() => setOptionsOpen(true)}>
            Launch options…
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu>
      {latest && (
        <LaunchOptionsDialog app={latest.app} name={app.name} open={optionsOpen} onOpenChange={setOptionsOpen} />
      )}
    </li>
  );
}

function CatalogList({
  apps,
  loading,
  emptyTitle,
  emptyDescription,
}: {
  apps: CatalogApp[];
  loading: boolean;
  emptyTitle: string;
  emptyDescription: string;
}) {
  if (loading)
    return (
      <div className="flex flex-col gap-3" aria-label="Loading apps">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-11 w-full rounded-lg" />
        ))}
      </div>
    );
  if (apps.length === 0)
    return (
      <Empty
        size="sm"
        icon={<PackageIcon size={28} className="text-kumo-subtle" />}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  return (
    <ul role="list" className="flex flex-col divide-y divide-kumo-hairline">
      {apps.map((app) => (
        <AppRow key={app.id} app={app} />
      ))}
    </ul>
  );
}

function CatalogCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const id = useId();
  return (
    <LayerCard render={<section aria-labelledby={id} />} className="min-w-0">
      <LayerCard.Secondary className="flex-wrap justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-kumo-default">
          {title}
        </h2>
        <p className="text-(length:--kumo-font-size-sm)/[var(--tw-leading,var(--kumo-line-height-sm))] font-normal">
          {description}
        </p>
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-3 pr-4">{children}</LayerCard.Primary>
    </LayerCard>
  );
}

export default function AppsPage() {
  const { connection } = useConnection();
  const {
    actionError,
    notice,
    images,
    imagesLoading: loadingInstalled,
    imagesError: installedError,
    refresh: refreshRobot,
  } = useProject();
  const [packages, setPackages] = useState<ContainerPackage[]>([]);
  const [loadingOnline, setLoadingOnline] = useState(true);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/containers")
      .then(async (res) => {
        const data: { packages?: ContainerPackage[]; error?: string } = await res.json().catch(() => ({}));
        if (!res.ok || !data.packages) throw new Error(data.error || res.statusText);
        return data.packages;
      })
      .then(
        (loaded) => {
          if (cancelled) return;
          setPackages(loaded);
          setOnlineError(null);
          setLoadingOnline(false);
        },
        (err: unknown) => {
          if (cancelled) return;
          const reason = err instanceof Error && err.message ? ` ${err.message}` : "";
          setOnlineError(`Online apps could not be loaded.${reason}`);
          setLoadingOnline(false);
        }
      );
    return () => {
      cancelled = true;
    };
  }, [revision]);

  const online = useMemo<CatalogApp[]>(
    () =>
      packages
        .map((pkg) => {
          const name = imageName(pkg.name);
          const newest = pkg.versions[0];
          return {
            id: pkg.image,
            name: pkg.name,
            source: pkg.repository,
            current: newest && [...newest.tags, newest.digest],
            installed: images.some((image) => image.repository === pkg.image && runnableTags(image.tags).length > 0),
            installationKnown: !!connection && !loadingInstalled && !installedError,
            versions: pkg.versions.flatMap((version) =>
              version.tags.map((tag) => ({
                url: `online:${pkg.image}:${tag}`,
                name,
                app: appSlug(name),
                version: tag,
                image: `${pkg.image}:${tag}`,
              }))
            ),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [packages, images, connection, loadingInstalled, installedError]
  );

  const installed = useMemo<CatalogApp[]>(() => {
    const grouped = new Map<string, string[]>();
    for (const image of images) {
      if (image.repository === "<none>") continue;
      grouped.set(image.repository, [...(grouped.get(image.repository) ?? []), ...image.tags]);
    }
    return [...grouped]
      .map(([repository, tags]) => {
        const name = imageName(repository);
        const match = online.find((app) => app.id === repository);
        return {
          id: repository,
          name: match?.name ?? name,
          source: match ? match.source : "Local",
          versions: runnableTags(tags).map((tag) => ({
            name,
            app: appSlug(name),
            version: tag,
            url: `local:${repository}:${tag}`,
            image: `${repository}:${tag}`,
          })),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [images, online]);
  const matches = (app: CatalogApp) =>
    query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) => `${app.name} ${app.source ?? ""}`.toLowerCase().includes(word));
  const filteredOnline = online.filter(matches);
  const filteredInstalled = installed.filter(matches);

  function refresh() {
    setLoadingOnline(true);
    void refreshRobot();
    setRevision((r) => r + 1);
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">App Store</h1>
          <p className="text-kumo-subtle">Choose an app, pick a version, and run it on your robot.</p>
        </div>
        <Button icon={ArrowClockwiseIcon} onClick={refresh} disabled={loadingOnline || loadingInstalled}>
          Refresh
        </Button>
      </div>
      <InputGroup className="max-w-sm">
        <InputGroup.Addon>
          <MagnifyingGlassIcon aria-hidden="true" />
        </InputGroup.Addon>
        <InputGroup.Input
          type="search"
          aria-label="Search apps"
          placeholder="Search apps…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </InputGroup>
      {actionError && <Banner role="alert" variant="error" icon={errorIcon} description={actionError} />}
      {notice && <Banner role="status" description={notice} />}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <CatalogCard title="Online apps" description="Container images published by KoalbyMQP on GitHub.">
          <DirectImageForm />
          {onlineError && <Banner role="alert" variant="error" icon={errorIcon} description={onlineError} />}
          <CatalogList
            apps={filteredOnline}
            loading={loadingOnline}
            emptyTitle={query ? "No matching apps" : "No online apps"}
            emptyDescription="Try another search or refresh the catalog."
          />
        </CatalogCard>
        <CatalogCard
          title="Installed apps"
          description={
            connection?.devMode
              ? "Container images installed on this computer."
              : "Container images installed on the connected robot."
          }
        >
          {installedError && <Banner role="alert" variant="error" icon={errorIcon} description={installedError} />}
          <CatalogList
            apps={filteredInstalled}
            loading={loadingInstalled}
            emptyTitle={
              !connection ? "Connect to view installed apps" : query ? "No matching apps" : "No installed apps"
            }
            emptyDescription={
              !connection
                ? "Open the robot connection in the topbar, or choose Dev Mode for local apps."
                : "Run an online app to install its image, or build an image in your container runtime."
            }
          />
        </CatalogCard>
      </div>
    </div>
  );
}
