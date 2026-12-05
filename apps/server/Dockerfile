# Build context is the repository root.
FROM node:22-slim
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=1
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter "@rell/server..." --filter "@rell/db"
ENV NODE_ENV=production PORT=8787
EXPOSE 8787
CMD ["sh", "-c", "pnpm --filter @rell/db migrate && pnpm --filter @rell/server start"]
