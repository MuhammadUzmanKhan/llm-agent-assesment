import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

// Try different model names - one should work with free tier API key
function getModelName(): string | undefined {
  // Try in order: user preference, then common working models
  const userModel = process.env.GEMINI_MODEL;
  if (userModel && userModel.trim() !== '') {
    return userModel;
  }
  
  // Use gemini-2.5-flash which is available in free tier (verified via API)
  // This model supports up to 1 million tokens and is stable
  return 'gemini-2.5-flash';
}

export function createGeminiModel() {
  if (!process.env.GOOGLE_API_KEY) {
    throw new Error('GOOGLE_API_KEY not found in environment variables');
  }

  const modelName = getModelName();
  const config: any = {
    apiKey: process.env.GOOGLE_API_KEY,
    temperature: 0.7,
    maxOutputTokens: 2048,
  };
  
  // Only add modelName if we have one
  if (modelName) {
    config.modelName = modelName;
  }
  
  return new ChatGoogleGenerativeAI(config);
}

export function createGeminiModelForRouting() {
  const modelName = getModelName();
  const config: any = {
    apiKey: process.env.GOOGLE_API_KEY!,
    temperature: 0.2,
    maxOutputTokens: 1024,
  };
  
  if (modelName) {
    config.modelName = modelName;
  }
  
  return new ChatGoogleGenerativeAI(config);
}

