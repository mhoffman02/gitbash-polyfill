# USAi REST API Reference for Node.js

**Version:** 1.0 (July 2025)  
**Base URL:** `https://api.prod.gsai.mcaas.fcs.gsa.gov`  
**Authentication:** Bearer token via `Authorization` header  
**API Style:** OpenAI-compatible REST API

---

## Quick Start

```javascript
// Using native fetch (Node.js 18+, no external packages needed)
const BASE_URL = "https://api.prod.gsai.mcaas.fcs.gsa.gov";
const API_KEY = "your_api_key_here";
const headers = {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json'
};
```

---

## Available Endpoints

### 1. List Models

**GET** `/api/v1/models`

Retrieve all available models with metadata.

```javascript
/**
 * Retrieves a list of all available models from the API.
 * 
 * @returns {Promise<Array<Object>>} Array of model objects with id, created, object, and owned_by properties
 * @throws {Error} If the API request fails
 */
async function listModels() {
    const response = await fetch(`${BASE_URL}/api/v1/models`, { headers });
    const data = await response.json();
    return data.data;
}
```

**Response Structure:**

```javascript
{
    "object": "list",
    "data": [
        {
            "id": "claude_4_5_sonnet",      // Use this ID in requests
            "created": 1763942400,           // Unix timestamp
            "object": "model",
            "owned_by": "Anthropic"
        }
        // ... more models
    ]
}
```

---

### 2. Chat Completions

**POST** `/api/v1/chat/completions`

Generate conversational responses with multimodal support.

#### Basic Text Chat

```javascript
/**
 * Sends a simple chat request to the API.
 * 
 * @param {string} prompt - The user's message/question
 * @param {string} [model="claude_4_5_sonnet"] - The model ID to use
 * @param {string|null} [systemPrompt=null] - Optional system prompt to guide model behavior
 * @returns {Promise<string>} The assistant's response content
 * @throws {Error} If the API request fails
 */
async function simpleChat(prompt, model = "claude_4_5_sonnet", systemPrompt = null) {
    const messages = [];
    
    if (systemPrompt) {
        messages.push({ role: "system", content: systemPrompt });
    }
    
    messages.push({ role: "user", content: prompt });
    
    const data = {
        model: model,
        messages: messages,
        temperature: 0.7,
        max_completion_tokens: 4096
    };
    
    const response = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data)
    });
    
    const result = await response.json();
    return result.choices[0].message.content;
}
```

#### Request Parameters

| Parameter | Type | Required | Description |
|:---|:---|:---|:---|
| `model` | string | ✅ | Model ID (e.g., "claude_4_5_sonnet") |
| `messages` | array | ✅ | Conversation history |
| `temperature` | number | ❌ | 0.0-2.0 (Claude/LLaMA: 0-1, Gemini: 0-2) |
| `top_p` | number | ❌ | 0.0-1.0, nucleus sampling |
| `max_completion_tokens` | number | ❌ | Max output tokens (replaces deprecated `max_tokens`) |
| `stream` | boolean | ❌ | Enable streaming responses |
| `tools` | array | ❌ | Function definitions for tool calling |
| `tool_choice` | string\|object | ❌ | "none", "auto", or specific tool |

#### Message Roles

```javascript
// System message (sets behavior)
{ role: "system", content: "You are a helpful assistant." }

// User message (human input)
{ role: "user", content: "Hello!" }

// Assistant message (model response)
{ role: "assistant", content: "Hi there!" }

// Tool message (function results)
{ role: "tool", tool_call_id: "call_123", content: "Result data" }
```

---

### 3. Multimodal Inputs

#### Image Analysis

```javascript
/**
 * Analyzes an image using vision-capable models.
 * 
 * @param {string} imagePath - File path to the image
 * @param {string} prompt - Question or instruction about the image
 * @returns {Promise<string>} The model's analysis of the image
 * @throws {Error} If file reading or API request fails
 * @note Only works with claude_4_5_sonnet and gemini-* models
 */
async function analyzeImage(imagePath, prompt) {
    const fs = require('fs').promises;
    
    // Read and encode image
    const imageBuffer = await fs.readFile(imagePath);
    const imageData = imageBuffer.toString('base64');
    
    // Create data URI
    const dataUri = `data:image/jpeg;base64,${imageData}`;
    
    const data = {
        model: "claude_4_5_sonnet",  // Note: NOT claude_3_haiku or llama
        messages: [{
            role: "user",
            content: [
                { type: "text", text: prompt },
                {
                    type: "image_url",
                    image_url: {
                        url: dataUri,
                        detail: "auto"  // or "low" / "high"
                    }
                }
            ]
        }]
    };
    
    const response = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data)
    });
    
    const result = await response.json();
    return result.choices[0].message.content;
}
```

