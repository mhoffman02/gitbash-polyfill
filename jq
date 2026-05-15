#!/usr/bin/env python3
import sys
import json
import re
import operator

def get_value(data, path):
    """Navigate JSON using jq-like path syntax"""
    if path == '.':
        return data
    
    # Remove leading dot
    path = path.lstrip('.')
    
    # Handle empty path
    if not path:
        return data
    
    # Handle array iteration .[]
    if path == '[]':
        if isinstance(data, list):
            return data
        elif isinstance(data, dict):
            return list(data.values())
        else:
            return [data]
    
    parts = []
    current = ''
    in_bracket = False
    
    # Parse path into parts (handle array notation and slicing)
    i = 0
    while i < len(path):
        if path[i] == '.':
            if current and not in_bracket:
                parts.append(current)
                current = ''
        elif path[i] == '[':
            if current:
                parts.append(current)
                current = ''
            in_bracket = True
            current = '['
        elif path[i] == ']':
            current += ']'
            parts.append(current)
            current = ''
            in_bracket = False
        else:
            current += path[i]
        i += 1
    
    if current:
        parts.append(current)
    
    # Navigate through the data
    result = data
    for part in parts:
        if part == '[]':
            # Array iteration - return all elements
            if isinstance(result, list):
                return result
            elif isinstance(result, dict):
                return list(result.values())
        elif part.startswith('[') and part.endswith(']'):
            inner = part[1:-1]
            
            # Handle array slicing [start:end]
            if ':' in inner:
                parts_slice = inner.split(':')
                start = int(parts_slice[0]) if parts_slice[0] else None
                end = int(parts_slice[1]) if parts_slice[1] else None
                result = result[start:end]
            # Handle empty brackets []
            elif inner == '':
                if isinstance(result, list):
                    return result
                elif isinstance(result, dict):
                    return list(result.values())
            else:
                # Array index
                index = int(inner)
                result = result[index]
        else:
            # Object key
            result = result[part]
    
    return result

def evaluate_arithmetic(value, expr):
    """Evaluate arithmetic expressions like . * 2, . + 1"""
    expr = expr.strip()
    
    # Match patterns like ". * 2", ". + 1", ". - 3", ". / 2"
    match = re.match(r'\.\s*([+\-*/])\s*(\d+(?:\.\d+)?)', expr)
    if match:
        op_str = match.group(1)
        operand = float(match.group(2)) if '.' in match.group(2) else int(match.group(2))
        
        ops = {
            '+': operator.add,
            '-': operator.sub,
            '*': operator.mul,
            '/': operator.truediv
        }
        
        if op_str in ops:
            result = ops[op_str](value, operand)
            # Return int if result is whole number
            if isinstance(result, float) and result.is_integer():
                return int(result)
            return result
    
    return value

def apply_filter(data, filter_expr):
    """Apply jq filter expressions like select() and map()"""
    filter_expr = filter_expr.strip()
    
    # Handle map() filter
    map_match = re.match(r'map\((.+)\)', filter_expr)
    if map_match:
        inner_expr = map_match.group(1)
        if isinstance(data, list):
            result = []
            for item in data:
                # Check if it's an arithmetic expression
                if re.match(r'\.\s*[+\-*/]\s*\d+', inner_expr):
                    result.append(evaluate_arithmetic(item, inner_expr))
                else:
                    result.append(apply_expression(item, inner_expr))
            return result
        return data
    
    # Handle select() filter
    select_match = re.match(r'select\((.+)\)', filter_expr)
    if select_match:
        condition = select_match.group(1)
        if isinstance(data, list):
            return [item for item in data if evaluate_condition(item, condition)]
        elif evaluate_condition(data, condition):
            return data
        else:
            return None
    
    # Handle length
    if filter_expr == 'length':
        if isinstance(data, (list, dict, str)):
            return len(data)
        return None
    
    # Handle keys
    if filter_expr == 'keys':
        if isinstance(data, dict):
            return sorted(data.keys())
        elif isinstance(data, list):
            return list(range(len(data)))
        return None
    
    # Handle values
    if filter_expr == 'values':
        if isinstance(data, dict):
            return list(data.values())
        return data
    
    # Handle type
    if filter_expr == 'type':
        if isinstance(data, dict):
            return "object"
        elif isinstance(data, list):
            return "array"
        elif isinstance(data, str):
            return "string"
        elif isinstance(data, bool):
            return "boolean"
        elif isinstance(data, int):
            return "number"
        elif isinstance(data, float):
            return "number"
        elif data is None:
            return "null"
    
    return data

def evaluate_condition(item, condition):
    """Evaluate a condition for select() filter"""
    # Simple condition evaluation
    # Supports: .field == value, .field != value, .field > value, etc.
    
    # Handle .field == "value"
    match = re.match(r'\.(\w+)\s*(==|!=|>|<|>=|<=)\s*(.+)', condition)
    if match:
        field = match.group(1)
        operator = match.group(2)
        value_str = match.group(3).strip()
        
        # Parse value (remove quotes if string)
        if value_str.startswith('"') and value_str.endswith('"'):
            value = value_str[1:-1]
        elif value_str == 'true':
            value = True
        elif value_str == 'false':
            value = False
        elif value_str == 'null':
            value = None
        else:
            try:
                value = int(value_str)
            except ValueError:
                try:
                    value = float(value_str)
                except ValueError:
                    value = value_str
        
        # Get field value from item
        if isinstance(item, dict) and field in item:
            item_value = item[field]
            
            # Evaluate condition
            if operator == '==':
                return item_value == value
            elif operator == '!=':
                return item_value != value
            elif operator == '>':
                return item_value > value
            elif operator == '<':
                return item_value < value
            elif operator == '>=':
                return item_value >= value
            elif operator == '<=':
                return item_value <= value
    
    return False

