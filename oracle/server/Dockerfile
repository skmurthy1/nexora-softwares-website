FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --omit=dev
COPY lead-api.mjs ./
ENV NODE_ENV=production
CMD ["node", "lead-api.mjs"]