**⚠️ Image Support:**
- ✅ Supported: `claude_4_5_sonnet`, `gemini-*` models
- ❌ Not Supported: `claude_3_haiku`, `llama3211b`

#### Document Analysis

```javascript
/**
 * Analyzes documents (PDF, Word, text files) using multimodal models.
 * 
 * @param {string} filePath - Path to the document file
 * @param {string} prompt - Question or instruction about the document
 * @param {string} [model="claude_4_5_sonnet"] - Model ID to use
 * @returns {Promise<string>} The model's analysis of the document
 * @throws {Error} If file reading or API request fails
 */
async function analyzeDocument(filePath, prompt, model = "claude_4_5_sonnet") {
    const fs = require('fs').promises;
    const path = require('path');
    
    // Read and encode file
    const fileBuffer = await fs.readFile(filePath);
    const fileData = fileBuffer.toString('base64');
    
    // Get file name
    const fileName = path.basename(filePath);
    
    const data = {
        model: model,
        messages: [{
            role: "user",
            content: [
                { type: "text", text: prompt },
                {
                    type: "file",
                    file: {
                        file_data: fileData,
                        file_name: fileName
                    }
                }
            ]
        }]
    };
    
    const response = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data)
    });
    
    const result = await response.json();
    return result.choices[0].message.content;
}
```

**Supported File Types:**
- PDF (.pdf) — ⚠️ OCR capability varies by model
- Word (.docx, .doc)
- Text (.txt)
- Rich Text (.rtf)
- Images (.png, .jpg)

**OCR Note:**
- ✅ Gemini models: Support OCR on image-based PDFs
- ❌ Claude Haiku, LLaMA: Return empty content for image-only PDFs

---

### 4. Tool Calling / Function Calling

```javascript
/**
 * Demonstrates tool/function calling with weather example.
 * 
 * @param {string} location - City name for weather lookup
 * @returns {Promise<string>} Natural language response with weather information
 * @throws {Error} If API request fails
 */
async function weatherWithTools(location) {
    // Define available tools
    const tools = [{
        type: "function",
        function: {
            name: "get_weather",
            description: "Get current weather for a location",
            parameters: {
                type: "object",
                properties: {
                    location: {
                        type: "string",
                        description: "City name"
                    },
                    unit: {
                        type: "string",
                        enum: ["celsius", "fahrenheit"]
                    }
                },
                required: ["location"]
            }
        }
    }];
    
    // Initial request
    const data = {
        model: "claude_4_5_sonnet",
        messages: [
            { role: "user", content: `What's the weather in ${location}?` }
        ],
        tools: tools,
        tool_choice: "auto"
    };
    
    let response = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data)
    });
    
    let result = await response.json();
    const assistantMsg = result.choices[0].message;
    
    // Check if model wants to call a tool
    if (assistantMsg.tool_calls) {
        const toolCall = assistantMsg.tool_calls[0];
        const functionName = toolCall.function.name;
        const args = JSON.parse(toolCall.function.arguments);
        
        // Execute the function locally
        const weatherData = await getWeather(args);  // Your implementation
        
        // Send tool result back
        data.messages.push(
            assistantMsg,
            {
                role: "tool",
                tool_call_id: toolCall.id,
                content: JSON.stringify(weatherData)
            }
        );
        
        // Get final response
        response = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(data)
        });
        
        result = await response.json();
        return result.choices[0].message.content;
    }
    
    return assistantMsg.content;
}
```

---

### 5. Streaming Responses

```javascript
/**
 * Streams chat responses token-by-token for real-time output.
 * 
 * @param {string} prompt - User's message/question
 * @param {string} [model="claude_4_5_sonnet"] - Model ID to use
 * @returns {Promise<void>} Outputs to stdout as tokens arrive
 * @throws {Error} If API request fails
 */
