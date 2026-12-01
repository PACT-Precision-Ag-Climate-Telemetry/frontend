# ---- build: compile the Vite app to static files ----
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Vite inlines VITE_* at build time, so they are build args, not runtime env.
ARG VITE_API_BASE_URL=http://localhost:4000/v1
ARG VITE_AUTH_BASE_URL=http://localhost:4000
ARG VITE_SATELLITE_TILE_URL=
ARG VITE_SATELLITE_LABELS_TILE_URL=
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_AUTH_BASE_URL=$VITE_AUTH_BASE_URL \
    VITE_SATELLITE_TILE_URL=$VITE_SATELLITE_TILE_URL \
    VITE_SATELLITE_LABELS_TILE_URL=$VITE_SATELLITE_LABELS_TILE_URL \
    VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID

RUN npm run build

# ---- runtime: serve dist/ with nginx ----
FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
