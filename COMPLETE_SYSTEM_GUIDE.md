# Complete System Architecture & Schema Guide

## 🏗️ System Overview

This is a **hierarchical agent system** built with:
- **LangGraph**: Agent workflow orchestration
- **LangChain**: LLM communication abstraction
- **Weaviate**: Vector database (multi-tenant)
- **Google Gemini**: LLM for text generation
- **Express**: REST API server

---

## 📊 Complete Database Schema (Weaviate)

### Schema Definition

```javascript
{
  class: "QADocument",
  description: "Q&A documents with multi-tenancy",
  vectorizer: "none",  // No vector embeddings
  multiTenancyConfig: {
    enabled: true  // Multi-tenancy enabled
  },
  properties: [
    {
      name: "fileId",
      dataType: ["text"],
      description: "File identifier",
      indexSearchable: false,  // Not searchable via index
      indexFilterable: true    // But filterable
    },
    {
      name: "question",
      dataType: ["text"],
      description: "The question being asked",
      indexSearchable: true
    },
    {
      name: "answer",
      dataType: ["text"],
      description: "The answer to the question",
      indexSearchable: true
    }
  ]
}
```

### Why This Schema?

1. **`fileId` not vectorized/indexed**: 
   - As per requirements, fileId is only used for identification
   - Cannot be searched but can be filtered
   - Used to track which documents were retrieved

2. **`question` and `answer` are text**:
   - Searchable using BM25 (keyword search)
   - Used for retrieval and matching queries

3. **Multi-tenancy enabled**:
   - Supports multiple tenants (tenant1, tenant2, etc.)
   - Data isolation per tenant
   - Each query specifies which tenant to use

### Sample Data Structure

```javascript
[
  {
    fileId: "file_001",
    question: "What is LangGraph?",
    answer: "LangGraph is a library for building stateful, multi-actor applications with LLMs."
  },
  {
    fileId: "file_002",
    question: "How does RAG work?",
    answer: "RAG combines information retrieval with language generation."
  },
  {
    fileId: "file_003",
    question: "What is Weaviate?",
    answer: "Weaviate is an open-source vector database."
  }
]
```

---

## 🔄 Agent Architecture

### 1. Delegating Agent (Main Orchestrator)

**Purpose**: Analyzes user queries and routes to appropriate tools

**Location**: `src/agents/delegating-agent.ts`

**State Schema (LangGraph)**:
```typescript
{
  query: string,           // User's question
  tenant: string,          // Tenant ID (default: "tenant1")
  needsChart: boolean,     // Whether chart tool is needed
  needsRAG: boolean,       // Whether RAG agent is needed
  chartResult?: string,    // Chart.js config (JSON string)
  ragAnswer?: string,      // Answer from RAG agent
  ragFileIds?: string[],   // File IDs from Weaviate
  finalAnswer?: string     // Final combined answer
}
```

**Workflow Graph**:
```
START
  ↓
analyze (LLM decides: needsChart? needsRAG?)
  ↓
  ├─→ [needsChart = true] → execute_chart
  │                           ↓
  │                           └─→ [needsRAG = true?] → execute_rag → generate_final
  │                           └─→ [needsRAG = false] → generate_final
  │
  ├─→ [needsRAG = true] → execute_rag → generate_final
  │
  └─→ [direct answer] → generate_final → END
```

**Key Functions**:

1. **`analyzeQuery()`**: Uses LLM to determine which tools are needed
   - Checks for keywords like "chart", "graph", "visualize"
   - Checks for information-seeking queries

2. **`executeChart()`**: Calls Chart.js tool if needed
   - Extracts chart parameters from query
   - Generates Chart.js configuration

3. **`executeRAG()`**: Calls RAG agent if needed
   - Delegates to RAG agent
   - Retrieves fileIds and answer

4. **`generateFinalAnswer()`**: Combines all results
   - Merges RAG answer + chart info
   - Generates final comprehensive response

### 2. RAG Agent (Retrieval-Augmented Generation)

