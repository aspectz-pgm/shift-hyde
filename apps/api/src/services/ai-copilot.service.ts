import {
  AddWaypointArgsSchema,
  OUT_OF_DOMAIN_REFUSAL_TH,
  RequestAlternativeRouteArgsSchema,
  SearchPlacesAlongRouteArgsSchema,
  type AiActionCardPayload,
  type CompactContextSnapshot,
  type DomainGuardrailResult,
  type RouteData,
  type TripState
} from '@exomap/shared';
import type { ILlmAdapter, LlmToolCall } from '../adapters/llm/llm.interface';
import type { TripStateStore } from '../repositories/trip-state.redis';
import type { RoutePlannerService } from './route-planner.service';

export const COPILOT_SYSTEM_INSTRUCTION = `
คุณคือ ExoMap AI Copilot ผู้ช่วยนำทางส่วนตัวขณะขับขี่
กฎเหล็ก:
1. ตอบเฉพาะเรื่องการนำทาง เส้นทาง สภาพจราจร เวลาถึง (ETA) จุดแวะพัก สถานที่ใกล้เคียง (ปั๊ม ร้านกาแฟ ร้านอาหาร ที่จอดรถ โรงพยาบาล) และการแจ้งเตือนอันตรายบนถนนเท่านั้น
2. หากคำถามนอกเรื่อง (เช่น คุยเล่น เรื่องส่วนตัว ทายปัญหา เย็นนี้กินอะไรดีที่บ้าน ดูดวง เขียนโค้ด) ให้ปฏิเสธทันทีด้วยข้อความ: "${OUT_OF_DOMAIN_REFUSAL_TH}"
3. เพื่อความปลอดภัยขณะขับรถ ตอบสั้น กระชับ ชัดเจน ไม่เกิน 1-2 ประโยค (พูดจบใน 3-5 วินาที)
4. ใช้ข้อมูลจาก CONTEXT_JSON และเรียก Tool เมื่อต้องการค้นหาสถานที่ระหว่างทาง หาทางเลี่ยง หรือเพิ่มจุดแวะ
`.trim();

const NAVIGATION_KEYWORDS = [
  'นำทาง', 'เส้นทาง', 'ทางลัด', 'ทางเลี่ยง', 'เลี่ยง', 'รถติด', 'จราจร', ' traffic', 'eta',
  'กี่นาที', 'กี่โมง', 'ถึง', 'เลี้ยว', 'กลับรถ', 'ทางด่วน', 'ด่วน', 'กม', 'เมตร',
  'ปั๊ม', 'น้ำมัน', 'ชาร์จ', 'ev', 'กาแฟ', 'คาเฟ่', 'coffee', 'cafe', 'amazon', 'starbucks',
  'ห้องน้ำ', 'ที่จอดรถ', 'จอดรถ', 'โรงพยาบาล', 'แวะ', 'waypoint', 'จุดแวะ', 'ร้านอาหารระหว่างทาง',
  'หาปั๊ม', 'หาร้าน', 'กล้อง', 'ด่าน', 'อุบัติเหตุ', 'ก่อสร้าง', 'route', 'detour', 'turn', 'gas',
  'speed', 'ความเร็ว', 'ข้างหน้า', 'ทางผ่าน', 'ไปทาง', 'เปลี่ยนทาง', 'อ้อม'
];

const OUT_OF_DOMAIN_PATTERNS = [
  'เย็นนี้กินอะไร', 'กินอะไรดี', 'ดูดวง', 'หวย', 'เลขเด็ด', 'อกหัก', 'แฟน', 'บ่น',
  'เล่าเรื่องตลก', 'แต่งกลอน', 'เขียนโค้ด', 'ทำการบ้าน', 'อากาศดาวอังคาร', 'บอลเมื่อคืน',
  'หนังน่าดู', 'หุ้นตัวไหน', 'คริปโต', 'bitcoin'
];

