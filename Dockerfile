# Constrói o site e serve com nginx sem root, com /api repassado ao backend.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_ERROR_REPORT_URL=""
RUN VITE_ERROR_REPORT_URL="$VITE_ERROR_REPORT_URL" npm run build

FROM nginxinc/nginx-unprivileged:1.30-alpine
# O mesmo build-arg libera o coletor de erros na CSP.
ARG VITE_ERROR_REPORT_URL=""
ENV ERROR_REPORT_URL=$VITE_ERROR_REPORT_URL \
    API_UPSTREAM=http://api:8080 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