async function streamChat(prompt, model = "claude_4_5_sonnet") {
    const data = {
        model: model,
        messages: [{ role: "user", content: prompt }],
        stream: true
    };
    
    const response = await fetch(`${BASE_URL}/api/v1/chat/completions`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data)
    });
    
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
            if (line.startsWith(' dataStr = line.slice(6);
                if (dataStr !== '[DONE]') {
                    try {
                        const data = JSON.parse(dataStr);
                        const delta = data.choices[0].delta;
                        if (delta.content) {
                            process.stdout.write(delta.content);
                        }
                    } catch (e) {
                        // Skip invalid JSON
                    }
                }
            }
        }
    }
}
```

---

### 6. Embeddings

**POST** `/api/v1/embeddings`

Generate vector embeddings for semantic tasks.

```javascript
/**
 * Generates vector embeddings for text(s).
 * 
 * @param {string|string[]} texts - Single string or array of strings to embed
 * @param {string} [model="cohere_english_v3"] - Embedding model ID
 * @param {string} [inputType="search_document"] - Purpose: "search_document", "search_query", "classification", "clustering", or "semantic_similarity"
 * @returns {Promise<number[]|number[][]>} Single embedding array or array of embeddings
 * @throws {Error} If API request fails
 */
async function getEmbeddings(texts, model = "cohere_english_v3", inputType = "search_document") {
    const data = {
        model: model,
        input: Array.isArray(texts) ? texts : [texts],
        encodingFormat: "float",
        input_type: inputType
    };
    
    const response = await fetch(`${BASE_URL}/api/v1/embeddings`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data)
    });
    
    const result = await response.json();
    const embeddings = result.data.map(item => item.embedding);
    
    return Array.isArray(texts) ? embeddings : embeddings[0];
}
```

#### Semantic Search Implementation

```javascript
/**
 * Calculates cosine similarity between two embedding vectors.
 * 
 * @param {number[]} vec1 - First embedding vector
 * @param {number[]} vec2 - Second embedding vector
 * @returns {number} Similarity score between -1 and 1 (higher is more similar)
 */
function cosineSimilarity(vec1, vec2) {
    const dotProduct = vec1.reduce((sum, val, i) => sum + val * vec2[i], 0);
    const mag1 = Math.sqrt(vec1.reduce((sum, val) => sum + val * val, 0));
    const mag2 = Math.sqrt(vec2.reduce((sum, val) => sum + val * val, 0));
    return dotProduct / (mag1 * mag2);
}

/**
 * Finds most semantically similar documents to a query.
 * 
 * @param {string} query - Search query string
 * @param {string[]} documents - Array of document strings to search
 * @param {string} [model="text-embedding-005"] - Embedding model to use
 * @param {number} [topK=3] - Number of top results to return
 * @returns {Promise<Array<{document: string, similarity: number, rank: number}>>} Ranked results
 * @throws {Error} If API request fails
 */
async function semanticSearch(query, documents, model = "text-embedding-005", topK = 3) {
    // Embed all texts
    const allTexts = [query, ...documents];
    const embeddings = await getEmbeddings(allTexts, model, "search_query");
    
    const queryEmbedding = embeddings[0];
    const docEmbeddings = embeddings.slice(1);
    
    // Calculate similarities
    const similarities = docEmbeddings.map(docEmb =>
        cosineSimilarity(queryEmbedding, docEmb)
    );
    
    // Get top K
    const indexed = similarities.map((sim, i) => ({ sim, i }));
    indexed.sort((a, b) => b.sim - a.sim);
    const topIndices = indexed.slice(0, topK);
    
    return topIndices.map((item, rank) => ({
        document: documents[item.i],
        similarity: item.sim,
        rank: rank + 1
    }));
}
```

---

## Model Selection Guide

### Chat Models

| Model | Provider | Strengths | Image Support | OCR |
|:---|:---|:---|:---|:---|
| `claude_4_5_sonnet` | Anthropic | Best reasoning, long context | ✅ | ✅ |
| `claude_3_haiku` | Anthropic | Fast, cost-effective | ❌ | ❌ |
| `llama3211b` | Meta | Open source | ❌ | ❌ |
| `gemini-2.5-pro` | Google | Advanced reasoning | ✅ | ✅ |
| `gemini-2.5-flash` | Google | Fast, multimodal | ✅ | ✅ |
| `gemini-2.0-flash` | Google | Balanced performance | ✅ | ✅ |
| `gemini-2.0-flash-lite` | Google | Lightweight | ✅ | ✅ |

### Embedding Models

| Model | Provider | Dimensions | Use Case |
|:---|:---|:---|:---|
| `cohere_english_v3` | Cohere | 1024 | English semantic search, clustering |
| `text-embedding-005` | Google | Variable | Multilingual, flexible dimensions |

---

## Error Handling

```javascript
/**
 * Makes an API call with automatic error handling and retry logic.
 * 
 * @param {Object} data - Request payload object
 * @param {string} [endpoint="chat/completions"] - API endpoint path
 * @param {number} [maxRetries=3] - Maximum number of retry attempts
 * @returns {Promise<Object>} Parsed JSON response
 * @throws {Error} If all retry attempts fail or unrecoverable error occurs
 */