**Purpose**: Queries Weaviate and generates answers from knowledge base

**Location**: `src/agents/rag-agent.ts`

**State Schema**:
```typescript
{
  query: string,        // User's question
  tenant: string,       // Tenant ID
  context?: string,     // Retrieved documents context
  fileIds?: string[],   // IDs of retrieved files
  answer?: string       // Generated answer
}
```

**Workflow**:
```
START → retrieve (from Weaviate) → generate (with LLM) → END
```

**Key Functions**:

1. **`retrieveDocuments()`**:
   - First tries BM25 search (keyword-based)
   - Falls back to `fetchAllObjects` if no results
   - Does text matching/scoring to find relevant entries
   - Returns context + fileIds

2. **`generateAnswer()`**:
   - Takes query + context from Weaviate
   - Uses LLM to generate answer based on context
   - Returns answer + fileIds for references

### 3. Chart.js Tool

**Purpose**: Generates Chart.js configurations

**Location**: `src/tools/chartjs-tool.ts`

**Input Schema (Zod)**:
```typescript
{
  chartType: "bar" | "line" | "pie" | "doughnut",
  data: number[],        // Array of data values
  labels?: string[]      // Optional labels for data points
}
```

**Output**: JSON string with Chart.js configuration
```javascript
{
  success: true,
  chartConfig: {
    type: "bar",
    data: {
      labels: ["Item 1", "Item 2", ...],
      datasets: [{
        label: "Dataset",
        data: [10, 20, 30, ...],
        backgroundColor: [...],
        borderColor: [...],
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      plugins: {...},
      scales: {...}
    }
  },
  message: "bar chart configuration created"
}
```

---

## 🌐 API Server Architecture

**Location**: `src/api-server.ts`

### Endpoints

#### 1. Health Check
```
GET /health
```
**Response**:
```json
{
  "status": "ok",
  "message": "LangGraph Agent API is running",
  "services": {
    "weaviate": "ready",
    "agents": "ready"
  }
}
```

#### 2. Main Chat Endpoint
```
POST /chat
Content-Type: application/json

Request Body:
{
  "query": "What is LangGraph?",
  "tenantId": "tenant1"  // optional, defaults to "tenant1"
}
```

**Response Schema**:
```typescript
{
  answer: string,                    // Generated answer text
  references?: {
    fileIds?: string[],              // If RAG was used
    chartConfig?: {                  // If chart was generated
      type: string,
      data: {...},
      options: {...}
    }
  },
  metadata: {
    processingTimeMs: number,        // Time taken
    tenantId: string                 // Tenant used
  }
}
```

**Example Responses**:

**RAG Query**:
```json
{
  "answer": "LangGraph is a library for building stateful, multi-actor applications with LLMs.",
  "references": {
    "fileIds": ["file_001"]
  },
  "metadata": {
    "processingTimeMs": 1234,
    "tenantId": "tenant1"
  }
}
```

**Chart Query**:
```json
{
  "answer": "I've created a bar chart configuration for you.",
  "references": {
    "chartConfig": {
      "type": "bar",
      "data": {...},
      "options": {...}
    }
  },
  "metadata": {...}
}
```

**Combined Query**:
```json
{
  "answer": "Here's information about LangGraph and a chart visualization...",
  "references": {
    "fileIds": ["file_001"],
    "chartConfig": {...}
  },
  "metadata": {...}
}
```

#### 3. RAG-Only Endpoint
```
POST /rag
Content-Type: application/json

Request Body:
{
  "query": "How does RAG work?",
  "tenantId": "tenant1"
}
```

**Response**:
```json
{
  "answer": "RAG combines information retrieval with language generation.",
  "fileIds": ["file_002"],
  "metadata": {
    "tenantId": "tenant1"
  }
}
```

---

## 🔄 Complete Data Flow

### Example 1: RAG Query ("What is LangGraph?")

