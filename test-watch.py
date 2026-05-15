#!/usr/bin/env python3
"""
Test script for watch utility - captures output from multiple iterations
"""
import subprocess
import time
import sys
import signal

def run_test(test_name, command, duration, expected_iterations):
    """Run a single test case"""
    print(f"\n{'='*70}")
    print(f"TEST: {test_name}")
    print(f"Command: {command}")
    print(f"Duration: {duration}s (expecting ~{expected_iterations} iterations)")
    print('='*70)
    
    # Start the watch process
    proc = subprocess.Popen(
        command,
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1
    )
    
    # Let it run for specified duration
    time.sleep(duration)
    
    # Send Ctrl+C (SIGINT) with fallback for systems without CTRL_C_EVENT
    try:
        sig = signal.CTRL_C_EVENT if sys.platform == 'win32' else signal.SIGINT
        proc.send_signal(sig)
    except AttributeError:
        # Fallback for systems without CTRL_C_EVENT
        proc.terminate()
    
    # Wait for process to exit
    try:
        stdout, stderr = proc.communicate(timeout=2)
    except subprocess.TimeoutExpired:
        proc.kill()
        stdout, stderr = proc.communicate()
    
    exit_code = proc.returncode
    
    # Report results
    print(f"\n✓ Process exited with code: {exit_code}")
    
    if stdout:
        print(f"\n--- STDOUT (last screen) ---")
        # Show last 30 lines to see final iteration
        lines = stdout.strip().split('\n')
        for line in lines[-30:]:
            print(line)
    
    if stderr:
        print(f"\n--- STDERR ---")
        print(stderr)
    
    # Verify exit code
    if exit_code == 0:
        print(f"\n✅ PASS: Clean exit (code 0)")
        return True
    else:
        print(f"\n❌ FAIL: Exit code {exit_code} (expected 0)")
        return False

def main():
    """Run all test cases"""
    print("="*70)
    print("WATCH UTILITY TEST SUITE")
    print("="*70)
    
    results = []
    
    # Test 1: Default interval (2s)
    results.append(run_test(
        "Test 1: Monitor date command (default 2s interval)",
        'python watch "date"',
        8,  # 8 seconds = ~4 iterations
        4
    ))
    
    time.sleep(1)  # Brief pause between tests
    
    # Test 2: Custom interval (5s)
    results.append(run_test(
        "Test 2: Monitor directory listing (5s interval)",
        'python watch -n 5 "ls -la"',
        12,  # 12 seconds = ~2-3 iterations
        3
    ))
    
    time.sleep(1)
    
    # Test 3: Fast interval with precise timing (1s)
    # Use rg without ./ prefix for Windows compatibility
    results.append(run_test(
        "Test 3: Monitor rg search (1s interval, precise timing)",
        'python watch -n 1 "rg TODO"',
        5,  # 5 seconds = ~5 iterations
        5
    ))
    
    # Summary
    print(f"\n{'='*70}")
    print("TEST SUMMARY")
    print('='*70)
    passed = sum(results)
    total = len(results)
    print(f"Passed: {passed}/{total}")
    
    if passed == total:
        print("\n✅ ALL TESTS PASSED")
        return 0
    else:
        print(f"\n❌ {total - passed} TEST(S) FAILED")
        return 1

if __name__ == '__main__':
    sys.exit(main())
