FROM rust:1-slim AS build
WORKDIR /app
COPY . .
# Mode offline sqlx: query! diperiksa dari .sqlx/ (buat dengan `cargo sqlx prepare`), bukan database.
ENV SQLX_OFFLINE=true
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/app/target \
    cargo build --release && cp target/release/sealed-api /sealed-api

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /sealed-api /usr/local/bin/sealed-api
EXPOSE 8080
CMD ["sealed-api"]
