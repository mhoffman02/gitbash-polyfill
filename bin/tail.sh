#!/bin/env bash
# tail-polyfill.sh - Display last lines of a file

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
    # Use circular buffer to avoid loading entire file into memory
    awk -v n="$lines" 'NR>n{delete a[NR-n-1]} {a[NR]=$0} END {for(i=NR-n+1;i<=NR;i++) if(i>0) print a[i]}'
else
    for file in "${files[@]}"; do
        [[ ${#files[@]} -gt 1 ]] && echo "==> $file <=="
        # Use circular buffer to avoid loading entire file into memory
        awk -v n="$lines" 'NR>n{delete a[NR-n-1]} {a[NR]=$0} END {for(i=NR-n+1;i<=NR;i++) if(i>0) print a[i]}' "$file"
    done
fi