async function robustApiCall(data, endpoint = "chat/completions", maxRetries = 3) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 30000);
            
            const response = await fetch(
                `${BASE_URL}/api/v1/${endpoint}`,
                {
                    method: 'POST',
                    headers: headers,
                    body: JSON.stringify(data),
                    signal: controller.signal
                }
            );
            
            clearTimeout(timeoutId);
            
            // Handle rate limiting
            if (response.status === 429) {
                const waitTime = 2 ** attempt;  // Exponential backoff
                console.log(`Rate limited. Waiting ${waitTime}s...`);
                await new Promise(resolve => setTimeout(resolve, waitTime * 1000));
                continue;
            }
            
            // Handle temporary unavailability
            if (response.status === 503) {
                console.log(`Service unavailable. Retry ${attempt + 1}/${maxRetries}`);
                await new Promise(resolve => setTimeout(resolve, 2000));
                continue;
            }
            
            // Handle other errors
            if (response.status >= 400) {
                const errorDetail = await response.json();
                throw new Error(`API Error ${response.status}: ${JSON.stringify(errorDetail)}`);
            }
            
            return await response.json();
            
        } catch (error) {
            if (error.name === 'AbortError') {
                console.log(`Timeout. Retry ${attempt + 1}/${maxRetries}`);
                if (attempt === maxRetries - 1) {
                    throw new Error('Request timed out after multiple attempts');
                }
            } else if (attempt === maxRetries - 1) {
                throw error;
            }
        }
    }
    
    throw new Error(`Failed after ${maxRetries} attempts`);
}
```

**HTTP Status Codes:**

| Code | Meaning | Action |
|:---|:---|:---|
| 200 | Success | Process response |
| 400 | Bad request | Fix request format |
| 403 | Access denied | Check API key |
| 404 | Model not found | Verify model ID |
| 422 | Validation error | Check parameters |
| 429 | Rate limited | Retry with backoff |
| 503 | Service unavailable | Retry request |

---

## Complete Example: Multi-Feature Application

```javascript
// Complete working example combining multiple features
const fs = require('fs').promises;
const path = require('path');

/**
 * Client class for interacting with the USAi API.
 */
class USAiClient {
    /**
     * Creates a new USAi API client.
     * 
     * @param {string} apiKey - Your API authentication key
     */
    constructor(apiKey) {
        this.baseUrl = "https://api.prod.gsai.mcaas.fcs.gsa.gov";
        this.headers = {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        };
    }
    
    /**
     * Lists all available models.
     * 
     * @returns {Promise<Array<Object>>} Array of model objects
     * @throws {Error} If API request fails
     */
    async listModels() {
        const response = await fetch(`${this.baseUrl}/api/v1/models`, {
            headers: this.headers
        });
        const data = await response.json();
        return data.data;
    }
    
