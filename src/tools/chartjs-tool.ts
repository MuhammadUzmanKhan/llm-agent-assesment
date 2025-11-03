import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';

export const createChartJSTool = (): any => {
  const schema: z.ZodObject<any> = z.object({
    chartType: z.enum(['bar', 'line', 'pie', 'doughnut']).describe('Type of chart'),
    data: z.array(z.number()).describe('Data values'),
    labels: z.array(z.string()).optional().describe('Labels for data points'),
  }) as any;

  return new DynamicStructuredTool({
    name: 'generate_chartjs_config',
    description: 
      'Generates a Chart.js configuration for creating charts. ' +
      'Use this when user asks to create charts, graphs, or visualize data.',
    schema: schema as any,
    func: async ({ chartType, data, labels }) => {
      const chartLabels = labels || data.map((_: number, i: number) => `Item ${i + 1}`);

      const chartConfig = {
        type: chartType,
        data: {
          labels: chartLabels,
          datasets: [{
            label: 'Dataset',
            data: data,
            backgroundColor: [
              'rgba(255, 99, 132, 0.6)',
              'rgba(54, 162, 235, 0.6)',
              'rgba(255, 206, 86, 0.6)',
              'rgba(75, 192, 192, 0.6)',
              'rgba(153, 102, 255, 0.6)',
            ],
            borderColor: [
              'rgba(255, 99, 132, 1)',
              'rgba(54, 162, 235, 1)',
              'rgba(255, 206, 86, 1)',
              'rgba(75, 192, 192, 1)',
              'rgba(153, 102, 255, 1)',
            ],
            borderWidth: 1,
          }],
        },
        options: {
          responsive: true,
          plugins: {
            legend: { position: 'top' },
            title: {
              display: true,
              text: `${chartType.charAt(0).toUpperCase() + chartType.slice(1)} Chart`,
            },
          },
          ...(chartType === 'bar' || chartType === 'line' ? {
            scales: { y: { beginAtZero: true } },
          } : {}),
        },
      };

      console.log(`📊 Generated ${chartType} chart with ${data.length} points`);

      return JSON.stringify({
        success: true,
        chartConfig,
        message: `${chartType} chart configuration created`,
      });
    },
  });
};

