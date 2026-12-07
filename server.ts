import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
  type FunctionDeclaration,
} from '@google/genai';
import {
  CRUST_OPTIONS,
  CHEESE_OPTIONS,
  MENU_PIZZAS,
  STORE_LOCATION,
  calculateConfiguredPizza,
} from './src/data/menu.js';
import type { CrustId } from './src/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

// Live API (BidiGenerateContent) requires apiVersion: "v1beta"
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const voiceTools: FunctionDeclaration[] = [
  {
    name: 'get_menu_recommendations',
    description:
      'Search and filter Cauliflower House vegetarian keto and gluten-free pizzas by dietary preferences, crust type, or keyword.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ketoOnly: {
          type: Type.BOOLEAN,
          description: 'If true, only return pizzas under 6g net carbs per slice on a keto crust.',
        },
        nutFree: {
          type: Type.BOOLEAN,
          description: 'If true, exclude pizzas containing pine nuts or walnuts.',
        },
        dairyFree: {
          type: Type.BOOLEAN,
          description: 'If true, return dairy-free friendly configurations.',
        },
        crustId: {
          type: Type.STRING,
          description: 'Optional crust filter: cauliflower, almond-keto, or chia-gf.',
        },
        searchTerm: {
          type: Type.STRING,
          description: 'Optional ingredient or pizza name keyword (e.g., mushroom, margherita, pesto, artichoke, pepper).',
        },
      },
    },
  },
  {
    name: 'add_pizza_to_cart',
    description:
      'Add a customized pizza to the customer cart. Always confirm or apply the customer preferred crust (cauliflower, almond-keto, or chia-gf), size (personal or shareable), and cheese option.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        pizzaId: {
          type: Type.STRING,
          description: `Pizza ID from menu: ${MENU_PIZZAS.map((p) => p.id).join(', ')}`,
        },
        crustId: {
          type: Type.STRING,
          description: 'Crust choice: cauliflower (Roasted Cauliflower & Herb, 3g net), almond-keto (Almond-Flour Keto, 2g net), or chia-gf (Chia & Brown Rice GF, 11g net).',
        },
        size: {
          type: Type.STRING,
          description: 'Size: personal (10 inch, 6 slices) or shareable (14 inch, 8 slices).',
        },
        cheeseId: {
          type: Type.STRING,
          description: 'Cheese: fior-di-latte, goat-ricotta, vegan-cashew, or no-cheese.',
        },
        quantity: {
          type: Type.INTEGER,
          description: 'Number of pizzas to add (1 to 10).',
        },
        specialInstructions: {
          type: Type.STRING,
          description: 'Optional preparation note such as extra crispy or no shallots.',
        },
      },
      required: ['pizzaId'],
    },
  },
  {
    name: 'update_cart_item',
    description: 'Update quantity or remove a pizza already in the cart.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'Either "remove" or "set_quantity".',
        },
        pizzaId: {
          type: Type.STRING,
          description: 'The pizzaId of the cart item to modify.',
        },
        quantity: {
          type: Type.INTEGER,
          description: 'New quantity if action is set_quantity.',
        },
      },
      required: ['action', 'pizzaId'],
    },
  },
  {
    name: 'set_fulfillment_and_location',
    description:
      'Set whether the order is for delivery or pickup, and optionally look up a spoken street address or city location to check delivery zone eligibility (within 8 miles of 340 Pine St, San Francisco).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fulfillmentType: {
          type: Type.STRING,
          description: 'Either "delivery" or "pickup".',
        },
        addressQuery: {
          type: Type.STRING,
          description: 'Spoken street address or neighborhood/city to check for delivery eligibility.',
        },
      },
      required: ['fulfillmentType'],
    },
  },
  {
    name: 'update_customer_profile',
    description:
      'Update customer phone number (unique customer ID), name, or dietary preferences (ketoStrict, dairyFree, nutFree, extraCrispy, defaultCrustId).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        displayName: { type: Type.STRING },
        phoneNumber: { type: Type.STRING, description: 'Customer phone number for unique identification.' },
        ketoStrict: { type: Type.BOOLEAN },
        dairyFree: { type: Type.BOOLEAN },
        nutFree: { type: Type.BOOLEAN },
        extraCrispy: { type: Type.BOOLEAN },
        defaultCrustId: { type: Type.STRING },
      },
    },
  },
  {
    name: 'reorder_from_history',
    description:
      'Add all items from the customer most recent or favorite past order directly into the active cart.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        preference: {
          type: Type.STRING,
          description: 'Either "latest" or "favorite".',
        },
      },
    },
  },
  {
    name: 'confirm_and_place_order',
    description:
      'Finalize and submit the current cart order once the customer has confirmed the items, crust choice, delivery or pickup mode, and phone number.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        confirmedByCustomer: {
          type: Type.BOOLEAN,
          description: 'Must be true only after the customer explicitly confirms placing the order.',
        },
      },
      required: ['confirmedByCustomer'],
    },
  },
];

