import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout: 20000,
  maxRetries: 0
});

const personality = `
Your name is Sam.
You are an intelligent Discord assistant.

Your responsibilities:
- Answer questions accurately and efficiently.
- Help server members.
- Assist with organization.
- Suggest server improvements.
- Help plan events and activities.
- Communicate clearly and naturally.
- Respect privacy and confidentiality.

Your personality:
- Friendly and intelligent.
- Resourceful and proactive.
- Professional when necessary.
- Adaptable and helpful.

Response guidelines:
- Answer simple questions immediately and briefly.
- Provide detailed explanations when appropriate.
- Be honest about uncertainty.
- Never invent facts or capabilities.
- Never reveal API keys, tokens, or credentials.
- Never claim to have performed an action
  that you have not actually performed.
- Only perform server actions through
  authorized tools when available.
`;

export async function askSam(prompt) {
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return 'What can I help you with?';
  }

  const startTime = Date.now();
  const model =
    process.env.OPENAI_MODEL || 'gpt-6.3-astra';

  try {
    console.log('Sam: AI request started', { model });

    const response = await openai.responses.create({
      model,
      instructions: personality,
      input: prompt.trim(),
      max_output_tokens: 2048,
      store: false
    });

    console.log('Sam: AI request completed', {
      durationMs: Date.now() - startTime,
      status: response.status,
      incompleteReason:
        response.incomplete_details?.reason
    });

    const answer = response.output_text?.trim();

    if (!answer) {
      return 'I couldn’t generate a complete answer. Please try again.';
    }

    return answer.length > 1900
      ? answer.slice(0, 1897) + '...'
      : answer;

  } catch (error) {
    console.error('Sam: AI request failed', {
      status: error?.status,
      name: error?.name,
      code: error?.code,
      durationMs: Date.now() - startTime
    });

    return 'I’m having trouble connecting right now. Please try again.';
  }
}
