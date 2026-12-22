FROM node:26-alpine AS packages
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/
RUN npm ci --omit=dev --ignore-scripts

FROM node:26-alpine
# What runs needs node alone. A package manager in a live image is only of use to an intruder.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn*
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=packages /app/node_modules node_modules
COPY package.json ./
COPY apps/api/package.json apps/api/
COPY apps/api/src apps/api/src
COPY apps/web/public apps/web/public
COPY packages/domain/package.json packages/domain/
COPY packages/domain/src packages/domain/src
COPY packages/catalog packages/catalog
COPY database/migrations database/migrations
COPY scripts scripts
# /health/version says which commit is running. Last, because it changes with every one.
ARG COMMIT=
ENV COMMIT=$COMMIT
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=4s CMD wget -qO- http://127.0.0.1:3000/health/ready || exit 1
# A release brings its own schema and cars; both steps are safe to repeat.
CMD ["sh","-c","node scripts/migrate.mjs && node scripts/import-cars.mjs && exec node apps/api/src/bootstrap.mjs"]
