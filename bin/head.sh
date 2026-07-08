#!/bin/env bash
# head-polyfill.sh - Display first lines of a file

lines=10
files=()

while [[ $# -gt 0 ]]; do
    case $1 in
        -n)
            lines="$2"
            shift 2
            ;;
        -n*)
            lines="${1#-n}"
            shift
            ;;
        -[0-9]*)
            lines="${1#-}"
            shift
            ;;
        *)
            files+=("$1")
            shift
            ;;
    esac
done

if [[ ${#files[@]} -eq 0 ]]; then
    sed -n "1,${lines}p"
else
    for file in "${files[@]}"; do
        [[ ${#files[@]} -gt 1 ]] && echo "==> $file <=="
        sed -n "1,${lines}p" "$file"
    done
fi
