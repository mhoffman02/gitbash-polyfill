#!/usr/bin/env python3
"""
watch - Execute command repeatedly at intervals

Usage:
    watch [OPTIONS] COMMAND [ARGS...]
    watch "ls -la"
    watch -n 5 "date"
    watch -n 1 "tail -10 app.log"

Options:
    -n NUM, --interval NUM  Interval in seconds (default: 2.0)
    -t, --no-title          Hide header with timestamp
    -p, --precise           Use precise timing (sub-second intervals)

Exit codes:
    0 - Normal exit (Ctrl+C)
    1 - Command execution error
    2 - Usage error
"""

import sys
import os
import time
import subprocess
import argparse
from datetime import datetime

# Set UTF-8 encoding for stdout on Windows
if sys.platform == 'win32':
    os.system('')  # Initialize ANSI support on Windows
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except AttributeError:
        # Python < 3.7
        import codecs
        sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')


def parse_args():
    """Parse command line arguments."""
    parser = argparse.ArgumentParser(
        description='Execute command repeatedly at intervals',
        add_help=True
    )
    parser.add_argument(
        '-n', '--interval',
        type=float,
        default=2.0,
        metavar='NUM',
        help='Interval in seconds (default: 2.0)'
    )
    parser.add_argument(
        '-t', '--no-title',
        action='store_true',
        help='Hide header with timestamp'
    )
    parser.add_argument(
        '-p', '--precise',
        action='store_true',
        help='Use precise timing (sub-second intervals)'
    )
    parser.add_argument(
        'command',
        nargs='+',
        help='Command and arguments to execute'
    )
    
    return parser.parse_args()


def clear_screen():
    """Clear terminal screen (cross-platform)."""
    if sys.platform == 'win32':
        os.system('cls')
    else:
        os.system('clear')


def format_header(command_str, interval, iteration):
    """
    Format header with timestamp and command info.
    
    Args:
        command_str: Command being executed
        interval: Interval in seconds
        iteration: Current iteration number
    
    Returns:
        Formatted header string
    """
    now = datetime.now()
    timestamp = now.strftime('%a %b %d %H:%M:%S %Y')
    
    # Format interval with appropriate precision
    if interval < 1.0:
        interval_str = f"{interval:.2f}s"
    elif interval == int(interval):
        interval_str = f"{int(interval)}.0s"
    else:
        interval_str = f"{interval:.1f}s"
    
    # Create header line with command and timestamp
    header = f"Every {interval_str}: {command_str}"
    
    # Pad to align timestamp on right (assume 80 char width minimum)
    padding = max(80 - len(header) - len(timestamp), 2)
    header += ' ' * padding + timestamp
    
    return header


def run_command(command_list):
    """
    Execute command and capture output.
    
    Args:
        command_list: List of command and arguments
    
    Returns:
        Tuple of (stdout, stderr, return_code)
    """
    try:
        # On Windows, use Git Bash for Unix command compatibility
        # On Linux, use shell=False for security and proper argument handling
        if sys.platform == 'win32':
            # Use Git Bash to execute Unix-style commands on Windows
            # Build command string with proper quoting for bash -c
            command_str = ' '.join(command_list)
            
            # Get Git Bash path from environment or use default
            git_bash = os.environ.get('GIT_BASH_PATH', r'C:\Program Files\Git\bin\bash.exe')
            
            # Execute through Git Bash using -c flag
            result = subprocess.run(
                [git_bash, '-c', command_str],
                shell=False,
                capture_output=True,
                text=True,
                timeout=None
            )
        else:
            # Use list form on Linux
            result = subprocess.run(
                command_list,
                shell=False,
                capture_output=True,
                text=True,
                timeout=None
            )
        
        return result.stdout, result.stderr, result.returncode
    
    except subprocess.TimeoutExpired:
        return '', 'Error: Command timed out', 1
    except FileNotFoundError:
        return '', f"Error: Command not found: {command_list[0]}", 1
    except Exception as e:
        return '', f"Error: {e}", 1


def main():
    """Main entry point."""
    try:
        args = parse_args()
        
        # Validate interval
        if args.interval <= 0:
            print("Error: Interval must be greater than 0", file=sys.stderr)
            return 2
        
        # Build command string for display
        command_str = ' '.join(args.command)
        
        iteration = 0
        last_output = None
        
        while True:
            iteration += 1
            start_time = time.time()
            
            # Clear screen
            clear_screen()
            
            # Display header (unless --no-title)
            if not args.no_title:
                header = format_header(command_str, args.interval, iteration)
                print(header)
                print()  # Blank line after header
            
            # Execute command
            stdout, stderr, returncode = run_command(args.command)
            
            # Display output
            if stdout:
                print(stdout, end='')
            if stderr:
                print(stderr, end='', file=sys.stderr)
            
            # Store output for potential diff highlighting (future feature)
            last_output = (stdout, stderr)
            
            # Calculate sleep time for precise timing
            if args.precise:
                elapsed = time.time() - start_time
                sleep_time = max(0, args.interval - elapsed)
            else:
                sleep_time = args.interval
            
            # Sleep until next iteration
            time.sleep(sleep_time)
    
    except KeyboardInterrupt:
        # Clean exit on Ctrl+C
        print("\n", file=sys.stderr)
        return 0
    
    except Exception as e:
        print(f"\nError: {e}", file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