    /**
     * Sends a chat completion request.
     * 
     * @param {Array<Object>} messages - Array of message objects with role and content
     * @param {Object} [options={}] - Optional configuration
     * @param {string} [options.model="claude_4_5_sonnet"] - Model ID
     * @param {number} [options.temperature=0.7] - Sampling temperature
     * @param {number} [options.maxTokens=4096] - Maximum output tokens
     * @param {boolean} [options.stream=false] - Enable streaming
     * @returns {Promise<string|ReadableStream>} Response content or stream
     * @throws {Error} If API request fails
     */
    async chat(messages, options = {}) {
        const data = {
            model: options.model || "claude_4_5_sonnet",
            messages: messages,
            temperature: options.temperature || 0.7,
            max_completion_tokens: options.maxTokens || 4096,
            stream: options.stream || false,
            ...options
        };
        
        const response = await fetch(`${this.baseUrl}/api/v1/chat/completions`, {
            method: 'POST',
            headers: this.headers,
            body: JSON.stringify(data)
        });
        
        if (options.stream) {
            return response.body;
        }
        
        const result = await response.json();
        return result.choices[0].message.content;
    }
    
    /**
     * Analyzes an image file.
     * 
     * @param {string} imagePath - Path to image file
     * @param {string} prompt - Question or instruction about the image
     * @param {string} [model="claude_4_5_sonnet"] - Vision-capable model ID
     * @returns {Promise<string>} Analysis result
     * @throws {Error} If file reading or API request fails
     */
    async analyzeImage(imagePath, prompt, model = "claude_4_5_sonnet") {
        const imageBuffer = await fs.readFile(imagePath);
        const imageData = imageBuffer.toString('base64');
        const mimeType = imagePath.endsWith('.png') ? 'image/png' : 'image/jpeg';
        const dataUri = `data:${mimeType};base64,${imageData}`;
        
        const messages = [{
            role: "user",
            content: [
                { type: "text", text: prompt },
                {
                    type: "image_url",
                    image_url: { url: dataUri, detail: "auto" }
                }
            ]
        }];
        
        return await this.chat(messages, { model });
    }
    
    /**
     * Analyzes a document file.
     * 
     * @param {string} filePath - Path to document file
     * @param {string} prompt - Question or instruction about the document
     * @param {string} [model="claude_4_5_sonnet"] - Model ID
     * @returns {Promise<string>} Analysis result
     * @throws {Error} If file reading or API request fails
     */
    async analyzeDocument(filePath, prompt, model = "claude_4_5_sonnet") {
        const fileBuffer = await fs.readFile(filePath);
        const fileData = fileBuffer.toString('base64');
        const fileName = path.basename(filePath);
        
        const messages = [{
            role: "user",
            content: [
                { type: "text", text: prompt },
                {
                    type: "file",
                    file: {
                        file_data: fileData,
                        file_name: fileName
                    }
                }
            ]
        }];
        
        return await this.chat(messages, { model });
    }
    
