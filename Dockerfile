FROM node:20-alpine

RUN apk add --no-cache git python3 make g++

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

# Sesuaikan nama folder sesi WA milikmu
RUN mkdir -p /app/auth_info

# Ganti index.js jika file utama botmu punya nama lain (misal bot.js atau app.js)
CMD ["node", "index.js"]