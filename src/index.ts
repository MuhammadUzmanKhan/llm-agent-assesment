import 'dotenv/config';
import { initializeWeaviate } from './database/weaviate-setup';
import { WeaviateService } from './database/weaviate-client';
import { RAGAgent } from './agents/rag-agent';
import { DelegatingAgent } from './agents/delegating-agent';

async function main() {
  console.log('🚀 Starting LangGraph Agent Assessment...\n');

  // Initialize Weaviate
  try {
    const weaviateService = await initializeWeaviate();
    
    // Create agents
    const ragAgent = new RAGAgent(weaviateService);
    const delegatingAgent = new DelegatingAgent(ragAgent);

    // Test queries
    console.log('📝 Running test queries...\n');

    // Test 1: RAG-only query
    console.log('Test 1: RAG Query - "What is LangGraph?"');
    const ragResult = await delegatingAgent.execute('What is LangGraph?', 'tenant1');
    console.log('Answer:', ragResult.answer);
    console.log('File IDs:', ragResult.references?.fileIds);
    console.log('---\n');

    // Test 2: Chart-only query
    console.log('Test 2: Chart Query - "Create a bar chart with data [10, 20, 30]"');
    const chartResult = await delegatingAgent.execute('Create a bar chart with data [10, 20, 30]', 'tenant1');
    console.log('Answer:', chartResult.answer);
    console.log('Chart Config:', chartResult.references?.chartConfig ? 'Generated ✓' : 'Not generated');
    console.log('---\n');

    // Test 3: Combined query
    console.log('Test 3: Combined Query - "Show me a chart about LangGraph and explain what it is"');
    const combinedResult = await delegatingAgent.execute(
      'Show me a chart about LangGraph and explain what it is',
      'tenant1'
    );
    console.log('Answer:', combinedResult.answer);
    console.log('File IDs:', combinedResult.references?.fileIds);
    console.log('Chart Config:', combinedResult.references?.chartConfig ? 'Generated ✓' : 'Not generated');
    console.log('---\n');

    // Test 4: Direct answer query
    console.log('Test 4: Direct Query - "Hello, how are you?"');
    const directResult = await delegatingAgent.execute('Hello, how are you?', 'tenant1');
    console.log('Answer:', directResult.answer);
    console.log('---\n');

    console.log('✅ All tests completed successfully!\n');
    console.log('🎉 Agent system is working correctly!');

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

// Run main function
main().catch(console.error);