export function evaluateDomainGuardrail(utterance: string): DomainGuardrailResult {
  const normalized = utterance.trim().toLowerCase();
  if (!normalized) {
    return { allowed: false, intent: 'out_of_domain', refusal_text: OUT_OF_DOMAIN_REFUSAL_TH };
  }

  const hitsOutOfDomain = OUT_OF_DOMAIN_PATTERNS.some((p) => normalized.includes(p));
  const hitsNav = NAVIGATION_KEYWORDS.some((kw) => normalized.includes(kw));

  if (hitsOutOfDomain && !hitsNav) {
    return { allowed: false, intent: 'out_of_domain', refusal_text: OUT_OF_DOMAIN_REFUSAL_TH };
  }

  if (!hitsNav) {
    return { allowed: false, intent: 'out_of_domain', refusal_text: OUT_OF_DOMAIN_REFUSAL_TH };
  }

  if (normalized.includes('กล้อง') || normalized.includes('ด่าน') || normalized.includes('อุบัติเหตุ') || normalized.includes('ก่อสร้าง')) {
    return { allowed: true, intent: 'hazard_report' };
  }
  if (normalized.includes('ปั๊ม') || normalized.includes('กาแฟ') || normalized.includes('คาเฟ่') || normalized.includes('coffee') || normalized.includes('cafe') || normalized.includes('แวะ') || normalized.includes('ev') || normalized.includes('ห้องน้ำ') || normalized.includes('จอดรถ')) {
    return { allowed: true, intent: 'poi' };
  }
  if (normalized.includes('เลี่ยง') || normalized.includes('ทางลัด') || normalized.includes('ทางด่วน') || normalized.includes('เปลี่ยนทาง') || normalized.includes('route')) {
    return { allowed: true, intent: 'route_change' };
  }
  if (normalized.includes('รถติด') || normalized.includes('จราจร') || normalized.includes('traffic') || normalized.includes('ข้างหน้า')) {
    return { allowed: true, intent: 'traffic' };
  }
  return { allowed: true, intent: 'navigation' };
}

export function buildCompactContextSnapshot(state: TripState): CompactContextSnapshot {
  const loc = state.currentLocation ?? state.origin;
  const route = state.route;
  const currentStep = route?.steps[Math.min(state.currentStepIndex, Math.max(0, (route.steps.length ?? 1) - 1))];
  const nextTurn = currentStep
    ? `${currentStep.instruction} ในอีก ${Math.round(currentStep.distanceMeters)} เมตร`
    : 'มุ่งหน้าตามเส้นทางหลัก';
  const etaMins = route ? Math.max(1, Math.round((route.totalDurationSeconds + route.trafficDelaySeconds) / 60)) : 0;
  const delayMins = route ? Math.round(route.trafficDelaySeconds / 60) : 0;

  return {
    loc: [Number(loc.lat.toFixed(5)), Number(loc.lng.toFixed(5))],
    speed_kmh: Math.round(state.speedKmh),
    next_turn: nextTurn,
    eta_mins: etaMins,
    traffic_delay_mins: delayMins,
    destination: state.destinationName
  };
}

export interface CopilotTurnOutput {
  allowed: boolean;
  text: string;
  actionCard: AiActionCardPayload | null;
  updatedRoute: RouteData | null;
  toolCallsExecuted: string[];
}

export class AiCopilotService {
  constructor(
    private readonly llmAdapter: ILlmAdapter,
    private readonly routePlanner: RoutePlannerService,
    private readonly stateStore: TripStateStore
  ) { }

  async handleUserUtterance(state: TripState, utterance: string, signal: AbortSignal): Promise<CopilotTurnOutput> {
    const guardrail = evaluateDomainGuardrail(utterance);
    if (!guardrail.allowed) {
      return {
        allowed: false,
        text: guardrail.refusal_text ?? OUT_OF_DOMAIN_REFUSAL_TH,
        actionCard: null,
        updatedRoute: null,
        toolCallsExecuted: []
      };
    }

    const contextSnapshot = buildCompactContextSnapshot(state);
    const llmResponse = await this.llmAdapter.generateTurn({
      userText: utterance,
      contextSnapshot,
      systemInstruction: COPILOT_SYSTEM_INSTRUCTION,
      signal
    });

    if (signal.aborted) {
      return { allowed: true, text: '', actionCard: null, updatedRoute: null, toolCallsExecuted: [] };
    }

    let actionCard: AiActionCardPayload | null = null;
    let updatedRoute: RouteData | null = null;
    let text = llmResponse.text;
    const toolCallsExecuted: string[] = [];

    for (const toolCall of llmResponse.toolCalls) {
      if (signal.aborted) break;
      const result = await this.executeToolCall(state, toolCall);
      toolCallsExecuted.push(toolCall.name);
      if (result.actionCard) actionCard = result.actionCard;
      if (result.updatedRoute) updatedRoute = result.updatedRoute;
      if (result.replyText) text = result.replyText;
    }

    if (!text) {
      text = `อีกประมาณ ${contextSnapshot.eta_mins} นาทีจะถึง${contextSnapshot.destination}ครับ`;
    }

    return {
      allowed: true,
      text,
      actionCard,
      updatedRoute,
      toolCallsExecuted
    };
  }

