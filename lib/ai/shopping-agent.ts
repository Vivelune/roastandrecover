import OpenAI from "openai";
import { searchProducts, productSearchSchema } from "./tools/search-products";
import { getMyOrders, getMyOrdersSchema } from "./tools/get-my-orders";

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY!,
  baseURL: "https://api.groq.com/openai/v1",
});

interface ShoppingAgentOptions {
  userId: string | null;
}

export function createShoppingAgent({ userId }: ShoppingAgentOptions) {
  const isAuthenticated = !!userId;

  const baseInstructions = `You are a friendly shopping assistant for Roast&Recover...`;
  const instructions = isAuthenticated
    ? baseInstructions + `\n\n## Orders\nUse getMyOrders to check order history.`
    : baseInstructions + `\n\n## Orders\nUser not signed in. Ask them to sign in.`;

  // OpenAI-compatible tool definitions
  const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
    {
      type: "function",
      function: {
        name: "searchProducts",
        description: "Search for products in the collection.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Search term" },
            category: {
              type: ["string", "null"],   // key change: accept string or null
              enum: [
                "gifting-editions",
                "ritual-objects",
                "titanium-collection",
                "tea-ceremony",
                "coffee-ritual",
                null,                      // enum also needs to include null
              ],
            },
          },
        },
      },
    },
  ];

  if (isAuthenticated) {
    tools.push({
      type: "function",
      function: {
        name: "getMyOrders",
        description: "Retrieve order history for the current user.",
        parameters: {
          type: "object",
          properties: {
            status: {
              type: ["string", "null"],
              enum: ["paid", "shipped", "delivered", "cancelled", null],
            },
          },
        },
      },
    });
  }

  async function execute(messages: any[]) {
    const chatMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: instructions },
      ...messages.map((m) => ({
        role: m.role === "user" ? ("user" as const) : ("assistant" as const),
        content: m.content || "",
      })),
    ];
  
    try {
      // First call: let the model decide whether to invoke a tool
      const response = await client.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages: chatMessages,
        tools,
        tool_choice: "auto",
      });
  
      const assistantMessage = response.choices[0].message;
      const toolCalls = assistantMessage.tool_calls;
  
      // No tool call: return the model's direct answer
      if (!toolCalls || toolCalls.length === 0) {
        return assistantMessage.content || "";
      }
  
      // Append the assistant message containing tool_calls to the conversation history
      chatMessages.push(assistantMessage);
  
      // Execute each tool call and append the result to the conversation history
      for (const toolCall of toolCalls) {
        if (toolCall.type !== "function") continue;
  
        const functionName = toolCall.function.name;
        const args = JSON.parse(toolCall.function.arguments);
        let functionData;
  
        if (functionName === "searchProducts") {
          const parsed = productSearchSchema.parse(args);
          functionData = await searchProducts(parsed);
        } else if (functionName === "getMyOrders" && isAuthenticated) {
          const parsed = getMyOrdersSchema.parse(args);
          functionData = await getMyOrders(userId, parsed);
        }
  
        chatMessages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(functionData),
        });
      }
  
      // Second call: let the model generate the final answer based on tool results
      // Key: do NOT pass tools, and add a system hint telling it not to call tools
      const finalResponse = await client.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages: [
          ...chatMessages,
          {
            role: "system",
            content:
              "You have already received the tool results. Now answer the user's question directly in natural language. Do NOT call any tools.",
          },
        ],
        // Do not pass tools parameter at all
      });
  
      return finalResponse.choices[0].message.content || "";
    } catch (error) {
      console.error("Chat error:", error);
      throw error;
    }
  }

  return { execute };
}