    /**
     * Generates embeddings for text(s).
     * 
     * @param {string|string[]} texts - Text(s) to embed
     * @param {string} [model="cohere_english_v3"] - Embedding model ID
     * @param {string} [inputType="search_document"] - Use case type
     * @returns {Promise<number[]|number[][]>} Embedding vector(s)
     * @throws {Error} If API request fails
     */
    async getEmbeddings(texts, model = "cohere_english_v3", inputType = "search_document") {
        const data = {
            model: model,
            input: Array.isArray(texts) ? texts : [texts],
            encodingFormat: "float",
            input_type: inputType
        };
        
        const response = await fetch(`${this.baseUrl}/api/v1/embeddings`, {
            method: 'POST',
            headers: this.headers,
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        const embeddings = result.data.map(item => item.embedding);
        return Array.isArray(texts) ? embeddings : embeddings[0];
    }
    
    /**
     * Performs semantic search over documents.
     * 
     * @param {string} query - Search query
     * @param {string[]} documents - Documents to search
     * @param {number} [topK=3] - Number of results to return
     * @returns {Promise<Array<{document: string, similarity: number, rank: number}>>} Ranked results
     * @throws {Error} If API request fails
     */
    async semanticSearch(query, documents, topK = 3) {
        const allTexts = [query, ...documents];
        const embeddings = await this.getEmbeddings(allTexts, "text-embedding-005", "search_query");
        
        const queryEmbedding = embeddings[0];
        const docEmbeddings = embeddings.slice(1);
        
        const similarities = docEmbeddings.map(docEmb => {
            const dotProduct = queryEmbedding.reduce((sum, val, i) => sum + val * docEmb[i], 0);
            const mag1 = Math.sqrt(queryEmbedding.reduce((sum, val) => sum + val * val, 0));
            const mag2 = Math.sqrt(docEmb.reduce((sum, val) => sum + val * val, 0));
            return dotProduct / (mag1 * mag2);
        });
        
        const indexed = similarities.map((sim, i) => ({ sim, i }));
        indexed.sort((a, b) => b.sim - a.sim);
        const topIndices = indexed.slice(0, topK);
        
        return topIndices.map((item, rank) => ({
            document: documents[item.i],
            similarity: item.sim,
            rank: rank + 1
        }));
    }
    
    /**
     * Sends chat request with tool/function calling capabilities.
     * 
     * @param {Array<Object>} messages - Conversation messages
     * @param {Array<Object>} tools - Tool/function definitions
     * @param {string|Object} [toolChoice="auto"] - Tool selection strategy
     * @param {string} [model="claude_4_5_sonnet"] - Model ID
     * @returns {Promise<Object>} Assistant message object (may include tool_calls)
     * @throws {Error} If API request fails
     */
    async chatWithTools(messages, tools, toolChoice = "auto", model = "claude_4_5_sonnet") {
        const data = {
            model: model,
            messages: messages,
            tools: tools,
            tool_choice: toolChoice
        };
        
        let response = await fetch(`${this.baseUrl}/api/v1/chat/completions`, {
            method: 'POST',
            headers: this.headers,
            body: JSON.stringify(data)
        });
        
        let result = await response.json();
        return result.choices[0].message;
    }
}

/**
 * Example usage demonstrating various API features.
 * 
 * @returns {Promise<void>}
 */
async function main() {
    const client = new USAiClient("your_api_key_here");
    
    // List available models
    const models = await client.listModels();
    console.log("Available models:", models.map(m => m.id));
    
    // Simple chat
    const response = await client.chat([
        { role: "user", content: "What is the capital of France?" }
    ]);
    console.log("Chat response:", response);
    
    // Analyze an image
    try {
        const imageAnalysis = await client.analyzeImage(
            "./example.jpg",
            "What do you see in this image?"
        );
        console.log("Image analysis:", imageAnalysis);
    } catch (error) {
        console.log("Image analysis skipped:", error.message);
    }
    
    // Semantic search
    const documents = [
        "The capital of France is Paris",
        "Python is a programming language",
        "The Eiffel Tower is in Paris"
    ];
    const searchResults = await client.semanticSearch(
        "What is the capital of France?",
        documents
    );
    console.log("Search results:", searchResults);
}

// Export for use in other modules
module.exports = { USAiClient };
```

---

## Key Differences from Python

1. **No external packages required**: Uses native `fetch` API (Node.js 18+)
2. **Async/await**: JavaScript uses promises instead of synchronous calls
3. **File operations**: Uses `fs.promises` for async file reading
4. **Error handling**: Uses try/catch blocks with async functions
5. **Streaming**: Uses ReadableStream API instead of iter_lines()
6. **Class-based**: Example uses ES6 class for cleaner organization

---

## Compatibility Notes

- **Node.js version**: Requires Node.js 18+ for native `fetch` support
- **Alternative for older Node.js**: Install `node-fetch` package: `npm install node-fetch`
- **File system**: Uses built-in `fs` and `path` modules (no installation needed)
- **TypeScript**: Can be easily converted by adding type annotations

---

## Additional Usage Examples

### Multi-turn Conversation

```javascript
/**
 * Conducts a multi-turn conversation maintaining context.
 * 
 * @param {string} apiKey - API authentication key
 * @returns {Promise<void>}
 */
async function multiTurnConversation(apiKey) {
    const client = new USAiClient(apiKey);
    const conversationHistory = [];
    
    // First turn
    conversationHistory.push({
        role: "user",
        content: "Tell me about the solar system."
    });
    
    const response1 = await client.chat(conversationHistory);
    console.log("Assistant:", response1);
    
    conversationHistory.push({
        role: "assistant",
        content: response1
    });
    
    // Second turn (with context)
    conversationHistory.push({
        role: "user",
        content: "Which planet is the largest?"
    });
    
    const response2 = await client.chat(conversationHistory);
    console.log("Assistant:", response2);
}
```

### Batch Processing Documents

```javascript
/**
 * Processes multiple documents in batch.
 * 
 * @param {string[]} filePaths - Array of document file paths
 * @param {string} prompt - Question to ask about each document
 * @param {string} apiKey - API authentication key
 * @returns {Promise<Array<{file: string, result: string}>>} Results for each document
 */
async function batchProcessDocuments(filePaths, prompt, apiKey) {
    const client = new USAiClient(apiKey);
    const results = [];
    
    for (const filePath of filePaths) {
        try {
            console.log(`Processing ${filePath}...`);
            const result = await client.analyzeDocument(filePath, prompt);
            results.push({
                file: filePath,
                result: result
            });
        } catch (error) {
            console.error(`Error processing ${filePath}:`, error.message);
            results.push({
                file: filePath,
                result: null,
                error: error.message
            });
        }
    }
    
    return results;
}
```

### Advanced Tool Calling Pattern

```javascript
/**
 * Advanced tool calling with multiple tools and iterative execution.
 * 
 * @param {string} userQuery - User's request
 * @param {string} apiKey - API authentication key
 * @returns {Promise<string>} Final response after tool execution
 */
async function advancedToolCalling(userQuery, apiKey) {
    const client = new USAiClient(apiKey);
    
    // Define multiple tools
    const tools = [
        {
            type: "function",
            function: {
                name: "search_database",
                description: "Search internal database for information",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string", description: "Search query" },
                        limit: { type: "number", description: "Max results" }
                    },
                    required: ["query"]
                }
            }
        },
        {
            type: "function",
            function: {
                name: "calculate",
                description: "Perform mathematical calculations",
                parameters: {
                    type: "object",
                    properties: {
                        expression: { type: "string", description: "Math expression" }
                    },
                    required: ["expression"]
                }
            }
        }
    ];
    
