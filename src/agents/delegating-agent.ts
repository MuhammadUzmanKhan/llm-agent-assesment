import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { RAGAgent } from './rag-agent';
import { createChartJSTool } from '../tools/chartjs-tool';
import { createGeminiModel, createGeminiModelForRouting } from '../llm/gemini-client';

interface DelegatingState {
  query: string;
  tenant: string;
  needsChart: boolean;
  needsRAG: boolean;
  chartResult?: string;
  ragAnswer?: string;
  ragFileIds?: string[];
  finalAnswer?: string;
}

export interface AgentResponse {
  answer: string;
  references?: {
    fileIds?: string[];
    chartConfig?: any;
  };
}

export class DelegatingAgent {
  private graph: any;
  private ragAgent: RAGAgent;
  private chartTool: any;
  private llm: any;
  private routingLLM: any;

  constructor(ragAgent: RAGAgent) {
    this.ragAgent = ragAgent;
    this.chartTool = createChartJSTool();
    this.llm = createGeminiModel();
    this.routingLLM = createGeminiModelForRouting();
    this.graph = this.createGraph();
  }

  private createGraph() {
    // Define state annotation inline
    const stateAnnotation = Annotation.Root({
      query: Annotation<string>,
      tenant: Annotation<string>,
      needsChart: Annotation<boolean>,
      needsRAG: Annotation<boolean>,
      chartResult: Annotation<string>,
      ragAnswer: Annotation<string>,
      ragFileIds: Annotation<string[]>,
      finalAnswer: Annotation<string>,
    });

    const workflow = new StateGraph(stateAnnotation);

    workflow.addNode('analyze', this.analyzeQuery.bind(this));
    workflow.addNode('execute_chart', this.executeChart.bind(this));
    workflow.addNode('execute_rag', this.executeRAG.bind(this));
    workflow.addNode('generate_final', this.generateFinalAnswer.bind(this));

    workflow.addEdge(START as any, 'analyze' as any);

    workflow.addConditionalEdges(
      'analyze' as any,
      this.routeAfterAnalysis.bind(this),
      {
        chart_only: 'execute_chart',
        rag_only: 'execute_rag',
        both: 'execute_chart',
        direct: 'generate_final',
      } as any
    );

    workflow.addConditionalEdges(
      'execute_chart' as any,
      (state: any) => (state.needsRAG ? 'needs_rag' : 'final'),
      {
        needs_rag: 'execute_rag',
        final: 'generate_final',
      } as any
    );

    workflow.addEdge('execute_rag' as any, 'generate_final' as any);
    workflow.addEdge('generate_final' as any, END as any);

    return workflow.compile();
  }

