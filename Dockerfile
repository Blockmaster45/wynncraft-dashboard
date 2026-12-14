FROM oven/bun:1

WORKDIR /app

COPY . .

ENV HOST=0.0.0.0
ENV PORT=8080

EXPOSE 8080

CMD ["bun", "server.js"]