    const messages = [{ role: "user", content: userQuery }];
    let iterations = 0;
    const maxIterations = 5;
    
    while (iterations < maxIterations) {
        const response = await client.chatWithTools(messages, tools);
        
        // If no tool calls, we have final answer
        if (!response.tool_calls) {
            return response.content;
        }
        
        // Add assistant message to history
        messages.push(response);
        
        // Execute all requested tools
        for (const toolCall of response.tool_calls) {
            const functionName = toolCall.function.name;
            const args = JSON.parse(toolCall.function.arguments);
            
            let toolResult;
            
            // Execute appropriate function
            switch (functionName) {
                case "search_database":
                    toolResult = await searchDatabase(args.query, args.limit);
                    break;
                case "calculate":
                    toolResult = evaluateExpression(args.expression);
                    break;
                default:
                    toolResult = { error: "Unknown function" };
            }
            
            // Add tool result to messages
            messages.push({
                role: "tool",
                tool_call_id: toolCall.id,
                content: JSON.stringify(toolResult)
            });
        }
        
        iterations++;
    }
    
    throw new Error("Max iterations reached without final answer");
}

/**
 * Mock database search function.
 * @param {string} query - Search query
 * @param {number} limit - Maximum results
 * @returns {Object} Search results
 */
async function searchDatabase(query, limit = 5) {
    // Your implementation here
    return { results: [], count: 0 };
}

/**
 * Evaluates a mathematical expression safely.
 * @param {string} expression - Math expression
 * @returns {Object} Calculation result
 */
function evaluateExpression(expression) {
    // Your safe implementation here (avoid eval!)
    return { result: 0 };
}
```

### Custom Streaming Handler

```javascript
/**
 * Custom streaming handler with event callbacks.
 * 
 * @param {string} prompt - User prompt
 * @param {Object} callbacks - Event handler callbacks
 * @param {Function} callbacks.onToken - Called for each token
 * @param {Function} callbacks.onComplete - Called when stream completes
 * @param {Function} callbacks.onError - Called on error
 * @param {string} apiKey - API authentication key
 * @returns {Promise<string>} Complete response text
 */