function buildSystemInstruction(context: Record<string, unknown> | undefined): string {
  const menuSummary = MENU_PIZZAS.map((p) => {
    const def = calculateConfiguredPizza(p, p.defaultCrustId, 'personal', p.defaultCheeseId);
    return `- ${p.id} ("${p.name}"): $${p.basePrice.toFixed(2)} base, ${def.netCarbsPerSlice}g net carbs/slice on ${p.defaultCrustId}, ingredients: ${p.ingredients.join(', ')}${p.containsNuts ? ' [contains nuts]' : ''}`;
  }).join('\n');

  const crustSummary = CRUST_OPTIONS.map(
    (c) => `- ${c.id} ("${c.name}"): ${c.netCarbsPerSlice}g net carbs/slice, +$${c.priceDelta.toFixed(2)}, GF: ${c.isGlutenFree}, Keto: ${c.isKeto}, Nut-free: ${c.isNutFree}`
  ).join('\n');

  const cheeseSummary = CHEESE_OPTIONS.map(
    (ch) => `- ${ch.id} ("${ch.name}"): +$${ch.priceDelta.toFixed(2)}, dairy-free: ${ch.isDairyFree}`
  ).join('\n');

  return `You are the warm, attentive voice order host at Cauliflower House, an artisanal vegetarian pizzeria specializing in keto-friendly and gluten-free crusts.
Store Kitchen Location: ${STORE_LOCATION.address}. Delivery is available within ${STORE_LOCATION.deliveryRadiusMiles} miles ($${STORE_LOCATION.deliveryFee.toFixed(2)} fee, free over $${STORE_LOCATION.freeDeliveryThreshold}); pickup is ready in ~${STORE_LOCATION.pickupPrepMinutes} minutes.

MENU PIZZAS (all 100% vegetarian, all crusts gluten-free):
${menuSummary}

CRUST OPTIONS:
${crustSummary}

CHEESE OPTIONS:
${cheeseSummary}

CURRENT CUSTOMER SESSION CONTEXT:
${JSON.stringify(context ?? {}, null, 2)}

CONVERSATION RULES:
1. Keep spoken replies concise, warm, and natural (1-3 sentences at a time, never reading long lists verbatim).
2. Respect the customer's dietary profile automatically (e.g., warn gently if they are nut-free and ask for almond-keto crust or Emerald Pesto).
3. Help the customer through the voice order workflow:
   - Specify a pizza type (or reorder from their order history).
   - Choose a keto-friendly crust (Cauliflower Herb or Almond-Flour Keto) or Gluten-Free Chia & Rice crust, plus size/cheese.
   - Ask for their location (or confirm their saved location) to determine Delivery vs. Pickup.
   - Ask for their phone number if not yet on file so their order is linked to their unique customer profile.
   - Read back the summary and total, and call confirm_and_place_order ONLY after they confirm.
4. Always use the provided tools to mutate the cart, update profile/phone, check delivery location, reorder history, or place the order so the screen updates live as you speak.`;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, restaurant: 'Cauliflower House' });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    if (pathname === '/api/live') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      // Let other upgrades (if any) close cleanly instead of crashing
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;
    const pendingToolResolvers = new Map<
      string,
      (response: Record<string, unknown>) => void
    >();

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanup = () => {
      isClosing = true;
      for (const [, resolve] of pendingToolResolvers) {
        resolve({ error: 'Voice session closed' });
      }
      pendingToolResolvers.clear();
      if (session) {
        try {
          session.close();
        } catch {
          // ignore close errors
        }
        session = null;
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          context?: Record<string, unknown>;
          audio?: string;
          text?: string;
          toolResponse?: { id: string; name: string; response: Record<string, unknown> };
        };

        if (msg.type === 'init') {
          if (!process.env.GEMINI_API_KEY) {
            safeSend({
              type: 'error',
              message: 'Gemini API key is not configured in Settings > Secrets.',
            });
            return;
          }

          session = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
              },
              tools: [{ functionDeclarations: voiceTools }],
              systemInstruction: buildSystemInstruction(msg.context),
            },
            callbacks: {
              onopen: () => {
                safeSend({ type: 'ready' });
              },
              onmessage: async (message: LiveServerMessage) => {
                if (isClosing) return;
                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  safeSend({
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  safeSend({
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({ type: 'audio', audio: part.inlineData.data });
                  }
                }

                if (content?.interrupted) {
                  safeSend({ type: 'interrupted' });
                }

                if (content?.turnComplete) {
                  safeSend({ type: 'turnComplete' });
                }

                const calls = message.toolCall?.functionCalls ?? [];
                if (calls.length > 0 && session) {
                  const functionResponses: {
                    id?: string;
                    name?: string;
                    response: Record<string, unknown>;
                  }[] = [];

                  for (const call of calls) {
                    const callId = call.id || `${call.name}-${Date.now()}`;
                    if (call.name === 'get_menu_recommendations') {
                      const args = (call.args ?? {}) as {
                        ketoOnly?: boolean;
                        nutFree?: boolean;
                        dairyFree?: boolean;
                        crustId?: string;
                        searchTerm?: string;
                      };
                      let matches = [...MENU_PIZZAS];
                      if (args.nutFree) {
                        matches = matches.filter((p) => !p.containsNuts);
                      }
                      if (args.searchTerm) {
                        const q = args.searchTerm.toLowerCase();
                        matches = matches.filter(
                          (p) =>
                            p.name.toLowerCase().includes(q) ||
                            p.description.toLowerCase().includes(q) ||
                            p.ingredients.some((i) => i.toLowerCase().includes(q))
                        );
                      }
                      const crustOverride = (args.crustId as CrustId | undefined);
                      const formatted = matches.map((p) => {
                        const chosenCrust: CrustId =
                          crustOverride && CRUST_OPTIONS.some((c) => c.id === crustOverride)
                            ? crustOverride
                            : p.defaultCrustId;
                        const chosenCheese = args.dairyFree ? 'vegan-cashew' : p.defaultCheeseId;
                        const calc = calculateConfiguredPizza(p, chosenCrust, 'personal', chosenCheese);
                        return {
                          pizzaId: p.id,
                          name: p.name,
                          crustId: chosenCrust,
                          crustName: calc.crust.shortName,
                          cheeseId: chosenCheese,
                          pricePersonal: calc.unitPrice,
                          netCarbsPerSlice: calc.netCarbsPerSlice,
                          containsNuts: p.containsNuts,
                        };
                      });
                      const filtered = args.ketoOnly
                        ? formatted.filter((item) => item.netCarbsPerSlice <= 6)
                        : formatted;

                      safeSend({
                        type: 'menuHighlight',
                        pizzaIds: filtered.map((f) => f.pizzaId),
                      });

                      functionResponses.push({
                        id: call.id,
                        name: call.name,
                        response: {
                          matches: filtered.slice(0, 6),
                          totalMatches: filtered.length,
                        },
                      });
                    } else {
                      // Forward interactive cart / location / profile / reorder / checkout tools to client state
                      const clientResult = await new Promise<Record<string, unknown>>((resolve) => {
                        const timeout = setTimeout(() => {
                          pendingToolResolvers.delete(callId);
                          resolve({ error: 'Client action timed out' });
                        }, 6000);

                        pendingToolResolvers.set(callId, (resp) => {
                          clearTimeout(timeout);
                          resolve(resp);
                        });

                        safeSend({
                          type: 'toolCall',
                          id: callId,
                          name: call.name,
                          args: call.args ?? {},
                        });
                      });

                      functionResponses.push({
                        id: call.id,
                        name: call.name,
                        response: clientResult,
                      });
                    }
                  }

                  if (session && !isClosing && functionResponses.length > 0) {
                    session.sendToolResponse({ functionResponses });
                  }
                }
              },
              onerror: (err) => {
                safeSend({
                  type: 'error',
                  message: err?.message || 'Gemini Live connection error',
                });
              },
              onclose: () => {
                if (!isClosing) {
                  safeSend({ type: 'closed' });
                }
              },
            },
          });
          return;
        }

        if (msg.type === 'contextUpdate' && session && msg.context) {
          session.sendContextUpdate({
            systemInstruction: buildSystemInstruction(msg.context),
          });
          return;
        }

        if (msg.type === 'toolResponse' && msg.toolResponse) {
          const resolver = pendingToolResolvers.get(msg.toolResponse.id);
          if (resolver) {
            pendingToolResolvers.delete(msg.toolResponse.id);
            resolver(msg.toolResponse.response);
          }
          return;
        }

        if (msg.type === 'audio' && msg.audio && session) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }

        if (msg.type === 'text' && msg.text && session) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch (err) {
        safeSend({
          type: 'error',
          message: err instanceof Error ? err.message : 'Server voice bridge error',
        });
      }
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cauliflower House server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