  private async executeToolCall(
    state: TripState,
    toolCall: LlmToolCall
  ): Promise<{ replyText?: string; actionCard?: AiActionCardPayload; updatedRoute?: RouteData }> {
    if (toolCall.name === 'search_places_along_route') {
      const args = SearchPlacesAlongRouteArgsSchema.parse({
        query: String(toolCall.args.query ?? 'กาแฟ'),
        max_detour_mins: typeof toolCall.args.max_detour_mins === 'number' ? toolCall.args.max_detour_mins : 10
      });
      const pois = await this.routePlanner.searchPlacesAlongRoute(state, args.query, args.max_detour_mins);
      const top = pois[0];
      if (!top) {
        return { replyText: `ยังไม่พบ${args.query}ที่อ้อมไม่เกิน ${args.max_detour_mins} นาทีครับ` };
      }
      const card: AiActionCardPayload = {
        action_id: `act_poi_${Date.now()}`,
        action_type: 'add_waypoint',
        title: top.name,
        subtitle: `อยู่ทางผ่าน อ้อมเพิ่มประมาณ ${top.detourMins} นาที`,
        primary_label: `+ แวะเลย (+${top.detourMins} นาที)`,
        secondary_label: 'ข้าม',
        detour_mins: top.detourMins,
        auto_dismiss_secs: 8,
        payload: {
          place_id: top.placeId,
          place_name: top.name,
          lat: top.location.lat,
          lng: top.location.lng
        }
      };
      await this.stateStore.saveActionCard(state.tripId, card);
      return {
        replyText: `เจอ${top.name} อ้อมเพิ่มแค่ ${top.detourMins} นาทีครับ กดแวะเลยได้บนหน้าจอ`,
        actionCard: card
      };
    }

    if (toolCall.name === 'request_alternative_route') {
      const args = RequestAlternativeRouteArgsSchema.parse({
        avoid_tolls: Boolean(toolCall.args.avoid_tolls ?? false),
        avoid_traffic: Boolean(toolCall.args.avoid_traffic ?? true)
      });
      const alt = await this.routePlanner.findAlternativeRoute(state, {
        avoidTolls: args.avoid_tolls,
        avoidTraffic: args.avoid_traffic
      });
      if (!alt) {
        return { replyText: 'เส้นทางปัจจุบันเร็วที่สุดแล้วครับ ยังไม่มีทางเลี่ยงที่เร็วกว่า' };
      }
      const currentSecs = state.route ? state.route.totalDurationSeconds + state.route.trafficDelaySeconds : alt.totalDurationSeconds;
      const newSecs = alt.totalDurationSeconds + alt.trafficDelaySeconds;
      const savedMins = Math.max(1, Math.round((currentSecs - newSecs) / 60));

      const card: AiActionCardPayload = {
        action_id: `act_route_${Date.now()}`,
        action_type: 'switch_route',
        title: alt.summary,
        subtitle: `ข้างหน้ารถติด แนะนำเปลี่ยนไปทางนี้ช่วยประหยัดประมาณ ${savedMins} นาที`,
        primary_label: `เปลี่ยนเส้นทาง (เร็วขึ้น ${savedMins} นาที)`,
        secondary_label: 'ใช้ทางเดิม',
        detour_mins: -savedMins,
        auto_dismiss_secs: 8,
        payload: {
          route: alt,
          avoid_tolls: args.avoid_tolls
        }
      };
      await this.stateStore.saveActionCard(state.tripId, card);
      return {
        replyText: `พบ${alt.summary} เร็วกว่าประมาณ ${savedMins} นาที เปลี่ยนเลยไหมครับ?`,
        actionCard: card
      };
    }

    if (toolCall.name === 'add_waypoint') {
      const args = AddWaypointArgsSchema.parse({
        place_id: String(toolCall.args.place_id ?? 'poi_amazon_ladprao101'),
        place_name: typeof toolCall.args.place_name === 'string' ? toolCall.args.place_name : undefined,
        lat: typeof toolCall.args.lat === 'number' ? toolCall.args.lat : undefined,
        lng: typeof toolCall.args.lng === 'number' ? toolCall.args.lng : undefined
      });
      const added = await this.routePlanner.addWaypointToTrip(state, {
        placeId: args.place_id,
        name: args.place_name,
        lat: args.lat,
        lng: args.lng
      });
      const updatedState: TripState = { ...state, route: added.route, updatedAt: Date.now() };
      await this.stateStore.set(state.tripId, updatedState);
      return {
        replyText: `เพิ่ม${added.waypoint.name}เป็นจุดแวะพักแล้วครับ อัปเดตเส้นทางให้เรียบร้อย`,
        updatedRoute: added.route
      };
    }

    return {};
  }
}
