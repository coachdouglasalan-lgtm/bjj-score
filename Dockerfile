FROM node:18-alpine
WORKDIR /app

# install deps
COPY package.json package-lock.json* ./
RUN npm ci --only=production || npm install --only=production

# copy source
COPY . .

EXPOSE 3000
ENV NODE_ENV=production
CMD ["node", "server.js"]
