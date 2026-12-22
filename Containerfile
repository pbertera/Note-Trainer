# nginx senza privilegi: gira come utente non root e ascolta sulla porta 8080.
FROM docker.io/nginxinc/nginx-unprivileged:stable-alpine

COPY index.html /usr/share/nginx/html/
COPY css /usr/share/nginx/html/css
COPY js /usr/share/nginx/html/js
COPY vendor /usr/share/nginx/html/vendor

EXPOSE 8080
