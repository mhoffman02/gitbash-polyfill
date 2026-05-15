#!/bin/bash
# Test with pipe
echo '{"name":"John","age":30}' | jq '.name'
# Output: "John"

# Test with file
echo '{"users":[{"id":1},{"id":2}]}' > test.json
jq '.users[0]' test.json
# Output: {"id":1}

# Test with arguments
jq -r '.name' <<< '{"name":"Jane"}'
# Output: Jane
