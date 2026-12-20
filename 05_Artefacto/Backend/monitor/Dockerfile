FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY monitor.js ./
EXPOSE 9000
CMD ["node", "monitor.js"]
