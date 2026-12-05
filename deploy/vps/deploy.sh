#!/bin/sh
# Ships the committed tree to the host and rebuilds the Rell containers. Run from the repo root.
#   deploy/vps/deploy.sh kordaen
set -eu
HOST="${1:?ssh host}"
REMOTE_DIR="rell"
git archive --format=tar HEAD | ssh "$HOST" "rm -rf ~/$REMOTE_DIR/src && mkdir -p ~/$REMOTE_DIR/src && tar -x -C ~/$REMOTE_DIR/src"
scp deploy/vps/compose.yml "$HOST:$REMOTE_DIR/compose.yml"
ssh "$HOST" "cd ~/$REMOTE_DIR && docker compose build api && docker compose up -d && docker compose ps"
