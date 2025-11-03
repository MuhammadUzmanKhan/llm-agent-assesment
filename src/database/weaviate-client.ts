import weaviate, { WeaviateClient } from 'weaviate-ts-client';

export class WeaviateService {
  private client: WeaviateClient;
  private className = 'QADocument';

  constructor() {
    this.client = weaviate.client({
      scheme: 'http',
      host: 'localhost:8080',
    });
  }

  /**
   * Wait for Weaviate to be available with retries
   */
  async waitForConnection(maxRetries: number = 30, delayMs: number = 1000): Promise<void> {
    for (let i = 0; i < maxRetries; i++) {
      try {
        // Try to get schema meta to check if Weaviate is available
        await this.client.misc.metaGetter().do();
        console.log('✅ Connected to Weaviate');
        return;
      } catch (error: any) {
        if (i === 0) {
          console.log('⏳ Waiting for Weaviate to be available...');
        }
        if (i < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, delayMs));
        } else {
          throw new Error(
            `Failed to connect to Weaviate after ${maxRetries} attempts. ` +
            `Please ensure Weaviate is running. You can start it with: docker-compose up -d`
          );
        }
      }
    }
  }

  async setupSchema() {
    try {
      const exists = await this.client.schema
        .classGetter()
        .withClassName(this.className)
        .do()
        .catch(() => null);

      if (exists) {
        console.log('Schema exists, deleting...');
        await this.client.schema.classDeleter().withClassName(this.className).do();
      }

      await this.client.schema
        .classCreator()
        .withClass({
          class: this.className,
          description: 'Q&A documents with multi-tenancy',
          multiTenancyConfig: { enabled: true },
          properties: [
            {
              name: 'fileId',
              dataType: ['text'],
              description: 'File identifier',
              indexSearchable: false,
              indexFilterable: true,
            },
            {
              name: 'question',
              dataType: ['text'],
              description: 'The question being asked',
            },
            {
              name: 'answer',
              dataType: ['text'],
              description: 'The answer to the question',
            },
          ],
          vectorizer: 'none',
        })
        .do();

      console.log('✅ Schema created with multi-tenancy');
      await this.addTenants(['tenant1', 'tenant2']);
      return true;
    } catch (error) {
      console.error('Error setting up schema:', error);
      throw error;
    }
  }

  async addTenants(tenantNames: string[]) {
    try {
      await this.client.schema
        .tenantsCreator(this.className, tenantNames.map(name => ({ name })))
        .do();
      console.log('✅ Tenants added:', tenantNames);
    } catch (error) {
      console.error('Error adding tenants:', error);
    }
  }

  async insertSampleData() {
    const sampleData = [
      {
        fileId: 'file_001',
        question: 'What is LangGraph?',
        answer: 'LangGraph is a library for building stateful, multi-actor applications with LLMs.',
      },
      {
        fileId: 'file_002',
        question: 'How does RAG work?',
        answer: 'RAG combines information retrieval with language generation.',
      },
      {
        fileId: 'file_003',
        question: 'What is Weaviate?',
        answer: 'Weaviate is an open-source vector database.',
      },
    ];

    try {
      // Insert into tenant1
      for (const data of sampleData) {
        await this.client.data
          .creator()
          .withClassName(this.className)
          .withProperties(data)
          .withTenant('tenant1')
          .do();
      }
      console.log('✅ Sample data inserted into tenant1');
      
      // Also insert into tenant2 for multi-tenancy testing
      for (const data of sampleData) {
        await this.client.data
          .creator()
          .withClassName(this.className)
          .withProperties(data)
          .withTenant('tenant2')
          .do();
      }
      console.log('✅ Sample data inserted into tenant2');
    } catch (error) {
      console.error('Error inserting data:', error);
      throw error;
    }
  }

  async searchByQuestion(query: string, tenant: string = 'tenant1') {
    try {
      const result = await this.client.graphql
        .get()
        .withClassName(this.className)
        .withTenant(tenant)
        .withFields('fileId question answer')
        .withBm25({ query, properties: ['question', 'answer'] })
        .withLimit(3)
        .do();

      return result.data.Get[this.className] || [];
    } catch (error) {
      console.error('Error searching:', error);
      return [];
    }
  }

  async fetchAllObjects(tenant: string = 'tenant1') {
    try {
      const result = await this.client.graphql
        .get()
        .withClassName(this.className)
        .withTenant(tenant)
        .withFields('fileId question answer')
        .withLimit(100)
        .do();

      return result.data.Get[this.className] || [];
    } catch (error) {
      return [];
    }
  }
}

