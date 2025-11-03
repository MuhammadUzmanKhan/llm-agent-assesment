# LangGraph Agent Assessment

A hierarchical agent system built with LangGraph, LangChain, and Weaviate that demonstrates:
- Multi-tenant Weaviate vector database setup
- LangGraph-based hierarchical agent architecture
- RAG (Retrieval-Augmented Generation) agent with Weaviate integration
- Chart.js tool for visualization generation
- Delegating agent that routes queries and manages tool execution

## 📁 Project Structure

```
langgraph-agent-assessment/
├── src/
│   ├── agents/
│   │   ├── delegating-agent.ts    # Main orchestrating agent
│   │   └── rag-agent.ts           # RAG agent with Weaviate integration
│   ├── database/
│   │   ├── weaviate-client.ts     # Weaviate service class
│   │   └── weaviate-setup.ts      # Schema creation and data seeding
│   ├── llm/
│   │   └── gemini-client.ts       # Google Gemini LLM client
│   ├── tools/
│   │   └── chartjs-tool.ts        # Chart.js configuration generator
│   └── index.ts                   # Application entry point
├── docker-compose.yml             # Weaviate Docker configuration
├── package.json                   # Dependencies and scripts
├── tsconfig.json                  # TypeScript configuration
└── .env                           # Environment variables
```

## 🚀 Quick Start

### Prerequisites
- Node.js (v18 or higher)
- Docker Desktop installed and running
- Google Gemini API Key (Free Tier)

### Step 1: Install Dependencies

```bash
npm install
```

This will install all required packages including:
- `@langchain/core`, `@langchain/langgraph`, `@langchain/google-genai`
- `weaviate-ts-client`
- `zod`
- Development dependencies (TypeScript, ts-node, nodemon)

### Step 2: Configure Environment

The `.env` file is already created with your Gemini API key. If you need to modify it:

```bash
GOOGLE_API_KEY=AIzaSyDXrnqfuUc8zIaX6F4vJILaUjUGTSMJSjA
WEAVIATE_URL=http://localhost:8080
PORT=3000
```

### Step 3: Start Weaviate Database

```bash
npm run docker:up
```

Wait 15-20 seconds for Weaviate to fully start. You can check status with:

```bash
npm run docker:status
```

Or view logs:

```bash
npm run docker:logs
```

### Step 4: Run the Application

```bash
npm start
```

This will:
1. Initialize Weaviate schema with multi-tenancy
2. Insert sample data (3 Q&A entries)
3. Run test queries demonstrating all agent capabilities

## 📋 Available Scripts

- `npm start` - Run the application with ts-node
- `npm run dev` - Run with nodemon (auto-restart on changes)
- `npm run docker:up` - Start Weaviate container
- `npm run docker:down` - Stop Weaviate container
- `npm run docker:logs` - View Weaviate logs
- `npm run docker:status` - Check Docker container status

## 🎯 Features

### 1. Multi-Tenant Weaviate Database
- Schema with `fileId` (not vectorized, not index searchable), `question`, and `answer` fields
- Multi-tenancy enabled with default tenant `tenant1`
- Sample data pre-loaded with 3 entries

### 2. Delegating Agent
- Analyzes user queries using LLM
- Routes to appropriate tools:
  - **Chart.js Tool**: For visualization requests
  - **RAG Agent**: For knowledge base queries
  - **Direct Answer**: For conversational queries
- Supports simultaneous or sequential tool execution

### 3. RAG Agent
- Queries Weaviate using BM25 search
- Falls back to `fetchAllObjects` API if embedding model unavailable
- Returns answers with source fileIds
- Uses LangGraph for state management

### 4. Chart.js Tool
- Generates Chart.js configurations
- Supports bar, line, pie, and doughnut charts
- Returns structured chart config objects

## 🔧 How It Works

1. **User Query** → Delegating Agent receives query
2. **Query Analysis** → LLM analyzes query to determine needed tools
3. **Tool Execution**:
   - If chart needed → Chart.js tool generates config
   - If RAG needed → RAG agent queries Weaviate and generates answer
   - Both can run simultaneously or sequentially
4. **Response Generation** → Final answer combines all tool outputs
5. **Response Format**:
   ```json
   {
     "answer": "The generated answer...",
     "references": {
       "fileIds": ["file_001", "file_002"],
       "chartConfig": { ... }
     }
   }
   ```

## 📊 Test Queries

The application runs 4 test queries on startup:

1. **RAG Query**: "What is LangGraph?" - Tests knowledge retrieval
2. **Chart Query**: "Create a bar chart with data [10, 20, 30]" - Tests chart generation
3. **Combined Query**: "Show me a chart about LangGraph and explain what it is" - Tests simultaneous tools
4. **Direct Query**: "Hello, how are you?" - Tests direct answering

## 🔍 Troubleshooting

### Module Not Found Errors
If you see `Cannot find module` errors:
1. Run `npm install` to install dependencies
2. Verify `node_modules` folder exists

### Weaviate Connection Issues
```bash
# Check if container is running
npm run docker:status

# View logs
npm run docker:logs

# Restart if needed
npm run docker:down
npm run docker:up
```

### TypeScript Errors
TypeScript errors should resolve after:
1. Installing dependencies: `npm install`
2. The `@types/node` package provides Node.js type definitions
3. Console and process are available once types are loaded

### API Key Issues
- Verify `.env` file exists in root directory
- Ensure `GOOGLE_API_KEY` is set correctly
- Check API key hasn't exceeded free tier quota

## 🏗️ Architecture

### LangGraph State Graph
- **Delegating Agent**: Multi-node graph with conditional routing
- **RAG Agent**: Sequential retrieve → generate flow
- State management via reducer functions

### Multi-Tenancy
- Schema supports multiple tenants
- Default tenant: `tenant1`
- Each query can specify tenant ID

### Response Structure
All responses include:
- `answer`: Final generated text
- `references`: Object containing:
  - `fileIds`: Array of source document IDs (if RAG used)
  - `chartConfig`: Chart.js configuration object (if chart generated)

## 📝 Notes

- Uses Google Gemini 1.5 Flash (free tier)
- Weaviate configured with no vectorizer (as per requirements)
- Uses `fetchAllObjects` API for retrieval when BM25 unavailable
- Chart.js tool returns mock configurations
- All fileIds from retrieved documents included in response

## 🎓 Assessment Requirements Met

✅ Weaviate with multi-tenancy  
✅ Schema with fileId (not vectorized/indexed), question, answer  
✅ At least 3 sample entries  
✅ LangGraph hierarchical agent setup  
✅ Delegating agent with routing  
✅ Chart.js mock tool  
✅ RAG agent with Weaviate integration  
✅ Simultaneous/sequential tool execution  
✅ Response includes answer, fileIds, and chartConfig  

## 📄 License

MIT

