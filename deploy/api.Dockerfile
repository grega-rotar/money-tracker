FROM node:22-alpine
# Claude Code CLI for the AI features (Smart import, Insights). Pinned; bump deliberately.
# claude-pool itself is not part of this repo: compose.ai.yml mounts it from the host.
# python3: claude-pool (stdlib only). ripgrep: the CLI's bundled rg is glibc, this image is musl.
# poppler-utils: pdftotext reads a PDF's text layer; pdftoppm lets the CLI's Read tool open scanned PDFs.
ARG CLAUDE_CODE_VERSION=2.1.334
RUN apk add --no-cache python3 ripgrep poppler-utils \
 && npm install -g @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION} \
 && mkdir -p /var/lib/claude-pool /tmp/money-ai \
 && chown node:node /var/lib/claude-pool /tmp/money-ai
ENV USE_BUILTIN_RIPGREP=0
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --workspace @money/api --workspace @money/core --include-workspace-root=false --ignore-scripts
COPY packages/core packages/core
COPY apps/api apps/api
WORKDIR /app/apps/api
ENV NODE_ENV=production
EXPOSE 3000
# The API needs no root. claude-pool token files on the host must be readable by uid 1000.
USER node
# Migrations run on start (src/server.ts).
CMD ["npx", "tsx", "src/server.ts"]
