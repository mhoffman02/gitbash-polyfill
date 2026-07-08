#!/bin/env bash

# USAi API Chat Script
# Submits questions to USAi AI Rest endpoint

# Resolve symlinks to find actual script location
SCRIPT_PATH="$(readlink -f "${BASH_SOURCE[0]}" 2>/dev/null || readlink "${BASH_SOURCE[0]}" 2>/dev/null || echo "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
ENV_FILE="$SCRIPT_DIR/.env"
API_BASE="https://api.prod.gsai.mcaas.fcs.gsa.gov/api/v1"

# Load API key from .env file
if [ -f "$ENV_FILE" ]; then
    source "$ENV_FILE"
else
    echo "Error: .env file not found in $SCRIPT_DIR"
    exit 1
fi

if [ -z "$API_KEY" ]; then
    echo "Error: API_KEY not found in .env file"
    exit 1
fi

# Default values
MODEL="claude_4_5_sonnet"
SYSTEM_PROMPT="You are a helpful assistant."
USER_PROMPT=""
PROMPT_FILE=""
TEMPERATURE=""
MAX_TOKENS=""
TOP_P=""
OUTPUT_FILE=""
SHOW_JSON=false
VALID_MODELS=("claude_4_5_sonnet" "gemini-2.5-flash" "gemini-2.5-pro")

# Help function
show_help() {
    cat << EOF
Usage: $(basename "$0") [OPTIONS]

Options:
  -l, --list-models          List all available models
  -m, --model MODEL          Specify which model to use (default: claude_4_5_sonnet)
  -s, --system PROMPT        Set system prompt (default: "You are a helpful assistant.")
  -f, --file FILE            Read user prompt from file (concatenated before inline prompt)
  -p, --prompt PROMPT        Provide user prompt inline (appended after file prompt)
  -t, --temperature TEMP     Set temperature (0.0-2.0)
  -M, --max-tokens NUM       Set maximum tokens for response
  -T, --top-p VALUE          Set top-p sampling (0.0-1.0)
  -o, --output FILE          Save response to file
  -j, --json                 Show full JSON response
  -h, --help                 Show this help message

Valid Models:
  claude_4_5_sonnet          (Claude 4.5 Sonnet - Anthropic)
  gemini-2.5-flash           (Gemini 2.5 Flash - Google)
  gemini-2.5-pro             (Gemini 2.5 Pro - Google)

Examples:
  # List available models
  $(basename "$0") --list-models

  # Simple inline prompt
  $(basename "$0") -p "What is the capital of France?"

  # Use specific model with custom system prompt
  $(basename "$0") -m gemini-2.5-flash -s "You are a code expert." -p "Write a hello world in Python"

  # Read prompt from file
  $(basename "$0") -f my_prompt.txt

  # Combine file and inline prompts
  $(basename "$0") -f context.txt -p "Based on the above, what should I do?"

  # Advanced options with temperature and max tokens
  $(basename "$0") -m gemini-2.5-pro -t 0.7 -M 1000 -p "Explain quantum computing"

  # Save response to file and show full JSON
  $(basename "$0") -j -o response.txt -p "Summarize AI trends"

EOF
}

# List models function with validation check
list_models() {
    echo "Fetching available models from USAi API..."
    RESPONSE=$(curl -s -X GET "$API_BASE/models" \
        -H "Authorization: Bearer $API_KEY" \
        -H "Accept: application/json")
    
    echo "$RESPONSE" | jq '.'
    
    echo ""
    echo "Valid models configured for this script:"
    printf '%s\n' "${VALID_MODELS[@]}"
    exit 0
}

# Validate model
validate_model() {
    local model=$1
    for valid_model in "${VALID_MODELS[@]}"; do
        if [ "$model" == "$valid_model" ]; then
            return 0
        fi
    done
    return 1
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -l|--list-models)
            list_models
            ;;
        -m|--model)
            MODEL="$2"
            shift 2
            ;;
        -s|--system)
            SYSTEM_PROMPT="$2"
            shift 2
            ;;
        -f|--file)
            PROMPT_FILE="$2"
            shift 2
            ;;
        -p|--prompt)
            USER_PROMPT="$2"
            shift 2
            ;;
        -t|--temperature)
            TEMPERATURE="$2"
            shift 2
            ;;
        -M|--max-tokens)
            MAX_TOKENS="$2"
            shift 2
            ;;
        -T|--top-p)
            TOP_P="$2"
            shift 2
            ;;
        -o|--output)
            OUTPUT_FILE="$2"
            shift 2
            ;;
        -j|--json)
            SHOW_JSON=true
            shift
            ;;
        -h|--help)
            show_help
            exit 0
            ;;
        *)
            echo "Error: Unknown option $1"
            show_help
            exit 1
            ;;
    esac
