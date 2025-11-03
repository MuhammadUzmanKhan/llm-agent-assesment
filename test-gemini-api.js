// Quick test to check which Gemini models work with your API key
require('dotenv').config();

async function testModels() {
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const apiKey = process.env.GOOGLE_API_KEY;
  
  if (!apiKey) {
    console.error('GOOGLE_API_KEY not found');
    return;
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const modelsToTest = [
    'gemini-pro',
    'gemini-1.5-flash',
    'gemini-1.5-pro',
    'gemini-1.0-pro',
  ];

  console.log('Testing available models...\n');

  for (const modelName of modelsToTest) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent('Hello');
      const response = await result.response;
      console.log(`✅ ${modelName} - WORKS`);
      break; // Found working model
    } catch (error) {
      if (error.message.includes('404')) {
        console.log(`❌ ${modelName} - Not found (404)`);
      } else if (error.message.includes('403')) {
        console.log(`⚠️  ${modelName} - Access denied (403)`);
      } else {
        console.log(`❌ ${modelName} - Error: ${error.message.substring(0, 50)}`);
      }
    }
  }
}

testModels();

