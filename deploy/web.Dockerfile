FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --workspace @money/mobile --workspace @money/core --include-workspace-root=false --ignore-scripts
COPY packages/core packages/core
COPY apps/mobile apps/mobile
WORKDIR /app/apps/mobile
RUN npx expo export --platform web --output-dir dist

FROM caddy:2-alpine
COPY --from=build /app/apps/mobile/dist /srv
