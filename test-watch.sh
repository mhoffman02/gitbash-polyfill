#!/bin/bash

echo "=== TEST 1: Monitor date command (default 2s interval) ==="
echo "Running: python watch \"date\""
echo "Will run for ~8 seconds (3-4 iterations)..."
echo ""

# Run test 1 with timeout
timeout 8s python watch "date" 2>&1 || echo "Exit code: $?"

echo ""
echo ""
echo "=== TEST 2: Monitor directory listing with custom interval (5s) ==="
echo "Running: python watch -n 5 \"ls -la\""
echo "Will run for ~12 seconds (2-3 iterations)..."
echo ""

# Run test 2 with timeout
timeout 12s python watch -n 5 "ls -la" 2>&1 || echo "Exit code: $?"

echo ""
echo ""
echo "=== TEST 3: Monitor rg search with precise timing (1s) ==="
echo "Running: python watch -n 1 \"./rg TODO .\""
echo "Will run for ~5 seconds (3-4 iterations)..."
echo ""

# Run test 3 with timeout
timeout 5s python watch -n 1 "./rg TODO ." 2>&1 || echo "Exit code: $?"

echo ""
echo ""
echo "=== All tests completed ==="
