FROM node:26-alpine
RUN apk add --no-cache \
    git \
    ffmpeg \
    libwebp-tools \
    python3 \
    make \
    g++
WORKDIR /app
COPY package.json yarn.lock ./
RUN npm install -g --force yarn pm2 && yarn install
COPY . .
RUN mkdir -p temp
ENV TZ=Africa/Casablanca
# run node directly: the pm2 daemon costs 50-70 MB on a 512 MB host
CMD ["node", "--max-old-space-size=384", "index.js"]
