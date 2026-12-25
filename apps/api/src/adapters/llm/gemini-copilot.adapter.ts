import type { CopilotToolName } from '@exomap/shared';
import { GoogleGenAI } from '@google/genai';
import type { ILlmAdapter, LlmStreamChunk, LlmToolCall, LlmTurnRequest, LlmTurnResponse } from './llm.interface';

const COPILOT_TOOLS = [
  {
    type: 'function' as const,
    name: 'search_places_along_route',
    description: 'ค้นหาสถานที่ ปั๊มน้ำมัน ร้านกาแฟ ร้านอาหาร หรือจุดแวะพักตามแนวเส้นทางปัจจุบัน โดยระบุเวลาที่ยอมอ้อมสูงสุด',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'คำค้นหาสถานที่ เช่น กาแฟ, ปั๊มน้ำมัน, ร้านอาหาร' },
        max_detour_mins: { type: 'number', description: 'เวลาที่ยอมอ้อมเพิ่มได้สูงสุด (นาที)' }
      },
      required: ['query']
    }
  },
  {
    type: 'function' as const,
    name: 'request_alternative_route',
    description: 'ขอเส้นทางทางเลือกหรือทางเลี่ยงรถติด/ไม่ขึ้นทางด่วน',
    parameters: {
      type: 'object',
      properties: {
        avoid_tolls: { type: 'boolean', description: 'หลีกเลี่ยงทางด่วนหรือด่านเก็บเงินหรือไม่' },
        avoid_traffic: { type: 'boolean', description: 'หลีกเลี่ยงจุดรถติดหรือไม่' }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'add_waypoint',
    description: 'เพิ่มจุดแวะพักลงในเส้นทางปัจจุบันตาม place_id',
    parameters: {
      type: 'object',
      properties: {
        place_id: { type: 'string', description: 'รหัสสถานที่จากผลการค้นหา' },
        place_name: { type: 'string', description: 'ชื่อสถานที่สำหรับแจ้งผู้ใช้' }
      },
      required: ['place_id']
    }
  }
];

function isValidToolName(name: string): name is CopilotToolName {
  return name === 'search_places_along_route' || name === 'request_alternative_route' || name === 'add_waypoint';
}

export class GeminiCopilotAdapter implements ILlmAdapter {
  private readonly client: GoogleGenAI | null;

  constructor(
    readonly model: string,
    private readonly apiKey?: string
  ) {
    this.client = apiKey && apiKey.trim().length > 0 ? new GoogleGenAI({ apiKey }) : null;
  }

  private buildPromptInput(req: LlmTurnRequest): string {
    return `CONTEXT_JSON:\n${JSON.stringify(req.contextSnapshot)}\n\nDRIVER_UTTERANCE:\n${req.userText}`;
  }

  async generateTurn(req: LlmTurnRequest): Promise<LlmTurnResponse> {
    if (req.signal.aborted) return { text: '', toolCalls: [] };
    if (!this.client) {
      return this.runOfflineFallback(req);
    }

    const interaction = await this.client.interactions.create({
      model: this.model,
      system_instruction: req.systemInstruction,
      input: this.buildPromptInput(req),
      tools: COPILOT_TOOLS,
      store: false
    });

    if (req.signal.aborted) return { text: '', toolCalls: [] };

    const toolCalls: LlmToolCall[] = [];
    const steps = (interaction as unknown as { steps?: Array<Record<string, unknown>> }).steps ?? [];
    for (const step of steps) {
      if (step.type === 'function_call' && typeof step.name === 'string' && isValidToolName(step.name)) {
        toolCalls.push({
          id: typeof step.id === 'string' ? step.id : `call_${Date.now()}`,
          name: step.name,
          args: (step.arguments as Record<string, unknown>) ?? {}
        });
      }
    }

    return {
      text: (interaction.output_text ?? '').trim(),
      toolCalls
    };
  }

  async *streamTurn(req: LlmTurnRequest): AsyncIterable<LlmStreamChunk> {
    if (req.signal.aborted) return;

    if (!this.client) {
      const fallback = this.runOfflineFallback(req);
      for (const toolCall of fallback.toolCalls) {
        if (req.signal.aborted) return;
        yield { toolCall };
      }
      if (fallback.text) {
        const words = fallback.text.split(/(\s+)/);
        for (const piece of words) {
          if (req.signal.aborted) return;
          yield { textDelta: piece };
        }
      }
      return;
    }

    const stream = await this.client.interactions.create({
      model: this.model,
      system_instruction: req.systemInstruction,
      input: this.buildPromptInput(req),
      tools: COPILOT_TOOLS,
      stream: true,
      store: false
    });

    for await (const rawEvent of stream) {
      if (req.signal.aborted) return;
      const event = rawEvent as unknown as {
        event_type?: string;
        delta?: { type?: string; text?: string };
        step?: { type?: string; id?: string; name?: string; arguments?: Record<string, unknown> };
      };
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        yield { textDelta: event.delta.text };
      } else if (
        event.event_type === 'step.start' &&
        event.step?.type === 'function_call' &&
        event.step.name &&
        isValidToolName(event.step.name)
      ) {
        yield {
          toolCall: {
            id: event.step.id ?? `call_${Date.now()}`,
            name: event.step.name,
            args: event.step.arguments ?? {}
          }
        };
      }
    }
  }

  private runOfflineFallback(req: LlmTurnRequest): LlmTurnResponse {
    const q = req.userText.toLowerCase();
    const ctx = req.contextSnapshot;

    if (q.includes('กาแฟ') || q.includes('coffee') || q.includes('คาเฟ่') || q.includes('amazon') || q.includes('starbucks')) {
      return {
        text: 'พบร้านกาแฟระหว่างทางครับ สามารถกดแวะเพิ่มจากหน้าจอได้เลย',
        toolCalls: [{ id: `tc_${Date.now()}`, name: 'search_places_along_route', args: { query: 'กาแฟ', max_detour_mins: 8 } }]
      };
    }

    if (q.includes('ปั๊ม') || q.includes('น้ำมัน') || q.includes('gas') || q.includes('ev')) {
      return {
        text: 'กำลังค้นหาปั๊มน้ำมันที่ใกล้เส้นทางที่สุดให้ครับ',
        toolCalls: [{ id: `tc_${Date.now()}`, name: 'search_places_along_route', args: { query: 'ปั๊มน้ำมัน', max_detour_mins: 8 } }]
      };
    }

    if (q.includes('เลี่ยง') || q.includes('ทางลัด') || q.includes('ทางด่วน') || q.includes('route') || q.includes('เส้นทางใหม่')) {
      const avoidTolls = q.includes('ไม่ขึ้นทางด่วน') || q.includes('เลี่ยงทางด่วน') || q.includes('avoid toll');
      return {
        text: avoidTolls ? 'กำลังหาเส้นทางเลี่ยงทางด่วนให้ครับ' : 'กำลังตรวจสอบทางเลี่ยงรถติดที่เร็วกว่าให้ครับ',
        toolCalls: [{ id: `tc_${Date.now()}`, name: 'request_alternative_route', args: { avoid_tolls: avoidTolls, avoid_traffic: true } }]
      };
    }

    if (q.includes('แวะเลย') || q.includes('เพิ่มจุดแวะ')) {
      return {
        text: 'เพิ่มจุดแวะพักลงในเส้นทางให้แล้วครับ',
        toolCalls: [{ id: `tc_${Date.now()}`, name: 'add_waypoint', args: { place_id: 'poi_amazon_ladprao101', place_name: 'Café Amazon ลาดพร้าว 101' } }]
      };
    }

    if (q.includes('ติดไหม') || q.includes('จราจร') || q.includes('traffic')) {
      const delayText = ctx.traffic_delay_mins > 0
        ? `ข้างหน้ารถติดเพิ่มประมาณ ${ctx.traffic_delay_mins} นาทีครับ ถึง${ctx.destination}ใน ${ctx.eta_mins} นาที`
        : `เส้นทางไป${ctx.destination}คล่องตัวครับ ถึงในประมาณ ${ctx.eta_mins} นาที`;
      return { text: delayText, toolCalls: [] };
    }

    if (q.includes('กี่นาที') || q.includes('ถึง') || q.includes('eta') || q.includes('เลี้ยว')) {
      return {
        text: `อีกประมาณ ${ctx.eta_mins} นาทีจะถึง${ctx.destination}ครับ จุดต่อไปคือ ${ctx.next_turn}`,
        toolCalls: []
      };
    }

    return {
      text: `ตอนนี้กำลังมุ่งหน้าไป${ctx.destination} เหลือประมาณ ${ctx.eta_mins} นาทีครับ`,
      toolCalls: []
    };
  }
}
