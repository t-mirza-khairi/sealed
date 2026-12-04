#!/bin/sh
# Bootstrap Garage satu node lewat admin API v1. Aman dijalankan berulang:
# setiap langkah memeriksa keadaan dulu, jadi run kedua tidak mengubah apa pun.
set -eu

ADMIN="${GARAGE_ADMIN_URL:-http://garage:3903}"
api() { curl -fsS -H "Authorization: Bearer $GARAGE_ADMIN_TOKEN" -H "Content-Type: application/json" "$@"; }

echo "menunggu Garage..."
i=0
until api "$ADMIN/v1/status" >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -gt 60 ] && { echo "Garage tidak menjawab"; exit 1; }
  sleep 1
done

node=$(api "$ADMIN/v1/status" | jq -r .node)
layout=$(api "$ADMIN/v1/layout")
if [ "$(echo "$layout" | jq '.roles | length')" = "0" ]; then
  version=$(echo "$layout" | jq '.version')
  api -X POST "$ADMIN/v1/layout" -d "[{\"id\":\"$node\",\"zone\":\"dc1\",\"capacity\":10000000000,\"tags\":[]}]" >/dev/null
  api -X POST "$ADMIN/v1/layout/apply" -d "{\"version\":$((version + 1))}" >/dev/null
  echo "layout diterapkan"
fi

if ! api "$ADMIN/v1/key?id=$S3_ACCESS_KEY_ID" >/dev/null 2>&1; then
  api -X POST "$ADMIN/v1/key/import" \
    -d "{\"accessKeyId\":\"$S3_ACCESS_KEY_ID\",\"secretAccessKey\":\"$S3_SECRET_ACCESS_KEY\",\"name\":\"sealed-api\"}" >/dev/null
  echo "kunci diimpor"
fi

if ! bucket=$(api "$ADMIN/v1/bucket?globalAlias=$S3_BUCKET" 2>/dev/null); then
  bucket=$(api -X POST "$ADMIN/v1/bucket" -d "{\"globalAlias\":\"$S3_BUCKET\"}")
  echo "bucket dibuat"
fi
bucket_id=$(echo "$bucket" | jq -r .id)

# Bucket privat: tanpa website/akses publik, hanya kunci API yang diberi izin.
api -X POST "$ADMIN/v1/bucket/allow" \
  -d "{\"bucketId\":\"$bucket_id\",\"accessKeyId\":\"$S3_ACCESS_KEY_ID\",\"permissions\":{\"read\":true,\"write\":true,\"owner\":true}}" >/dev/null
echo "Garage siap: bucket $S3_BUCKET"
