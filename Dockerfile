# ---- Build stage: compile the Angular app ----
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Runtime stage: serve static files with nginx ----
FROM nginx:stable-alpine

COPY config/tls/rapidssl-tls-rsa-ca-g1.pem /etc/nginx/rapidssl-tls-rsa-ca-g1.pem
RUN apk add --no-cache ca-certificates \
    && cat /etc/ssl/certs/ca-certificates.crt /etc/nginx/rapidssl-tls-rsa-ca-g1.pem > /etc/nginx/emy-ca-bundle.pem

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/aeroclub-larissa/browser /srv/aeroclub-larissa/

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