def apply_expression(data, expr):
    """Apply a jq expression to data"""
    expr = expr.strip()
    
    # Handle simple field access
    if expr.startswith('.') and not re.match(r'\.\s*[+\-*/]', expr):
        return get_value(data, expr)
    
    # Handle arithmetic
    if re.match(r'\.\s*[+\-*/]\s*\d+', expr):
        return evaluate_arithmetic(data, expr)
    
    # Handle filter functions
    return apply_filter(data, expr)

def process_pipe(data, pipe_expr):
    """Process piped expressions like .field | .subfield"""
    # Split by pipe, but not pipes inside parentheses
    parts = []
    current = ''
    depth = 0
    
    for char in pipe_expr:
        if char == '(':
            depth += 1
            current += char
        elif char == ')':
            depth -= 1
            current += char
        elif char == '|' and depth == 0:
            parts.append(current.strip())
            current = ''
        else:
            current += char
    
    if current:
        parts.append(current.strip())
    
    # Process each part of the pipe
    result = data
    should_iterate = False
    
    for part in parts:
        # Check if this creates an iteration
        if part == '.[]':
            if isinstance(result, list):
                should_iterate = True
                continue
            elif isinstance(result, dict):
                result = list(result.values())
                should_iterate = True
                continue
        
        # Handle filters
        if part.startswith('select('):
            if should_iterate and isinstance(result, list):
                # Apply select to each item, return list of matches
                filtered = []
                for item in result:
                    filtered_item = apply_filter(item, part)
                    if filtered_item is not None:
                        filtered.append(filtered_item)
                return ('iterate', filtered)
            else:
                result = apply_filter(result, part)
        elif part.startswith('map(') or part in ['length', 'keys', 'values', 'type']:
            result = apply_filter(result, part)
        else:
            # Apply expression
            if should_iterate and isinstance(result, list):
                # Apply to each element and return as iteration
                result = [apply_expression(item, part) for item in result]
                return ('iterate', result)
            else:
                result = apply_expression(result, part)
    
    if should_iterate and isinstance(result, list):
        return ('iterate', result)
    
    return result

def main():
    # Parse arguments
    args = sys.argv[1:]
    raw_output = False
    compact_output = False
    filter_path = '.'
    input_file = None
    
    # Parse flags and arguments
    i = 0
    while i < len(args):
        arg = args[i]
        if arg == '-r':
            raw_output = True
        elif arg == '-c':
            compact_output = True
        elif arg.startswith('.') or '|' in arg or arg in ['length', 'keys', 'values', 'type'] or 'map(' in arg or 'select(' in arg:
            filter_path = arg
        elif not arg.startswith('-'):
            # Assume it's a file
            input_file = arg
        i += 1
    
    # Read input from stdin or file
    if input_file:
        with open(input_file, 'r') as f:
            input_data = f.read()
    else:
        input_data = sys.stdin.read()
    
    try:
        data = json.loads(input_data)
        
        # Process piped expressions
        if '|' in filter_path:
            result = process_pipe(data, filter_path)
        else:
            # Handle simple filters
            if filter_path.startswith('map(') or filter_path.startswith('select('):
                result = apply_filter(data, filter_path)
            elif filter_path in ['length', 'keys', 'values', 'type']:
                result = apply_filter(data, filter_path)
            else:
                result = get_value(data, filter_path)
        
        # Handle iteration output (tuple marker)
        if isinstance(result, tuple) and result[0] == 'iterate':
            items = result[1]
            for item in items:
                output_item(item, raw_output, compact_output)
        # Handle array iteration output - print each element separately
        elif isinstance(result, list) and filter_path.endswith('[]'):
            for item in result:
                output_item(item, raw_output, compact_output)
        else:
            # Output single result
            if result is None:
                pass  # select() returned nothing
            else:
                output_item(result, raw_output, compact_output)
    
    except KeyError as e:
        print(f"jq error: key {e} not found", file=sys.stderr)
        sys.exit(1)
    except IndexError as e:
        print(f"jq error: array index out of range", file=sys.stderr)
        sys.exit(1)
    except json.JSONDecodeError as e:
        print(f"jq error: invalid JSON - {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"jq error: {e}", file=sys.stderr)
        sys.exit(1)

def output_item(item, raw_output, compact_output):
    """Output a single item with proper formatting"""
    if raw_output and isinstance(item, str):
        print(item)
    else:
        if isinstance(item, (dict, list)):
            if compact_output:
                print(json.dumps(item, ensure_ascii=False))
            else:
                print(json.dumps(item, indent=2, ensure_ascii=False))
        else:
            print(json.dumps(item, ensure_ascii=False))

if __name__ == '__main__':
    main()
