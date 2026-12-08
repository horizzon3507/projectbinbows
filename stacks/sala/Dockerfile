FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
RUN rm -rf public/novnc && cp -r node_modules/@novnc/novnc public/novnc
EXPOSE 3000
CMD ["node", "server.js"]
