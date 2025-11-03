import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { WeaviateService } from '../database/weaviate-client';
import { createGeminiModel } from '../llm/gemini-client';

interface RAGState {
  query: string;
  tenant: string;
  context?: string;
  fileIds?: string[];
  answer?: string;
}

export class RAGAgent {
  private graph: any;
  private weaviateService: WeaviateService;
  private llm: ReturnType<typeof createGeminiModel>;

  constructor(weaviateService: WeaviateService) {
    this.weaviateService = weaviateService;
    this.llm = createGeminiModel();
    this.graph = this.createGraph();
  }

  private createGraph() {
    // Define state annotation inline
    const stateAnnotation = Annotation.Root({
      query: Annotation<string>,
      tenant: Annotation<string>,
      context: Annotation<string>,
      fileIds: Annotation<string[]>,
      answer: Annotation<string>,
    });

    const workflow = new StateGraph(stateAnnotation);

    workflow.addNode('retrieve', this.retrieveDocuments.bind(this));
    workflow.addNode('generate', this.generateAnswer.bind(this));

    workflow.addEdge(START as any, 'retrieve' as any);
    workflow.addEdge('retrieve' as any, 'generate' as any);
    workflow.addEdge('generate' as any, END as any);

    return workflow.compile();
  }

  private async retrieveDocuments(state: RAGState): Promise<Partial<RAGState>> {
    try {
      // First try BM25 search, if no results, use fetchAllObjects
      let results = await this.weaviateService.searchByQuestion(
        state.query,
        state.tenant || 'tenant1'
      );

      // If no results from BM25, fetch all objects and do simple text matching
      if (results.length === 0) {
        const allObjects = await this.weaviateService.fetchAllObjects(
          state.tenant || 'tenant1'
        );
        
        const queryLower = state.query.toLowerCase();
        const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2);
        
        results = allObjects
          .map((obj: any) => {
            const question = obj.question?.toLowerCase() || '';
            const answer = obj.answer?.toLowerCase() || '';
            let score = 0;
            
            queryWords.forEach(word => {
              if (question.includes(word)) score += 2;
              if (answer.includes(word)) score += 1;
            });
            
            if (question.includes(queryLower) || answer.includes(queryLower)) {
              score += 5;
            }
            
            return { ...obj, score };
          })
          .filter((obj: any) => obj.score > 0)
          .sort((a: any, b: any) => b.score - a.score)
          .slice(0, 3);
      }

      const fileIds = results.map((obj: any) => obj.fileId || obj.properties?.fileId).filter(Boolean);
      const context = results
        .map((obj: any) => {
          const question = obj.question || obj.properties?.question || '';
          const answer = obj.answer || obj.properties?.answer || '';
          return `Question: ${question}\nAnswer: ${answer}`;
        })
        .join('\n\n');

      return {
        context,
        fileIds,
      };
    } catch (error) {
      console.error('Error retrieving documents:', error);
      return {
        context: '',
        fileIds: [],
      };
    }
  }

  private async generateAnswer(state: RAGState): Promise<Partial<RAGState>> {
    try {
      const messages = [
        new SystemMessage(
          `You are a helpful assistant that answers questions based on the provided context.
If the context contains relevant information, use it to provide an accurate answer.
If the context doesn't contain relevant information, say so but try to be helpful.`
        ),
        new HumanMessage(
          `Question: ${state.query}\n\nContext:\n${state.context || 'No context available'}\n\nAnswer:`
        ),
      ];

      const response = await this.llm.invoke(messages);
      const answer = typeof response.content === 'string' ? response.content : String(response.content);

      return {
        answer,
      };
    } catch (error) {
      console.error('Error generating answer:', error);
      return {
        answer: 'I apologize, but I encountered an error while generating an answer.',
      };
    }
  }

  async execute(query: string, tenant: string = 'tenant1'): Promise<{ answer: string; fileIds: string[] }> {
    const result = await this.graph.invoke({
      query,
      tenant,
    });

    return {
      answer: result.answer || 'No answer generated.',
      fileIds: result.fileIds || [],
    };
  }
}