done

# Validate model
if ! validate_model "$MODEL"; then
    echo "Error: Invalid model '$MODEL'"
    echo "Valid models are:"
    printf '  %s\n' "${VALID_MODELS[@]}"
    exit 1
fi

# Build user prompt: file first, then inline
FINAL_USER_PROMPT=""
if [ -n "$PROMPT_FILE" ]; then
    if [ ! -f "$PROMPT_FILE" ]; then
        echo "Error: Prompt file '$PROMPT_FILE' not found"
        exit 1
    fi
    FINAL_USER_PROMPT=$(cat "$PROMPT_FILE")
fi

if [ -n "$USER_PROMPT" ]; then
    if [ -n "$FINAL_USER_PROMPT" ]; then
        FINAL_USER_PROMPT="$FINAL_USER_PROMPT"$'\n\n'"$USER_PROMPT"
    else
        FINAL_USER_PROMPT="$USER_PROMPT"
    fi
fi

if [ -z "$FINAL_USER_PROMPT" ]; then
    echo "Error: No prompt provided. Use -p for inline prompt or -f for file-based prompt."
    show_help
    exit 1
fi

# Build JSON payload
JSON_BASE=$(jq -n \
    --arg model "$MODEL" \
    --arg system "$SYSTEM_PROMPT" \
    --arg user "$FINAL_USER_PROMPT" \
    '{
        model: $model,
        messages: [
            {role: "system", content: $system},
            {role: "user", content: $user}
        ]
    }')

# Add optional parameters
if [ -n "$TEMPERATURE" ]; then
    JSON_BASE=$(echo "$JSON_BASE" | jq --arg temp "$TEMPERATURE" '. + {temperature: ($temp | tonumber)}')
fi

if [ -n "$MAX_TOKENS" ]; then
    JSON_BASE=$(echo "$JSON_BASE" | jq --arg max "$MAX_TOKENS" '. + {max_tokens: ($max | tonumber)}')
fi

if [ -n "$TOP_P" ]; then
    JSON_BASE=$(echo "$JSON_BASE" | jq --arg top "$TOP_P" '. + {top_p: ($top | tonumber)}')
fi

JSON_PAYLOAD="$JSON_BASE"

# Make API request
echo "Sending request to USAi API..."
echo "Model: $MODEL"
echo "---"

RESPONSE=$(curl -s -w "\n###HTTP_STATUS:%{http_code}###" \
    -X POST "$API_BASE/chat/completions" \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json" \
    -H "Accept: application/json" \
    -d "$JSON_PAYLOAD")

# Extract HTTP status and body
HTTP_STATUS=$(echo "$RESPONSE" | grep -o "###HTTP_STATUS:[0-9]*###" | grep -o "[0-9]*")
BODY=$(echo "$RESPONSE" | sed 's/###HTTP_STATUS:[0-9]*###//')

# Check HTTP status
if [ "$HTTP_STATUS" != "200" ]; then
    echo "Error: HTTP Status $HTTP_STATUS"
    echo "$BODY" | jq '.' 2>/dev/null || echo "$BODY"
    exit 1
fi

# Display results
if [ "$SHOW_JSON" = true ]; then
    echo "$BODY" | jq '.'
    CONTENT=$(echo "$BODY" | jq -r '.choices[0].message.content' 2>/dev/null)
else
    CONTENT=$(echo "$BODY" | jq -r '.choices[0].message.content' 2>/dev/null)
    if [ $? -eq 0 ] && [ -n "$CONTENT" ]; then
        echo "$CONTENT"
    else
        echo "Error parsing response:"
        echo "$BODY" | jq '.' 2>/dev/null || echo "$BODY"
        exit 1
    fi
fi

# Save to file if requested
if [ -n "$OUTPUT_FILE" ]; then
    if [ "$SHOW_JSON" = true ]; then
        echo "$BODY" | jq '.' > "$OUTPUT_FILE"
    else
        echo "$CONTENT" > "$OUTPUT_FILE"
    fi
    echo "Response saved to: $OUTPUT_FILE"
fi

# Display token usage
TOTAL_TOKENS=$(echo "$BODY" | jq -r '.usage.total_tokens // "N/A"' 2>/dev/null)
echo "Tokens: $TOTAL_TOKENS"
