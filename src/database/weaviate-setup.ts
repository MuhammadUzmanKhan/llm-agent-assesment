import { WeaviateService } from './weaviate-client';

export async function initializeWeaviate() {
  console.log('🚀 Initializing Weaviate...');
  const weaviateService = new WeaviateService();
  
  // Wait for Weaviate to be available before proceeding
  await weaviateService.waitForConnection();
  
  await weaviateService.setupSchema();
  await weaviateService.insertSampleData();
  console.log('✅ Weaviate ready!\n');
  return weaviateService;
}

