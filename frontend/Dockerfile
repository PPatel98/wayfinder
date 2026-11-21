FROM node:24-slim

WORKDIR /app

# Libraries first (cached until the package files change)
COPY package.json package-lock.json ./
RUN npm ci

# Then the code, then build the production version
COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "run", "start", "--", "-H", "0.0.0.0"]