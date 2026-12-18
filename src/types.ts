// Tipos de mensajes y estado del cliente (el servidor es la fuente de verdad).
export type Phase = 'lobby' | 'intro' | 'playing' | 'meeting' | 'ejected' | 'end';
export type Role = 'crew' | 'impostor';

export interface Profile {
  name: string;
  color: number;
  topper: number;
}

export interface PlayerInfo {
  id: string;
  name: string;
  color: number;
  topper: number;
  ready: boolean;
  connected: boolean;
  alive: boolean;
  ejected: boolean;
  host: boolean;
  role: Role | null;
  tasksDone: number;
  tasksTotal: number;
  voted: boolean;
  left: boolean;
}

export interface MyTask {
  roomId: string;
  qid: string;
  done: boolean;
  attempts: number;
  fake: boolean;
}

export interface BodyInfo {
  id: string;
  x: number;
  y: number;
  room: string;
  victimId: string;
}

export interface Sabotage {
  type: 'lights' | 'reactor' | 'doors';
  endsAt?: number;
  room?: string;
  hasA?: boolean;
  hasB?: boolean;
  holder?: string | null;
}

export interface MeetingState {
  reason: 'body' | 'emergency';
  callerId: string;
  victimId: string | null;
  stage: 'discuss' | 'vote';
  discussionEndsAt: number;
  votingEndsAt: number;
  votesCast: number;
  aliveCount: number;
  myVote: string | null;
}

export interface RoomState {
  code: string;
  phase: Phase;
  selfId: string;
  hostId: string;
  settings: {
    impostors: number;
    killCooldown: number;
    discussionTime: number;
    votingTime: number;
    confirmEject: boolean;
    maxPlayers: number;
  };
  phaseEndsAt: number;
  players: PlayerInfo[];
  myRole: Role | null;
  myTasks: MyTask[] | null;
  progress: { done: number; total: number };
  bodies: BodyInfo[];
  sabotage: Sabotage | null;
  doorsClosed: string[];
  killCooldownEndsAt: number;
  emergencyReady: boolean;
  emergencyCooldownEndsAt: number;
  meeting: MeetingState | null;
  introEndsAt: number;
}

export interface RoomPublic {
  code: string;
  players: number;
  max: number;
  phase: Phase;
  host: string;
  connected: number;
}

export interface ChatMsg {
  t: 'chat';
  ch: 'lobby' | 'meeting' | 'dead' | 'system';
  from?: { id: string; name: string; color: number };
  text: string;
  ts: number;
}

export interface TaskQuestion {
  qid: string;
  roomId: string;
  terminalId: string;
  fake: boolean;
  attempts: number;
  cooldownMs: number;
  question: { text: string; code: string | null; options: string[] };
}

export interface AnswerResult {
  qid: string;
  correct: boolean;
  correctIndex: number;
  why: string;
  done: boolean;
  fake: boolean;
  retryAfterMs: number;
  attempts: number;
}

export interface EndMsg {
  winner: Role;
  reason: 'tasks' | 'ejected_all' | 'numbers' | 'reactor' | string;
  players: { id: string; name: string; color: number; topper: number; role: Role; alive: boolean; ejected: boolean; connected: boolean; left: boolean }[];
  me: string;
  stats: { correct: number; wrong: number; kills: number; deaths: number; tasksDone: number; fakeTasksDone: number };
  review: { room: string; qid: string; text: string; code: string | null; options: string[]; correctIndex: number; chosen: number; why: string }[];
  isHost: boolean;
}

export interface EvMsg {
  t: 'ev';
  kind: string;
  [key: string]: any;
}

export interface PosMsg {
  t: 'pos';
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  anim: string;
}

export interface PosAllMsg {
  t: 'pos_all';
  list: { id: string; x: number; y: number; vx: number; vy: number; facing: number; anim: string }[];
}

export type ServerMessage =
  | { t: 'hello_ok'; protocol: string; selfId: string | null; token: string | null; profile: Profile; room: string | null; resumed?: boolean }
  | { t: 'error'; code: string; message: string }
  | { t: 'rooms'; rooms: RoomPublic[] }
  | { t: 'room_state' } & RoomState
  | { t: 'role'; role: Role; teammates: { id: string; name: string; color: number }[]; impostorsCount: number }
  | { t: 'chat' } & ChatMsg
  | { t: 'chat_log'; list: ChatMsg[] }
  | { t: 'task_question' } & TaskQuestion
  | { t: 'answer_result' } & AnswerResult
  | { t: 'dead'; byId?: string; byName?: string; reason: string; role?: Role }
  | { t: 'end' } & EndMsg
  | EvMsg
  | PosMsg
  | PosAllMsg
  | { t: 'pong'; t0: number; serverTime: number }
  | { t: 'kicked'; reason: string }
  | { t: 'left_room' };

export type ConnStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';
