FROM node:26.13.1-alpine3.24 AS build
WORKDIR /app
# Lockfile first so the npm ci layer survives source-only changes.
COPY --chown=node:node app/package.json app/package-lock.json app/.npmrc ./
RUN npm ci
COPY --chown=node:node app ./
COPY --chown=node:node CHANGELOG.md /CHANGELOG.md
RUN npm run build && npm cache clean --force

FROM node:26.13.1-alpine3.24 AS development
WORKDIR /app
# Chromium for Playwright e2e tests (playwright.config.ts pins it via
# PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH and always launches with --no-sandbox).
RUN apk upgrade --no-cache && apk add --no-cache chromium
ENV PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium-browser
COPY --chown=node:node --chmod=755 .docker/app/entrypoint.sh /entrypoint.sh
COPY --chown=node:node app ./
COPY --chown=node:node CHANGELOG.md /CHANGELOG.md
EXPOSE 5173
ENTRYPOINT ["/entrypoint.sh"]
CMD ["npm", "run", "dev"]

FROM nginx:1.31.10-alpine AS production
# CI passes a fresh value per run so this layer is never served from the
# buildx cache - otherwise the image keeps whatever Alpine patches existed
# when the layer was first cached.
ARG APK_REFRESH
RUN apk upgrade --no-cache
COPY --from=build /app/dist /usr/share/nginx/html
COPY .docker/app/nginx.conf /etc/nginx/conf.d/default.conf
RUN mkdir -p /var/run/nginx && chown -R nginx:nginx /var/cache/nginx /var/run/nginx /etc/nginx/conf.d
USER nginx
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:80/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