```
1. User → POST /chat
   {
     "query": "What is LangGraph?",
     "tenantId": "tenant1"
   }

2. API Server → Delegating Agent
   - Receives query
   - Starts LangGraph workflow

3. Delegating Agent → analyze node
   - Calls LLM: "Does this need chart? RAG?"
   - LLM responds: { needsChart: false, needsRAG: true }

4. Delegating Agent → execute_rag node
   - Calls RAG Agent

5. RAG Agent → retrieve node
   - Queries Weaviate (tenant: "tenant1")
   - BM25 search: query="What is LangGraph?"
   - Finds match in QADocument
   - Returns: {
       context: "Question: What is LangGraph?\nAnswer: LangGraph is...",
       fileIds: ["file_001"]
     }

6. RAG Agent → generate node
   - LLM prompt: "Question: What is LangGraph?\n\nContext: [retrieved context]\n\nAnswer:"
   - LLM generates answer using context
   - Returns: {
       answer: "LangGraph is a library...",
       fileIds: ["file_001"]
     }

7. Delegating Agent → generate_final node
   - Takes RAG answer
   - Generates final response
   - Returns to API

8. API Server → User
   {
     "answer": "LangGraph is a library for building...",
     "references": {
       "fileIds": ["file_001"]
     },
     "metadata": {...}
   }
```

### Example 2: Combined Query ("Show chart and explain LangGraph")

```
1. User → POST /chat
   {
     "query": "Show me a chart about LangGraph and explain what it is",
     "tenantId": "tenant1"
   }

2. Delegating Agent → analyze
   - LLM: { needsChart: true, needsRAG: true }

3. Delegating Agent → execute_chart
   - Extracts chart params from query
   - Calls Chart.js tool
   - Returns chartConfig

4. Delegating Agent → execute_rag (after chart)
   - Calls RAG Agent
   - Retrieves LangGraph info
   - Returns answer + fileIds

5. Delegating Agent → generate_final
   - Combines: chartConfig + RAG answer
   - Generates comprehensive response

6. Response:
   {
     "answer": "LangGraph is... Here's a chart visualization...",
     "references": {
       "fileIds": ["file_001"],
       "chartConfig": {...}
     }
   }
```

---

## 📁 Complete File Structure & Responsibilities

```
llm-agent-assessment/
│
├── src/
│   ├── agents/
│   │   ├── delegating-agent.ts    # Main orchestrator
│   │   │   - Analyzes queries
│   │   │   - Routes to tools
│   │   │   - Combines responses
│   │   │
│   │   └── rag-agent.ts           # RAG agent
│   │       - Queries Weaviate
│   │       - Retrieves documents
│   │       - Generates answers
│   │
│   ├── database/
│   │   ├── weaviate-client.ts     # Weaviate service
│   │   │   - Schema creation
│   │   │   - Multi-tenancy setup
│   │   │   - Data insertion
│   │   │   - BM25 search
│   │   │   - fetchAllObjects
│   │   │
│   │   └── weaviate-setup.ts      # Initialization
│   │       - Creates schema
│   │       - Inserts sample data
│   │
│   ├── llm/
│   │   └── gemini-client.ts       # Gemini LLM client
│   │       - createGeminiModel()      (main model)
│   │       - createGeminiModelForRouting()  (routing model)
│   │
│   ├── tools/
│   │   └── chartjs-tool.ts        # Chart.js tool
│   │       - generate_chartjs_config tool
│   │       - Creates Chart.js configurations
│   │
│   ├── api-server.ts              # Express API server
│   │   - GET /health
│   │   - POST /chat
│   │   - POST /rag
│   │
│   └── index.ts                   # CLI test runner
│
├── docker-compose.yml             # Weaviate container
├── package.json                   # Dependencies
├── tsconfig.json                  # TypeScript config
└── .env                           # Environment variables
```

---

## 🔧 Configuration Files

### `.env`
```bash
GOOGLE_API_KEY=your_api_key_here
WEAVIATE_URL=http://localhost:8080
PORT=3000
GEMINI_MODEL=gemini-2.5-flash  # optional override
```