async function customStreamChat(prompt, callbacks, apiKey) {
    const client = new USAiClient(apiKey);
    let fullResponse = "";
    
    try {
        const stream = await client.chat(
            [{ role: "user", content: prompt }],
            { stream: true }
        );
        
        const reader = stream.getReader();
        const decoder = new TextDecoder();
        
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunk = decoder.decode(value);
            const lines = chunk.split('\n');
            
            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const dataStr = line.slice(6);
                    if (dataStr !== '[DONE]') {
                        try {
                            const data = JSON.parse(dataStr);
                            const delta = data.choices[0].delta;
                            if (delta.content) {
                                fullResponse += delta.content;
                                if (callbacks.onToken) {
                                    callbacks.onToken(delta.content);
                                }
                            }
                        } catch (e) {
                            // Skip invalid JSON
                        }
                    }
                }
            }
        }
        
        if (callbacks.onComplete) {
            callbacks.onComplete(fullResponse);
        }
        
        return fullResponse;
        
    } catch (error) {
        if (callbacks.onError) {
            callbacks.onError(error);
        }
        throw error;
    }
}

// Usage example
/**
 * Demonstrates custom streaming with callbacks.
 * @param {string} apiKey - API authentication key
 * @returns {Promise<void>}
 */
async function streamingExample(apiKey) {
    await customStreamChat(
        "Write a short story about a robot.",
        {
            onToken: (token) => process.stdout.write(token),
            onComplete: (full) => console.log("\n\nComplete response received:", full.length, "chars"),
            onError: (err) => console.error("Stream error:", err)
        },
        apiKey
    );
}
```

---

## Best Practices

### 1. Rate Limiting and Retry Logic

Always implement exponential backoff for production applications:

```javascript
/**
 * Enhanced API call with sophisticated retry logic.
 * 
 * @param {Function} apiFunction - Async function to call
 * @param {number} [maxRetries=3] - Maximum retry attempts
 * @param {number} [baseDelay=1000] - Base delay in milliseconds
 * @returns {Promise<any>} Result from successful API call
 */
async function withRetry(apiFunction, maxRetries = 3, baseDelay = 1000) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            return await apiFunction();
        } catch (error) {
            const isLastAttempt = attempt === maxRetries - 1;
            
            if (isLastAttempt) {
                throw error;
            }
            
            // Exponential backoff with jitter
            const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 1000;
            console.log(`Retry attempt ${attempt + 1} after ${Math.round(delay)}ms`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
}
```

### 2. Token Counting and Management

```javascript
/**
 * Estimates token count for text (rough approximation).
 * 
 * @param {string} text - Text to estimate
 * @returns {number} Estimated token count
 */
function estimateTokens(text) {
    // Rough estimate: 1 token ≈ 4 characters or 0.75 words
    return Math.ceil(text.length / 4);
}

/**
 * Truncates messages to fit within token limit.
 * 
 * @param {Array<Object>} messages - Conversation messages
 * @param {number} maxTokens - Maximum total tokens
 * @returns {Array<Object>} Truncated messages
 */
function truncateMessages(messages, maxTokens) {
    let totalTokens = 0;
    const truncated = [];
    
    // Keep system message if present
    if (messages[0]?.role === 'system') {
        truncated.push(messages[0]);
        totalTokens += estimateTokens(messages[0].content);
    }
    
    // Add messages from end (most recent first)
    for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === 'system') continue;
        
        const msgTokens = estimateTokens(JSON.stringify(messages[i]));
        if (totalTokens + msgTokens > maxTokens) break;
        
        truncated.unshift(messages[i]);
        totalTokens += msgTokens;
    }
    
    return truncated;
}
```

### 3. Secure API Key Management

```javascript
/**
 * Securely loads API key from environment or file.
 * 
 * @returns {string} API key
 * @throws {Error} If API key not found
 */
function loadApiKey() {
    // Try environment variable first
    if (process.env.USAI_API_KEY) {
        return process.env.USAI_API_KEY;
    }
    
    // Try .env file
    try {
        require('dotenv').config();
        if (process.env.USAI_API_KEY) {
            return process.env.USAI_API_KEY;
        }
    } catch (e) {
        // dotenv not installed
    }
    
    throw new Error("API key not found. Set USAI_API_KEY environment variable.");
}

