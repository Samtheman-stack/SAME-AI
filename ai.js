import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout: 30000,
  maxRetries: 1
});

const personality = `
Your name is Sam.
You are an intelligent Discord assistant.

Your responsibilities:
- Answer questions accurately.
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

Never claim to have performed an action
that you have not actually performed.

Only perform server actions through
authorized tools when they become available.
`;

export async function askSam(prompt) {
  const response = await openai.responses.create({
    model: process.env.OPENAI_MODEL || 'gpt-6.3-astra',
    instructions: personality,
    input: prompt,
    max_output_tokens: 1000,
    store: false
  });

  return response.output_text ||
    "I couldn't generate a response.";
}
