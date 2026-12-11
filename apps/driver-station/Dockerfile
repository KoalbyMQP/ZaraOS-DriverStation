# Build from the repository root, so the pnpm workspace (lockfile, packages/ui) is in the context:
#   docker build -f apps/driver-station/Dockerfile .
FROM node:24-alpine AS builder
WORKDIR /repo
# Corepack installs the pnpm version named in package.json.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
ARG NEXT_PUBLIC_AZURE_CLIENT_ID
ARG NEXT_PUBLIC_AZURE_TENANT_ID
ARG NEXT_PUBLIC_REDIRECT_URI=http://localhost:3000
ENV NEXT_PUBLIC_AZURE_CLIENT_ID=$NEXT_PUBLIC_AZURE_CLIENT_ID
ENV NEXT_PUBLIC_AZURE_TENANT_ID=$NEXT_PUBLIC_AZURE_TENANT_ID
ENV NEXT_PUBLIC_REDIRECT_URI=$NEXT_PUBLIC_REDIRECT_URI
RUN pnpm --filter @repo/driver-station build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
# The standalone output mirrors the workspace layout, so the server sits under apps/driver-station.
COPY --from=builder /repo/apps/driver-station/.next/standalone ./
COPY --from=builder /repo/apps/driver-station/.next/static ./apps/driver-station/.next/static
COPY --from=builder /repo/apps/driver-station/public ./apps/driver-station/public
EXPOSE 3000
CMD ["node", "apps/driver-station/server.js"]