### `docker-compose.yml`
```yaml
services:
  weaviate:
    image: semitechnologies/weaviate:1.24.0
    ports:
      - "8080:8080"
    environment:
      AUTHENTICATION_ANONYMOUS_ACCESS_ENABLED: 'true'
      DEFAULT_VECTORIZER_MODULE: 'none'  # No embeddings
    volumes:
      - weaviate_data:/var/lib/weaviate
```

### `package.json` (Key Dependencies)
```json
{
  "dependencies": {
    "@langchain/core": "^0.3.0",
    "@langchain/google-genai": "^0.1.0",
    "@langchain/langgraph": "^0.2.16",
    "express": "^4.18.2",
    "weaviate-ts-client": "^2.2.0",
    "zod": "^3.23.0"
  }
}
```

---

## 🎯 Key Concepts Explained

### 1. Multi-Tenancy
- **Purpose**: Data isolation for different clients/organizations
- **Implementation**: Each Weaviate query specifies `tenantId`
- **Example**: 
  - Tenant1 has: file_001, file_002, file_003
  - Tenant2 has: (different data, isolated)

### 2. LangGraph State Management
- **Channels**: Define state properties (query, answer, fileIds, etc.)
- **Nodes**: Functions that process state (analyze, execute, generate)
- **Edges**: Routes between nodes (conditional or direct)
- **Compilation**: Graph is compiled to executable workflow

### 3. Tool Execution Strategies
- **Sequential**: Chart → RAG (when both needed)
- **Single**: Only Chart OR only RAG
- **Parallel**: Could be implemented (not in current version)

### 4. Response Aggregation
All tool outputs are collected in `references`:
- `fileIds`: From RAG agent (tracks source documents)
- `chartConfig`: From Chart.js tool (ready to use in frontend)

---

## 🧪 Testing Examples

### Test 1: Pure RAG
```bash
POST /chat
{
  "query": "What is LangGraph?",
  "tenantId": "tenant1"
}

Expected:
- answer: Contains explanation
- references.fileIds: ["file_001"]
- No chartConfig
```

### Test 2: Pure Chart
```bash
POST /chat
{
  "query": "Create a bar chart with data [10, 20, 30]",
  "tenantId": "tenant1"
}

Expected:
- answer: Mentions chart creation
- references.chartConfig: Full Chart.js config
- No fileIds
```

### Test 3: Combined
```bash
POST /chat
{
  "query": "Show me a chart about machine learning and explain it",
  "tenantId": "tenant1"
}

Expected:
- answer: Combines both
- references.fileIds: [...]
- references.chartConfig: {...}
```

### Test 4: Direct Answer
```bash
POST /chat
{
  "query": "Hello, how are you?",
  "tenantId": "tenant1"
}

Expected:
- answer: Direct LLM response
- references: Empty or minimal
```

---

## 🔍 Error Handling

### Graceful Degradation
- If RAG fails → Still returns fileIds from retrieval
- If Chart fails → Continues without chart
- If LLM fails → Returns error message but doesn't crash

### Error Response Format
```json
{
  "error": "Error type",
  "message": "Detailed error message"
}
```

---

## 📝 Summary

**System Flow**:
```
User Query
  ↓
API Server (/chat)
  ↓
Delegating Agent (analyzes & routes)
  ↓
  ├─→ Chart Tool (if needed)
  ├─→ RAG Agent (if needed)
  └─→ Direct LLM (if simple)
  ↓
Final Answer Generation
  ↓
Response with references
```

**Key Features**:
✅ Multi-tenant Weaviate database  
✅ Hierarchical agent routing  
✅ RAG with fileId tracking  
✅ Chart.js generation  
✅ Simultaneous tool execution  
✅ Comprehensive error handling  
✅ RESTful API interface  

This architecture allows for:
- **Scalability**: Multi-tenancy supports multiple clients
- **Flexibility**: Agents can route to different tools
- **Traceability**: fileIds track source documents
- **Extensibility**: Easy to add new tools/agents

