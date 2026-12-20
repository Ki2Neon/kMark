cd /workspace
find node_modules node_modules/.pnpm -type l 2>/dev/null | while read -r l; do
  t=$(readlink "$l")
  case "$t" in
    /mnt/host/c/Users/accou/room/project/src/kMark/*) ;;
    *) continue ;;
  esac
  rel=${t#/mnt/host/c/Users/accou/room/project/src/kMark/}
  target="/workspace/$rel"
  if [ -e "$target" ]; then
    dir=$(dirname "$l")
    rellink=$(printf '%s' "$target" | 
    ln -sfn "$rel" "$l"
  fi
done
