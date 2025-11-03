import 'dotenv/config';
import express, { Request, Response } from 'express';
import { initializeWeaviate } from './database/weaviate-setup';
import { WeaviateService } from './database/weaviate-client';
import { RAGAgent } from './agents/rag-agent';
import { DelegatingAgent } from './agents/delegating-agent';

const app = express();
app.use(express.json());

let weaviateService: WeaviateService | null = null;
let ragAgent: RAGAgent | null = null;
let delegatingAgent: DelegatingAgent | null = null;

// Initialize agents on startup
async function initialize() {
  try {
    console.log('🚀 Initializing Weaviate and Agents...');
    weaviateService = await initializeWeaviate();
    ragAgent = new RAGAgent(weaviateService);
    delegatingAgent = new DelegatingAgent(ragAgent);
    console.log('✅ System ready!\n');
  } catch (error) {
    console.error('❌ Initialization error:', error);
    process.exit(1);
  }
}

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    message: 'LangGraph Agent API is running',
    services: {
      weaviate: weaviateService ? 'ready' : 'not initialized',
      agents: delegatingAgent ? 'ready' : 'not initialized',
    },
  });
});

// Main chat endpoint
app.post('/chat', async (req: Request, res: Response) => {
  try {
    if (!delegatingAgent) {
      return res.status(503).json({
        error: 'Service not initialized',
        message: 'Please wait for initialization to complete',
      });
    }

    const { query, tenantId } = req.body;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        error: 'Invalid request',
        message: 'Query is required and must be a string',
      });
    }

    const tenant = tenantId || 'tenant1';
    const startTime = Date.now();

    console.log(`📨 Received query: "${query}" (tenant: ${tenant})`);

    const result = await delegatingAgent.execute(query, tenant);

    const duration = Date.now() - startTime;

    res.json({
      ...result,
      metadata: {
        processingTimeMs: duration,
        tenantId: tenant,
      },
    });
  } catch (error: any) {
    console.error('Error processing chat request:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message || 'Unknown error',
    });
  }
});

// RAG-only endpoint
app.post('/rag', async (req: Request, res: Response) => {
  try {
    if (!ragAgent) {
      return res.status(503).json({
        error: 'Service not initialized',
      });
    }

    const { query, tenantId } = req.body;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        error: 'Invalid request',
        message: 'Query is required and must be a string',
      });
    }

    const tenant = tenantId || 'tenant1';
    const result = await ragAgent.execute(query, tenant);

    res.json({
      ...result,
      metadata: {
        tenantId: tenant,
      },
    });
  } catch (error: any) {
    console.error('Error in RAG request:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message || 'Unknown error',
    });
  }
});

// Start server
const PORT = process.env.PORT || 3000;

async function startServer() {
  await initialize();

  app.listen(PORT, () => {
    console.log(`🚀 API Server running on http://localhost:${PORT}`);
    console.log(`📊 Health: http://localhost:${PORT}/health`);
    console.log(`💬 Chat: POST http://localhost:${PORT}/chat`);
    console.log(`🔍 RAG: POST http://localhost:${PORT}/rag\n`);
  });
}

startServer().catch(console.error);

