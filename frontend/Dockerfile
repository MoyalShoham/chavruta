# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# Your own host name, and the address of the proxy in front, if any. nginx's $variables are left alone.
ENV CHAVRUTA_HOST="" CHAVRUTA_PROXY=127.0.0.1 NGINX_ENVSUBST_FILTER=^CHAVRUTA_
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
