# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:24-alpine
ARG NGINX_IMAGE=nginx:alpine

# ---- Étape 1 : validation et build (exécutée sur l'architecture du runner) ----
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY scripts ./scripts
COPY tests ./tests
COPY src ./src

ARG APP_VERSION=dev
ARG GIT_SHA=local
ARG BUILD_DATE=unknown
RUN npm run lint && npm test && npm run build

# ---- Étape 2 : image finale ----
FROM ${NGINX_IMAGE} AS runtime

# Applique les correctifs publiés depuis la construction de l'image de base.
RUN apk upgrade --no-cache && rm -f /etc/nginx/conf.d/default.conf && rm -rf /usr/share/nginx/html/*

COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/

# Valide la configuration, puis supprime les fichiers temporaires créés par root.
RUN nginx -t && rm -rf /tmp/*

# Non root (101 = utilisateur nginx). Le port 80 reste utilisable avec Docker (ip_unprivileged_port_start=0).
USER 101:101

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1/health.json"]