  private async analyzeQuery(state: DelegatingState): Promise<Partial<DelegatingState>> {
    try {
      const messages = [
        new SystemMessage(
          `Analyze the user's query and determine what actions are needed.
Respond with a JSON object containing "needsChart" (boolean) and "needsRAG" (boolean).
- needsChart: true if query asks for charts, graphs, visualizations, plotting, or data display
- needsRAG: true if query asks about information, knowledge, facts, or questions that might be in knowledge base
- Set both to true if query needs both charting and information retrieval
- Set both to false if query can be answered directly without tools`
        ),
        new HumanMessage(state.query),
      ];

      const response = await this.routingLLM.invoke(messages);
      const content = typeof response.content === 'string' ? response.content : String(response.content);

      let analysis:any;
      try {
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          analysis = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found');
        }
      } catch {
        // Fallback keyword-based analysis
        const queryLower = state.query.toLowerCase();
        analysis = {
          needsChart: /chart|graph|plot|visualize|visualization|data.*show|display.*data|create.*chart/i.test(queryLower),
          needsRAG: /what|how|explain|tell.*about|information|knowledge|question|define/i.test(queryLower),
        };
      }

      return {
        needsChart: analysis.needsChart || false,
        needsRAG: analysis.needsRAG || false,
      };
    } catch (error) {
      console.error('Error analyzing query:', error);
      const queryLower = state.query.toLowerCase();
      return {
        needsChart: /chart|graph|plot|visualize/i.test(queryLower),
        needsRAG: true,
      };
    }
  }

  private routeAfterAnalysis(state: DelegatingState): string {
    if (state.needsChart && state.needsRAG) {
      return 'both';
    } else if (state.needsChart) {
      return 'chart_only';
    } else if (state.needsRAG) {
      return 'rag_only';
    } else {
      return 'direct';
    }
  }

  private async executeChart(state: DelegatingState): Promise<Partial<DelegatingState>> {
    if (!state.needsChart) {
      return {};
    }

    try {
      // Extract chart parameters from query using LLM
      const extractMessages = [
        new SystemMessage(
          `Extract chart parameters from the user query. Return JSON with:
- chartType: one of "bar", "line", "pie", "doughnut"
- data: array of numbers (default to [10, 20, 30, 40, 50] if not specified)
- labels: array of strings (optional)`
        ),
        new HumanMessage(state.query),
      ];

      const extractResponse = await this.routingLLM.invoke(extractMessages);
      const extractContent = typeof extractResponse.content === 'string' 
        ? extractResponse.content 
        : String(extractResponse.content);

      let chartParams;
      try {
        const jsonMatch = extractContent.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          chartParams = JSON.parse(jsonMatch[0]);
        } else {
          chartParams = { chartType: 'bar', data: [10, 20, 30, 40, 50] };
        }
      } catch {
        chartParams = { chartType: 'bar', data: [10, 20, 30, 40, 50] };
      }

      const result = await this.chartTool.invoke(chartParams);
      const chartData = JSON.parse(result);

      return {
        chartResult: JSON.stringify(chartData.chartConfig),
      };
    } catch (error) {
      console.error('Error executing chart tool:', error);
      return {};
    }
  }

  private async executeRAG(state: DelegatingState): Promise<Partial<DelegatingState>> {
    if (!state.needsRAG) {
      return {};
    }

    try {
      const ragResult = await this.ragAgent.execute(state.query, state.tenant || 'tenant1');
      return {
        ragAnswer: ragResult.answer,
        ragFileIds: ragResult.fileIds,
      };
    } catch (error) {
      console.error('Error executing RAG agent:', error);
      return {
        ragAnswer: 'Unable to retrieve information from knowledge base.',
        ragFileIds: [],
      };
    }
  }

  private async generateFinalAnswer(state: DelegatingState): Promise<Partial<DelegatingState>> {
    try {
      let prompt = `Answer the user's query: "${state.query}"\n\n`;

      if (state.ragAnswer) {
        prompt += `Information from knowledge base:\n${state.ragAnswer}\n\n`;
      }

      if (state.chartResult) {
        prompt += `A chart configuration has been generated for this request.\n\n`;
      }

      if (!state.ragAnswer && !state.chartResult) {
        prompt += `Answer the query directly.`;
      } else {
        prompt += `Provide a comprehensive answer. If you used information from the knowledge base, acknowledge it. If a chart was generated, mention that a chart configuration is available.`;
      }

      const messages = [
        new SystemMessage(
          `You are a helpful assistant that provides clear, comprehensive answers to user queries.
Always be honest about the sources of your information.`
        ),
        new HumanMessage(prompt),
      ];

      const response = await this.llm.invoke(messages);
      const finalAnswer = typeof response.content === 'string' 
        ? response.content 
        : String(response.content);

      return {
        finalAnswer,
      };
    } catch (error) {
      console.error('Error generating final answer:', error);
      return {
        finalAnswer: state.ragAnswer || 'I apologize, but I encountered an error processing your request.',
      };
    }
  }

  async execute(query: string, tenant: string = 'tenant1'): Promise<AgentResponse> {
    const result = await this.graph.invoke({
      query,
      tenant,
      needsChart: false,
      needsRAG: false,
    });

    const response: AgentResponse = {
      answer: result.finalAnswer || result.ragAnswer || 'I apologize, but I was unable to generate a response.',
      references: {},
    };

    if (result.ragFileIds && result.ragFileIds.length > 0) {
      response.references!.fileIds = result.ragFileIds;
    }

    if (result.chartResult) {
      try {
        response.references!.chartConfig = JSON.parse(result.chartResult);
      } catch {
        // If parsing fails, include raw result
        response.references!.chartConfig = result.chartResult;
      }
    }

    return response;
  }
}

