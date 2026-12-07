import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Volume2 } from 'lucide-react';
import type {
  CartItem,
  CustomerProfile,
  FulfillmentType,
  OrderRecord,
  SavedLocation,
  VoiceTranscriptEntry,
} from '../types';

export interface VoiceToolCallbacks {
  onAddPizzaToCart: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onUpdateCartItem: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onSetFulfillmentAndLocation: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onUpdateCustomerProfile: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onReorderFromHistory: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onConfirmAndPlaceOrder: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onHighlightMenuPizzas: (pizzaIds: string[]) => void;
}

interface VoiceOrderStudioProps {
  profile: CustomerProfile;
  cart: CartItem[];
  orders: OrderRecord[];
  location: SavedLocation | null;
  fulfillmentType: FulfillmentType;
  callbacks: VoiceToolCallbacks;
}

function floatToInt16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64PcmToAudioBuffer(base64: string, ctx: AudioContext): AudioBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  const buffer = ctx.createBuffer(1, float32.length, 24000);
  buffer.getChannelData(0).set(float32);
  return buffer;
}

export function VoiceOrderStudio({
  profile,
  cart,
  orders,
  location,
  fulfillmentType,
  callbacks,
}: VoiceOrderStudioProps) {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'listening' | 'speaking' | 'error'>(
    'idle'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Cauliflower House. Tap Start Voice Order to tell me your cravings, crust preference, or address.',
      timestamp: Date.now(),
    },
  ]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const sessionContextRef = useRef({ profile, cart, orders, location, fulfillmentType });
  sessionContextRef.current = { profile, cart, orders, location, fulfillmentType };

  const appendTranscript = useCallback(
    (role: VoiceTranscriptEntry['role'], text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setTranscripts((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === role && Date.now() - last.timestamp < 3500) {
          const updated = [...prev];
          updated[updated.length - 1] = {
            ...last,
            text: `${last.text} ${cleaned}`.trim(),
            timestamp: Date.now(),
          };
          return updated.slice(-18);
        }
        return [
          ...prev.slice(-17),
          {
            id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role,
            text: cleaned,
            timestamp: Date.now(),
          },
        ];
      });
    },
    []
  );

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const stopSession = useCallback(() => {
    stopPlaybackQueue();
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setMicLevel(0);
    setStatus('idle');
  }, [stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  // Keep connected Gemini Live session synced when cart/profile/location change manually
  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && status !== 'idle') {
      wsRef.current.send(
        JSON.stringify({
          type: 'contextUpdate',
          context: {
            profile: {
              displayName: profile.displayName,
              phoneNumber: profile.phoneNumber,
              dietaryPreferences: profile.dietaryPreferences,
            },
            fulfillmentType,
            savedLocation: location,
            cart,
            recentOrdersCount: orders.length,
          },
        })
      );
    }
  }, [profile, cart, orders.length, location, fulfillmentType, status]);

  const startSession = async () => {
    if (status === 'connecting' || status === 'listening' || status === 'speaking') {
      stopSession();
      return;
    }

    setErrorMessage(null);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            context: sessionContextRef.current,
          })
        );
      };

      ws.onmessage = async (event) => {
        const msg = JSON.parse(event.data) as {
          type: string;
          audio?: string;
          text?: string;
          message?: string;
          pizzaIds?: string[];
          id?: string;
          name?: string;
          args?: Record<string, unknown>;
        };

        if (msg.type === 'ready') {
          setStatus('listening');
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
            const channel = e.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < channel.length; i++) {
              sum += channel[i] * channel[i];
            }
            const rms = Math.sqrt(sum / channel.length);
            setMicLevel(Math.min(1, rms * 8));

            const b64 = floatToInt16Base64(channel);
            wsRef.current.send(JSON.stringify({ type: 'audio', audio: b64 }));
          };

          source.connect(processor);
          processor.connect(inputCtx.destination);
          return;
        }

        if (msg.type === 'audio' && msg.audio && outputCtxRef.current) {
          setStatus('speaking');
          const ctx = outputCtxRef.current;
          const buffer = base64PcmToAudioBuffer(msg.audio, ctx);
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(ctx.destination);

          const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
          src.start(startAt);
          nextStartTimeRef.current = startAt + buffer.duration;
          activeSourcesRef.current.push(src);

          src.onended = () => {
            activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
            if (activeSourcesRef.current.length === 0) {
              setStatus((curr) => (curr === 'speaking' ? 'listening' : curr));
            }
          };
          return;
        }

        if (msg.type === 'interrupted') {
          stopPlaybackQueue();
          setStatus('listening');
          return;
        }

        if (msg.type === 'inputTranscript' && msg.text) {
          appendTranscript('user', msg.text);
          return;
        }

        if (msg.type === 'outputTranscript' && msg.text) {
          appendTranscript('assistant', msg.text);
          return;
        }

        if (msg.type === 'menuHighlight' && Array.isArray(msg.pizzaIds)) {
          callbacksRef.current.onHighlightMenuPizzas(msg.pizzaIds);
          return;
        }

        if (msg.type === 'toolCall' && msg.id && msg.name) {
          let result: Record<string, unknown> = { ok: false };
          try {
            const args = msg.args ?? {};
            switch (msg.name) {
              case 'add_pizza_to_cart':
                result = await callbacksRef.current.onAddPizzaToCart(args);
                break;
              case 'update_cart_item':
                result = await callbacksRef.current.onUpdateCartItem(args);
                break;
              case 'set_fulfillment_and_location':
                result = await callbacksRef.current.onSetFulfillmentAndLocation(args);
                break;
              case 'update_customer_profile':
                result = await callbacksRef.current.onUpdateCustomerProfile(args);
                break;
              case 'reorder_from_history':
                result = await callbacksRef.current.onReorderFromHistory(args);
                break;
              case 'confirm_and_place_order':
                result = await callbacksRef.current.onConfirmAndPlaceOrder(args);
                break;
              default:
                result = { error: `Unknown tool: ${msg.name}` };
            }
          } catch (err) {
            result = { error: err instanceof Error ? err.message : 'Action failed' };
          }

          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'toolResponse',
                toolResponse: {
                  id: msg.id,
                  name: msg.name,
                  response: result,
                },
              })
            );
          }
          return;
        }

        if (msg.type === 'error') {
          setErrorMessage(msg.message || 'Voice host encountered an error.');
          setStatus('error');
        }
      };

      ws.onerror = () => {
        setErrorMessage('Could not connect to the voice ordering session.');
        setStatus('error');
      };

      ws.onclose = () => {
        if (streamRef.current) {
          stopSession();
        }
      };
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message.toLowerCase().includes('permission')
          ? 'Microphone access was denied. Enable microphone permissions to order by voice.'
          : 'Unable to initialize microphone audio.'
      );
      setStatus('error');
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
      appendTranscript('user', trimmed);
      setTextInput('');
    }
  };

  const isLive = status === 'listening' || status === 'speaking';

  return (
    <div id="voice-host" className="bg-white border border-[#DDD9CE] rounded-xl p-6 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#ECEAE3]">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                isLive ? 'bg-[#245C3B] text-white' : 'bg-[#ECEAE3] text-[#1B211D]'
              }`}
            >
              {status === 'speaking' ? (
                <Volume2 className="w-5 h-5" />
              ) : isLive ? (
                <Mic className="w-5 h-5" />
              ) : (
                <MicOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#1B211D]">Live Voice Order Host</h3>
              <p className="text-xs text-[#556059]">
                {status === 'idle' && 'Ready to take your keto or gluten-free order'}
                {status === 'connecting' && 'Connecting audio session...'}
                {status === 'listening' && 'Listening — speak naturally'}
                {status === 'speaking' && 'Host speaking...'}
                {status === 'error' && 'Session paused'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void startSession()}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isLive || status === 'connecting'
                ? 'bg-[#1B211D] text-white hover:bg-[#1B211D]/90'
                : 'bg-[#245C3B] text-white hover:bg-[#1B462D]'
            }`}
          >
            {isLive || status === 'connecting' ? 'End Voice' : 'Start Voice Order'}
          </button>
        </div>

        {/* Live Microphone Activity Bars (only reactive when live) */}
        <div className="py-3 flex items-center gap-1.5 h-8">
          {[0.35, 0.7, 1, 0.8, 0.5, 0.9, 0.6, 0.4].map((weight, idx) => {
            const activeHeight = isLive
              ? status === 'speaking'
                ? 40 + ((idx % 3) * 20)
                : Math.max(18, Math.round(micLevel * weight * 100))
              : 18;
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-transform duration-100 ${
                  isLive ? 'bg-[#245C3B]' : 'bg-[#DDD9CE]'
                }`}
                style={{
                  height: '24px',
                  transform: `scaleY(${activeHeight / 100})`,
                }}
              />
            );
          })}
        </div>

        {/* Transcript Log */}
        <div className="bg-[#F6F5F1] border border-[#ECEAE3] rounded-lg p-3.5 h-44 overflow-y-auto space-y-2.5">
          {transcripts.map((entry) => (
            <div key={entry.id} className="text-xs leading-relaxed">
              <span className="font-mono font-medium text-[#245C3B] mr-2">
                {entry.role === 'user' ? 'You:' : 'Host:'}
              </span>
              <span className="text-[#1B211D]">{entry.text}</span>
            </div>
          ))}
        </div>

        {errorMessage && <p className="text-xs text-red-700 mt-2">{errorMessage}</p>}
      </div>

      {/* Text input while live + quick prompt hints */}
      <div className="mt-4 pt-3 border-t border-[#ECEAE3]">
        {isLive ? (
          <form onSubmit={handleSendText} className="flex gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Or type a note to the voice host..."
              className="flex-1 px-3 py-2 text-xs bg-[#F6F5F1] border border-[#DDD9CE] rounded-lg text-[#1B211D] focus:outline-none focus:border-[#245C3B]"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="px-3 py-2 bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <p className="text-xs text-[#556059]">
            Try saying: &ldquo;I want a Truffle Mushroom on almond keto crust, delivered to 450 Sutter St.&rdquo;
          </p>
        )}
      </div>
    </div>
  );
}
